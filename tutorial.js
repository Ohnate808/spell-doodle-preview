"use strict";
// The pop-up lessons. Each level with something new has a few pinned notes to flip through.
const Tutorial = (function () {
  const { SPELLS, PAPER, INK, ELEMENT, group, mage } = Art;
  const LOOP = 5;   // seconds per little animation
  const wrap = (x, y, s, inner) => `<g transform="translate(${x} ${y}) scale(${s})">${inner}</g>`;
  const who = (type, x, y, mood, s) => wrap(x, y, s || 0.72, `<ellipse cy="33" rx="30" ry="7" fill="#4f8a1c" opacity=".5"/>` + group(Creatures.get(1, type).shapes(mood || "open"), 3.6));
  const caster = (x, y, el) => wrap(x || 140, y || 142, 0.5, group(mage(el || null), 4));
  const anim = (name, values, times) => `<animate attributeName="${name}" dur="${LOOP}s" repeatCount="indefinite" values="${values.join(";")}" keyTimes="${times.join(";")}"/>`;
  // Something that is only there from t0 to t1 (parts of the loop, 0 to 1)
  const during = (t0, t1, inner) => `<g opacity="0">${anim("opacity", [0, 0, 1, 1, 0, 0], [0, t0, Math.min(t1, t0 + 0.03), t1 - 0.01, t1, 1])}${inner}</g>`;
  // A spell line drawing itself between t0 and t1
  const line = (d, spell, t0, t1) => `<g opacity="0" fill="none" stroke-linecap="round" stroke-linejoin="round">${anim("opacity", [0, 0, 1, 1, 0], [0, t0, t0 + 0.005, 0.93, 1])}` +
    [[9, PAPER], [5, SPELLS[spell].color]].map(([w, c]) => `<path d="${d}" pathLength="1" stroke-dasharray="1.02" stroke="${c}" stroke-width="${w}" stroke-dashoffset="1.02">${anim("stroke-dashoffset", [1.02, 1.02, 0, 0], [0, t0, t1, 1])}</path>`).join("") + "</g>";
  const word = (x, y, text, color, size) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="${size || 20}" font-weight="900" fill="${color}" stroke="${INK}" stroke-width="5" stroke-linejoin="round" paint-order="stroke">${text}</text>`;
  const ten = (x, y, t) => during(t, 0.93, word(x, y, "10", "#ffd23d", 30));
  const mark = (el, x, y, t) => during(t, 0.93, wrap(x, y, 0.8, `<circle r="13" fill="${PAPER}"/><circle r="11" fill="${INK}"/><circle r="9" fill="${SPELLS[el].slice}"/>` + wrap(0, 0, 0.5, group(ELEMENT[el]))));
  const cross = (x, y, t) => during(t, 0.93, `<path d="M${x - 7} ${y - 7}l14 14M${x + 7} ${y - 7}l-14 14" stroke="${PAPER}" stroke-width="10" stroke-linecap="round"/><path d="M${x - 7} ${y - 7}l14 14M${x + 7} ${y - 7}l-14 14" stroke="#d94b49" stroke-width="5" stroke-linecap="round"/>`);
  const clockBar = (from) => `<g><rect x="62" y="12" width="164" height="17" rx="8.5" fill="${PAPER}" stroke="${INK}" stroke-width="3"/><rect x="64" y="14" width="160" height="13" rx="6.5" fill="#58b8f5">${anim("width", [160, 160, 0, 0], [0, from, 0.62, 1])}</rect>${wrap(48, 20, 0.95, group(Art.UI.hourglass || []))}</g>`;
  const badge = (type, x, y, k) => wrap(x, y, k || 0.8, group(Art.badge(type), 3));
  const pie = (x, y, slices, swell) => {
    const n = slices.length, home = n === 2 ? [Math.PI, 0] : [-Math.PI * 5 / 6, -Math.PI / 6, Math.PI / 2], half = Math.PI / n, r = 40;
    const cut = (i, big) => {
      const w = half * (big ? 1.32 : 1), q = r * (big ? 1.28 : 1), a = home[i] - w, z = home[i] + w, f = (v) => v.toFixed(1);
      return `<path d="M0 0L${f(Math.cos(a) * q)} ${f(Math.sin(a) * q)}A${f(q)} ${f(q)} 0 ${w * 2 > Math.PI ? 1 : 0} 1 ${f(Math.cos(z) * q)} ${f(Math.sin(z) * q)}Z" fill="${SPELLS[slices[i]].slice}" stroke="${PAPER}" stroke-width="4" stroke-linejoin="round"/>` +
        wrap(Math.cos(home[i]) * q * 0.6, Math.sin(home[i]) * q * 0.6, big ? 1.35 : 0.9, group(ELEMENT[slices[i]]));
    };
    return wrap(x, y, 1, `<circle r="${r + 6}" fill="#7a4a2c"/>${slices.map((s, i) => cut(i)).join("")}${during(0.25, 0.9, cut(swell, true))}`);
  };
  const hand = (values, times) => `<g><animateTransform attributeName="transform" type="translate" dur="${LOOP}s" repeatCount="indefinite" values="${values.join(";")}" keyTimes="${times.join(";")}"/><path transform="scale(.8)" d="M-6 2C-6 -6 6 -6 6 2V18L16 21C22 23 22 28 21 33L18 45H-6L-15 31C-17 26 -11 23 -6 28Z" fill="${PAPER}" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/></g>`;

  // Things on the board. A treat disappears when the line gets there, at time t.
  const treat = (x, y, t) => `<g>${anim("opacity", [1, 1, 0, 0], [0, t, t + 0.02, 1])}${wrap(x, y, 0.85, group(Extras.bone(), 3))}</g>` + during(t, 0.93, word(x, y - 14, "Yum!", "#ffd23d", 17));
  const block = (x, y) => wrap(x, y, 1, group(Extras.BLOCK[2](), 3));
  const tile = (el, x, y) => wrap(x, y, 0.95, group(Extras.TILE[el](), 3));

  const ONE_LINE = [{ h: "One good line", p: "Some levels give you just one line a turn. Take your time, then draw it all in one go!", a: caster(0, 0, "fire") + who("treant", 66, 100, "joy", 0.55) + who("treant", 214, 80, "open", 0.55) + who("treant", 66, 58, "joy", 0.55) + who("treant", 214, 34, "open", 0.55) + line("M140 146L66 102L214 82L66 60L214 36", "fire", 0.08, 0.56) + ten(66, 102, 0.62) + ten(214, 82, 0.66) + ten(66, 60, 0.7) + ten(214, 38, 0.74) }];

  // Pictures are 280 x 200 with the pup at the bottom centre.
  const pages = {
    1: [
      { h: "Draw a line", p: "Touch your pup, then swipe up through the stumps.", a: caster(0, 0, "fire") + who("treant", 140, 92, "joy", 0.6) + who("treant", 140, 38, "open", 0.6) + line("M140 146V22", "fire", 0.12, 0.45) + hand(["140 146", "140 146", "140 24", "140 24"], [0, 0.12, 0.45, 1]) },
      { h: "Watch the clock", p: "Drawing starts it. Lifting your finger ends the line. When time runs out, your spell lands. Boom!", a: caster(0, 0, "fire") + who("treant", 140, 74) + clockBar(0.12) + line("M140 146V52", "fire", 0.1, 0.34) + ten(140, 74, 0.64) }],
    2: [
      { h: "Bend your line", p: "One line hits everyone it touches. Keep your finger down until you have them all!", a: caster(0, 0, "fire") + who("treant", 76, 100, "joy", 0.62) + who("treant", 204, 78, "open", 0.62) + who("treant", 92, 38, "joy", 0.62) + line("M140 146L76 102L204 78L92 34", "fire", 0.08, 0.52) + ten(76, 102, 0.62) + ten(204, 80, 0.67) + ten(92, 42, 0.72) },
      { h: "Check the badge", p: "Every creature wears one. See a leaf? Fire burns it right up!", a: who("treant", 92, 100, "joy", 1.15) + badge("treant", 178, 92, 1.7) + wrap(236, 92, 1.15, group(Art.SPELL_ICON.fire, 3)) }],
    3: [
      { h: "New element: Water!", p: "Tap or slide on the wheel to pick. Water wears down the stone badge.", a: pie(140, 96, ["fire", "water"], 1) + hand(["230 150", "230 150", "168 104", "168 104", "230 150"], [0, 0.08, 0.28, 0.85, 1]) },
      { h: "Two lines a turn", p: "Lift, then draw again while the clock runs. Your wand switches elements by itself!", a: caster(0, 0, "water") + who("treant", 80, 74) + who("rock", 200, 74) + clockBar(0.08) + line("M140 146L80 114V46", "fire", 0.08, 0.26) + line("M140 146L200 114V46", "water", 0.32, 0.5) + ten(80, 76, 0.64) + ten(200, 76, 0.7) }],
    4: [{ h: "New element: Wind!", p: "Gusts knock flyers right out of the air. You still get two lines, so pick the right two.", a: caster(0, 0, "wind") + who("bat", 72, 56) + who("bat", 208, 56) + line("M140 146L72 112V56L140 26L208 56", "wind", 0.1, 0.48) + ten(72, 58, 0.6) + ten(208, 58, 0.7) }],
    5: [
      { h: "Shields up!", p: "Fire and water bounce off. But look: water leaves a splash! It stays on for your next turn, too.", a: caster(0, 0, "water") + who("guard", 140, 56) + line("M140 146V60", "water", 0.12, 0.42) + mark("water", 170, 76, 0.42) },
      { h: "Make steam", p: "Now hit the wet knight with fire. Fire and water make steam, and steam slips past shields!", a: caster(0, 0, "fire") + who("guard", 140, 60) + wrap(172, 80, 0.8, `<circle r="13" fill="${PAPER}"/><circle r="11" fill="${INK}"/><circle r="9" fill="${SPELLS.water.slice}"/>` + wrap(0, 0, 0.5, group(ELEMENT.water))) + line("M140 146V64", "fire", 0.12, 0.4) + line("M140 60V14", "steam", 0.4, 0.5) + during(0.42, 0.93, word(210, 46, "Steam!", SPELLS.steam.color)) + ten(140, 62, 0.62) }],
    6: [
      { h: "Oops! Too soon", p: "A spell changes only once. If fire turns to steam first, it can't burn the stump anymore.", a: caster(0, 0, "fire") + who("treant", 140, 108, "joy", 0.6) + who("guard", 140, 42, "open", 0.62) + line("M140 146L70 120V42H132", "water", 0.06, 0.32) + line("M140 146V46", "fire", 0.4, 0.58) + during(0.6, 0.93, word(206, 46, "Steam!", SPELLS.steam.color)) + cross(84, 84, 0.66) },
      { h: "Knight goes last", p: "Burn the stump while your spell is still fire. Then make your steam!", a: caster(0, 0, "fire") + who("treant", 66, 74, "open", 0.6) + who("guard", 196, 42, "open", 0.62) + line("M140 146L206 118L196 46", "water", 0.05, 0.24) + mark("water", 226, 62, 0.24) + line("M140 146L70 80", "fire", 0.34, 0.45) + line("M70 80L194 44", "fire", 0.45, 0.58) + during(0.59, 0.93, word(200, 92, "Steam!", SPELLS.steam.color)) + ten(66, 76, 0.66) + ten(196, 46, 0.72) }],
    7: [{ h: "Fan the flames", p: "One little flame can't catch a whole swarm. Wind and fire make a firestorm!", a: caster(0, 0, "fire") + who("rats", 140, 46, "open", 0.8) + line("M140 146V60", "wind", 0.06, 0.24) + mark("wind", 172, 72, 0.24) + line("M140 146L202 116V74L150 50", "fire", 0.34, 0.54) + during(0.55, 0.93, word(140, 104, "Firestorm!", SPELLS.firestorm.color)) + ten(140, 50, 0.68) }],
    8: [
      { h: "Lines can mix", p: "Splashes won't stick here. Cross a line of another element instead: your spell changes right there!", a: caster(0, 0, "fire") + who("guard", 140, 36, "open", 0.6) + line("M140 146L60 120V92H226", "water", 0.06, 0.34) + line("M140 146V92", "fire", 0.42, 0.52) + line("M140 92V20", "steam", 0.52, 0.64) + during(0.54, 0.93, word(200, 76, "Steam!", SPELLS.steam.color)) }],
    9: [
      { h: "Lines get in the way", p: "The first line you cross changes your spell. The next one stops it. Go around!", a: caster(0, 0, "fire") + line("M140 146L36 124V98H226", "water", 0.03, 0.22) + line("M140 146L36 124V58H226", "water", 0.25, 0.42) + line("M140 146V98", "fire", 0.5, 0.57) + line("M140 98V60", "steam", 0.57, 0.64) + cross(140, 58, 0.65) },
      { h: "Your safe space", p: "Right around your pup, lines never mix. No accidents before you get going!", a: `<circle cx="140" cy="160" r="62" fill="#fffbd0" opacity=".75"><animate attributeName="r" dur="2.5s" repeatCount="indefinite" values="58;66;58"/></circle><circle cx="140" cy="160" r="42" fill="#fff" opacity=".7"/>` + caster(0, 0, "fire") + line("M140 146L62 96V30", "water", 0.08, 0.36) + line("M140 146L218 96V30", "fire", 0.42, 0.7) }],
    10: [
      { h: "Foxes on the move", p: "Foxes jump after each turn. The arrow shows where.", a: caster(0, 0, "fire") + `<path d="M108 74H180M168 62L182 74L168 86" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><path d="M108 74H180M168 62L182 74L168 86" fill="none" stroke="#ffc846" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>` + `<g><animateTransform attributeName="transform" type="translate" dur="${LOOP}s" repeatCount="indefinite" values="0 0;0 0;72 -34;144 0;144 0" keyTimes="0;.45;.55;.65;1"/>${who("wolf", 68, 74)}</g>` },
      { h: "Freeze!", p: "Water and wind make ice. Ice stops a fox in its tracks.", a: caster(0, 0, "wind") + who("wolf", 140, 52) + line("M140 146L84 118L136 56", "water", 0.06, 0.26) + mark("water", 172, 76, 0.26) + line("M140 146L200 118L146 56", "wind", 0.36, 0.54) + during(0.55, 0.93, word(214, 40, "Ice!", SPELLS.ice.color, 24)) + ten(140, 54, 0.68) }],
    11: [
      { h: "New faces, same badges", p: "Creatures look different in every land. The badge always tells you who's who.", a: (() => { const C = (l, t, x) => wrap(x, 62, 0.78, group(Creatures.get(l, t).shapes("open"), 3.6)); return C(1, "treant", 56) + C(2, "treant", 118) + C(1, "guard", 188) + C(2, "guard", 246) + badge("treant", 87, 142, 1.2) + badge("guard", 217, 142, 1.2); })() },
      { h: "Fetch the treats!", p: "Run a line over every bone, then beat the creatures. Any spell can fetch!", a: caster(0, 0, "fire") + treat(70, 92, 0.24) + treat(204, 84, 0.38) + who("treant", 140, 36, "joy", 0.6) + line("M140 146L70 94L204 86L144 38", "fire", 0.08, 0.52) + ten(140, 40, 0.66) }],
    13: ONE_LINE,
    16: [{ h: "Bonk!", p: "Walls stop a spell cold. Go around the end instead!", a: caster(0, 0, "fire") + who("treant", 140, 38, "joy", 0.6) + block(84, 92) + block(110, 92) + block(136, 92) + block(162, 92) + line("M140 146V108", "fire", 0.05, 0.16) + cross(140, 108, 0.17) + line("M140 146L214 104V70L146 40", "fire", 0.36, 0.6) + ten(140, 40, 0.68) }],
  };

  // ---------- the spell book: which spell beats which badge ----------
  const TRAITS = { treant: "Leafy", rock: "Stone", bat: "Flying", guard: "Shielded", rats: "Swarm", wolf: "Fast" };
  const BOOK = [["fire", "treant"], ["water", "rock"], ["wind", "bat"], ["steam", "guard", "water", "fire"], ["firestorm", "rats", "wind", "fire"], ["ice", "wolf", "water", "wind"]];
  function book(land) {
    const spell = (s, k) => `<svg class="sp" viewBox="-24 -24 48 48" style="width:${k}px;height:${k}px">${group(Art.SPELL_ICON[s], 3)}</svg>`;
    const row = ([s, type, a, b]) => `<li class="${a ? "mix" : "pure"}"><span class="make">${a ? spell(a, 24) + "<i>+</i>" + spell(b, 24) + "<i>=</i>" : ""}${spell(s, 42)}<b>${SPELLS[s].name}</b></span>
      <span class="beats">beats</span><span class="foe"><svg class="bd" viewBox="-26 -26 52 52">${group(Art.badge(type), 3)}</svg><b>${TRAITS[type]}</b>${Creatures.portrait(land, type, "open")}</span></li>`;
    const splash = `<svg class="sp" viewBox="-24 -24 48 48" style="width:34px;height:34px"><circle r="21" fill="${INK}"/><circle r="17" fill="${SPELLS.water.slice}"/>${wrap(0, 0, 0.9, group(ELEMENT.water))}</svg>`;
    const know = [
      [`<b class="num gold">10</b>`, "The right spell hits for 10."],
      [`<svg class="sp" viewBox="-26 -26 52 52" style="width:34px;height:34px">${group(Art.badge("guard"), 3)}</svg>`, "The wrong spell is blocked. It only does 1."],
      [splash, "A splash stays on a creature, even next turn. Add another element to mix them!"],
      [spell("steam", 34), "A mixed spell forgets its old elements. Steam can't burn leaves!"],
    ];
    return `<ul class="pagesheet">${BOOK.map(row).join("")}</ul><h4 class="know">Good to know</h4><ul class="tips">${know.map(([i, t]) => `<li><i>${i}</i><span>${t}</span></li>`).join("")}</ul>`;
  }

  // One pinned note
  const note = (page) => `<svg class="scene" viewBox="0 0 280 200" aria-hidden="true"><rect width="280" height="200" fill="#a5da4b"/><path d="M0 0H280V14Q210 26 140 14T0 16Z" fill="#7fc234"/><ellipse cx="70" cy="150" rx="60" ry="9" fill="#c6ec62" opacity=".7"/><ellipse cx="220" cy="100" rx="56" ry="8" fill="#c6ec62" opacity=".6"/>${page.a}</svg><h4>${page.h}</h4><p>${page.p}</p>`;
  return { pages, note, book };
})();
