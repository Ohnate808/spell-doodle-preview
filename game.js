"use strict";
// Screens, touch input, the clock and saved progress. The rules are in engine.js.
const Game = (function () {
  const $ = (id) => document.getElementById(id);
  const E = Engine, R = Renderer;
  const { icon, UI } = Art;
  const LAST = LEVELS.length, TUTORIAL_END = 10, PREVIEW = EDITION.preview;
  const MAP_TOP = PREVIEW ? Scene.topFor(LAST) : 0;   // the preview's map ends in the clouds

  // ---------- saved progress ----------
  const KEY = PREVIEW ? "spell-doodle-preview-v1" : "spell-doodle-v1", OLD_KEY = "elemental-mage-v1";
  const FRESH = { stars: {}, unlocked: 1, best: 0, introSeen: false, seen: {}, lands: 1, log: {} };
  const TWEAKS = { extra: 0, startRound: 1 }, SOUND = { music: true, sfx: true };
  let save;
  try { save = load(); } catch (err) { save = Object.assign(JSON.parse(JSON.stringify(FRESH)), { tweaks: TWEAKS, sound: SOUND }); }   // a broken save must never stop the game
  function load() {
    const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch (err) { return null; } };
    // The first version had different levels, so only its best Horde round is kept.
    const data = read(KEY) || { best: (read(OLD_KEY) || {}).best };
    const int = (v, lo, hi, or) => (Number.isInteger(v) && v >= lo && v <= hi ? v : or);
    const stars = {}, seen = {}, log = {}, t = data.tweaks || {}, s = data.sound || {};
    for (const { id } of LEVELS) {
      const n = int((data.stars || {})[id], 1, 3, 0), g = (data.log || {})[id];
      if (n) stars[id] = n;
      if ((data.seen || {})[id] === true) seen[id] = true;
      if (g) log[id] = { plays: int(g.plays, 0, 1e6, 0), wins: int(g.wins, 0, 1e6, 0), losses: int(g.losses, 0, 1e6, 0), quits: int(g.quits, 0, 1e6, 0), turns: int(g.turns, 0, 99, 0), left: +g.left || 0 };
    }
    if ((data.seen || {}).book === true) seen.book = true;
    return {
      stars, seen, log,
      // a level after the furthest win is always open, also when an update adds levels
      unlocked: Math.min(LAST, Math.max(int(data.unlocked, 1, LAST, 1), ...Object.keys(stars).map((id) => +id + 1))), best: int(data.best, 0, 1e6, 0),
      introSeen: data.introSeen === true, lands: int(data.lands, 1, 99, 1),
      sound: { music: s.music !== false, sfx: s.sfx !== false },
      tweaks: { extra: int(t.extra, -3, 6, 0), startRound: int(t.startRound, 1, 25, 1) },
    };
  }
  function store() {
    try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (err) { /* play without saving */ }
  }
  const hasBook = () => save.unlocked > TUTORIAL_END || !!save.stars[TUTORIAL_END];
  // A small diary for playtests: tries, wins, losses, quits, turns and time left.
  const diary = (id) => (save.log[id] = save.log[id] || { plays: 0, wins: 0, losses: 0, quits: 0, turns: 0, left: 0 });

  // ---------- what is happening now ----------
  let screen = "landing";
  let mode = null;        // "adventure" or "horde"
  let state = null;       // engine state of the current board
  let run = null;         // Horde run
  let element = "fire";
  let ready = false;      // false while a banner, a card or the end-of-turn show is up
  let paused = false;
  let finger = null;      // the one pointer drawing a line
  let wheelFinger = null; // the pointer on the element wheel
  let tasks = [];         // delayed screen changes; cleared whenever the board changes
  let struggles = {}, bonus = {};   // losses in a row, and extra seconds given for them
  const spellsMade = new Set();     // every spell made on this board, for the advice after a loss
  let touches = 0, lastTick = 0, tightest = 0;
  const RUSH = 0.7;       // seconds for the clock to empty once there is nothing left to draw
  const clock = { total: 6, left: 6, running: false, last: 0, rush: 0 };

  const later = (seconds, fn) => tasks.push({ t: seconds, fn });

  function show(name) {
    if (screen === "landing" && name !== "landing") Landing.hide();
    screen = name;
    if (name !== "landing") keepBack();
    for (const s of ["landing", "map", "game"]) $(s).hidden = s !== name;
    closeCards();
  }
  function leaveBoard() {
    if (mode === "adventure" && state && state.status === "playing" && (state.turnsUsed || state.castsUsed)) { diary(state.level.id).quits++; store(); }
    walk = null; Sound.drawEnd(); Sound.intensity(0);
    tasks = []; finger = wheelFinger = null; paused = false; ready = false;
    state = null; run = null; mode = null; clock.running = false;
    $("banner").hidden = true;
  }

  // Paper curtains close, the screen changes behind them, and they open again.
  let curtainBusy = false;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  function curtain(fn) {
    if (curtainBusy) return;
    const el = $("curtain");
    if (calm.matches) { fn(); return; }
    curtainBusy = true;
    el.hidden = false; el.className = "curtain shut";
    setTimeout(() => {
      fn();
      // two frames for the new screen to be painted before the curtains open
      requestAnimationFrame(() => requestAnimationFrame(() => {
        el.className = "curtain open";
        setTimeout(() => { el.hidden = true; curtainBusy = false; }, 380);
      }));
    }, 330);
  }

  // ---------- cards ----------
  const HOSTS = { landing: "landingOverlay", map: "mapOverlay", game: "gameOverlay" };
  function closeCards() {
    for (const id of Object.values(HOSTS)) { $(id).hidden = true; $(id).innerHTML = ""; $(id).className = "overlay"; }
  }
  const shut = () => { Sound.play("close"); closeCards(); };
  // While a card is up, the keyboard and screen readers stay on the card.
  let cameFrom = null;
  function guard(host) {
    const up = !host.hidden, card = host.firstElementChild;
    for (const el of host.parentNode.children) if (el !== host) el.inert = up;
    if (up && card) {
      if (!cameFrom && document.activeElement !== document.body) cameFrom = document.activeElement;
      if (!host.contains(document.activeElement)) { card.tabIndex = -1; card.focus({ preventScroll: true }); }
    } else if (cameFrom && $(HOSTS[screen]).hidden) {
      if (cameFrom.isConnected) cameFrom.focus({ preventScroll: true });
      cameFrom = null;
    }
  }
  function watchCards() {
    for (const id of Object.values(HOSTS)) new MutationObserver(() => guard($(id))).observe($(id), { attributes: true, attributeFilter: ["hidden"], childList: true });
    document.addEventListener("keydown", (ev) => {
      if (ev.key !== "Escape" || curtainBusy) return;
      const host = $(HOSTS[screen]), x = host.querySelector(".skip") || [...host.querySelectorAll(".big")].find((b) => b.textContent === "Done");
      if (x) x.click(); else if (paused) { Sound.play("close"); resume(); } else if (screen === "game" && host.hidden) pause();
    });
  }
  function button(text, tint, fn, sound) {
    const b = document.createElement("button");
    b.className = "big small " + tint;
    b.textContent = text;
    b.onclick = () => { Sound.play(sound || "tap"); fn(); };
    return b;
  }
  function closer(fn) {
    const x = document.createElement("button");
    x.className = "skip"; x.setAttribute("aria-label", "Close"); x.innerHTML = icon(UI.close); x.onclick = fn;
    return x;
  }
  // color: the ribbon across the top
  function card(title, html, buttons, color) {
    const host = $(HOSTS[screen]);
    host.className = "overlay";
    host.innerHTML = `<div class="card" role="dialog" aria-label="${title}"><h3 class="ribbon ${color || "coral"}"><span>${title}</span></h3><div class="body">${html}<div class="buttons"></div></div></div>`;
    for (const b of buttons) host.querySelector(".buttons").append(button(...b));
    host.hidden = false;
    return host;
  }
  const starRow = (n) => `<div class="stars" aria-label="${n} of 3 stars">${[1, 2, 3].map((i) => `<span>${icon(i <= n ? UI.star : UI.starEmpty)}</span>`).join("")}</div>`;
  const confetti = `<div class="confetti" aria-hidden="true">${Array.from({ length: 34 }, (_, i) =>
    `<i style="left:${(i * 37) % 101}%;background:${["#ff8f73", "#ffd23d", "#9bdc5c", "#58b8f5", "#c79bf0"][i % 5]};animation-delay:${(i % 9) * 0.13}s;animation-duration:${2 + (i % 5) * 0.35}s"></i>`).join("")}</div>`;
  const hero = (pose) => `<div class="hero ${pose}" aria-hidden="true"><svg viewBox="-85 -180 170 182">${Art.group(Art.mageFront(pose), 4)}</svg></div>`;

  // ---------- the bulletin board ----------
  // Every note is on the board from the start. Flipping only lifts the top one away.
  function lesson(id, done) {
    const pages = Tutorial.pages[id], host = $(HOSTS[screen]);
    let at = 0;
    host.className = "overlay";
    host.innerHTML = `<div class="board" role="dialog" aria-label="How to play">
      <div class="stack">${pages.map((p, i) => `<div class="note n${i % 2}" style="z-index:${pages.length - i}"><i class="pin"></i>${Tutorial.note(p)}</div>`).join("")}</div>
      <div class="foot"><button class="flipback" aria-label="Previous note">${icon(UI.back)}</button><div class="dots">${pages.map(() => "<i></i>").join("")}</div></div></div>`;
    const board = host.firstElementChild, notes = [...host.querySelectorAll(".note")], dots = [...host.querySelectorAll(".dots i")];
    const next = button("Next", "green", () => { if (at < pages.length - 1) turn(at + 1); else { Sound.play("close"); done(); } }, "none");
    board.append(closer(() => { Sound.play("close"); done(); }));
    host.querySelector(".foot").append(next);
    host.querySelector(".flipback").onclick = () => turn(at - 1);
    function turn(to) {
      at = to;
      if (!host.hidden) Sound.play("page");
      notes.forEach((n, i) => {
        n.classList.toggle("gone", i < at);
        n.setAttribute("aria-hidden", String(i !== at));
        const film = n.querySelector("svg.scene");
        if (i === at && calm.matches) { film.setCurrentTime(4.25); film.pauseAnimations(); }   // a still picture
        else if (i === at) { film.setCurrentTime(0); film.unpauseAnimations(); } else film.pauseAnimations();
      });
      dots.forEach((d, i) => d.classList.toggle("on", i === at));
      next.textContent = at === pages.length - 1 ? "Got it!" : "Next";
      host.querySelector(".flipback").style.visibility = at ? "visible" : "hidden";
      host.querySelector(".dots").setAttribute("aria-label", `Note ${at + 1} of ${pages.length}`);
      host.querySelector(".dots").style.visibility = pages.length > 1 ? "visible" : "hidden";
    }
    turn(0);
    host.hidden = false;
    Sound.play("pin");
  }

  // ---------- the spell book ----------
  function spellBook(done) {
    const land = state ? state.level.land : Scene.landOf(here);
    const host = card("Spell book", `${Tutorial.book(land)}`, [["Close", "green", done, "close"]], "violet");
    host.firstElementChild.classList.add("bookcard");
    host.firstElementChild.append(closer(() => { Sound.play("close"); done(); }));
    Sound.play("page");
  }

  // ---------- title page ----------
  function goLanding() {
    leaveBoard();
    show("landing");
    Landing.show({ level: save.unlocked, best: save.best, first: false });
    Sound.music("title");
  }
  function openHorde() {
    if (PREVIEW) {
      Sound.play("locked");
      const host = card("Coming soon", `${hero("wave")}<p>Horde mode is still in the workshop: endless rounds, ten hearts, every creature at once. See you there!</p>`, [["Play Adventure", "green", () => curtain(() => goMap())]], "yellow");
      host.firstElementChild.append(closer(shut));
      return;
    }
    if (!save.stars[TUTORIAL_END] && !save.introSeen) {
      save.introSeen = true; store();
      Sound.play("open");
      const host = card("New here?", "<p>Adventure teaches you the spells. Horde throws everything at you!</p>", [
        ["Go to Adventure", "green", () => curtain(() => goMap())], ["Play Horde", "coral", () => curtain(startRun)]]);
      host.firstElementChild.append(closer(shut));
    } else curtain(startRun);
  }

  // ---------- the world map ----------
  // The pup stands on a level and walks the road to the next one.
  let here = save.unlocked;   // the level the pup is standing on
  let walk = null;            // { path, t, time, id }
  let worldReady = false;
  function goMap(to) {
    leaveBoard();
    show("map");
    if (!worldReady) { worldReady = true; Scene.mountWorld($("worldArt"), Scene.landOf(here), PREVIEW ? LAST : undefined); }
    paintMap();
    placeToken(Scene.nodes[here - 1]);
    follow(Scene.nodes[here - 1].y, true);
    Sound.music("map");
    if (to) later(0.55, () => walkTo(to));
  }
  function paintMap() {
    const pct = (n) => `left:${(n.x / 390 * 100).toFixed(2)}%;top:${(n.y / Scene.MAP_H * 100).toFixed(3)}%`;
    $("levels").innerHTML = LEVELS.map((l) => {
      const open = l.id <= save.unlocked, n = save.stars[l.id] || 0, big = l.id % 10 === 0 ? " grand" : "";
      const spot = pct(Scene.nodes[l.id - 1]);
      return open
        ? `<button class="node land${l.land}${big}${n ? " done" : " next"}" style="${spot}" data-level="${l.id}" aria-label="Level ${l.id}, ${l.name}, ${n} of 3 stars"><b>${l.id}</b>${n ? `<span class="stars">${[1, 2, 3].map((i) => icon(i <= n ? UI.star : UI.starEmpty)).join("")}</span>` : ""}</button>`
        : `<button class="node shut${big}" style="${spot}" data-shut="${l.id}" aria-label="Level ${l.id}, locked">${icon(UI.lock)}</button>`;
    }).join("");
    $("walked").innerHTML = `<path class="way" d="${Scene.road(save.unlocked)}"/>${Scene.signs(PREVIEW ? LAST : undefined)}`;
    $("total").innerHTML = icon(UI.star) + `<b>${Object.values(save.stars).reduce((a, b) => a + b, 0)}</b>`;
    $("mapBook").hidden = !hasBook();
  }
  let tokenX = 0, tokenFlip = 1;
  function placeToken(p, hop) {
    $("token").style.left = p.x / 390 * 100 + "%";
    $("token").style.top = p.y / Scene.MAP_H * 100 + "%";
    if (hop !== undefined && Math.abs(p.x - tokenX) > 0.3) tokenFlip = p.x < tokenX ? -1 : 1;   // look where you are going
    tokenX = p.x;
    $("token").firstElementChild.style.transform = `translateY(${-(hop || 0)}px) scaleX(${tokenFlip})`;
  }
  function follow(y, jump) {
    const box = $("scroll"), goal = (y - MAP_TOP) / Scene.MAP_H * $("world").offsetHeight - box.clientHeight * 0.56;
    box.scrollTop = jump ? goal : box.scrollTop + (goal - box.scrollTop) * 0.14;
  }
  // Stops a walk by putting the pup straight on the level it was going to.
  function endWalk() {
    tasks = [];
    if (!walk) return 0;
    const { id } = walk;
    walk = null; here = id;
    placeToken(Scene.nodes[id - 1]);
    return id;
  }
  function walkTo(id) {
    if (id === here) { arrive(id); return; }
    const path = [], step = id > here ? 1 : -1;
    for (let i = here; i !== id; i += step) path.push([i - 1, i - 1 + step]);
    walk = { path, t: 0, time: Math.min(1.5, 0.5 + path.length * 0.4), id, hops: 0 };
  }
  function arrive(id) {
    walk = null; here = id;
    placeToken(Scene.nodes[id - 1]);
    const land = Scene.landOf(id);
    if (land > save.lands) {   // first steps in a new land
      save.lands = land; store();
      const l = Scene.LANDS[land - 1];
      Sound.play("unlockLand");
      const host = card("New land!", `${hero("cheer")}<h4>${l.name}</h4><p>${l.welcome || "New faces, new tricks. Same spells!"}</p>`, [["Explore", "green", () => levelCard(id)]], "yellow");
      host.classList.add("win"); host.insertAdjacentHTML("afterbegin", confetti);
    } else levelCard(id);
  }
  function stepMap(dt) {
    if (walk) {
      walk.t = Math.min(1, walk.t + dt / walk.time);
      const ease = walk.t * walk.t * (3 - 2 * walk.t), all = ease * walk.path.length, i = Math.min(walk.path.length - 1, Math.floor(all));
      const beats = Math.min(8, 2 + walk.path.length * 2), p = Scene.along(walk.path[i][0], walk.path[i][1], all - i);
      placeToken(p, Math.abs(Math.sin(walk.t * Math.PI * beats)) * 14);
      if (Math.floor(walk.t * beats) > walk.hops) Sound.play("step", { n: ++walk.hops });
      follow(p.y);
      if (walk.t >= 1) arrive(walk.id);
    }
    const mid = ($("scroll").scrollTop + $("scroll").clientHeight * 0.5) / $("world").offsetHeight * Scene.MAP_H + MAP_TOP;
    const land = Scene.LANDS.filter((l) => mid < Scene.nodes[l.from - 1].y + 66).pop() || Scene.LANDS[0];
    if ($("worldName").textContent !== land.name) { $("worldName").textContent = land.name; $("map").dataset.land = land.id; }
  }
  function levelCard(id) {
    const l = LEVELS[id - 1], tint = ["green", "coral", "violet"][(l.land - 1) % 3];
    const kinds = [...new Set(l.enemies.map((e) => e.type))];
    const foe = (t) => `<span class="foe" role="img" aria-label="${Creatures.get(l.land, t).name}">${Creatures.portrait(l.land, t, "open")}<svg class="bd" viewBox="-26 -26 52 52">${Art.group(Art.badge(t), 3)}</svg></span>`;
    Sound.play("open");
    const host = card(`Level ${id}`, `<h4>${l.name}</h4>${starRow(save.stars[id] || 0)}<p class="goal">3 stars: win in ${l.par === 1 ? "1 turn" : l.par + " turns"}</p><div class="faces">${kinds.map(foe).join("")}</div>`,
      [["Play", "green", () => curtain(() => startLevel(id))]], tint);
    host.firstElementChild.append(closer(shut));
  }

  // ---------- starting boards ----------
  function board(level) {
    tasks = []; finger = wheelFinger = null; paused = false;
    Sound.drawEnd(); Sound.intensity(0);
    state = E.createLevel(level);
    clock.total = clock.left = Math.max(3, (level.clock || 6) + save.tweaks.extra + (bonus[level.id] || 0));
    clock.running = false; clock.rush = 0; tightest = 0; spellsMade.clear();
    $("banner").hidden = true;
    if (screen !== "game") show("game"); else closeCards();
    $("game").dataset.land = level.land;
    $("game").classList.toggle("horde", mode === "horde");
    $("gameBook").hidden = !hasBook();
    R.resize($("top").offsetHeight + 4, $("safe").offsetHeight, level.land);
    R.setLevel(state, level.ghost);
    R.setWheel(level.elements);
    if (!E.canUse(state, element)) element = level.elements[0];
    ready = true;
    hud();
  }

  // showMe: a ghost paw draws the winning lines until the player starts
  function startLevel(id, showMe) {
    mode = "adventure"; run = null;
    const level = LEVELS[id - 1];
    element = level.elements[0];
    here = id;
    diary(id).plays++; store();
    board(level);
    if (showMe) R.setLevel(state, true);
    Sound.music("land" + level.land);
    if (Tutorial.pages[id] && !save.seen[id]) {
      ready = false;
      R.setLevel(state, false);
      hud();
      lesson(id, () => {
        save.seen[id] = true; store();
        closeCards();
        R.setLevel(state, level.ghost);
        ready = true;
        hud();
      });
    }
  }

  let oldBest = 0;   // the best round before this run
  function startRun() {
    leaveBoard();
    mode = "horde";
    run = E.createRun(save.tweaks.startRound);
    oldBest = save.best;
    element = "fire";
    Sound.music("horde");
    nextRound();
  }
  function nextRound() {
    board(E.nextBoard(run, Math.random));
    if (run.round > 1 || run.last) recordBest();   // kept even if the page is closed
    ready = false;
    const change = run.last ? run.last.change : 0;
    const n = Math.abs(change), hearts = n === 1 ? "heart" : "hearts";
    Sound.play(change < 0 ? "hurt" : change > 0 ? "heal" : "roundStart");
    $("banner").innerHTML = `<b>Round ${run.round}</b>${change ? (change < 0 ? `Lost ${n} ${hearts}` : `Healed ${n} ${hearts}`) : ""}`;
    $("banner").hidden = false;
    later(1, () => { $("banner").hidden = true; ready = true; hud(); });
  }

  function hud() {
    if (!state) return;
    const horde = mode === "horde", left = E.turnsLeft(state);
    $("name").textContent = horde ? `Round ${run.round}` : state.level.name;
    $("turns").textContent = left;
    $("turnsWord").textContent = left === 1 ? "turn left" : "turns left";
    $("hearts").innerHTML = horde ? Array.from({ length: E.MAX_HEARTS }, (_, i) =>
      icon(i < run.hearts ? UI.heart : UI.heartEmpty)).join("") : "";
    $("hearts").setAttribute("aria-label", horde ? `${run.hearts} hearts` : "");
    // one slot per line; a drawn line puts its element in the slot
    const slots = Array.from({ length: E.castsPerTurn(state) }, (_, i) => state.used[i] || "");
    const key = slots.join();
    if ($("pips").dataset.key !== key || !$("pips").children.length) {
      $("pips").dataset.key = key;
      $("pips").innerHTML = slots.map((el) => `<i class="${el}">${el ? icon(Art.ELEMENT[el]) : ""}</i>`).join("");
      const open = E.castsLeft(state);
      $("pips").setAttribute("aria-label", `${open} ${open === 1 ? "line" : "lines"} left`);
    }
  }

  function select(el, quiet) {
    if (!state || !state.level.elements.includes(el)) return;
    if (state.used.includes(el)) { if (!quiet) { R.refuse(); Sound.play("locked"); } return; }
    if (el !== element) { element = el; Sound.play("pick", { element: el }); }
  }
  // After a line, hand the player the next element that can still be cast.
  function nextElement() {
    const all = state.level.elements, from = all.indexOf(element);
    for (let i = 0; i < all.length; i++) {
      const el = all[(from + i) % all.length];
      if (!state.used.includes(el)) { element = el; return; }
    }
  }

  // ---------- drawing, then everything lands at once ----------
  function apply(events) {
    if (!events.length) return;
    R.onEvents(events);
    for (const ev of events) {
      if (ev.type === "launched") {
        touches = 0; spellsMade.add(ev.spell);
        Sound.play("launch", { element: ev.spell }); Sound.drawStart(ev.spell);
        if (!clock.running) { clock.running = true; clock.left = clock.total; clock.last = performance.now(); lastTick = 0; Sound.intensity(0.6); }
      }
      else if (ev.type === "touched") { Sound.play("touch", { element: ev.spell, n: ++touches }); Sound.buzz("light"); }
      else if (ev.type === "marked") Sound.play("mark", { element: ev.element });
      else if (ev.type === "reacted") { spellsMade.add(ev.spell); Sound.play("react", { spell: ev.spell }); Sound.drawChange(ev.spell); Sound.buzz("medium"); }
      else if (ev.type === "stopped") { Sound.play("fizzle"); Sound.buzz("medium"); }
      else if (ev.type === "castEnded") {
        finger = null;
        Sound.drawEnd();
        nextElement();
        tightest = Math.min(tightest || 1e9, clock.left);
        // Nothing left to draw, or the lines already win: the clock empties quickly.
        if (!E.castsLeft(state) || E.wouldWin(state)) clock.rush = Math.max(1, clock.left / RUSH);
      }
    }
    hud();
  }

  // The clock ran out: every line lands.
  function endTurn() {
    if (!state || !ready) return;
    finger = null;
    const events = E.endTurn(state), landing = events.findIndex((e) => e.type === "resolve");
    if (landing < 0) { apply(events); return; }
    tasks = [];
    ready = false;
    if (state.status === "won" && mode === "adventure") saveWin();
    clock.running = false; clock.rush = 0;
    R.onEvents(events.slice(0, landing));
    Sound.drawEnd(); Sound.play("timeUp"); Sound.intensity(0);
    nextElement();
    hud();
    R.play(events.slice(landing), turnShown, (ev, n) => {
      if (ev.type === "hit") { Sound.play(ev.strong ? "hit" : "weak", { spell: ev.spell, n }); if (ev.strong) Sound.buzz("medium"); }
      else if (ev.type === "defeated") Sound.play("defeat", { type: state.enemies[ev.id].type });
      else if (ev.type === "moved") Sound.play("jump");
    });
  }
  function turnShown() {
    clock.left = clock.total;
    if (state.status === "won") {
      if (mode === "horde") later(0.4, roundOver); else levelWon();
    } else if (state.status === "lost") {
      R.attack();
      later(0.8, mode === "horde" ? roundOver : levelLost);
    } else ready = true;
    hud();
  }

  // Saved as soon as the level is won, before the show, so leaving early loses nothing.
  function saveWin() {
    const { id } = state.level, d = diary(id);
    save.stars[id] = Math.max(E.starsFor(state), save.stars[id] || 0);
    save.unlocked = Math.max(save.unlocked, Math.min(LAST, id + 1));
    d.wins++; d.turns = state.turnsUsed; d.left = Math.round(tightest * 10) / 10;
    struggles[id] = 0; delete bonus[id];
    store();
  }
  function levelWon() {
    const { id, par } = state.level, stars = E.starsFor(state), used = state.turnsUsed;
    const firstBook = id === TUTORIAL_END && !save.seen.book;
    const onward = () => curtain(() => goMap(id < LAST ? id + 1 : 0));
    const finished = PREVIEW && id === LAST;
    later(0.45, () => {
      Sound.play("win"); Sound.buzz("success");
      const host = card("Level clear!", `${hero("cheer")}${starRow(stars)}
       <div class="facts"><span><b>${used}</b>${used === 1 ? "turn used" : "turns used"}</span><span><b>${par}</b>for 3 stars</span></div>
       ${id === LAST ? `<p>${PREVIEW ? "That's the whole preview. Thank you for playing!" : "You cleared every land. More are on the way!"}</p>` : ""}`,
      [finished ? ["Tell us what you think", "green", feedback] : [id < LAST ? "Next" : "Map", "green", () => (firstBook ? gift(onward) : onward())], ["Replay", "yellow", () => startLevel(id)],
        ...(id < LAST || finished ? [["Map", "plain", () => curtain(() => goMap())]] : [])], "yellow");
      host.classList.add("win");
      host.insertAdjacentHTML("afterbegin", confetti);
      for (let i = 1; i <= stars; i++) later(0.25 + i * 0.22, () => Sound.play("star", { n: i }));
    });
  }
  // The end of the preview: results to paste into a message.
  function feedback() {
    const host = card("Thank you!", `<p>Copy your results, paste them in a message, and add anything that confused or delighted you.</p><textarea class="report" readonly rows="6" aria-label="Playtest results"></textarea><p class="said" role="status"></p>`,
      [["Copy my results", "green", () => copyResults(host.querySelector(".report"), host.querySelector(".said"))], ["Map", "plain", () => curtain(() => goMap())]], "violet");
    host.querySelector(".report").value = results();
  }
  // Beating the tutorial earns the spell book.
  function gift(done) {
    save.seen.book = true; store();
    Sound.play("gift");
    const host = card("A gift!", `${hero("wave")}<h4>Your own spell book</h4><p>You learned every spell! Peek inside any time you forget what beats what.</p>`,
      [["Open it", "violet", () => spellBook(done)]], "violet");
    host.classList.add("win"); host.insertAdjacentHTML("afterbegin", confetti);
  }
  const HOW = {
    fire: "The leaf badge burns: use fire.", water: "The stone badge wears down: use water.", wind: "The wing badge gets blown away: use wind.",
    steam: "The shield badge needs steam: mix water and fire.", firestorm: "The swarm badge needs a firestorm: mix wind and fire.", ice: "The speed badge needs ice: mix water and wind.",
  };
  function levelLost() {
    const { id, hint } = state.level;
    diary(id).losses++; store();
    struggles[id] = (struggles[id] || 0) + 1;
    const buttons = [["Try again", "coral", () => startLevel(id)]];
    if (struggles[id] >= 3 && !bonus[id]) buttons.unshift(["Try with +3 seconds", "green", () => { bonus[id] = 3; startLevel(id); }]);
    if (id <= TUTORIAL_END) buttons.push(["Show me how", "yellow", () => startLevel(id, true)]);
    buttons.push(["Map", "plain", () => curtain(() => goMap())]);
    Sound.play("lose");
    const left = E.living(state), all = state.enemies.length;
    const title = left.length === 1 && all > 1 ? "So close!" : left.length < all ? "Not quite!" : "Try again!";
    // The level's own hint, unless the player never found the spell the board needs.
    const stuck = left.find((e) => !spellsMade.has(E.ENEMIES[e.type].beatenBy)) || left[0];
    const needsMix = left.some((e) => ["steam", "firestorm", "ice"].includes(E.ENEMIES[e.type].beatenBy) && !spellsMade.has(E.ENEMIES[e.type].beatenBy));
    const tip = `The ${Creatures.get(state.level.land, stuck.type).name} is still standing. ${HOW[E.ENEMIES[stuck.type].beatenBy]}`;
    card(title, `${hero("think")}<p>${hint && !needsMix ? hint : tip}</p>`, buttons);
  }

  function recordBest() {
    if (run.round > save.best) { save.best = run.round; store(); }
    return run.round > oldBest;
  }
  function roundOver() {
    E.finishRound(run, state);
    if (!run.over) { nextRound(); return; }
    ready = false;
    hud();
    const isNew = recordBest();
    Sound.play(isNew ? "newBest" : "lose");
    const host = card("Game over", `${isNew ? hero("cheer") + '<div class="best">New best!</div>' : hero("think")}
      <div class="facts"><span><b>${run.round}</b>round reached</span><span><b>${save.best}</b>best round</span></div>`,
      [["Play again", "coral", startRun], ["Home", "yellow", () => curtain(goLanding)]]);
    if (isNew) { host.classList.add("win"); host.insertAdjacentHTML("afterbegin", confetti); }
  }

  // ---------- pause ----------
  const resume = () => { closeCards(); setPaused(false); };
  function pause() {
    if (paused || !state || !$("gameOverlay").hidden) return;
    liftFinger();
    setPaused(true);
    Sound.play("open");
    const book = hasBook() ? [["Spell book", "violet", () => spellBook(pauseCard)]] : [];
    pauseCard();
    function pauseCard() {
      const { level } = state;
      (mode === "horde"
        ? card("Paused", `<p>You reached round ${run.round}.</p>`, [["Keep playing", "green", resume], ...book,
          ["Quit run", "coral", () => { recordBest(); curtain(goLanding); }]])
        : card("Paused", "", [["Resume", "green", resume], ["Restart", "yellow", () => startLevel(level.id)], ...book,
          ...(Tutorial.pages[level.id] ? [["How to play", "yellow", () => lesson(level.id, resume)]] : []),
          ["Map", "plain", () => curtain(() => goMap())]])).classList.add("cover");
      $("gameOverlay").querySelector(".body").insertAdjacentHTML("afterbegin", soundRow());
      wireSound($("gameOverlay"));
    }
  }
  function setPaused(on) {
    tickClock();
    paused = on;
    clock.last = performance.now();
  }
  function peekBook() {   // the book button on the board: the clock waits
    if (paused || !state || !ready || !$("gameOverlay").hidden) return;
    liftFinger();
    setPaused(true);
    spellBook(resume);
    $("gameOverlay").classList.add("cover");
  }

  // ---------- clock ----------
  function tickClock() {
    const now = performance.now();
    if (clock.running && !paused && !document.hidden) {
      clock.left -= ((now - clock.last) / 1000) * (clock.rush || 1);
      const n = Math.ceil(clock.left);
      if (!clock.rush && n <= 2 && n > 0 && n !== lastTick) { lastTick = n; Sound.play("tick", { n }); Sound.intensity(1); }
      if (clock.left <= 0) { clock.left = 0; endTurn(); }
    }
    clock.last = now;
  }

  // ---------- one finger ----------
  function liftFinger() {
    finger = null; wheelFinger = null;
    R.wheel.focus = null;
    if (state) apply(E.endCast(state));
    Sound.drawEnd();
  }
  function setupInput() {
    const cv = $("board");
    let last = null, hub = null;
    cv.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      if (!state || paused || ev.button > 0) return;
      const p = R.toBoard(ev.clientX, ev.clientY);
      const slice = R.wheelAt(p);
      if (slice) {
        if (wheelFinger !== null || ev.pointerId === finger) return;
        wheelFinger = ev.pointerId;
        hold(ev);
        hub = slice === "hub" ? p : null;   // the middle: a tap swaps, a slide picks a slice
        if (!hub) spin(p, false);
        return;
      }
      if (finger !== null || !ready) return;
      tickClock();
      if (!ready) return;   // the clock ran out at this very moment
      if (E.beginCast(state, element, p)) { finger = ev.pointerId; last = p; hold(ev); hud(); }
      else if (!R.showInfo(p) && E.castsLeft(state)) { R.startHere(); Sound.play("locked"); }
    });
    const hold = (ev) => { try { cv.setPointerCapture(ev.pointerId); } catch (err) { /* not needed for touch */ } };
    const spin = (p, sliding) => {
      const slice = R.wheelAt(p, true);
      if (!slice) return;
      if (!state.used.includes(slice)) R.wheel.focus = slice;
      select(slice, sliding);
    };
    const move = (ev) => {
      if (!state) return;
      if (ev.pointerId === wheelFinger) {
        const p = R.toBoard(ev.clientX, ev.clientY);
        if (hub && Math.hypot(p.x - hub.x, p.y - hub.y) < 9) return;
        hub = null;
        spin(p, true);
        return;
      }
      if (ev.pointerType === "mouse" && finger === null) {   // a mouse can hover without pressing
        const slice = R.wheelAt(R.toBoard(ev.clientX, ev.clientY));
        if (slice !== "hub") R.wheel.focus = slice && !state.used.includes(slice) ? slice : null;
        return;
      }
      if (ev.pointerId !== finger) return;
      tickClock();
      const list = ev.getCoalescedEvents ? ev.getCoalescedEvents() : [];
      for (const c of [...list, ev]) {
        if (finger === null) return;   // the line has ended
        apply(E.extendCast(state, R.toBoard(c.clientX, c.clientY)));
      }
      const p = R.toBoard(ev.clientX, ev.clientY);
      if (last) Sound.drawMove(Math.min(1, Math.hypot(p.x - last.x, p.y - last.y) / 22));
      last = p;
    };
    const leaveWheel = () => { wheelFinger = null; hub = null; R.wheel.focus = null; };
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerup", (ev) => {
      move(ev);
      if (ev.pointerId === wheelFinger) {
        if (hub && state) {
          const all = state.level.elements.filter((el) => !state.used.includes(el));
          if (all.length) select(all[(all.indexOf(element) + 1) % all.length]);
        }
        leaveWheel();
      }
      if (ev.pointerId === finger) liftFinger();
    });
    for (const type of ["pointercancel", "lostpointercapture"]) {
      cv.addEventListener(type, (ev) => {
        if (ev.pointerId === wheelFinger) leaveWheel();
        if (ev.pointerId === finger) liftFinger();
      });
    }
    window.addEventListener("blur", () => { if (finger !== null) liftFinger(); });
    window.addEventListener("pagehide", () => { if (finger !== null) liftFinger(); });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && finger !== null) liftFinger();
      clock.last = performance.now();
    });
    // Sound may only start inside a touch or a click.
    for (const type of ["pointerdown", "touchend", "click", "keydown"]) document.addEventListener(type, () => Sound.unlock(), { capture: true, passive: true });
    // No scrolling, zooming, selecting or pull to refresh during play.
    const stop = (ev) => { if (ev.cancelable) ev.preventDefault(); };
    for (const type of ["touchstart", "touchmove"]) cv.addEventListener(type, stop, { passive: false });
    $("game").addEventListener("touchmove", (ev) => { if (!ev.target.closest(".body")) stop(ev); }, { passive: false });
    for (const type of ["gesturestart", "contextmenu", "selectstart", "dragstart"]) document.addEventListener(type, (ev) => { if (!ev.target.closest || !ev.target.closest("textarea")) stop(ev); });
  }

  // ---------- settings ----------
  const soundRow = () => `<div class="toggles">${[["music", "Music"], ["sfx", "Sounds"]].map(([k, name]) =>
    `<button class="toggle" data-sound="${k}" aria-pressed="${save.sound[k]}">${icon(k === "music" ? (save.sound.music ? UI.music : UI.musicOff) : (save.sound.sfx ? UI.sound : UI.soundOff))}<span>${name}</span></button>`).join("")}</div>`;
  function wireSound(host) {
    host.querySelector(".toggles").onclick = (ev) => {
      const b = ev.target.closest("[data-sound]");
      if (!b) return;
      save.sound[b.dataset.sound] = !save.sound[b.dataset.sound]; store();
      Sound.set(save.sound); Sound.play("tap");
      host.querySelector(".toggles").outerHTML = soundRow();
      wireSound(host);
    };
  }
  // Plain text a playtester can paste into a message.
  function results() {
    const rows = LEVELS.filter((l) => save.log[l.id]).map((l) => {
      const d = save.log[l.id];
      return `Level ${l.id} ${l.name}: tries ${d.plays}, wins ${d.wins}, losses ${d.losses}, quits ${d.quits}` + (d.wins ? `, last win ${d.turns} of par ${l.par}, ${d.left}s left, ${save.stars[l.id] || 0} stars` : "");
    });
    return [`Spell Doodle playtest (${EDITION.name})`, `Reached level ${save.unlocked} of ${LAST}.${PREVIEW ? "" : ` Best Horde round: ${save.best}.`}`, ...rows].join("\n");
  }
  function copyResults(box, note) {
    Promise.resolve().then(() => navigator.clipboard.writeText(box.value))
      .then(() => { note.textContent = "Copied! Paste it in a message."; }, () => { box.select(); note.textContent = "Press and hold the text to copy it."; });
  }
  function settings() {
    Sound.play("open");
    const host = card("Settings", `${soundRow()}
      <details class="tools"><summary>${PREVIEW ? "For playtesters" : "Playtest tools"}</summary>
        <label class="row"${PREVIEW ? " hidden" : ""}><span>Extra clock time</span><b id="extraOut"></b><input id="extra" type="range" min="-3" max="6" step="1" value="${save.tweaks.extra}"></label>
        <label class="row"${PREVIEW ? " hidden" : ""}><span>Horde starting round</span><b id="startOut"></b><input id="startRound" type="range" min="1" max="25" step="1" value="${save.tweaks.startRound}"></label>
        <div class="mini"></div><textarea id="report" class="report" readonly hidden rows="4" aria-label="Playtest results"></textarea><p id="note" role="status"></p></details>`,
    [["Done", "green", closeCards, "close"]], "yellow");
    wireSound(host);
    const say = (text) => { $("note").textContent = text; };
    let sure = 0;
    host.querySelector(".mini").append(
      button("Copy my results", "green", () => { $("report").value = results(); $("report").hidden = false; copyResults($("report"), $("note")); }),
      ...(PREVIEW ? [] : [button("Unlock all levels", "yellow", () => { save.unlocked = here = LAST; save.lands = Scene.LANDS.length; store(); say("All levels unlocked"); refresh(); })]),
      button("Reset progress", "coral", (() => () => {
        if (!sure) { sure = Date.now(); say("Tap again to erase stars, levels and best round"); return; }
        if (Date.now() - sure < 700) return;   // a nervous double tap is not a yes
        sure = 0; here = 1;
        save = Object.assign(JSON.parse(JSON.stringify(FRESH)), { tweaks: save.tweaks, sound: save.sound });
        store(); say("Progress reset"); refresh();
      })()));
    const refresh = () => Landing.show({ level: save.unlocked, best: save.best, first: false });
    const shown = () => { $("extraOut").textContent = (save.tweaks.extra > 0 ? "+" : "") + save.tweaks.extra + " s"; $("startOut").textContent = save.tweaks.startRound; };
    shown();
    host.oninput = (ev) => {
      if (!ev.target.matches("input")) return;
      save.tweaks = { extra: +$("extra").value, startRound: +$("startRound").value };
      shown(); store();
    };
  }

  // ---------- the phone's Back button ----------
  // Back pauses a game, then goes to the map, then to the title page, instead of leaving.
  let kept = false;
  function keepBack() {
    if (kept || window !== window.top) return;
    try { history.pushState({ game: true }, ""); kept = true; } catch (err) { /* Back leaves the page */ }
  }
  function setupBack() {
    window.addEventListener("popstate", () => {
      if (!kept) return;
      kept = false;
      if (screen === "landing") { if ($("landingOverlay").hidden) history.back(); else closeCards(); return; }
      if (!curtainBusy) {
        const open = !$(HOSTS[screen]).hidden;
        if (screen === "game" && !open) pause();
        else if (screen === "map" && open) shut();
        else { if (mode === "horde") recordBest(); curtain(screen === "game" && mode === "adventure" ? () => goMap() : goLanding); }
      }
      keepBack();
    });
  }

  // ---------- main loop ----------
  let lastFrame = 0, shownClock = "";
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    if (state) tickClock();
    if (!paused) {
      const due = [];
      tasks = tasks.filter((t) => ((t.t -= dt) > 0 ? true : (due.push(t), false)));
      for (const t of due) t.fn();
    }
    if (screen === "map") stepMap(dt);
    if (!state || screen !== "game") return;
    const k = Math.max(0, clock.left / clock.total).toFixed(3);
    if (k !== shownClock) {
      shownClock = k;
      $("clockFill").style.transform = `scaleX(${k})`;
      $("clock").classList.toggle("low", clock.running && !clock.rush && clock.left < 2);
      $("glass").classList.toggle("on", clock.running);
    }
    R.frame(paused ? 0 : dt, state, { element });
  }

  // ---------- start ----------
  $("mapBack").innerHTML = icon(UI.back);
  $("mapBack").onclick = () => { Sound.play("back"); curtain(goLanding); };
  $("mapBook").innerHTML = $("gameBook").innerHTML = icon(UI.book);
  $("mapBook").onclick = () => { endWalk(); spellBook(closeCards); };
  $("gameBook").onclick = peekBook;
  $("pause").innerHTML = icon(UI.pause);
  $("pause").onclick = pause;
  $("glass").innerHTML = icon(UI.hourglass);
  $("levels").onclick = (ev) => {
    const b = ev.target.closest(".node");
    if (!b || curtainBusy) return;
    if (b.dataset.level) { Sound.play("tap"); walkTo(+b.dataset.level); }
    else { Sound.play("locked"); b.classList.remove("no"); void b.offsetWidth; b.classList.add("no"); }
  };
  let hurried = 0;   // tapping anywhere while the pup walks hurries it along; a drag only looks around
  $("scroll").addEventListener("pointerdown", () => { hurried = endWalk(); });
  $("scroll").addEventListener("click", (ev) => { if (hurried && !ev.target.closest(".node") && !curtainBusy) arrive(hurried); hurried = 0; });
  $("walked").setAttribute("viewBox", `0 0 390 ${Scene.MAP_H}`);
  $("world").style.marginTop = -MAP_TOP / 390 * 100 + "%";
  $("world").style.aspectRatio = `390 / ${Scene.MAP_H}`;
  $("token").innerHTML = `<div><svg viewBox="-85 -180 170 186">${Art.group(Art.mageFront("walk"), 4)}</svg></div>`;
  Sound.set(save.sound);
  R.attach($("board"));
  setupInput();
  watchCards();
  setupBack();
  Landing.mount($("landing"), {
    onAdventure: () => { Sound.play("open"); curtain(() => goMap()); },
    onHorde: () => { Sound.play("tap"); openHorde(); },
    onSettings: settings,
    onTap: (who) => Sound.play("giggle", { who }),
  });
  Landing.show({ level: save.unlocked, best: save.best, first: true });
  Sound.music("title");
  if (/^http/.test(location.protocol)) {   // lets phones add the game to the home screen
    const link = document.createElement("link");
    link.rel = "manifest"; link.href = "manifest.webmanifest";
    document.head.append(link);
  }
  if (document.fonts) document.fonts.load('20px "Lilita One"');   // ready before the first board needs it
  const side = matchMedia("(orientation: landscape) and (max-height: 500px) and (pointer: coarse)");
  if (side.addEventListener) side.addEventListener("change", () => { if (side.matches) pause(); });   // the "turn your phone" page is up
  requestAnimationFrame(loop);

  return { startLevel, get state() { return state; }, get run() { return run; }, get clock() { return clock; }, get save() { return save; }, get ready() { return ready; }, get finger() { return finger; }, get wheelFinger() { return wheelFinger; }, get element() { return element; }, get busy() { return curtainBusy || !!walk; } };
})();
