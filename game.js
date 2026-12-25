"use strict";
// Screens, touch input, the clock and saved progress. The rules are in engine.js.
const Game = (function () {
  const $ = (id) => document.getElementById(id);
  const E = Engine, R = Renderer;
  const { icon, UI } = Art;
  const LAST = LEVELS.length, TUTORIAL_END = 10, DEMO_END = 13, PREVIEW = EDITION.preview;
  const MAP_TOP = PREVIEW && LAST < Scene.PER_BOOK ? Scene.topFor(LAST) : 0;   // the preview's map ends in the clouds

  // ---------- saved progress ----------
  const KEY = PREVIEW ? "spell-doodle-preview-v1" : "spell-doodle-v1", OLD_KEY = "elemental-mage-v1";
  const FRESH = { stars: {}, unlocked: 1, best: 0, introSeen: false, seen: {}, lands: 1, log: {}, paws: {}, playing: 0, relaxed: false };
  const TWEAKS = { extra: 0, startRound: 1 }, SOUND = { music: true, sfx: true };
  let save;
  try { save = load(); } catch (err) { save = Object.assign(JSON.parse(JSON.stringify(FRESH)), { tweaks: TWEAKS, sound: SOUND }); }   // a broken save must never stop the game
  function load() {
    const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch (err) { return null; } };
    // The first version had different levels, so only its best Horde round is kept.
    const data = read(KEY) || { best: (read(OLD_KEY) || {}).best };
    const int = (v, lo, hi, or) => (Number.isInteger(v) && v >= lo && v <= hi ? v : or);
    const stars = {}, seen = {}, log = {}, paws = {}, t = data.tweaks || {}, s = data.sound || {};
    for (const { id } of LEVELS) {
      const n = int((data.stars || {})[id], 1, 3, 0), g = (data.log || {})[id];
      if (n) stars[id] = n;
      if ((data.seen || {})[id] === true) seen[id] = true;
      if (g) log[id] = { plays: int(g.plays, 0, 1e6, 0), wins: int(g.wins, 0, 1e6, 0), losses: int(g.losses, 0, 1e6, 0), quits: int(g.quits, 0, 1e6, 0), turns: int(g.turns, 0, 99, 0), left: +g.left || 0, stars: int(g.stars, 0, 3, 0) };
      if ((data.paws || {})[id] === true) paws[id] = true;
    }
    if ((data.seen || {}).book === true) seen.book = true;
    // The page was closed or reloaded in the middle of a level: that counts as leaving it.
    const playing = int(data.playing, 1, LAST, 0);
    if (playing && log[playing]) log[playing].quits++;
    return {
      stars, seen, log, paws, playing: 0, relaxed: data.relaxed === true,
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
  const diary = (id) => (save.log[id] = save.log[id] || { plays: 0, wins: 0, losses: 0, quits: 0, turns: 0, left: 0, stars: 0 });
  const inTurns = (n) => (n === 1 ? "1 turn" : n + " turns");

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
  let lately = { wrong: {}, missed: 0, fizzled: false };   // what went wrong this turn, for the advice after a loss
  let touches = 0, lastTick = 0;
  let lefts = [];         // seconds left as each line of this board ended
  let clever = "";        // why this win was a clever one
  const RUSH = 0.7, RUSH_UNSURE = 1.4;   // seconds for the clock to empty once there is nothing left to draw; longer when the lines don't win, so there is time to undo
  const clock = { total: 6, left: 6, running: false, last: 0, rush: 0, kept: 0, rushed: 0, undone: false };

  const later = (seconds, fn) => tasks.push({ t: seconds, fn });

  function show(name) {
    if (screen === "landing" && name !== "landing") Landing.hide();
    screen = name;
    if (name !== "landing") keepBack();
    for (const s of ["landing", "map", "game"]) $(s).hidden = s !== name;
    closeCards();
  }
  // Leaving a level that was started but not finished is a quit.
  function settle() {
    if (!save.playing) return;
    diary(save.playing).quits++; save.playing = 0; store();
  }
  function leaveBoard() {
    settle();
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
  // One rule for every card: X, Escape and the phone's Back all do the same, and lead back to
  // where the card was opened. Cards that end a level have no X.
  function closeTop() {
    const x = $(HOSTS[screen]).querySelector(".skip");
    if (x) x.click();
    return !!x;
  }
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
      if (!closeTop() && screen === "game" && $("gameOverlay").hidden) pause();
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
    if (screen === "landing") keepBack();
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
    host.className = paused ? "overlay cover" : "overlay";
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
      const host = card("Coming soon", `${hero("wave")}<p>Horde mode is still in the workshop: endless rounds, ten hearts, every creature at once. See you there!</p>`, [["Play Adventure", "green", () => curtain(goMap)]], "yellow");
      host.firstElementChild.append(closer(shut));
      return;
    }
    if (!save.stars[TUTORIAL_END] && !save.introSeen) {
      save.introSeen = true; store();
      Sound.play("open");
      const host = card("New here?", "<p>Adventure teaches you the spells. Horde throws everything at you!</p>", [
        ["Go to Adventure", "green", () => curtain(goMap)], ["Play Horde", "coral", () => curtain(startRun)]]);
      host.firstElementChild.append(closer(shut));
    } else curtain(startRun);
  }

  // ---------- the world map ----------
  // The pup stands on a level and walks the road to the next one.
  let here = save.unlocked;   // the level the pup is standing on
  let walk = null;            // { path, t, time, id }
  let worldReady = false;
  let book = 0;               // the map on show: 0 is levels 1 to 30, 1 is 31 to 60, ...
  function goMap() {
    leaveBoard();
    show("map");
    book = Scene.bookOf(here);
    if (!worldReady) { worldReady = true; Scene.mountWorld($("worldArt"), Scene.landOf(here), PREVIEW ? LAST : undefined); }
    paintMap();
    placeToken(Scene.spotOf(here));
    follow(Scene.spotOf(here).y, true);
    Sound.music("map");
  }
  function paintMap() {
    const pct = (n) => `left:${(n.x / 390 * 100).toFixed(2)}%;top:${(n.y / Scene.MAP_H * 100).toFixed(3)}%`;
    const first = book * Scene.PER_BOOK, name = Scene.BOOKS[book].name, more = LAST > first + Scene.PER_BOOK, open = save.unlocked > first + Scene.PER_BOOK;
    Scene.paintBook($("worldArt"), book);
    $("books").hidden = LAST <= Scene.PER_BOOK;
    $("books").innerHTML = `<button data-book="${book - 1}" aria-label="Previous book"${book ? "" : " disabled"}>${icon(UI.back)}</button><b>${name}</b><button class="fwd" data-book="${book + 1}" aria-label="Next book${open ? "" : ", locked"}"${more ? "" : " disabled"}>${icon(open || !more ? UI.back : UI.lock)}</button>`;
    $("levels").innerHTML = LEVELS.slice(first, first + Scene.PER_BOOK).map((l) => {
      const open = l.id <= save.unlocked, n = save.stars[l.id] || 0, big = l.id % 10 === 0 ? " grand" : "";
      const spot = pct(Scene.spotOf(l.id));
      return open
        ? `<button class="node land${l.land}${big}${n ? " done" : " next"}" style="${spot}" data-level="${l.id}" aria-label="Level ${l.id}, ${l.name}, ${n} of 3 stars"><b>${l.id}</b>${n ? `<span class="stars">${[1, 2, 3].map((i) => icon(i <= n ? UI.star : UI.starEmpty)).join("")}</span>` : ""}${save.paws[l.id] ? `<i class="paw">${icon(UI.paw)}</i>` : ""}</button>`
        : `<button class="node shut${big}" style="${spot}" data-shut="${l.id}" aria-label="Level ${l.id}, locked">${icon(UI.lock)}</button>`;
    }).join("");
    $("walked").innerHTML = `<path class="way" d="${Scene.road(Math.max(1, Math.min(Scene.PER_BOOK, save.unlocked - first)))}"/>${Scene.signs(PREVIEW ? LAST : undefined, book)}`;
    $("total").innerHTML = icon(UI.star) + `<b>${Object.values(save.stars).reduce((a, b) => a + b, 0)}</b>`;
    $("mapBook").hidden = !hasBook();
    $("token").hidden = Scene.bookOf(here) !== book;
  }
  // Turns to another book. The pup waits on the last level you can play there.
  function turnBook(to) {
    if (curtainBusy || to < 0 || to * Scene.PER_BOOK >= LAST) return;
    if (save.unlocked <= to * Scene.PER_BOOK) { Sound.play("locked"); const b = $("books").querySelector(".fwd"); b.classList.remove("no"); void b.offsetWidth; b.classList.add("no"); return; }
    endWalk();
    Sound.play("page");
    curtain(() => { here = Math.min(save.unlocked, (to + 1) * Scene.PER_BOOK); goMap(); });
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
    placeToken(Scene.spotOf(id));
    return id;
  }
  function walkTo(id) {
    if (id === here) { arrive(id); return; }
    const path = [], step = id > here ? 1 : -1, base = book * Scene.PER_BOOK;
    for (let i = here - base; i !== id - base; i += step) path.push([i - 1, i - 1 + step]);
    walk = { path, t: 0, time: Math.min(1.5, 0.5 + path.length * 0.4), id, hops: 0 };
  }
  function arrive(id) {
    walk = null; here = id;
    placeToken(Scene.spotOf(id));
    const land = Scene.chapterOf(id);
    if (land > save.lands) {   // first steps in a new land
      save.lands = land; store();
      const [name, welcome] = Scene.BOOKS[Scene.bookOf(id)].lands[(land - 1) % 3];
      Sound.play("unlockLand");
      const host = card("New land!", `${hero("cheer")}<h4>${name}</h4><p>${welcome}</p>`, [["Explore", "green", () => levelCard(id)]], "yellow");
      host.classList.add("win"); host.insertAdjacentHTML("afterbegin", confetti);
      host.querySelector(".card").append(closer(shut));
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
    const named = Scene.BOOKS[book].lands[land.id - 1][0];
    if ($("worldName").textContent !== named) { $("worldName").textContent = named; $("map").dataset.land = land.id; }
  }
  function levelCard(id) {
    const l = LEVELS[id - 1], tint = ["green", "coral", "violet"][(l.land - 1) % 3];
    const kinds = [...new Set(l.enemies.map((e) => JSON.stringify([e.look || (e.traits || e.costumes || [e.type])[0], e.traits || e.costumes || [e.type]])))].map((k) => JSON.parse(k)), boss = l.enemies.some((e) => e.boss);
    const foe = ([t, badges]) => `<span class="foe" role="img" aria-label="${Creatures.get(l.land, t).name}">${Creatures.portrait(l.land, t, "open")}<span class="bds${badges.length > 2 ? " many" : ""}">${badges.map((b) => `<svg class="bd" viewBox="-26 -26 52 52">${Art.group(Art.badge(b), 3)}</svg>`).join("")}</span></span>`;
    Sound.play("open");
    const host = card(boss ? "Boss!" : `Level ${id}`, `<h4>${l.name}</h4>${starRow(save.stars[id] || 0)}<p class="goal">3 stars: win in ${inTurns(l.par)}${l.casts === 1 ? "<br>Only one line per turn!" : ""}</p><div class="faces">${kinds.map(foe).join("")}</div>`,
      [["Play", "green", () => curtain(() => startLevel(id))]], tint);
    host.firstElementChild.append(closer(shut));
  }

  // ---------- starting boards ----------
  // In a short, wide window the name, turns and clock sit beside the board instead of above it.
  const topRoom = () => ($("top").offsetWidth < $("game").offsetWidth * 0.7 ? 0 : $("top").offsetHeight + 4);
  function board(level) {
    tasks = []; finger = wheelFinger = null; paused = false;
    Sound.drawEnd(); Sound.intensity(0);
    state = E.createLevel(level);
    clock.total = clock.left = Math.max(3, (level.clock || 6) + save.tweaks.extra + (bonus[level.id] || 0)) * (save.relaxed && mode === "adventure" ? 2 : 1);
    clock.running = false; clock.rush = 0; clock.undone = false; lefts = []; clever = "";
    $("banner").hidden = true;
    if (screen !== "game") show("game"); else closeCards();
    $("game").dataset.land = level.land;
    $("game").classList.toggle("horde", mode === "horde");
    $("gameBook").hidden = !hasBook();
    R.resize(topRoom(), $("safe").offsetHeight, level.land, mode === "horde" ? "none" : Scene.tintOf(level.id));
    R.setLevel(state);
    R.setWheel(level.elements);
    if (!E.canUse(state, element)) element = level.elements[0];
    ready = true;
    hud();
  }

  // showMe: a ghost paw draws the winning lines until the player starts
  function startLevel(id, showMe) {
    settle();
    mode = "adventure"; run = null;
    const level = LEVELS[id - 1], land = Scene.chapterOf(id), fresh = land > save.lands;
    element = level.elements[0];
    here = id;
    if (fresh) save.lands = land;
    diary(id).plays++; store();
    board(level);
    Sound.music("land" + level.land);
    // Straight into a new land: its name flies by, and the player can already draw.
    const greet = () => {
      if (!fresh) return;
      Sound.play("unlockLand");
      $("banner").innerHTML = `<b class="long">${Scene.BOOKS[Scene.bookOf(id)].lands[(land - 1) % 3][0]}</b>New land!`;
      $("banner").hidden = false;
      later(1, () => { $("banner").hidden = true; });
    };
    const begin = () => { if (showMe || level.ghost) R.showDemo(state); greet(); };
    if (Tutorial.pages[id] && !save.seen[id]) {
      ready = false;
      hud();
      lesson(id, () => {
        save.seen[id] = true; store();
        closeCards();
        R.setLevel(state);
        ready = true;
        hud();
        begin();
      });
    } else begin();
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

  const BONE = Art.put(Extras.bone(), 0, 0, 0.5, -30), BONE_LEFT = BONE.map((q) => Object.assign({}, q, { f: q.f && "#cfc3ae", s: q.s && "#9c8f80" }));
  function hud() {
    if (!state) return;
    const horde = mode === "horde", left = E.turnsLeft(state);
    $("name").textContent = horde ? `Round ${run.round}` : state.level.name;
    $("turns").textContent = left;
    $("turnsWord").textContent = left === 1 ? "turn left" : "turns left";
    $("goal").textContent = horde ? "" : `3 stars: ${inTurns(state.level.par)}`;
    const back = $("undo"), at = R.toScreen(64, 556), box = $("game").getBoundingClientRect();
    back.hidden = !(ready && !paused && E.canUndo(state));
    back.style.left = at.x - box.left + "px"; back.style.top = at.y - box.top + "px";
    const treats = state.bones;
    $("hearts").classList.toggle("treats", !horde && treats.length > 0);
    $("name").classList.toggle("short", !horde && treats.length > 0);
    $("hearts").innerHTML = !horde && treats.length ? treats.map((b) => icon(b.got ? BONE : BONE_LEFT)).join("") : horde ? Array.from({ length: E.MAX_HEARTS }, (_, i) =>
      icon(i < run.hearts ? UI.heart : UI.heartEmpty)).join("") : "";
    $("hearts").setAttribute("aria-label", horde ? `${run.hearts} hearts` : treats.length ? `${treats.filter((b) => b.got).length} of ${treats.length} treats` : "");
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
        touches = 0;
        if (!state.castsUsed) lately = { wrong: {}, missed: 0, fizzled: false };
        if (mode === "adventure" && !save.playing) { save.playing = state.level.id; store(); }
        Sound.play("launch", { element: ev.spell }); Sound.drawStart(ev.spell);
        if (!clock.running) { clock.running = true; clock.left = clock.total; clock.last = performance.now(); lastTick = 0; Sound.intensity(0.6); }
      }
      else if (ev.type === "touched") { Sound.play("touch", { element: ev.spell, n: ++touches }); Sound.buzz("light"); }
      else if (ev.type === "marked") Sound.play("mark", { element: ev.element });
      else if (ev.type === "reacted") { Sound.play("react", { spell: ev.spell }); Sound.drawChange(ev.spell); Sound.buzz("medium"); }
      else if (ev.type === "fetched") { Sound.play("fetch", { n: state.bones.filter((b) => b.got).length }); Sound.buzz("light"); }
      else if (ev.type === "lit") { Sound.play("lit"); Sound.buzz("light"); }
      else if (ev.type === "stopped") { if (!ev.wall) lately.fizzled = true; Sound.play("fizzle"); Sound.buzz("medium"); }
      else if (ev.type === "castEnded") {
        finger = null;
        Sound.drawEnd();
        nextElement();
        lefts.push(clock.left);
        // Nothing left to draw, or the lines already win: the clock empties quickly.
        const wins = E.wouldWin(state), { id } = state.level;
        if (!E.castsLeft(state) || wins) { clock.kept = clock.left; clock.rushed = performance.now(); clock.rush = Math.max(1, clock.left / (wins ? RUSH : RUSH_UNSURE)); }
        else if (mode === "adventure" && id >= 3 && id <= 5 && !save.stars[id]) R.say(R.wheel.x - 34, R.wheel.y - 84, id === 3 ? `Now ${Art.SPELLS[element].name.toLowerCase()}!` : "One more line!");
      }
    }
    hud();
  }

  // Takes back the last line while the clock still runs. No time is given back.
  function undo() {
    if (!state || !ready || paused) return;
    tickClock();
    const el = ready && E.undoCast(state);
    if (!el) return;
    if (clock.rush) { clock.left = Math.max(0.3, clock.kept - (performance.now() - clock.rushed) / 1000); clock.rush = 0; }
    clock.undone = true;
    lefts.pop();
    element = el;
    lately.fizzled = false;
    R.sync(state);
    Sound.play("back");
    hud();
  }

  // The clock ran out: every line lands.
  function endTurn() {
    if (!state || !ready) return;
    if (state.cast && state.cast.live) lefts.push(0);   // the clock ran out under the finger
    finger = null;
    const events = E.endTurn(state, true), landing = events.findIndex((e) => e.type === "resolve");
    if (landing < 0) { apply(events); return; }
    tasks = [];
    ready = false;
    const beaten = events.filter((e) => e.type === "defeated"), best = Math.max(0, ...beaten.map((e) => beaten.filter((o) => o.line === e.line).length));
    lately.wrong = {}; lately.missed = 0;
    for (const e of events) if (e.type === "hit" && !e.strong) lately.wrong[e.id] = e.spell; else if (e.type === "missed") lately.missed++;
    if (mode === "adventure") {
      if (state.status === "won") {
        const spare = E.castsPerTurn(state) - events[landing].trails.length;
        if (state.turnsUsed <= state.level.par) clever = best >= 3 ? `One line beat ${best}!` : spare ? "And you had a line to spare!" : "";
        saveWin();
      } else if (state.status === "lost") saveLoss();
    }
    clock.running = false; clock.rush = 0; clock.undone = false;
    R.onEvents(events.slice(0, landing));
    Sound.drawEnd(); Sound.play("timeUp"); Sound.intensity(0);
    nextElement();
    hud();
    R.play(events.slice(landing), () => turnShown(beaten.length), (ev, n) => {
      if (ev.type === "hit") { Sound.play(ev.strong ? "hit" : "weak", { spell: ev.spell, n }); if (ev.strong) Sound.buzz("medium"); }
      else if (ev.type === "defeated") Sound.play("defeat", { type: state.enemies[ev.id].type });
      else if (ev.type === "missed") { Sound.play("fizzle"); Sound.buzz("light"); }
      else if (ev.type === "moved") Sound.play("jump");
      else if (ev.type === "dressed") Sound.play("page");
      else if (ev.type === "boom") { Sound.play("boom"); Sound.buzz("medium"); }
    });
  }
  function turnShown(beaten) {
    clock.left = clock.total;
    if (state.status !== "lost") R.cheer(beaten > 0, beaten > 2 ? "Woof woof!" : beaten > 1 ? "Woof!" : beaten ? "" : "Hmm?");
    if (state.status === "won") {
      if (mode === "horde") later(0.4, roundOver); else levelWon();
    } else if (state.status === "lost") {
      R.attack();
      later(0.8, mode === "horde" ? roundOver : levelLost);
    } else {
      ready = true;
      const { id, nudge } = state.level;
      if (nudge && !beaten && mode === "adventure" && state.enemies.every((e) => e.hp === e.maxHp)) R.showDemo(state);   // stuck: the ghost paw shows the way
      else if (id === 5 && mode === "adventure" && !save.stars[5] && state.enemies.some((e) => e.mark)) R.say(E.MAGE.x, E.MAGE.y - 120, "Splashes stay on!");
    }
    hud();
  }

  // Saved as soon as the level is won, before the show, so leaving early loses nothing.
  function saveWin() {
    const { id } = state.level, d = diary(id);
    d.wins++; d.turns = state.turnsUsed; d.stars = E.starsFor(state); d.left = Math.round(Math.min(...lefts) * 10) / 10;
    prize = "";
    const full = (from, n) => LEVELS.slice(from, from + n).length === n && LEVELS.slice(from, from + n).every((l) => save.stars[l.id] === 3);
    const book = Scene.bookOf(id) * Scene.PER_BOOK, land = Math.floor((id - 1) / 10) * 10, before = save.stars[id] || 0;
    save.stars[id] = Math.max(d.stars, before);
    if (d.stars === 3 && before < 3) {
      const names = Scene.BOOKS[Scene.bookOf(id)];
      if (full(book, Scene.PER_BOOK)) prize = `Every star in ${names.name}!`;
      else if (full(land, 10)) prize = `Every star in ${names.lands[(land - book) / 10][0]}!`;
    }
    if (clever) save.paws[id] = true;
    save.unlocked = Math.max(save.unlocked, Math.min(LAST, id + 1));
    struggles[id] = 0; delete bonus[id]; save.playing = 0;
    store();
  }
  function saveLoss() {
    const { id } = state.level;
    diary(id).losses++; save.playing = 0; store();
    struggles[id] = (struggles[id] || 0) + 1;
  }
  let prize = "";   // set when this win collected the last star of a land or a book
  function levelWon() {
    later(0.2, () => {
      Sound.play("win"); Sound.buzz("success");
      winCard();
      for (let i = 1; i <= E.starsFor(state); i++) later(0.05 + i * 0.12, () => Sound.play("star", { n: i }));
      if (prize) later(0.6, () => Sound.play("newBest"));
    });
  }
  function winCard() {
    const { id, par } = state.level, stars = E.starsFor(state), used = state.turnsUsed;
    const finished = PREVIEW && id === LAST;
    // Beating the tutorial earns the spell book, whichever way the player leaves.
    const leave = (fn) => () => (id === TUTORIAL_END && !save.seen.book ? gift(() => curtain(fn)) : curtain(fn));
    const host = card("Level clear!", `${hero("cheer")}${starRow(stars)}
       <p class="goal">You won in ${inTurns(used)}${stars < 3 ? `<br>3 stars: win in ${inTurns(par)}` : ""}</p>
       ${prize ? `<div class="best">${prize}</div>` : ""}${clever ? `<p class="clever">${icon(UI.paw)}<span><b>Clever spell!</b> ${clever}</span></p>` : ""}
       ${id === LAST ? `<p>${PREVIEW ? "That's the whole preview. Thank you for playing!" : "You cleared every land. More are on the way!"}</p>` : ""}`,
    [finished ? ["Tell us what you think", "green", () => feedback(winCard, true)] : id < LAST ? ["Next", "green", leave(() => startLevel(id + 1))] : ["Map", "green", leave(goMap)], ["Replay", "yellow", () => startLevel(id)],
      ...(id < LAST || finished ? [["Map", "plain", leave(goMap)]] : [])], "yellow");
    host.classList.add("win");
    host.insertAdjacentHTML("afterbegin", confetti);
  }
  // The comment box. Comments go to the maker's own Google Form (see edition.js).
  let draft = { who: "", text: "" };   // kept if the card is closed before sending
  // back: the card it was opened from
  // Until there is a form, the button copies the comment and the results, to paste in a message.
  function feedback(back, atEnd) {
    const online = !!EDITION.mail.url;
    const leave = atEnd ? ["Map", "plain", () => curtain(goMap)] : ["Close", "plain", back, "close"], x = () => closer(() => { Sound.play("close"); back(); });
    const host = card(atEnd ? "Thank you!" : "Say hello!", `<p>What was fun? What was confusing?</p>
      <input class="say" id="who" maxlength="40" placeholder="Your name (optional)" aria-label="Your name, optional" autocomplete="off">
      <textarea class="say" id="words" maxlength="1500" rows="4" placeholder="Your comment" aria-label="Your comment"></textarea>
      <p class="small">${online ? "Your level results are sent too. Only the game maker sees this." : "Tap Copy, then paste it in a message to whoever sent you this game. Your level results come along too."}</p><p class="said" role="status"></p>`,
      [[online ? "Send" : "Copy", "green", send], leave], "violet");
    host.firstElementChild.append(x());
    const who = $("who"), words = $("words"), said = host.querySelector(".said"), go = host.querySelector(".big");
    who.value = draft.who; words.value = draft.text;
    host.oninput = () => { draft = { who: who.value, text: words.value }; };
    function send() {
      const text = words.value.trim(), mail = EDITION.mail;
      if (!text) { said.textContent = "Write a few words first!"; words.focus(); return; }
      if (!online) {
        const all = text.includes("Spell Doodle playtest (") ? text : `${who.value.trim() || "No name"}: ${text}\n\n${results()}`;
        Promise.resolve().then(() => navigator.clipboard.writeText(all))
          .then(() => { said.textContent = "Copied! Now paste it in a message."; Sound.play("star", { n: 3 }); }, () => { words.value = all; words.select(); said.textContent = "Press and hold the text to copy it."; });
        return;
      }
      go.disabled = true; go.textContent = "Sending...";
      const form = new URLSearchParams({ [mail.name]: who.value.trim() || "No name", [mail.comment]: text, [mail.results]: results() });
      const stop = new AbortController(), late = setTimeout(() => stop.abort(), 12000);
      // Google does not let a page read its answer, so only a lost connection can be noticed.
      fetch(mail.url, { method: "POST", mode: "no-cors", body: form, signal: stop.signal })
        .then(() => {
          draft = { who: who.value, text: "" };
          if (!host.contains(go)) return;
          Sound.play("star", { n: 3 });
          card("Sent!", `${hero("cheer")}<p>Thank you! Every comment makes the game better.</p>`, [["Write another", "yellow", () => feedback(back, atEnd)], leave], "violet").firstElementChild.append(x());
        }, () => {
          if (!host.contains(go)) return;
          go.disabled = false; go.textContent = "Try again";
          said.textContent = "That didn't send. Check your internet. Your comment is still here.";
        }).finally(() => clearTimeout(late));
    }
  }
  function gift(done) {
    save.seen.book = true; store();
    Sound.play("gift");
    const host = card("A gift!", `${hero("wave")}<h4>Your own spell book</h4><p>You learned every spell! Peek inside any time you forget what beats what.</p>`,
      [["Open it", "violet", () => spellBook(done)]], "violet");
    host.classList.add("win"); host.insertAdjacentHTML("afterbegin", confetti);
    host.querySelector(".card").append(closer(() => { Sound.play("close"); done(); }));
  }
  const HOW = {
    fire: "The leaf badge burns: use fire.", water: "The stone badge wears down: use water.", wind: "The wing badge gets blown away: use wind.",
    steam: "The shield badge needs steam: mix water and fire.", firestorm: "The swarm badge needs a firestorm: mix wind and fire.", ice: "The speed badge needs ice: mix water and wind.",
  };
  function levelLost() {
    const { id, hint } = state.level;
    const buttons = [["Try again", "coral", () => startLevel(id)]];
    if (struggles[id] >= 3 && !bonus[id]) buttons.unshift(["Try with +3 seconds", "green", () => { bonus[id] = 3; startLevel(id); }]);
    if (id <= DEMO_END) buttons.push(["Show me how", "yellow", () => startLevel(id, true)]);
    buttons.push(["Map", "plain", () => curtain(goMap)]);
    Sound.play("lose");
    const left = E.living(state), all = state.enemies.length, treats = state.bones.filter((b) => !b.got).length;
    const title = left.length + (treats ? 1 : 0) === 1 && all > 1 ? "So close!" : left.length < all ? "Not quite!" : "Try again!";
    card(title, `${hero("think")}<p>${advice(left, treats, all, hint)}</p>`, buttons);
  }
  // Looks at who is still standing and at what the last turn did wrong.
  function advice(left, treats, all, hint) {
    if (!left.length) return `${treats === 1 ? "One treat is" : treats + " treats are"} still out there! Run a line over every bone.`;
    const name = (e) => Creatures.get(state.level.land, e.look || e.type).name, needs = (e) => E.ENEMIES[E.openTraits(e)[0]].beatenBy;
    const bounced = left.find((e) => lately.wrong[e.id]), e = bounced || left[0], many = /s$/.test(name(e)), how = HOW[needs(e)];
    if (bounced) {
      const was = lately.wrong[e.id], late = E.PARTS[was].length > 1 && E.PARTS[needs(e)].length === 1;
      return `${Art.SPELLS[was].name} bounced off the ${name(e)}. ${late ? `Your spell changed too soon. Hit the ${name(e)} before it mixes!` : how}`;
    }
    if (left.length === all && hint) return hint;
    if (lately.fizzled) return `A line fizzled before it got to the ${name(e)}. A changed spell stops at the next line, so go around!`;
    return `${lately.missed ? "One line hit nothing. " : ""}The ${name(e)} ${many ? "are" : "is"} still standing. ${how}`;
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
  const resume = () => { closeCards(); setPaused(false); hud(); };
  function pause() {
    if (paused || !state || !$("gameOverlay").hidden) return;
    dropLine();
    setPaused(true);
    hud();
    Sound.play("open");
    const book = hasBook() ? [["Spell book", "violet", () => spellBook(pauseCard)]] : [];
    pauseCard();
    function pauseCard() {
      const { level } = state;
      (mode === "horde"
        ? card("Paused", `<p>You reached round ${run.round}.</p>`, [["Keep playing", "green", resume], ...book,
          ["Quit run", "coral", () => { recordBest(); curtain(goLanding); }]])
        : card("Paused", "", [["Resume", "green", resume], ["Restart", "yellow", () => startLevel(level.id)], ...book,
          ...(Tutorial.pages[level.id] ? [["How to play", "yellow", () => lesson(level.id, pauseCard)]] : []),
          ["Map", "plain", () => curtain(goMap)]])).classList.add("cover");
      $("gameOverlay").querySelector(".card").append(closer(() => { Sound.play("close"); resume(); }));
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
    dropLine();
    setPaused(true);
    hud();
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
  // A pause in the middle of a line drops that line. If it was the first one, the turn starts over.
  function dropLine() {
    finger = null; wheelFinger = null;
    R.wheel.focus = null;
    Sound.drawEnd();
    if (!E.cancelCast(state)) return;
    R.sync(state);
    if (!state.castsUsed && !clock.undone) { clock.running = false; clock.left = clock.total; Sound.intensity(0); }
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
    window.addEventListener("blur", () => { if (finger !== null) pause(); });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && finger !== null) pause();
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
      return `Level ${l.id} ${l.name}: tries ${d.plays}, wins ${d.wins}, losses ${d.losses}, quits ${d.quits}` + (d.wins ? `, last win in ${inTurns(d.turns)} (3 stars: ${inTurns(l.par)})${d.stars ? `, ${d.stars} stars` : ""}, ${d.left}s left, best ever ${save.stars[l.id] || 0} stars` : "");
    });
    return [`Spell Doodle playtest (${EDITION.name})`, `Reached level ${save.unlocked} of ${LAST}.${PREVIEW ? "" : ` Best Horde round: ${save.best}.`}`, ...(save.relaxed ? ["Relaxed clock is on."] : []), ...rows].join("\n");
  }
  function copyResults(box, note) {
    Promise.resolve().then(() => navigator.clipboard.writeText(box.value))
      .then(() => { note.textContent = "Copied! Paste it in a message."; }, () => { box.select(); note.textContent = "Press and hold the text to copy it."; });
  }
  function settings() {
    Sound.play("open");
    const host = card("Settings", `${soundRow()}
      <button class="toggle wide" id="relaxed" aria-pressed="${save.relaxed}">${icon(UI.hourglass)}<span>Relaxed clock<small>Twice the time. You still earn every star!</small></span></button>
      <details class="tools"><summary>${PREVIEW ? "For playtesters" : "Playtest tools"}</summary>
        <label class="row"${PREVIEW ? " hidden" : ""}><span>Extra clock time</span><b id="extraOut"></b><input id="extra" type="range" min="-3" max="6" step="1" value="${save.tweaks.extra}"></label>
        <label class="row"${PREVIEW ? " hidden" : ""}><span>Horde starting round</span><b id="startOut"></b><input id="startRound" type="range" min="1" max="25" step="1" value="${save.tweaks.startRound}"></label>
        <div class="mini"></div><textarea id="report" class="report" readonly hidden rows="4" aria-label="Playtest results"></textarea><p id="note" role="status"></p></details>`,
    [["Done", "green", closeCards, "close"]], "yellow");
    wireSound(host);
    host.firstElementChild.append(closer(shut));
    $("relaxed").onclick = () => { save.relaxed = !save.relaxed; store(); $("relaxed").setAttribute("aria-pressed", save.relaxed); Sound.play("tap"); };
    const say = (text) => { $("note").textContent = text; };
    let sure = 0;
    host.querySelector(".mini").append(
      ...(PREVIEW ? [button("Leave a comment", "yellow", () => feedback(settings))] : []),
      button("Copy my results", "green", () => { $("report").value = results(); $("report").hidden = false; copyResults($("report"), $("note")); }),
      ...(PREVIEW ? [] : [button("Unlock all levels", "yellow", () => { save.unlocked = here = LAST; save.lands = Scene.chapterOf(LAST); store(); say("All levels unlocked"); refresh(); })]),
      button("Reset progress", "coral", (() => () => {
        if (!sure) { sure = Date.now(); say("Tap again to erase stars, levels and best round"); return; }
        if (Date.now() - sure < 700) return;   // a nervous double tap is not a yes
        sure = 0; here = 1;
        save = Object.assign(JSON.parse(JSON.stringify(FRESH)), { tweaks: save.tweaks, sound: save.sound, relaxed: save.relaxed });
        struggles = {}; bonus = {};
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
  // Back closes an open card, then pauses a game. On the map it goes to the title page.
  let kept = false;
  function keepBack() {
    if (kept || window !== window.top) return;
    try { history.pushState({ game: true }, ""); kept = true; } catch (err) { /* Back leaves the page */ }
  }
  function setupBack() {
    window.addEventListener("popstate", () => {
      if (!kept) return;
      kept = false;
      if (screen === "landing") { if (!closeTop()) history.back(); return; }
      if (!curtainBusy) {
        if (closeTop()) { /* back to where the card was opened */ }
        else if (screen === "game" && $("gameOverlay").hidden) pause();
        else { if (mode === "horde") recordBest(); curtain(screen === "game" && mode === "adventure" ? goMap : goLanding); }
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
  $("undo").innerHTML = icon(UI.restart) + "<span>Undo</span>";
  $("undo").onclick = undo;
  window.addEventListener("resize", () => { if (state) { R.resize(topRoom(), $("safe").offsetHeight); hud(); } });
  $("glass").innerHTML = icon(UI.hourglass);
  $("books").onclick = (ev) => { const b = ev.target.closest("button"); if (b) turnBook(+b.dataset.book); };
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
    onAdventure: () => { Sound.play("open"); curtain(goMap); },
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
  const side = matchMedia("(orientation: landscape) and (max-height: 500px) and (min-width: 500px) and (pointer: coarse)");
  if (side.addEventListener) side.addEventListener("change", () => { if (side.matches) pause(); });   // the "turn your phone" page is up
  requestAnimationFrame(loop);

  return { startLevel, get state() { return state; }, get run() { return run; }, get clock() { return clock; }, get save() { return save; }, get ready() { return ready; }, get finger() { return finger; }, get wheelFinger() { return wheelFinger; }, get element() { return element; }, get busy() { return curtainBusy || !!walk; } };
})();
