"use strict";
// The title page: a paper theatre that pops up out of an open storybook.
// Every piece is painted once on its own small canvas. After that only CSS moves the pieces, which is cheap on a phone.
const Landing = (function () {
  // THE NAME OF THE GAME: one or two lines. Any letters, plus & and '. The logo draws itself from this.
  // Two o's side by side turn into the dog's eyes.
  // After changing it, run: node tools/make-icons.js
  const TITLE = ["Spell", "Doodle"];

  const { S, P, L, E, put, cloud, star5, INK, PAPER } = Art;
  // The public preview has no Horde yet: its ticket is boarded up.
  const PREVIEW = typeof EDITION !== "undefined" && EDITION.preview === true;

  // ---------- paper and brushes ----------
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pen = document.createElement("canvas").getContext("2d");
  // A colour that fades from one point to another. Works as the fill of any shape.
  function fade(x0, y0, x1, y1, ...colors) {
    const g = pen.createLinearGradient(x0, y0, x1, y1);
    colors.forEach((k, i) => g.addColorStop(i / (colors.length - 1), k));
    return g;
  }
  function glow(x, y, r, ...colors) {
    const g = pen.createRadialGradient(x, y, 0, x, y, r);
    colors.forEach((k, i) => g.addColorStop(i / (colors.length - 1), k));
    return g;
  }

  // Paper tooth: tiny bumps lit from the upper left. Made once.
  let tooth = null;
  function grain(c, amount) {
    if (!tooth) {
      const n = 192, h = new Float32Array(n * n), at = (x, y) => h[((y + n) % n) * n + (x + n) % n];
      seed = 7;
      for (const [step, k] of [[1, 0.55], [2, 0.7], [4, 0.35]]) {
        const m = n / step, v = Array.from({ length: m * m }, rnd);
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
          const fx = x / step, fy = y / step, x0 = Math.floor(fx), y0 = Math.floor(fy), a = fx - x0, b = fy - y0;
          const g = (i, j) => v[((y0 + j) % m) * m + (x0 + i) % m];
          h[y * n + x] += k * ((g(0, 0) * (1 - a) + g(1, 0) * a) * (1 - b) + (g(0, 1) * (1 - a) + g(1, 1) * a) * b);
        }
      }
      tooth = document.createElement("canvas"); tooth.width = tooth.height = n;
      const t = tooth.getContext("2d"), img = t.createImageData(n, n);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const slope = at(x + 1, y + 1) - at(x - 1, y - 1), i = (y * n + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = slope > 0 ? 255 : 20;
        img.data[i + 3] = Math.min(255, Math.abs(slope) * 150);
      }
      t.putImageData(img, 0, 0);
    }
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = amount; c.globalCompositeOperation = "source-atop";
    c.fillStyle = c.createPattern(tooth, "repeat"); c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    c.restore();
  }

  // One sheet of cut paper: soft shadow below, bright cut edge on the side of the light.
  function sheet(c, d, color, o) {
    o = o || {};
    const p = new Path2D(d), rule = o.hole ? "evenodd" : "nonzero", k = c.k;
    c.save();
    c.shadowColor = `rgba(${o.tint || "24,12,52"},${o.a === undefined ? 0.42 : o.a})`; c.shadowBlur = (o.blur || 12) * k; c.shadowOffsetY = (o.drop === undefined ? 5 : o.drop) * k; c.shadowOffsetX = (o.side || 0) * k;
    c.fillStyle = o.rim || "#fff"; c.fill(p, rule);
    c.restore();
    c.save(); c.clip(p, rule); c.translate((o.edge || 1.6) * 0.45, o.edge || 1.6);
    c.fillStyle = color; c.fill(p, rule); c.restore();
  }
  // The hero has black fur, so the lines around it are a little darker than the usual ink.
  const darker = (shapes) => shapes.map((sh) => sh.s === INK ? Object.assign({}, sh, { s: LINE }) : sh);
  // A sticker: soft shadow, white cut edge, then the inked drawing.
  function sticker(c, shapes, edge, shadow) {
    const k = c.k;
    c.save();
    if (shadow !== 0) { c.shadowColor = "rgba(24,12,52,.45)"; c.shadowBlur = 7 * k; c.shadowOffsetY = 4 * k; }
    const flat = document.createElement("canvas"); flat.width = c.canvas.width; flat.height = c.canvas.height;
    const f = flat.getContext("2d"); f.setTransform(c.getTransform()); Art.draw(f, shapes, edge);
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(flat, 0, 0);
    c.restore();
    Art.draw(c, shapes);
  }

  // ---------- the hero: a fluffy black and white doodle pup in a wizard hat ----------
  // Drawn after the owner's own dog. Origin = between the paws, about 335 tall.
  const LINE = "#210e08", FUR = "#453530", FUR2 = "#34261f", FUR3 = "#5d4942", WHITE = "#fef5e7", WHITE2 = "#ecd6c3";
  const VIOLET = ["#a678dc", "#8656bd", "#c49bf0"], GOLD = "#ffd23d", GOLD2 = "#f4ac22", MINT = "#97dfb4", MINT2 = "#63bd8c", PINK = "#fda396";
  const side = (shapes, flip) => put(shapes, 0, 0, 1, 0, flip);

  const stitch = (d) => ({ d, s: "rgba(255,253,247,.8)", w: 2.4, k: [5.5, 6] });   // white thread
  const tail = () => [S("M58 -10C78 -2 100 -6 112 -16A17 17 0 0 0 130 -38A18 18 0 0 0 126 -66A17 17 0 0 0 101 -76A16 16 0 0 0 80 -60C76 -46 70 -36 58 -32Z", WHITE, 6, [
    P("M50 -44C70 -52 74 -40 82 -44C84 -34 96 -32 90 -24C98 -16 88 -8 90 4H50Z", FUR), P("M96 -4C112 -12 122 -28 120 -50L140 -60V4Z", WHITE2)])];
  const body = () => {
    const leg = [S("M-46 -50C-52 -30 -48 -16 -51 -6C-52 6 -40 9 -27 9C-13 9 -7 3 -8 -8L-4 -50Z", WHITE, 6, [
      P("M-60 -56V-30C-52 -34 -48 -22 -42 -28C-36 -34 -32 -20 -26 -26C-20 -32 -16 -24 0 -34V-56Z", FUR), P("M-20 -24C-12 -12 -16 4 -26 12H0V-30Z", WHITE2)]), L("M-34 7V-2M-22 7V-2", 3.6)];
    const cape = [S("M-24 -120C-56 -110 -82 -62 -94 -16C-82 -7 -66 -5 -52 -8C-51 -44 -42 -84 -16 -110Z", VIOLET[0], 6.4, [
      P("M-24 -120C-52 -110 -80 -62 -92 -16L-80 -10C-70 -54 -48 -98 -20 -112Z", VIOLET[2]), P("M-52 -4C-51 -44 -42 -84 -16 -110L-20 -114C-48 -88 -62 -50 -66 -4Z", VIOLET[1]),
      L("M-98 -32q7 -9 14 0t14 0t14 0t14 0", 8, GOLD), L("M-98 -28q7 -9 14 0t14 0t14 0t14 0", 2.4, GOLD2)])];
    return [
      S("M-28 -116C-62 -100 -80 -56 -86 -18C-60 -8 60 -8 86 -18C80 -56 62 -100 28 -116Z", "#6b3fa0", 6, [P("M-90 -30Q0 -14 90 -30V-60Q0 -34 -90 -60Z", "#5b3390")]),
      ...side(leg), ...side(leg, true),
      S("M-36 -114C-52 -90 -56 -58 -48 -34C-36 -24 -10 -26 0 -30C10 -26 36 -24 48 -34C56 -58 52 -90 36 -114Z", FUR, 6, [P("M20 -114C34 -84 34 -54 14 -26H60V-114Z", FUR2)]),
      ...side(cape), ...side(cape, true),
      // the white ruff on the chest
      S("M-34 -104C-41 -90 -41 -78 -34 -73C-38 -61 -28 -54 -20 -58C-18 -45 -7 -41 1 -31C8 -41 18 -45 20 -58C29 -54 39 -61 34 -73C41 -78 41 -90 34 -104Z", WHITE, 4.6, [P("M12 -104C20 -80 16 -52 0 -28H46V-104Z", WHITE2)]),
    ];
  };
  const collar = () => [
    S("M-37 -109C-22 -96 22 -96 37 -109L36 -89C20 -75 -20 -75 -36 -89Z", MINT, 5.6, [P("M6 -120V-70H48V-120Z", MINT2), stitch("M-34 -98C-18 -85 18 -85 34 -98")]),
    ...put([S(star5(16), GOLD, 5, [P("M0 -20V20H20V-20Z", GOLD2)])], 0, -73),
  ];
  const ear = [S("M-62 -212C-78 -226 -101 -219 -109 -203A18 18 0 0 0 -134 -183A20 20 0 0 0 -152 -152A20 20 0 0 0 -153 -119A19 19 0 0 0 -137 -93A19 19 0 0 0 -110 -78A18 18 0 0 0 -82 -76A17 17 0 0 0 -62 -94C-54 -104 -64 -112 -60 -122C-53 -136 -66 -150 -61 -166C-57 -180 -56 -196 -62 -212Z", FUR, 6.4, [
    P("M-164 -112C-140 -122 -134 -98 -112 -106C-94 -112 -80 -104 -75 -128C-71 -146 -76 -150 -70 -168L-44 -212V-56H-164Z", FUR2),
    L("M-127 -174C-138 -164 -141 -155 -139 -146M-109 -192C-99 -199 -88 -198 -82 -190M-143 -124C-145 -114 -140 -106 -133 -101", 4, FUR3)]),
    L("M-101 -172C-122 -171 -127 -145 -108 -138C-101 -136 -97 -141 -98 -146", 5.2), L("M-92 -122C-103 -112 -96 -98 -85 -99C-80 -100 -79 -105 -82 -108", 4.8),
    L("M-128 -126C-131 -112 -122 -104 -112 -107", 4.6), L("M-76 -178C-70 -170 -70 -160 -76 -153", 4.4)];
  const head = () => [
    S("M-68 -196C-72 -156 -70 -132 -56 -118Q-50 -106 -36 -108Q-26 -98 -13 -101Q0 -95 13 -101Q26 -98 36 -108Q50 -106 56 -118C70 -132 72 -156 68 -196C64 -236 -64 -236 -68 -196Z", WHITE, 6.4, [
      P("M80 -170C70 -128 40 -108 0 -104V-90H90Z", WHITE2),
      // black patches around the eyes, with a ragged white blaze between them
      P("M-90 -244H-24L-29 -205C-25 -204 -22 -201 -20 -196C-21 -193 -23 -190 -26 -188C-18 -188 -12 -184 -10 -177C-9 -172 -11 -167 -15 -162C-20 -152 -36 -150 -48 -149C-60 -147 -70 -140 -90 -136Z", FUR),
      P("M90 -244H24L27 -210C24 -208 21 -205 20 -200C22 -197 25 -195 29 -194C20 -192 13 -187 11 -179C9 -173 11 -167 15 -162C20 -152 36 -150 48 -149C60 -147 70 -140 90 -136Z", FUR),
      P("M-90 -244H90V-196C50 -209 -50 -209 -90 -196Z", "rgba(33,14,8,.26)")]),
    P(E(-43, -131, 12.5, 8.6) + E(43, -131, 12.5, 8.6), PINK),
    // nose
    P("M-11 -148C-11 -155 11 -155 11 -148C11 -141 5 -137 0 -137C-5 -137 -11 -141 -11 -148Z", LINE), P(E(-4, -150, 3, 1.7), "#8d7a78"),
  ];
  const ears = () => [...side(ear), ...side(ear, true)];
  // Eyes and mouth: "open" or "joy". Two pictures stacked, so blinking is only a change of opacity.
  const look = (joy) => [
    ...(joy ? [L("M-45 -153Q-31 -174 -17 -153M45 -153Q31 -174 17 -153", 7.4)] : [-31, 31].flatMap((x) => [
      P(E(x, -160, 13.4, 16.6), "#180904"), P(E(x, -150, 7, 4), "#3f271d"), P(E(x + 3.8, -167, 4.4, 5.6) + E(x - 5, -153, 1.9), "#fff")])),
    S(joy ? "M-13 -130Q0 -134 13 -130C15 -110 8 -101 0 -101C-8 -101 -15 -110 -13 -130Z" : "M-11 -130Q0 -134 11 -130C13 -114 7 -105 0 -105C-7 -105 -13 -114 -11 -130Z", "#f98f82", 4.6, [P("M-16 -136H16V-123Q0 -117 -16 -123Z", "#b5453f")]),
    L("M-18 -136Q-15 -127 -6 -129.500Q-1 -131 0 -137Q1 -131 6 -129.500Q15 -127 18 -136", 4.8),
  ];
  const hat = () => put([
    S("M-92 -200C-60 -184 60 -184 92 -202C70 -222 -70 -222 -92 -200Z", "#5a3791", 6),
    // the floppy cone
    S("M-66 -222C-64 -262 -52 -302 -24 -324C4 -344 48 -340 76 -318C96 -302 108 -290 124 -288C136 -286 136 -270 124 -267C102 -262 80 -270 62 -284C62 -262 66 -244 70 -224C32 -236 -30 -236 -66 -222Z", VIOLET[0], 6.4, [
      P("M20 -344C36 -320 44 -300 44 -272C46 -250 48 -236 52 -220H140V-344Z", VIOLET[1]),
      P("M-70 -222C-66 -270 -52 -306 -20 -326L-8 -322C-36 -300 -48 -264 -52 -222Z", VIOLET[2]),
      P("M62 -284C80 -270 102 -262 124 -267L128 -276C104 -276 84 -284 66 -300Z", "#6e44a3"),
      L("M60 -288Q50 -300 34 -304M58 -272Q48 -276 42 -286", 4, "#6e44a3"),
      ...put([P(star5(8), "#c9a4f2")], 22, -262, 1, 12), ...put([P(star5(6), "#c9a4f2")], 16, -318, 1, -10), ...put([P(star5(6.5), "#bb92ea")], -46, -262, 1, 20)]),
    // mint band and brim
    S("M-68 -246C-30 -258 34 -258 66 -248L72 -220C34 -234 -34 -234 -70 -218Z", MINT, 5.6, [P("M26 -262V-210H80V-262Z", MINT2), P("M-80 -250C-30 -262 40 -262 80 -250V-262H-80Z", "#c6f8e2"),
      stitch("M-68 -240C-32 -251 34 -251 68 -241"), stitch("M-70 -227C-34 -240 34 -240 72 -228")]),
    S("M-113 -196C-112 -217 -70 -236 0 -238C70 -237 108 -224 114 -206C119 -192 108 -182 94 -188C56 -207 -44 -210 -88 -184C-101 -177 -113 -183 -113 -196Z", VIOLET[0], 6.4, [
      P("M-120 -186C-60 -212 60 -212 120 -188V-176H-120Z", VIOLET[1]), P("M-112 -204C-96 -222 -60 -230 -10 -232L-10 -227C-56 -225 -92 -216 -108 -198Z", VIOLET[2]), stitch("M-100 -193C-54 -216 54 -217 102 -199")]),
    // moon badge
    ...put([S("M4 -25C-18 -20 -26 2 -14 18C-3 32 20 28 27 11C14 17 0 9 -2 -4C-3 -13 0 -20 4 -25Z", GOLD, 5.6, [P("M-24 4C-14 22 10 26 30 8V34H-28Z", GOLD2), P(E(-11, -8, 3, 6), "#fff0ae")])], -8, -284, 1, 6),
  ], 0, -23, 0.95);
  const charm = () => [L("M116 -282V-260", 3), ...put([S(star5(13), GOLD, 4.6, [P("M1 -20V20H20V-20Z", GOLD2)])], 116, -249, 1, 8)];
  // The front paws: one holds the star wand, the other one waves.
  const wandArm = () => [
    ...put([L("M0 6L-15 -112", 15), L("M0 6L-15 -112", 7.6, "#b3703f"), L("M-3 0L-15 -108", 2.4, "#d99a5f")], -127, -72),
    ...put([S(star5(30, 0.54), GOLD, 6.4, [P("M4 -40L0 40H40V-40Z", GOLD2), P("M-34 6L0 0L20 34H-30Z", "#ffbe2e"), P(E(-9, -9, 5, 4), "#fffbe0")])], -146, -206, 1, -10),
    S("M-36 -96C-62 -90 -84 -90 -101 -99C-117 -113 -147 -107 -150 -84C-152 -61 -130 -51 -111 -57C-90 -58 -66 -60 -38 -66Z", WHITE, 6.2, [P("M-154 -74C-136 -68 -116 -74 -96 -72C-76 -72 -60 -76 -40 -82V-46H-154Z", WHITE2)]),
    L("M-146 -90Q-136 -91 -132 -84M-147 -75Q-138 -77 -133 -71", 4),
    S("M-29 -95C-46 -100 -70 -90 -82 -64C-70 -53 -51 -50 -36 -53C-33 -68 -32 -82 -29 -95Z", VIOLET[0], 6, [P("M-86 -68C-66 -58 -50 -56 -30 -60V-44H-86Z", VIOLET[1]), P("M-28 -102C-52 -102 -72 -86 -82 -64L-73 -60C-64 -78 -50 -90 -28 -91Z", VIOLET[2]), L("M-79 -65C-66 -57 -52 -55 -36 -57", 4.6, GOLD)]),
  ];
  const wavePaw = () => [
    S("M36 -96C58 -92 78 -106 88 -128C94 -156 124 -166 142 -147C158 -128 147 -103 129 -91C106 -74 74 -62 38 -66Z", WHITE, 6.2, [P("M156 -140C142 -104 100 -76 40 -78V-56H156Z", WHITE2)]),
    ...put([P(E(0, 5, 10.500, 8.4) + E(-13.500, -5, 4.4, 5.6) + E(-5, -13, 4.4, 5.8) + E(6, -13, 4.4, 5.8) + E(14, -4.5, 4.4, 5.6), "#f88e7e")], 117, -124, 1, 24),
    S("M29 -95C46 -100 70 -90 82 -64C70 -53 51 -50 36 -53C33 -68 32 -82 29 -95Z", VIOLET[0], 6, [P("M86 -68C66 -58 50 -56 30 -60V-44H86Z", VIOLET[1]), L("M79 -65C66 -57 52 -55 36 -57", 4.6, GOLD)]),
  ];

  // ---------- the three elements (origin = middle, about 80 tall) ----------
  const face = (joy, y, k) => put(joy ? [
    L("M-19 1Q-13 -9 -7 1M19 1Q13 -9 7 1", 4.4), S("M-8 6Q0 9 8 6Q7 18 0 18Q-7 18 -8 6Z", "#a8323f", 3.4, [P(E(0, 18, 6, 5), "#ff8f96")]),
  ] : [
    P(E(-13, -1, 4.8, 6.6) + E(13, -1, 4.8, 6.6), INK), P(E(-11.6, -3.6, 2) + E(14.4, -3.6, 2), "#fff"),
    S("M-6.5 6Q0 8.5 6.5 6Q6 15 0 15Q-6 15 -6.5 6Z", "#a8323f", 3.2, [P(E(0, 15.500, 5, 4.4), "#ff8f96")]),
  ], 0, y, k || 1);
  const blush = (y) => P(E(-23, y, 5.6, 3.8) + E(23, y, 5.6, 3.8), "#ff9a9a");
  const SPRITE = {
    fire: (joy) => [
      S("M-33 14C-42 12 -46 4 -42 0C-37 -4 -30 0 -28 6ZM33 14C42 10 47 2 43 -3C38 -7 31 -2 28 6Z", "#ff6a2b", 4.6),
      S("M-20 30C-22 40 -18 43 -12 42C-7 41 -6 36 -7 32ZM20 30C22 40 18 43 12 42C7 41 6 36 7 32Z", "#e2501a", 4.6),
      S("M14 -56C10 -42 18 -36 24 -28C28 -32 29 -36 28 -42C38 -30 40 -12 38 4C36 26 20 38 0 38C-22 38 -38 26 -38 4C-38 -8 -34 -16 -30 -26C-26 -22 -23 -18 -18 -18C-22 -36 -6 -50 14 -56Z", "#ff6a2b", 5, [
        P("M44 -40C34 -10 34 20 4 40H50V-40Z", "#e94f1c"), P("M-34 6C-34 -6 -30 -12 -28 -18L-22 -14C-28 -4 -28 8 -26 16Z", "#ff9356"),
        P("M4 -30C0 -16 28 -12 28 11C28 26 16 34 0 34C-16 34 -28 26 -28 11C-28 -8 -6 -10 4 -30Z", "#ffd84f"), P("M24 -4C28 10 20 28 2 34H34V-4Z", "#ffc233")]),
      blush(14), ...face(joy, 6)],
    water: (joy) => [
      S("M-31 16C-40 16 -45 9 -42 4C-38 0 -31 2 -28 8ZM31 16C40 16 45 9 42 4C38 0 31 2 28 8Z", "#48bdf6", 4.6),
      S("M-20 30C-22 40 -18 43 -12 42C-7 41 -6 36 -7 32ZM20 30C22 40 18 43 12 42C7 41 6 36 7 32Z", "#2b93e4", 4.6),
      S("M10 -56C12 -32 37 -18 37 7C37 27 21 38 0 38C-21 38 -37 27 -37 7C-37 -20 0 -28 10 -56Z", "#4fc3f9", 5, [
        P("M14 -60C20 -30 44 -10 24 18C16 30 0 34 -30 28V46H50V-60Z", "#2f9fec"), P("M4 -38C-2 -24 -28 -14 -31 4C-31 8 -27 10 -25 6C-22 -8 2 -18 8 -34Z", "#c9f1ff"), P(E(-27, 14, 2.6, 3.4), "#c9f1ff")]),
      blush(14), ...face(joy, 6)],
    wind: (joy) => [
      S("M-20 30C-22 40 -18 43 -12 42C-7 41 -6 36 -7 32ZM20 30C22 40 18 43 12 42C7 41 6 36 7 32Z", "#3fbf90", 4.6),
      S("M-36 8C-38 -14 -20 -26 4 -26C16 -26 20 -34 14 -39C8 -43 2 -38 5 -32C-7 -34 -5 -54 12 -54C32 -54 36 -34 27 -24C38 -16 41 0 37 13C33 30 18 38 0 38C-10 38 -19 36 -25 31C-34 38 -48 36 -53 24C-45 26 -36 20 -36 8Z", "#74e6b6", 5, [
        P("M30 -50C40 -20 40 20 0 34C-20 38 -40 34 -56 26V46H50V-54Z", "#43c795"), P("M-31 6C-31 -10 -18 -20 2 -21L2 -16C-14 -15 -24 -8 -25 8Z", "#d3ffeb"),
        L("M-46 28Q-34 32 -26 22", 3, "#2aa377")]),
      S("M-37 13C-46 12 -48 4 -44 1C-39 -2 -34 2 -33 7ZM36 12C45 11 48 3 44 0C39 -3 34 1 32 6Z", "#74e6b6", 4.6),
      blush(14), ...face(joy, 6)],
  };

  // ---------- the logo: thick cut paper letters ----------
  // Small shapes cut through the round letters (about 14 x 18).
  const HOLE = {
    fire: "M0 -9C2.5 -5 6.5 -3 6.5 2.500C6.5 7 3.5 9 0 9C-3.5 9 -6.5 7 -6.5 2.500C-6.5 -1 -3.5 -1.500 -3 -5C-1.5 -4 -0.5 -6 0 -9Z",
    water: "M1.500 -9C2.5 -4 7 -1.500 7 3C7 7 4 9 0 9C-4 9 -7 7 -7 3C-7 -2 0 -4 1.500 -9Z",
    wind: "M-7 8C-10 -2 -3 -9 7 -8C9 1 4 9 -4 7.500L-6.500 10Z",
    star: star5(10), moon: "M2 -9C-6 -7 -9 1 -5 7C-1 12 8 11 11 4C6 6 1 3 0 -1C-0.500 -4 0 -7 2 -9Z",
  };
  // Each paper: top colour, a second sheet (d) glued over the lower half, and the colour of its thickness.
  const INKS = {
    fire: { top: "#ff7a2e", low: "#ffc53a", side: "#c43f12", d: "M-10 40V-22Q-4 -26 -4 -36Q6 -30 8 -20Q14 -24 15 -34Q24 -26 26 -16Q32 -20 33 -31Q44 -24 46 -14Q52 -20 53 -30Q62 -26 64 -16Q70 -22 72 -32Q82 -26 84 -14L110 -20V40Z" },
    water: { top: "#6fd0ff", low: "#2f8ff0", side: "#1a57a8", d: "M-10 40V-25q10 -9 20 0t20 0t20 0t20 0t20 0t20 0V40Z" },
    wind: { top: "#8df0c4", low: "#38bd8b", side: "#17805c", d: "M-10 40V-20C10 -34 20 -14 34 -22C46 -28 50 -22 60 -26C74 -32 84 -16 110 -26V40Z" },
    gold: { top: "#ffe05a", low: "#ffb42a", side: "#b9660f", d: "M-10 40V-20L20 -34L46 -16L70 -32L96 -18L120 -30V40Z" },
  };
  // Draws one letter with its foot at (0, 0). size: letter size, tall: how much it is stretched upwards.
  function letter(c, ch, kind, hole, size, tall, eye) {
    const [wide, d, ...holes] = LETTERS[ch] || LETTERS.o, t = INKS[kind], z = size / 100, k = c.k;
    const fit = (path, x, y) => { const p = new Path2D(); p.addPath(new Path2D(path), new DOMMatrix([z, 0, 0, z * tall, x || 0, y || 0])); return p; };
    const p = fit(d), bold = Math.max(0.72, Math.min(1, size / 70));
    const line = (color, w, dy) => { c.save(); c.translate(0, dy || 0); c.lineJoin = "round"; c.lineWidth = w * bold; c.strokeStyle = c.fillStyle = color; c.stroke(p); c.fill(p); c.restore(); };
    c.save(); c.shadowColor = "rgba(14,8,44,.55)"; c.shadowBlur = 9 * k; c.shadowOffsetY = 6 * k; line("#b9a3dc", 17, 5); c.restore();
    for (let y = 4; y > 0; y--) line("#b9a3dc", 17, y);      // the side of the white card
    line(PAPER, 17); line(INK, 8.500, 2.500); line(INK, 8.500);
    c.save(); c.clip(p);
    c.fillStyle = t.side; c.fill(p);                         // the side of the coloured paper
    c.translate(-0.5, -2.6); c.clip(p);
    c.fillStyle = t.top; c.fill(p);
    c.save(); c.shadowColor = "rgba(60,10,0,.35)"; c.shadowBlur = 2 * k; c.shadowOffsetY = -1 * k; c.fillStyle = t.low; c.fill(fit(t.d)); c.restore();
    c.fillStyle = "rgba(255,255,255,.2)"; c.fill(fit(`M-20 -120H${wide * 0.62}L${wide * 0.3} 40H-20Z`));   // a soft fold
    const rim = fit("M-40 -160H160V80H-40Z"); rim.addPath(p, new DOMMatrix([1, 0, 0, 1, 1.5, 2.2]));
    c.fillStyle = "rgba(255,255,255,.62)"; c.fill(rim, "evenodd");
    c.restore();
    if (eye) {   // a white eyeball instead of a hole; the pupil is a piece of its own
      const [x, y] = holes[0];
      Art.draw(c, [S(E(x * z, y * z * tall, 16.5 * z, 18.5 * z * tall), WHITE, 5.4 * bold, [P(E(x * z, (y - 21) * z * tall, 20 * z, 8 * z), "#e3cbb8")])]);
      return;
    }
    for (const [x, y, w, h] of holes) {
      const s = Math.max(0.64, Math.min(1.25, Math.max(w / 14, h / 19))) * z;
      c.save(); c.translate(x * z, y * z * tall); c.scale(s, s * Math.sqrt(tall)); c.fillStyle = c.strokeStyle = INK; c.lineJoin = "round"; c.lineWidth = 3 * bold / s;
      const q = new Path2D(HOLE[hole]); c.stroke(q); c.fill(q); c.restore();
    }
  }
  // The pupil of a letter eye, open or closed, and the nose that goes between the two eyes.
  const pupil = (closed, r) => closed ? [P(E(0, 0, r * 1.62, r * 1.85), "#ffd24a"), L(`M${-r * 1.15} ${r * 0.4}Q0 ${-r * 1.1} ${r * 1.15} ${r * 0.4}`, 5)]
    : [P(E(0, 0, r, r * 1.2), "#180904"), P(E(r * 0.32, -r * 0.45, r * 0.36, r * 0.44) + E(-r * 0.42, r * 0.5, r * 0.17), "#fff")];
  const snout = () => [
    S("M-7 7Q0 4.500 7 7C8 17 5 21 0 21C-5 21 -8 17 -7 7Z", "#f98f82", 3.6), L("M-12 3Q-9 9 -4 7.500Q-1 6.500 0 2Q1 6.500 4 7.500Q9 9 12 3", 3.8),
    S("M-9 -3C-9 -9 9 -9 9 -3C9 2 4 5 0 5C-4 5 -9 2 -9 -3Z", "#2a1610", 3), P(E(-3, -4.400, 2.6, 1.5), "#a08c88")];
  // A small wizard hat for the first letter.
  const cap = () => [
    S("M-17 -4C-15 -18 -10 -32 2 -40C12 -46 26 -40 34 -30C38 -25 32 -20 27 -23C22 -26 18 -26 15 -25C14 -18 15 -10 17 -4Z", VIOLET[0], 4.4, [P("M8 -46C10 -30 8 -14 12 0H40V-46Z", VIOLET[1]), P(star5(4.5), GOLD)].map((p, i) => i ? Object.assign(p, { m: [1, 0, 0, 1, -1, -22] }) : p)),
    S("M-18 -9Q0 -3 18 -9L20 -1Q0 5 -20 -1Z", MINT, 3.6), S("M-29 2C-28 -5 -18 -5 -12 -3C-4 0 6 0 14 -3C20 -5 28 -5 29 2C28 9 16 9 0 9C-16 9 -28 9 -29 2Z", VIOLET[0], 4.4, [P("M-32 5Q0 10 32 5V14H-32Z", VIOLET[1])]),
  ];
  // Works out how big each line can be and where every letter stands.
  // head: top of the letters, wide: room from side to side, big: size limits, mid: middle of the logo.
  function layout(head, wide, big, mid) {
    const GAP = 5.5, SPACE = 24, rows = [], high = (ch) => /[A-Zbdfhklt'&]/.test(ch) ? 0.72 : 0.54, low = (ch) => /[gjpqy]/.test(ch) ? 0.2 : 0;
    let foot = head;
    TITLE.forEach((text, r) => {
      const chars = [...text], wides = chars.map((ch) => (ch === " " ? SPACE : (LETTERS[ch] || LETTERS.o)[0]) / 100);
      const raw = wides.reduce((a, b) => a + b, 0), limit = big[TITLE.length === 1 ? 2 : r];
      const size = Math.min(limit, (wide - GAP * (chars.length - 1)) / raw), tall = Math.max(1, Math.min(1.35, limit * (r || TITLE.length > 1 ? 0.84 : 0.98) / size));
      const full = raw * size + GAP * (chars.length - 1), arc = r ? 5 : 11;
      let x = mid - full / 2, n = 0;
      const total = chars.filter((ch) => ch !== " ").length;
      const letters = chars.map((ch, i) => {
        const w = wides[i] * size, cx = x + w / 2, t = (cx - mid) / (full / 2); x += w + GAP;
        const kind = r || ch === "&" ? "gold" : ["fire", "water", "wind"][Math.floor(n * 3 / total)];
        const one = { ch, w, x: cx, y: -(1 - t * t) * arc, eye: ch === "o" && (chars[i - 1] === "o" || chars[i + 1] === "o"), turn: t * (r ? 3 : 5) + (i % 2 ? 1.2 : -1.2), kind, hole: kind === "gold" ? (n % 3 === 2 ? "moon" : "star") : kind, size, tall };
        if (ch !== " ") n++;
        return one;
      }).filter((l) => l.ch !== " ");
      // Push this line down just enough: a "p" above may hang into the gap over a low letter.
      const above = r ? rows[r - 1].letters : [];
      foot += r ? 13 + Math.max(...letters.map((b) => Math.max(high(b.ch) * size * tall + b.y, ...above.filter((a) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 8).map((a) => low(a.ch) * a.size * a.tall + high(b.ch) * size * tall + b.y + (a.y - foot)))))
        : arc + 0.72 * size * tall;
      for (const l of letters) l.y += foot;
      rows.push({ letters, full, size, foot, end: foot + Math.max(4, ...letters.map((l) => low(l.ch) * size * tall)) });
    });
    return { rows, foot, end: rows[rows.length - 1].end };
  }

  // ---------- building the page ----------
  // Units: the page is at least 390 units wide. x = 0 is the middle, y = 0 the top edge.
  let host = null, calls = {}, pieces = [], taps = [], size = null, on = false, heroLayer = null, logoLayer = null;
  const el = (tag, cls, parent) => { const e = document.createElement(tag); e.className = cls || ""; if (parent) parent.append(e); return e; };

  function measure() {
    const w = host.clientWidth || 390, h = host.clientHeight || 844, css = getComputedStyle(probe);
    const u = Math.min(w / 390, h / 600), W = w / u, H = h / u;
    const top = parseFloat(css.paddingTop) / u || 0, bottom = parseFloat(css.paddingBottom) / u || 0;
    const ticket = Math.max(116, Math.min(158, H * 0.19)), foot = Math.max(30, bottom + 14);
    const ticketTop = H - foot - ticket, floor = ticketTop - 36;
    const roomy = H - top > 760;     // small screens get a smaller logo, moved aside for the settings button
    const logo = roomy ? layout(top + 52, 344, [96, 108, 100], 0) : layout(top + 27, 290, [74, 88, 80], -14);
    const hero = Math.max(0.72, Math.min(1.03, (floor - logo.end - 4) / 338));
    return { w, h, u, W, H, half: W / 2, top, bottom, ticket, ticketTop, foot, floor, roomy, logo, logoEnd: logo.foot, hero, moon: floor - 208 * hero };
  }
  // Makes one piece: a canvas covering the box x0..x1, y0..y1 (in units).
  function piece(parent, box, paint, o) {
    o = o || {};
    const [x0, y0, x1, y1] = box, { u } = size, cv = el("canvas", o.cls || "", parent);
    const k = u * Math.min(window.devicePixelRatio || 1, o.big ? 2 : 3);
    cv.width = Math.ceil((x1 - x0) * k); cv.height = Math.ceil((y1 - y0) * k);
    cv.style.cssText = `left:${x0 * u}px;top:${y0 * u}px;width:${(x1 - x0) * u}px;height:${(y1 - y0) * u}px;${o.css || ""}`;
    const c = cv.getContext("2d");
    c.k = k; c.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
    paint(c);
    if (o.grain !== 0) grain(c, o.grain || 0.2);
    return cv;
  }
  // A group that slides a little with the finger, by depth pixels: more than 0 is behind the book, less than 0 in front of it.
  // t: when it unfolds (seconds).
  function layer(depth, cls, t) {
    const e = el("div", "ly " + (cls || ""));
    e.style.setProperty("--t", t || 0);
    host.insertBefore(e, host.querySelector("#adventure"));
    pieces.push({ e, depth });
    return e;
  }

  // A hole with a cloudy edge. The bumps point into the hole.
  function cave(cx, cy, rx, ry, n, turn) {
    const pts = Array.from({ length: n }, (_, i) => {
      const a = (i + (rnd() - 0.5) * 0.5) / n * Math.PI * 2 + turn, r = 1 + (rnd() - 0.5) * 0.1;
      return [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r];
    });
    return pts.reduce((d, p, i) => {
      const q = pts[(i + 1) % n], r = Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.56;
      return d + `A${r} ${r} 0 0 0 ${q[0]} ${q[1]}`;
    }, `M${pts[0][0]} ${pts[0][1]}`) + "Z";
  }
  // Rolling ground: a wavy top edge, straight sides.
  function hill(x0, x1, foot, pts) {
    let d = `M${x0} ${foot}V${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], m = (ax + bx) / 2;
      d += `C${m} ${ay} ${m} ${by} ${bx} ${by}`;
    }
    return d + `V${foot}Z`;
  }
  const star = (c, x, y, r, color) => { c.save(); c.translate(x, y); c.rotate(x * 0.7); sheet(c, star5(r, 0.5), color || "#fff0b0", { blur: 5, drop: 2, a: 0.4, edge: 1 }); c.restore(); };
  const daisy = (c, x, y, r) => {
    c.save(); c.translate(x, y); c.rotate(x);
    sheet(c, [0, 1, 2, 3, 4].map((i) => E(Math.cos(i * 1.257) * r * 0.62, Math.sin(i * 1.257) * r * 0.62, r * 0.48)).join(""), "#fff6e6", { blur: 4, drop: 2, a: 0.35, edge: 0.8 });
    sheet(c, E(0, 0, r * 0.34), "#ffc42e", { blur: 2, drop: 1, a: 0.3, edge: 0.8, rim: "#ffe58a" }); c.restore();
  };
  function tree(c, x, y, r, tones) {
    c.save(); c.translate(x, y);
    sheet(c, `M${-r * 0.13} 0L${-r * 0.08} ${-r * 1.2}H${r * 0.08}L${r * 0.13} 0Z`, "#8c5a48", { blur: 4, drop: 2, a: 0.3, edge: 0.8, rim: "#c08a6a" });
    const crown = cloud(0, -r * 1.5, r * 0.8, r * 0.86, 9, rnd() * 3);
    sheet(c, crown, tones[1], { blur: 7, drop: 3, a: 0.35, rim: tones[2] });
    c.save(); c.clip(new Path2D(crown)); c.fillStyle = tones[0]; c.globalAlpha = 0.55; c.fill(new Path2D(cloud(r * 0.42, -r * 1.2, r * 0.8, r * 0.8, 9, 1))); c.restore();
    c.restore();
  }
  function bush(c, x, y, r, tones, n) {
    for (const [dx, dy, k, t] of [[-0.7, 0.1, 0.72, 0], [0.75, 0.15, 0.7, 0], [0, -0.2, 0.9, 1], [-0.35, 0.45, 0.62, 2], [0.45, 0.5, 0.6, 1]]) {
      const d = cloud(x + dx * r, y + dy * r, r * k, r * k * 0.95, n || 9, dx * 3 + 1);
      sheet(c, d, tones[t], { blur: 9, drop: 3, a: 0.4, rim: tones[3] });
    }
  }
  function toadstool(c, x, y, z, turn) {
    c.save(); c.translate(x, y); c.rotate((turn || 0) * Math.PI / 180); c.scale(z, z);
    sheet(c, "M-9 0C-6 -14 -8 -26 -8 -34H8C8 -26 7 -14 10 0Q0 5 -9 0Z", fade(-9, 0, 10, 0, "#fff3dc", "#e8c9a4"), { blur: 6, drop: 3, a: 0.35, edge: 1 });
    sheet(c, "M-30 -28Q0 -14 30 -28Q18 -20 0 -20Q-18 -20 -30 -28Z", "#d9a78a", { blur: 3, drop: 2, a: 0.35, edge: 0.6 });
    const cap = "M-33 -29C-34 -54 -16 -66 0 -66C17 -66 34 -54 33 -29C16 -20 -16 -20 -33 -29Z";
    sheet(c, cap, fade(-30, -60, 30, -20, "#ff7f78", "#e23f55"), { blur: 7, drop: 3, a: 0.4, rim: "#ffc0b0", edge: 1.4 });
    c.save(); c.clip(new Path2D(cap)); c.fillStyle = "#fff0da"; c.fill(new Path2D(E(-14, -48, 7.5, 6.5) + E(9, -56, 6.5, 4.6) + E(17, -37, 6, 6.6) + E(-29, -34, 5, 6) + E(-3, -33, 4, 3.4))); c.restore();
    c.restore();
  }
  // The creatures of the first land, from the game itself.
  const foe = (type, mood) => typeof Creatures !== "undefined" ? Creatures.get(1, type).shapes(mood) : Art.ENEMY[type](mood);

  function build() {
    host.querySelectorAll(".ly").forEach((e) => e.remove());
    pieces = []; seed = 21;
    const z = size = measure(), { half, H, floor, moon, hero } = z, x0 = -half - 24, x1 = half + 24, low = floor + 60;
    host.style.setProperty("--u", z.u + "px"); host.style.setProperty("--floor", floor * z.u + "px");
    taps = [];
    const tap = (name, x, y, r, e) => taps.push({ name, x, y, r, e });
    const wide = [x0, -24, x1, low];
    const box = (a) => `M${x0 - 40} -60H${x1 + 40}V${low + 60}H${x0 - 40}Z` + a;

    // the light and the moon, then five sheets with a hole, each closer to you
    const moonR = 138 * hero;
    piece(layer(13, "l-up", 0.1), wide, (c) => {
      c.fillStyle = glow(0, moon, 330, "#ffd98a", "#ffc272", "#ff9f6c", "#ff7f86", "#ee6a9a"); c.fillRect(x0, -24, x1 - x0, low + 24);
      c.save(); c.shadowColor = "rgba(255,246,190,.95)"; c.shadowBlur = 34 * c.k; c.fillStyle = "#fff6cf"; c.fill(new Path2D(E(0, moon, moonR))); c.restore();
      sheet(c, E(0, moon, moonR), fade(-moonR, moon - moonR, moonR, moon + moonR, "#fffbe2", "#ffeeb0", "#ffd970"), { blur: 10, a: 0.25, drop: 3, tint: "190,90,30", edge: 2 });
      for (const [x, y, r] of [[-78, -58, 17], [66, -74, 12], [92, -20, 16], [-96, 6, 10], [84, 40, 11], [-70, 62, 14]]) {
        c.fillStyle = "rgba(236,170,80,.42)"; c.fill(new Path2D(E(x * hero, moon + y * hero, r * hero)));
        c.fillStyle = "rgba(255,238,170,.95)"; c.fill(new Path2D(E((x + 2) * hero, moon + (y + 3) * hero, r * hero * 0.86)));
      }
    }, { big: 1 });
    const rings = [
      [11.5, 166, 168, 15, "#ff8f86", "#ffcdb8"], [10, 184, 196, 14, "#de6db4", "#ffb0d6"],
      [8.5, 212, 232, 13, "#a765d8", "#d7a2ff"], [7, 250, 274, 13, "#6552cf", "#a497ff"], [5.5, 300, 322, 12, "#3b3aa6", "#7d80ea"],
    ];
    rings.forEach(([depth, rx, ry, n, color, rim], i) => piece(layer(depth, "l-up", 0.22 + i * 0.07), wide, (c) => {
      sheet(c, box(cave(0, moon + 6, rx * hero * 0.98, ry * hero * 0.98, n, i * 0.7)), color, { hole: true, rim, blur: 20, drop: 6, a: 0.5, edge: 2 });
      if (i === 4) for (const [x, y, r] of [[-170, 40, 6], [-120, 150, 4], [176, 130, 5], [40, 26, 4], [-60, 22, 5], [120, 60, 4], [-184, 210, 5], [186, 250, 4]]) star(c, x, y + z.top * 0.6, r);
    }, { big: 1 }));

    // hills
    const dark = ["#1b5f66", "#25807a", "#3fa58c", "#8fe6c0"];
    const far = ["#2f8f97", "#45b3ab", "#9be8d0"], mid = ["#1f8a72", "#38b07f", "#a5eba0"], near = ["#3f9f52", "#76c653", "#d9f27c"];
    piece(layer(6.5, "l-up", 0.5), [x0, floor - 190, x1, low], (c) => {
      for (const [x, top, w] of [[-150, 168, 92], [158, 180, 100], [-78, 116, 70], [92, 120, 74]]) {
        const y = floor - top * Math.min(1, hero), b = floor + 20;
        sheet(c, `M${x - w} ${b}L${x} ${y}L${x + w} ${b}Z`, "#57b7c4", { rim: "#c5f5ee", blur: 10, a: 0.35 });
        c.fillStyle = "#3b93ab"; c.fill(new Path2D(`M${x} ${y + 1}L${x + w} ${b}H${x + w * 0.1}Z`));
        c.fillStyle = "#e9fff6"; c.fill(new Path2D(`M${x} ${y + 1}L${x - w * 0.2} ${y + (b - y) * 0.2}L${x - w * 0.06} ${y + (b - y) * 0.16}L${x + w * 0.03} ${y + (b - y) * 0.24}L${x + w * 0.2} ${y + (b - y) * 0.2}Z`));
      }
    }, { big: 1 });
    piece(layer(5, "l-up", 0.57), [x0, floor - 150, x1, low], (c) => {
      tree(c, -120, floor - 62, 27, far); tree(c, -86, floor - 48, 20, far); tree(c, 118, floor - 60, 26, far); tree(c, 150, floor - 72, 30, far);
      sheet(c, hill(x0, x1, low, [[x0, floor - 96], [-110, floor - 60], [0, floor - 40], [110, floor - 62], [x1, floor - 100]]), fade(0, floor - 100, 0, floor, far[1], far[0]), { rim: far[2] });
    }, { big: 1 });
    piece(layer(3.5, "l-up", 0.64), [x0, floor - 130, x1, low], (c) => {
      tree(c, -168, floor - 50, 34, mid); tree(c, 172, floor - 52, 36, mid);
      sheet(c, hill(x0, x1, low, [[x0, floor - 66], [-130, floor - 44], [-20, floor - 14], [100, floor - 40], [x1, floor - 70]]), fade(0, floor - 70, 0, floor + 10, mid[1], mid[0]), { rim: mid[2] });
      for (const s of [-1, 1]) bush(c, s * (half + 6), floor - 34, 46, dark);
    }, { big: 1 });

    // the open book under the stage
    const book = layer(0, "l-book", 0), edge = H - Math.max(7, z.foot - 20), pg = floor - 16;
    piece(book, [x0, floor - 40, x1, H + 24], (c) => {
      c.fillStyle = fade(0, floor, 0, H, "#2b2472", "#1c1750"); c.fillRect(x0, floor - 10, x1 - x0, H);
      sheet(c, `M${-half + 2} ${pg}H${half - 2}L${half + 3} ${edge + 4}Q${half * 0.5} ${edge + 13} 9 ${edge + 6}H-9Q${-half * 0.5} ${edge + 13} ${-half - 3} ${edge + 4}Z`, "#7a3fa8", { rim: "#c493f0", blur: 16, a: 0.6 });
      for (const s of [-1, 1]) for (let i = 4; i >= 0; i--) {
        const e = edge - 4 - (4 - i) * 0 + i * 1.8 - 6, w = half - 7 + i * 0.8;
        sheet(c, `M0 ${pg}H${s * (w - 5)}L${s * w} ${e - 3}C${s * w * 0.7} ${e - 1} ${s * w * 0.32} ${e - 12} ${s * 12} ${e - 5}Q${s * 3} ${e - 2} 0 ${e + 5}Z`,
          i ? (i % 2 ? "#e2c69c" : "#f3dfba") : fade(0, 0, s * half, 0, "#dfc096", "#f8e6c4", "#fff6e0", "#fff3d8"), { rim: "#fffaf0", blur: i ? 1 : 3, drop: 1, a: 0.3, edge: 0.8, tint: "90,50,20" });
      }
    }, { big: 1 });

    // creatures hiding behind the hills
    for (const [type, x, y, k, t] of [["treant", -half + 30, -68, 0.86, 1.05], ["rock", half - 32, -70, 0.9, 1.15]]) {
      const l = layer(2.5, "l-foe", t), py = floor + y, r = 58 * k;
      for (const mood of ["open", "joy"]) piece(l, [x - r, py - r, x + r, py + r], (c) => { c.translate(x, py); c.scale(k, k); c.k *= k; sticker(c, foe(type, mood), 3.6); }, { cls: mood === "joy" ? "l-joy" : "l-open" });
      tap(type, x, py - 6, 34, l);
    }

    // the stage floor, glued onto the page with a grassy edge
    const ground = layer(1.5, "l-up", 0.7);
    piece(ground, [x0, floor - 70, x1, floor + 44], (c) => {
      const n = 11, step = (x1 - x0) / n;
      let d = `M${x0} ${floor - 34}C${-half * 0.6} ${floor - 30} ${-half * 0.4} ${floor - 26} 0 ${floor - 26}C${half * 0.4} ${floor - 26} ${half * 0.6} ${floor - 32} ${x1} ${floor - 36}V${floor + 14}`;
      for (let i = n; i > 0; i--) d += `A${step * 0.56} ${step * 0.5} 0 0 1 ${x0 + (i - 1) * step} ${floor + 13 + (i % 3) * 3}`;
      sheet(c, d + "Z", fade(0, floor - 40, 0, floor + 30, "#a9dd57", "#6dbd4a"), { rim: "#ecff9c", blur: 10, drop: 6, a: 0.5, tint: "60,40,10", edge: 2 });
      c.fillStyle = "rgba(24,70,40,.32)"; c.fill(new Path2D(E(0, floor + 2, 92 * hero, 10)));
      daisy(c, -120, floor + 2, 9); daisy(c, 128, floor - 6, 8); daisy(c, 104, floor + 10, 6.5);
    });

    // one line, drawn with the wand, that links the three elements
    const tipX = -146 * hero, tipY = floor - 206 * hero, edgeX = half - 38, topY = z.logo.end + 41;
    const homes = [["fire", -Math.min(edgeX, 158 * hero), Math.max(topY, floor - 322 * hero), 0.72], ["wind", Math.min(edgeX, 158 * hero), Math.max(topY, floor - 326 * hero), 0.68], ["water", Math.min(edgeX, 160 * hero), Math.max(topY + 84 * hero, floor - 190 * hero), 0.72]];
    const [fire, wind, water] = homes, top = Math.min(z.logo.end + 14, fire[2]);
    const way = `M${tipX} ${tipY}C${tipX - 34} ${tipY - 30} ${fire[1] - 34} ${fire[2] + 40} ${fire[1]} ${fire[2]}C${fire[1] + 26} ${fire[2] - 34} ${-70} ${top - 8} 0 ${top + 4}S${wind[1] - 40} ${top - 6} ${wind[1]} ${wind[2]}C${wind[1] + 44} ${wind[2] + 36} ${water[1] + 40} ${water[2] - 50} ${water[1]} ${water[2]}`;
    const u = z.u, ink = (w, color, more) => `<path pathLength="100" d="${way}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" ${more || ""}/>`;
    layer(-2, "l-line", 0.95).innerHTML = `<svg aria-hidden="true" width="${2 * half * u}" height="${floor * u}" viewBox="${-half} 0 ${2 * half} ${floor}" style="left:${-half * u}px">
      <linearGradient id="l-ink" gradientUnits="userSpaceOnUse" x1="${-half}" y1="${top}" x2="${half}" y2="${water[2]}"><stop stop-color="#ff8a3a"/><stop offset=".4" stop-color="#ffd23d"/><stop offset=".72" stop-color="#7df0c0"/><stop offset="1" stop-color="#58bdf8"/></linearGradient>
      ${ink(17, "#fff2b0", 'opacity=".28"')}${ink(10, "url(#l-ink)")}${ink(3.6, "#fffdf0")}</svg>`;

    // the hero: white edges first, then the ink, so the parts can move without showing seams
    const m = heroLayer = layer(1, "l-hero", 0.8), NECK = [0, -108], FEET = [0, 0];
    const part = ([a, b, c, d], [ox, oy], shapes, cls, edge) => piece(m, [a * hero, floor + b * hero, c * hero, floor + d * hero], (g) => {
      g.translate(0, floor); g.scale(hero, hero); g.k *= hero;
      if (edge) sticker(g, shapes, 6.5); else Art.draw(g, darker(shapes));
    }, { cls, grain: 0.13, css: `transform-origin:${(ox - a) * hero * z.u}px ${(oy - b) * hero * z.u}px;` });
    const FACE = [-54, -188, 54, -92];
    const list = [   // [box, turning point, shapes, class], back to front
      [[40, -92, 146, 14], [66, -22], tail(), "l-tail"],
      [[-108, -136, 108, 28], FEET, [...body(), ...collar()], "l-body"],
      [[-84, -240, 84, -78], NECK, head(), "l-head"],
      [FACE, NECK, look(false), "l-head l-open"], [FACE, NECK, look(true), "l-head l-joy"],
      [[-172, -232, 172, -58], NECK, ears(), "l-head l-ears"],
      [[-134, -368, 154, -174], NECK, hat(), "l-head"], [[90, -296, 142, -218], [116, -282], charm(), "l-charm"],
      [[-192, -252, -8, -36], [-50, -86], wandArm(), "l-wand"], [[8, -172, 162, -44], [50, -86], wavePaw(), "l-paw"],
    ];
    part(list[0][0], list[0][1], tail(), "l-tail", true); part(list[1][0], FEET, body(), "l-body", true);
    part([-178, -370, 178, -54], NECK, [...head(), ...ears(), ...hat()], "l-head", true);
    for (const [box, pin, shapes, cls] of list.slice(-3)) part(box, pin, shapes, cls, true);
    for (const [box, pin, shapes, cls] of list) part(box, pin, shapes, cls);
    tap("hero", 0, floor - 150 * hero, 105 * hero, m);

    // the elements fly out of the wand and float around the hero
    homes.forEach(([name, px, py, k], i) => {
      const l = layer(-6, "l-sprite l-" + name, 1.05 + i * 0.1), r = 74 * k;
      l.style.setProperty("--dx", (tipX - px) * z.u + "px"); l.style.setProperty("--dy", (tipY - py) * z.u + "px");
      l.style.transformOrigin = `${px * z.u}px ${py * z.u}px`;
      for (const joy of [false, true]) piece(l, [px - r, py - r, px + r, py + r * 0.9], (c) => { c.translate(px, py); c.scale(k, k); c.k *= k; sticker(c, SPRITE[name](joy), 5.5); }, { cls: joy ? "l-joy" : "l-open" });
      tap(name, px, py, 36, l);
    });

    // front corners
    for (const s of [-1, 1]) piece(layer(-9, "l-side", s < 0 ? 0.86 : 0.92), s < 0 ? [x0 - 10, floor - 120, -half + 96, floor + 60] : [half - 96, floor - 120, x1 + 10, floor + 60], (c) => {
      toadstool(c, s * (half - 40), floor + 20, s < 0 ? 0.95 : 0.8, s * 5);
      bush(c, s * (half - 6), floor + 26, 28, [near[0], near[1], "#8fd45a", near[2]]);
      daisy(c, s * (half - 22), floor + 16, 9);
    });

    // little clouds on strings
    const short = z.logo.rows.reduce((a, b) => (b.full < a.full ? b : a));
    if (short.full < 2 * half - 100) for (const [x, y, k] of [[-half + 26, short.foot + 2, 0.8], [half - 18, short.foot - (PREVIEW ? -8 : 6), 0.7]]) piece(layer(3, "l-cloud", x < 0 ? 0.75 : 0.85), [x - 60, -10, x + 60, y + 34], (c) => {
      c.strokeStyle = "rgba(255,240,205,.75)"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, -10); c.lineTo(x, y - 14); c.stroke();
      c.translate(x, y); c.scale(k, k);
      sheet(c, "M-30 14A15 15 0 0 1 -34 -13A21 21 0 0 1 2 -24A17 17 0 0 1 32 -13A14 14 0 0 1 32 14A18 18 0 0 1 4 18A18 18 0 0 1 -30 14Z", fade(0, -30, 0, 14, "#fffaf0", "#ffe3ea", "#e2c4f2"), { blur: 9, drop: 4 });
    });

    // the logo: the last line hangs behind the first
    const board = logoLayer = layer(-3, "l-logo");
    z.logo.rows.slice().reverse().forEach(({ letters }, i, all) => {
      const first = i === all.length - 1;
      letters.forEach((l, j) => {
        const box = [l.x - l.w / 2 - 18, -8, l.x + l.w / 2 + 18, l.y + 0.2 * l.size * l.tall + 24], [wide, , hole] = LETTERS[l.ch] || LETTERS.o;
        const css = `--t:${(0.72 + (first ? j * 0.05 : 0.2 + j * 0.06)).toFixed(2)};--way:${j % 2 ? 1 : -1};--slow:${3.6 + ((j * 7) % 5) * 0.35}s;`;
        const stand = (c) => { c.translate(l.x, l.y); c.rotate(l.turn * Math.PI / 180); c.translate(-l.w / 2, 0); };
        piece(board, box, (c) => {
          c.strokeStyle = "rgba(255,240,205,.75)"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(l.x, -8); c.lineTo(l.x, l.y - l.size * 0.4); c.stroke();
          stand(c); letter(c, l.ch, l.kind, l.hole, l.size, l.tall, l.eye);
          if (first && !j) { c.translate(l.w * 0.36, -0.7 * l.size * l.tall - 5); c.rotate(-0.24); c.scale(l.size / 118, l.size / 118); sticker(c, cap(), 4); }
        }, { cls: "l-letter", css });
        if (l.eye) for (const closed of [false, true]) piece(board, box, (c) => {
          stand(c); c.translate(hole[0] / wide * l.w, hole[1] * l.size / 100 * l.tall); Art.draw(c, pupil(closed, l.size * 0.108));
        }, { cls: "l-letter " + (closed ? "l-joy" : "l-open"), css });
      });
      const eyes = letters.filter((l) => l.eye);
      if (eyes.length > 1) {   // a nose between the two eyes
        const x = (eyes[0].x + eyes[1].x) / 2, y = eyes[0].y - 0.1 * eyes[0].size, k = eyes[0].size / 88;
        piece(board, [x - 34, y - 24, x + 34, y + 40], (c) => { c.translate(x, y); c.scale(k, k); c.k *= k; sticker(c, snout(), 3); }, { cls: "l-letter l-snout", css: "--t:1.2;--way:1;" });
      }
    });

    if (PREVIEW) {   // a little sign for the public preview
      const sign = el("span", "l-preview", layer(-3, "l-tag", 1.2));
      sign.textContent = "Preview";
      sign.style.cssText = `left:${(half - 93) * z.u}px;top:${(z.top + 66) * z.u}px;`;
    }

    // the buttons
    const tw = Math.min(184, half - 29), th = z.ticket, cut = th - 60;
    [["adventure", -tw - 11, adventureArt], ["horde", 11, hordeArt]].forEach(([id, x, paint]) => {
      const b = host.querySelector("#" + id), u = z.u;
      b.style.cssText = `left:calc(50% + ${x * u}px);top:${z.ticketTop * u}px;width:${tw * u}px;height:${th * u}px;`;
      b.querySelectorAll("canvas").forEach((e) => e.remove());
      const art = piece(b, [-14, -POP, tw + 14, th + 20], (c) => paint(c, tw, th, cut), { grain: 0.16 });
      art.setAttribute("aria-hidden", "true"); b.prepend(art);
    });
    const g = host.querySelector("#gear"); g.innerHTML = "";
    g.style.cssText = `right:${7 * z.u}px;top:${(z.top + 5) * z.u}px;width:${54 * z.u}px;height:${54 * z.u}px;`;
    piece(g, [-4, -4, 58, 62], (c) => {
      c.translate(27, 27); sticker(c, [S(E(0, 0, 19), "#fff3d8", 4)], 3); c.scale(1.05, 1.05); Art.draw(c, Art.UI.gear);
    }, { grain: 0.14 }).setAttribute("aria-hidden", "true");
  }

  // ---------- the two tickets ----------
  // Drawn in a box w x h, with room above for things that stick out.
  const POP = 34;
  function ticketShape(w, h, cut) {
    const r = 13, n = 9;
    return `M${r} 0H${w - r}Q${w} 0 ${w} ${r}V${cut - n}A${n} ${n} 0 0 0 ${w} ${cut + n}V${h - r}Q${w} ${h} ${w - r} ${h}H${r}Q0 ${h} 0 ${h - r}V${cut + n}A${n} ${n} 0 0 0 0 ${cut - n}V${r}Q0 0 ${r} 0Z`;
  }
  function ticketBase(c, w, h, cut, [top, low, rim]) {
    const p = new Path2D(ticketShape(w, h, cut));
    c.lineJoin = c.lineCap = "round";
    c.save(); c.shadowColor = "rgba(70,30,20,.5)"; c.shadowBlur = 9 * c.k; c.shadowOffsetY = 5 * c.k; c.strokeStyle = c.fillStyle = PAPER; c.lineWidth = 13; c.translate(0, 3); c.stroke(p); c.fill(p); c.restore();
    c.strokeStyle = "#d9c3a4"; c.lineWidth = 13; c.save(); c.translate(0, 3); c.stroke(p); c.restore();
    c.strokeStyle = PAPER; c.stroke(p); c.strokeStyle = INK; c.lineWidth = 6.5; c.stroke(p);
    c.fillStyle = fade(0, cut, 0, h, top, low); c.fill(p);
    c.save(); c.clip(p); c.strokeStyle = rim; c.lineWidth = 4; c.stroke(p);
    c.strokeStyle = "rgba(46,26,23,.45)"; c.lineWidth = 2.4; c.setLineDash([1, 6]); c.beginPath(); c.moveTo(14, cut); c.lineTo(w - 14, cut); c.stroke(); c.restore();
  }
  // The picture on a ticket. Everything painted inside stays in its frame.
  function picture(c, w, cut, paint) {
    const p = new Path2D(`M16 8H${w - 16}Q${w - 8} 8 ${w - 8} 16V${cut - 15}Q${w - 8} ${cut - 7} ${w - 16} ${cut - 7}H16Q8 ${cut - 7} 8 ${cut - 15}V16Q8 8 16 8Z`);
    c.save(); c.clip(p); paint(); c.restore();
    c.strokeStyle = INK; c.lineWidth = 3.4; c.stroke(p);
  }
  function adventureArt(c, w, h, cut) {
    ticketBase(c, w, h, cut, ["#9be05a", "#62b93f", "#d3f78f"]);
    const foot = cut - 7, X = (v) => 8 + v * (w - 16), Y = (v) => 8 + v * (foot - 8);
    picture(c, w, cut, () => {
      c.fillStyle = fade(0, 8, 0, foot, "#54b6fb", "#a6e2ff", "#fff3c9"); c.fillRect(0, 0, w, cut);
      sheet(c, E(X(0.2), Y(0.26), 15), "#ffdc55", { rim: "#fff6c0", blur: 8, a: 0.25, drop: 2, tint: "190,110,20" });
      sheet(c, `M${X(0.3)} ${foot}L${X(0.47)} ${Y(0.28)}L${X(0.68)} ${foot}Z`, "#8fd6d0", { rim: "#e6fff4", blur: 5, a: 0.3, drop: 2 });
      c.fillStyle = "#63b9bd"; c.fill(new Path2D(`M${X(0.47)} ${Y(0.29)}L${X(0.68)} ${foot}H${X(0.5)}Z`));
      sheet(c, `M${X(0.42)} ${foot}C${X(0.5)} ${Y(0.36)} ${X(0.66)} ${Y(0.22)} ${X(0.78)} ${Y(0.22)}S${X(1)} ${Y(0.4)} ${X(1.1)} ${Y(0.5)}V${foot}Z`, "#4db56a", { rim: "#b6f39a", blur: 6, a: 0.35, drop: 2 });
      tree(c, X(0.1), Y(0.74), 14, ["#1f8a72", "#38b07f", "#a5eba0"]); tree(c, X(0.94), Y(0.62), 13, ["#1f8a72", "#38b07f", "#a5eba0"]);
      sheet(c, `M-5 ${foot + 9}V${Y(0.72)}C${X(0.3)} ${Y(0.46)} ${X(0.6)} ${Y(0.66)} ${X(1.1)} ${Y(0.7)}V${foot + 9}Z`, "#8ed650", { rim: "#e6ff9c", blur: 7, a: 0.35, drop: 2 });
      // the road up to the flag
      const road = new Path2D(`M${X(0.26)} ${foot + 6}C${X(0.3)} ${Y(0.8)} ${X(0.86)} ${Y(0.92)} ${X(0.8)} ${Y(0.7)}C${X(0.75)} ${Y(0.52)} ${X(0.56)} ${Y(0.6)} ${X(0.6)} ${Y(0.44)}C${X(0.63)} ${Y(0.34)} ${X(0.72)} ${Y(0.36)} ${X(0.77)} ${Y(0.24)}`);
      c.lineCap = "round"; c.strokeStyle = "rgba(60,80,20,.4)"; c.lineWidth = 12; c.save(); c.translate(0, 1.6); c.stroke(road); c.restore();
      c.strokeStyle = "#fff0c4"; c.lineWidth = 9.5; c.stroke(road); c.strokeStyle = "#e9c983"; c.lineWidth = 1.6; c.setLineDash([1, 6]); c.stroke(road); c.setLineDash([]);
      for (const [x, y, k, r] of [[0.36, 0.93, "#ffd23d", 7.5], [0.76, 0.79, "#ff7d5c", 6.4], [0.6, 0.5, "#b28af0", 5.2]]) {
        c.fillStyle = k; c.strokeStyle = INK; c.lineWidth = 2.6; const q = new Path2D(E(X(x), Y(y), r, r * 0.86)); c.save(); c.translate(0, 2); c.stroke(q); c.restore(); c.stroke(q); c.fill(q);
        c.fillStyle = "rgba(255,255,255,.65)"; c.fill(new Path2D(E(X(x) - r * 0.3, Y(y) - r * 0.35, r * 0.34, r * 0.22)));
      }
      toadstool(c, X(0.1), foot + 1, 0.36, -4);
    });
    // the flag pokes out of the ticket
    c.save(); c.translate(X(0.78), Y(0.24));
    sticker(c, [L("M0 0V-46", 7.5), L("M0 -1V-45", 3, "#ffe2a8"), S("M2 -46C12 -52 18 -40 32 -46L27 -35L33 -24C20 -18 12 -30 2 -24Z", "#ff5a4e", 3.4, [P("M16 -54H40V-10H14C20 -24 20 -36 16 -54Z", "#dc3644"), ...put([P(star5(5.5), "#ffd23d")], 12, -34)])], 3);
    c.restore();
  }
  const CROWD = [["rock", 0.52, 0.42, 0.8], ["treant", 0.17, 0.5, 0.76], ["wolf", 0.85, 0.56, 0.74], ["guard", 0.4, 0.82, 0.74], ["rats", 0.72, 0.9, 0.72]];
  function hordeArt(c, w, h, cut) {
    ticketBase(c, w, h, cut, PREVIEW ? ["#a58fb8", "#7b6796", "#d9c8e8"] : ["#ff7d6b", "#e0405c", "#ffc0a4"]);
    const foot = cut - 7, X = (v) => 8 + v * (w - 16), Y = (v) => 8 + v * (foot - 8);
    const stand = (list, mood) => { for (const [type, x, y, k] of list) { c.save(); c.translate(X(x), Y(y)); c.scale(k, k); const old = c.k; c.k *= k; sticker(c, foe(type, mood || "open"), 3); c.k = old; c.restore(); } };
    picture(c, w, cut, () => {
      c.fillStyle = PREVIEW ? glow(X(0.5), Y(0.5), w * 0.62, "#8f7fd0", "#5b4a9e", "#3a2f74") : glow(X(0.5), Y(0.5), w * 0.62, "#ffc06a", "#f0607c", "#8a3aa8", "#4a2688"); c.fillRect(0, 0, w, cut);
      c.save(); c.translate(X(0.5), Y(0.62)); c.fillStyle = `rgba(255,226,150,${PREVIEW ? 0.08 : 0.34})`;
      for (let i = 0; i < 14; i++) { c.rotate(Math.PI / 7); c.beginPath(); c.moveTo(0, 0); c.lineTo(-11, -140); c.lineTo(11, -140); c.fill(); } c.restore();
      // more of them in the dark
      for (const [x, y, r] of [[0.02, 0.3, 17], [0.3, 0.2, 15], [0.74, 0.2, 16], [0.98, 0.28, 17]]) {
        const cx = X(x), cy = Y(y);
        c.fillStyle = PREVIEW ? "#2c2360" : "#4c1f63"; c.fillRect(cx - r, cy, r * 2, 60);
        c.fill(new Path2D(cloud(cx, cy, r, r, 8, x * 5) + `M${cx - r} ${cy}l${r * 0.3} ${-r * 1.5}l${r * 0.6} ${r * 0.7}ZM${cx + r} ${cy}l${-r * 0.3} ${-r * 1.5}l${-r * 0.6} ${r * 0.7}Z`));
        c.fillStyle = "#ffe46b"; c.fill(new Path2D(E(cx - 5, cy - 2, 2.2, 3) + E(cx + 5, cy - 2, 2.2, 3)));
      }
      stand(CROWD, PREVIEW ? "joy" : "open");
      if (PREVIEW) boards(c, X, Y, w);
    });
    if (PREVIEW) {   // somebody is awake in there
      for (const [x, y] of [[0.2, 0.33], [0.8, 0.315], [0.27, 0.685], [0.74, 0.685]]) {
        c.fillStyle = "#ffe46b"; c.fill(new Path2D(E(X(x) - 6, Y(y), 3.6, 4.4) + E(X(x) + 6, Y(y), 3.6, 4.4)));
        c.fillStyle = INK; c.fill(new Path2D(E(X(x) - 5.2, Y(y) + 0.6, 1.7, 2.6) + E(X(x) + 6.8, Y(y) + 0.6, 1.7, 2.6)));
      }
      padlock(c, X(0.5), Y(0.54)); return;
    }
    // two of them do not fit in the picture
    c.save(); c.beginPath(); c.rect(-20, -POP, w + 40, POP + Y(0.42)); c.clip(); stand([CROWD[0]]); c.restore();
    stand([["bat", 0.86, 0.02, 0.62]]);
  }
  // Preview only: planks nailed over the picture, and a padlock.
  function boards(c, X, Y, w) {
    c.fillStyle = "rgba(38,26,84,.42)"; c.fillRect(0, 0, w, Y(1) + 8);
    for (const [y, turn, tone] of [[0.14, -3, "#c98d56"], [0.87, 2.5, "#b97a48"], [0.51, -1.2, "#d79c62"]]) {
      c.save(); c.translate(X(0.5), Y(y)); c.rotate(turn * Math.PI / 180);
      const l = w * 0.56, d = `M${-l} -11H${l}V11H${-l}Z`;
      c.save(); c.shadowColor = "rgba(20,10,40,.6)"; c.shadowBlur = 6 * c.k; c.shadowOffsetY = 4 * c.k; c.fillStyle = tone; c.fill(new Path2D(d)); c.restore();
      Art.draw(c, [S(d, tone, 3.4, [P(`M${-l} 5H${l}V14H${-l}Z`, "rgba(110,60,30,.35)"), P(`M${-l} -11H${l}V-7H${-l}Z`, "rgba(255,235,190,.5)"), L(`M${-l * 0.7} -1h${l * 0.4}M${l * 0.2} 2h${l * 0.5}`, 1.8, "#96602f")]), P(E(-l * 0.8, 0, 2.8) + E(l * 0.8, 0, 2.8), INK)]);
      c.restore();
    }
  }
  const padlock = (c, x, y) => {
    c.save(); c.translate(x, y);
    sticker(c, [L("M-11 -4V-14A11 11 0 0 1 11 -14V-4", 11), L("M-11 -4V-14A11 11 0 0 1 11 -14V-4", 5, "#d5dfe8"), S("M-18 -6Q-18 -9 -15 -9H15Q18 -9 18 -6V15Q18 21 12 21H-12Q-18 21 -18 15Z", GOLD, 4, [P("M4 -12H24V24H4Z", GOLD2), P("M-18 -9H18V-5H-18Z", "#fff0ae")]), P(E(0, 3, 4) + "M-2 4H2L3.500 13H-3.500Z", INK)], 3.4);
    c.restore();
  };

  // ---------- life ----------
  let probe = null, frame = 0, timers = [];
  const calm = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));

  // The layers lean a little towards the finger. This only runs while something is still moving.
  const lean = { x: 0, y: 0, toX: 0, toY: 0 };
  function slide() {
    frame = 0;
    lean.x += (lean.toX - lean.x) * 0.12; lean.y += (lean.toY - lean.y) * 0.12;
    for (const { e, depth } of pieces) e.style.translate = `${(lean.x * depth).toFixed(2)}px ${(lean.y * depth * 0.35).toFixed(2)}px`;
    for (const e of [heroLayer, logoLayer]) if (e) { e.style.setProperty("--lx", (lean.x * 7).toFixed(2) + "px"); e.style.setProperty("--ly", (lean.y * 6).toFixed(2) + "px"); }   // the heads look at it
    if (on && Math.abs(lean.toX - lean.x) + Math.abs(lean.toY - lean.y) > 0.004) frame = requestAnimationFrame(slide);
  }
  function leanTo(x, y) {
    if (!on || calm.matches) return;
    lean.toX = x; lean.toY = y;
    if (!frame) frame = requestAnimationFrame(slide);
  }
  const spot = (ev) => { const b = host.getBoundingClientRect(); return [ev.clientX - b.left, ev.clientY - b.top, b.width, b.height]; };

  // Tapping a character: a hop, a giggle and a puff of paper dots.
  function poke(ev) {
    if (!on || !size || ev.target.closest("button")) return;
    const [px, py, w] = spot(ev), x = (px - w / 2) / size.u, y = py / size.u;
    const hit = taps.slice().reverse().find((t) => Math.hypot(t.x - x, t.y - y) < t.r + 6);
    if (!hit) return;
    hit.e.classList.remove("l-hop"); void hit.e.offsetWidth; hit.e.classList.add("l-hop");   // starts the hop again
    clearTimeout(hit.wait); hit.wait = setTimeout(() => hit.e.classList.remove("l-hop"), 900);
    if (!calm.matches) puffAt(hit.x, hit.y);
    if (hit.name === "hero") { whirl(); woof(); }
    if (calls.onTap) calls.onTap(hit.name);
  }
  function puffAt(x, y) {
    const box = el("div", "l-puff");
    box.style.cssText = `left:calc(50% + ${x * size.u}px);top:${y * size.u}px`;
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2 + 0.4, d = (46 + (i % 3) * 12) * size.u;
      el("i", "", box).style.cssText = `--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d}px;background:${["#ffd23d", "#fffdf7", "#ff9d9a", "#9be9c8"][i % 4]}`;
    }
    host.append(box); later(700, () => box.remove());
  }
  function woof() {
    host.querySelectorAll(".l-woof").forEach((e) => e.remove());
    const tag = el("span", "l-woof", host);
    tag.textContent = "Woof!";
    tag.style.cssText = `left:calc(50% + ${70 * size.hero * size.u}px);top:${(size.floor - 172 * size.hero) * size.u}px`;
    later(1000, () => tag.remove());
  }
  // The elements circle around the hero once and come home.
  function whirl() {
    if (calm.matches) return;
    const cy = size.floor - 190 * size.hero, rx = Math.min(150 * size.hero, size.half - 42), ry = 110 * size.hero;
    for (const t of taps) if (SPRITE[t.name] && t.e.animate) {
      const start = Math.atan2((t.y - cy) / ry, t.x / rx), steps = [];
      for (let i = 0; i <= 24; i++) {
        const p = i / 24, a = start + p * Math.PI * 2, home = Math.max(0, 1 - Math.sin(p * Math.PI) * 2.2);
        const x = Math.cos(a) * rx * (1 - home) + t.x * home, y = (cy + Math.sin(a) * ry) * (1 - home) + t.y * home;
        steps.push({ transform: `translate(${(x - t.x) * size.u}px, ${(y - t.y) * size.u}px) rotate(${Math.sin(p * Math.PI * 2) * 14}deg)` });
      }
      t.e.animate(steps, { duration: 1500, easing: "cubic-bezier(.45,.05,.4,1)" });
    }
  }

  function mount(node, handlers) {
    host = node; calls = handlers || {};
    host.innerHTML = "";
    probe = el("i", "l-probe", host);
    el("h1", "l-title", host).textContent = TITLE.join(" ");
    const button = (id, cls, html) => { const b = el("button", cls, host); b.id = id; b.type = "button"; b.innerHTML = html; return b; };
    const go = { adventure: "onAdventure", horde: "onHorde", gear: "onSettings" };
    button("adventure", "l-ticket l-adv", "<b>Adventure</b> <small></small>");
    button("horde", "l-ticket l-hor", "<b>Horde</b> <small></small>");
    button("gear", "l-cog", "").setAttribute("aria-label", "Settings");
    for (const id in go) host.querySelector("#" + id).onclick = () => calls[go[id]] && calls[go[id]]();

    host.addEventListener("pointermove", (ev) => { const [x, y, w, h] = spot(ev); leanTo(x / w * 2 - 1, y / h * 2 - 1); });
    for (const kind of ["pointerup", "pointercancel", "pointerleave"]) host.addEventListener(kind, (ev) => { if (ev.pointerType !== "mouse" || kind === "pointerleave") leanTo(0, 0); });
    host.addEventListener("click", poke);
    // paint again when the size of the page changes
    let wait = 0;
    const refit = () => {
      if (!host.clientWidth || (size && size.w === host.clientWidth && size.h === host.clientHeight)) return;
      clearTimeout(wait);
      wait = setTimeout(() => { if (host.clientWidth) { host.classList.remove("l-first", "l-again"); build(); } }, 120);
    };
    if (window.ResizeObserver) new ResizeObserver(refit).observe(host); else window.addEventListener("resize", refit);
    if (host.clientWidth) build();
  }

  const lines = { level: 1, best: 0 };
  function show(o) {
    o = o || {};
    if (o.level) lines.level = o.level;
    if (o.best !== undefined) lines.best = o.best;
    host.querySelector("#adventure small").textContent = "Level " + lines.level;
    host.querySelector("#horde small").textContent = PREVIEW ? "Coming soon" : lines.best ? "Best: round " + lines.best : "Endless rounds";
    if (on) return;                       // already on screen: only the words change
    on = true;
    if (host.clientWidth && (!size || size.w !== host.clientWidth || size.h !== host.clientHeight)) build();
    host.classList.remove("l-first", "l-again", "l-off"); void host.offsetWidth;
    host.classList.add(o.first ? "l-first" : "l-again");
    later(o.first ? 2300 : 1200, () => host.classList.remove("l-first", "l-again"));
  }
  function hide() {
    on = false;
    cancelAnimationFrame(frame); frame = 0;
    timers.forEach(clearTimeout); timers = [];
    host.querySelectorAll(".l-puff, .l-woof").forEach((e) => e.remove());
    host.classList.remove("l-first", "l-again");
    host.classList.add("l-off");
    host.querySelectorAll("canvas").forEach((c) => { c.width = c.height = 0; });   // gives the memory back; show() paints them again
    size = null;
  }

  // Letter outlines, 100 units tall, standing on y = 0: [width, shape, holes as middle x, middle y, width, height].
  // Traced from Lilita One (see fonts/LICENSE.txt).
  const LETTERS = {
    A: [65.5, "M52 0.2Q43.3 0.2 42.6-2.6L39.3-15.5L23.4-15.5L20.5-3.1Q19.9 0 10.9 0Q6.1 0 3.8-0.5Q1.5-1.1 1.5-1.4L19.2-69.1Q19.2-69.9 32.9-69.9Q46.6-69.9 46.6-69.1L63.9-1.3Q63.9-0.6 59.3-0.2Q54.7 0.2 52 0.2Z", [31.2, -38.5, 10.5, 20.7]],
    B: [59.4, "M54.1-51.9Q54.1-41.5 45.1-36.1Q50-34.3 53.3-29.9Q56.6-25.5 56.6-17.4Q56.6-9.4 50.6-4.7Q44.7 0 33.6 0L10 0Q8.3 0 7.2-1.1Q6.1-2.3 6.1-4.2L6.1-68.2Q6.1-69.3 6.5-69.6Q6.8-70 7.9-70L30.7-70Q54.1-70 54.1-51.9Z", [30.4, -47.2, 10.1, 13.1], [30.4, -22.4, 10.1, 13]],
    C: [56.1, "M44.9-49.5Q44.4-49.5 43.8-50Q43.1-50.6 40.8-51.2Q38.4-51.9 36.7-51.9Q30.9-51.9 27.4-47.8Q23.8-43.7 23.8-35.2Q23.8-26.8 27.5-22.7Q31.1-18.6 36.7-18.6Q39-18.6 41.9-19.2Q44.7-19.9 45.9-21.1Q46.1-21.3 46.7-21.3Q47.3-21.3 49-19Q50.6-16.8 52-13.1Q53.4-9.5 53.4-7.5Q53.4-3.6 47.4-1.3Q41.4 1 33.2 1Q20 1 11.5-8.3Q3-17.6 3-34.5Q3-51.5 11.8-61.2Q20.5-70.9 33.6-70.9Q40.9-70.9 46.5-68.8Q52-66.8 52-63.3Q52-59.8 49.4-54.6Q46.7-49.5 44.9-49.5Z"],
    D: [61.6, "M5-4.6L5-64.6Q5-67.1 6.3-68.5Q7.5-70 9.5-70L26.2-70Q42.1-70 50.3-62Q58.6-54 58.6-36.8Q58.6 0 27.2 0L10.1 0Q5 0 5-4.6Z", [30.9, -34.4, 13.3, 33.1]],
    E: [49.3, "M37.5-42.2Q39.4-42.2 39.4-35.2Q39.4-33.1 39-30.2Q38.5-27.4 37.3-27.4L24.6-27.4L24.6-17.4L43-17.4Q44.7-17.4 45.3-13Q45.6-11.1 45.6-8.9Q45.6-6.8 45-3.4Q44.4 0 43 0L8.8 0Q5 0 5-3.1L5-67.4Q5-70 7.3-70L43.1-70Q45.2-70 45.2-61.1Q45.2-52.3 43.1-52.3L24.6-52.3L24.6-42.2L37.5-42.2Z"],
    F: [47.2, "M42.4-70Q44.1-70 44.1-61.1Q44.1-52.3 42.4-52.3L24.1-52.3L24.1-40.9L36.3-40.9Q38-40.9 38-33.1Q38-25.4 36.4-25.4L24.1-25.4L24.1-1.3Q24.1 0.1 20.4 0.6Q16.6 1 14.1 1L9.4 0.8Q4.5 0.2 4.5-1.2L4.5-67.4Q4.5-69 5.2-69.5Q5.8-70 7.1-70L42.4-70Z"],
    G: [62.1, "M42-20.9L42.2-34.5Q42.2-35.9 45.1-36.3Q48-36.8 49.9-36.8L53.8-36.5Q57.6-35.9 57.6-34.4L57.2-3.1Q55.2-1.7 49.2-0.3Q43.1 1 35.3 1Q20.8 1 11.9-8.4Q3-17.8 3-36Q3-51.5 11.7-61.2Q20.4-70.9 35.8-70.9Q42.8-70.9 48.5-69.5Q54.1-68.2 56.2-65.9Q56.3-65.1 56.3-62.9Q56.3-60.7 54.8-56.6Q53.3-52.6 51.4-50.6Q49.5-48.6 48.7-48.6Q47.8-48.6 46.9-49.3Q45.9-50.1 43.1-50.9Q40.3-51.8 37.7-51.8Q31.5-51.8 27.7-47.8Q23.8-43.8 23.8-35.4Q23.8-27 27.8-22.6Q31.7-18.3 36.9-18.3Q42-18.3 42-20.9Z"],
    H: [64.4, "M59.4-1.7Q59.4 0 49.3 0Q39.2 0 39.2-1.7L39.2-24.7L25.2-24.7L25.2-1.7Q25.2 0 15.1 0Q5 0 5-1.7L5-68Q5-70.1 15.1-70.1Q25.2-70.1 25.2-68L25.2-44.5L39.2-44.5L39.2-67.8Q39.2-69.2 44.2-69.8Q46.8-70 49.3-70L54.4-69.8Q59.4-69.2 59.4-67.8L59.4-1.7Z"],
    I: [42.9, "M11.6-17.2L11.6-52.8L4.5-52.8Q2.8-52.8 2.1-57.1Q1.8-59.2 1.8-61.4Q1.8-63.6 2.1-65.7Q2.8-70 4.5-70L38.1-70Q39.8-70 40.4-65.7Q40.8-63.6 40.8-61.4Q40.8-59.2 40.4-57.1Q39.8-52.8 38.1-52.8L31.4-52.8L31.4-17.2L38.4-17.2Q40.1-17.2 40.8-12.9Q41.2-10.8 41.2-8.6Q41.2-6.4 40.8-4.3Q40.1 0 38.4 0L4.7 0Q3 0 2.4-4.3Q2-6.4 2-8.6Q2-10.8 2.4-12.9Q3-17.2 4.7-17.2L11.6-17.2Z"],
    J: [46.2, "M0.9-9Q0.9-11.9 2.6-15.7Q4.3-19.6 6.3-21Q10.1-18.2 14-18.2L17.1-18.7Q22.5-20.3 22.7-27.3L22.7-52.8L14.7-52.8Q13-52.8 12.3-57.1Q12-59.2 12-61.4Q12-63.6 12.3-65.7Q13-70 14.7-70L38.5-70Q40.5-70 41.5-68.8Q42.5-67.7 42.5-66.1L42.5-18.9Q42.5-9.1 36-4Q29.4 1.1 20.3 1.1Q11.1 1.1 6-1.6Q0.9-4.3 0.9-9Z"],
    K: [62, "M25-1.4Q25 0.1 15.6 0.1L10-0.2Q5-0.6 5-1.6L5-68.7Q5-70.4 15-70.4Q25-70.4 25-68.7L25-43.1L37.2-68.7Q37.9-70.1 45.2-70.1Q58.5-70.1 59.2-67.8Q59.2-67.6 59.1-67.4L41.7-36L61.9-8.1Q61.9-7.9 60-6.4Q55.4-2.4 49.2-0.1Q47.3 0.6 45.4 0.6L43 0.4Q39.8-0.4 38-3.7L26.6-25.5L25-25.5L25-1.4Z"],
    L: [43.5, "M4-5.9L4-68.1Q4-70.2 14.2-70.2Q24.3-70.2 24.3-68.1L24.3-19.1L39.7-19.1Q41.5-19.1 42.2-14.4Q42.5-12.1 42.5-9.7Q42.5-7.3 42.2-4.8Q41.4 0 39.6 0L8.8 0Q6.6 0 5.3-1.8Q4-3.6 4-5.9Z"],
    M: [90.7, "M75 0.1Q66.1 0.1 66.1-1.9L64-42L51.8-1.4Q51.4-0.2 45-0.2Q38.6-0.2 38.4-1.3L25.8-42.4L24.4-2.5Q24.3-1 20.6-0.4Q16.9 0.1 14.5 0.1Q12 0.1 9.7-0.2Q4.9-0.9 5-2.7L7.3-67.7Q7.3-70.1 19.5-70.1Q23.1-70.1 28.3-69.5Q33.5-69 34.1-67.4L45.3-35.9L55.1-67.5Q56-70.1 68.9-70.1Q72.6-70.1 77.8-69.5Q82.9-69 82.9-67.6L85.8-2Q85.8-0.9 81.9-0.4Q78 0.1 75 0.1Z"],
    N: [64.8, "M59.8-2.2Q59.8-0.1 50.4-0.1Q41-0.1 40.2-1.6L23.5-32.8L23.5-1.7Q23.5 0.1 14.3 0.1Q5 0.1 5-1.7L5-68.6Q5-70.1 12.9-70.1Q16-70.1 20.2-69.5Q24.3-69 25.2-67.5L41.2-36.7L41.2-68.1Q41.2-70 50.5-70Q59.8-70 59.8-68.1L59.8-2.2Z"],
    O: [69.6, "M48.8 1Q20.7 1 11.9-8.2Q3-17.4 3-35Q3-52.7 12-61.8Q20.9-70.9 35.1-70.9Q49.2-70.9 57.9-61.9Q66.6-53 66.6-34.8Q66.6-16.7 57.7-7.8Q48.8 1 34.8 1Z", [34.8, -35.1, 22.6, 33.2]],
    P: [57, "M13.7 0.2Q4.6 0.2 4.6-1.8L4.6-66.6Q4.6-70 7.7-70L25.3-70Q40.1-70 46.7-63.9Q53.2-57.8 53.2-46.2Q53.2-36.6 47-28.6Q43.9-24.6 37.9-22.2Q31.9-19.8 23.9-19.8L23.9-1.9Q23.9-0.7 20.2-0.2Q16.4 0.2 13.7 0.2Z", [28.7, -44.7, 9.6, 15.8]],
    Q: [70.6, "M3-34.9Q3-52.7 12-61.8Q20.9-70.9 35.1-70.9Q49.2-70.9 57.9-61.9Q66.6-53 66.6-34.9Q66.6-21 61.2-12.5Q55.8-4 46.4-0.8L57 6.5Q57.6 6.9 57.6 8Q57.6 9 55.4 11.9Q53.1 14.8 50 16.4Q46.8 17.9 45.2 17.9Q43.6 17.9 42.6 16.8L28 0.6Q16.8-1.5 9.9-10.6Q3-19.8 3-34.9Z", [34.8, -35.1, 22.6, 33.2]],
    R: [59, "M24.1-1.4Q24.1 0.2 14.6 0.2Q5 0.2 5-1.3L5-66.5Q5-70 8.7-70L27.8-70Q54.1-70 54.1-49.5Q54.1-43.3 51.7-38.2Q49.3-33.2 44.9-30.2L57.5-9.2Q56.7-6.8 52.3-3.7Q46.3 0.6 42.4 0.6Q38.5 0.6 36.6-2.2L27.2-24.1L24.1-24.1L24.1-1.4Z", [29.1, -44.8, 10, 15]],
    S: [53.1, "M7.6-24.4Q9.5-22.9 14.2-20.3Q18.8-17.7 23.1-17.7Q27.3-17.7 27.3-21Q27.3-22.5 26.1-23.6Q24.9-24.8 21.7-26.3Q18.5-27.8 16.9-28.6Q15.3-29.5 12.7-31.4Q10-33.4 8.6-35.5Q4.6-41.2 4.6-50Q4.6-58.8 11.2-64.8Q17.7-70.9 28.3-70.9Q35.5-70.9 41.6-69.3Q47.7-67.8 47.9-65.3Q47.9-65 47.9-64.7Q47.9-61.2 45.7-55.8Q43.5-50.5 42.6-49.9Q36.2-53.2 31.2-53.2Q26.1-53.2 26.1-49.6Q26.1-47.4 29.8-45.7Q30.6-45.3 32.1-44.6Q33.6-43.9 35.6-42.9Q37.5-42 39.8-40.5Q42-39.1 44.6-36.7Q49.9-31.7 49.9-23.5Q49.9-12.8 44-6Q38.1 0.8 25.8 1Q19.8 1 15 0Q10.1-1 6.5-3.9Q2.9-6.8 2.9-10.9Q2.9-15 4.4-19Q5.9-23.1 7.6-24.4Z"],
    T: [50.2, "M35.1-1.6Q35.1 0.4 25.2 0.4Q15.3 0.4 15.3-1.6L15.3-51.8L3.3-51.8Q1.6-51.8 0.9-56.4Q0.6-58.6 0.6-60.9Q0.6-63.2 0.9-65.4Q1.6-70 3.3-70L46.8-70Q48.5-70 49.2-65.4Q49.5-63.2 49.5-60.9Q49.5-58.6 49.2-56.4Q48.5-51.8 46.8-51.8L35.1-51.8L35.1-1.6Z"],
    U: [62.8, "M37.7-68Q37.7-70 48.6-70Q59.4-70 59.4-68L59.4-22.1Q59.4-11.9 52.1-5.4Q44.8 1 32 1Q19.1 1 11.1-5.6Q3-12.3 3-23.6L3-67.9Q3-69.9 13.9-69.9Q24.7-69.9 24.7-67.9L24.7-22.8Q24.7-20.8 26.8-19.6Q29-18.4 31.4-18.4Q33.8-18.4 35.8-19.5Q37.7-20.6 37.7-22.8L37.7-68Z"],
    V: [66.1, "M1.1-68.7Q1.1-69.2 5.5-69.6Q9.8-70.1 12.6-70.1Q23.7-70.1 24.2-67.2L32.8-23.2L40.9-67.2Q41.5-70.1 53.3-70.1Q56.2-70.1 60.6-69.7Q65-69.3 65-68.8L47.3-2.6Q46.9-1 41.4-0.5Q32.9 0.4 26-0.1Q19-0.7 18.6-2.1L1.1-68.7Z"],
    W: [95.3, "M2.1-69Q1.8-70.1 12.2-70.1Q23.7-70.1 24-68.2L28.9-26.1L39.5-68.7Q40-70.2 47.3-70.2Q54.6-70.2 55.1-68.8L65.5-25.9L71.3-68.4Q71.5-69.5 75.9-69.9Q80.3-70.3 83-70.3Q93.5-70.3 93.2-68.9L81.1-2.6Q80.7-1.1 75.4-0.4Q70.1 0.3 66.8 0.3Q54.4 0.3 53.8-2.5L47-30L39.6-2.6Q39.2-0.8 32.6 0Q29.2 0.3 25.8 0.3L19.4 0Q12.8-0.7 12.4-2.5L2.1-69Z"],
    X: [68.3, "M42.1-67.3Q43.3-70.3 54.6-70.3Q57.5-70.3 61.8-69.8Q66-69.4 66-69L49-34.4L66.6-1.3Q66.9-0.8 62.3-0.3Q57.7 0.1 54.5 0.1Q41.8 0.1 40.6-3.3L33.1-22.4L26.3-2.7Q25.3 0.1 13.5 0.1Q10.6 0.1 6.3-0.3Q2-0.7 2.4-1.4L18-36L1.8-69Q1.5-69.5 6-69.9Q10.4-70.4 13.5-70.4Q26.1-70.4 27.3-66.8L34.2-50L42.1-67.3Z"],
    Y: [61.5, "M39.8-66.7Q41.1-70.2 52.6-70.2Q55.5-70.2 59.5-69.8Q63.4-69.4 63.1-68.8L42.3-27L42.3-2.6Q42.3-0.9 36.8-0.2Q34 0.2 31.3 0.2Q28.6 0.2 25.9-0.1Q20.4-0.8 20.4-2.6L20.4-26.4L-1.1-68.6Q-1.5-69.2 3-69.7Q7.5-70.3 10.6-70.3Q22.9-70.3 24.1-66.7L31.4-46.3L39.8-66.7Z"],
    Z: [56.3, "M7.6-51.8Q5.9-51.8 5.2-56.4Q4.9-58.3 4.9-60.6Q4.9-62.9 5.4-65.4Q6.3-70 8.4-70L45.4-70Q51.5-70 53.3-58.9Q53.7-56.5 53.7-55.4L30.3-19.9L48.6-19.9Q48.7-19.9 48.8-19.9Q51-19.9 51.9-15.1Q52.3-12.8 52.3-10.3Q52.3-7.8 51.7-5Q50.6 0 48.3 0L9.4 0Q8.5 0 6.2-6Q3.8-12.1 3.8-13.6Q3.8-15.1 4.1-15.5L27.5-51.8L7.6-51.8Z"],
    a: [51.7, "M10.8-36.3Q8-41.3 8-44.4Q8-47.6 9.7-48.5Q15.4-51 25.4-51Q35.3-51 39.4-46.3Q43.5-41.7 43.5-32.6L43.5-16.8L46.9-16.8Q48.6-16.8 49.6-14.8Q50.5-12.8 50.5-9.3Q50.5-5.8 48.8-2.4Q47 1 44 1Q38.6 1 35.3-1.9Q33.8-3.1 33-4.8Q28.4 1 18.7 1Q11.4 1 6.4-4.2Q1.4-9.4 1.4-16.5Q1.4-32.8 20.9-32.8L26.4-32.8L26.4-33.8Q26.4-36.4 25.6-37.1Q24.7-37.9 21.6-37.9Q17.8-37.9 10.8-36.3Z", [22.6, -18, 7.6, 9.2]],
    b: [52, "M5-69.7Q5-70.9 13.7-70.9Q22.3-70.9 22.3-69.6L22.3-50.2Q26.6-51 28.4-51Q49.4-51 49.4-26.9Q49.4-13.5 43-6.2Q36.5 1 24.7 1Q12.8 1 5-4.3L5-69.7Z", [26.8, -25, 8.9, 20.8]],
    c: [42.4, "M20.9-24.8Q20.9-15 28.3-15Q33.1-15 36.3-16.9Q37.8-16.9 38.8-11.7Q39.7-6.6 39.7-4.7Q39.7-2.9 39.2-2.3Q33.9 1 24.7 1Q15.5 1 9.1-5.8Q2.6-12.7 2.6-24.5Q2.6-36.4 9-43.7Q15.3-51 25.9-51Q36.4-51 40.5-45.9Q41.4-44.8 41.4-42.6Q41.4-40.5 40.6-37.4Q38.8-31 35.9-30Q35.5-29.9 34.8-29.9Q34-29.9 32.9-31.1Q29-35 26.7-35Q24.3-35 22.6-32.6Q20.9-30.2 20.9-24.8Z"],
    d: [56.5, "M29.8-69.4Q29.8-70.9 37.7-70.9Q40.4-70.9 44-70.5Q47.5-70.2 47.5-69.6L47.5-16.9L51-16.9Q53.5-16.9 54.3-12.4Q54.5-11.1 54.5-8.8Q54.5-6.6 53.1-3.4Q51.1 1 46.7 1Q43.4 1 40.9-0.3Q38.3-1.6 37.4-3L36.5-4.3Q31 1 22.7 1Q14.4 1 8.5-5.9Q2.6-12.8 2.6-25.1Q2.6-37.5 8.8-44.2Q15-51 24.3-51Q27-51 29.8-50.4L29.8-69.4Z", [25.4, -25.1, 8.9, 19.7]],
    e: [48.6, "M42.3-2.7Q36 1 26.1 1Q16.2 1 9.4-5.7Q2.6-12.5 2.6-24.4Q2.6-36.4 9.2-43.7Q15.7-51 25.7-51Q35.7-51 41.2-45.9Q46.6-40.8 46.6-33.5Q46.6-17.3 28-17.3L21.1-17.3Q21.1-14.3 22.8-13.1Q24.4-12 27.6-12Q34.6-12 40.9-15.2Q41-15.3 41.8-13.8Q44.2-9.5 44.2-6.5Q44.2-3.6 42.3-2.7Z", [25.5, -32, 8.7, 7.6]],
    f: [37.5, "M8.4-36.7L3.5-36.7Q2-36.7 2-43.3Q2-50 3.5-50L8.4-50L8.4-52.2Q8.4-62.8 12.9-66.8Q17.3-70.9 25.3-70.9Q33.3-70.9 39.4-68Q40.2-67.7 40.2-65.8Q40.2-64 38.5-59.9Q36.8-55.8 35.6-55.2Q32.2-57.3 28.6-57.3Q24.7-57.3 24.7-52.1L24.7-50L33-50Q34.8-50 34.8-43.6Q34.8-36.6 32.5-36.6L26.1-36.6L26.1-1.2Q26.1 0 17.3 0Q8.4 0 8.4-1.2L8.4-36.7Z"],
    g: [51.6, "M22.9 0Q13.2 0 7.9-6.2Q2.6-12.5 2.6-24.7Q2.6-37 9.6-43.9Q16.5-50.9 28.1-50.9Q39.6-50.9 47.1-45.8L47.1 4Q47.1 11.4 41.1 15.4Q35.1 19.3 25.7 19.3Q16.3 19.3 8.9 16.9Q7.9 14.5 7.9 12.6Q7.9 6.2 10 3.2Q16.7 6.1 24.3 6.1Q29.8 6.1 29.8 2.2L29.8-0.8Q25.5 0 22.9 0Z", [25.3, -24.8, 9, 19.6]],
    h: [50.1, "M21.2-0.7Q21.2 0.2 12.9 0.2Q4.5 0.2 4.5-1.2L4.5-69.7Q4.5-70.4 7.6-70.7Q10.7-71 12.8-71Q21.2-71 21.2-69.2L21.2-49.2Q26.8-50.9 29.7-50.9Q37.3-50.9 41.7-46.8Q46.1-42.8 46.1-31.8L46.1-0.8Q46.1 0.1 38.3 0.1Q29.5-0.2 29.5-0.9L29.5-30.3Q29.5-35.2 26.3-35.2Q24.1-35.2 21.2-33.1L21.2-0.7Z"],
    i: [27.3, "M22.8-0.6Q22.8 0.2 13.7 0.2Q4.5 0.2 4.5-0.5L4.5-49.6Q4.5-50.3 13.7-50.3Q22.8-50.3 22.8-49.7L22.8-0.6ZM22.8-55.6Q22.8-54.9 13.7-54.9Q4.5-54.9 4.5-55.5L4.5-69.9Q4.5-70.9 13.7-70.9Q22.8-70.9 22.8-70.3L22.8-55.6Z"],
    j: [27.1, "M4.5-3.5L4.5-49.6Q4.5-50.2 13.6-50.2Q22.6-50.2 22.6-49.7L22.6 3.6Q22.6 11 16.5 15.4Q10.3 19.7 1.1 19.7Q-11.8 19.7-11.8 10.7Q-11.8 7.7-10.8 5.7Q-9.9 5.8-8.3 5.8Q-1 5.8 1.8 3.5Q4.5 1.2 4.5-3.5ZM4.5-55.5L4.5-69.9Q4.5-70.9 13.6-70.9Q22.6-70.9 22.6-70.3L22.6-55.6Q22.6-54.9 13.6-54.9Q4.5-54.9 4.5-55.5Z"],
    k: [53.1, "M4.5-69.2Q4.5-70.8 13.6-70.8Q22.1-70.5 22.1-69.5L22.1-31.1L32-49.4Q32.7-50.9 40.5-50.9Q48.3-50.9 50.5-49.9L37.5-28.7L52.5-0.6Q52.7-0.2 48.8 0.1Q44.8 0.3 42.2 0.3Q32.6 0.3 31.9-0.6L22-22.8L22-0.7Q22 0.6 13.3 0.6Q4.5 0.6 4.5-0.6L4.5-69.2Z"],
    l: [27.2, "M22.7-0.8Q22.7 0.1 12.5 0.1Q4.5 0 4.5-0.7L4.5-68.8Q4.5-70.3 14.2-70.3Q22.7-70 22.7-69.3L22.7-0.8Z"],
    m: [78.8, "M49.8-0.5Q49.8 0.2 41.3 0.2Q32.7 0.2 32.7-0.7L32.7-29.8Q32.7-34.8 29.4-34.8Q27.7-34.8 24.9-32.6L24.9-0.6Q24.9 0.4 16.4 0.4Q7.8 0.4 7.8-0.7L7.8-33.4L5.3-33.4Q2-33.4 2-40.3Q2-43.4 3.2-46.6Q4.8-51 8.4-51Q12-51 15.4-49.1Q18.7-47.2 19.4-45.5Q25.6-51 33.2-51Q40.7-51 45.3-46.3Q50.7-51 58.3-51Q74.8-51 74.8-30.9L74.8-0.5Q74.8 0.2 66.3 0.2Q57.7 0.2 57.7-0.7L57.7-29.8Q57.7-34.8 54.4-34.8Q52.6-34.8 49.8-32.6L49.8-0.5Z"],
    n: [55.1, "M25.4-0.6Q25.4 0.1 18.2 0.1Q8.2-0.2 8.2-1L8.2-33.4L5.6-33.4Q3-33.4 2.2-37.8Q2-39.1 2-40.4Q2-43.5 3.2-46.6Q5-51 8.8-51Q12.6-51 15.6-49.2Q18.6-47.4 19.6-45.6Q25.9-51 34.6-51Q43.3-51 47.2-46.3Q51.1-41.6 51.1-30.9L51.1-0.9Q51.1 0.3 42.6 0.3Q34 0.3 34-0.9L34-29.8Q34-34.8 30.5-34.8Q29.5-34.8 27.7-33.9Q25.9-33.1 25.4-32.7L25.4-0.6Z"],
    o: [51.3, "M15.1 1Q2.6-12.8 2.6-25Q2.6-37.2 8.9-44.1Q15.1-51 25.7-51Q36.3-51 42.5-44.1Q48.7-37.2 48.7-25Q48.7-12.8 42.5-5.9Q36.3 1 25.7 1Q15.1 1 8.9-5.9Z", [25.8, -25.1, 11.3, 18.4]],
    p: [55.5, "M26 18.2Q26 18.9 17.5 18.9Q8.9 18.9 8.9 18.2L8.9-33.3L5.5-33.3Q3.1-33.3 2.2-37.7Q1.9-39.1 1.9-41.3Q1.9-43.5 3.3-46.5Q5.3-50.9 9.7-50.9Q12.6-50.9 15.1-49.5Q17.5-48.2 18.5-47Q19.4-45.9 19.4-45.7Q26.1-50.9 33.9-50.9Q41.7-50.9 47.3-44.8Q52.9-38.8 52.9-26.1Q52.9-13.5 47.3-6.5Q41.7 0.4 33.1 0.4Q29.2 0.4 26 0L26 18.2Z", [31.1, -23.9, 8.5, 19]],
    q: [51.1, "M22.6 0.4Q13.4 0.4 8-6.7Q2.6-13.8 2.6-25.7Q2.6-37.6 9.2-44.3Q15.8-51 27.3-51Q38.8-51 46.6-45.7L46.6 18Q46.6 19.3 38 19.3Q29.4 19.3 29.4 18L29.4-0.4Q25.4 0.4 22.6 0.4Z", [25, -25, 8.9, 19.5]],
    r: [39.6, "M26.4-0.1Q26.4 0.6 17.3 0.6Q8.2 0.4 8.2-0.2L8.2-33.4L5.5-33.4Q3.9-33.4 3-35.3Q2-37.3 2-40.2Q2-51 8.4-51Q12.9-51 15.9-48.2Q18.9-45.5 18.9-42Q21-46.1 24.6-48.5Q28.1-51 31.8-51Q37.6-51 38.8-48Q39.1-47.2 39.1-45.6Q39.1-44.1 38.2-40.1Q37.2-36.1 36.2-34.3Q35.2-32.5 35-32.5Q34.8-32.5 33.2-33.2Q31.5-34 30.2-34Q26.4-34 26.4-28L26.4-0.1Z"],
    s: [45, "M6.6-18Q14.7-13.1 19.4-13.1Q22.4-13.1 22.4-15.2Q22.4-16.7 17.2-19.1Q4.7-24.2 4.7-35.8Q4.7-43.2 10.1-47.1Q15.5-51 23.1-51Q30.6-51 35.9-49.4Q41.1-47.8 41.1-45.2Q41.1-43 39-39.4Q36.8-35.8 36-35.5Q31.7-37.9 26.7-37.9Q24-37.9 24-36Q24-34.8 25.1-33.9Q26.1-33.1 28.9-31.8Q31.7-30.6 33.6-29.6Q35.4-28.6 37.7-26.8Q42.5-23 42.5-16.9Q42.5-8.9 37.2-3.9Q31.9 1 21.2 1Q14.1 1 8.3-1.4Q2.5-3.8 2.5-8Q2.5-10.8 3.9-13.9Q5.2-17 6.6-18Z"],
    t: [36.8, "M27.5-0.6Q27.5 0.6 19.1 0.6Q9.1 0.2 9.1-0.7L9.1-36.1L4-36.1Q2-36.1 2-43Q2-44.8 2.4-47.4Q2.7-50 3.8-50L9.1-50L9.1-58.8Q9.1-60.8 17.6-60.8Q26-60.8 26-59.2L26-52.8L26.1-50L34.6-50Q36.3-50 36.3-43Q36.3-36 34.6-36L27.5-36L27.5-0.6Z"],
    u: [54.4, "M4-49.4Q4-50.5 12.6-50.5Q21.2-50.5 21.2-49.4L21.2-20.2Q21.2-15.2 24.4-15.2Q26.8-15.2 29.8-17.3L29.8-49.4Q29.8-50.4 38.3-50.4Q46.8-50.4 46.8-49.4L46.8-16.6L49.4-16.6Q52.8-16.6 52.8-10.1Q52.8-6.8 51.4-3.4Q49.4 1 46 1Q39.3 1 36.1-4.5L36-4.4Q29.9 1 22.9 1Q13.2 1 8.6-3.8Q4-8.7 4-19.9L4-49.4Z"],
    v: [52.1, "M0.6-49.7Q0.3-50.5 10-50.5Q19.6-50.5 19.6-50L26.8-16L32.2-49.5Q32.5-50.4 42.1-50.4Q51.8-50.4 51.5-49.6L37.4-0.7Q36.7 0.3 25.5 0.3Q14.3 0.3 13.5-1.2L0.6-49.7Z"],
    w: [75.2, "M56.4-49.5Q56.4-50.4 61.9-50.4Q74.3-50.4 74.1-49.6L64.3-1Q64 0.6 53.2 0.6Q42.4 0.6 42.1-1L38-23.4L32.9-1Q32.6 0.5 21.5 0.5Q10.3 0.5 10-1.3L1.1-50Q0.8-50.6 9.7-50.6Q18.5-50.5 18.5-50.2L23.1-16.4L31.4-49.8Q31.6-50.4 38-50.4Q44.4-50.4 44.6-49.8L52.8-16.8L56.4-49.5Z"],
    x: [55.7, "M34.5-49.7Q34.9-50.5 39.5-50.5Q54.5-50.5 54.1-49.4L41.9-24.1Q54.2-1.1 54.2-1.1Q54.2-0.5 48.2-0.1Q42.2 0.3 39.7 0.3Q33.4 0.3 33-1L27.6-17.7L21.4-0.3Q21.2 0.4 15.7 0.4Q10.2 0.4 5.9 0Q1.6-0.4 2-1L13.3-24Q1.5-48.7 1.5-48.8Q1.5-49.4 4.6-49.9Q7.6-50.4 11.5-50.4Q15.3-50.4 18.8-50Q22.3-49.7 22.7-49.1L28-32.9L34.5-49.7Z"],
    y: [53.7, "M1-49.5Q1-50.6 10.2-50.6Q19.3-50.6 19.6-49.6L26.8-26L33.7-49.8Q34.1-50.6 39.9-50.6Q53.2-50.6 52.6-49.3L29.1 17.6Q29 18.2 23.7 18.2Q18.3 18.2 13.7 17.9Q9.1 17.5 9.3 17L18-4L1-49.5Z"],
    z: [45.4, "M4.3-34Q3.6-34 3.6-38.3Q3.6-50 5.5-50L37.4-50Q38.1-50 40.5-45.6Q42.9-41.2 42.9-40.6Q42.9-40.1 42.8-40L23.4-15.6L40.8-16.8Q42.4-16.8 42.4-9.7Q42.4-7 41.9-3.5Q41.4 0 40.2 0L8.2 0Q6.7 0 4.6-5Q2.5-10 2.5-11Q2.5-12.1 2.7-12.3L21.8-34.6L4.3-34Z"],
    "&": [66.7, "M34.9-48.9L35-49.9Q35-52.4 33.4-53.9Q31.7-55.4 29.3-55.4Q26.9-55.4 25.3-53.8Q23.7-52.2 23.7-49.4Q23.7-41.8 34.4-41.8Q36.8-41.8 39.8-42.2Q59.5-44.7 59.7-44.7Q62.5-44.7 62.5-39Q62.5-34.4 60.6-29.9L50.4-28.7Q53-22.4 53-17.3Q53-9.4 47-4.2Q40.9 1 29.4 1Q17.8 1 11.1-4.6Q4.4-10.3 4.4-19.1Q4.4-28 12.9-34.3Q6.6-41.3 6.6-50.5Q6.6-59.7 13-65.3Q19.4-71 29.6-71Q39.8-71 45.8-66Q51.7-61 51.7-52.5Q51.7-50.8 48.5-49.2Q45.2-47.6 40.7-47.6Q36.2-47.6 34.9-48.9Z", [29.6, -22, 13.6, 13]],
    "'": [30.1, "M11.8-42.6Q9-43.4 9-45.2L7-66.3Q7-68.1 10.8-68.9Q12.7-69.3 14.6-69.3Q16.5-69.3 18.4-68.9Q22.3-68.1 22.3-66.3L20.3-45.2Q20.3-43.4 17.4-42.6Q16-42.2 14.6-42.2Q13.2-42.2 11.8-42.6Z"],
  };
  return { mount, show, hide, TITLE, darker, art: { tail, body, collar, head, ears, look, hat, charm, wandArm, wavePaw, SPRITE, letter, pupil, snout, cap, cave, layout, LETTERS }, sticker, sheet, grain, fade, glow };
})();
