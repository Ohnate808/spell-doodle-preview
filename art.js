"use strict";
// The drawing kit: paper shapes, light, faces, icons, badges and the hero.
// The creatures live in creatures.js, which is loaded right after this file.
//
// A picture is a list of paper shapes:
//   d: SVG path, f: fill, s: outline colour, w: outline width, m: position matrix, k: dash pattern,
//   i: pieces drawn inside this shape and clipped to it (shading, spots, patches).
// A fill can be a colour or a soft gradient made with lin() or rad().
// The same lists make inline SVG (menus) and canvas pictures (the board).
const Art = (function () {
  const INK = "#2e1a17", PAPER = "#fffdf7";
  const SPELLS = {
    fire: { name: "Fire", color: "#ff6a2b", dark: "#c13a10", light: "#ffd65c", slice: "#f2605a" },
    water: { name: "Water", color: "#3a9df5", dark: "#1a62b8", light: "#d2f1ff", slice: "#4aa5f7" },
    wind: { name: "Wind", color: "#5ed9a8", dark: "#1d8c66", light: "#f0fff8", slice: "#6fd9ae" },
    steam: { name: "Steam", color: "#c9b8f2", dark: "#7d68b5", light: "#fbf8ff" },
    firestorm: { name: "Firestorm", color: "#ee3fa6", dark: "#9b1766", light: "#ffcf4d" },
    ice: { name: "Ice", color: "#7fe3f5", dark: "#2192b0", light: "#ffffff" },
  };

  // ---------- colour ----------
  const rgb = (c) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16));
  // Mixes two #rrggbb colours: 0 is the first, 1 is the second.
  const mix = (a, b, t) => {
    const p = rgb(a), q = rgb(b);
    return "#" + p.map((v, k) => Math.round(v + (q[k] - v) * t).toString(16).padStart(2, "0")).join("");
  };
  const lighter = (c, t) => mix(c, "#fff6d8", t);   // towards sunlight
  const darker = (c, t) => mix(c, "#3a1440", t);    // towards a warm plum shadow
  // Soft fills. Points are measured in the shape's own units. Then come pairs of: place (0 to 1), colour.
  const lin = (x1, y1, x2, y2, ...stops) => ({ g: [x1, y1, x2, y2], c: stops });
  const rad = (x, y, r, ...stops) => ({ g: [x, y, r], c: stops });

  // ---------- shape helpers ----------
  const S = (d, f, w, i) => ({ d, f, w: w === undefined ? 3.4 : w, s: INK, i });  // outlined paper
  const P = (d, f) => ({ d, f });                                                 // flat patch
  const L = (d, w, s) => ({ d, w: w || 2.6, s: s || INK });                       // line
  const E = (x, y, rx, ry) => {
    ry = ry || rx;
    return `M${n1(x - rx)} ${n1(y)}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
  };
  const n1 = (v) => Math.round(v * 10) / 10;
  // A fluffy scalloped edge: leaves, moss, hair, clouds.
  function cloud(cx, cy, rx, ry, n, turn, deep) {
    const pt = (k) => {
      const a = (k / n) * Math.PI * 2 + (turn || 0);
      return [n1(cx + Math.cos(a) * rx), n1(cy + Math.sin(a) * ry)];
    };
    let d = "M" + pt(0).join(" "), prev = pt(0);
    for (let k = 1; k <= n; k++) {
      const p = pt(k), r = n1(Math.hypot(p[0] - prev[0], p[1] - prev[1]) * (deep || 0.54));
      d += `A${r} ${r} 0 0 1 ${p[0]} ${p[1]}`;
      prev = p;
    }
    return d + "Z";
  }
  // A smooth line through points. A point written [x, y, 1] is a sharp corner. closed: join the ends.
  function curve(pts, closed) {
    const n = pts.length, at = (k) => (closed ? pts[(k + n) % n] : pts[Math.max(0, Math.min(n - 1, k))]);
    let d = `M${n1(pts[0][0])} ${n1(pts[0][1])}`;
    for (let k = 0; k < (closed ? n : n - 1); k++) {
      const a = at(k - 1), b = at(k), c = at(k + 1), e = at(k + 2);
      const p = b[2] ? b : [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6];
      const q = c[2] ? c : [c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6];
      d += `C${n1(p[0])} ${n1(p[1])} ${n1(q[0])} ${n1(q[1])} ${n1(c[0])} ${n1(c[1])}`;
    }
    return d + (closed ? "Z" : "");
  }
  const blob = (pts) => curve(pts, true);
  // A polygon with softly rounded corners: rocks, bricks, crystals.
  function poly(pts, r) {
    const n = pts.length;
    if (!r) return "M" + pts.map((p) => p.join(" ")).join("L") + "Z";
    let d = "";
    for (let k = 0; k < n; k++) {
      const b = pts[k], toward = (a) => {
        const len = Math.hypot(a[0] - b[0], a[1] - b[1]), t = Math.min(0.45, r / len);
        return `${n1(b[0] + (a[0] - b[0]) * t)} ${n1(b[1] + (a[1] - b[1]) * t)}`;
      };
      d += `${k ? "L" : "M"}${toward(pts[(k + n - 1) % n])}Q${b[0]} ${b[1]} ${toward(pts[(k + 1) % n])}`;
    }
    return d + "Z";
  }
  const flipX = (pts) => pts.map((p) => [-p[0], p[1], p[2]]);

  const mul = (a, b) => [
    a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]].map((v) => Math.round(v * 1000) / 1000);
  // Moves, scales, turns (degrees) and mirrors a group of shapes.
  function put(shapes, x, y, scale, deg, flip) {
    const k = scale || 1, a = ((deg || 0) * Math.PI) / 180, c = Math.cos(a) * k, s = Math.sin(a) * k, g = flip ? -1 : 1;
    const m = [c * g, s * g, -s, c, x, y];
    return shapes.map((sh) => Object.assign({}, sh, { m: sh.m ? mul(m, sh.m) : m }));
  }

  // ---------- light ----------
  // The box around a path, close enough for placing light and shade.
  const STEP = { M: 2, L: 2, H: 1, V: 1, C: 6, Q: 4, S: 4, T: 2, A: 7, Z: 0 };
  const boxes = new Map();
  function boxOf(d) {
    let b = boxes.get(d);
    if (b) return b;
    const t = d.match(/[a-zA-Z]|-?\d*\.?\d+/g), xs = [], ys = [];
    let x = 0, y = 0, k = 0, cmd = "M";
    const see = (px, py) => { xs.push(px); ys.push(py); };
    while (k < t.length) {
      if (/[a-zA-Z]/.test(t[k])) cmd = t[k++];
      const C = cmd.toUpperCase(), n = STEP[C], v = t.slice(k, k + n).map(Number);
      const bx = cmd === C ? 0 : x, by = cmd === C ? 0 : y;
      k += n;
      if (!n) continue;
      if (C === "H") x = bx + v[0];
      else if (C === "V") y = by + v[0];
      else if (C === "A") {
        const nx = bx + v[5], ny = by + v[6], half = Math.min(1, Math.hypot(nx - x, ny - y) / 2 / v[0]);
        see((x + nx) / 2 - v[0] * half, (y + ny) / 2 - v[1] * half); see((x + nx) / 2 + v[0] * half, (y + ny) / 2 + v[1] * half);
        x = nx; y = ny;
      } else { for (let j = 0; j < n; j += 2) see(bx + v[j], by + v[j + 1]); x = bx + v[n - 2]; y = by + v[n - 1]; }
      see(x, y);
    }
    b = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    boxes.set(d, b);
    return b;
  }
  // A lit piece of paper. The sun is up on the left, so the fill fades from light to dark,
  // the lower right edge falls into shade and the upper left edge catches a thin bright rim.
  // o.deep: how strong the shade is, o.rim: how bright the rim is, o.top / o.low: own end colours.
  function lit(d, color, w, inside, o) {
    o = o || {}; w = w === undefined ? 3.2 : w;
    const b = boxOf(d), size = Math.min(b.w, b.h), k = Math.max(1, Math.min(3.4, size * 0.09)) * (o.deep || 1);
    const tone = darker(color, 0.5), edge = w * 0.36 + 0.8;
    const band = (q, col, wide) => ({ d, s: col, w: wide, m: [1, 0, 0, 1, q, q * 1.1] });
    return S(d, lin(b.x + b.w * 0.25, b.y, b.x + b.w * 0.75, b.y + b.h,
      0, o.top || lighter(color, 0.3), 0.5, color, 1, o.low || darker(color, 0.1)), w, [
      ...(inside || []),
      band(-k, tone + "2e", k * 3), band(-k * 0.62, tone + "3a", k * 2),
      ...(o.rim === 0 ? [] : [band(edge, `rgba(255,250,228,${o.rim || 0.55})`, Math.min(1.7, 0.7 + size * 0.03))]),
    ]);
  }
  // A soft shadow that one layer of paper drops on the layer below it. Put it in the lower shape's list.
  const cast = (d, x, y, a) => ({ d, f: `rgba(58,20,50,${a || 0.22})`, m: [1, 0, 0, 1, x || 0, y || 3] });
  // A round-ended arm, leg or twig.
  const limb = (d, w, color, ink) => [L(d, w + (ink || 5.8)), L(d, w, color),
    { d, s: lighter(color, 0.45) + "b0", w: w * 0.3, m: [1, 0, 0, 1, -w * 0.16, -w * 0.2] }];
  // The same, but its lower end melts into a body drawn between its two halves.
  const joined = (d, w, color, body, ink) => { const q = limb(d, w, color, ink); return [q[0], ...body, q[1], q[2]]; };

  // ---------- faces ----------
  // Moods: open, joy, hurt (big hit), meh (unimpressed), attack
  // side: which way the eyes look, from -1 (left) to 1 (right)
  function eyes(mood, x1, x2, y, r, side) {
    r = r || 3.3;
    const out = [], look = (side || 0) * r * 0.25;
    for (const [x, s] of [[x1, 1], [x2, -1]]) {
      if (mood === "joy") out.push(L(`M${n1(x - r * 1.15)} ${n1(y + r * 0.55)}Q${x} ${n1(y - r * 1.75)} ${n1(x + r * 1.15)} ${n1(y + r * 0.55)}`, r * 0.8));
      else if (mood === "hurt") out.push(L(`M${n1(x - r * s)} ${n1(y - r)}l${n1(2 * r * s)} ${n1(r)}l${n1(-2 * r * s)} ${n1(r)}`, r * 0.76));
      else if (mood === "meh") {
        const top = n1(y - r * 0.15);
        out.push(P(`M${n1(x - r)} ${top}H${n1(x + r)}Q${n1(x + r)} ${n1(y + r * 1.35)} ${x} ${n1(y + r * 1.35)}Q${n1(x - r)} ${n1(y + r * 1.35)} ${n1(x - r)} ${top}Z`, INK),
          P(E(x - r * 0.35 + r * 0.9 * (side || 0.4), y + r * 0.35, r * 0.3), "#fff"), L(`M${n1(x - r * 1.45)} ${top}H${n1(x + r * 1.45)}`, r * 0.7));
      } else {
        out.push(P(E(x, y, r, r * 1.32), INK),
          P(E(x + look, y + r * 0.72, r * 0.6, r * 0.42), "#8a5140"),
          P(E(x - r * 0.28 + look, y - r * 0.52, r * 0.42, r * 0.48), "#fff"), P(E(x + r * 0.36 + look, y + r * 0.28, r * 0.2), "#fff"));
        if (mood === "attack") out.push(L(`M${n1(x - r * 1.6 * s)} ${n1(y - r * 2.3)}L${n1(x + r * 1.2 * s)} ${n1(y - r * 1.25)}`, r * 0.95));
      }
    }
    return out;
  }
  function mouth(mood, x, y, k) {
    k = k || 1;
    if (mood === "meh") return [L(`M${n1(x - 3.4 * k)} ${n1(y + 3 * k)}Q${x} ${n1(y + 1.6 * k)} ${n1(x + 3.4 * k)} ${n1(y + 2.4 * k)}`, 2.3)];
    if (mood === "hurt") return [S(E(x, y + 3 * k, 3.4 * k, 4 * k), "#8f2436", 2, [P(E(x, y + 6 * k, 2.6 * k, 2 * k), "#ff8f96")])];
    const big = mood === "joy" ? 1.15 : 1, w = 5 * k * big, h = 7.6 * k * big;
    return [S(`M${n1(x - w)} ${y}Q${x} ${n1(y + 1.3 * k)} ${n1(x + w)} ${y}Q${n1(x + w * 0.95)} ${n1(y + h)} ${x} ${n1(y + h)}Q${n1(x - w * 0.95)} ${n1(y + h)} ${n1(x - w)} ${y}Z`, "#8f2436", 2.1, [
      ...(mood === "attack" ? [P(`M${n1(x - w)} ${n1(y - 1)}H${n1(x + w)}V${n1(y + 2.6 * k)}H${n1(x - w)}Z`, "#fff")] : []),
      P(E(x, y + h, w * 0.78, h * 0.5), "#ff8f96"), P(E(x - w * 0.2, y + h * 0.72, w * 0.26, h * 0.1), "#ffc4c4")])];
  }
  const cheeks = (x1, x2, y, k) => {
    k = k || 1;
    return [x1, x2].flatMap((x) => [P(E(x, y, 4.3 * k, 3 * k), "#ff8c93"), P(E(x - 1.1 * k, y - 0.8 * k, 1.5 * k, 0.8 * k), "#ffc3c0")]);
  };
  // Small plasters that show a creature has taken a hit.
  const plaster = (x, y, deg, k) => put([
    S("M-7 -2.8H7Q9.5 -2.8 9.5 0Q9.5 2.8 7 2.8H-7Q-9.5 2.8 -9.5 0Q-9.5 -2.8 -7 -2.8Z", "#f7d3a6", 2, [P("M-3.4 -4H3.4V4H-3.4Z", "#e9b783")]),
    P(E(-1.2, -0.9, 0.6) + E(1.2, -0.9, 0.6) + E(-1.2, 1, 0.6) + E(1.2, 1, 0.6), "#b87a4b")], x, y, k || 1, deg);

  // ---------- props ----------
  const petals = [0, 72, 144, 216, 288].map((a) => {
    const r = (a * Math.PI) / 180; return E(n1(Math.sin(r) * 5.4), n1(-Math.cos(r) * 5.4), 4.4);
  }).join("");
  const daisy = (x, y, k) => put([
    S(petals, PAPER, 4.6), P(petals, rad(0, 0, 11, 0, "#efe2d2", 0.45, "#fffdf7", 1, "#ffffff")),
    P(E(0, 0, 3.7), "#f2a91f"), P(E(-0.4, -0.5, 2.9), "#ffd23d")], x, y, k || 1);
  const star5 = (r, q) => "M" + Array.from({ length: 10 }, (_, k) => {
    const a = (k * Math.PI) / 5 - Math.PI / 2, d = k % 2 ? r * (q || 0.52) : r;
    return `${n1(Math.cos(a) * d)} ${n1(Math.sin(a) * d)}`;
  }).join("L") + "Z";
  // A plump star with rounded points.
  const star = (r, q) => poly(Array.from({ length: 10 }, (_, k) => {
    const a = (k * Math.PI) / 5 - Math.PI / 2, d = k % 2 ? r * (q || 0.56) : r;
    return [n1(Math.cos(a) * d), n1(Math.sin(a) * d)];
  }), r * 0.26);
  const goldStar = (r, w, color, dark) => [lit(star(r), color || "#ffd03a", w || 3, [
    P(`M0 ${-r}V${r}H${r}V${-r}Z`, (dark || "#f0a51c") + "66")], { rim: 0.8 }), P(E(-r * 0.24, -r * 0.3, r * 0.2, r * 0.13), "#ffffffd0")];
  const acornCap = (w, h) => lit(`M${-w} 0C${-w - 1} ${-h * 1.25} ${w + 1} ${-h * 1.25} ${w} 0Q0 ${h * 0.42} ${-w} 0Z`, "#a8623a", 3, [
    L(`M${-w * 0.8} ${-h * 0.34}q${w * 0.2} ${h * 0.3} ${w * 0.4} 0t${w * 0.4} 0t${w * 0.4} 0t${w * 0.4} 0M${-w * 0.6} ${-h * 0.68}q${w * 0.2} ${h * 0.26} ${w * 0.4} 0t${w * 0.4} 0t${w * 0.4} 0`, 1.5, "#7c4225")]);
  const MOON = "M4 -13C-8 -8 -10 8 3 13C11 16 18 10 19 4C10 9 -2 1 4 -13Z";   // a crescent, open to the upper right

  // ---------- the hero: a fluffy black and white pup in a wizard hat ----------
  const FUR = "#453530", CURL = "#1c0c08", WHITE = "#fef5e7", ROBE = "#9366cb", HAT = "#a678dc", MINT = "#97dfb4", GOLD = "#ffd23d", PAD = "#fb9385";
  const fur = (d, w, inside) => lit(d, FUR, w || 3.4, inside, { low: "#34261f", rim: 0.24, deep: 0.7 });
  const white = (d, w, inside) => lit(d, WHITE, w || 3.4, inside, { low: "#ecd6c3", rim: 0.9 });
  // Big soft lobes from point to point. side 0 bulges to the right of the direction of travel, 1 to the left.
  const lobes = (pts, side, deep) => `M${pts[0][0]} ${pts[0][1]}` + pts.slice(1).map((p, k) => {
    const r = n1(Math.hypot(p[0] - pts[k][0], p[1] - pts[k][1]) * (deep || 0.56));
    return `A${r} ${r} 0 0 ${side} ${n1(p[0])} ${n1(p[1])}`;
  }).join("");
  const wave = (x, y, n, step, w) => {
    const d = `M${x} ${y}q${step / 2} ${-step * 0.62} ${step} 0` + `t${step} 0`.repeat(n);
    return [L(d, (w || 4.6) + 1.8, "#c98a1e"), L(d, w || 4.6, GOLD), { d, s: "#fff0a8", w: 1.3, m: [1, 0, 0, 1, -0.3, -1] }];
  };
  const stitch = (d) => ({ d, s: "#fffdf7c0", w: 1.5, k: [3, 3.4] });
  const wandStar = (element) => {
    const c = SPELLS[element];
    return goldStar(14, 3.4, c && c.color, c && c.dark);
  };
  // The star wand, held at (0, 0), star up.
  const wand = (element, x, y, deg, k) => put([...limb("M0 14V-26", 4.6, "#b06f3f"), L("M-1.5 -8L1.5 -9M-1.5 -14L1.5 -15", 2, "#ffe09a"), ...put(wandStar(element), 0, -36, 1, 6)], x || 0, y || 0, k || 1, deg);

  // The hat, sitting on a head: the middle of the brim is at (0, 0), the top is about 62 units higher.
  function pupHat() {
    return [
      L("M53 -20V-10", 2.4), ...put(goldStar(6.4, 2.6), 53, -4, 1, 10),
      lit(blob([[-29, -8, 1], [-26, -26], [-17, -46], [0, -59], [19, -58], [34, -46], [45, -31], [55, -27], [57, -18], [47, -14], [36, -20], [28, -28], [29, -8, 1], [0, -2]]), HAT, 3.6, [
        P("M13 -64C15 -44 22 -24 16 2H66V-64Z", "#8a59c0"), P(blob([[-19, -38], [-8, -50], [5, -55], [-4, -45], [-15, -32]]), "#c6a0ec"),
        L("M22 -30C18 -35 17 -41 19 -46M8 -16C6 -21 6 -25 8 -29", 2.3, "#6b3f9e"), P(E(50, -23, 3.4, 2.6), "#c6a0ec")]),
      lit("M-29 -21C-13 -12 13 -12 28 -22L30 -7C13 2 -13 2 -30 -7Z", MINT, 3.2, [stitch("M-28 -17C-13 -8 13 -8 29 -18"), stitch("M-29 -10.5C-13 -2 13 -2 30 -11")]),
      lit("M-49 4C-52 -7 -40 -13 -30 -11C-13 -2 13 -2 30 -11C40 -13 52 -7 49 4C45 11 36 8 26 5C12 1 -12 1 -26 5C-36 8 -45 11 -49 4Z", HAT, 3.6, [
        P("M18 -14L14 12H60V-14Z", "#8a59c088"), stitch("M-44 3C-33 0 -17 -4 0 -4C17 -4 33 0 44 3")]),
      ...put([lit(MOON, GOLD, 3, [P("M-8 4C0 16 14 14 22 4V20H-8Z", "#f0a51c70")], { rim: 0.9 }), P(E(-2.6, -2, 1.4, 3), "#fffbe0")], -9, -33, 0.84),
    ];
  }
  // One curly ear. s: -1 for the left of the picture, 1 for the right. lift: degrees it is raised.
  function pupEar(s, lift, x) {
    const at = (list) => list.map(([a, b]) => [a * -s, b]), q = (d) => d.replace(/#(-?[\d.]+)/g, (_, v) => n1(v * -s));
    const d = lobes(at([[-18, -32], [-36, -31], [-51, -19], [-58, -1], [-55, 18], [-42, 31], [-27, 29]]), s < 0 ? 0 : 1, 0.55) + q("C#-22 23 #-27 17 #-30 8C#-33 -4 #-25 -14 #-18 -32Z");
    const ear = [fur(d, 3.5, [P(q("M#-64 -2C#-54 -26 #-38 -34 #-20 -32C#-34 -26 #-46 -14 #-49 0Z"), "#5d4942"),
      L(q("M#-42 -3C#-50 0 #-51 11 #-42 14M#-32 -18C#-37 -12 #-38 -6 #-36 -1M#-39 23C#-35 25 #-32 22 #-32 19"), 2.9, CURL)])];
    return lift ? put(put(ear, s * -22, 26), s * 22 + (x || 0), -26, 0.86, -s * lift) : put(ear, x || 0, 0);
  }
  // The whole head around (0, 0), the point between the eyes. Chin at y = 30, brim at y = -20.
  // mood: open, joy (big open mouth), wink, think, bite (holding something), sleep
  // o.hat: false leaves the hat off. o.turn: 0 faces us, 1 looks to the right. o.up: degrees the right ear is raised.
  function pupHead(mood, o) {
    o = o || {};
    const t = o.turn || 0, dx = 7 * t, look = mood === "think" ? [1.3, -2.2] : [t * 0.8, 0];
    const eye = (x, s) => {
      if (mood === "sleep" || (mood === "wink" && s > 0)) return [L(`M${x - 6} 2.5Q${x} ${mood === "sleep" ? 9 : -7.5} ${x + 6} 2.5`, 3.8, "#180904")];
      const [lx, ly] = look, rx = 5.7 - (s > 0 ? t : 0);
      return [P(E(x, 0, rx, 7.8), "#180904"), P(E(x + lx * 0.4, 4 + ly * 0.4, rx * 0.62, 2.4), "#7a4a3a"),
        P(E(x - 1.7 + lx, -3.3 + ly, 2, 2.7), "#fff"), P(E(x + 2 + lx, 2.8 + ly, 1.1), "#fff")];
    };
    const smile = "M-9 10.5C-8 14.5 -3 15 0 11.5C3 15 8 14.5 9 10.5", big = mood === "joy" ? 1.22 : 1;
    const jaw = (h) => `M-6 13.5C-5.5 ${13 + h * 0.75} -3.5 ${13 + h} 0 ${13 + h}C3.5 ${13 + h} 5.5 ${13 + h * 0.75} 6 13.5C4 14 1.5 13.3 0 11.5C-1.5 13.3 -4 14 -6 13.5Z`;
    const snout = [
      ...(mood === "think" || mood === "sleep" || mood === "bite" ? [] : [S(jaw(10.5 * big), "#c93f4e", 2.7, [P(E(0, 13 + 10.5 * big, 5.2, 6 * big), "#ff9a94")])]),
      L(mood === "think" ? "M-6 13.5C-4 15.5 -1 15 0 12C1.5 14.5 5 14 6.5 11.5" : smile, 2.8),
      lit("M-5 4.8C-5 2 -2.5 1.5 0 1.5C2.5 1.5 5 2 5 4.8C5 7.8 2.5 9.4 0 9.4C-2.5 9.4 -5 7.8 -5 4.8Z", "#33262b", 1.6, [P(E(-1.4, 3.4, 1.9, 1.1), "#ffffffd0")], { rim: 0 })];
    const patch = "M-46 -44H-12C-13 -39 -16 -35 -21 -32C-17 -32 -15 -31 -14 -30C-15 -26 -18 -24 -21 -23C-16 -23 -13 -21 -12 -18C-13 -16 -14 -15 -16 -14C-9 -12.5 -6 -6 -7 0C-8 6 -13 9.5 -19 9.5C-26 9.5 -31 12 -34 17L-60 20Z";
    const face = lit("M-31 4C-34 -14 -27 -37 0 -37C27 -37 34 -14 31 4C34 8 35 14 32 19C28 26 18 28 11 28Q8 31 4 29.5Q0 32 -4 29.5Q-8 31 -11 28C-18 28 -28 26 -32 19C-35 14 -34 8 -31 4Z", WHITE, 3.4, [
      ...put([P(patch, "#4f3e38"), P("M-46 -44H-12C-13 -39 -16 -35 -21 -32L-40 -8Z", "#453530")], dx, 0),
      ...put([P(patch, "#483732")], dx, 0, 1, 0, true),
      ...(o.hat === false ? [] : [cast("M-60 -50H60V-16C30 -12 -30 -12 -60 -16Z", 0, 4, 0.3)])], { low: "#ecd6c3", rim: 0.7 });
    return [
      face,
      ...put([...eye(-14.5, -1), ...eye(14.5 - 2.5 * t, 1),
        ...[[-23.5 + 2 * t, 13], [23.5 - 4.5 * t, 13]].flatMap(([x, y]) => [P(E(x, y, 5.6 - (x > 0 ? t : 0), 3.9), "#ff9c9c"), P(E(x - 1.6, y - 1.1, 1.9, 1), "#ffd0cc")]),
        ...(mood === "think" ? [L("M9 -12.5Q14 -16 19 -13", 2.6, WHITE), L("M-19 -10.5Q-14 -12.5 -9.5 -11", 2.6, WHITE)] : [])], dx, 0),
      ...put(snout, dx, 0),
      ...pupEar(1, o.up, -5 * t), ...pupEar(-1, 0, 3 * t),
      ...(o.hat === false ? [fur(lobes([[-33, -26], [-24, -38], [-9, -44], [8, -44], [24, -38], [33, -26]], 1) + "C24 -31 12 -33 8 -33H-8C-12 -33 -24 -31 -33 -26Z", 3.4, [P("M-14 -50H12C9 -44 12 -40 15 -36L10 -30H-10L-16 -36C-12 -40 -11 -44 -14 -50Z", WHITE)])]
        : put(pupHat(), 0, -20, 1, o.tip === undefined ? -3 : o.tip)),
    ];
  }
  const both = (shapes) => [...shapes, ...put(shapes, 0, 0, 1, 0, true)];
  // A raised front leg, shoulder at (0, 0), showing its pink pads.
  const pupPaw = (x, y, deg, k) => put([white("M-8.5 3C-9 -7 -10.5 -14 -10.5 -21C-10.5 -30 -5 -34 0 -34C5 -34 10.5 -30 10.5 -21C10.5 -14 9 -7 8.5 3Z", 3.4),
    P(E(0, -19, 5, 4.2), PAD), P(E(-5.8, -25.4, 2.1, 2.6) + E(0, -28.2, 2.2, 2.7) + E(5.8, -25.4, 2.1, 2.6), PAD), P(E(-1.4, -20.4, 1.8, 1), "#ffd0cc")], x, y, k || 1, deg);
  // The fluffy tail. It is held at (0, 0) and curls up and to the left.
  const pupTail = () => [white(lobes([[2, 6], [-13, 10], [-25, 3], [-31, -10], [-28, -25], [-15, -32], [-3, -26], [3, -14]], 1) + "C6 -8 8 0 2 6Z", 3.4, [
    P("M8 10L-8 14C-12 9 -11 6 -7 5C-12 2 -12 -3 -7 -5C-8 -9 -4 -13 0 -11L8 -14Z", FUR), L("M-20 -17C-15 -20 -12 -16 -14 -12", 2.4, "#d9bfab")])];
  const collar = (x, y, k) => put([lit("M-19 -4C-9 2 9 2 19 -4C21 -1 21 3 19 5C9 11 -9 11 -19 5C-21 3 -21 -1 -19 -4Z", MINT, 3.1, []), ...put(goldStar(8.6, 2.8), 0, 9)], x, y, k || 1);
  // A front leg with a ragged top, so it melts into the dark fur above it.
  const leg = (x) => put([white("M-8.5 -28L-5 -24L-2.5 -28L0.5 -24L3.5 -28L6 -25L8.5 -28C9 -14 11 -7 10 -2.5C8 2 -8 2 -10 -2.5C-11 -7 -9 -14 -8.5 -28Z", 0),
    L("M-8.5 -27C-9 -14 -11 -7 -10 -2.5C-8 2 8 2 10 -2.5C11 -7 9 -14 8.5 -27M-3 -5.5V0M3.2 -5.5V0", 3)], x, 0);
  const ruff = "M-19 -50H19C21 -43 20 -38 17 -33C15 -34 13 -34 12 -35C12 -29 9 -25 6 -22C4 -23 3 -24 2.5 -26C1.5 -21 -1 -17 -3 -15C-6 -18 -7 -22 -7 -25C-9 -24 -12 -25 -14 -27C-13 -30 -13 -32 -14 -34C-17 -34 -20 -37 -19 -50Z";

  // Seen from the front or the side (origin = the ground between the feet, about 170 units tall with the hat).
  // pose: wave (sits and waves, tail holds the wand), cheer (jumps), think (tilts), walk (trots with the wand
  // carried like a stick), sleep
  function mageFront(pose, element) {
    const cape = (d, more) => lit(d, ROBE, 3.5, more);
    const toes = "M-3.2 -5.5V-0.5M3.2 -5.5V-0.5";
    // two folds of the cape over the shoulders, tied with the star collar
    const tie = (x, y, k) => put([...both([cape("M-4 3C-10 0 -16 -1 -21 0C-29 5 -33 12 -34 19C-28 23 -20 22 -14 18C-9 13 -6 9 -4 3Z", []),
      L("M-31.5 17.5C-26 20 -20 19 -15.5 15.5", 3.4, GOLD)]), ...collar(0, 0)], x, y, k || 1);
    if (pose === "sleep") {
      const paw = (x) => put([white("M-10 -6C-10 -13 10 -13 10 -6C11 1 8 2 0 2C-8 2 -11 1 -10 -6Z", 3.2, [L("M-3 -4V1M3 -4V1", 2.3)])], x, 0);
      return put([
        ...put(pupTail(), 50, -8, 1, 58),
        cape("M-30 -2C-34 -40 -8 -58 18 -56C46 -54 62 -30 57 -4C40 3 -20 3 -30 -2Z", [P("M34 -60C46 -40 48 -20 44 4H70V-60Z", "#7448a8"), L("M8 -50C18 -40 22 -20 20 0M30 -50C38 -38 42 -20 40 0", 2.2, "#6b419c"), ...wave(-40, -9, 9, 11)]),
        ...paw(-44), ...paw(-4), ...put(pupHead("sleep", { tip: 8 }), -24, -36, 1, -7),
      ], 4, 0, 0.9);
    }
    if (pose === "walk") {
      const back = "M-30 -24C-37 -19 -39 -15 -43 -9", front = "M20 -26C28 -23 33 -19 39 -15", step = (d, color) => [L(d, 21.5), L(d, 14.6, color)];
      return [
        ...put(pupTail(), -38, -38, 1, -12),
        ...step("M-22 -24C-20 -16 -16 -12 -12 -9", "#dcc5b4"), ...step("M14 -24C14 -16 10 -11 5 -8", "#dcc5b4"), ...step(back, WHITE), ...step(front, WHITE),
        fur("M-42 -30C-44 -48 -28 -56 -8 -56C14 -56 30 -48 30 -32C30 -20 18 -15 -6 -15C-28 -15 -41 -18 -42 -30Z", 3.4, [P("M2 -60H40V-10H2C-2 -14 2 -18 -2 -21C4 -25 0 -30 4 -34C0 -40 2 -50 2 -60Z", WHITE), P("M-46 -18C-36 -24 -24 -18 -16 -22L-12 -8H-46Z", WHITE)]),
        L(back, 14.6, WHITE), L(front, 14.6, WHITE), L("M-47 -8L-44 -3.5M38 -11L41 -6.5", 2.4),
        cape("M10 -58C-14 -64 -42 -56 -56 -28C-53 -22 -47 -24 -44 -21C-40 -18 -35 -21 -31 -18C-27 -16 -21 -20 -17 -18C-8 -28 4 -40 16 -46Z", [P("M-60 -20L-16 -12L12 -40L8 -44C-14 -30 -34 -26 -58 -31Z", "#7448a8"), L("M-4 -56C-18 -48 -28 -38 -34 -22", 2.2, "#6b419c"), ...put(wave(-46, 0, 7, 9), 0, -28, 1, -8)]),
        ...put(pupHead("bite", { turn: 0.9, tip: -6 }), 4, -82, 1, -6), ...tie(17, -47, 0.8),
        ...put([...limb("M-17 0H20", 5, "#b06f3f"), L("M-6 -2L-5 2M0 -2L1 2", 2, "#ffe09a"), ...put(wandStar(element), 31, 0, 1, 96)], 13, -64, 1, -6),
        ...put([L("M-10 -4C-9 0.5 -4 0.8 0 -2.5C4 0.5 8 -0.5 9 -5", 2.8)], 12, -68),
      ];
    }
    if (pose === "cheer") return put([
      ...put(pupTail(), -24, -14, 0.98, 14),
      cape("M-16 -52C-34 -48 -52 -34 -60 -14C-54 -8 -46 -12 -40 -6C-32 -1 -24 -8 -14 -5H14C24 -8 32 -1 40 -6C46 -12 54 -8 60 -14C52 -34 34 -48 16 -52Z", [P("M26 -54C46 -40 52 -20 52 0H70V-54Z", "#7448a8"), L("M-26 -40C-36 -30 -42 -20 -44 -8M26 -40C36 -30 42 -20 44 -8", 2.2, "#6b419c"), ...put(wave(-42, 0, 4, 9), -20, -26, 1, -32), ...put(wave(-4, 0, 4, 9), 24, -40, 1, 32)]),
      ...[-1, 1].flatMap((s) => put([white("M-10 -14C-12 -4 -13 4 -9 8C-5 11 5 11 9 8C13 4 12 -4 10 -14Z", 3.4), P(E(0, 1.5, 4.6, 3.8), PAD), P(E(-5.2, -4.6, 1.9, 2.4) + E(0, -6.8, 2, 2.5) + E(5.2, -4.6, 1.9, 2.4), PAD)], s * 15, -4, 1, s * -16)),
      fur("M-18 -54C-24 -40 -27 -24 -23 -12C-16 -5 16 -5 23 -12C27 -24 24 -40 18 -54Z", 3.4, [P("M-19 -56H19C20 -40 17 -34 13 -30C15 -26 14 -22 11 -20C16 -16 17 -10 15 -2H-15C-17 -10 -16 -16 -11 -20C-14 -22 -15 -26 -13 -30C-17 -34 -20 -40 -19 -56Z", WHITE), L("M-6 -27L-3 -23L0 -27L3 -23L6 -27", 2.2, "#d9bfab")]),
      ...put(pupHead("joy", { tip: 4 }), 0, -80),
      ...wand(element, 50, -72, 24), ...pupPaw(-24, -38, -36, 1.16), ...pupPaw(24, -38, 36, 1.16), ...tie(0, -50),
    ], 0, -9);
    const think = pose === "think";
    return [
      ...wand(element, think ? -60 : -54, think ? -36 : -38, think ? -14 : -16), ...put(pupTail(), -26, -13, 1.04, 2),
      cape("M-16 -52C-32 -46 -42 -26 -46 -6C-38 1 -28 -3 -20 -1H20C28 -3 38 1 46 -6C42 -26 32 -46 16 -52Z", [P("M24 -54C40 -40 42 -20 40 2H56V-54Z", "#7448a8"), ...wave(-54, -11, 11, 9)]),
      ...both([fur("M-35 0C-37 -16 -28 -25 -19 -23C-10 -20 -9 -8 -10 0Z", 3.3, [L("M-28 -12C-26 -17 -22 -18 -18 -17", 2.4, CURL)]), white("M-35 -3C-36 -9 -16 -10 -14 -4C-13 1 -16 2 -24 2C-32 2 -34 1 -35 -3Z", 3.1, [L("M-28 -3V1", 2.2)])]),
      fur("M-18 -54C-22 -40 -22 -20 -19 -8H19C22 -20 22 -40 18 -54Z", 3.4, []),
      ...leg(-9.5), ...leg(9.5), P(ruff, WHITE), L("M-7 -25C-7 -22 -6 -18 -3 -15C-1 -17 1.5 -21 2.5 -26C3 -24 4 -23 6 -22", 2.2, "#d9bfab"),
      ...put(pupHead(think ? "think" : "wink", { up: think ? 78 : 0, tip: think ? -4 : -3 }), 0, -80, 1, think ? 9 : -4),
      ...(think ? [] : pupPaw(24, -36, 30, 1.14)), ...tie(0, -50),
      ...(think ? put([white("M-9 3C-10 -3 -8 -9 0 -9C8 -9 10 -3 9 3C8 9 -8 9 -9 3Z", 3.3, [L("M-3 -9.5V-4M3 -9.5V-4", 2.4)])], 18, -51, 1, -24) : []),
    ];
  }

  // Seen from behind: the player's own character (origin = top of the hat). The wand star is at (67, 41).
  // o.tail: false leaves the tail off, so it can be drawn and wagged on its own with mageTail.
  // mageTail.x, mageTail.y: where the tail is attached. Turn it around that point, on top of the mage.
  const mageTail = { x: 0, y: 143, shapes: put([white(lobes([[5, -9], [-6, -14], [-16, -20], [-22, -32], [-34, -40], [-48, -34], [-53, -20], [-46, -7], [-32, -1], [-16, 2]], 0, 0.6) + "L-2 3C6 4 10 -4 5 -9Z", 3.6, [
    P("M12 -20L-14 -22C-10 -17 -13 -15 -17 -14C-13 -11 -13 -8 -18 -6C-14 -4 -13 0 -16 6H14Z", FUR), L("M-30 -29C-37 -32 -43 -27 -41 -20M-28 -18C-31 -13 -36 -12 -39 -13", 2.5, "#d9bfab")])], 0, 0, 0.9, 4) };
  function mage(element, o) {
    // long curly ears that hang down on both sides of the hat
    const ear = (s) => {
      const at = (list) => list.map(([a, b]) => [a * -s, b]), q = (d) => d.replace(/#(-?[\d.]+)/g, (_, v) => n1(v * -s));
      return put([fur(lobes(at([[0, -30], [-14, -25], [-22, -11], [-26, 6], [-22, 22], [-8, 31], [7, 27], [14, 12]]), s < 0 ? 0 : 1, 0.56) + q("C#15 -2 #11 -22 #0 -30Z"), 3.6, [
        P(q("M#-30 2C#-26 -22 #-10 -30 #4 -28C#-8 -22 #-16 -12 #-17 4Z"), "#5d4942"), L(q("M#-10 -12C#-17 -5 #-18 3 #-14 9M#2 -8C#-5 0 #-5 9 #2 15M#-13 17C#-11 22 #-7 23 #-3 21"), 2.9, CURL)])], s < 0 ? -30 : 42, 86);
    };
    return [
      ...limb("M66 46L53 104", 5, "#b06f3f"), L("M62 58l4.5 1.4M59.6 66l4.5 1.4", 2, "#ffe09a"),
      ...ear(1),
      // a front leg reaches out from under the cape and holds the wand
      white("M30 124C37 114 43 104 46 95C46 88 52 85 57 87C62 84 69 88 69 94C69 107 60 122 48 132Z", 3.4, [L("M53.5 82L54.5 91.5M62 82L61.5 91.5", 2.6)]),
      lit("M-42 142C-41 117 -22 100 6 100C34 100 53 117 54 142Z", ROBE, 3.8, [
        P("M28 95C41 108 45 124 45 144H72V95Z", "#7448a8"), P("M-25 106C-33 117 -35 130 -35 144H-22C-24 128 -21 116 -14 104Z", "#a57bd8"),
        L("M-12 110C-17 119 -19 130 -19 142M24 110C29 119 31 130 31 142M6 116V142", 2.2, "#6b419c"),
        cast(E(-30, 88, 24, 24) + E(42, 88, 24, 24), 0, 3, 0.26), ...wave(-55, 129, 12, 10, 5)]),
      // the back of the head: a white stripe between dark curls
      lit("M-24 66H33V100C24 108 -14 108 -24 100Z", WHITE, 3.4, [
        P("M-30 60H-9L-6 78L-11 81L-7 87L-12 91L-9 97V112H-30ZM42 60H21L18 78L23 81L19 87L24 91L21 97V112H42Z", FUR),
        cast("M-43 64C-20 80 34 80 56 64V84H-44Z", 0, 6, 0.34)], { low: "#ecd6c3" }),
      lit("M-16 99C-8 104 20 104 28 99C31 102 31 107 28 109C20 114 -8 114 -16 109C-19 107 -19 102 -16 99Z", MINT, 3.1, []),
      ...ear(-1),
      lit("M-44 64C-45 52 -35 49 -28 53C-10 62 24 62 40 51C48 51 56 55 56 64C54 80 29 86 6 86C-19 86 -43 80 -44 64Z", HAT, 3.8, [
        P("M-46 68C-20 84 34 84 58 66V92H-46Z", "#7f50b3"), stitch("M-38 66C-18 81 30 81 50 66"),
        cast("M-28 42C-10 53 22 53 37 40L41 53C24 66 -16 67 -31 56Z", 0, 4, 0.3)]),
      L("M-50 44V54", 2.4), ...put(goldStar(6.4, 2.6), -50, 60, 1, -10),
      lit("M-30 54C-28 46 -25 40 -21 36C-26 41 -34 48 -43 48C-54 47 -57 34 -47 30C-36 28 -30 14 -16 6C0 -3 21 0 30 16C37 28 38 41 40 50C26 63 -18 65 -30 54Z", HAT, 3.8, [
        P("M22 -4C22 16 27 38 20 64H50V-4Z", "#8a59c0"), P("M-60 50C-42 50 -30 37 -22 24L-18 40L-32 62Z", "#8a59c0"),
        P("M-12 8C-2 0 12 2 18 8C8 6 -4 8 -14 18Z", "#c6a0ec"),
        L("M-21 37C-16 32 -14 28 -13 22M-6 44C-3 40 -2 36 -2 32", 2.4, "#6b3f9e"), P(E(-46, 38, 3.6, 3), "#c6a0ec")]),
      lit("M-28 41C-10 52 22 52 37 39L41 51C24 64 -16 65 -31 54Z", MINT, 3.4, [stitch("M-28 45C-10 56 22 56 38 43"), stitch("M-30 51C-14 61 22 61 40 48")]),
      ...put([lit(MOON, GOLD, 3.2, [P("M-8 4C0 16 14 14 22 4V20H-8Z", "#f0a51c70")], { rim: 0.9 }), P(E(-2.6, -2, 1.4, 3), "#fffbe0")], 13, 27, 0.92),
      ...put(wandStar(element), 67, 41, 1, 8),
      ...(o && o.tail === false ? [] : put(mageTail.shapes, mageTail.x, mageTail.y)),
    ];
  }

  // ---------- the three elements, drawn in a box from -12 to 12 ----------
  const FLAME = "M2 -14C4 -7 10 -5 10 4C10 10 5 13 0 13C-6 13 -10 9 -10 3C-10 -2 -7 -4 -6 -8C-4 -7 -3 -5 -2 -3C1 -6 2 -10 2 -14Z";
  const DROP = "M0 -14C4 -6 10 -1 10 5C10 10 5 13 0 13C-5 13 -10 10 -10 5C-10 -1 -4 -6 0 -14Z";
  const GUST = "M-12 -3H4C10 -3 10 -11 4 -11C1 -11 0 -9 1 -7M-9 2.5H8C14 2.5 14 11 8 11C5 11 4 9 5 7M-11 8H-2";
  const ELEMENT = {
    fire: [lit(FLAME, "#ff7426", 2.8, [
      P("M1 -5C4 1 7.5 3 7.5 7C7.5 12 4 14 0 14C-4 14 -7.5 12 -7.5 7C-7.5 3 -4 2 -3 -1C-1 0 1 -2 1 -5Z", "#ffb52e"),
      P("M0.5 3C2 6 4 7 4 10C4 13 2 14 0 14C-2 14 -4 13 -4 10C-4 7 -0.5 6 0.5 3Z", "#fff0a0")], { low: "#e8431a", rim: 0.7 })],
    water: [lit(DROP, "#3fb0f8", 2.8, [P(E(3, 9, 6, 3.4), "#8fdcff90")], { low: "#1f7fdc", rim: 0.7 }), P("M-6 5C-6 1 -4 -2 -2.5 -4C-1.5 -3 -3.5 2 -3.5 5.5C-3.5 8 -6 8 -6 5Z", "#f2fcff"), P(E(-3.6, 9, 1.1), "#f2fcff")],
    wind: [L(GUST, 7.4), L(GUST, 4, lin(-12, -12, 12, 12, 0, "#ffffff", 1, "#a9f0d2")), { d: GUST, s: "#ffffff", w: 1.2, m: [1, 0, 0, 1, -0.3, -0.8] }],
  };

  // ---------- the six spells: glossy little spirits, about 20 units in radius ----------
  const dots = (x1, x2, y, r) => [P(E(x1, y, r, r * 1.3) + E(x2, y, r, r * 1.3), INK), P(E(x1 - r * 0.25, y - r * 0.5, r * 0.4) + E(x2 - r * 0.25, y - r * 0.5, r * 0.4), "#fff")];
  const blush = (x1, x2, y) => [P(E(x1, y, 2.5, 1.7) + E(x2, y, 2.5, 1.7), "#ff7f8a")];
  const smile = (x, y, w) => L(`M${x - w} ${y}Q${x} ${y + w * 1.4} ${x + w} ${y}`, 1.9);
  const FUNNEL = "M-19 -10C-12 -7 12 -7 19 -10C22 -8 20 -3 16 -2C18 1 16 5.5 12 6.5C13 9.5 10 13 7 13.5C7.5 17 4 21 0 21.5C-4 21.5 -5 18 -3.5 16C-7 15.5 -9.5 12 -8 9C-12 8.5 -15 4 -13 0C-18 -1 -22 -6 -19 -10Z";
  const PUFF = "M9 -2H15C21 -2 21 -9.5 15.5 -9.5C13.5 -9.5 12.6 -8 13.2 -6.6M9 5H17C24 5 24 14 17.5 14C15 14 14 12 15 10.4M6 11.5H9.5C14 11.5 14 19 9.5 19";
  const SPELL_ICON = {
    fire: [
      lit("M4 -22C6 -12 16 -8 16.5 5C17 15 9 20 0 20C-10 20 -17 15 -17 5C-17 -3 -12 -6 -11 -14C-8 -13 -5 -10 -4.5 -6C1 -9 5 -15 4 -22Z", "#ff7426", 3.2, [
        P("M1 -8C5 -1 12.5 0 12.5 9C12.5 16 6 18 0 18C-7 18 -13 15 -13 8C-13 3 -8 1 -6.5 -3C-4 -2 -3 -1 -2.5 0.5C0 -2 1 -4 1 -8Z", lin(0, -8, 0, 18, 0, "#ffa52a", 1, "#ffe268"))], { low: "#e8431a", rim: 0.8 }),
      P("M-12.5 0C-12 -4 -9.5 -6 -8.5 -9C-7 -6 -9 -2 -10.5 1Z", "#ffffffb8"),
      ...dots(-5, 5, 7, 2), ...blush(-9, 9, 11), smile(0, 10.6, 2.6)],
    water: [
      lit("M0 -22C6 -10 16.5 -3 16.5 7C16.5 16 9 20 0 20C-9 20 -16.5 16 -16.5 7C-16.5 -3 -6 -10 0 -22Z", "#3fb0f8", 3.2, [
        P(E(0, 21, 14, 8), "#8fdcffa0")], { low: "#1f7fdc", rim: 0.8 }),
      P("M-12 6C-12 0 -8 -5 -5 -8.5C-3 -7 -6 -2 -7.5 3C-8.5 7 -12 10 -12 6Z", "#ffffffd8"),
      ...dots(-4, 7, 6, 2), ...blush(-8, 11, 10.4), smile(1.5, 9.4, 2.6)],
    wind: [
      L(PUFF, 7.6), L(PUFF, 4, "#e2fff2"),
      lit("M-21 3C-21 -8 -14 -14.5 -5 -15C-3 -23 9 -25 13 -18.5C16 -13 11 -8.5 7.5 -10.5C5.5 -12 6 -14.5 8 -15C5 -17 2 -15.5 2 -12.5C7 -9 10 -4 10 3C10 13 3 19 -5.5 19C-14 19 -21 13 -21 3Z", "#7fe3bb", 3.2, [P(E(-6, 18, 13, 6), "#c9f8e4a0")], { low: "#3fbf90", rim: 0.9 }),
      P("M-17 1C-17 -5 -13 -9.5 -9 -10.5C-8 -8 -12 -5 -13 0C-13.5 4 -17 4 -17 1Z", "#ffffffc8"),
      ...dots(-8.5, 2.5, 1, 2), ...blush(-12.5, 5.5, 6.4), S(E(-2.6, 8.6, 2.5, 2.8), "#8f2436", 1.8)],
    steam: [
      lit(E(12, -18.5, 4, 3.8), "#f6f1ff", 3, [], { low: "#cbb8f2", rim: 0.9 }), lit(cloud(4, -10.5, 8, 6.6, 6, 0.3, 0.54), "#efe7ff", 3, [], { low: "#bda8ec", rim: 0.9 }),
      lit(blob([[-20, 8], [-17, -1], [-9, -4], [-2, -9], [8, -6], [12, 0], [19, 3], [20, 12], [12, 18], [4, 17], [-4, 19.5], [-14, 18]]), "#e2d6fb", 3.2, [
        P(E(0, 21, 21, 7), "#ffb9a8b0"), P(E(-9, 1.5, 4.6, 2.8) + E(1, -3.6, 4, 2.2), "#ffffffd0")], { low: "#ad93e6", rim: 0.9 }),
      ...dots(-5.5, 6.5, 6, 2), ...blush(-10, 11, 10.4), smile(0.5, 9.4, 2.6)],
    firestorm: [
      lit("M-19 -7C-24 -14 -17 -18 -18 -24C-12 -23 -9 -19 -8.5 -15C-5 -18 -3 -23 -4 -28C4 -26 7 -20 6.5 -15C9 -16 11 -19 11 -22.5C17 -19 22 -13 19 -7Z", "#ff8a2a", 3.2, [
        P("M-15 -5C-18 -10 -14 -13 -13.5 -17C-10 -15 -9 -12 -8 -9C-5 -12 -1 -15 0 -20C4 -16 5 -12 6 -9C9 -10 11 -12 12 -15C15 -11 16 -9 14 -5Z", "#ffdf55")], { low: "#f0463c", rim: 0.8 }),
      lit(FUNNEL, "#f04bab", 3.2, [
        L("M-20 -8C-8 -3 8 -4 19 -9M-13 2.5C-4 6.5 6 5 13 1.5M-8.5 10.5C-2 13.5 4 12 8 9M-3 17.5C0 18 3 16.5 5 14.5", 2.6, "#ffb43c")], { low: "#b81f86", rim: 0.8 }),
      ...dots(-5, 6, -2.4, 2.1), L("M-9.5 -7.4L-3.6 -5.6M10.5 -7.4L4.6 -5.6", 2.2), L("M-2.2 1.6Q0.5 5 3.2 1.6Z", 1.8)],
    ice: (() => {
      const arm = "M0 0V-19M-5.5 -18.5L0 -13.5L5.5 -18.5", all = [0, 60, 120, 180, 240, 300].map((a) => a);
      return [...all.flatMap((a) => put([L(arm, 8)], 0, 0, 1, a)), ...all.flatMap((a) => put([L(arm, 4.4, "#7fdcf2")], 0, 0, 1, a)),
        ...all.flatMap((a) => put([L("M-0.8 -8V-17.5", 1.4, "#ffffffd0")], 0, 0, 1, a)),
        lit(poly([[0, -11.5], [10, -5.8], [10, 5.8], [0, 11.5], [-10, 5.8], [-10, -5.8]], 3), "#a4ecfa", 3, [P("M0 -14L-12 -6L0 0Z", "#ffffffc0"), P("M12 -7L0 0L12 8Z", "#5cc9e6a0")], { low: "#5cc9e6", rim: 0.9 }),
        ...dots(-4, 4, -0.6, 1.9), ...blush(-6.6, 6.6, 3.2), smile(0, 2.8, 2)];
    })(),
  };

  // ---------- traits ----------
  // Small plain icons, for tight spots.
  const TRAIT = {
    treant: [lit("M-9 8C-11 -5 -2 -11 10 -10C11 3 3 12 -9 8Z", "#8cc63f", 2.6), L("M-10 10L3 -4", 2)],
    rock: [lit("M-4 -9L6 -8L11 1L7 9H-7L-11 1Z", "#a29aa8", 2.6, [P("M1 -10L0 1L6 11H14V-10Z", "#7c7485")])],
    bat: [lit("M-11 8C-10 -5 -2 -10 11 -9C10 -5 8 -4 6 -3C7 1 4 3 1 3C1 6 -2 8 -5 7C-6 9 -9 10 -11 8Z", "#fffdf7", 2.6)],
    guard: [lit("M-9 -9Q0 -5 9 -9C10 3 5 9 0 12C-5 9 -10 3 -9 -9Z", "#d9d8d6", 2.6, [P("M0 -10V14H12V-10Z", "#a9a7ab")])],
    rats: [P(E(0, -6, 4.4) + E(-6.5, 5, 4.4) + E(6.5, 5, 4.4), INK)],
    wolf: [L("M-9 -7L-1 0L-9 7M1 -7L9 0L1 7", 3.8)],
  };
  // Chunky medals, about 20 units in radius. Every trait has its own outline, colour and brightness,
  // so they can be told apart without seeing colour. None borrows the colour of the spell that beats it.
  const badges = {};
  function badge(type) {
    if (!badges[type]) badges[type] = makeBadge(type);
    return badges[type];
  }
  function makeBadge(type) {
    const plate = (d, color, more) => lit(d, color, 3.4, [L(d, 7.4, darker(color, 0.3)), ...(more || [])], { rim: 0.85, deep: 0.8 });
    if (type === "treant") return [   // a leaf
      plate("M-18 17C-24 -5 -9 -21 19 -20C22 6 6 24 -18 17Z", "#7ea62f"),
      S("M-12 12C-15 -4 -5 -14 13 -14C14 3 4 15 -12 12Z", "#f6f3c4", 0, [P("M-14 14L14 -15V16Z", "#dcdf98")]),
      L("M-19 19L7 -8M-6.5 6V-3M-1.5 1V-8M-6 6.5H3.5M-1 1.5H8", 2.6)];
    if (type === "rock") return [     // a boulder
      plate(poly([[-9, -19], [8, -20], [19, -8], [21, 7], [12, 19], [-11, 19], [-21, 8], [-19, -8]], 3.5), "#8b8392"),
      S(poly([[-6, -11], [6, -11.5], [13, -1], [11, 11], [-11, 11], [-13, 0]], 2), "#e4dfe6", 2.6, [
        P("M-7 -13L-2 -1L-13 3V-13Z", "#ffffff"), P("M7 -13L-2 -1L4 13H16V-13Z", "#b9b0bf"), P("M-2 -1L4 13H-14L-13 3Z", "#cfc7d3"), L("M-2 -1L6.5 -12M-2 -1L-13 3M-2 -1L4 12", 1.6, "#5a5163")])];
    if (type === "bat") return [      // a wing that is bigger than its medal
      plate(E(0, 0, 19.5), "#4a4163"),
      S("M-15 13C-17 -2 -8 -19 20 -21C23 -15 20 -10 15.5 -8C18 -3 14 2 9 2.5C10 7 5 11 0 10C-3 15 -11 16 -15 13Z", "#fffdf7", 3, [
        P("M-16 15C-8 14 6 6 16 -8L24 -4V20H-16Z", "#d8d3e4"), L("M15.5 -8C10 -6 5 -5 0 -5M9 2.5C5 3.5 0 4 -5 3M0 10C-3 10 -6 10 -9 9", 2.4)])];
    if (type === "guard") return [    // a shield
      plate("M-19 -17Q0 -23 19 -17C21 4 13 16 0 23C-13 16 -21 4 -19 -17Z", "#cfccd0"),
      S("M-12.5 -11.5Q0 -15.5 12.5 -11.5C13.5 2 9 10 0 15C-9 10 -13.5 2 -12.5 -11.5Z", "#fffdf7", 2.6, [P("M0 -20V20H20V-20Z", "#8f8a96"), P("M-20 -4H20V2.5H-20Z", "#4a4650"), P("M-3.2 -20H3.2V20H-3.2Z", "#4a4650")])];
    if (type === "rats") {            // three round heads
      const three = "M-9 -4C-12 -14 -6 -21 0 -21C6 -21 12 -14 9 -4C18 -4 22 3 21 9C20 17 10 21 0 16C-10 21 -20 17 -21 9C-22 3 -18 -4 -9 -4Z";
      const head = (x, y) => [S(E(x - 5.4, y - 4.8, 2.9) + E(x + 5.4, y - 4.8, 2.9), "#f0a765", 2.4), S(E(x, y, 7.4, 6.9), "#f7be80", 2.6, [P(E(x, y + 4.4, 5.4, 3.6), "#fff3dc")]),
        P(E(x - 3, y - 0.8, 1.3, 1.6) + E(x + 3, y - 0.8, 1.3, 1.6) + E(x, y + 2, 1.3, 0.9), INK)];
      return [plate(three, "#9a5f38"), ...head(0, -9.5), ...head(-10.6, 7.6), ...head(10.6, 7.6)];
    }
    return [                          // a rushing arrow
      plate(poly([[-20, -17], [6, -17], [23, 0], [6, 17], [-20, 17], [-11, 0]], 3.6), "#ffc928"),
      L("M-5 -8.5L3 0L-5 8.5M6 -8.5L14 0L6 8.5", 5.4)];
  }

  // ---------- creatures ----------
  // They live in creatures.js, which fills in ENEMY and REST with the creatures of land 1.
  const ENEMY = {}, REST = {};
  // Drawn on top of a creature that is badly hurt.
  const CRACKS = [L("M4 -28L0 -22L4 -18M-24 7L-15 12L-18 18L-11 24M22 4L15 9L19 16", 2.2)];

  // ---------- menu icons, drawn in a box from -12 to 12 ----------
  const HEART = "M0 10.5C-15 1 -11.5 -10 -4.5 -9.5C-2 -9.5 0 -7 0 -5C0 -7 2 -9.5 4.5 -9.5C11.5 -10 15 1 0 10.5Z";
  const NOTE = "M-3.5 7V-9L9 -11.5V4.5", SPEAKER = poly([[-12, -4.5], [-6.5, -4.5], [0.5, -10.5], [0.5, 10.5], [-6.5, 4.5], [-12, 4.5]], 1.8);
  const UI = {
    map: [lit("M-12 -8L-4 -11L4 -8L12 -11V8L4 11L-4 8L-12 11Z", "#ffe3a0", 2.6, [P("M-4 -12V9L4 12V-8Z", "#f0c778"), L("M-9 5L-6 1L-1 3L3 -2", 1.8, "#c9803a")]), L("M5.5 -5.5L9.5 -1.5M9.5 -5.5L5.5 -1.5", 2.2, "#e0453f")],
    close: [L("M-7 -7L7 7M7 -7L-7 7", 4.5)],
    back: [L("M5 -8L-5 0L5 8", 4.5)],
    chevron: [L("M-5 -8L5 0L-5 8", 4.5)],
    play: [lit(poly([[-7.5, -11], [11, 0], [-7.5, 11]], 3.4), "#ffd03a", 2.8, [], { rim: 0.8 })],
    restart: [L("M8 -5A9 9 0 1 0 9 3M9 -10V-4H3", 3.6)],
    pause: [L("M-4.5 -7V7M4.5 -7V7", 5)],
    lock: [L("M-5 -1V-5A5 5 0 0 1 5 -5V-1", 6), L("M-5 -1V-5A5 5 0 0 1 5 -5V-1", 2.4, "#e9e3da"), lit(poly([[-9, -1.5], [9, -1.5], [9, 11], [-9, 11]], 3), "#e0b04a", 2.8), P(E(0, 3.6, 2.1) + "M-1.2 4H1.2L1.8 8.5H-1.8Z", INK)],
    gear: [lit("M-2 -11.5H2L3 -8L6 -6.5L9.5 -8L11.5 -4L9 -1.5V1.5L11.5 4L9.5 8L6 6.5L3 8L2 11.5H-2L-3 8L-6 6.5L-9.5 8L-11.5 4L-9 1.5V-1.5L-11.5 -4L-9.5 -8L-6 -6.5L-3 -8Z", "#cfccd6", 2.5), S(E(0, 0, 3.4), PAPER, 2.5)],
    heart: [lit(HEART, "#f2605a", 3, [], { rim: 0.4 }), P(E(-5, -4.6, 2.6, 1.9), "#ffd2cc")],
    heartEmpty: [{ d: HEART, f: "#e8dcc4", w: 3, s: "#a8947c" }],
    star: goldStar(13, 2.8),
    starEmpty: [{ d: star(13), f: "#e8dcc4", w: 2.8, s: "#a8947c" }],
    paw: [[0, 5, 7.4, 6.2], [-9, -2, 3.3, 4.2], [-3.4, -7.8, 3.3, 4.4], [3.4, -7.8, 3.3, 4.4], [9, -2, 3.3, 4.2]].map((q) => ({ d: E(...q), f: "#ffb23d", w: 2.4, s: INK })),
    book: [lit("M-11 -9Q-11 -12 -8 -12H8Q10.5 -12 10.5 -9.5V11H-8Q-11 11 -11 8Z", "#9a6bd0", 2.8, [P("M-12 -13H-7.5V12H-12Z", "#7547a8")]),
      S("M-8 6.5H10.5V11H-8Q-10.5 11 -10.5 8.7Q-10.5 6.5 -8 6.5Z", "#fff6e0", 2.4), ...put(goldStar(5.2, 2), 1.8, -3)],
    sound: [lit(SPEAKER, "#ffd03a", 2.8), L("M4.5 -4.5Q7.5 0 4.5 4.5M8.5 -8Q13.5 0 8.5 8", 2.9)],
    soundOff: [lit(SPEAKER, "#d8cdbb", 2.8), L("M5 -4L12 4M12 -4L5 4", 3, "#d8443f")],
    music: [L(NOTE, 4.2), L("M-3.5 -6L9 -8.5", 5.4), lit(E(-6.3, 7, 4.2, 3.6), "#c98bea", 2.6), lit(E(6.2, 4.6, 4.2, 3.6), "#c98bea", 2.6)],
    musicOff: [L(NOTE, 4.2, "#8d8078"), L("M-3.5 -6L9 -8.5", 5.4, "#8d8078"), { d: E(-6.3, 7, 4.2, 3.6) + E(6.2, 4.6, 4.2, 3.6), f: "#d8cdbb", w: 2.6, s: "#8d8078" }, L("M-11 -11L11 11", 6.4, PAPER), L("M-11 -11L11 11", 3, "#d8443f")],
    hourglass: [S("M-7 -9C-7 -3 -2 -2 -2 0C-2 2 -7 3 -7 9H7C7 3 2 2 2 0C2 -2 7 -3 7 -9Z", "#e8f7fb", 2.6, [P("M-7 -4.5H7L0 1Z", "#ffc53a"), P("M-8 10C-5 4 5 4 8 10Z", "#ffc53a"), L("M0 -1V7", 1.4, "#ffc53a"), P("M-6 -9H-3.5L-3.5 -5Z", "#fff")]),
      lit(poly([[-10, -12.5], [10, -12.5], [10, -8.5], [-10, -8.5]], 1.6), "#b4713f", 2.5), lit(poly([[-10, 8.5], [10, 8.5], [10, 12.5], [-10, 12.5]], 1.6), "#b4713f", 2.5)],
    trophy: [L("M-7 -8H-11.5C-11.5 -2 -9 0 -5 0M7 -8H11.5C11.5 -2 9 0 5 0", 5.4), L("M-7 -8H-11.5C-11.5 -2 -9 0 -5 0M7 -8H11.5C11.5 -2 9 0 5 0", 1.6, "#ffd03a"),
      lit("M-2 2H2V8H6V12H-6V8H-2Z", "#e8a526", 2.5), lit("M-7.5 -12H7.5C8.5 -2 5 4 0 4.5C-5 4 -8.5 -2 -7.5 -12Z", "#ffd03a", 2.8, [P("M2 -13V6H10V-13Z", "#f0a51c80")], { rim: 0.8 }), P(E(-3.6, -6.4, 1.3, 3), "#fffbe0")],
    gift: [lit("M-9.5 -2H9.5V11Q9.5 12 8.5 12H-8.5Q-9.5 12 -9.5 11Z", "#f27b9a", 2.8, [P("M-3 -4H3V14H-3Z", "#ffe08a"), P("M-12 -3H12V0.5H-12Z", "#b83f6680")]),
      lit("M-11.5 -6.5H11.5V-1.5H-11.5Z", "#f79ab2", 2.8, [P("M-3 -8H3V0H-3Z", "#ffe08a")]),
      lit("M0 -7C-3 -14 -10 -14 -9 -9.5C-8.5 -7 -4 -6.5 0 -7C4 -6.5 8.5 -7 9 -9.5C10 -14 3 -14 0 -7Z", "#ffcf45", 2.5, [L("M0 -7L-5 -10M0 -7L5 -10", 1.5, "#c98a1e")])],
    clipboard: [lit(poly([[-9.5, -9.5], [9.5, -9.5], [9.5, 12.5], [-9.5, 12.5]], 2.6), "#b4713f", 2.8), S("M-6.5 -7H6.5V9.5H-6.5Z", "#fffdf2", 0), L("M-3.5 -1.5H3.5M-3.5 2.5H3.5M-3.5 6.5H1", 2, "#a98f74"),
      lit("M-5 -9.5V-11Q-5 -13 -2.5 -13H2.5Q5 -13 5 -11V-7H-5Z", "#cfccd6", 2.5)],
  };

  // ---------- SVG output ----------
  let ids = 0;
  const edgeOf = (s, edge) => ({ d: s.d, m: s.m, f: s.f && PAPER, s: PAPER, w: s.w + edge * 2 });
  // Turns a fill into SVG: a plain colour, or a gradient with its own name.
  function svgPaint(f, defs) {
    if (!f || !f.g) return f || "none";
    const id = "soft" + ids++, [a, b, c, e] = f.g;
    let stops = "";
    for (let k = 0; k < f.c.length; k += 2) stops += `<stop offset="${f.c[k]}" stop-color="${f.c[k + 1]}"/>`;
    defs.push(e === undefined
      ? `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${a}" cy="${b}" r="${c}">${stops}</radialGradient>`
      : `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n1(a)}" y1="${n1(b)}" x2="${n1(c)}" y2="${n1(e)}">${stops}</linearGradient>`);
    return `url(#${id})`;
  }
  function group(shapes, edge) {
    const one = (s) => {
      const defs = [], fill = svgPaint(s.f, defs), line = s.s && s.w ? svgPaint(s.s, defs) : null;
      const paint = `${s.m ? ` transform="matrix(${s.m.join(" ")})"` : ""} stroke-linecap="round" stroke-linejoin="round"`;
      const stroke = line ? ` stroke="${line}" stroke-width="${n1(s.w)}"${s.k ? ` stroke-dasharray="${s.k.join(" ")}"` : ""}` : "";
      if (!s.i || !s.i.length) return `<g${paint}>${defs.join("")}<path d="${s.d}" fill="${fill}"${stroke}/></g>`;
      const id = "clip" + ids++;
      return `<g${paint}>${defs.join("")}<clipPath id="${id}"><path d="${s.d}"/></clipPath><path d="${s.d}" fill="${fill}"/><g clip-path="url(#${id})">${s.i.map(one).join("")}</g>${stroke ? `<path d="${s.d}" fill="none"${stroke}/>` : ""}</g>`;
    };
    const outer = edge ? shapes.filter((s) => s.s === INK).map((s) => one(edgeOf(s, edge))).join("") : "";
    return outer + shapes.map(one).join("");
  }
  const svg = (shapes, box, cls, edge) => `<svg class="${cls || ""}" viewBox="${box}" aria-hidden="true">${group(shapes, edge)}</svg>`;
  const icon = (shapes, cls) => svg(shapes, "-15 -15 30 30", cls || "icon");

  // ---------- canvas output ----------
  const paths = new Map(), softs = new WeakMap();
  function path(d) {
    let p = paths.get(d);
    if (!p) paths.set(d, p = new Path2D(d));
    return p;
  }
  function canvasPaint(c, f) {
    if (!f.g) return f;
    let q = softs.get(f);
    if (!q) {
      const [a, b, r, e] = f.g;
      q = e === undefined ? c.createRadialGradient(a, b, 0, a, b, r) : c.createLinearGradient(a, b, r, e);
      for (let k = 0; k < f.c.length; k += 2) q.addColorStop(f.c[k], f.c[k + 1]);
      softs.set(f, q);
    }
    return q;
  }
  function draw(c, shapes, edge, edgeColor) {
    c.lineCap = c.lineJoin = "round";
    for (let s of shapes) {
      if (edge) { if (s.s !== INK) continue; s = edgeOf(s, edge); if (edgeColor) { s.f = s.f && edgeColor; s.s = edgeColor; } }
      const p = path(s.d);
      c.save();
      if (s.m) c.transform(...s.m);
      if (s.f) { c.fillStyle = canvasPaint(c, s.f); c.fill(p); }
      if (s.i) { c.save(); c.clip(p); draw(c, s.i); c.restore(); }
      if (s.s && s.w) { if (s.k) c.setLineDash(s.k); c.strokeStyle = canvasPaint(c, s.s); c.lineWidth = s.w; c.stroke(p); }
      c.restore();
    }
  }

  // Fine paper grain, made once in code.
  let grainTile = null;
  function grain(c, w, h, strength, mode) {
    if (!grainTile) {
      grainTile = document.createElement("canvas");
      grainTile.width = grainTile.height = 180;
      const g = grainTile.getContext("2d"), img = g.createImageData(180, 180);
      for (let k = 0; k < img.data.length; k += 4) {
        const v = Math.random() < 0.5 ? 0 : 255;
        img.data[k] = img.data[k + 1] = img.data[k + 2] = v;
        img.data[k + 3] = Math.random() * 46;
      }
      g.putImageData(img, 0, 0);
      g.globalAlpha = 0.5; g.drawImage(grainTile, 1, 0); g.drawImage(grainTile, 0, 1);  // soften into fibres
    }
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = strength; c.globalCompositeOperation = mode || "source-over";
    c.fillStyle = c.createPattern(grainTile, "repeat");
    c.fillRect(0, 0, w, h);
    c.restore();
  }

  const toadstool = [
    lit("M-5 0C-4 8 -7 13 -6 16Q0 19 6 16C7 13 4 8 5 0Z", "#fff0d6", 2.2, [cast("M-17 1Q0 7 17 1V-6H-17Z", 0, 3, 0.25)]),
    lit("M-17 1C-17 -11 -8 -16 0 -16C8 -16 17 -11 17 1Q0 7 -17 1Z", "#f2605a", 2.4, [P(E(-7, -7, 3.6, 3) + E(5, -11, 3.6, 2.4) + E(9, -2, 2.8, 2.4), "#fff3dc")])];

  return {
    INK, PAPER, SPELLS, ENEMY, REST, CRACKS, ELEMENT, SPELL_ICON, TRAIT, badge, UI,
    S, P, L, E, put, cloud, curve, blob, poly, flipX, star5, star, goldStar, daisy, toadstool, acornCap, plaster,
    mix, lighter, darker, lin, rad, lit, cast, limb, joined, eyes, mouth, cheeks,
    mage, mageTail, mageFront, pupHead, pupHat, pupEar, pupPaw, pupTail, wand, group, svg, icon, path, draw, grain,
  };
})();
