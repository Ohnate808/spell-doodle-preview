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
  const inGap = (trail, p) => trail.gaps.some((g) => near(p, g, HIT_R));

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
        id, type: e.type, x: e.x, y: e.y,
        hp: e.hp === undefined ? 10 : e.hp, maxHp: 10,
        mark: null, path: e.path || null, pathIndex: 0,
      })),
      trails: [],           // lines drawn this turn
      cast: null,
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
  const castsPerTurn = (state) => Math.min(CASTS_PER_TURN, state.level.elements.length);
  const castsLeft = (state) => castsPerTurn(state) - state.castsUsed;
  // Can this element still be cast this turn?
  const canUse = (state, element) => state.status === "playing" && castsLeft(state) > 0 &&
    state.level.elements.includes(element) && !state.used.includes(element);

  // Everyone's HP once the lines drawn so far have landed. Changes nothing.
  function forecast(state) {
    const hp = state.enemies.map((e) => e.hp);
    for (const trail of state.trails) for (const { id, spell } of trail.hits) {
      if (hp[id] > 0) hp[id] = Math.max(0, hp[id] - damageOf(state.enemies[id].type, spell));
    }
    return hp;
  }
  const wouldWin = (state) => state.castsUsed > 0 && forecast(state).every((hp) => hp === 0);
  const damageOf = (type, spell) => (ENEMIES[type].beatenBy === spell ? 10 : 1);

  // Returns true when the finger is now holding a spell. The touch must land in the
  // safe circle around the mage. The line itself always starts at the mage.
  function beginCast(state, element, point) {
    const p = toPoint(point);
    if (state.cast || !canUse(state, element)) return false;
    if (!(p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H) || !isSafe(p)) return false;
    state.cast = {
      element, spell: element, reacted: false, live: false,
      x: MAGE.x, y: MAGE.y, len: 0,
      pieces: [], gaps: [], hits: [], hit: new Set(), ignored: new Set(),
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
        cast.ignored.add(c.trail);
      } else {
        events.push({ type: "stopped", x: c.p.x, y: c.p.y, spell: cast.spell });
        finishCast(state, events);
        return;
      }
    }

    // 2. Enemies touched. Marks and reactions happen now; damage waits for endTurn.
    const start = at, hits = [];
    for (const e of living(state)) {
      if (cast.hit.has(e.id)) continue;
      const t = circleEntry(start, to, e, HIT_R);
      if (t >= 0) hits.push({ t, e });
    }
    hits.sort((a, b) => a.t - b.t);
    for (const { t, e } of hits) {
      record(lerp(start, to, t));
      cast.hit.add(e.id);
      cast.gaps.push({ x: e.x, y: e.y });
      if (!cast.reacted && e.mark && e.mark !== cast.spell) {
        const mark = e.mark;
        e.mark = null;
        change(mark, at, e.id);
      }
      cast.hits.push({ id: e.id, spell: cast.spell, at: cast.len });
      events.push({ type: "touched", id: e.id, spell: cast.spell });
      if (!cast.reacted && e.mark !== cast.spell) {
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
    state.trails.push({ pieces: cast.pieces, gaps: cast.gaps, hits: cast.hits, len: cast.len });
    events.push({ type: "castEnded" });
  }

  function endCast(state) {
    const events = [];
    if (state.cast && state.status === "playing") finishCast(state, events);
    return events;
  }

  // The moment everything lands. Used by the clock, which also
  // runs out early once there is nothing left to draw. Does nothing if no line was drawn, so a late call can't end a second turn.
  function endTurn(state) {
    const events = endCast(state);
    if (state.status !== "playing" || !state.castsUsed) return events;
    events.push({ type: "resolve", trails: state.trails });
    state.trails.forEach((trail, line) => {
      for (const { id, spell, at } of trail.hits) {
        const e = state.enemies[id];
        if (e.hp <= 0) continue;    // already beaten by an earlier line
        const damage = damageOf(e.type, spell), strong = damage > 1;
        e.hp = Math.max(0, e.hp - damage);
        const where = { id, x: e.x, y: e.y, spell, line, at };
        events.push(Object.assign({ type: "hit", damage, strong, hp: e.hp }, where));
        if (!e.hp) events.push(Object.assign({ type: "defeated" }, where));
      }
    });
    state.trails = [];
    state.castsUsed = 0;
    state.used = [];
    state.turnsUsed++;
    if (!living(state).length) {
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
    }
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
    W, H, MAGE, SAFE, HIT_R, CASTS_PER_TURN, MAX_HEARTS, ELEMENTS, ENEMIES,
    createLevel, castsPerTurn, castsLeft, canUse, forecast, wouldWin, beginCast, extendCast, endCast, endTurn,
    living, turnsLeft, starsFor, nextStop, isSafe, react,
    makeHordeBoard, createRun, nextBoard, finishRound, hordeRules,
  };
  if (typeof module !== "undefined") module.exports = Engine;
  else root.Engine = Engine;
})(typeof globalThis !== "undefined" ? globalThis : this);
