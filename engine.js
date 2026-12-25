"use strict";
// All game rules live here. No drawing, no DOM, no timers.
// The game and tests.js call exactly the same functions.
(function (root) {
  const W = 360, H = 620;     // enemies stand above y = 370, the mage stands below
  const MAGE = { x: 180, y: 500 };          // every spell starts here
  const SAFE = { x: 180, y: 545, r: 148 };  // the invisible safe circle all around her
  const HIT_R = 32;         // enemy hit circle
  const REARM = 20;         // distance before a crossed trail counts again
  const STEP = 2;           // the spec allows 4 or less
  const CASTS_PER_TURN = 2;   // and each element only once per turn
  const MAX_HEARTS = 10;
  const ELEMENTS = ["fire", "water", "wind"];

  const REACTIONS = {
    "fire+water": "steam", "fire+wind": "firestorm", "water+wind": "ice",
  };
  const PARTS = {
    fire: ["fire"], water: ["water"], wind: ["wind"],
    steam: ["fire", "water"], firestorm: ["fire", "wind"], ice: ["water", "wind"],
  };
  const ENEMIES = {
    treant: { name: "Treant", trait: "Leafy", beatenBy: "fire" },
    rock: { name: "Rock golem", trait: "Stone", beatenBy: "water" },
    bat: { name: "Bat", trait: "Flying", beatenBy: "wind" },
    guard: { name: "Guard", trait: "Shielded", beatenBy: "steam" },
    rats: { name: "Chipmunk pack", trait: "Swarm", beatenBy: "firestorm" },
    wolf: { name: "Wolf", trait: "Fast", beatenBy: "ice" },
  };
  // The extras a level can have:
  //   bones: [[x, y]]           treats to fetch with any line. The level is not won without them
  //   walls: [[x1, y1, x2, y2]] a spell that touches one stops there
  //   tiles: [{el, x, y}]       a puddle, embers or a wind vent. Changes a pure spell once, never stops it
  //   booms: [[x, y]]           a firework. Pure fire lights it, and everyone near it takes one big hit
  //   casts: 1                  only one line per turn
  // An enemy can have traits: [types] (one big hit each), costumes: [types] (changes after every
  // turn) or boss: true (large, and only its first two traits can be hit in a turn).
  const BONE_R = 26, BOOM_R = 26, BLAST_R = 105, TILE_R = 30, WALL_R = 8, BOSS_R = 52;
  const react = (a, b) => REACTIONS[[a, b].sort().join("+")];

  // ---------- geometry ----------
  // Every point is snapped to a 1/1024 grid. Products of such numbers are exact
  // in floating point, so "which side of the line" is never a rounding guess.
  const snap = (v) => Math.round(v * 1024) / 1024;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const toPoint = (p) => (Array.isArray(p) ? { x: p[0], y: p[1] } : { x: p.x, y: p.y });
  const lerp = (a, b, t) => ({ x: snap(a.x + (b.x - a.x) * t), y: snap(a.y + (b.y - a.y) * t) });
  const near = (p, c, r) => (p.x - c.x) ** 2 + (p.y - c.y) ** 2 <= r * r;

  // Where along P->Q (0..1) it crosses A->B, or -1. A point exactly on a line is
  // settled by pretending the trail is shifted by a tiny fixed amount. This means
  // passing through a joint counts once, and running along a line counts as nothing.
  function crossing(p, q, a, b) {
    const abx = b.x - a.x, aby = b.y - a.y, pqx = q.x - p.x, pqy = q.y - p.y;
    const tieT = aby || -abx, tieS = -pqy || pqx;
    const sp = abx * (p.y - a.y) - aby * (p.x - a.x);
    const sq = abx * (q.y - a.y) - aby * (q.x - a.x);
    if ((sp || tieT) > 0 === (sq || tieT) > 0) return -1;
    const sa = pqx * (a.y - p.y) - pqy * (a.x - p.x);
    const sb = pqx * (b.y - p.y) - pqy * (b.x - p.x);
    if ((sa || tieS) > 0 === (sb || tieS) > 0) return -1;
    return sp === sq ? 0 : clamp(sp / (sp - sq), 0, 1);
  }

  // Close to the mage, lines never react with each other. No accidents at the start.
  const isSafe = (p) => near(p, SAFE, SAFE.r);

  function distToSegment(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy;
    const t = len ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len, 0, 1) : 0;
    return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
  }

  // Where along A->B it first touches the circle, or -1.
  function circleEntry(a, b, c, r) {
    if (near(a, c, r)) return 0;
    const dx = b.x - a.x, dy = b.y - a.y, fx = a.x - c.x, fy = a.y - c.y;
    const A = dx * dx + dy * dy, B = fx * dx + fy * dy, C = fx * fx + fy * fy - r * r;
    const D = B * B - A * C;
    if (!A || D < 0) return -1;
    const t = (-B - Math.sqrt(D)) / A;
    return t >= 0 && t <= 1 ? t : -1;
  }

  // ---------- trails ----------
  // A trail is one drawn line:
  // { pieces: [{a, b, spell, reacted}], gaps: [{x, y}], hits: [{id, spell, at}], len }
  const inGap = (trail, p) => trail.gaps.some((g) => near(p, g, g.r || HIT_R));

  function distToTrail(trail, p) {
    let best = Infinity;
    for (const s of trail.pieces) {
      const d = distToSegment(p, s.a, s.b);
      if (d >= best || (isSafe(s.a) && isSafe(s.b)) || (inGap(trail, s.a) && inGap(trail, s.b))) continue;
      best = d;
    }
    return best;
  }

  // ---------- level state ----------
  function createLevel(level) {
    return {
      level,
      enemies: level.enemies.map((e, id) => ({
        id, type: e.traits ? e.traits[0] : e.costumes ? e.costumes[0] : e.type, x: e.x, y: e.y,
        hp: e.traits ? e.traits.length * 10 : e.hp === undefined ? 10 : e.hp, maxHp: e.traits ? e.traits.length * 10 : 10,
        traits: e.traits ? e.traits.slice() : null, costumes: e.costumes || null, costume: 0,
        boss: !!e.boss, look: e.look || (e.traits ? e.traits[0] : null), r: e.boss ? BOSS_R : HIT_R,
        mark: null, path: e.path || null, pathIndex: 0,
      })),
      bones: (level.bones || []).map(([x, y], id) => ({ id, x, y, got: false })),
      booms: (level.booms || []).map(([x, y], id) => ({ id, x, y, gone: false })),
      trails: [],           // lines drawn this turn
      cast: null,
      history: [],          // how things stood before each line of this turn, for undo
      castsUsed: 0,
      used: [],             // elements already cast this turn
      turnsUsed: 0,
      status: "playing",    // playing, won, lost
      roundCounted: false,  // set once a Horde run has used this result
    };
  }

  const living = (state) => state.enemies.filter((e) => e.hp > 0);
  const turnsLeft = (state) => Math.max(0, state.level.turns - state.turnsUsed);
  function starsFor(state) {
    if (state.status !== "won") return 0;
    const over = state.turnsUsed - state.level.par;
    return over <= 0 ? 3 : over === 1 ? 2 : 1;
  }

  // Lines allowed per turn: two, or one while the player only knows one element.
  const castsPerTurn = (state) => Math.min(state.level.casts || CASTS_PER_TURN, state.level.elements.length);
  const castsLeft = (state) => castsPerTurn(state) - state.castsUsed;
  // Can this element still be cast this turn?
  const canUse = (state, element) => state.status === "playing" && castsLeft(state) > 0 &&
    state.level.elements.includes(element) && !state.used.includes(element);

  // The badges that can be hit this turn. A boss guards all but its first two.
  const openTraits = (e) => (e.traits ? (e.boss ? e.traits.slice(0, 2) : e.traits) : [e.type]);

  // Works out what the lines drawn this turn do, in order. Changes nothing: it returns the
  // events, everyone's HP and the badges and fireworks that are left.
  function resolve(state) {
    const events = [], hp = state.enemies.map((e) => e.hp), left = state.enemies.map((e) => (e.traits ? e.traits.slice() : null));
    const open = state.enemies.map((e) => openTraits(e).slice()), gone = state.booms.map((b) => b.gone);
    const hurt = (e, spell, where, blast) => {
      const { id } = e;
      if (hp[id] <= 0) return;
      const trait = blast ? open[id][0] : open[id].find((t) => ENEMIES[t].beatenBy === spell);
      const damage = trait ? 10 : left[id] ? 0 : 1;
      if (blast && !trait) return;
      if (trait && left[id]) { open[id].splice(open[id].indexOf(trait), 1); left[id].splice(left[id].indexOf(trait), 1); }
      hp[id] = Math.max(0, hp[id] - damage);
      const full = Object.assign({ id, x: e.x, y: e.y, spell }, where);
      events.push(Object.assign({ type: "hit", damage, strong: !!trait, hp: hp[id], trait }, full));
      if (!hp[id]) events.push(Object.assign({ type: "defeated" }, full));
    };
    const blast = (b, where) => {
      if (gone[b.id]) return;
      gone[b.id] = true;
      events.push(Object.assign({ type: "boom", boom: b.id, x: b.x, y: b.y }, where));
      for (const e of state.enemies) if (Math.hypot(e.x - b.x, e.y - b.y) <= BLAST_R) hurt(e, "fire", where, true);
      for (const o of state.booms) if (Math.hypot(o.x - b.x, o.y - b.y) <= BLAST_R) blast(o, where);
    };
    state.trails.forEach((trail, line) => {
      for (const { id, spell, at, boom } of trail.hits) {
        if (boom !== undefined) blast(state.booms[boom], { line, at });
        else hurt(state.enemies[id], spell, { line, at });
      }
    });
    return { events, hp, left, gone };
  }
  // Everyone's HP once the lines drawn so far have landed.
  const forecast = (state) => resolve(state).hp;
  const allFetched = (state) => state.bones.every((b) => b.got);
  const wouldWin = (state) => state.castsUsed > 0 && allFetched(state) && forecast(state).every((hp) => hp === 0);

  // Drawing a line only changes marks, treats and the list of lines. This remembers all of that.
  const remember = (state) => ({
    marks: state.enemies.map((e) => e.mark), got: state.bones.map((b) => b.got), castsUsed: state.castsUsed,
    used: state.used.slice(), trails: state.trails.map((t) => ({ t, crossed: t.crossed })),
  });
  function putBack(state, was) {
    state.enemies.forEach((e, i) => { e.mark = was.marks[i]; });
    state.bones.forEach((b, i) => { b.got = was.got[i]; });
    state.castsUsed = was.castsUsed;
    state.used = was.used;
    state.trails = was.trails.map(({ t, crossed }) => Object.assign(t, { crossed }));
  }
  // Drops the line under the finger, as if it was never started.
  function cancelCast(state) {
    if (!state.cast) return false;
    putBack(state, state.cast.before);
    state.cast = null;
    return true;
  }
  // Takes back the last finished line of this turn. Returns its element, or null.
  const canUndo = (state) => state.status === "playing" && !state.cast && state.history.length > 0;
  function undoCast(state) {
    if (!canUndo(state)) return null;
    const element = state.used[state.used.length - 1];
    putBack(state, state.history.pop());
    return element;
  }

  // Returns true when the finger is now holding a spell. The touch must land in the
  // safe circle around the mage. The line itself always starts at the mage.
  function beginCast(state, element, point) {
    const p = toPoint(point);
    if (state.cast || !canUse(state, element)) return false;
    if (!(p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H) || !isSafe(p)) return false;
    state.cast = {
      element, spell: element, reacted: false, live: false,
      x: MAGE.x, y: MAGE.y, len: 0, before: remember(state), touched: false,
      pieces: [], gaps: [], hits: [], hit: new Set(), ignored: new Set(), tiles: new Set(),
    };
    aim(state.cast, { x: snap(p.x), y: snap(p.y) });
    return true;
  }

  // Before a spell leaves the safe circle, its line is just a straight aim from the mage.
  function aim(cast, p) {
    cast.x = p.x; cast.y = p.y;
    cast.len = Math.hypot(p.x - MAGE.x, p.y - MAGE.y);
    cast.pieces = cast.len ? [{ a: MAGE, b: p, spell: cast.spell, reacted: false }] : [];
  }

  function extendCast(state, point) {
    const events = [], cast = state.cast, p = toPoint(point);
    if (!cast || state.status !== "playing" || !isFinite(p.x) || !isFinite(p.y)) return events;
    const from = { x: cast.x, y: cast.y };
    const to = { x: snap(clamp(p.x, 0, W)), y: snap(clamp(p.y, 0, H)) };
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / STEP));
    for (let i = 1; i <= steps && state.cast === cast; i++) {
      stepCast(state, cast, i === steps ? to : lerp(from, to, i / steps), events);
    }
    return events;
  }

  function stepCast(state, cast, to, events) {
    const from = { x: cast.x, y: cast.y };
    if (!cast.live) {
      if (isSafe(to)) { aim(cast, to); return; }
      cast.live = true;
      events.push({ type: "launched", x: from.x, y: from.y, spell: cast.spell });
    }
    let at = from;
    const record = (p) => {
      if (p.x !== at.x || p.y !== at.y) {
        cast.pieces.push({ a: at, b: p, spell: cast.spell, reacted: cast.reacted });
        cast.len += Math.hypot(p.x - at.x, p.y - at.y);
      }
      at = p;
      cast.x = p.x; cast.y = p.y;
    };
    const change = (other, p, id) => {
      cast.spell = react(cast.spell, other);
      cast.reacted = true;
      events.push({ type: "reacted", x: p.x, y: p.y, spell: cast.spell, id });
    };

    // 0. Walls
    if ((state.level.walls || []).some(([x1, y1, x2, y2]) => distToSegment(to, { x: x1, y: y1 }, { x: x2, y: y2 }) <= WALL_R)) {
      cast.touched = true;
      events.push({ type: "stopped", wall: true, x: from.x, y: from.y, spell: cast.spell });
      finishCast(state, events);
      return;
    }

    // 1. Trail crossings
    const crossings = [];
    for (const trail of state.level.trails ? state.trails : []) {
      if (cast.ignored.has(trail)) continue;
      for (const piece of trail.pieces) {
        const t = crossing(from, to, piece.a, piece.b);
        if (t < 0) continue;
        const p = lerp(from, to, t);
        if (!isSafe(p) && !inGap(trail, p)) crossings.push({ t, p, trail, piece });
      }
    }
    crossings.sort((a, b) => a.t - b.t);
    for (const c of crossings) {
      if (cast.ignored.has(c.trail)) continue;
      record(c.p);
      if (!cast.reacted && !c.piece.reacted && c.piece.spell !== cast.spell) {
        change(c.piece.spell, c.p);
        c.trail.crossed = cast.touched = true;
        cast.ignored.add(c.trail);
      } else {
        cast.touched = true;
        events.push({ type: "stopped", x: c.p.x, y: c.p.y, spell: cast.spell });
        finishCast(state, events);
        return;
      }
    }

    // Puddles, embers and vents
    (state.level.tiles || []).forEach((tile, n) => {
      if (cast.tiles.has(n) || !near(to, tile, TILE_R)) return;
      cast.tiles.add(n);
      if (!cast.reacted && tile.el !== cast.spell) { record(to); change(tile.el, to); }
    });

    // Treats and fireworks
    for (const b of state.bones) if (!b.got && near(to, b, BONE_R)) { b.got = cast.touched = true; events.push({ type: "fetched", bone: b.id, x: b.x, y: b.y, left: state.bones.filter((o) => !o.got).length }); }
    for (const b of state.booms) if (!b.gone && cast.spell === "fire" && near(to, b, BOOM_R) && !cast.hits.some((h) => h.boom === b.id)) {
      cast.hits.push({ boom: b.id, spell: "fire", at: cast.len });
      events.push({ type: "lit", boom: b.id, x: b.x, y: b.y });
    }

    // 2. Enemies touched. Marks and reactions happen now; damage waits for endTurn.
    const start = at, hits = [];
    for (const e of living(state)) {
      if (cast.hit.has(e.id)) continue;
      const t = circleEntry(start, to, e, e.r);
      if (t >= 0) hits.push({ t, e });
    }
    hits.sort((a, b) => a.t - b.t);
    for (const { t, e } of hits) {
      record(lerp(start, to, t));
      cast.hit.add(e.id);
      cast.gaps.push({ x: e.x, y: e.y, r: e.r });
      if (!cast.reacted && e.mark && e.mark !== cast.spell) {
        const mark = e.mark;
        e.mark = null;
        change(mark, at, e.id);
      }
      cast.hits.push({ id: e.id, spell: cast.spell, at: cast.len });
      events.push({ type: "touched", id: e.id, spell: cast.spell });
      if (!cast.reacted && e.mark !== cast.spell && !state.level.noMarks) {
        e.mark = cast.spell;
        events.push({ type: "marked", id: e.id, element: cast.spell });
      }
    }

    record(to);
    for (const trail of cast.ignored) {
      if (distToTrail(trail, to) >= REARM) cast.ignored.delete(trail);
    }
  }

  function finishCast(state, events) {
    const cast = state.cast;
    state.cast = null;
    if (!cast.live) { events.push({ type: "cancelled" }); return; }
    state.castsUsed++;
    state.used.push(cast.element);
    state.trails.push({ pieces: cast.pieces, gaps: cast.gaps, hits: cast.hits, len: cast.len, touched: cast.touched || cast.hits.length > 0, crossed: false, x: cast.x, y: cast.y });
    state.history.push(cast.before);
    events.push({ type: "castEnded" });
  }

  function endCast(state) {
    const events = [];
    if (state.cast && state.status === "playing") finishCast(state, events);
    return events;
  }

  // The moment everything lands. Used by the clock, which also
  // runs out early once there is nothing left to draw. Does nothing if no line was drawn, so a late call can't end a second turn.
  // force: the clock ran out after every line was taken back, so the turn is still used up.
  function endTurn(state, force) {
    const events = endCast(state);
    if (state.status !== "playing" || (!state.castsUsed && !force)) return events;
    events.push({ type: "resolve", trails: state.trails });
    const result = resolve(state);
    events.push(...result.events);
    // A line that touched nothing, and that no other line crossed, did nothing at all.
    state.trails.forEach((t, line) => { if (!t.touched && !t.crossed) events.push({ type: "missed", x: t.x, y: t.y, line, at: t.len }); });
    state.enemies.forEach((e, id) => {
      e.hp = result.hp[id];
      if (e.traits) { e.traits = result.left[id]; if (e.traits.length) e.type = e.traits[0]; }
    });
    state.booms.forEach((b, id) => { b.gone = result.gone[id]; });
    state.trails = [];
    state.history = [];
    state.castsUsed = 0;
    state.used = [];
    state.turnsUsed++;
    if (!living(state).length && allFetched(state)) {
      state.status = "won";
      events.push({ type: "won" });
      return events;
    }
    for (const e of living(state)) {
      if (e.type !== "wolf" || !e.path || e.path.length < 2) continue;
      const from = { x: e.x, y: e.y };
      e.pathIndex = (e.pathIndex + 1) % e.path.length;
      [e.x, e.y] = e.path[e.pathIndex];
      events.push({ type: "moved", id: e.id, from, to: { x: e.x, y: e.y } });
      const tile = (state.level.tiles || []).find((t) => near(e, t, TILE_R));
      if (tile && !e.mark) { e.mark = tile.el; events.push({ type: "marked", id: e.id, element: tile.el, late: true }); }
    }
    for (const e of living(state)) if (e.costumes) {
      e.costume = (e.costume + 1) % e.costumes.length;
      e.type = e.costumes[e.costume];
      events.push({ type: "dressed", id: e.id, to: e.type });
    }
    // The first levels start every turn clean.
    if (state.level.fresh) for (const e of state.enemies) if (e.mark) { e.mark = null; events.push({ type: "faded", id: e.id }); }
    events.push({ type: "turnEnded" });
    if (state.turnsUsed >= state.level.turns) {
      state.status = "lost";
      events.push({ type: "lost" });
    }
    return events;
  }

  // Next position of a wolf, or null.
  function nextStop(enemy) {
    if (enemy.type !== "wolf" || !enemy.path || enemy.path.length < 2) return null;
    const [x, y] = enemy.path[(enemy.pathIndex + 1) % enemy.path.length];
    return { x, y };
  }

  // ---------- Horde ----------
  const templates = () =>
    (typeof module !== "undefined" ? require("./horde.js") : root).HORDE_TEMPLATES;

  function hordeRules(round) {
    if (round <= 3) return { tiers: ["A"], extraTurns: 2, clock: 6 };
    if (round <= 5) return { tiers: ["B"], extraTurns: 2, clock: 6 };
    if (round <= 10) return { tiers: ["B", "C"], extraTurns: 1, clock: 6 };
    if (round <= 15) return { tiers: ["B", "C"], extraTurns: 1, clock: 5 };
    if (round <= 20) return { tiers: ["C"], extraTurns: 0, clock: 5 };
    return { tiers: ["C"], extraTurns: 0, clock: 4 };
  }

  function shuffleEnemy(type, map) {
    const parts = PARTS[ENEMIES[type].beatenBy].map((e) => map[e]);
    const spell = parts.length === 1 ? parts[0] : react(parts[0], parts[1]);
    return Object.keys(ENEMIES).find((t) => ENEMIES[t].beatenBy === spell);
  }

  function makeHordeBoard(template, mirrored, elementMap) {
    const mx = (x) => (mirrored ? W - x : x);
    const mp = (p) => (Array.isArray(p) ? [mx(p[0]), p[1]] : p);
    return {
      id: template.id, tier: template.tier, elements: ELEMENTS.slice(),
      trails: true, timed: true, clock: 6, par: template.par, turns: template.par,
      enemies: template.enemies.map((e) => {
        const out = { type: shuffleEnemy(e.type, elementMap), x: mx(e.x), y: e.y };
        if (out.type === "wolf") out.path = [[out.x, out.y], mp(e.alt)];
        return out;
      }),
      solution: template.solution.map((turn) =>
        turn.map(([element, points]) => [elementMap[element], points.map(mp)])),
    };
  }

  function createRun(startRound) {
    return { round: startRound || 1, hearts: MAX_HEARTS, over: false, lastTemplate: null, last: null };
  }

  function nextBoard(run, random) {
    const rules = hordeRules(run.round);
    const pick = (list) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];
    const template = pick(templates().filter(
      (t) => rules.tiers.includes(t.tier) && t.id !== run.lastTemplate));
    run.lastTemplate = template.id;
    const mirrored = random() < 0.5;
    const pool = ELEMENTS.slice(), map = {};
    for (const e of ELEMENTS) {
      map[e] = pick(pool);
      pool.splice(pool.indexOf(map[e]), 1);
    }
    const board = makeHordeBoard(template, mirrored, map);
    board.turns = board.par + rules.extraTurns;
    board.clock = rules.clock;
    board.land = Math.floor((run.round - 1) / 5) % 3 + 1;   // a new land every five rounds
    return board;
  }

  // Applies a finished board to the run. Calling it again with the same board does nothing.
  function finishRound(run, state) {
    if (run.over || state.roundCounted || state.status === "playing") return run;
    state.roundCounted = true;
    const before = run.hearts;
    if (state.status === "won") {
      if (state.turnsUsed <= state.level.par && run.round <= 15) {
        run.hearts = Math.min(MAX_HEARTS, run.hearts + 1);
      }
    } else {
      run.hearts = Math.max(0, run.hearts - living(state).length);
    }
    run.last = { round: run.round, won: state.status === "won", change: run.hearts - before };
    if (run.hearts === 0) run.over = true;
    else run.round++;
    return run;
  }

  const Engine = {
    W, H, MAGE, SAFE, HIT_R, BONE_R, BOOM_R, BLAST_R, TILE_R, WALL_R, BOSS_R, REACTIONS, PARTS, openTraits, CASTS_PER_TURN, MAX_HEARTS, ELEMENTS, ENEMIES,
    createLevel, castsPerTurn, castsLeft, canUse, forecast, wouldWin, beginCast, extendCast, endCast, cancelCast, canUndo, undoCast, endTurn,
    living, turnsLeft, starsFor, nextStop, isSafe, react,
    makeHordeBoard, createRun, nextBoard, finishRound, hordeRules,
  };
  if (typeof module !== "undefined") module.exports = Engine;
  else root.Engine = Engine;
})(typeof globalThis !== "undefined" ? globalThis : this);
