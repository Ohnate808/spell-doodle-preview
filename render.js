"use strict";
// The moving board: characters, lines, effects and the element wheel.
// It only listens to engine events. It never changes the rules.
const Renderer = (function () {
  const { INK, PAPER, SPELLS } = Art;
  const E = Engine, M = E.MAGE;
  const FONT = '"Lilita One", ui-rounded, "Arial Rounded MT Bold", "Trebuchet MS", sans-serif';
  const TAU = Math.PI * 2;
  const VIEW_TOP = 24, VIEW_BOTTOM = 616;   // the part of the board that must stay visible
  const calm = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  let canvas, ctx, background, width = 0, height = 0, dpr = 1, scale = 1, offX = 0, offY = 0, top = 0, bottom = 0;
  let land = 1, ambient = null;
  let sprites = new Map(), warm = [];   // warm: sprites to paint ahead of time, one per frame
  let treats = [], rockets = [];
  let views = [], ghosts = [], parts = [], pops = [];
  let shake = 0, time = 0, attackT = -1, info = null, mageCast = 0, demo = null;
  let slow = 0, zoom = 0, zoomAt = null;   // the little slow-motion moment on the winning hit
  let show = null;       // the end-of-turn playback
  const creature = (type) => Creatures.get(land, type);

  // ---------- characters, drawn once into small pictures ----------
  const BOX = { w: 112, h: 100, ox: 56, oy: 50 };
  function sprite(key, make, box) {
    let sp = sprites.get(key);
    if (sp) return sp;
    box = box || BOX;
    const k = scale * dpr * 1.1, shapes = make(), cv = document.createElement("canvas");
    cv.width = Math.ceil(box.w * k); cv.height = Math.ceil(box.h * k);
    const c = cv.getContext("2d"), edge = document.createElement("canvas");
    edge.width = cv.width; edge.height = cv.height;
    const e = edge.getContext("2d");
    e.setTransform(k, 0, 0, k, box.ox * k, box.oy * k);
    Art.draw(e, shapes, 3.4);
    c.shadowColor = "rgba(30,45,15,.42)"; c.shadowBlur = 4 * k; c.shadowOffsetY = 2 * k;
    c.drawImage(edge, 0, 0);
    c.shadowColor = "transparent";
    c.setTransform(k, 0, 0, k, box.ox * k, box.oy * k);
    Art.draw(c, shapes);
    Art.grain(c, cv.width, cv.height, 0.16, "source-atop");
    sprites.set(key, sp = { box, art: cv });
    return sp;
  }
  // Phones are slow to take picture memory back, so shrink the old ones to nothing.
  function dropSprites() {
    for (const sp of sprites.values()) sp.art.width = sp.art.height = 0;
    sprites = new Map();
  }
  function stamp(sp, x, y, sx, sy, rot, alpha) {
    const { w, h, ox, oy } = sp.box;
    ctx.save();
    if (alpha !== undefined) ctx.globalAlpha = alpha;
    ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.scale(sx, sy);
    ctx.drawImage(sp.art, -ox, -oy, w, h);
    ctx.restore();
  }
  const GROUND = { 1: "58,104,20", 2: "150,84,30", 3: "84,90,160" };   // contact shadow of each land
  function ground(x, y, rx, alpha) {
    ctx.fillStyle = `rgba(${GROUND[land] || GROUND[1]},${alpha || 0.5})`;
    ctx.beginPath(); ctx.ellipse(x, y, rx, rx * 0.26, 0, 0, TAU); ctx.fill();
  }

  // ---------- setup ----------
  function attach(el) {
    canvas = el;
    ctx = canvas.getContext("2d");
    background = document.createElement("canvas");
    canvas.before(background);
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => resize()).observe(canvas.parentNode);
    window.addEventListener("resize", () => resize());
  }
  // t and b are the pixels covered by the top bar and by the phone's home bar. place = the land.
  function resize(t, b, place, tint) {
    if (tint) background.style.filter = tint;
    if (t === undefined) { t = top; b = bottom; }
    if (place && place !== land) { land = place; width = 0; dropSprites(); }
    const box = canvas.parentNode, w = box.clientWidth, h = box.clientHeight;
    const ratio = Math.min(3, window.devicePixelRatio || 1);
    if (!w || !h || (w === width && h === height && ratio === dpr && t === top && b === bottom)) return;
    width = w; height = h; dpr = ratio; top = t; bottom = b;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    const before = scale;
    scale = Math.min(w / E.W, (h - top - bottom) / (VIEW_BOTTOM - VIEW_TOP));
    offX = (w - E.W * scale) / 2; offY = h - bottom - VIEW_BOTTOM * scale;
    if (before !== scale) dropSprites();
    drawBackground();
  }
  function toBoard(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    return { x: (clientX - r.left - offX) / scale, y: (clientY - r.top - offY) / scale };
  }
  function toScreen(x, y) {
    const r = canvas.getBoundingClientRect();
    return { x: r.left + offX + x * scale, y: r.top + offY + y * scale };
  }

  function drawBackground() {
    background.width = canvas.width; background.height = canvas.height;
    Scene.board(background, {
      land, w: background.width, h: background.height, k: dpr * scale,
      horizon: Math.max(60 * dpr, (offY + 14 * scale) * dpr),
    });
    ambient = Scene.ambient(land);
  }

  function setLevel(state, showDemo) {
    views = state.enemies.map((e) => ({
      id: e.id, type: e.look || e.type, x: e.x, y: e.y, hp: e.hp, bar: e.hp, max: e.maxHp, r: e.r, boss: e.boss,
      traits: e.traits ? e.traits.slice() : null, badge: e.type, next: e.costumes ? e.costumes[(e.costume + 1) % e.costumes.length] : null, mark: e.mark, markT: 1, alive: true,
      squash: 0, mood: null, moodT: 0, jump: null, seed: Math.random() * 9, born: -0.12 - e.id * 0.07,
    }));
    ghosts = []; parts = []; pops = [];
    shake = 0; attackT = -1; info = null; mageCast = 0; show = null; slow = 0; zoom = 0; hits = 0;
    demo = null; joy = puzzled = 0;
    if (showDemo) startDemo(state);
    treats = state.bones.map((b) => ({ x: b.x, y: b.y, t: b.got ? 9 : -1 }));
    rockets = state.booms.map((b) => ({ x: b.x, y: b.y, lit: false, gone: b.gone }));
    warm = [];
    for (const type of new Set(views.flatMap((v) => (v.next ? [v.type, v.next] : [v.type])))) for (const mood of ["open", "joy", "hurt", "meh"]) warm.push([type, mood]);
  }
  const face = (type, mood, cracked) => sprite([land, type, mood, cracked ? 1 : 0].join(), () => {
    const c = creature(type);
    return c.shapes(mood).concat(cracked && c.cracks ? c.cracks : []);
  });

  // ---------- effects ----------
  // Messages never cover each other: a new one moves up, or down, until it has room.
  function pop(x, y, text, size, color, life, icon) {
    ctx.font = `${size}px ${FONT}`;
    const half = ctx.measureText(text).width / 2 + (icon ? 22 : 8), tall = size * 0.62;
    x = clamp(x, half, E.W - half); y = Math.max(topRow(), y);
    const clash = (at) => pops.some((p) => p.t < p.life * 0.75 && Math.abs(p.x - x) < p.half + half && Math.abs(p.y - at) < p.tall + tall);
    for (let i = 1, base = y; i < 24 && clash(y); i++) y = base - i * 9 >= topRow() ? base - i * 9 : base + i * 9;
    pops.push({ x, y, half, tall, text, size, color, icon, life: life || 0.9, t: 0 });
  }
  const topRow = () => Math.max(40, (top - offY) / scale + 18);   // just under the clock
  // The first of these spots that covers no creature, or the last one.
  const roomy = (spots, wide) => spots.find(([x, y]) => y >= topRow() && x > wide && x < E.W - wide &&
    !views.some((o) => o.alive && !o.faded && Math.abs(o.x - x) < 34 * (o.boss ? 1.6 : 1) + wide && y > o.y - 62 * (o.boss ? 1.6 : 1) && y < o.y + 48 * (o.boss ? 1.5 : 1)));
  // Where a message about a creature goes: above its badge, or else under or beside it.
  function beside(v) {
    const k = v.boss ? 1.7 : 1, spots = [[v.x, v.y - 76 * k], [v.x, v.y + 62 * k], [v.x + 92 * k, v.y], [v.x - 92 * k, v.y], [v.x, v.y - 100 * k]];
    const [x, y] = roomy(spots, 40) || (v.y - 76 * k >= topRow() ? spots[0] : spots[1]);
    return { x, y };
  }
  function burst(x, y, color, n, speed, size) {
    for (let i = 0; i < n && parts.length < 170; i++) {
      const a = (i / n) * TAU + Math.random() * 0.6, v = speed * (0.5 + Math.random() * 0.7);
      parts.push({ kind: "scrap", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: size * (0.6 + Math.random() * 0.7), color, t: 0, life: 0.35 + Math.random() * 0.35, spin: Math.random() * 6 });
    }
  }
  function ring(x, y, color, size) { parts.push({ ring: true, x, y, r: size, color, t: 0, life: 0.35 }); }
  function rays(x, y, n) {   // little paper "impact" wedges
    for (let i = 0; i < n; i++) parts.push({ ray: true, x, y, a: -Math.PI / 2 + (i - (n - 1) / 2) * 0.5, t: 0, life: 0.5 });
  }

  // Each spell has its own paper shapes flying around.
  const KIND = { fire: "flame", water: "drop", wind: "swirl", steam: "puff", firestorm: "flame", ice: "shard" };
  function splash(x, y, spell, n, speed, size) {
    const kind = KIND[spell], sp = SPELLS[spell];
    for (let i = 0; i < n && parts.length < 200; i++) {
      const a = (i / n) * TAU + Math.random() * 0.7, v = speed * (0.45 + Math.random() * 0.75);
      parts.push({
        kind, x: x + Math.cos(a) * 8, y: y + Math.sin(a) * 8, t: 0, life: (kind === "puff" ? 0.6 : 0.42) + Math.random() * 0.35,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v, pull: kind === "drop" ? 420 : kind === "flame" ? -170 : kind === "puff" ? -90 : 0,
        turn: spell === "firestorm" || spell === "wind" ? 7 : 0, r: size * (0.65 + Math.random() * 0.7),
        color: i % 3 ? sp.color : sp.light, light: sp.light, spin: a,
      });
    }
  }

  // What the player sees while drawing: marks and reactions, but no damage.
  function onEvents(events) {
    for (const ev of events) {
      const v = views[ev.id], spell = SPELLS[ev.spell];
      if (ev.type === "launched") { endDemo(); mageCast = 1; splash(ev.x, ev.y, ev.spell, 5, 60, 4); }
      else if (ev.type === "touched") { v.squash = 0.45; splash(v.x, v.y, ev.spell, 7, 95, 4.5); }
      else if (ev.type === "fetched") {
        treats[ev.bone].t = 0;
        pop(ev.x, ev.y - 8, ev.left ? "Yum!" : treats.length > 1 ? "All treats!" : "Yum!", ev.left ? 23 : 27, "#ffd23d", 1);
        burst(ev.x, ev.y, "#fff6e0", 9, 110, 6);
      }
      else if (ev.type === "lit") { rockets[ev.boom].lit = true; pop(ev.x, ev.y - 20, "Lit!", 24, "#ff9a3c", 0.9); ring(ev.x, ev.y, "#ffd23d", 44); }
      else if (ev.type === "marked") { v.mark = ev.element; v.markT = 0; }
      else if (ev.type === "reacted") {
        if (v) v.mark = null;
        const at = v ? beside(v) : { x: ev.x, y: ev.y - 26 };
        pop(at.x, at.y, spell.name + "!", 27, spell.color, 1.15);
        splash(ev.x, ev.y, ev.spell, 14, 135, 7);
        ring(ev.x, ev.y, spell.color, 38);
      } else if (ev.type === "stopped") {
        pop(ev.x, ev.y - 8, ev.wall ? "Bonk!" : "Fizzle!", ev.wall ? 23 : 18, "#b3aaa4", 1);
        burst(ev.x, ev.y, "#8f8781", 9, 80, 6);
        parts.push({ cross: true, x: ev.x, y: ev.y, t: 0, life: 0.8 });
      }
    }
  }

  // The end of the turn: a spark burns along each line and everything lands in order.
  // onLand(event, n) is called for every hit, so the game can play its sounds.
  let hits = 0, onLand = null;
  function play(events, done, landed) {
    onLand = landed; hits = 0;
    const start = events.find((e) => e.type === "resolve");
    show = {
      lines: start.trails.map((trail, line) => ({
        trail, at: 0, time: 0.34 + trail.len / 1500,
        hits: events.filter((e) => e.line === line),
      })),
      after: events.filter((e) => e.type === "moved" || e.type === "dressed" || e.type === "faded" || e.late),
      final: events.some((e) => e.type === "won") ? events.filter((e) => e.type === "defeated").pop() : null,
      line: 0, wait: 0.12, done,
    };
    info = null;
  }
  function stepShow(dt) {
    if (show.wait > 0) { show.wait -= dt; return; }
    const line = show.lines[show.line];
    if (line) {
      if (!line.at) { mageCast = 1; }
      line.at += (line.trail.len / line.time) * dt;
      while (line.hits.length && line.hits[0].at <= line.at) strike(line.hits.shift());
      if (line.at >= line.trail.len) { show.line++; show.wait = 0.1; }
      return;
    }
    if (show.final && slow > 0) return;   // let the last hit breathe
    for (const ev of show.after) { const v = views[ev.id]; if (v.alive) {
      if (ev.type === "moved") v.jump = { from: ev.from, to: ev.to, t: 0 };
      else if (ev.type === "dressed") { v.next = v.badge; v.type = v.badge = ev.to; v.squash = 1; v.dress = 1; burst(v.x, v.y, "#c79bf0", 14, 130, 7); }
      else if (ev.type === "faded") { if (v.mark) splash(v.x + 28, v.y + 22, v.mark, 5, 50, 4); v.mark = null; }
      else { v.mark = ev.element; v.markT = 0; }
      if (onLand) onLand(ev, 0);
    } }
    const { done } = show, after = show.after.filter((e) => e.type !== "faded");
    if (after.length && !show.jumped) { show.jumped = true; show.after = []; show.wait = 0.42; return; }
    show = null;
    done();
  }
  function strike(ev) {
    if (ev.type === "boom") {
      const b = rockets[ev.boom];
      b.gone = true; shake = 1;
      if (onLand) onLand(ev, hits);
      ring(b.x, b.y, "#ffd23d", E.BLAST_R); ring(b.x, b.y, "#f2605a", E.BLAST_R * 0.7); rays(b.x, b.y, 7);
      ["#ffd23d", "#f2605a", "#58b8f5", "#c79bf0"].forEach((color, i) => burst(b.x, b.y, color, 9, 190 + i * 40, 8));
      pop(b.x, b.y - 6, "BOOM!", 36, "#ffd23d", 1);
      return;
    }
    if (ev.type === "missed") {
      miss(ev);
      if (onLand) onLand(ev, hits);
      return;
    }
    const v = views[ev.id], spell = SPELLS[ev.spell];
    if (ev.type === "hit" && ev.strong) hits++;
    if (onLand) onLand(ev, hits);
    if (ev.type === "defeated") {
      v.alive = false;
      if (show && show.final === ev) { slow = 0.55; zoomAt = { x: v.x, y: v.y }; burst(v.x, v.y, "#ffd23d", 22, 230, 9); }
      ghosts.push({ v, type: v.type, x: v.x, y: v.y, t: 0 });
      burst(v.x, v.y, PAPER, 10, 130, 7);
      return;
    }
    v.hp = ev.hp;
    if (ev.trait && v.traits) v.traits.splice(v.traits.indexOf(ev.trait), 1);
    if (ev.strong) {
      const at = beside(v);
      pop(at.x, at.y, "10", 40, "#ffd23d", 0.95);
      splash(v.x, v.y, ev.spell, 20, 200, 9);
      ring(v.x, v.y, spell.color, 60); rays(v.x, v.y, 5);
      shake = 1; v.mood = "hurt"; v.moodT = 0.6; v.squash = 1;
    } else {
      // a chip still hurts a little: an orange 1. A hit that does nothing bounces off a gray shield.
      const at = beside(v), chip = ev.damage > 0;
      pop(at.x, at.y, chip ? "Blocked!  1" : "Blocked!", 21, chip ? "#ffb066" : "#cfd6e4", 1.2, "shield");
      burst(v.x, v.y - 4, chip ? "#ffb066" : "#d2cbc2", chip ? 6 : 9, 85, chip ? 5 : 7); ring(v.x, v.y, chip ? "#ffb066" : "#cfd6e4", 40);
      if (!chip) ring(v.x, v.y, "#ffffff", 56);
      v.mood = "meh"; v.moodT = 1.1; v.squash = 0.3;
    }
  }

  // A line that hit nothing says so where it ended.
  function miss(at) {
    pop(at.x, at.y - 26, "Missed!", 25, "#ffb3a0", 1.2);
    parts.push({ cross: true, x: at.x, y: at.y, t: 0, life: 0.9 });
    ring(at.x, at.y, "#ffb3a0", 46); shake = Math.max(shake, 0.7);
  }
  // The marks, treats and fireworks as they are now, after a line was taken back.
  function sync(state) {
    state.enemies.forEach((e, i) => { views[i].mark = e.mark; });
    state.bones.forEach((b, i) => { if (!b.got) treats[i].t = -1; });
    rockets.forEach((b, i) => { b.lit = state.trails.some((t) => t.hits.some((h) => h.boom === i)); });
    pops = []; info = null;
  }
  // The pup is happy about a good turn, and puzzled when nothing worked.
  let joy = 0, puzzled = 0;
  const cheer = (good, text) => {
    if (good) joy = 1; else puzzled = 1;
    if (text) pop(M.x, M.y - 44, text, 24, good ? "#ffd23d" : "#d7c9f5", 1.1);
  };

  function showInfo(p) {
    const v = views.find((n) => n.alive && Math.hypot(n.x - p.x, n.y - p.y) <= n.r + 4);
    if (!v) return false;
    info = { v, text: `${creature(v.type).name}: ${(v.traits || [v.badge]).slice(0, 3).map((t) => E.ENEMIES[t].trait).join(" + ")}`, t: 0 };
    v.squash = 0.6;
    return true;
  }
  // A line can only start at the pup: wave when the player touches somewhere else.
  function startHere() {
    if (pops.some((p) => p.text === "Start here!")) return;
    mageCast = 1; ring(M.x, M.y + 10, "#ffd23d", 74);
    pop(M.x, M.y - 34, "Start here!", 25, "#ffd23d", 1.2);
  }

  // ---------- lines ----------
  // Joins the engine's small pieces into runs of one spell. Lines are drawn whole, with no holes.
  function runsOf(trail) {
    const runs = [];
    let run = null, d = 0;
    for (const p of trail.pieces) {
      if (!run || run.spell !== p.spell) {
        run = { spell: p.spell, pts: [{ x: p.a.x, y: p.a.y, d }] };
        runs.push(run);
      }
      d += Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y);
      run.pts.push({ x: p.b.x, y: p.b.y, d });
    }
    return runs;
  }
  // over: only a thin, see-through line, drawn on top of the creatures so no part of it is hidden
  function drawTrail(trail, alpha, from, over) {
    const runs = trail.runs || runsOf(trail);
    from = from || 0;
    let head = null;
    ctx.save();
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    ctx.lineCap = ctx.lineJoin = "round";
    const full = ctx.globalAlpha, beat = 1 + Math.sin(time * 5) * 0.1;
    for (const pass of over ? [2] : [0, 1, 2, 3]) for (const run of runs) {   // glow, paper edge, color, bright core
      let open = false;
      ctx.beginPath();
      for (let i = 1; i < run.pts.length; i++) {
        const a = run.pts[i - 1], b = run.pts[i];
        if (b.d < from) continue;
        if (!open) {
          const t = b.d > a.d ? clamp((from - a.d) / (b.d - a.d), 0, 1) : 0;
          const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
          ctx.moveTo(x, y); open = true;
          if (!head) head = { x, y, spell: run.spell };
        }
        ctx.lineTo(b.x, b.y);
      }
      const sp = SPELLS[run.spell];
      ctx.globalAlpha = full * [0.34, 1, 1, 0.85][pass];
      ctx.strokeStyle = [sp.color, PAPER, sp.color, sp.light][pass];
      ctx.lineWidth = [21 * beat, 10.5, 6.6, 2][pass];
      ctx.stroke();
    }
    ctx.restore();
    return head;
  }
  function spark(x, y, spell, size) {
    const sp = SPELLS[spell], r = (size || 6) + Math.sin(time * 20);
    for (const [rad, col] of [[r + 3, PAPER], [r, sp.color], [r * 0.5, sp.light]]) {
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fill();
    }
  }

  // While drawing: a bubble over the finger says what the spell is, or what it is about to become.
  function foretell(state) {
    const c = state.cast;
    let next = null;
    if (!c.reacted) {
      const close = (o, r) => Math.hypot(o.x - c.x, o.y - c.y) < r;
      const e = state.enemies.filter((q) => q.hp > 0 && q.mark && q.mark !== c.spell && !c.hit.has(q.id) && close(q, q.r + 46)).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
      const tile = (state.level.tiles || []).find((q, n) => q.el !== c.spell && !c.tiles.has(n) && close(q, E.TILE_R + 40));
      let other = e ? e.mark : tile ? tile.el : null;
      if (!other && state.level.trails) for (const t of state.trails) for (const p of t.pieces) if (!p.reacted && p.spell !== c.spell && !E.isSafe(c) && close(p.b, 40)) other = p.spell;
      if (other) next = E.react(c.spell, other);
    }
    const spell = next || (c.reacted ? c.spell : null);
    if (!spell || (!next && pops.some((q) => q.text === SPELLS[spell].name + "!"))) return;   // the big message is still up
    const text = SPELLS[spell].name + (next ? "?" : "");
    ctx.font = `18px ${FONT}`;
    const w = ctx.measureText(text).width + 50, side = (q) => clamp(q, w / 2 + 6, E.W - w / 2 - 6);
    const spots = [[c.x, c.y - 62], [c.x + 90, c.y], [c.x - 90, c.y], [c.x, c.y - 120], [c.x + 90, c.y + 60], [c.x - 90, c.y + 60]].map(([a, b]) => [side(a), b]);
    const goal = roomy(spots, w / 2) || [side(c.x), c.y > 110 ? c.y - 62 : c.y + 72];
    c.bubble = c.bubble || { x: goal[0], y: goal[1] };      // glides, so it never jumps about
    c.bubble.x += (goal[0] - c.bubble.x) * 0.22; c.bubble.y += (goal[1] - c.bubble.y) * 0.22;
    const { x, y } = c.bubble;
    ctx.save(); ctx.globalAlpha = next ? 0.86 : 1;
    ctx.fillStyle = PAPER; ctx.strokeStyle = SPELLS[spell].color; ctx.lineWidth = 4; if (next) ctx.setLineDash([7, 6]);
    ctx.beginPath(); roundRect(x - w / 2, y - 18, w, 36, 16); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
    stamp(sprite("icon" + spell, () => Art.SPELL_ICON[spell], BADGE_BOX), x - w / 2 + 21, y, 0.68, 0.68, 0, next ? 0.86 : 1);
    ctx.fillStyle = INK; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(text, x - w / 2 + 40, y + 1);
    ctx.restore();
  }

  // ---------- the ghost paw (plays the real rules on a copy of the level) ----------
  // Before every line it taps the element on the wheel. Levels of two turns show both.
  function startDemo(state) {
    if (!state.level.solution || !state.level.solution.length) return;
    endDemo();
    demo = { level: state.level, home: state.enemies.map((e) => ({ x: e.x, y: e.y, mark: e.mark, gone: e.hp <= 0 })) };
    rewind();
  }
  function rewind() {
    const casts = demo.level.solution.flatMap((turn, t) => turn.map(([el, pts], i) => ({ el, pts, turn: t, first: !i, last: i === turn.length - 1 })));
    Object.assign(demo, { state: E.createLevel(demo.level), casts, n: 0, step: "wait", wait: 0.7, pos: { x: E.MAGE.x + 46, y: E.MAGE.y - 40 }, el: demo.level.elements[0] });
    lookLike(demo.state.enemies.map((e) => ({ x: e.x, y: e.y, mark: e.mark, gone: false })));
    if (demo.level.solution.length > 1) pop(M.x, M.y - 76, "Turn 1", 27, "#fffdf6", 1.3);
  }
  const lookLike = (list) => list.forEach((q, i) => { const v = views[i]; if (v) { v.x = q.x; v.y = q.y; v.mark = q.mark; v.faded = q.gone; } });
  function endDemo() { if (demo) { lookLike(demo.home); views.forEach((v) => { v.faded = false; }); } demo = null; }
  function drawDemo(dt) {
    const d = demo, c = d.casts[d.n];
    const go = (x, y, speed) => {      // true once the paw is there
      const far = Math.hypot(x - d.pos.x, y - d.pos.y), k = far <= speed * dt ? 1 : speed * dt / far;
      d.pos.x += (x - d.pos.x) * k; d.pos.y += (y - d.pos.y) * k;
      return k === 1;
    };
    let press = false;
    if (d.wait > 0) { d.wait -= dt; press = d.step === "tapped"; }
    else if (d.step === "wait") d.step = wheel.items.length > 1 ? "wheel" : "home";
    else if (d.step === "wheel") {
      const it = wheel.items.find((q) => q.el === c.el), a = it.home;
      if (go(wheel.x + Math.cos(a) * wheel.r * 0.62, wheel.y + Math.sin(a) * wheel.r * 0.62, 330)) { d.el = c.el; d.step = "tapped"; d.wait = 0.5; ring(d.pos.x, d.pos.y, SPELLS[c.el].color, 34); }
    } else if (d.step === "tapped") d.step = "home";
    else if (d.step === "home") { if (go(E.MAGE.x, E.MAGE.y, 380)) { d.step = "draw"; d.leg = 1; E.beginCast(d.state, c.el, d.pos); } }
    else if (d.step === "draw") {
      const at = c.pts[d.leg], [tx, ty] = Array.isArray(at) ? at : [d.state.enemies[at.e].x, d.state.enemies[at.e].y];
      if (go(tx, ty, 250)) d.leg++;
      E.extendCast(d.state, d.pos);
      if (d.leg >= c.pts.length) {
        E.endCast(d.state); d.step = "ended"; d.wait = c.last ? 0.9 : 0.35;
        const all = d.level.elements, from = all.indexOf(d.el);     // the wand moves on by itself, as in the game
        d.el = all.map((_, i) => all[(from + i) % all.length]).find((el) => !d.state.used.includes(el)) || d.el;
      }
    } else if (d.step === "ended") {
      d.n++;
      if (c.last) {
        E.endTurn(d.state);
        if (d.n < d.casts.length) pop(M.x, M.y - 76, "Turn " + (c.turn + 2), 27, "#fffdf6", 1.3);
        for (const e of d.state.enemies) if (!e.hp && views[e.id] && !views[e.id].faded) burst(e.x, e.y, PAPER, 8, 110, 6);
        lookLike(d.state.enemies.map((e) => ({ x: e.x, y: e.y, mark: e.mark, gone: e.hp <= 0 })));
        d.step = "wait"; d.wait = d.n < d.casts.length ? 1.1 : 1.4;
        if (d.n >= d.casts.length) d.step = "over";
      } else d.step = "wait";
    } else if (d.step === "over") { rewind(); return; }
    d.state.enemies.forEach((e, i) => { if (views[i]) views[i].mark = e.hp ? e.mark : null; });
    for (const t of d.state.trails) drawTrail(t, 0.5);
    if (d.state.cast) drawTrail(d.state.cast, 0.55);
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.translate(d.pos.x, d.pos.y); if (press) ctx.scale(0.86, 0.86);
    ctx.fillStyle = SPELLS[d.n < d.casts.length ? d.casts[d.n].el : d.el].color;
    ctx.beginPath(); ctx.arc(0, 0, press ? 17 : 12, 0, TAU); ctx.fill();
    const hand = Art.path("M-6 2C-6 -6 6 -6 6 2V18L16 21C22 23 22 28 21 33L18 45H-6L-15 31C-17 26 -11 23 -6 28Z");
    ctx.lineJoin = "round"; ctx.fillStyle = PAPER; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.fill(hand); ctx.stroke(hand);
    ctx.restore();
  }

  // ---------- small pieces ----------
  function label(text, x, y, size, color) {
    ctx.font = `${size}px ${FONT}`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    ctx.lineWidth = size * 0.36 + 4; ctx.strokeStyle = PAPER; ctx.strokeText(text, x, y);
    ctx.lineWidth = size * 0.2 + 1.5; ctx.strokeStyle = INK; ctx.strokeText(text, x, y);
    ctx.fillStyle = color; ctx.fillText(text, x, y);
  }
  function roundRect(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  // Health bar with the trait badge: the badge is how players tell creatures apart, so it is big.
  function bar(v, hp, x, y) {
    const badges = v.traits && v.traits.length ? v.traits : [v.badge];
    if (badges.length > 1 || v.boss) { manyBadges(v, badges, hp, x, y); return; }
    const type = badges[0], w = 37, left = x + 1;
    hp *= 10 / v.max;
    const pill = (g, color) => { ctx.fillStyle = color; ctx.beginPath(); roundRect(left - g - 8, y - 4.5 - g, w + 8 + g * 2, 9 + g * 2, 4.5 + g); ctx.fill(); };
    pill(4, PAPER); pill(2.2, INK); pill(0, "#f3e4c4");
    if (hp > 0.05) {
      const f = w * clamp(hp / 10, 0, 1);
      ctx.fillStyle = "#6fd12c"; ctx.beginPath(); roundRect(left, y - 4.5, Math.max(6, f), 9, 4.5); ctx.fill();
      ctx.fillStyle = "#bdf583"; ctx.beginPath(); roundRect(left + 2, y - 3.1, Math.max(2, f - 5), 2.6, 1.3); ctx.fill();
    }
    stamp(sprite("badge" + type, () => Art.badge(type), BADGE_BOX), left - 23, y - 1, 0.84, 0.84);
  }
  // Double badges stand side by side over a longer bar. A boss shows all of its badges: the
  // first two are open, the others wait their turn.
  function manyBadges(v, badges, hp, x, y) {
    const n = badges.length, w = v.boss ? 96 : 50, f = clamp(hp / v.max, 0, 1), top = v.boss ? y - 8 : y;
    ctx.fillStyle = PAPER; ctx.beginPath(); roundRect(x - w / 2 - 4, top - 1, w + 8, 16, 8); ctx.fill();
    ctx.fillStyle = INK; ctx.beginPath(); roundRect(x - w / 2 - 2, top + 1, w + 4, 12, 6); ctx.fill();
    ctx.fillStyle = "#6fd12c"; ctx.beginPath(); roundRect(x - w / 2, top + 3, Math.max(6, w * f), 8, 4); ctx.fill();
    ctx.fillStyle = INK;
    for (let i = 1; i < v.max / 10; i++) ctx.fillRect(x - w / 2 + w * i / (v.max / 10) - 1, top + 3, 2, 8);
    const gap = v.boss ? 31 : 33;
    badges.forEach((type, i) => {
      const open = !v.boss || i < 2, k = open ? 0.82 : 0.56, bx = x + (i - (n - 1) / 2) * gap;
      stamp(sprite("badge" + type, () => Art.badge(type), BADGE_BOX), bx, top - 13 + (open ? Math.sin(time * 3 + i) * 1.2 * (v.boss ? 1 : 0) : 3), k, k, 0, open ? 1 : 0.72);
    });
  }
  // Treats, walls, puddles and fireworks
  const TILE_BOX = { w: 76, h: 60, ox: 38, oy: 30 }, BLOCK_BOX = { w: 44, h: 40, ox: 22, oy: 20 }, BONE_BOX = { w: 64, h: 40, ox: 32, oy: 20 }, ROCKET_BOX = { w: 60, h: 74, ox: 30, oy: 36 };
  function drawFloor(state) {
    for (const t of state.level.tiles || []) {
      const p = 1 + Math.sin(time * 2.4 + t.x) * 0.025;
      stamp(sprite("tile" + t.el, Extras.TILE[t.el], TILE_BOX), t.x, t.y, p, 2 - p);
    }
    for (const b of rockets) if (!b.gone) {     // everyone inside this ring gets hit
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(time * 0.25);
      ctx.fillStyle = "rgba(255,226,120,.13)"; ctx.beginPath(); ctx.arc(0, 0, E.BLAST_R, 0, TAU); ctx.fill();
      ctx.setLineDash([10, 11]); ctx.lineCap = "round"; ctx.lineWidth = 3.4; ctx.strokeStyle = b.lit ? "#ff7a45" : "rgba(255,253,246,.85)"; ctx.stroke();
      ctx.restore();
    }
  }
  function drawWalls(state) {
    for (const [x1, y1, x2, y2] of state.level.walls || []) {
      const l = Math.hypot(x2 - x1, y2 - y1), n = Math.max(1, Math.round(l / 19)), sp = sprite("block" + land, Extras.BLOCK[land] || Extras.BLOCK[1], BLOCK_BOX);
      const list = Array.from({ length: n + 1 }, (_, i) => [x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n, i]);
      if (y2 < y1) list.reverse();
      for (const [x, y] of list) ground(x, y + 11, 15);
      for (const [x, y, i] of list) stamp(sp, x, y, i % 2 ? 0.92 : -0.92, i % 3 ? 0.92 : 0.86);
    }
  }
  function drawThings(dt) {
    treats.forEach((b, i) => {
      if (b.t > 0.5) return;
      if (b.t < 0) {
        const s = 0.8 + Math.sin(time * 3 + i) * 0.03;
        ground(b.x, b.y + 15, 15);
        stamp(sprite("bone", Extras.bone, BONE_BOX), b.x, b.y - 2 + Math.sin(time * 2.6 + i * 1.3) * 2.4, s, s, -0.35 + Math.sin(time * 1.7 + i) * 0.08);
        return;
      }
      b.t += dt; const q = clamp(b.t / 0.5, 0, 1), k = q * q;      // home to the pup
      stamp(sprite("bone", Extras.bone, BONE_BOX), b.x + (M.x - b.x) * k, b.y + (M.y + 10 - b.y) * k - Math.sin(q * Math.PI) * 40, 0.8 - q * 0.35, 0.8 - q * 0.35, q * 7);
    });
    for (const b of rockets) if (!b.gone) {
      ground(b.x, b.y + 27, 15);
      const s = 0.82, a = b.lit ? Math.sin(time * 34) * 0.07 : Math.sin(time * 1.8 + b.x) * 0.04;
      stamp(sprite("rocket", Extras.rocket, ROCKET_BOX), b.x, b.y - 3, s, s, a);
      if (b.lit && Math.random() < 0.5) splash(b.x + 19, b.y - 3, "fire", 1, 60, 5);
    }
  }
  const BADGE_BOX = { w: 60, h: 60, ox: 30, oy: 30 };
  function wolfArrow(e) {
    const to = E.nextStop(e);
    if (!to) return;
    const d = Math.hypot(to.x - e.x, to.y - e.y), ux = (to.x - e.x) / d, uy = (to.y - e.y) / d;
    ctx.save();
    ctx.lineCap = ctx.lineJoin = "round";
    // landing spot
    ground(to.x, to.y + 14, 24, 0.4);
    const s = Math.min(34, d * 0.45), nudge = Math.sin(time * 5) * 2;
    const ax = e.x + ux * s, ay = e.y + uy * s, bx = to.x - ux * (2 - nudge), by = to.y - uy * (2 - nudge);
    const head = () => {
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
      ctx.moveTo(bx - ux * 13 - uy * 10, by - uy * 13 + ux * 10); ctx.lineTo(bx, by);
      ctx.lineTo(bx - ux * 13 + uy * 10, by - uy * 13 - ux * 10); ctx.stroke();
    };
    ctx.strokeStyle = PAPER; ctx.lineWidth = 12; head();
    ctx.strokeStyle = INK; ctx.lineWidth = 8; head();
    ctx.strokeStyle = "#ffc846"; ctx.lineWidth = 3.6; head();
    ctx.restore();
  }

  function drawEnemy(v, dt) {
    // creatures unfold from the ground like a pop-up book
    let up = 1;
    if (v.born < 1) {
      v.born += dt * 2.6;
      if (v.born <= 0) return;
      const q = Math.min(1, v.born); up = 1 + 2.4 * Math.pow(q - 1, 3) + 1.4 * Math.pow(q - 1, 2);
    }
    if (v.moodT > 0 && (v.moodT -= dt) <= 0) v.mood = null;
    v.squash = Math.max(0, v.squash - dt * 3.2);
    v.bar += (v.hp - v.bar) * Math.min(1, dt * 14);
    let hop = 0, lunge = 0;
    if (v.jump) {
      v.jump.t += dt / 0.4;
      const t = Math.min(1, v.jump.t), k = t * t * (3 - 2 * t), { from, to } = v.jump;
      v.x = from.x + (to.x - from.x) * k; v.y = from.y + (to.y - from.y) * k;
      hop = -Math.sin(t * Math.PI) * 26;
      if (t >= 1) { v.jump = null; v.squash = 0.5; }
    }
    if (attackT >= 0) lunge = Math.sin(clamp(attackT * 1.7 - (v.id % 3) * 0.16, 0, 1) * Math.PI);
    const phase = time * 3 + v.seed, breathe = Math.sin(phase) * 0.022;
    const wob = Math.sin(v.squash * 14) * v.squash * 0.22;
    let sx = 1 + breathe + wob, sy = 1 - breathe - wob;
    const flies = creature(v.type).flies;
    if (flies) { hop += Math.sin(phase) * 3 - 3; sx = 1 + Math.sin(time * 9 + v.seed) * 0.05 + wob; }
    let mood = attackT >= 0 ? "attack" : v.mood || creature(v.type).rest;
    if (!v.mood && attackT < 0 && (time * 0.8 + v.seed) % 4 < 0.5) mood = mood === "joy" ? "open" : "joy";
    const cracked = v.type === "rock" && v.hp <= 5;
    sy *= Math.max(0.02, up);
    const sp = face(v.type, mood, cracked);
    const big = v.boss ? 1.62 : 1;
    if (v.dress > 0) { v.dress -= dt * 3; sx *= Math.cos(Math.max(0, v.dress) * Math.PI * 2); }
    const feet = (flies ? 0 : 32) * big, y = v.y + hop + lunge * 26;
    ground(v.x, v.y + 33 * big + lunge * 26, (flies ? 20 : 30) * big * (1 + hop / 90));
    sx *= big; sy *= big;
    stamp(sp, v.x, y + feet * (1 - sy / big), sx, sy, lunge * 0.12);
    if (up < 0.9) return;
    if (v.boss) stamp(sprite("crown", Extras.crown, BADGE_BOX), v.x + 4, y - 62, 1, 1, Math.sin(time * 2) * 0.05);
    bar(v, v.bar, v.x, v.boss ? y - 78 : y - 45);
    if (v.next) {     // the badge it will wear next turn
      ctx.save(); ctx.translate(v.x - 33, y + 19);
      stamp(sprite("swap", Extras.swap, TILE_BOX), 0, 0, 0.95, 0.95, Math.sin(time * 2) * 0.25);
      ctx.restore();
      stamp(sprite("badge" + v.next, () => Art.badge(v.next), BADGE_BOX), v.x - 33, y + 40, 0.5, 0.5);
    }
    if (v.mark) {
      v.markT = Math.min(1, v.markT + dt * 5);   // lands like a rubber stamp
      const pulse = (1 + Math.sin(time * 4 + v.seed) * 0.05) * (1 + (1 - v.markT) * 1.6);
      ctx.save(); ctx.translate(v.x + 28 * (v.boss ? 1.7 : 1), y + 22 * (v.boss ? 1.6 : 1)); ctx.scale(pulse, pulse);
      for (const [r, col] of [[14.5, PAPER], [12.5, INK], [10, SPELLS[v.mark].slice]]) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); }
      ctx.scale(0.58, 0.58); Art.draw(ctx, Art.ELEMENT[v.mark]);
      ctx.restore();
    }
  }
  function drawGhostEnemy(g) {   // paper flip, then pop
    const t = g.t / 0.6, flip = Math.cos(t * Math.PI * 3);
    const grow = (t < 0.75 ? 1 + t * 0.25 : 1.2 + (t - 0.75) * 2) * (g.v.boss ? 1.6 : 1);
    const sp = face(g.type, "hurt", false);
    stamp(sp, g.x, g.y - Math.sin(Math.min(1, t) * Math.PI) * 22, flip * grow, grow, 0, t < 0.75 ? 1 : Math.max(0, 1 - (t - 0.75) * 4));
    if (t < 0.6) bar(g.v, 0, g.x, g.y - (g.v.boss ? 78 : 45));
  }

  // ---------- the hero ----------
  const TAIL_BOX = { w: 80, h: 64, ox: 62, oy: 50 };
  let wag = 0;
  const MAGE_BOX = { w: 156, h: 160, ox: 66, oy: 12 };
  function drawMage(element, dt) {
    mageCast = Math.max(0, mageCast - dt * 3);
    joy = Math.max(0, joy - dt * 0.9); puzzled = Math.max(0, puzzled - dt * 1.1);
    const b = Math.sin(time * 2.6) * 0.014 + Math.sin(mageCast * Math.PI) * 0.07;
    const jump = calm.matches ? 0 : Math.abs(Math.sin(joy * Math.PI * 3)) * 20 * Math.min(1, joy * 2), tilt = calm.matches ? 0 : Math.sin(puzzled * Math.PI) * 0.13;
    ctx.save(); ctx.translate(M.x, M.y + 60 - jump); ctx.rotate(tilt); ctx.translate(-M.x, -M.y - 60);
    const sp = sprite("mage" + element, () => Art.mage(element, { tail: false }), MAGE_BOX);
    const px = M.x - 5, py = M.y - 6 + 120 * 0.88 * b, tail = Art.mageTail;
    stamp(sp, px, py, 0.88 * (1 + b), 0.88 * (1 - b));
    // the tail wags, and faster when a spell flies
    wag += dt * (6 + mageCast * 16 + (show ? 9 : 0) + joy * 22);
    ctx.save(); ctx.translate(px + tail.x * 0.88, py + tail.y * 0.88 * (1 - b)); ctx.rotate(Math.sin(wag) * 0.17);
    stamp(sprite("tail", () => tail.shapes, TAIL_BOX), 0, 0, 0.88, 0.88);
    ctx.restore();
    const x = M.x - 5 + 67 * 0.88, y = M.y - 6 + 41 * 0.88;   // wand tip
    ctx.save(); ctx.translate(x, y); ctx.lineCap = "round"; ctx.lineWidth = 3.4;
    for (let i = 0; i < 4; i++) {
      const a = -Math.PI / 2 - 0.75 + i * 0.5, r = 18 + Math.sin(time * 6 + i) * 1.6 + mageCast * 8;
      ctx.strokeStyle = PAPER; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); ctx.lineTo(Math.cos(a) * (r + 6), Math.sin(a) * (r + 6)); ctx.stroke();
      ctx.strokeStyle = SPELLS[element].slice; ctx.lineWidth = 3.6; ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
  }
  // ---------- the element wheel ----------
  // Each element has a home direction that never moves. The slice you are nearest to
  // swells, so it becomes the easy one to hit.
  const wheel = { x: 294, y: 554, r: 44, items: [], focus: null, no: 0 };
  function setWheel(elements) {
    const n = elements.length;
    wheel.items = elements.map((el, i) => ({
      el, grow: 0,
      home: n === 1 ? -Math.PI / 2 : n === 2 ? (i ? 0 : Math.PI) : [-Math.PI * 5 / 6, -Math.PI / 6, Math.PI / 2][i],
    }));
    wheel.focus = null;
  }
  const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  // Which slice a point is nearest to: null if away from the wheel, "hub" in the middle.
  function wheelAt(p, dragging) {
    const dx = p.x - wheel.x, dy = p.y - wheel.y, d = Math.hypot(dx, dy);
    if (d > wheel.r * (dragging ? 2.2 : 1.32)) return null;
    if (d < 13 && !dragging) return "hub";
    if (d < 6) return wheel.focus;
    let best = null, gap = 9;
    for (const it of wheel.items) {
      // the slice already swollen is a little stickier
      const g = Math.abs(turn(Math.atan2(dy, dx) - it.home)) - (it.el === wheel.focus ? 0.22 : 0);
      if (g < gap) { gap = g; best = it.el; }
    }
    return best;
  }
  function drawWheel(element, dt, state) {
    const { y, r, items } = wheel, spent = (el) => state.used.includes(el);
    wheel.no = Math.max(0, wheel.no - dt * 3);
    const x = wheel.x + Math.sin(wheel.no * 20) * wheel.no * 5;
    for (const it of items) {
      const want = spent(it.el) ? -0.35 : it.el === wheel.focus ? 1 : wheel.focus ? 0 : it.el === element ? 0.45 : 0;
      it.grow += (want - it.grow) * Math.min(1, dt * 16);
    }
    ctx.save();
    ctx.translate(x, y); ctx.lineJoin = "round";
    ctx.fillStyle = "rgba(40,60,20,.3)"; ctx.beginPath(); ctx.arc(0, 4, r + 7, 0, TAU); ctx.fill();
    ctx.fillStyle = "#7a4a2c"; ctx.beginPath(); ctx.arc(0, 0, r + 6, 0, TAU); ctx.fill();
    ctx.fillStyle = PAPER; ctx.beginPath(); ctx.arc(0, 0, r + 3, 0, TAU); ctx.fill();
    // a swollen slice pushes its edges into its neighbours
    const n = items.length, half = Math.PI / n;
    const order = items.slice().sort((a, b) => a.grow - b.grow);
    for (const it of order) {
      const wide = n === 1 ? Math.PI : half * (1 + it.grow * (n === 2 ? 0.28 : 0.42)), out = r * (1 + it.grow * 0.3);
      const slice = () => { ctx.beginPath(); if (n > 1) ctx.moveTo(0, 0); ctx.arc(0, 0, out, it.home - wide, it.home + wide); ctx.closePath(); };
      if (it.grow > 0.05) { slice(); ctx.lineWidth = 11; ctx.strokeStyle = "#7a4a2c"; ctx.stroke(); }
      slice(); ctx.lineWidth = 5; ctx.strokeStyle = PAPER; ctx.stroke();
      ctx.fillStyle = spent(it.el) ? "#b9ab96" : SPELLS[it.el].slice; ctx.fill();
      if (it.el !== element && it.el !== wheel.focus && !spent(it.el)) { ctx.fillStyle = "rgba(255,250,235,.28)"; ctx.fill(); }
      const c = out * (n === 1 ? 0 : 0.62), k = (n === 1 ? 1.5 : 1) * (1 + it.grow * 0.55);
      ctx.save(); ctx.translate(Math.cos(it.home) * c, Math.sin(it.home) * c); ctx.scale(k, k);
      if (spent(it.el)) ctx.globalAlpha = 0.35;   // already cast this turn
      Art.draw(ctx, Art.ELEMENT[it.el]); ctx.restore();
    }
    if (n > 1) {
      for (const [q, col] of [[13, PAPER], [11, "#7a4a2c"], [8.6, "#fff8e8"]]) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, q, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = "#5b3a26"; ctx.lineWidth = 2.1; ctx.lineCap = "round";
      ctx.stroke(Art.path("M-4.5 -1A4.6 4.6 0 0 1 3.5 -3M4 -6V-2.700H0.700M4.5 1A4.6 4.6 0 0 1 -3.5 3M-4 6V2.700H-0.7"));
    }
    ctx.restore();
  }

  // ---------- flying bits: flames, drops, swirls, puffs and shards ----------
  function drawBit(p, k, dt) {
    if (p.turn) { const c = Math.cos(p.turn * dt), s = Math.sin(p.turn * dt), vx = p.vx * c - p.vy * s; p.vy = p.vx * s + p.vy * c; p.vx = vx; }
    p.vx *= 1 - 2.6 * dt; p.vy = p.vy * (1 - 2.6 * dt) + p.pull * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    ctx.translate(p.x, p.y); ctx.lineCap = ctx.lineJoin = "round";
    ctx.globalAlpha = Math.min(1, k * 2.2);
    const s = p.r * (p.kind === "puff" ? 1.7 - 0.7 * k : 0.35 + 0.65 * k);
    ctx.beginPath();
    if (p.kind === "flame" || p.kind === "drop") {
      ctx.rotate(p.kind === "flame" ? Math.sin(p.t * 14 + p.spin) * 0.3 : Math.atan2(p.vy, p.vx) + Math.PI / 2);
      ctx.moveTo(0, -s * 1.5); ctx.bezierCurveTo(s * 0.5, -s * 0.6, s, -s * 0.1, s * 0.85, s * 0.45);
      ctx.bezierCurveTo(s * 0.6, s * 1.15, -s * 0.6, s * 1.15, -s * 0.85, s * 0.45); ctx.bezierCurveTo(-s, -s * 0.1, -s * 0.5, -s * 0.6, 0, -s * 1.5);
      ctx.lineWidth = 2.4; ctx.strokeStyle = PAPER; ctx.stroke(); ctx.fillStyle = p.color; ctx.fill();
      ctx.beginPath(); ctx.ellipse(p.kind === "flame" ? 0 : -s * 0.3, s * 0.4, s * 0.36, s * 0.4, 0, 0, TAU); ctx.fillStyle = p.light; ctx.fill();
    } else if (p.kind === "puff") {
      ctx.arc(0, 0, s, 0, TAU); ctx.fillStyle = p.color; ctx.fill();
      ctx.beginPath(); ctx.arc(-s * 0.25, -s * 0.28, s * 0.55, 0, TAU); ctx.fillStyle = "#fff"; ctx.globalAlpha *= 0.7; ctx.fill();
    } else if (p.kind === "shard") {
      ctx.rotate(p.spin + p.t * 3);
      ctx.moveTo(0, -s * 1.5); ctx.lineTo(s * 0.6, 0); ctx.lineTo(0, s * 1.5); ctx.lineTo(-s * 0.6, 0); ctx.closePath();
      ctx.lineWidth = 2.4; ctx.strokeStyle = PAPER; ctx.stroke(); ctx.fillStyle = p.color; ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, -s * 1.5); ctx.lineTo(0, s * 1.5); ctx.lineTo(-s * 0.6, 0); ctx.closePath(); ctx.fillStyle = "#fff"; ctx.globalAlpha *= 0.75; ctx.fill();
    } else {
      ctx.rotate(p.spin + p.t * 9);
      ctx.arc(0, 0, s, 0, 3.9); ctx.lineWidth = s * 0.62 + 2.4; ctx.strokeStyle = PAPER; ctx.stroke();
      ctx.lineWidth = s * 0.62; ctx.strokeStyle = p.color; ctx.stroke();
    }
  }

  // ---------- one frame ----------
  // view: { element }
  function frame(dt, state, view) {
    if (!width) resize();
    if (!width) return;
    if (slow > 0) { slow -= dt; dt *= 0.28; }
    time += dt;
    if (warm.length) { const [type, mood] = warm.shift(); face(type, mood, false); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (ambient) ambient.draw(ctx, time, canvas.width, canvas.height, dpr);
    shake = Math.max(0, shake - dt * 5);
    const sh = calm.matches ? 0 : shake * 5;
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale,
      (offX + Math.sin(time * 90) * sh * scale) * dpr, (offY + Math.cos(time * 77) * sh * scale * 0.7) * dpr);
    zoom += ((slow > 0 ? 1 : 0) - zoom) * Math.min(1, dt * (slow > 0 ? 40 : 7));
    if (zoom > 0.002 && zoomAt) {
      const z = 1 + zoom * 0.09;
      ctx.translate(zoomAt.x, zoomAt.y); ctx.scale(z, z); ctx.translate(-zoomAt.x, -zoomAt.y);
    }

    const alive = views.filter((v) => v.alive).sort((a, b) => a.y - b.y);
    drawFloor(state);
    drawWalls(state);
    if (!show) for (const v of alive) if (!v.faded) wolfArrow((demo && demo.state ? demo.state : state).enemies[v.id]);

    const quiet = state.level.trails ? 1 : 0.62;   // early levels: lines do not touch each other yet
    let sparkAt = null;
    if (show) {
      show.lines.forEach((l, i) => {
        if (i < show.line) return;
        l.trail.runs = l.trail.runs || runsOf(l.trail);
        const head = drawTrail(l.trail, i > show.line ? quiet : 1, l.at);
        if (i === show.line && l.at) sparkAt = head;
      });
    } else {
      for (const t of state.trails) { t.runs = t.runs || runsOf(t); drawTrail(t, quiet); }
      if (state.cast) drawTrail(state.cast);
    }

    drawThings(dt);
    for (const v of alive) {
      if (v.faded) { ctx.save(); ctx.globalAlpha = 0.28; stamp(face(v.type, "hurt", false), v.x, v.y, 1, 1, 0, 0.28); ctx.restore(); } else drawEnemy(v, dt);
    }
    if (show) show.lines.forEach((l, i) => { if (i >= show.line) drawTrail(l.trail, 0.7, l.at, true); });
    else { for (const t of state.trails) drawTrail(t, 0.7, 0, true); if (state.cast) drawTrail(state.cast, 0.8, 0, true); }
    if (attackT >= 0) attackT += dt;
    for (const g of ghosts) g.t += dt;
    ghosts = ghosts.filter((g) => g.t < 0.6);
    ghosts.forEach(drawGhostEnemy);
    if (sparkAt) {
      if (Math.random() < 0.7) splash(sparkAt.x, sparkAt.y, sparkAt.spell, 1, 40, 5.5);
      spark(sparkAt.x, sparkAt.y, sparkAt.spell, 10);
    }
    drawMage(demo && demo.el || view.element, dt);
    drawWheel(demo && demo.el || view.element, dt, demo && demo.state || state);
    if (state.cast) {
      if (state.cast.live && Math.random() < 0.35) splash(state.cast.x, state.cast.y, state.cast.spell, 1, 26, 3.6);
      spark(state.cast.x, state.cast.y, state.cast.spell);
      if (state.cast.live) foretell(state);
    }

    for (const p of parts) {
      p.t += dt;
      const k = Math.max(0, 1 - p.t / p.life);
      ctx.save();
      if (p.ring) {
        ctx.globalAlpha = k; ctx.strokeStyle = p.color; ctx.lineWidth = 8 * k + 1;
        ctx.beginPath(); ctx.arc(p.x, p.y, 12 + (p.r - 12) * (1 - k * k), 0, TAU); ctx.stroke();
      } else if (p.ray) {
        const r = 40 + (1 - k * k) * 14;
        ctx.globalAlpha = Math.min(1, k * 2.5); ctx.translate(p.x, p.y); ctx.rotate(p.a + Math.PI / 2);
        const w = Art.path(`M-3 ${-r}L-5.5 ${-r - 15}H5.5L3 ${-r}Z`);
        ctx.lineJoin = "round"; ctx.strokeStyle = PAPER; ctx.lineWidth = 6; ctx.stroke(w); ctx.fillStyle = "#ffd23d"; ctx.fill(w);
      } else if (p.cross) {
        const s = 9 + (1 - k) * 4;
        ctx.globalAlpha = Math.min(1, k * 2); ctx.lineCap = "round";
        for (const [w, col] of [[10, PAPER], [5, "#7d746e"]]) {
          ctx.lineWidth = w; ctx.strokeStyle = col; ctx.beginPath();
          ctx.moveTo(p.x - s, p.y - s); ctx.lineTo(p.x + s, p.y + s); ctx.moveTo(p.x + s, p.y - s); ctx.lineTo(p.x - s, p.y + s); ctx.stroke();
        }
      } else if (p.kind !== "scrap") drawBit(p, k, dt);
      else {
        p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - 3 * dt; p.vy *= 1 - 3 * dt;
        ctx.translate(p.x, p.y); ctx.rotate(p.spin + p.t * 5); ctx.globalAlpha = Math.min(1, k * 2);
        ctx.fillStyle = p.color; const s = p.r * (0.4 + 0.6 * k);
        ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s, 0); ctx.lineTo(0, s); ctx.lineTo(-s, 0); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    parts = parts.filter((p) => p.t < p.life);

    if (demo) drawDemo(dt);

    for (const p of pops) {
      p.t += dt;
      const t = p.t / p.life, grow = p.t < 0.12 ? 0.5 + p.t / 0.12 * 0.7 : 1 + Math.max(0, 0.2 - (p.t - 0.12) * 2);
      ctx.save();
      ctx.globalAlpha = t > 0.7 ? Math.max(0, (1 - t) / 0.3) : 1;
      ctx.translate(p.x, p.y - 8 * t);
      ctx.scale(grow, grow);
      if (p.icon) { ctx.save(); ctx.translate(-p.half + 12, 0); stamp(sprite("badgeguard", () => Art.badge("guard"), BADGE_BOX), 0, 0, 0.52, 0.52); ctx.restore(); }
      label(p.text, p.icon ? 12 : 0, 0, p.size, p.color);
      ctx.restore();
    }
    pops = pops.filter((p) => p.t < p.life);

    if (info) {
      info.t += dt;
      if (info.t > 2.2 || !info.v.alive) info = null;
      else {
        ctx.font = `17px ${FONT}`;
        const v = info.v, w = ctx.measureText(info.text).width + 26, x = clamp(v.x, w / 2 + 6, E.W - w / 2 - 6), y = v.y + 50;
        ctx.save(); ctx.globalAlpha = Math.min(1, (2.2 - info.t) * 5);
        ctx.fillStyle = PAPER; ctx.strokeStyle = INK; ctx.lineWidth = 3;
        ctx.beginPath(); roundRect(x - w / 2, y - 15, w, 30, 13); ctx.fill(); ctx.stroke();
        ctx.fillStyle = INK; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(info.text, x, y + 0.5);
        ctx.restore();
      }
    }
    if (show) stepShow(dt);
  }

  return {
    attach, resize, toBoard, toScreen, setLevel, setWheel, wheel, wheelAt, onEvents, play, showInfo, frame,
    sync, cheer, say: (x, y, text) => pop(x, y, text, 25, "#ffd23d", 1.5), showDemo: startDemo, get demo() { return demo; }, attack: () => { attackT = 0; }, refuse: () => { wheel.no = 1; }, startHere,
  };
})();
