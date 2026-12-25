"use strict";
// Scenery: the board you play on, the drifting particles and the world map. All cut from "paper" in code.
//   Scene.LANDS       the lands, in order (add one here and give it a painter below)
//   Scene.board       the backdrop of a play board
//   Scene.ambient     leaves, dust or snow, drawn every frame over the backdrop
//   Scene.mountWorld  the tall world map
const Scene = (function () {
  // path: where each level sits across the 390 wide map (add a level by adding a number)
  const LANDS = [
    { id: 1, name: "Sunny Grove", from: 1, to: 10, sign: "#8ed14b", ground: "#9bd23a", shadow: "74,122,26", welcome: "The trees are waving. Go and say hello!",
      path: [122, 236, 304, 214, 100, 92, 190, 300, 286, 172] },
    { id: 2, name: "Sundrop Canyon", from: 11, to: 20, sign: "#ffa95c", ground: "#efcb8b", shadow: "168,104,44", welcome: "Warm sand, tall rocks and brand new faces.",
      path: [92, 118, 236, 310, 236, 195, 98, 108, 222, 300] },
  ];
  // Thirty levels fill one map, called a book. Every book has the same three lands in another
  // light, so levels 31 to 60 are the second book. "tint" is the CSS filter of each
  // land, on the map and on its boards.
  const PER_BOOK = 30;
  const BOOKS = [
    { name: "Book 1", tint: ["none", "none", "none"], lands: LANDS.map((l) => [l.name, l.welcome]) },
  ];
  const bookOf = (level) => Math.floor((level - 1) / PER_BOOK);
  const chapterOf = (level) => Math.floor((level - 1) / 10) + 1;       // 1 to 12, one for every land in every book
  const spotOf = (level) => nodes[(level - 1) % PER_BOOK];
  const tintOf = (level) => (BOOKS[bookOf(level)] || BOOKS[0]).tint[landOf(level) - 1];
  const paintBook = (el, book) => { for (const { land, cv } of el.world ? el.world.parts : []) cv.style.filter = BOOKS[book].tint[land - 1]; };
  const landOf = (level) => Math.floor((level - 1) / 10) % 3 + 1;

  // Colours are lists: [in shade, body, in the light]
  const LEAF = {
    haze: ["#3f9a86", "#6fbf9c", "#b4e6b4"], far: ["#17603f", "#368f4a", "#8fce56"], deep: ["#0c4329", "#21713a", "#5cad3e"],
    mid: ["#135a2d", "#3b9330", "#a4d83e"], sun: ["#1f7a2c", "#6fb62c", "#e8f45c"], bush: ["#115735", "#35973e", "#9bd949"],
    olive: ["#5d6a24", "#a3a437", "#e6d862"], gold: ["#a35f1c", "#e8a236", "#ffe27a"], autumn: ["#9c3d1c", "#ea7d34", "#ffc65a"], rose: ["#9c3358", "#e76a88", "#ffc4b8"],
  };
  const BARK = ["#552a17", "#a4602f", "#f0ae5e"];
  const ROCK = { near: ["#8f3b2b", "#cf6239", "#f39a55"], mid: ["#b5573f", "#e5865a", "#fbb878"], far: ["#cd8a86", "#eeb196", "#ffd9ae"], sand: ["#a8683a", "#dca05c", "#fbd793"] };

  // ------------------------------------------------------------ the brushes
  // c: canvas context, u: pixels per scenery unit, light: the way the light falls on leaves and rocks
  function Brush(c, u, seed, light) {
    let z = u;                                 // pixels per unit right now, inside nested at() calls
    const stamps = new Map();
    const b = {
      c, u, light: light || [-0.5, -0.8],
      rnd: () => (seed = (seed * 16807) % 2147483647) / 2147483647,
      span: (a, k) => a + b.rnd() * (k - a),
      seed(n) { seed = 1 + ((n * 7919) % 2147483000); },
      path: (d) => (typeof d === "string" ? new Path2D(d) : d),
      // draw something somewhere else, bigger, mirrored or turned
      at(x, y, k, fn, flip, turn) {
        c.save(); c.translate(x, y); if (turn) c.rotate(turn); c.scale(flip ? -k : k, k);
        const was = z; z *= k; fn(); z = was; c.restore();
      },
      fade(x0, y0, x1, y1, colors) {
        const g = c.createLinearGradient(x0, y0, x1, y1);
        colors.forEach((k, i) => g.addColorStop(i / (colors.length - 1), k));
        return g;
      },
      fill(d, color) { c.fillStyle = color; c.fill(b.path(d)); },
      line(d, w, color) { c.lineCap = c.lineJoin = "round"; c.lineWidth = w; c.strokeStyle = color; c.stroke(b.path(d)); },
      // The soft shadow a sheet of paper drops on whatever is behind it (much faster than a real blur).
      drop(d, h, a, dx) {
        const p = b.path(d), px = h * z, n = px < 5 ? 3 : (px < 11 ? 4 : 6) + (b.fine ? 3 : 0), one = 1 - Math.pow(1 - (a || 0.4), 1 / (n + 1));
        c.save(); c.translate(h * (dx === undefined ? 0.35 : dx), h * 0.7); c.lineJoin = "round";
        c.strokeStyle = c.fillStyle = `rgba(${b.shade || "24,30,40"},${one})`;
        for (let i = n; i > 0; i--) { c.lineWidth = (h * 2.7 * i) / n; c.stroke(p); }
        c.fill(p); c.restore();
      },
      // one sheet of paper: shadow, bright cut edge, body
      sheet(d, color, h, edge, w) {
        const p = b.path(d);
        if (h) b.drop(p, h);
        if (edge) { c.save(); c.translate(b.light[0] * (w || 1.4), b.light[1] * (w || 1.4)); c.fillStyle = edge; c.fill(p); c.restore(); }
        c.fillStyle = color; c.fill(p);
        return p;
      },
      inside(d, fn) { c.save(); c.clip(b.path(d)); fn(); c.restore(); },
      glow(x, y, rx, ry, turn, rgb, a) {
        c.save(); c.translate(x, y); if (turn) c.rotate(turn); c.scale(1, ry / rx);
        const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
        g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.5, `rgba(${rgb},${a * 0.5})`); g.addColorStop(1, `rgba(${rgb},0)`);
        c.fillStyle = g; c.beginPath(); c.arc(0, 0, rx, 0, 7); c.fill(); c.restore();
      },
      dot(x, y, r, color) { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); },
      // Paint something once, then stamp it many times. half = its size around the middle, in units.
      stamp(key, half, fn) {
        let s = stamps.get(key);
        if (!s) {
          const px = Math.ceil(half * 2 * u), cv = document.createElement("canvas"), keep = c, was = z;
          cv.width = cv.height = px;
          c = b.c = cv.getContext("2d"); z = u;
          c.setTransform(u, 0, 0, u, px / 2, px / 2); fn(); c = b.c = keep; z = was;
          stamps.set(key, s = { cv, half });
        }
        return s;
      },
      put(s, x, y, k, flip, turn) {
        c.save(); c.translate(x, y); if (turn) c.rotate(turn); c.scale(flip ? -k : k, k);
        c.drawImage(s.cv, -s.half, -s.half, s.half * 2, s.half * 2); c.restore();
      },
    };
    return b;
  }

  // ---------- shapes ----------
  const n1 = (v) => Math.round(v * 10) / 10;
  // A chunky cut-out through points, with rounded corners.
  function cut(pts, r) {
    const q = new Path2D(), n = pts.length, mid = (a, k) => [(a[0] + k[0]) / 2, (a[1] + k[1]) / 2];
    const s = mid(pts[n - 1], pts[0]); q.moveTo(s[0], s[1]);
    pts.forEach((p, i) => { const e = mid(p, pts[(i + 1) % n]); q.arcTo(p[0], p[1], e[0], e[1], p[2] === undefined ? r : p[2]); q.lineTo(e[0], e[1]); });
    q.closePath(); return q;
  }
  // A smooth closed blob through points.
  function blob(pts) {
    const n = pts.length, m = (i) => { const a = pts[i % n], k = pts[(i + 1) % n]; return `${n1((a[0] + k[0]) / 2)} ${n1((a[1] + k[1]) / 2)}`; };
    let d = "M" + m(n - 1); pts.forEach((p, i) => { d += `Q${n1(p[0])} ${n1(p[1])} ${m(i)}`; });
    return d + "Z";
  }
  // A smooth line through points, as path text.
  function flow(pts, start) {
    let d = `${start || "M"}${n1(pts[0][0])} ${n1(pts[0][1])}`;
    for (let i = 1; i < pts.length - 1; i++) d += `Q${n1(pts[i][0])} ${n1(pts[i][1])} ${n1((pts[i][0] + pts[i + 1][0]) / 2)} ${n1((pts[i][1] + pts[i + 1][1]) / 2)}`;
    const e = pts[pts.length - 1];
    return d + `L${n1(e[0])} ${n1(e[1])}`;
  }
  // A scalloped edge along points: grass, leaves, snow.
  function scallop(pts, deep, start) {
    let d = `${start || "M"}${n1(pts[0][0])} ${n1(pts[0][1])}`;
    for (let i = 1; i < pts.length; i++) {
      const r = n1(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) * (deep || 0.6));
      d += `A${r} ${r} 0 0 1 ${n1(pts[i][0])} ${n1(pts[i][1])}`;
    }
    return d;
  }
  const oval = (x, y, rx, ry) => Art.E(x, y, rx, ry);

  // ---------- plants and props. Each stands on the ground at 0,0 ----------
  // A leafy clump: rows of scallops, each lit at the rim that faces the light.
  function clump(b, x, y, r, tone, flip, kind) {
    const R = r < 11 ? 9 : r < 20 ? 18 : r < 37 ? 34 : 46, way = b.light, k = kind || 0;
    b.put(b.stamp("clump" + tone[1] + R + k, R * 1.3, () => {
      const rows = R < 12 ? [[0, 0.97, 8], [0.42, 0.62, 6]] : [[0, 0.97, 10], [0.3, 0.76, 8], [0.56, 0.5, 6]];
      const ax = way[0] * R, ay = way[1] * R;
      rows.forEach(([off, size, n], i) => {
        const p = new Path2D(Art.cloud(-ax * off, -ay * off, R * size, R * size * 0.92, n - (k % 2), 0.4 + i * 0.7 + k * 1.3, 0.53)), lit = [0.95, 0.62, 0.3][i];
        b.drop(p, R * 0.09, 0.62, 0.1);
        b.fill(p, b.fade(-ax * 1.1, -ay * 1.1, ax * lit, ay * lit, [tone[0], tone[1], tone[1], tone[2]]));
        b.inside(p, () => { const c = b.c; c.globalAlpha = i ? 0.28 : 0.5; c.translate(-ax * 0.035, -ay * 0.035); b.line(p, R * 0.05, tone[2]); });
      });
    }), x, y, r / R, flip);
  }
  // A round shrub made of a few clumps.
  function shrub(b, x, y, r, tone, dark, flip) {
    const R = r < 14 ? 12 : r < 26 ? 24 : 44, d = dark || tone;
    b.put(b.stamp("shrub" + tone[1] + d[1] + R, R * 1.4, () => {
      clump(b, -R * 0.5, -R * 0.1, R * 0.62, d, false, 1); clump(b, R * 0.55, -R * 0.06, R * 0.58, d);
      clump(b, 0, -R * 0.32, R * 0.68, tone);
      clump(b, -R * 0.42, R * 0.16, R * 0.44, tone); clump(b, R * 0.36, R * 0.18, R * 0.48, tone, false, 1);
    }), x, y - r * 0.32, r / R, flip);
  }
  // A tree trunk with roots and two limbs. side: 1 when the light is on its right.
  function trunk(b, x, top, foot, w, side, tone) {
    const [dark, body, lit] = tone || BARK, c = b.c, h = foot - top;
    const g = b.fade(x - w * 0.6 * side, 0, x + w * 0.62 * side, 0, [dark, body, body, lit]);
    const limb = (dx, dy, k) => {
      const d = `M${x} ${top + w * 1.2}Q${x + dx * w * 0.3} ${top + w * 0.2} ${x + dx * w} ${top - dy * w}`;
      b.line(d, w * k + 2, "rgba(20,30,20,.25)"); b.line(d, w * k, g);
    };
    limb(-1.2, 0.9, 0.36); limb(1.25, 0.8, 0.36);
    const d = `M${x - w * 0.5} ${top - w}C${x - w * 0.34} ${top + h * 0.35} ${x - w * 0.42} ${foot - h * 0.24} ${x - w * 1.02} ${foot}Q${x - w * 0.55} ${foot - w * 0.1} ${x - w * 0.4} ${foot + w * 0.16}Q${x} ${foot - w * 0.02} ${x + w * 0.42} ${foot + w * 0.16}Q${x + w * 0.56} ${foot - w * 0.1} ${x + w * 1.02} ${foot}C${x + w * 0.42} ${foot - h * 0.24} ${x + w * 0.34} ${top + h * 0.35} ${x + w * 0.5} ${top - w}Z`;
    const p = b.path(d);
    b.drop(p, Math.max(1, w * 0.12), 0.5); c.fillStyle = g; c.fill(p);
    if (w < 7) return;
    b.inside(p, () => {      // strips of bark
      for (let i = 0; i < 6; i++) {
        const q = (i / 5 - 0.5) * 0.92, bx = x + q * w, y0 = top + b.rnd() * h * 0.35, y1 = foot - b.rnd() * h * 0.2, m = (y0 + y1) / 2, sw = w * b.span(0.03, 0.075);
        c.globalAlpha = i % 2 ? 0.45 : 0.35;
        b.fill(`M${bx} ${y0}Q${bx - sw * 2} ${m} ${bx + q * w * 0.9} ${y1}Q${bx + sw * 2.2} ${m} ${bx} ${y0}Z`, i % 2 ? dark : lit);
      }
      c.globalAlpha = 0.7; b.line(d, w * 0.04, lit);
    });
  }
  // The leafy head of a tree. tones: back, body, front.
  function crown(b, x, y, r, tones, flip) {
    const [back, body, front] = tones, R = r < 14 ? 12 : r < 32 ? 28 : 52;
    b.put(b.stamp("crown" + back[1] + body[1] + front[1] + R, R * 1.5, () => {
      clump(b, R * 0.55, R * 0.4, R * 0.6, body); clump(b, -R * 0.6, R * 0.4, R * 0.6, back, false, 1);
      clump(b, R * 0.52, -R * 0.2, R * 0.64, front, false, 1); clump(b, -R * 0.52, -R * 0.22, R * 0.68, body);
      clump(b, 0, -R * 0.48, R * 0.68, front); clump(b, 0, R * 0.24, R * 0.58, body, false, 1);
    }), x, y, r / R, flip);
  }
  function toadstool(b, x, y, k, tone, flip) {
    const [dark, body, lit] = tone || ["#c43b45", "#f0605a", "#ff9a86"];
    b.at(x, y, k, () => {
      b.glow(0, 0, 15, 4, 0, "10,40,20", 0.4);
      b.sheet("M-5 -14C-4 -6 -7 -2 -6 1Q0 4 6 1C7 -2 4 -6 5 -14Z", b.fade(-6, 0, 6, 0, ["#fff8e6", "#f6e3c0", "#d3b48a"]), 1);
      b.fill("M-13 -14Q0 -7 13 -14L9 -11Q0 -5.500 -9 -11Z", "#c9a878");
      const p = b.sheet("M-17 -15C-17 -27 -8 -32 0 -32C8 -32 17 -27 17 -15Q0 -9 -17 -15Z", b.fade(-10, -32, 12, -10, [lit, body, dark]), 1.6, "#ffd0bd", 1);
      b.inside(p, () => b.fill(oval(-7, -24, 4.2, 3.4) + oval(5.5, -27.5, 3.8, 2.6) + oval(11.5, -18, 3, 3) + oval(-1, -15.500, 3.6, 2.2) + oval(-14.5, -16, 2.6, 2.4), "#fff4e0"));
    }, flip);
  }
  function flower(b, x, y, k, petal, heart) {
    b.at(x, y, k, () => {
      let d = ""; for (let i = 0; i < 5; i++) { const a = (i * 72 * Math.PI) / 180; d += oval(n1(Math.sin(a) * 5), n1(-Math.cos(a) * 5), 4.2); }
      b.drop(d, 1.6, 0.6); b.fill(d, petal || "#fffdf4");
      b.fill(oval(0.7, 0.9, 3.6), "rgba(120,90,60,.25)"); b.fill(oval(0, 0, 3.4), heart || "#ffc52e"); b.fill(oval(-0.9, -1, 1.2), "#ffe88a");
    });
  }
  function tuft(b, x, y, k, color) {
    b.at(x, y, k, () => {
      let d = ""; for (const [dx, h] of [[-8, 7], [-4.5, 11], [0, 14], [4.5, 11], [8, 7]]) d += `M${dx * 0.3 - 2} 0Q${dx * 0.5 - 2.4} ${-h * 0.6} ${dx} ${-h}Q${dx * 0.5 + 2.4} ${-h * 0.6} ${dx * 0.3 + 2} 0Z`;
      b.fill(d, color);
    });
  }
  // A broad paper leaf with a rib, growing from 0,0
  function blade(b, x, y, len, wide, turn, tone) {
    b.at(x, y, 1, () => {
      const d = `M0 0C${-wide} ${-len * 0.25} ${-wide} ${-len * 0.7} 0 ${-len}C${wide} ${-len * 0.7} ${wide} ${-len * 0.25} 0 0Z`;
      b.sheet(d, b.fade(-wide, 0, wide, 0, [tone[2], tone[1], tone[1]]), 2.4);
      b.fill(`M0 0C${wide} ${-len * 0.25} ${wide} ${-len * 0.7} 0 ${-len}Q${wide * 0.12} ${-len * 0.5} 0 0Z`, tone[0] + "88");
    }, false, turn);
  }
  // Layered clouds of white paper.
  function cloud(b, x, y, k, low, h) {
    b.at(x, y, k, () => {
      const d = "M-38 0C-50 0 -50 -15 -37 -16C-37 -30 -18 -34 -12 -25C-7 -41 19 -40 21 -23C32 -28 44 -19 39 -10C49 -8 47 0 38 0Z";
      b.sheet(d, b.fade(0, -36, 0, 2, ["#ffffff", "#fffdf6", low || "#cfe4f3"]), h === undefined ? 2.4 : h);
      b.fill("M-34 -1C-30 -13 -14 -14 -9 -7C-3 -18 14 -17 17 -7C24 -12 34 -9 35 -1Z", low ? low + "99" : "rgba(190,217,238,.55)");
    });
  }
  // A folded paper mountain: bright side, dark side, and a crease or two.
  function peak(b, x, top, left, right, base, [lit, mid, dark], snow) {
    const h = base - top, p = `M${x - left} ${base}L${x - left * 0.42} ${top + h * 0.5}L${x - left * 0.3} ${top + h * 0.42}L${x} ${top}L${x + right * 0.36} ${top + h * 0.42}L${x + right * 0.5} ${top + h * 0.46}L${x + right} ${base}Z`;
    b.drop(p, 2, 0.35); b.fill(p, b.fade(0, top, 0, base, [lit, lit, mid]));
    b.fill(`M${x} ${top}L${x + right * 0.36} ${top + h * 0.42}L${x + right * 0.5} ${top + h * 0.46}L${x + right} ${base}H${x + right * 0.1}L${x + right * 0.2} ${top + h * 0.72}L${x - left * 0.08} ${top + h * 0.4}Z`, dark);
    b.fill(`M${x - left * 0.3} ${top + h * 0.42}L${x - left * 0.18} ${top + h * 0.7}L${x - left * 0.38} ${base}H${x - left * 0.62}Z`, mid);
    if (snow) {
      const [s1, s2] = snow, y = top + h * 0.3;
      b.fill(`M${x} ${top - 0.6}L${x - left * 0.24} ${y + h * 0.05}L${x - left * 0.14} ${y}L${x - left * 0.07} ${y + h * 0.1}L${x - left * 0.02} ${y - h * 0.02}L${x + right * 0.1} ${y + h * 0.08}L${x + right * 0.16} ${y - h * 0.02}L${x + right * 0.28} ${y + h * 0.04}Z`, s1);
      b.fill(`M${x} ${top - 0.6}L${x + right * 0.28} ${y + h * 0.04}L${x + right * 0.16} ${y - h * 0.02}L${x + right * 0.1} ${y + h * 0.08}L${x + right * 0.02} ${y}Z`, s2);
    }
  }

  // ---------- desert things ----------
  const CACTUS = ["#17604f", "#3c9a63", "#a9d96f"], AGAVE = ["#1f6b66", "#4fa88c", "#b5e4ae"], PALM = ["#14694a", "#3a9c4c", "#b7dd57"];
  const petals = (b, x, y, k, tone) => {
    const [dark, body, lit] = tone || ["#c23a72", "#f56f97", "#ffc0cc"];
    b.at(x, y, k, () => {
      for (const [a, col] of [[-0.95, dark], [0.95, dark], [-0.5, body], [0.5, body], [0, lit]]) b.at(0, 0, 1, () => b.fill("M0 1C-4 -2 -3.500 -8 0 -10C3.500 -8 4 -2 0 1Z", col), false, a);
      b.dot(0, -1.5, 1.6, "#ffd54a");
    });
  };
  // A round-armed cactus, about 60 tall at scale 1.
  function cactus(b, x, y, k, kind, flip) {
    b.at(x, y, k, () => {
      const c = b.c, [dark, body, lit] = CACTUS, tall = kind ? 44 : 56;
      const arms = [["M-1 -20H-13Q-19 -20 -19 -27V-37", 8.5, -19], ["M1 -28H12Q18 -28 18 -35V-47", 8, 18], [`M0 -3V${-tall}`, 15, 0]];
      if (kind === 2) arms.splice(0, 1);
      b.glow(2, 0, 20, 5, 0, "110,50,20", 0.45);
      for (const [d, w, m] of arms) {
        c.save(); c.translate(1.2, 1.8); b.line(d, w + 2.6, "rgba(70,30,40,.16)"); b.line(d, w + 1, "rgba(70,30,40,.2)"); c.restore();
        b.line(d, w, b.fade(m - w / 2, 0, m + w / 2, 0, [lit, body, body, dark]));
        c.save(); c.globalAlpha = 0.5;
        for (const q of w > 10 ? [-0.5, 0, 0.5] : [0]) b.at(q * w * 0.52, w > 10 ? 3 : 0, 1, () => b.line(d, 1, q < 0 ? "#dff3a0" : dark));
        c.restore();
      }
      petals(b, 0, -tall - 6, 0.85); petals(b, 18, -50, 0.62);
      if (kind !== 2) petals(b, -19, -40, 0.6, ["#d9782a", "#ffb13d", "#ffe69a"]);
    }, flip);
  }
  function barrel(b, x, y, k) {
    b.at(x, y, k, () => {
      b.glow(2, 0, 19, 5, 0, "110,50,20", 0.45);
      const p = b.sheet("M0 -24C15 -24 18 -14 17 -8C16 0 9 2 0 2C-9 2 -16 0 -17 -8C-18 -14 -15 -24 0 -24Z", b.fade(-14, -20, 14, 0, [CACTUS[2], CACTUS[1], CACTUS[0]]), 1.6);
      b.inside(p, () => { for (const q of [-13, -7.5, 0, 7.5, 13]) b.line(`M${q * 0.3} -25Q${q * 1.25} -11 ${q * 0.5} 3`, 1.2, q < 0 ? "rgba(235,250,170,.6)" : "rgba(10,70,60,.45)"); });
      petals(b, -5, -21, 0.65); petals(b, 5, -21, 0.65); petals(b, 0, -22, 0.8);
    });
  }
  function pear(b, x, y, k, flip) {
    b.at(x, y, k, () => {
      b.glow(2, 0, 22, 5, 0, "110,50,20", 0.45);
      for (const [px, py, rx, ry, a] of [[-13, -26, 8, 11, -0.5], [13, -28, 8.5, 12, 0.45], [0, -12, 11, 14, 0], [-3, -40, 7, 9.5, -0.1], [21, -45, 5.5, 7.5, 0.7]]) b.at(px, py, 1, () => {
        b.sheet(oval(0, 0, rx, ry), b.fade(-rx, -ry, rx, ry, [CACTUS[2], CACTUS[1], CACTUS[1], CACTUS[0]]), 1.4);
        b.fill(oval(-3, -4, 0.8) + oval(3, -2, 0.8) + oval(-1, 3, 0.8) + oval(4, 5, 0.8) + oval(-5, 4, 0.8), "#f4f7c0");
      }, false, a);
      petals(b, -18, -34, 0.6); petals(b, -4, -48, 0.7); petals(b, 25, -51, 0.55, ["#d9782a", "#ffb13d", "#ffe69a"]);
    }, flip);
  }
  function agave(b, x, y, k, tone) {
    const g = tone || AGAVE;
    b.glow(x, y, 24 * k, 6 * k, 0, "110,50,20", 0.4);
    for (const a of [-1.35, 1.35, -0.95, 0.95, -0.55, 0.55, -0.2, 0.24]) blade(b, x + a * 4 * k, y, (34 - Math.abs(a) * 5) * k, 5.2 * k, a, g);
  }
  // One palm leaf, bending down from 0,0
  function frond(b, x, y, len, turn, flip, tone) {
    b.at(x, y, 1, () => {
      const at = (t) => [2 * (1 - t) * t * 0.55 * len + t * t * len, 2 * (1 - t) * t * -0.42 * len + t * t * 0.2 * len];
      let d = "M0 -1", rib = "M0 0";
      for (let i = 1; i <= 8; i++) { const q = at(i / 8); d += `L${n1(q[0])} ${n1(q[1] - 1.4)}`; rib += `L${n1(q[0])} ${n1(q[1])}`; }
      for (let i = 8; i > 0; i--) {
        const t = i / 8, a = at(t), m = at(t - 0.075), w = Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.86 + 0.15) * len * 0.24;
        d += `L${n1(a[0] - 1)} ${n1(a[1] + w)}L${n1(m[0])} ${n1(m[1] + w * 0.4)}`;
      }
      b.sheet(d + "Z", b.fade(0, -len * 0.25, len * 0.6, len * 0.35, [tone[2], tone[1], tone[0]]), 1.8);
      b.line(rib, 1, "rgba(240,250,170,.75)");
    }, flip, flip ? -turn : turn);
  }
  function palm(b, x, y, k, lean, flip) {
    b.at(x, y, k, () => {
      const L = lean === undefined ? 14 : lean, bark = ["#7a4326", "#b97840", "#f2bd77"];
      b.glow(2, 0, 20, 5, 0, "110,50,20", 0.45);
      const p = b.sheet(`M-6 1Q-3 -34 ${L - 3} -66L${L + 3} -66Q5 -34 7 1Q0 4 -6 1Z`, b.fade(-7, 0, 12, 0, [bark[2], bark[1], bark[0]]), 1.8);
      b.inside(p, () => { for (let i = 0; i < 9; i++) b.line(`M-9 ${-i * 7.5 - 2}Q${L * i / 10 + 1} ${-i * 7.5 + 2} ${L + 9} ${-i * 7.5 - 4}`, 1.2, i % 2 ? "rgba(80,36,18,.55)" : "rgba(255,226,160,.5)"); });
      for (const [a, len, m] of [[0.5, 40, 1], [0.55, 38, -1], [-0.1, 44, -1], [-0.05, 45, 1], [-0.62, 36, 1], [-0.68, 34, -1], [-1.15, 24, 1]]) frond(b, L, -66, len, a, m < 0, PALM);
      b.dot(L - 3, -62, 3, "#8a4a2a"); b.dot(L + 3, -61, 3, "#a85e36");
    }, flip);
  }
  // Layers of coloured sandstone inside any outline.
  function strata(b, p, x0, x1, y0, y1, tone, k, h) {
    const [dark, body, lit] = tone, c = b.c, inks = [lit, body, "#fff0c8", body, dark, lit, body];
    b.drop(p, h === undefined ? 5 * k : h, 0.5);
    c.save(); c.translate(b.light[0] * 1.6 * k, b.light[1] * 1.6 * k); b.fill(p, "#ffe2ad"); c.restore();
    b.fill(p, body);
    b.inside(p, () => {
      const bands = { [lit]: "", [dark]: "", "#fff0c8": "" }; let folds = "";
      for (let y = y0 + b.span(4, 12) * k, i = Math.floor(b.rnd() * 7); y < y1; i++) {
        const tall = b.span(7, 19) * k, col = inks[i % 7], deep = tall * (col === "#fff0c8" ? 0.35 : 1), pts = [];
        for (let x = x0 - 8 * k; x <= x1 + 14 * k; x += 15 * k) pts.push([x, y + (b.rnd() - 0.5) * 4 * k]);
        const low = pts.map((q) => [q[0], q[1] + deep]);
        if (col !== body) bands[col] += flow(pts) + flow(low.slice().reverse(), "L") + "Z";
        folds += flow(low); y += deep;
      }
      for (const col in bands) { c.globalAlpha = col === dark ? 0.5 : 0.75; b.fill(bands[col], col); }
      c.globalAlpha = 0.3; b.line(folds, 1.3 * k, dark);
      c.globalAlpha = 1;
    });
  }
  // A boulder with folded faces
  function boulder(b, x, y, k, tone, flip) {
    const [dark, body, lit] = tone;
    b.at(x, y, k, () => {
      b.glow(2, 0, 24, 6, 0, "60,30,40", 0.4);
      const p = b.sheet(cut([[-20, 1], [-19, -12], [-10, -23], [5, -25], [17, -15], [21, 1]], 5), body, 1.8, lit, 1.2);
      b.inside(p, () => { b.fill("M-24 -8L-9 -13L4 -27H-24Z", lit); b.fill("M4 -27L8 -12L6 4H26V-27Z", dark); b.fill("M-9 -13L8 -12L6 4H-14Z", body); b.line("M-9 -13L8 -12", 0.8, lit); });
    }, flip);
  }
  function jar(b, x, y, k, tone) {
    const [dark, body, lit] = tone || ["#9d4327", "#d9703f", "#ffb377"];
    b.at(x, y, k, () => {
      b.glow(1, 0, 13, 4, 0, "90,40,20", 0.45);
      const p = b.sheet("M-5 -25H5L4 -20C14 -16 13 -3 6 1Q0 3 -6 1C-13 -3 -14 -16 -4 -20Z", b.fade(-11, 0, 11, 0, [lit, body, dark]), 1.4);
      b.inside(p, () => { b.fill("M-14 -14H14V-8H-14Z", "#fff0cf"); b.line("M-13 -11l3 -2l3 2l3 -2l3 2l3 -2l3 2l3 -2l3 2l3 -2", 1.2, "#2ea6a6"); });
      b.fill("M-7 -27H7V-23.500H-7Z", b.fade(-7, 0, 7, 0, [lit, body, dark]));
    });
  }
  const spark4 = (x, y, r) => `M${x} ${y - r}Q${x + r * 0.16} ${y - r * 0.16} ${x + r} ${y}Q${x + r * 0.16} ${y + r * 0.16} ${x} ${y + r}Q${x - r * 0.16} ${y + r * 0.16} ${x - r} ${y}Q${x - r * 0.16} ${y - r * 0.16} ${x} ${y - r}Z`;
  // Sun or moon: a stack of paper discs
  function disc(b, x, y, r, rgb, core, halo) {
    for (const [k, a] of [[2.9, 0.14], [2.15, 0.2], [1.5, 0.32]]) b.dot(x, y, r * k, `rgba(${halo || rgb},${a})`);
    b.glow(x, y, r * 2, r * 2, 0, rgb, 0.6); b.drop(oval(x, y, r, r), 2, 0.35); b.fill(oval(x, y, r, r), b.fade(x - r, y - r, x + r, y + r, core));
  }


  // ------------------------------------------------------------ the play boards
  // Every board is the same stage: sky, far view, a clear floor, wings on both sides that
  // march away to the horizon, a roof over the top corners and big plants in the bottom corners.
  function stage(b, W, H, hz) {
    const cx = W / 2;
    return {
      cx,
      // Work on one side of the board. x is always the distance from that edge.
      side(s, fn) { b.c.save(); if (s > 0) { b.c.translate(W, 0); b.c.scale(-1, 1); } fn(s); b.c.restore(); },
      // The edge of the floor, from the horizon (t = 0) to the side of the screen (t = 1).
      edge: (t) => ({ x: cx - 15 - (cx - 23) * Math.pow(t, 0.7), y: hz + 2 + 124 * Math.pow(t, 2.1) }),
      floor: () => `M0 ${hz + 5}Q${cx} ${hz - 4} ${W} ${hz + 5}V${H}H0Z`,
    };
  }
  function beams(b, list, rgb) {
    const c = b.c;
    c.save(); c.globalCompositeOperation = "screen";
    for (const [x, y, x1, x2, y2, a, w] of list) for (const q of [1, 0.55]) {
      c.fillStyle = b.fade(x, y, (x1 + x2) / 2, y2, [`rgba(${rgb},${a * 0.6})`, `rgba(${rgb},${a * 0.3})`, `rgba(${rgb},0)`]);
      const m = (x1 + x2) / 2, half = ((x2 - x1) / 2) * q, top = (w || 7) * q;
      c.beginPath(); c.moveTo(x - top, y); c.lineTo(x + top, y); c.lineTo(m + half, y2); c.lineTo(m - half, y2); c.fill();
    }
    c.restore();
  }

  const BOARDS = {
    // ---------- 1: an avenue of tall trees
    1(b, W, H, hz) {
      const c = b.c, T = stage(b, W, H, hz), { cx } = T, { rnd, span } = b;
      b.shade = "4,34,20";
      b.fill(`M0 0H${W}V${hz + 20}H0Z`, b.fade(0, 0, 0, hz + 6, ["#2b86ee", "#4aa8f6", "#97d6fb", "#e6f7ee"]));
      b.glow(cx - 34, hz - 92, 120, 100, 0, "255,250,214", 0.75);
      cloud(b, cx + 52, hz - 74, 0.62); cloud(b, cx - 44, hz - 50, 0.5); cloud(b, cx + 10, hz - 112, 0.42);
      const mint = ["#d9f5e4", "#a9dccd", "#7cc0bb"];
      peak(b, cx - 58, hz - 32, 52, 50, hz + 8, ["#c3ecdf", "#9ad3c9", "#80c0c0"]); peak(b, cx + 68, hz - 36, 56, 54, hz + 8, ["#c3ecdf", "#9ad3c9", "#80c0c0"]);
      peak(b, cx + 6, hz - 60, 66, 70, hz + 8, mint, ["#ffffff", "#d5eef0"]);
      for (const [y, r, tone] of [[-9, 9, ["#86c9b4", "#a8dcc0"]], [-2, 7, ["#5fae8d", "#8ccf9c"]]]) {   // the far edge of the wood
        const pts = []; for (let x = cx - 100; x <= cx + 100; x += r * 1.5) pts.push([x, hz + y - rnd() * r * 0.8]);
        b.sheet(scallop(pts, 0.56) + `V${hz + 12}H${cx - 100}Z`, b.fade(0, hz + y - r, 0, hz + 8, [tone[1], tone[0]]), 1.4);
      }

      // the clearing: calm, lighter in the middle
      b.fill(T.floor(), b.fade(0, hz, 0, H, ["#d3ea62", "#aedb44", "#98d037", "#8cc931", "#7fbd2d"]));
      b.glow(cx, hz + (H - hz) * 0.42, W * 0.46, (H - hz) * 0.5, 0, "206,240,96", 0.34);
      for (let i = 0; i < 20; i++) {     // sunlight that fell through the leaves, mostly near the sides
        const q = rnd(), y = hz + 12 + Math.pow(q, 1.3) * (H - hz), k = 0.35 + q * 0.95, s = i % 2 ? 1 : -1;
        b.glow(cx + s * W * span(0.16, 0.46), y, 46 * k * span(0.8, 1.4), 9 * k, -0.55, "246,252,132", span(0.3, 0.55));
      }
      for (let i = 0; i < 9; i++) b.glow(cx + (rnd() - 0.5) * W * 0.9, hz + 50 + rnd() * (H - hz), span(50, 90), 15, -0.55, "70,150,30", 0.1);

      for (const s of [-1, 1]) T.side(s, () => {
        b.light = [0.55, 0.62];
        // the dark of the wood behind the trunks, with a leafy top
        const back = [[-20, hz - 170], [30, hz - 118], [60, hz - 84], [84, hz - 62], [104, hz - 47], [121, hz - 35], [136, hz - 26], [149, hz - 19], [160, hz - 13], [169, hz - 9], [cx - 17, hz - 5]];
        let d = scallop(back, 0.58);
        for (let t = 0; t <= 1.001; t += 0.1) { const e = T.edge(t); d += `L${e.x} ${e.y}`; }
        b.fill(d + `L-20 ${hz + 140}Z`, b.fade(0, 0, cx - 14, 0, ["#07301f", "#0f4a2f", "#2a7a5c", "#7fc6a4"]));
        // a lip of taller grass along the wood
        const lip = [];
        for (let t = 0.12; t <= 1.02; t += 0.05) { const e = T.edge(t); lip.push([e.x + 3 + 16 * t * t, e.y + 1 + 5 * t]); }
        for (let y = hz + 142; y < H + 20; y += 17) lip.push([25 + 7 * Math.sin(y * 0.045 + s), y]);
        b.sheet(scallop(lip, 0.62) + `H-10V${hz}Z`, b.fade(0, hz, 0, hz + 260, ["#a5d84c", "#6fb82f", "#58a52a"]), 3);

        // the avenue, far to near
        const n = 13;
        for (let i = 0; i <= n; i++) {
          const t = i / n, e = T.edge(t * 0.95), k = 0.1 + Math.pow(t, 1.35) * 0.95, x = e.x - 15 * k, foot = e.y - 1, tall = 122 * k;
          const tones = t < 0.25 ? [LEAF.haze, LEAF.haze, LEAF.haze] : t < 0.55 ? [LEAF.far, LEAF.far, LEAF.mid] : [LEAF.deep, LEAF.mid, LEAF.sun];
          trunk(b, x, foot - tall * 0.6, foot, 24 * k, 1, t < 0.25 ? ["#64836a", "#93a27a", "#c9cb96"] : BARK);
          crown(b, x, foot - tall, 50 * k, tones);
          const g = t < 0.3 ? LEAF.haze : t < 0.6 ? LEAF.far : LEAF.bush;
          shrub(b, e.x + 2 * k, e.y + 3 * k, 15 * k * span(0.85, 1.2), g);
          if (i > 5) shrub(b, e.x - 22 * k, e.y + 2 * k, 21 * k, LEAF.far);
          if (i === 7 || i === 10) toadstool(b, e.x + 17 * k, e.y + 5 * k, 0.8 * k);
          if (i === 6 || i === 9 || i === 11) flower(b, e.x + 13 * k, e.y - 2 * k, 0.85 * k);
        }

        // the great tree at the edge
        const foot = hz + 190;
        b.sheet(`M0 ${hz + 118}C18 ${hz + 46} 32 ${hz - 6} 68 ${hz - 68}L84 ${hz - 60}C54 ${hz - 14} 44 ${hz + 36} 30 ${hz + 112}Z`, b.fade(8, hz, 56, hz + 26, ["#8a4a24", "#c07a3c", "#f3b766"]), 3);
        b.line(`M30 ${hz + 84}C38 ${hz + 24} 50 ${hz - 16} 80 ${hz - 62}`, 1.6, "#ffd592");
        trunk(b, 6, hz - 52, foot, 50, 1);

        if (s < 0) {        // somebody lives here
          b.at(13, hz + 118, 1, () => {
            b.sheet("M-13 24V4C-13 -15 13 -15 13 4V24Z", "#6b371d", 1.5, "#e3a25c", 1.4);
            b.fill("M-10 24V4C-10 -11 10 -11 10 4V24Z", b.fade(-10, 0, 10, 0, ["#e0524e", "#f4786a"])); b.line("M-3.500 -5V24M3.500 -6V24", 0.9, "#b93c40");
            b.dot(6.5, 9, 1.5, "#ffd968"); b.fill(oval(0, 0, 3.2, 3.6), "#ffeaa0"); b.line("M0 -3.500V3.500M-3 0H3", 0.9, "#b93c40");
          });
          b.glow(15, hz + 118, 15, 15, 0, "255,232,140", 0.55);
        } else {            // two eyes in a knot hole
          b.at(17, hz + 88, 1, () => { b.sheet(oval(0, 0, 10, 12), "#3a1c12", 0, "#e3a25c", 1.6); for (const x of [-3.6, 3.6]) { b.dot(x, 1, 3, "#fff6c9"); b.dot(x + 0.5, 1.4, 1.7, "#2e1a17"); } });
        }

        // the roof: bright fringe first, then bigger and darker clumps piled toward the corner
        const rows = [[1, 17, LEAF.sun, 13], [0.88, 24, LEAF.sun, 10], [0.73, 31, LEAF.mid, 8], [0.55, 39, LEAF.mid, 6], [0.33, 48, LEAF.deep, 4], [0.05, 58, LEAF.deep, 2]];
        const roof = Math.max(hz - 6, 44), reach = cx - 24;
        for (const [k, r, tone, m] of rows) for (let j = 0; j < m; j++) {
          const q = j / (m - 1);
          clump(b, reach * Math.pow(1 - q, 0.8) * k - 4 + (rnd() - 0.5) * 10, roof * Math.pow(q, 0.62) * k - 12 + (rnd() - 0.5) * 9, r * span(0.85, 1.15), tone, false, j % 2);
        }

        // hedges down the side, in groups so it never looks like a pattern
        const put = (q) => foot + q * (H - foot);
        for (let y = foot - 30, i = 0; y < H + 30; y += 30, i++) clump(b, -6 + 6 * Math.sin(i * 2.1), y, span(28, 34), LEAF.deep, false, i % 2);
        for (let y = foot - 14, i = 0; y < H + 24; y += 25, i++) clump(b, 1 + 7 * Math.sin(i * 1.7 + s), y + 6, [22, 17, 25, 19, 21][i % 5], [LEAF.bush, LEAF.mid, LEAF.bush, LEAF.sun, LEAF.far][i % 5], false, i % 2);
        if (s < 0) {
          toadstool(b, 14, put(0.02), 1.05); toadstool(b, 27, put(0.03) + 5, 0.6, ["#d98a2c", "#ffbe4a", "#ffe08a"]); flower(b, 9, put(0.17), 1); flower(b, 20, put(0.2), 0.7, "#ffd9e4", "#ff9d3c");
          toadstool(b, 9, put(0.42), 1.15); tuft(b, 28, put(0.43), 0.9, "#3f9a30"); flower(b, 12, put(0.56), 0.95); toadstool(b, 20, put(0.68), 0.62, ["#8a5fc0", "#b58be0", "#dcc4f7"]);
        } else {
          flower(b, 12, put(0), 1); toadstool(b, 14, put(0.15), 1.2); toadstool(b, 29, put(0.16) + 3, 0.55); flower(b, 14, put(0.31), 0.8, "#ffd9e4", "#ff9d3c"); flower(b, 23, put(0.34), 0.62);
          toadstool(b, 12, put(0.55), 0.85, ["#d98a2c", "#ffbe4a", "#ffe08a"]); tuft(b, 27, put(0.56), 0.9, "#3f9a30"); flower(b, 9, put(0.7), 1);
        }
        // the corner nearest to you
        const big = s < 0 ? 1 : 0.86;
        for (const [x, y, len, wide, turn] of [[4, 0, 96, 19, 0.1], [22, 6, 84, 18, 0.55], [30, 14, 70, 16, 0.98]]) blade(b, x * big, H + y, len * big, wide * big, turn, ["#0d4d2c", "#23803a", "#5fb648"]);
        shrub(b, 10, H + 14, 40 * big, LEAF.mid, LEAF.deep); shrub(b, 58 * big, H + 22, 28 * big, LEAF.bush, LEAF.far);
        flower(b, 26 * big, H - 24, 1.7 * big); flower(b, 54 * big, H - 8, 1.1 * big, "#ffd9e4", "#ff9d3c");
      });

      for (let i = 0; i < 9; i++) { const q = 0.1 + rnd() * 0.8; tuft(b, cx + (rnd() - 0.5) * (W - 110), hz + q * (H - hz), 0.45 + q * 0.5, "#72b52e"); }
      beams(b, [[cx - 40, hz - 104, -40, 46, hz + 150, 0.62, 9], [cx - 26, hz - 100, 60, 104, hz + 130, 0.4, 6], [cx - 8, hz - 100, 170, 236, hz + 190, 0.34, 7], [cx + 30, hz - 100, W - 70, W + 10, hz + 140, 0.46, 9]], "255,246,150");
      for (let i = 0; i < 18; i++) b.glow(cx + (rnd() - 0.5) * W * 0.94, hz - 50 + rnd() * 190, 3.2, 3.2, 0, "255,248,170", 0.95);
    },
  };

  // Paint the backdrop of a play board.
  // o: { land, w, h: canvas size in pixels, k: pixels per board unit, horizon: where the ground starts, in pixels }
  function board(cv, o) {
    const { w, h, horizon } = o, c = cv.getContext("2d"), u = Math.min(w, h * 0.62) / 390, b = Brush(c, u, 23);
    c.setTransform(u, 0, 0, u, 0, 0); c.imageSmoothingQuality = "medium";
    (BOARDS[(o.land && o.land.id) || o.land || 1] || BOARDS[1])(b, w / u, h / u, horizon / u);
    paperGrain(c, w, h, u);
  }

  // The tooth of the paper: short fibres and specks, made once.
  let tooth = null;
  function paperGrain(c, w, h, u, y) {
    if (!tooth) {
      tooth = document.createElement("canvas"); tooth.width = tooth.height = 256;
      const g = tooth.getContext("2d"), b = Brush(g, 1, 5), { rnd } = b;
      g.lineWidth = 1.1; g.lineCap = "round";
      for (let i = 0; i < 2600; i++) {
        const x = rnd() * 256, y0 = rnd() * 256, a = rnd() * 7, l = 1 + rnd() * 3;
        g.strokeStyle = i % 2 ? `rgba(255,255,255,${0.05 + rnd() * 0.17})` : `rgba(30,20,40,${0.03 + rnd() * 0.11})`;
        for (const dx of [0, -256]) for (const dy of [0, -256]) { if ((dx && x < 248) || (dy && y0 < 248)) continue; g.beginPath(); g.moveTo(x + dx, y0 + dy); g.lineTo(x + dx + Math.cos(a) * l, y0 + dy + Math.sin(a) * l); g.stroke(); }
      }
    }
    const p = c.createPattern(tooth, "repeat"), k = Math.max(0.6, u * 0.45);
    p.setTransform(new DOMMatrix([k, 0, 0, k, 0, -(y || 0)]));
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 0.5; c.fillStyle = p; c.fillRect(0, 0, w, h); c.restore();
  }

  // ---------- 2: a canyon, seen through a great stone arch
  BOARDS[2] = function (b, W, H, hz) {
    const c = b.c, T = stage(b, W, H, hz), { cx } = T, { rnd, span } = b;
    b.shade = "92,34,30";
    b.fill(`M0 0H${W}V${hz + 20}H0Z`, b.fade(0, 0, 0, hz + 6, ["#1c9cc4", "#5fc6d6", "#c9e9df", "#ffeac2", "#ffc49a"]));
    disc(b, cx + 16, hz - 50, 25, "255,246,190", ["#ffffff", "#fff3b8", "#ffd86a"]);
    cloud(b, cx - 52, hz - 82, 0.5, "#ffd9b0"); cloud(b, cx + 74, hz - 96, 0.42, "#ffd9b0"); cloud(b, cx + 60, hz - 30, 0.36, "#ffd9b0");
    // far mesas and a stone window
    const mesa = (x, w, h, tone, k) => strata(b, cut([[x - w, hz + 10], [x - w * 0.72, hz - h * 0.45], [x - w * 0.6, hz - h * 0.5], [x - w * 0.5, hz - h], [x + w * 0.46, hz - h], [x + w * 0.56, hz - h * 0.42], [x + w * 0.74, hz - h * 0.36], [x + w, hz + 10]], 5), x - w, x + w, hz - h, hz + 10, tone, k, 2);
    mesa(cx + 74, 40, 46, ROCK.far, 0.5); mesa(cx - 10, 30, 24, ROCK.far, 0.45); mesa(cx - 84, 46, 58, ROCK.far, 0.5);
    strata(b, cut([[cx - 76, hz + 12], [cx - 72, hz - 40], [cx - 62, hz - 62], [cx - 24, hz - 60], [cx - 12, hz - 38], [cx - 9, hz + 12], [cx - 23, hz + 12], [cx - 25, hz - 22, 12], [cx - 40, hz - 40, 12], [cx - 54, hz - 24, 12], [cx - 55, hz + 12]], 9), cx - 80, cx - 4, hz - 62, hz + 12, ROCK.mid, 0.6, 2.5);
    const dune = (y, h, cols, from, to) => b.sheet(flow([[from, hz + 12], [from + 20, hz + y], [(from + to) / 2, hz + y - h], [to - 20, hz + y + 2], [to, hz + 12]]) + "Z", b.fade(0, hz + y - h, 0, hz + 10, cols), 1.6);
    dune(0, 8, ["#ffe3a6", "#f2b878"], cx - 30, cx + 130); dune(3, 6, ["#ffecba", "#f6c98a"], cx - 130, cx + 40);

    // the sand: calm, brighter in the middle
    b.fill(T.floor(), b.fade(0, hz, 0, H, ["#ffeebb", "#fae0a4", "#f4d08f", "#edc27e", "#e4b36c"]));
    b.glow(cx, hz + (H - hz) * 0.42, W * 0.46, (H - hz) * 0.5, 0, "255,243,200", 0.42);
    // a small oasis far down the canyon
    b.fill(oval(cx + 46, hz + 13, 40, 8), "#e2b46f"); b.fill(oval(cx + 46, hz + 12.5, 36, 6.6), b.fade(0, hz + 6, 0, hz + 19, ["#8cebdc", "#26b3bd"])); b.line(`M${cx + 24} ${hz + 11}h16m8 3h20m-34 2.500h14`, 1.1, "rgba(255,255,255,.75)");
    palm(b, cx + 80, hz + 13, 0.42, 14, true); palm(b, cx + 70, hz + 9, 0.32, 12); agave(b, cx + 14, hz + 16, 0.24);
    for (let i = 0; i < 26; i++) {     // wind ripples
      const q = i / 26, y = hz + 24 + Math.pow(q, 1.2) * (H - hz - 24), w = (26 + q * 60) * span(0.7, 1.3), x = cx + (rnd() - 0.5) * (W - 60), k = 0.6 + q;
      b.line(`M${x - w} ${y}q${w * 0.5} ${-5 * k} ${w} 0t${w} ${-1 * k}`, 1.6 * k, "rgba(203,140,72,.17)"); b.line(`M${x - w} ${y + 2 * k}q${w * 0.5} ${-5 * k} ${w} 0t${w} ${-1 * k}`, 1.3 * k, "rgba(255,250,222,.4)");
    }

    for (const s of [-1, 1]) T.side(s, () => {
      b.light = [0.6, -0.5];
      const wall = (x, y, h, tone, k) => {   // one slab of canyon with ledges
        const pts = [[-30, y + 8], [x + 5 * k, y + 5 * k], [x + 2 * k, y - h * 0.16], [x - 7 * k, y - h * 0.24], [x - 5 * k, y - h * 0.5], [x + 1 * k, y - h * 0.56], [x - 2 * k, y - h * 0.7], [x - 13 * k, y - h * 0.76], [x - 14 * k, y - h], [x - 40 * k, y - h * 1.03], [-30, y - h * 0.97]];
        strata(b, cut(pts, 6 * k), -30, x + 6 * k, y - h * 1.03, y + 8, tone, k);
      };
      for (let i = 0; i <= 7; i++) {
        const t = i / 7, e = T.edge(t * 0.97), k = 0.2 + t * 0.8, h = 22 + 150 * Math.pow(t, 1.25) + (i % 2) * 16 * k;
        wall(e.x, e.y, h, t < 0.22 ? ROCK.far : t < 0.55 ? ROCK.mid : ROCK.near, k);
        b.glow(e.x - 4 * k, e.y + 3 * k, 26 * k, 5 * k, 0, "150,70,40", 0.4);
        const px = e.x + 5 * k, py = e.y + 5 * k;
        if (i === 1) cactus(b, px, py, 0.26, 1);
        if (i === 2) agave(b, px, py, 0.42);
        if (i === 3) { if (s < 0) cactus(b, px, py + 2, 0.5, 0); else palm(b, px - 6, py + 1, 0.62, 12); }
        if (i === 4) { if (s < 0) barrel(b, px + 2, py + 4, 0.55); else cactus(b, px + 2, py + 5, 0.62, 1); }
        if (i === 5) { if (s < 0) pear(b, px - 2, py + 6, 0.74); else agave(b, px, py + 6, 0.72); }
        if (i === 6 && s > 0) barrel(b, px - 2, py + 12, 0.8);
      }
      // the arch overhead
      const foot = hz + 176, R = Math.max(hz, 50);
      const arch = cut([[-30, foot + 20], [36, foot + 4], [32, foot - 34], [22, foot - 44], [27, foot - 104], [40, foot - 116], [36, hz + 6], [50, hz - 12], [54, R * 0.76], [82, R * 0.68], [88, R * 0.46], [120, R * 0.4], [126, R * 0.22], [cx - 34, R * 0.17], [cx - 30, -30], [-30, -30]], 13);
      strata(b, arch, -30, cx - 20, -20, foot + 10, ROCK.near, 1.25, 9);
      b.inside(arch, () => { b.fill(`M-30 -30H${cx}V${hz * 0.5}H-30Z`, b.fade(0, 0, 0, hz * 0.5, ["rgba(96,30,44,.55)", "rgba(96,30,44,0)"])); b.fill(`M-30 0H60V${H}H-30Z`, b.fade(0, 0, 44, 0, ["rgba(96,30,44,.5)", "rgba(96,30,44,0)"])); });
      // flowers spilling over the rock
      const spill = s < 0 ? [[118, R * 0.3, 13], [96, R * 0.4, 16], [104, R * 0.52, 11], [76, R * 0.6, 17], [84, R * 0.74, 12], [58, R * 0.72, 17], [60, R * 0.9, 13], [44, R * 0.88, 15], [46, R * 1.04, 11], [30, R * 0.96, 18], [70, R * 0.42, 20], [44, R * 0.6, 22], [16, R * 0.74, 24]] : [[70, R * 0.68, 13], [54, R * 0.76, 16], [58, R * 0.9, 11], [38, R * 0.84, 18], [40, R * 1.02, 12], [22, R * 0.94, 17], [28, R * 0.7, 20], [8, R * 0.8, 24]];
      b.light = [0.5, 0.6];
      spill.forEach(([x, y, r], i) => clump(b, x, y, r, i % 4 === 3 ? LEAF.mid : LEAF.rose, false, i % 2));
      b.light = [0.6, -0.5];

      // ledges and gardens down the side
      const put = (q) => foot + q * (H - foot);
      const shelf = (y, w, h) => strata(b, cut([[-30, y + 6], [w + 3, y + 3], [w, y - h * 0.5], [w - 6, y - h * 0.56], [w - 7, y - h], [-30, y - h - 3]], 6), -30, w + 4, y - h, y + 6, ROCK.near, 0.9, 5);
      const foothill = [], drift = [];     // the canyon wall runs on down the side, with sand blown against it
      for (let y = foot - 40, i = 0; y < H + 60; y += 34, i++) foothill.push([i ? 10 + 5 * Math.sin(i * 1.9 + s) : -30, y]);
      for (let y = foot - 6, i = 0; y < H + 60; y += 46, i++) drift.push([i ? 25 + 9 * Math.sin(i * 1.3 + s * 1.4) : 4, y]);
      const run = flow(drift);
      b.glow(20, (foot + H) / 2, 34, (H - foot) * 0.62, 0, "150,70,40", 0.28);
      b.sheet(run + `H-30V${foot - 6}Z`, b.fade(0, 0, 36, 0, ["#d99a55", "#f3c987", "#ffe9b8"]), 2.2);
      const side = b.path(flow(foothill) + `H-30V${foot - 40}Z`);
      strata(b, side, -30, 18, foot - 40, H + 20, ROCK.near, 1, 4);
      b.inside(side, () => b.fill(`M-30 0H20V${H}H-30Z`, b.fade(0, 0, 18, 0, ["rgba(96,30,44,.55)", "rgba(96,30,44,.12)"])));
      if (s < 0) {
        cactus(b, 12, put(0.16), 0.95, 1); shelf(put(0.2), 25, 26); jar(b, 12, put(0.2) - 20, 0.72); shelf(put(0.42), 20, 60); agave(b, 16, put(0.44), 0.62); shelf(put(0.6), 27, 34); pear(b, 9, put(0.6) - 26, 0.72); flower(b, 29, put(0.62), 0.7, "#ff9db0"); shelf(put(0.82), 19, 58); boulder(b, 18, put(0.84), 0.62, ROCK.near);
      } else {
        shelf(put(0.1), 21, 40); barrel(b, 13, put(0.12), 0.75); shelf(put(0.3), 26, 30); cactus(b, 8, put(0.3) - 22, 0.86, 2); flower(b, 29, put(0.33), 0.72, "#ffb13d", "#a8452c"); shelf(put(0.52), 19, 56); jar(b, 17, put(0.53), 0.8, ["#1f7f86", "#37b0ae", "#a5ead9"]); shelf(put(0.72), 25, 40); agave(b, 13, put(0.73), 0.7); shelf(put(0.94), 21, 48);
      }
      // the corner nearest to you
      const big = s < 0 ? 1 : 0.84;
      boulder(b, 14 * big, H + 12, 2.1 * big, ROCK.near); agave(b, 38 * big, H + 12, 2.2 * big, ["#17625e", "#3f9c84", "#a9dfa9"]); barrel(b, 80 * big, H + 9, 1.1 * big);
      flower(b, 16 * big, H - 40, 1.25 * big, "#ff9db0"); flower(b, 60 * big, H - 7, 1 * big, "#ffc04a", "#b14a30");
    });
    for (let i = 0; i < 7; i++) { const q = 0.12 + rnd() * 0.75; tuft(b, cx + (rnd() - 0.5) * (W - 120), hz + q * (H - hz), 0.4 + q * 0.45, "#cfa255"); }
    beams(b, [[cx + 2, hz - 110, -30, 60, hz + 170, 0.4, 9], [cx + 22, hz - 110, 150, 230, hz + 210, 0.3, 8], [cx + 34, hz - 110, W - 60, W + 20, hz + 140, 0.36, 9]], "255,232,160");
    b.fill(`M0 0H${W}V${H}H0Z`, b.fade(0, H * 0.6, 0, H, ["rgba(200,90,50,0)", "rgba(200,90,50,.13)"]));
  };


  // ---------- landmarks for the map. Each stands on the ground at 0,0, lit from the upper left ----------
  const WOOD = ["#8a4f2c", "#c07c45", "#e9b272"], CREAM = ["#d5ab7c", "#f8dfb4", "#fff8e6"], RED = ["#b93a48", "#ee6058", "#ff9c84"], TEAL = ["#1f7f86", "#37b0ae", "#a5ead9"], VIOLET = ["#6f46a6", "#a276d8", "#cfaef5"], AMBER = ["#c96a24", "#ffad3f", "#ffe08a"];
  const across = (b, x0, x1, tone) => b.fade(x0, 0, x1, 0, [tone[2], tone[1], tone[1], tone[0]]);
  function pane(b, x, y, r, frame) {     // a round lit window
    b.glow(x, y, r * 2.4, r * 2.4, 0, "255,224,120", 0.55); b.fill(oval(x, y, r + 1.6), frame || WOOD[0]); b.fill(oval(x, y, r), "#ffe88f"); b.line(`M${x - r} ${y}h${2 * r}M${x} ${y - r}v${2 * r}`, 1.1, frame || WOOD[0]);
  }
  function door(b, x, y, w, h, tone) {
    b.fill(`M${x - w - 1.6} ${y}V${y - h + w}A${w + 1.6} ${w + 1.6} 0 0 1 ${x + w + 1.6} ${y - h + w}V${y}Z`, WOOD[0]);
    b.fill(`M${x - w} ${y}V${y - h + w}A${w} ${w} 0 0 1 ${x + w} ${y - h + w}V${y}Z`, across(b, x - w, x + w, tone)); b.line(`M${x} ${y - h + 2}V${y - 1}`, 0.9, tone[0]); b.dot(x + w * 0.5, y - h * 0.4, 1.2, "#ffd968");
  }
  function smoke(b, x, y, k) { for (const [dx, dy, r, a] of [[0, 0, 4, 0.9], [4, -9, 5.4, 0.75], [1, -20, 7, 0.55], [8, -32, 8.6, 0.35]]) b.dot(x + dx * k, y + dy * k, r * k, `rgba(255,255,255,${a})`); }
  // The mage's cottage: its roof is a witch's hat.
  function hatHouse(b) {
    b.glow(4, 2, 48, 11, 0, "30,50,20", 0.5);
    b.sheet("M-27 0C-31 -14 -29 -30 -26 -42H26C29 -30 31 -14 27 0Q0 6 -27 0Z", across(b, -28, 28, CREAM), 3);
    b.fill("M-27 0C-28 -4 -28.5 -8 -28.6 -10Q-20 -14 -16 -5L-14 3Q-22 2 -27 0ZM27 0C28 -4 28.5 -8 28.6 -10Q20 -13 17 -5L15 3Q22 2 27 0Z", "#c9b8a2"); b.fill("M-28 -9Q-20 -13 -17 -6Q-22 -5 -28 -5ZM19 -9Q23 -12 28 -9V-5Q22 -4 19 -9Z", "#e6dac6");
    door(b, -5, 3, 8.5, 29, TEAL); pane(b, 15.5, -20, 5.6); b.fill("M8 -11H23V-8H8Z", WOOD[0]); flower(b, 11, -12, 0.42, "#ff9db0"); flower(b, 16, -12.5, 0.42); flower(b, 20.5, -12, 0.42, "#ffd45e", "#d9782a");
    b.sheet("M15 -72V-92H25V-66Z", across(b, 15, 25, ["#8d5a52", "#c48475", "#e9b3a0"]), 1.5); b.fill("M13 -94H27V-90H13Z", "#8d5a52"); smoke(b, 20, -99, 0.8);
    b.sheet("M-48 -34C-42 -46 -24 -52 0 -52C24 -52 42 -46 48 -34C37 -25 -37 -25 -48 -34Z", across(b, -48, 48, VIOLET), 4, "#e6d0ff", 1);
    b.sheet("M-28 -43C-20 -62 -18 -86 -6 -104C-20 -100 -32 -106 -34 -118C-26 -122 -4 -126 8 -112C18 -98 22 -62 28 -43C14 -35 -14 -35 -28 -43Z", across(b, -26, 26, VIOLET), 3, "#e6d0ff", 1);
    b.fill("M8 -112C18 -98 22 -62 28 -43C24 -41 18 -39 12 -38C16 -62 12 -92 0 -114Z", VIOLET[0] + "99");
    b.sheet("M-29 -42C-14 -33 14 -33 29 -42L26 -53C13 -46 -13 -46 -25 -53Z", across(b, -26, 26, ["#4fa68c", "#8fe0c2", "#c9f7e4"]), 1.2);
    b.at(-3, -72, 0.62, () => b.sheet("M4 -12C-9 -8 -10 9 3 13C11 16 19 11 20 4C11 8 0 2 4 -12Z", "#ffd23d", 1.6));
  }
  function mailbox(b) { b.line("M0 0V-18", 3.4, WOOD[0]); b.sheet("M-8 -17V-24Q-8 -30 -1 -30H8Q10 -30 10 -24V-17Z", across(b, -8, 10, RED), 1.4); b.line("M7 -26V-36", 1.8, WOOD[0]); b.fill("M7 -37H14L12 -34L14 -31H7Z", "#ffd23d"); }
  function mushHome(b, tone, kind) {     // a toadstool with somebody inside
    b.glow(4, 1, 34, 8, 0, "30,50,20", 0.5);
    b.sheet("M-17 -34C-14 -18 -22 -8 -20 0Q0 6 20 0C22 -8 14 -18 17 -34Z", across(b, -20, 20, CREAM), 2.4);
    door(b, kind ? 5 : -4, 2.5, 6.4, 21, kind ? AMBER : TEAL); pane(b, kind ? -10 : 11, -16, 3.6);
    b.fill("M-34 -33Q0 -20 34 -33L24 -26Q0 -16 -24 -26Z", "#c89a6d"); for (let i = -3; i <= 3; i++) b.line(`M${i * 5} -21L${i * 8.5} -30`, 0.9, "rgba(110,70,40,.4)");
    const p = b.sheet("M-40 -34C-41 -56 -20 -70 0 -70C20 -70 41 -56 40 -34Q0 -20 -40 -34Z", b.fade(-22, -68, 26, -26, [tone[2], tone[1], tone[0]]), 3.4, "#fff0dc", 1);
    b.inside(p, () => b.fill(oval(-17, -53, 8, 6.4) + oval(8, -60, 8.5, 5) + oval(25, -43, 6, 6.4) + oval(-2, -39, 7, 4.4) + oval(-34, -38, 5, 5) + oval(20, -28, 5, 3), "#fff5e2"));
    if (kind) { b.sheet("M12 -62V-76H20V-58Z", across(b, 12, 20, ["#8d5a52", "#c48475", "#e9b3a0"]), 1); smoke(b, 16, -81, 0.55); }
  }
  function lampPost(b, tone) { b.line("M0 0V-34", 3.6, WOOD[0]); b.line("M-0.7 -1V-34", 1.2, WOOD[2]); b.glow(0, -40, 24, 24, 0, "255,226,120", 0.7); b.sheet("M-6 -36H6L4 -46H-4Z", "#fff0a0", 1); b.fill("M-8 -45Q0 -55 8 -45Z", (tone || RED)[1]); b.fill("M-5 -36H5V-33H-5Z", WOOD[0]); }
  function flags(b, x0, y0, x1, y1, sag) {
    const at = (t) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag], n = Math.round(Math.abs(x1 - x0) / 13);
    b.line(`M${x0} ${y0}Q${(x0 + x1) / 2} ${(y0 + y1) / 2 + sag * 2} ${x1} ${y1}`, 1.4, "#fff3d6");
    for (let i = 0; i < n; i++) { const p = at((i + 0.5) / n); b.sheet(`M${p[0] - 4.6} ${p[1]}H${p[0] + 4.6}L${p[0]} ${p[1] + 10}Z`, ["#ffd23d", "#f2635b", "#5fc8b4", "#c79bf0"][i % 4], 0.9); }
  }
  function waterMill(b) {
    b.glow(4, 1, 46, 9, 0, "30,50,20", 0.5);
    b.sheet("M-20 0V-46H30V0Q4 5 -20 0Z", across(b, -20, 30, CREAM), 3); b.fill("M-20 0V-14L30 -14V0Q4 5 -20 0Z", "#b9aa9a"); for (const [x, y] of [[-15, -10], [-3, -8], [9, -10], [21, -8], [-9, -3], [15, -3], [3, -3]]) b.fill(oval(x, y, 5, 3), "#d8ccbc");
    b.line("M-20 -30H30M5 -46V-15M-20 -46L5 -30M30 -46L5 -30", 2.6, WOOD[0]); door(b, 18, 2, 6, 22, RED); pane(b, 5, -38, 4.6);
    b.sheet("M-31 -42L-5 -76H18L42 -42Q5 -50 -31 -42Z", across(b, -30, 40, ["#2f6f9c", "#5aa7d6", "#a9dbf4"]), 3.4, "#e2f5ff", 1); for (const y of [-68, -60, -52]) b.line(`M${-14 - (y + 68) * -0.8 - 8} ${y}Q6 ${y - 4} ${27 + (y + 68) * 0.8} ${y}`, 1.1, "rgba(20,60,110,.35)");
    b.at(-26, -14, 1, () => { b.drop(oval(0, 0, 21, 21), 3); for (const r of [19, 13]) b.line(oval(0, 0, r, r), 4, r > 15 ? WOOD[0] : WOOD[1]); for (let i = 0; i < 8; i++) b.at(0, 0, 1, () => { b.line("M0 0V-19", 2.4, WOOD[1]); b.fill("M-5.5 -24H5.5V-18H-5.5Z", WOOD[i % 2 ? 1 : 2]); }, false, i * 0.7854 + 0.2); b.dot(0, 0, 3.6, WOOD[0]); });
  }
  function treeHouse(b) {
    b.glow(6, 2, 70, 14, 0, "20,40,20", 0.5);
    b.light = [-0.5, -0.8]; trunk(b, 0, -92, 0, 34, -1, BARK);
    // many small leafy clumps: dark ones behind, sunny ones on top
    const D = LEAF.deep, M = LEAF.mid, S = LEAF.sun;
    [[-62, -116, 27, D], [62, -118, 27, D], [-30, -106, 27, D], [30, -108, 26, D], [0, -128, 34, D], [-72, -140, 25, D], [72, -142, 24, D], [-46, -138, 28, M], [46, -140, 28, M], [-60, -164, 25, M], [58, -166, 25, M], [0, -152, 30, M],
      [-30, -176, 28, M], [28, -178, 28, M], [-26, -152, 22, S], [22, -156, 21, S], [-52, -182, 19, S], [46, -186, 18, S], [0, -198, 26, S], [-18, -178, 18, S], [-74, -124, 16, M], [76, -126, 16, M]].forEach(([x, y, r, tone], i) => clump(b, x, y, r, tone, false, i % 2));
    for (const [x, y] of [[-40, -146], [36, -132], [10, -174], [-66, -152], [60, -158]]) b.sheet(oval(x, y, 4), "#f0605a", 1.2, "#ffb0a0", 0.8);
    b.line("M-46 -106C-46 -80 -46 -60 -46 -26M-34 -104C-33 -80 -33 -60 -33 -26", 1.6, "#e8cf9c"); b.sheet("M-51 -28H-28V-23.5H-51Z", WOOD[1], 1.4);
    b.sheet("M-24 -58H46V-51H-24Z", WOOD[1], 3, WOOD[2], 1); b.line("M-12 -51L-3 -36M34 -51L12 -30", 4, WOOD[0]);
    b.sheet("M-8 -58V-88H34V-58Z", across(b, -8, 34, ["#b97842", "#e6b06c", "#ffdca0"]), 2.4); b.line("M-8 -80H34M-8 -73H34M-8 -66H34", 0.9, "rgba(110,60,20,.35)"); door(b, 4, -58, 6, 21, VIOLET); pane(b, 23, -73, 4.8);
    b.sheet("M-16 -84L13 -112L43 -84Q13 -92 -16 -84Z", across(b, -16, 43, RED), 3, "#ffd0bd", 1);
    b.line("M-22 -58V-68M-14 -58V-68M46 -58V-68M-24 -67H-10M36 -67H48", 2.4, WOOD[0]);
    b.line("M-1 -51V0M9 -51V1", 2.2, WOOD[0]); for (let y = -44; y < 0; y += 8) b.line(`M-2 ${y}H10`, 2.2, WOOD[2]);
  }
  function tent(b, tone) {
    b.glow(4, 1, 44, 9, 0, "30,40,20", 0.5);
    b.line("M0 -46V-54", 2.2, WOOD[0]); b.sheet("M-38 0Q-14 -20 -2 -48H2Q14 -20 40 0Q0 6 -38 0Z", across(b, -38, 40, tone), 3, "#ffe9c4", 1);
    b.fill("M0 -48H2Q14 -20 40 0Q30 3 19 3.5Q8 -20 0 -48Z", tone[0]); b.fill("M-13 3.5Q-3 -14 0 -34Q4 -14 13 3.5Q0 5 -13 3.5Z", "#4a2a3a"); b.fill("M-13 3.5Q-3 -14 0 -34Q-1 -12 -6 4Z", "#fff0cf"); b.fill("M0 -60L12 -56L0 -52Z", "#ffd23d");
  }
  function fire(b) {
    b.glow(0, 0, 44, 14, 0, "255,190,80", 0.6);
    for (const x of [-11, -5.5, 1, 7, 12]) b.sheet(oval(x, 1.5 + Math.abs(x) * -0.1, 4, 3), "#a89a94", 0.8); b.line("M-9 -1L9 -5M9 -1L-9 -5", 4, WOOD[0]);
    b.sheet("M2 -27C4 -19 11 -16 10 -8C10 -2 5 0 0 0C-6 0 -10 -3 -10 -9C-10 -14 -7 -16 -6 -20C-4 -18 -3 -17 -2 -15C1 -18 2 -23 2 -27Z", "#ff7a2f", 0.8); b.fill("M1 -16C3 -11 6 -9 5 -5C5 -2 3 -1 0 -1C-4 -1 -5 -3 -5 -6C-5 -9 1 -11 1 -16Z", "#ffdf5e");
    smoke(b, 3, -36, 0.6);
  }
  function hive(b) { b.glow(2, 1, 20, 5, 0, "30,50,20", 0.45); b.line("M-10 0V-8M10 0V-8", 3, WOOD[0]); b.sheet("M-15 -11H15V-7H-15Z", WOOD[1], 1); for (const [y, w] of [[-14, 14], [-21, 13], [-28, 10.5], [-34, 6.5]]) b.sheet(`M${-w} ${y - 3.6}Q${-w - 3} ${y} ${-w} ${y + 3.6}H${w}Q${w + 3} ${y} ${w} ${y - 3.6}Q0 ${y - 6} ${-w} ${y - 3.6}Z`, across(b, -w, w, ["#c98a2c", "#f7c452", "#ffe9a0"]), 0.8); b.fill(oval(0, -16, 3.2, 3.6), "#5b3520"); for (const [x, y] of [[-22, -34], [20, -40], [25, -22]]) { b.fill(oval(x - 1, y - 2.5, 2.4, 1.8), "#ffffffcc"); b.fill(oval(x, y, 3, 2.2), "#ffd23d"); b.line(`M${x} ${y - 2}V${y + 2}`, 1.2, "#5b3520"); } }
  function duck(b) { b.fill(oval(1, 1, 13, 3), "rgba(255,255,255,.5)"); b.sheet("M-12 -5C-13 3 11 4 13 -4L16 -9Q8 -9 4 -7C2 -4 -4 -4 -5 -8Z", b.fade(0, -9, 0, 3, ["#fffdf4", "#fff3d0", "#e8cf9c"]), 1); b.sheet(oval(-7, -11, 5.6, 5.4), "#fffdf4", 0.8); b.fill("M-12 -11L-18 -9L-12 -8Z", "#ff9d3c"); b.dot(-9, -12, 1, "#2e1a17"); }
  function pool(b, w, h, bank, seed) {      // a pond with a lit shore. The water keeps to a wobbly oval.
    const ring = (k, dy) => { const pts = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, r = k * 1.04 * (1 + 0.09 * Math.sin(i * 2.4 + seed)); pts.push([Math.cos(a) * w * r, Math.sin(a) * h * r + (dy || 0)]); } return new Path2D(blob(pts)); };
    b.fill(ring(1.16), bank[0]); b.fill(ring(1.09, 1), bank[1]);
    const p = ring(1); b.fill(p, b.fade(0, -h, 0, h, bank[2]));
    b.inside(p, () => { b.c.save(); b.c.translate(0, h * 0.14); b.line(ring(1.02), h * 0.13, "rgba(255,255,255,.4)"); b.c.restore(); b.line(ring(1.03), h * 0.14, "rgba(10,60,90,.28)"); b.line(`M${-w * 0.5} ${-h * 0.25}h${w * 0.3}M${-w * 0.1} ${h * 0.15}h${w * 0.4}M${w * 0.1} ${-h * 0.4}h${w * 0.22}M${-w * 0.4} ${h * 0.45}h${w * 0.24}`, 2, "rgba(255,255,255,.7)"); });
  }
  function lily(b) { b.fill(oval(1, 1.4, 9, 4), "rgba(10,60,90,.3)"); b.fill("M0 0L8.6 -1.5A8.6 4 0 1 1 7 -2.8Z", "#5fb648"); b.at(-1, -1, 0.55, () => petals(b, 0, 0, 1, ["#e0628a", "#ff9db8", "#fff0f4"])); }
  function fence(b) { for (const x of [-24, -8, 8, 24]) b.sheet(`M${x - 3} 1V-13L${x} -17L${x + 3} -13V1Z`, across(b, x - 3, x + 3, ["#c9ae8c", "#f3e2c4", "#fffaf0"]), 1); b.line("M-29 -5H29M-29 -10.5H29", 2.2, "#e2cba8"); }
  function picnic(b) {
    const d = "M-34 -4L-10 -20L34 -12L12 6Z", p = b.sheet(d, "#fff6ea", 1.4); b.inside(p, () => { for (let i = -5; i < 7; i++) { b.line(`M${i * 9 - 24} 8L${i * 9 + 2} -22`, 3.4, "rgba(238,96,88,.55)"); b.line(`M${-40 + i * 3.4} ${-20 + i * 5}l80 14`, 2.6, "rgba(238,96,88,.45)"); } });
    b.line("M-9 -14Q0 -27 9 -14", 2, WOOD[0]); b.sheet("M-11 -14H11L9 -3Q0 0 -9 -3Z", across(b, -11, 11, ["#a8683a", "#d99a54", "#f6cf8c"]), 1.4); b.line("M-10 -10H10", 1.2, WOOD[0]); b.fill(oval(18, -8, 5, 3), "#ffffff"); b.fill(oval(18, -9.5, 3, 2.4), "#ee6058"); b.fill(oval(-20, -7, 4, 2.4), "#ffd23d");
  }
  function balloon(b) {       // floating high, so its shadow lies far below it
    b.glow(16, 4, 30, 8, 0, "110,50,30", 0.45);
    b.at(0, -64, 1, () => {
      b.line("M-12 12L-6 30M12 12L6 30", 1.4, WOOD[0]); b.sheet("M-8 28H8L6 41Q0 43 -6 41Z", across(b, -8, 8, WOOD), 1.6); b.line("M-8 32H8", 1.2, WOOD[0]);
      const d = "M0 -50C28 -50 38 -30 34 -12C31 2 18 8 13 16H-13C-18 8 -31 2 -34 -12C-38 -30 -28 -50 0 -50Z", p = b.sheet(d, TEAL[1], 4, "#eafff8", 1.2);
      b.inside(p, () => { b.fill("M-12 -52C-26 -30 -20 0 -8 18H8C20 0 26 -30 12 -52Z", "#fff4dc"); b.fill("M-4 -52C-10 -30 -8 0 -3 18H3C8 0 10 -30 4 -52Z", RED[1]); b.fill("M8 -52C32 -40 26 0 10 18H40V-52Z", "rgba(20,40,80,.16)"); b.fill("M-40 -10Q0 4 40 -10V-3Q0 11 -40 -3Z", "#ffd23d"); });
    });
  }
  function butte(b, k, h) {       // a tower of rock
    b.glow(5, 2, 40, 8, 0, "120,50,20", 0.45);
    strata(b, cut([[-34, 3], [-30, -h * 0.3], [-24, -h * 0.36], [-25, -h * 0.72], [-18, -h * 0.78], [-17, -h], [16, -h * 1.03], [18, -h * 0.7], [26, -h * 0.62], [27, -h * 0.26], [35, -h * 0.2], [36, 3]], 7), -36, 38, -h, 4, ROCK.near, 0.8, 4);
    b.fill(`M6 ${-h}L16 ${-h * 1.02}L18 ${-h * 0.7}L26 ${-h * 0.62}L27 ${-h * 0.26}L35 ${-h * 0.2}L35 3H12Z`, "rgba(90,20,40,.2)"); if (k) petals(b, -4, -h - 1, 0.7);
  }
  function bones(b) {       // an old dinosaur asleep in the sand
    const bone = "#fffaf0", dim = "#c08f5e";
    for (let i = 0; i < 6; i++) { const x = 6 + i * 13, h = 26 - Math.abs(i - 1.5) * 4.5; b.at(1.2, 1.6, 1, () => b.line(`M${x} 2C${x - 9} ${-h * 0.5} ${x - 4} ${-h} ${x + 6} ${-h}`, 6, "rgba(110,50,30,.28)")); b.line(`M${x} 2C${x - 9} ${-h * 0.5} ${x - 4} ${-h} ${x + 6} ${-h}`, 5, dim); b.line(`M${x - 1} 1C${x - 10} ${-h * 0.5} ${x - 5} ${-h - 0.6} ${x + 5} ${-h - 0.6}`, 3, bone); }
    b.line("M4 -25Q38 -34 78 -10T100 1", 5.5, dim); b.line("M4 -26Q38 -35 78 -11T100 0", 3.4, bone);
    b.sheet("M-46 1C-48 -14 -40 -26 -22 -28C-8 -29 2 -22 2 -12C2 -4 -4 0 -12 2Z", b.fade(-40, -28, 0, 4, [bone, "#fbe6c0", dim]), 2.4); b.fill(oval(-18, -17, 6, 6.6), "#6b3a2a"); b.dot(-20, -19, 1.8, "#ffe9b0"); b.fill(oval(-40, -12, 2, 3), "#a86f4a"); b.line("M-43 -3l4 3l4 -3l4 3l4 -3l4 3l4 -3", 1.8, dim);
    b.fill("M-56 3Q-30 -5 -10 1Q30 -4 60 1Q90 -3 112 4Q30 10 -56 3Z", "#fbe0a4");
  }
  function pavilion(b, tone) {
    b.glow(4, 2, 58, 11, 0, "120,60,20", 0.5);
    b.sheet("M-40 0V-34H40V0Q0 5 -40 0Z", across(b, -40, 40, CREAM), 3); b.fill("M-14 3V-30Q0 -38 14 -30V3Z", "#5a2c3c"); b.fill("M-14 3V-30Q-6 -34 -2 -34Q-4 -12 -12 3ZM14 3V-30Q6 -34 2 -34Q4 -12 12 3Z", tone[1]);
    for (const x of [-27, 27]) b.fill(oval(x, -18, 5, 7), tone[2]);
    const roof = "M-48 -32Q-20 -44 0 -72Q20 -44 48 -32Q0 -42 -48 -32Z"; b.sheet(roof, tone[1], 3, "#fff0d0", 1); b.inside(roof, () => { for (const [a, k] of [[-40, -26], [-13, -4], [4, 13], [26, 40]]) b.fill(`M0 -74L${a} -28H${k}Z`, "#fff4dc"); b.fill("M0 -74L22 -28H50Z", "rgba(90,20,40,.2)"); });
    let d = "M-48 -33"; for (let i = 0; i < 8; i++) d += "a6 7 0 0 0 12 0"; b.sheet(d + "Q0 -44 -48 -33Z", tone[1], 1.6); b.line("M0 -72V-82", 2, WOOD[0]); b.fill("M0 -83L14 -79L0 -74Z", AMBER[1]);
  }
  function pueblo(b) {       // houses stacked up the canyon wall
    const mud = ["#b4653c", "#e59a62", "#ffd09a"], box = (x, y, w, h, lit) => {
      b.sheet(cut([[x, y], [x + 2, y - h], [x + w - 2, y - h], [x + w, y]], 3), across(b, x, x + w, mud), 2.6); b.fill(`M${x + 1} ${y - h - 2}H${x + w - 1}V${y - h + 3}H${x + 1}Z`, mud[2]); b.line(`M${x + 2} ${y - h + 4}H${x + w - 2}`, 1.2, mud[0] + "88");
      for (let q = x + 6; q < x + w - 3; q += 9) b.dot(q, y - h + 8, 1.5, WOOD[0]); (lit || []).forEach(([wx, wy, k]) => { if (k) { b.fill(`M${wx - 6} ${wy}V${wy - 15}Q${wx} ${wy - 20} ${wx + 6} ${wy - 15}V${wy}Z`, k[1]); b.line(`M${wx} ${wy - 17}V${wy}`, 0.9, k[0]); } else { b.glow(wx, wy, 11, 11, 0, "255,224,120", 0.5); b.fill(`M${wx - 4} ${wy + 4.5}V${wy - 3}Q${wx} ${wy - 7} ${wx + 4} ${wy - 3}V${wy + 4.5}Z`, "#ffe27c"); } });
    }, ladder = (x, y0, y1) => { b.line(`M${x - 3.5} ${y0}L${x - 1.5} ${y1}M${x + 5.5} ${y0}L${x + 5} ${y1}`, 2, WOOD[0]); for (let y = y0 - 5; y > y1; y -= 6) b.line(`M${x - 3} ${y}H${x + 5}`, 1.8, WOOD[2]); };
    b.glow(6, 2, 84, 13, 0, "120,50,20", 0.5);
    box(-22, -78, 44, 34, [[-8, -92], [9, -92]]); box(-52, -44, 52, 38, [[-38, -58], [-18, -46, TEAL]]); box(6, -44, 50, 30, [[20, -56], [42, -46, RED]]); box(-78, 0, 58, 38, [[-60, -1, VIOLET], [-36, -16]]); box(-16, 0, 48, 46, [[-2, -26], [15, -1, TEAL]]); box(36, 0, 46, 32, [[52, -14], [69, -14]]);
    b.sheet("M4 -21H28L31 -14Q28 -11 25 -14Q22 -11 19 -14Q16 -11 13 -14Q10 -11 7 -14Q4 -11 1 -14Z", TEAL[1], 1.2); ladder(-28, 0, -44); ladder(28, -44, -80); ladder(40, 0, -33); jar(b, -72, -37, 0.6); jar(b, 74, -31, 0.55, TEAL); cactus(b, 88, 2, 0.5, 1);
    flags(b, -20, -112, -76, -40, 6); b.line("M-12 -112V-128", 2, WOOD[0]); b.fill("M-12 -129L4 -124L-12 -119Z", RED[1]);
  }
  function totem(b, k) { b.glow(3, 1, 20, 5, 0, "120,50,20", 0.5); [[0, 17, 18, "#e08a55"], [-17, 15, 17, "#f0b070"], [-33, 13, 16, "#d9704a"]].slice(0, k || 3).forEach(([y, w, h, col], i) => { b.sheet(cut([[-w, y], [-w + 1, y - h], [w - 1, y - h], [w, y]], 4), b.fade(-w, 0, w, 0, ["#ffd9a4", col, col, "#9c4a30"]), 1.8); b.fill(oval(-5, y - h * 0.55, 2.2, 2.8) + oval(5, y - h * 0.55, 2.2, 2.8), "#5b2a20"); b.line(i % 2 ? `M-4 ${y - 4}H4` : `M-5 ${y - 5}Q0 ${y - 1} 5 ${y - 5}`, 1.8, "#5b2a20"); }); if (!k) petals(b, 0, -51, 0.9); }
  function temple(b) {
    b.glow(6, 2, 88, 14, 0, "120,50,20", 0.5);
    [[0, 82, 26], [-25, 64, 25], [-49, 46, 24], [-72, 28, 22]].forEach(([y, w, h]) => { b.light = [-0.5, -0.8]; strata(b, cut([[-w, y + 2], [-w + 6, y - h], [w - 6, y - h], [w, y + 2]], 4), -w, w, y - h, y + 2, ROCK.sand, 0.62, 3); b.fill(`M${-w + 5} ${y - h - 1.5}H${w - 5}V${y - h + 3}H${-w + 5}Z`, "#fff0c4"); b.fill(`M${w * 0.35} ${y - h + 3}H${w - 5}L${w} ${y + 2}H${w * 0.45}Z`, "rgba(110,40,30,.18)"); });
    b.sheet("M-17 3L-10 -72H10L17 3Z", "#e9b670", 1.6); for (let i = 0; i < 12; i++) { const w = 16.5 - i * 0.6; b.fill(`M${-w} ${1 - i * 6}H${w}V${-2 - i * 6}H${-w}Z`, i % 2 ? "#fff2cf" : "#fbe2ae"); }
    b.fill("M-9 -71V-84Q0 -93 9 -84V-71Z", "#5b2430"); b.glow(0, -78, 14, 14, 0, "255,200,90", 0.8);
    b.glow(0, -112, 46, 46, 0, "255,236,150", 0.7); for (let i = 0; i < 12; i++) b.at(0, -112, 1, () => b.fill("M-3.4 -19L0 -30L3.4 -19Z", i % 2 ? "#ffb13d" : "#ffd23d"), false, i * 0.524); b.sheet(oval(0, -112, 18, 18), b.fade(-14, -126, 14, -98, ["#fff3b0", "#ffd23d", "#f2a02c"]), 2.4); b.line(oval(0, -112, 12, 12), 1.8, "#d9812a"); b.fill(oval(-4.5, -114, 1.7, 2.3) + oval(4.5, -114, 1.7, 2.3), "#8a4a1c"); b.line("M-4 -109Q0 -105 4 -109", 1.7, "#8a4a1c");
  }
  function rockArch(b) { b.light = [-0.5, -0.8]; b.glow(4, 2, 66, 10, 0, "120,50,20", 0.45); strata(b, cut([[-58, 3], [-54, -44], [-44, -78], [6, -84], [44, -70], [56, -34], [60, 3], [36, 3], [32, -30, 14], [14, -52, 16], [-14, -52, 16], [-30, -28, 14], [-32, 3]], 11), -60, 62, -84, 4, ROCK.near, 0.9, 4); clump(b, -36, -78, 13, LEAF.rose); clump(b, -20, -84, 11, LEAF.mid, false, 1); clump(b, -48, -64, 10, LEAF.rose, false, 1); }
  function planks(b, y0, y1, w, tone) {      // a bridge along the road
    const [dark, body, lit] = tone || WOOD, n = Math.round((y1 - y0) / 8.5);
    const under = []; for (let i = 0; i <= n; i++) { const y = y0 + (i / n) * (y1 - y0); under.push([roadX(y) - w + 7, y + 4]); }
    b.fill(flow(under) + flow(under.map((p) => [p[0] + w * 2, p[1]]).reverse(), "L") + "Z", "rgba(40,16,40,.3)");
    for (let i = 0; i <= n; i++) { const y = y0 + (i / n) * (y1 - y0), x = roadX(y), q = (i % 3) - 1; b.fill(`M${x - w - q} ${y - 4}H${x + w - q}V${y + 4.5}H${x - w - q}Z`, dark); b.fill(`M${x - w - q} ${y - 4}H${x + w - q}V${y + 2.6}H${x - w - q}Z`, i % 2 ? body : lit); }
    for (const s of [-1, 1]) {
      let d = ""; for (let i = 0; i <= 10; i++) { const y = y0 - 6 + (i / 10) * (y1 - y0 + 12); d += `${i ? "L" : "M"}${n1(roadX(y) + s * (w + 2))} ${n1(y - 10 + Math.sin((i / 10) * Math.PI * 3) ** 2 * 5)}`; }
      b.line(d, 4, dark); b.line(d, 2, "#ffe2a8"); for (const y of [y0 - 4, (y0 + y1) / 2, y1 + 4]) { const x = roadX(y) + s * (w + 2); b.line(`M${x} ${y + 3}V${y - 13}`, 5.5, dark); b.line(`M${x - 1} ${y + 2}V${y - 13}`, 2.2, lit); }
    }
  }
  function notice(b, words, wide, tone) {      // a signpost
    const w = wide || 70; b.glow(3, 1, w * 0.7, 7, 0, "40,20,60", 0.45);
    b.line(`M${-w * 0.55} 0V-34M${w * 0.55} 0V-34`, 6, WOOD[0]); b.line(`M${-w * 0.55 - 1} -1V-34M${w * 0.55 - 1} -1V-34`, 2, WOOD[2]);
    b.sheet(cut([[-w, -20], [-w - 2, -50], [w + 2, -52], [w, -18]], 7), (tone || WOOD)[0], 3); b.fill(cut([[-w + 3, -23], [-w + 1, -47], [w - 1, -49], [w - 3, -21]], 5), b.fade(0, -50, 0, -20, ["#fff8e2", "#fdeac0"]));
    b.c.font = `17px "Lilita One", ui-rounded, "Arial Rounded MT Bold", "Trebuchet MS", sans-serif`; b.c.textAlign = "center"; b.c.textBaseline = "middle"; b.c.fillStyle = "#5a3324"; b.c.fillText(words, 0, -34.5);
    for (const x of [-w + 7, w - 7]) b.dot(x, -35, 1.8, "#c9873f");
  }


  // ------------------------------------------------------------ the world map
  // 390 units wide. Level 1 is at the bottom and the road climbs through the lands.
  const last = LANDS[LANDS.length - 1].to, SKY = 540, FOOT = 236;
  const gap = (level) => (LANDS.some((l) => l.from === level && level > 1) ? 172 : 126 + ((level * 5) % 4) * 4);   // up to this level from the one before
  const nodes = [];
  LANDS.forEach((l) => l.path.forEach((x) => nodes.push({ x, y: nodes.length ? nodes[nodes.length - 1].y - gap(nodes.length + 1) : 0 })));
  const MAP_H = SKY + FOOT - nodes[nodes.length - 1].y;
  nodes.forEach((n) => { n.y += MAP_H - FOOT; });
  const N = (level) => nodes[level - 1];

  // The road between two neighbours is one S-curve.
  const bend = (a, z) => (z.y - a.y) / 2;
  const piece = (a, z) => `C${a.x} ${a.y + bend(a, z)} ${z.x} ${z.y - bend(a, z)} ${z.x} ${z.y}`;
  function road(n) {      // from level 1 up to level n
    let d = `M${nodes[0].x} ${nodes[0].y}`;
    for (let i = 1; i < n; i++) d += piece(nodes[i - 1], nodes[i]);
    return d;
  }
  function along(i, j, t) {     // a point between two neighbours (counted from 0), t from 0 to 1
    const a = nodes[i], z = nodes[j], q = 1 - t, m = q * q * (1 + 2 * t);
    return { x: a.x * m + z.x * (1 - m), y: q * q * q * a.y + 3 * q * t * ((a.y + z.y) / 2) + t * t * t * z.y };
  }
  const START = { x: 60, y: MAP_H + 20 }, END = { x: 195, y: N(last).y - 96 };
  function roadX(y) {
    const all = roadX.all || (roadX.all = [START, ...nodes, END]);
    for (let i = 1; i < all.length; i++) if (y >= all[i].y) {
      const a = all[i - 1], z = all[i]; let lo = 0, hi = 1;
      for (let n = 0; n < 9; n++) { const t = (lo + hi) / 2, q = 1 - t; if (q * q * q * a.y + 3 * q * t * ((a.y + z.y) / 2) + t * t * t * z.y > y) lo = t; else hi = t; }
      const m = (1 - lo) * (1 - lo) * (1 + 2 * lo); return a.x * m + z.x * (1 - m);
    }
    return END.x;
  }

  // The map is a stack of paper terraces. Each one says where its far edge is, how it meets the
  // terrace behind it (hill, cliff or gorge) and which paper it is cut from.
  const PAPER = {
    meadow: { land: 1, ground: ["#d2ec62", "#b0dc49", "#93cb36"], dirt: ["#8a4f2a", "#b9713b", "#d99650"], path: ["#c99a5b", "#f3d79c", "#fff0c4"], wash: "244,252,140", dim: "70,150,30" },
    wood: { land: 1, ground: ["#aedd52", "#86c43b", "#67ad31"], dirt: ["#7c4526", "#a96634", "#c98646"], path: ["#bd8d50", "#ebca8b", "#fdeab8"], wash: "226,246,120", dim: "40,120,40" },
    dry: { land: 1, ground: ["#e9e27a", "#d6c957", "#c2b145"], dirt: ["#8f5228", "#bd7a3c", "#dda256"], path: ["#c79857", "#f5dca4", "#fff2cc"], wash: "255,248,170", dim: "150,130,30" },
    sand: { land: 2, ground: ["#ffecb4", "#fadd9d", "#f1c983"], dirt: ROCK.near, path: ["#d89a58", "#fff0c9", "#fffaea"], wash: "255,250,214", dim: "214,140,70" },
    clay: { land: 2, ground: ["#ffdca4", "#f7c68a", "#eaaf70"], dirt: ROCK.near, path: ["#cf8348", "#ffe9c0", "#fff6e0"], wash: "255,240,200", dim: "200,110,60" },
  };
  const between = (level, t) => N(level).y + (t || 0.5) * gap(level);     // a height just below a level
  // Each line: where the far edge is, how it meets the land behind, the paper, how wavy, how high the wall is.
  // Walls sit just above a level, where the road runs straight up.
  const TERRACES = [
    [N(1).y + 96, "hill", "meadow", 9], [between(2), "hill", "meadow", 12], [between(3, 0.86), "gorge", "meadow", 5, 52], [between(5), "hill", "meadow", 12],
    [between(6, 0.72), "cliff", "wood", 6, 26], [between(8), "hill", "wood", 12], [between(9, 0.72), "cliff", "wood", 6, 28], [between(10), "hill", "dry", 11], [between(11, 0.64), "cliff", "dry", 6, 52],
    [between(12), "hill", "sand", 10], [between(13, 0.72), "cliff", "sand", 6, 30], [between(14, 0.45), "hill", "sand", 11], [between(16, 0.88), "gorge", "clay", 5, 74],
    [between(17), "hill", "clay", 10], [between(18, 0.72), "cliff", "clay", 6, 30], [between(20, 0.72), "cliff", "clay", 6, 34],
  ].sort((p, q) => p[0] - q[0]).map(([y, kind, paper, wave, h], i) => ({ y, kind, wave, h: h || 0, i, paper: PAPER[paper] }));
  // the wavy far edge of a terrace
  const crest = (t, x) => t.y + Math.sin(x * 0.0135 + t.i * 2.3) * t.wave + Math.sin(x * 0.034 + t.i * 4.1) * t.wave * 0.4;
  const rim = (t, dy, step) => { const pts = []; for (let x = -20; x <= 410; x += step || 26) pts.push([x, crest(t, x) + (dy || 0)]); return pts; };

  const snap = (b, y) => { const m = b.c.getTransform(); return (Math.round(y * m.d + m.f) - m.f) / m.d; };      // onto a whole pixel

  // ---------- one terrace ----------
  function terrace(b, t, below) {
    const c = b.c, P = t.paper, back = t.back.paper, low = Math.min(MAP_H + 20, below ? below.y + 70 : MAP_H + 20), { rnd } = b;
    b.seed(t.i + 50);
    // how it meets the terrace behind
    if (t.kind === "cliff" || t.kind === "gorge") {
      const deep = t.kind === "gorge" ? t.h - 26 : t.h, up = -t.h, wall = new Path2D(flow(rim(t, up)) + `L410 ${t.y + 30}H-20Z`);
      c.save(); c.translate(0, -3); b.drop(wall, 4, 0.3, 0); c.restore();
      strata(b, wall, -20, 410, t.y + up - t.wave, t.y + up + deep + t.wave + 16, back.dirt, 0.8, 0);
      b.inside(wall, () => {
        for (let x = -10 + rnd() * 30; x < 400; x += 26 + rnd() * 44) {      // folds in the rock
          const y0 = crest(t, x) + up - 4, w = 5 + rnd() * 9;
          b.fill(`M${x} ${y0}l${w} 0l${w * 0.5} ${t.h + 24}l${-w * 1.6} 0Z`, "rgba(60,16,30,.16)"); b.line(`M${x - 1} ${y0}l${-w * 0.2} ${t.h + 24}`, 1.4, "rgba(255,240,200,.3)");
        }
        b.fill(wall, b.fade(0, t.y + up - 6, 0, t.y + 10, ["rgba(50,14,40,0)", "rgba(50,14,40,.12)", "rgba(50,14,40,.46)"]));
        if (t.kind === "gorge") {
          const wet = rim(t, -27); b.fill(flow(wet) + `L410 ${t.y + 30}H-20Z`, b.fade(0, t.y - 34, 0, t.y + 6, P.land === 1 ? ["#a9eafc", "#4fb9ee", "#2a86cf"] : ["#8fecdf", "#2bb9c4", "#177f9e"]));
          c.setLineDash([24, 30]); b.line(flow(rim(t, -18)), 2, "rgba(255,255,255,.7)"); c.setLineDash([14, 46]); b.line(flow(rim(t, -10)), 1.6, "rgba(255,255,255,.5)"); c.setLineDash([]);
        }
      });
      // the lip hangs over the edge: grass, sand or snow
      const sandy = back.land === 2, lip = rim(t, up + 3, sandy ? 30 : 15).map((q, i) => [q[0], q[1] + (i % 2 ? 3 : 0) + rnd() * 3]);
      const lipD = flow(rim(t, up - 6)) + scallop(lip.slice().reverse(), sandy ? 0.7 : 0.6, "L") + "Z";
      b.sheet(lipD, back.ground[back.land === 1 ? 2 : 0], 2.6);
      if (back.land === 1) b.line(flow(rim(t, up - 2)), 3, back.ground[1]);
      if (t.kind === "cliff") stairs(b, t, up, back.path);
    }
    // the sheet itself
    const top = t.kind === "hill" && P.land === 1 ? scallop(rim(t, 0, 17), 0.56) : flow(rim(t));
    const sheet = new Path2D(top + `L410 ${low}H-20Z`);
    if (t.kind === "hill" || t.kind === "peak") for (let w = 42; w > 3; w -= 2) b.line(flow(rim(t, -1)), w, `rgba(${b.shade},.024)`);
    b.fill(sheet, b.fade(0, t.y - 14, 0, Math.min(low, t.y + 230), [P.ground[0], P.ground[1], P.ground[2]]));
    b.inside(sheet, () => {
      if (t.kind === "hill" || t.kind === "peak") b.line(flow(rim(t, 3)), 4, "rgba(255,255,240,.4)");
      else { for (let w = 46; w > 2; w -= 2.5) b.line(flow(rim(t, 0)), w, `rgba(${b.shade},.03)`); }
      for (let y = t.y + 26; y < low - 50; y += 24) {       // light and shade on the ground
        b.glow(rnd() * 390, y, 40 + rnd() * 60, 8 + rnd() * 10, -0.12, P.wash, 0.5); b.glow(rnd() * 390, y + 12, 40 + rnd() * 50, 7 + rnd() * 8, -0.12, P.dim, 0.13);
      }
      if (P.land === 2) for (let y = t.y + 22; y < low - 40; y += 17) { const x = rnd() * 330; b.line(`M${x} ${y}q18 -5 36 0t36 0`, 1.6, "rgba(206,130,64,.24)"); }
      way(b, t.y - 20, low, P.path);
    });
    // the road runs over the brow of a hill without a break
    if (t.kind === "hill") {
      const y = crest(t, roadX(t.y)), mix = P.path.map((col, i) => b.fade(0, y - 34, 0, y + 20, [back.path[i], back.path[i], col]));
      c.save(); c.beginPath(); c.rect(-20, snap(b, y - 34), 430, snap(b, y + 20) - snap(b, y - 34)); c.clip(); way(b, y - 34, y + 20, mix, true); c.restore();
    }
  }
  // The part of the road between two heights
  function way(b, y0, y1, [edge, body, lit], flat) {
    const all = [START, ...nodes, END]; let d = "", on = false;
    for (let i = 1; i < all.length; i++) {
      if (all[i - 1].y < y0 - 10 || all[i].y > y1 + 10) { on = false; continue; }
      if (!on) d += `M${all[i - 1].x} ${all[i - 1].y}`;
      d += piece(all[i - 1], all[i]); on = true;
    }
    const p = new Path2D(d), c = b.c;
    if (!flat) { b.line(p, 45, "rgba(60,30,20,.10)"); c.save(); c.translate(1.5, 3); b.line(p, 41, "rgba(60,30,20,.2)"); c.restore(); }
    b.line(p, 39, "#fffaf0"); b.line(p, 33, edge); c.save(); c.translate(0.6, 1.6); b.line(p, 29, body); c.restore();
    c.save(); c.translate(-3, -2); c.globalAlpha = 0.6; b.line(p, 10, lit); c.restore();
    if (!flat) for (let y = Math.max(y0, 0) + 8; y < y1; y += 15) { const x = roadX(y) + (b.rnd() - 0.5) * 22; b.fill(oval(x, y, 2 + b.rnd() * 2.4, 1.3 + b.rnd()), edge + "77"); }
  }
  function stairs(b, t, up, [edge, body, lit]) {
    const n = Math.max(3, Math.round(t.h / 8)), high = (t.h + 8) / n;
    for (let i = 0; i < n; i++) {
      const y = t.y + up - 4 + i * high, x = roadX(y + 4), w = 19 + i * 0.7, dy = crest(t, x) - t.y;
      const d = `M${x - w} ${y + dy}Q${x - w} ${y + dy - 2} ${x - w + 2} ${y + dy - 2}H${x + w - 2}Q${x + w} ${y + dy - 2} ${x + w} ${y + dy}V${y + dy + high}H${x - w}Z`;
      b.sheet(d, edge, 1.5); b.fill(`M${x - w} ${y + dy - 1}H${x + w}V${y + dy + high * 0.5}H${x - w}Z`, i % 2 ? body : lit);
    }
  }

  // ---------- what stands where ----------
  // Everything on the map is { y: where its foot is, land, fn }. Things further up the map are painted first.
  const FRIEND = (land, type, mood) => (typeof Creatures !== "undefined" ? Creatures.get(land, type).shapes(mood || "open") : Art.ENEMY[type](mood || "open"));
  function layout() {
    const things = [], taken = [];       // taken: spots that must stay free
    // keeps feet off the walls and the wavy edges
    const settle = (x, y, wide) => { for (const t of TERRACES) for (const q of [x - wide, x, x + wide]) { const edge = crest(t, q); if (y > edge - t.h - 9 && y < edge + 9) y = edge - t.h - 9; } return y; };
    const add = (land, x, y, k, fn, room, flip) => { y = settle(x, y, (room || 0) * 0.6); things.push({ x, y, land, tall: (room || 0) + 20, fn: (b) => b.at(x, y, k, () => fn(b), flip) }); if (room) taken.push([x, y - room * 0.5, room]); };
    // something flat that others can stand on
    const flat = (land, x, y, k, fn, room, high) => { things.push({ x, y: y - high, land, fn: (b) => b.at(x, y, k, () => fn(b)) }); taken.push([x, y, room]); };
    const friend = (land, type, x, y, k, mood, flip, free) => {
      const s = k || 0.8; if (!free) y = settle(x, y, 20); taken.push([x, y - 20, 36]);
      things.push({ x, y, land, tall: 66, fn: (b) => { b.glow(x + 2, y, 30 * s, 7 * s, 0, b.shade, 0.5); b.at(x, y - 32 * s, s, () => { const all = FRIEND(land, type, mood); b.at(1, 2.4, 1, () => Art.draw(b.c, all, 4, "rgba(40,24,40,.2)")); Art.draw(b.c, all, 3.4); Art.draw(b.c, all); }, flip); } });
    };
    const Y = (level, dy) => N(level).y + (dy || 0);
    LANDS.forEach((l) => { const y = l.from === 1 ? Y(1, 104) : Y(l.from, 70); for (const x of [90, 160, 230, 300]) taken.push([x, y, 30]); });   // room for the name ribbons

    // ----- Sunny Grove
    add(1, 292, Y(1, 34), 1.12, hatHouse, 76); add(1, 228, Y(1, 44), 1, mailbox, 14); add(1, 344, Y(1, 58), 0.9, fence, 24); add(1, 34, Y(1, 56), 0.95, hive, 24);
    friend(1, "treant", 44, Y(1, -14), 0.84, "joy");
    add(1, 96, Y(2, 8), 1.12, waterMill, 70); add(1, 344, Y(2, 34), 0.8, picnic, 34);
    friend(1, "rock", 212, Y(3, 34), 0.84); flat(1, 84, Y(4, 36), 0.62, (b) => pool(b, 74, 30, ["#79ad33", "#d9ec7c", ["#b4f0fb", "#58c0f0", "#2f8fd6"]], 2), 62, 30);
    add(1, 62, Y(4, 32), 0.9, duck, 8); add(1, 98, Y(4, 44), 0.66, duck, 8); add(1, 112, Y(4, 26), 0.9, lily, 8);
    add(1, 246, Y(5, 6), 1.02, (b) => mushHome(b, RED), 54); add(1, 336, Y(5, 24), 0.9, (b) => mushHome(b, AMBER, 1), 46); add(1, 306, Y(6, 40), 0.86, (b) => mushHome(b, VIOLET, 1), 44);
    add(1, 292, Y(5, 34), 0.8, (b) => lampPost(b, RED), 12); friend(1, "guard", 196, Y(5, 40), 0.78);
    add(1, 236, Y(6, 42), 0.8, (b) => lampPost(b, AMBER), 12); friend(1, "rats", 62, Y(7, 26), 0.8);
    add(1, 104, Y(8, 44), 0.98, treeHouse, 92); friend(1, "bat", 214, Y(9, 14), 0.74);
    add(1, 312, Y(10, 34), 0.98, (b) => tent(b, AMBER), 50); add(1, 252, Y(10, 50), 0.72, fire, 18); friend(1, "wolf", 352, Y(9, -62), 0.7);
    add(1, 70, Y(10, 34), 0.95, (b) => notice(b, "Canyon", 36), 42);

    // ----- Sundrop Canyon
    flat(2, 285, Y(11, 2), 1, (b) => pool(b, 74, 33, ["#dda75e", "#ffe9b4", ["#a4f0e2", "#3cc4c8", "#1596b4"]], 1), 84, 34);
    add(2, 300, Y(11, 2), 1, (b) => { b.fill("M-12 0H12L8 6H-8Z", "#fffaf0"); b.fill("M-1 -1V-18L-10 -1ZM1 -1V-15L9 -1Z", "#ff8f73"); }); add(2, 252, Y(11, 12), 0.9, lily);
    add(2, 196, Y(11, 26), 0.92, (b) => palm(b, 0, 0, 1, 16), 22); add(2, 374, Y(11, 30), 1.08, (b) => palm(b, 0, 0, 1, 15), 22, true); add(2, 326, Y(11, 44), 0.7, (b) => agave(b, 0, 0, 1), 18); add(2, 244, Y(11, 44), 0.56, (b) => pear(b, 0, 0, 1), 18);
    friend(2, "treant", 214, Y(12, 34), 0.8, "joy"); friend(2, "wolf", 316, Y(12, 40), 0.76);
    add(2, 90, Y(13, 46), 0.96, bones, 78); friend(2, "bat", 330, Y(13, 20), 0.76);
    add(2, 104, Y(14, 34), 1.1, (b) => pavilion(b, RED), 66); add(2, 30, Y(14, 46), 0.9, (b) => jar(b, 0, 0, 1, TEAL), 14); friend(2, "guard", 190, Y(14, 76), 0.8);
    add(2, 78, Y(15, 26), 0.84, rockArch, 60); friend(2, "rats", 326, Y(16, 26), 0.8);
    add(2, 278, Y(17, 34), 1.04, pueblo, 104); friend(2, "rock", 196, Y(18, 30), 0.78); add(2, 30, Y(16, 14), 0.9, (b) => butte(b, 1, 112), 40);
    add(2, 62, Y(19, 32), 0.96, (b) => totem(b), 26); add(2, 104, Y(19, 46), 0.8, (b) => totem(b, 2), 22); add(2, 22, Y(19, 50), 0.74, (b) => totem(b, 1), 20); add(2, 338, Y(19, 44), 0.92, balloon, 44);
    add(2, 112, Y(20, 52), 0.94, temple, 98);

    // ----- plants everywhere else, thick at the sides and never in front of the road
    let seed = 77; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const free = (x, y, wide, tall) => {
      for (let d = 0; d <= tall; d += 12) if (Math.abs(x - roadX(y - d)) < wide + 24) return false;
      if (nodes.some((n) => Math.abs(n.x - x) < wide + 38 && y > n.y - 40 && y - tall < n.y + 48)) return false;
      if (TERRACES.some((t) => { const e = crest(t, x); return y < e + 8 && y > e - (t.h ? t.h + 4 : tall < 40 ? 28 : 0); })) return false;
      return !taken.some(([tx, ty, r]) => Math.abs(tx - x) < r + wide * 0.7 && y > ty - r && y - tall * 0.92 < ty + r * 0.8);
    };
    const plant = (x, y, side) => {
      const t = TERRACES.filter((r) => r.y < y).pop() || TERRACES[0], home = t.paper.land, dry = home === 1 && y < N(9).y + 30, q = rnd(), k = 0.78 + rnd() * 0.4;
      let kinds;
      if (home === 1) {
        const tones = dry ? [[LEAF.olive, LEAF.gold, LEAF.gold], [LEAF.autumn, LEAF.autumn, LEAF.gold], [LEAF.mid, LEAF.olive, LEAF.gold]][Math.floor(rnd() * 3)] : [[LEAF.mid, LEAF.mid, LEAF.sun], [LEAF.far, LEAF.bush, LEAF.bush], [LEAF.deep, LEAF.mid, LEAF.mid], [LEAF.mid, LEAF.sun, LEAF.sun], [LEAF.rose, LEAF.rose, LEAF.rose]][Math.floor(rnd() * 4.4)];
        kinds = [[0.5, 23 * k, 88 * k, (b) => { b.glow(x + 3, y, 26 * k, 6 * k, 0, "20,50,20", 0.45); trunk(b, x, y - 44 * k, y, 11 * k, -1); crown(b, x, y - 60 * k, 27 * k, tones); }],
          [0.72, 17 * k, 28 * k, (b) => { b.glow(x + 2, y, 22 * k, 5 * k, 0, "20,50,20", 0.4); shrub(b, x, y, 19 * k, dry ? LEAF.gold : LEAF.bush, dry ? LEAF.olive : LEAF.far); }],
          [0.84, 12, 26, (b) => toadstool(b, x, y, 0.8 * k, q < 0.76 ? AMBER : q < 0.79 ? VIOLET : RED)], [1, 10, 12, (b) => { flower(b, x - 7, y - 5, 0.72); flower(b, x + 5, y - 2, 0.6, "#ffd9e4", "#ff9d3c"); }]];
      } else {
        kinds = [[0.3, 20 * k, 56 * k, (b) => cactus(b, x, y, 0.95 * k, Math.floor(q * 40) % 3, q < 0.15)], [0.42, 17 * k, 24, (b) => barrel(b, x, y, 0.86 * k)], [0.58, 17 * k, 46, (b) => pear(b, x, y, 0.8 * k, q < 0.5)],
          [0.74, 18 * k, 26, (b) => boulder(b, x, y, 0.9 * k, ROCK.near)], [0.88, 18 * k, 30, (b) => agave(b, x, y, 0.72 * k)], [1, 30 * k, 72 * k, (b) => palm(b, x, y, 0.86 * k, 12, x > 200)]];
        if (side && q > 0.55 && q < 0.8) kinds = [[1, 24, 74, (b) => butte(b, q > 0.7, 78 + q * 40)]];
      }
      const [, wide, tall, fn] = kinds.find((g) => q <= g[0]);
      if (!free(x, y, wide, tall)) return;
      if (!side) taken.push([x, y - 6, wide * 0.72]);
      things.push({ x, y, land: home, fn });
    };
    for (let y = N(last).y - 40; y < MAP_H + 30; y += 25) for (const s of [0, 1]) { const x = -4 + rnd() * 17; plant(s ? 390 - x : x, y + rnd() * 12, true); }
    for (let i = 0; i < last * 32; i++) plant(24 + rnd() * 342, N(last).y - 30 + rnd() * (MAP_H - N(last).y + 40));
    // small growth
    for (let i = 0; i < last * 11; i++) {
      const x = 14 + rnd() * 362, y = N(last).y - 40 + rnd() * (MAP_H - N(last).y + 40), t = TERRACES.filter((r) => r.y < y).pop(), k = 0.5 + rnd() * 0.4;
      if (!t || !free(x, y, 3, 10)) continue;
      const home = t.paper.land;
      things.push({ x, y, land: home, fn: (b) => (home === 1 && i % 3 === 0 ? flower(b, x, y, k * 0.8, ["#fffdf4", "#ffd9e4", "#ffe27c"][i % 7 % 3]) : tuft(b, x, y, k, home === 1 ? (y < N(9).y ? "#a99a35" : "#5fa52e") : home === 2 ? "#d69f55" : "#a9b8f0")) });
    }
    return things.sort((p, q) => p.y - q.y);
  }

  // ---------- clouds that hide what comes next ----------
  // Closed from "shut" upward; the lowest puffs hang down to about 100 units below that.
  function cloudBank(b, y0, shut, warm) {
    const c = b.c, { rnd } = b, low = warm ? "#f7cdb4" : "#c3cdf2"; b.seed(900);
    c.fillStyle = b.fade(0, shut - 420, 0, shut, warm ? ["#dff0fa", "#fff3e2", "#ffe6cf"] : ["#c9d3fb", "#eef1ff", "#dfe5ff"]); c.fillRect(-20, y0 - 20, 430, Math.max(0, shut + 34 - y0));
    const rows = []; for (let y = shut + 72; y > y0 - 60; y -= 44) rows.push(y);
    rows.reverse().forEach((y, i) => {
      const near = 1 - Math.min(1, (shut + 84 - y) / 420);
      for (let x = (i % 2) * 48 - 20; x < 430; x += 92) cloud(b, x + (rnd() - 0.5) * 30, y + (rnd() - 0.5) * 20, 1.35 + near * 0.5 + rnd() * 0.3, low, 4);
    });
    // one long roll of cloud closes the bank at the bottom
    const over = [], under = [];
    for (let x = -34, i = 0; x < 450; x += 50 + rnd() * 26, i++) { over.push([x, shut + 66 + (i % 2) * 9]); under.push([x + 22, shut + 90 + (i % 2) * 8]); }
    b.sheet(scallop(over, 0.54) + scallop(under.reverse(), 0.58, "L") + "Z", b.fade(0, shut + 44, 0, shut + 108, ["#ffffff", "#fffdf8", "#fff1e4", low]), 5);
  }
  function soon(b, x, y, k) {      // the paper sign in front of the clouds
    b.at(x, y, k, () => {
      b.line("M-58 -64V-26M58 -64V-26", 2.4, "#c99a5b"); cloud(b, -58, -52, 0.8, "#f7cdb4", 2); cloud(b, 58, -52, 0.8, "#f7cdb4", 2);
      b.sheet(cut([[-92, -30], [92, -34], [94, 14], [-90, 18]], 9), WOOD[0], 5); b.fill(cut([[-88, -26], [88, -30], [90, 10], [-86, 14]], 7), b.fade(0, -30, 0, 14, ["#fff9e6", "#ffeec8"]));
      const c = b.c; c.font = `21px "Lilita One", ui-rounded, "Arial Rounded MT Bold", "Trebuchet MS", sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.save(); c.rotate(-0.02); c.fillStyle = "#5a3324"; c.fillText("More lands soon!", 1, -6); c.restore();
      for (const [sx, sy] of [[-91, -30], [93, 13]]) b.at(sx, sy, 1.05, () => b.sheet(Art.star5(9, 0.55), "#ffd23d", 1));
    });
  }
  // The map y where the clouds have closed for good, plus a third of a screen of cloud. 0: the whole map.
  const shutAt = (level) => N(level).y - 190;
  const topFor = (level) => (level && level < last ? Math.max(0, shutAt(level) - 280) : 0);

  let endOfWorld = null;      // what is painted above the last land. Without one, the clouds close.

  // Paints the part of the map between y0 and y1, a bite at a time.
  function* paint(cv, y0, y1, u, closed, things) {
    const c = cv.getContext("2d"), b = Brush(c, u, 7), hidden = closed ? shutAt(closed) - 20 : -1e9;
    c.setTransform(u, 0, 0, u, 0, -Math.round(y0 * u)); c.imageSmoothingQuality = "high"; b.fine = true;
    if (!closed && endOfWorld && y0 < TERRACES[0].y + 40) { b.shade = "24,20,80"; endOfWorld(b); yield; }
    for (let i = 0; i < TERRACES.length; i++) {
      const t = TERRACES[i], next = TERRACES[i + 1], low = next ? next.y : MAP_H + 60;
      if (low + 30 < Math.max(y0, hidden) || t.y - 200 > y1) continue;
      t.back = TERRACES[i - 1] || t;
      b.shade = ["", "14,46,26", "104,44,34", "40,40,120"][t.paper.land]; b.light = [-0.5, -0.8];
      terrace(b, t, next); yield;
      if (t.kind === "gorge") planks(b, t.y - t.h - 4, t.y + 8, 21);
      let n = 0;
      for (const g of things) {
        if (g.y < t.y - (i ? 0 : 60) || g.y >= low || g.y < y0 - 20 || g.y - 230 > y1 || g.y < hidden || (closed && g.y - (g.tall || 0) < hidden + 118)) continue;
        b.seed(Math.round(g.y * 7 + g.x)); b.light = [-0.5, -0.8]; g.fn(b); if (++n % 4 === 0) yield;
      }
    }
    if (closed || !endOfWorld) { const at = closed || last; if (shutAt(at) + 140 > y0) { b.shade = "120,90,130"; cloudBank(b, y0, shutAt(at), landOf(at) < 3); yield; soon(b, 195, shutAt(at) + 4, 1.05); } }
    paperGrain(c, cv.width, cv.height, u, Math.round(y0 * u)); yield;
  }

  // Fills el with the map: one canvas per land, painted in small bites so nothing stutters.
  // first: the land to paint first. last: the last level that is out (the rest hides behind clouds).
  // Call it again with another "first" to move that land to the front.
  function mountWorld(el, first, lastOut) {
    const closed = lastOut && lastOut < last ? lastOut : 0;
    const order = (jobs) => jobs.sort((p, q) => Math.abs(p.land - (first || 1)) - Math.abs(q.land - (first || 1)));
    if (el.world && el.world.closed === closed) { order(el.world.jobs); return el.world.ready; }
    const wide = el.clientWidth || Math.min(430, innerWidth), u = Math.min(2.7, Math.sqrt(13.4e6 / (390 * MAP_H)), Math.max(1.6, (wide * (window.devicePixelRatio || 1)) / 390));
    const top = Math.max(0, topFor(closed) - 60), tall = Math.round(MAP_H * u), jobs = [], parts = [], world = el.world = { closed, jobs, parts };
    el.innerHTML = ""; el.style.overflow = "hidden"; el.style.background = closed ? "#dff0fa" : LANDS[0].ground;
    const things = layout();
    LANDS.forEach((l, i) => {
      const next = LANDS[i + 1], y1 = l.from === 1 ? MAP_H : (N(l.from).y + N(l.from - 1).y) / 2, y0 = next ? (N(next.from).y + N(l.to).y) / 2 : 0;
      const a = Math.round(Math.max(y0, top) * u), z = Math.round(y1 * u); if (z <= a + 4) return;
      const cv = document.createElement("canvas"), full = Math.min(tall, z + 1);      // one pixel of overlap hides the seam
      cv.width = Math.round(390 * u); cv.height = full - a;
      cv.style.cssText = `position:absolute;left:0;width:100%;top:${(a / tall) * 100}%;height:${((full - a) / tall) * 100}%;opacity:0;transition:opacity .25s`;
      el.append(cv); parts.push({ land: l.id, cv }); jobs.push({ land: l.id, cv, go: paint(cv, a / u, full / u, u, closed, things) });
    });
    order(jobs);
    world.ready = new Promise((done) => {
      const bite = () => {
        const until = performance.now() + (el.offsetParent ? 34 : 10);
        while (jobs.length && performance.now() < until) if (jobs[0].go.next().done) { jobs[0].cv.style.opacity = 1; jobs.shift(); }
        if (jobs.length) setTimeout(bite, 0); else done();
      };
      const font = document.fonts && document.fonts.load ? document.fonts.load('20px "Lilita One"').catch(() => 0) : 0;
      Promise.race([font, new Promise((ok) => setTimeout(ok, 400))]).then(bite);
    });
    return world.ready;
  }

  // The ribbon signs at the border of each land, as SVG so they sit on top of the travelled road.
  const signs = (lastOut, book) => LANDS.map((l, i) => Object.assign({}, l, { name: BOOKS[book || 0].lands[i][0] })).filter((l) => !lastOut || l.from <= lastOut).map((l) => {
    const y = l.from === 1 ? N(1).y + 104 : N(l.from).y + 70, half = l.name.length * 6 + 26, { S, P } = Art;
    return `<g transform="translate(195 ${y})">${Art.group([
      S(`M${-half - 20} -9H${-half + 12}V19H${-half - 20}L${-half - 11} 5ZM${half + 20} -9H${half - 12}V19H${half + 20}L${half + 11} 5Z`, l.sign, 3),
      S(`M${-half} -17Q0 -23 ${half} -17V13Q0 7 ${-half} 13Z`, l.sign, 3.2, [P(`M${-half} -24H${half}V-13Q0 -19 ${-half} -13Z`, "#ffffff55")])], 3.2)}<text y="4">${l.name}</text></g>`;
  }).join("");

  // ------------------------------------------------------------ things that drift past
  const DRIFT = {
    1: { n: 18, make(b, i) {        // six leaves, the rest pollen
      if (i > 5) { b.glow(0, 0, 6, 6, 0, "255,250,170", 0.9); b.dot(0, 0, 1.5, "#fffbd0"); return; }
      const t = [LEAF.sun, LEAF.gold, LEAF.mid][i % 3]; b.fill("M0 8C-6 3 -6 -4 0 -9C6 -4 6 3 0 8Z", t[1]); b.fill("M0 8C6 3 6 -4 0 -9Z", t[2]); b.line("M0 9V-6", 0.8, t[0]);
    }, half: (i) => (i < 6 ? 11 : 6), move: (i) => (i < 6 ? [15, 22, 20, 1.1] : [5, -7, 13, 0]) },
    2: { n: 17, make(b, i) {        // three rolling seed heads, the rest dust
      if (i > 2) { b.glow(0, 0, i % 3 ? 4 : 7, i % 3 ? 4 : 7, 0, "255,238,190", 0.75); return; }
      b.line("M0 -7V7M-7 0H7M-5 -5L5 5M5 -5L-5 5", 0.9, "rgba(150,96,48,.8)"); b.line(oval(0, 0, 7, 6) + oval(0, 0, 4, 7), 0.9, "rgba(176,116,60,.8)");
    }, half: (i) => (i < 3 ? 9 : 7), move: (i) => (i < 3 ? [34, 3, 9, 2.4] : [13, -2, 10, 0]) },
  };
  // Leaves, dust or snow. draw(ctx, seconds, canvas width, canvas height, pixels per css pixel)
  function ambient(land) {
    const D = DRIFT[(land && land.id) || land] || DRIFT[1], K = 2.5, SIDE = 26, sheet = document.createElement("canvas"), b = Brush(sheet.getContext("2d"), K, 41 + D.n);
    sheet.width = SIDE * K * D.n; sheet.height = SIDE * K;
    const bits = [];       // everything is worked out here, so a frame only adds and draws
    for (let i = 0; i < D.n; i++) {
      b.c.setTransform(K, 0, 0, K, (i + 0.5) * SIDE * K, (SIDE / 2) * K); D.make(b, i);
      const m = D.move(i); bits.push({ half: D.half(i), x: (i * 0.618) % 1, y: b.rnd(), size: b.span(0.62, 1.15), phase: b.rnd() * 6.3, vx: m ? m[0] : 0, vy: m ? m[1] : 0, sway: m ? m[2] : 0, spin: m ? m[3] : 0, star: !m });
    }
    return {
      draw(ctx, t, w, h, dpr) {
        const r = dpr || 1, W = w / r + 40, H = h / r + 40, px = SIDE * K;
        ctx.save();
        for (let i = 0; i < bits.length; i++) {
          const p = bits[i], beat = Math.sin(t * (p.star ? 2.2 : 0.9) + p.phase);
          let x = (p.x * W + p.vx * t) % W, y = p.star ? 26 + p.y * h / r * 0.2 : (p.y * H + p.vy * t) % H; if (y < 0) y += H;
          x += beat * p.sway - 20; if (!p.star) y -= 20;
          const s = p.size * r * (p.star ? 0.45 + 0.5 * beat * beat : 1), a = p.spin ? t * p.spin + p.phase : 0, co = Math.cos(a) * s, si = Math.sin(a) * s;
          ctx.globalAlpha = p.star ? 0.35 + 0.65 * beat * beat : p.vy < 0 ? 0.55 + 0.4 * beat : 0.92;
          ctx.setTransform(co, si, -si, co, x * r, y * r); ctx.drawImage(sheet, i * px + (SIDE / 2 - p.half) * K, (SIDE / 2 - p.half) * K, p.half * 2 * K, p.half * 2 * K, -p.half, -p.half, p.half * 2, p.half * 2);
        }
        ctx.restore();
      },
    };
  }

  return {
    LANDS, WORLDS: LANDS, BOOKS, PER_BOOK, bookOf, chapterOf, spotOf, tintOf, paintBook, landOf, board, forest: (cv, o) => board(cv, Object.assign({}, o, { land: 1 })), ambient,
    MAP_H, nodes, road, along, topFor, signs, mountWorld,
  };
})();
