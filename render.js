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
  function resize(t, b, place) {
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
      id: e.id, type: e.type, x: e.x, y: e.y, hp: e.hp, bar: e.hp, mark: e.mark, markT: 1, alive: true,
      squash: 0, mood: null, moodT: 0, jump: null, seed: Math.random() * 9, born: -0.12 - e.id * 0.07,
    }));
    ghosts = []; parts = []; pops = [];
    shake = 0; attackT = -1; info = null; mageCast = 0; show = null; slow = 0; zoom = 0; hits = 0;
    demo = showDemo && state.level.solution ? { level: state.level, casts: state.level.solution[0].map(([el, pts]) =>
      [el, pts.map((q) => (Array.isArray(q) ? q : [state.enemies[q.e].x, state.enemies[q.e].y]))]) } : null;
    warm = [];
    for (const type of new Set(views.map((v) => v.type))) for (const mood of ["open", "joy", "hurt", "meh"]) warm.push([type, mood]);
  }
  const face = (type, mood, cracked) => sprite([land, type, mood, cracked ? 1 : 0].join(), () => {
    const c = creature(type);
    return c.shapes(mood).concat(cracked && c.cracks ? c.cracks : []);
  });

  // ---------- effects ----------
  function pop(x, y, text, size, color, life) { pops.push({ x, y, text, size, color, life: life || 0.9, t: 0 }); }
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
      if (ev.type === "launched") { demo = null; mageCast = 1; splash(ev.x, ev.y, ev.spell, 5, 60, 4); }
      else if (ev.type === "touched") { v.squash = 0.45; splash(v.x, v.y, ev.spell, 7, 95, 4.5); }
      else if (ev.type === "marked") { v.mark = ev.element; v.markT = 0; }
      else if (ev.type === "reacted") {
        if (v) v.mark = null;
        pop(ev.x, ev.y - 10, spell.name + "!", 27, spell.color, 1.15);
        splash(ev.x, ev.y, ev.spell, 14, 135, 7);
        ring(ev.x, ev.y, spell.color, 38);
      } else if (ev.type === "stopped") {
        pop(ev.x, ev.y - 8, "Fizzle!", 18, "#b3aaa4", 1);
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
      after: events.filter((e) => e.type === "moved"),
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
    for (const ev of show.after) { const v = views[ev.id]; if (v.alive) { v.jump = { from: ev.from, to: ev.to, t: 0 }; if (onLand) onLand(ev, 0); } }
    const { done, after } = show;
    if (after.length && !show.jumped) { show.jumped = true; show.after = []; show.wait = 0.42; return; }
    show = null;
    done();
  }
  function strike(ev) {
    const v = views[ev.id], spell = SPELLS[ev.spell];
    if (ev.type === "hit" && ev.strong) hits++;
    if (onLand) onLand(ev, hits);
    if (ev.type === "defeated") {
      v.alive = false;
      if (show && show.final === ev) { slow = 0.55; zoomAt = { x: v.x, y: v.y }; burst(v.x, v.y, "#ffd23d", 22, 230, 9); }
      ghosts.push({ type: v.type, x: v.x, y: v.y, hp: v.bar, t: 0 });
      burst(v.x, v.y, PAPER, 10, 130, 7);
      return;
    }
    v.hp = ev.hp;
    if (ev.strong) {
      pop(v.x, v.y - 26, "10", 42, "#ffd23d", 1);
      splash(v.x, v.y, ev.spell, 20, 200, 9);
      ring(v.x, v.y, spell.color, 60); rays(v.x, v.y, 5);
      shake = 1; v.mood = "hurt"; v.moodT = 0.6; v.squash = 1;
    } else {
      pop(v.x, v.y - 2, "Blocked!", 23, "#cfd6e4", 1.15);
      burst(v.x, v.y - 4, "#d2cbc2", 9, 85, 7); ring(v.x, v.y, "#cfd6e4", 34);
      v.mood = "meh"; v.moodT = 1.1; v.squash = 0.3;
    }
  }

  function showInfo(p) {
    const v = views.find((n) => n.alive && Math.hypot(n.x - p.x, n.y - p.y) <= E.HIT_R + 4);
    if (!v) return false;
    info = { v, text: `${creature(v.type).name}: ${E.ENEMIES[v.type].trait}`, t: 0 };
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
  function drawTrail(trail, alpha, from) {
    const runs = trail.runs || runsOf(trail);
    from = from || 0;
    let head = null;
    ctx.save();
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    ctx.lineCap = ctx.lineJoin = "round";
    for (const pass of [0, 1]) for (const run of runs) {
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
      ctx.strokeStyle = [PAPER, sp.color][pass];
      ctx.lineWidth = [8.5, 4.6][pass];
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

  // ---------- the ghost finger (plays the real rules on a copy of the level) ----------
  function drawDemo(dt) {
    if (!demo.state) Object.assign(demo, { state: E.createLevel(demo.level), cast: 0, wait: 0.7, pos: null });
    const casts = demo.casts, [element, pts] = casts[demo.cast];
    if (!demo.pos) { demo.pos = { x: pts[0][0], y: pts[0][1] }; demo.leg = 1; }
    if (demo.wait > 0) demo.wait -= dt;
    else if (demo.done) {
      demo.done = false; demo.pos = null; demo.wait = 0.4; demo.cast++;
      if (demo.cast >= casts.length) { demo.state = null; return; }
      demo.pos = { x: casts[demo.cast][1][0][0], y: casts[demo.cast][1][0][1] }; demo.leg = 1;
    } else {
      if (demo.leg === 1 && !demo.state.cast) E.beginCast(demo.state, element, demo.pos);
      let move = 250 * dt;
      while (move > 0 && demo.leg < pts.length) {
        const [tx, ty] = pts[demo.leg], d = Math.hypot(tx - demo.pos.x, ty - demo.pos.y);
        const k = d <= move ? 1 : move / d;
        demo.pos.x += (tx - demo.pos.x) * k; demo.pos.y += (ty - demo.pos.y) * k;
        move -= d;
        if (k === 1) demo.leg++;
        E.extendCast(demo.state, demo.pos);
      }
      if (demo.leg >= pts.length) { E.endCast(demo.state); demo.done = true; demo.wait = 0.8; }
    }
    for (const t of demo.state.trails) drawTrail(t, 0.42);
    if (demo.state.cast) drawTrail(demo.state.cast, 0.45);
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.translate(demo.pos.x, demo.pos.y);
    ctx.fillStyle = SPELLS[casts[demo.cast][0]].color;
    ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.fill();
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
  function bar(type, hp, x, y) {
    const w = 37, left = x + 1;
    const pill = (g, color) => { ctx.fillStyle = color; ctx.beginPath(); roundRect(left - g - 8, y - 4.5 - g, w + 8 + g * 2, 9 + g * 2, 4.5 + g); ctx.fill(); };
    pill(4, PAPER); pill(2.2, INK); pill(0, "#f3e4c4");
    if (hp > 0.05) {
      const f = w * clamp(hp / 10, 0, 1);
      ctx.fillStyle = "#6fd12c"; ctx.beginPath(); roundRect(left, y - 4.5, Math.max(6, f), 9, 4.5); ctx.fill();
      ctx.fillStyle = "#bdf583"; ctx.beginPath(); roundRect(left + 2, y - 3.1, Math.max(2, f - 5), 2.6, 1.3); ctx.fill();
    }
    stamp(sprite("badge" + type, () => Art.badge(type), BADGE_BOX), left - 23, y - 1, 0.84, 0.84);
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
    const feet = flies ? 0 : 32, y = v.y + hop + lunge * 26;
    ground(v.x, v.y + 33 + lunge * 26, (flies ? 20 : 30) * (1 + hop / 90));
    stamp(sp, v.x, y + feet * (1 - sy), sx, sy, lunge * 0.12);
    if (up < 0.9) return;
    bar(v.type, v.bar, v.x, y - 45);
    if (v.mark) {
      v.markT = Math.min(1, v.markT + dt * 5);   // lands like a rubber stamp
      const pulse = (1 + Math.sin(time * 4 + v.seed) * 0.05) * (1 + (1 - v.markT) * 1.6);
      ctx.save(); ctx.translate(v.x + 28, y + 22); ctx.scale(pulse, pulse);
      for (const [r, col] of [[14.5, PAPER], [12.5, INK], [10, SPELLS[v.mark].slice]]) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); }
      ctx.scale(0.58, 0.58); Art.draw(ctx, Art.ELEMENT[v.mark]);
      ctx.restore();
    }
  }
  function drawGhostEnemy(g) {   // paper flip, then pop
    const t = g.t / 0.6, flip = Math.cos(t * Math.PI * 3);
    const grow = t < 0.75 ? 1 + t * 0.25 : 1.2 + (t - 0.75) * 2;
    const sp = face(g.type, "hurt", false);
    stamp(sp, g.x, g.y - Math.sin(Math.min(1, t) * Math.PI) * 22, flip * grow, grow, 0, t < 0.75 ? 1 : Math.max(0, 1 - (t - 0.75) * 4));
    if (t < 0.6) bar(g.type, g.hp * Math.max(0, 1 - t * 3), g.x, g.y - 45);
  }

  // ---------- the hero ----------
  const TAIL_BOX = { w: 80, h: 64, ox: 62, oy: 50 };
  let wag = 0;
  const MAGE_BOX = { w: 156, h: 160, ox: 66, oy: 12 };
  function drawMage(element, dt) {
    mageCast = Math.max(0, mageCast - dt * 3);
    const b = Math.sin(time * 2.6) * 0.014 + Math.sin(mageCast * Math.PI) * 0.07;
    const sp = sprite("mage" + element, () => Art.mage(element, { tail: false }), MAGE_BOX);
    const px = M.x - 5, py = M.y - 6 + 120 * 0.88 * b, tail = Art.mageTail;
    stamp(sp, px, py, 0.88 * (1 + b), 0.88 * (1 - b));
    // the tail wags, and faster when a spell flies
    wag += dt * (6 + mageCast * 16 + (show ? 9 : 0));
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
    if (!show) for (const v of alive) wolfArrow(state.enemies[v.id]);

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

    for (const v of alive) drawEnemy(v, dt);
    if (attackT >= 0) attackT += dt;
    for (const g of ghosts) g.t += dt;
    ghosts = ghosts.filter((g) => g.t < 0.6);
    ghosts.forEach(drawGhostEnemy);
    if (sparkAt) {
      if (Math.random() < 0.7) splash(sparkAt.x, sparkAt.y, sparkAt.spell, 1, 40, 5.5);
      spark(sparkAt.x, sparkAt.y, sparkAt.spell, 10);
    }
    drawMage(view.element, dt);
    drawWheel(view.element, dt, state);
    if (state.cast) {
      if (state.cast.live && Math.random() < 0.35) splash(state.cast.x, state.cast.y, state.cast.spell, 1, 26, 3.6);
      spark(state.cast.x, state.cast.y, state.cast.spell);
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
      const half = p.text.length * p.size * 0.32 + 4;
      ctx.translate(clamp(p.x, half, E.W - half), p.y - 22 * t);
      ctx.scale(grow, grow);
      label(p.text, 0, 0, p.size, p.color);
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
    attack: () => { attackT = 0; }, refuse: () => { wheel.no = 1; }, startHere,
  };
})();
