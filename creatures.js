"use strict";
// The cast: six creatures for every land, drawn with the paper kit in art.js.
// Each one is drawn around the middle of its hit circle: about 68 units tall, feet at y = 32,
// and always inside the box from (-56, -50) to (56, 50).
// To add a land, add six drawings and one more entry to LANDS at the bottom.
const Creatures = (function () {
  const { INK, PAPER, S, P, L, E, put, cloud, blob, poly, star, lighter, darker, rad, lit, cast, limb,
    eyes, mouth, cheeks, daisy, goldStar, acornCap, plaster } = Art;
  // Chooses a value by mood. Moods that are not listed use "open".
  const by = (mood, set) => (set[mood] === undefined ? set.open : set[mood]);
  const mirror = (shapes) => put(shapes, 0, 0, 1, 0, true);
  const both = (shapes) => [...shapes, ...mirror(shapes)];
  const smiles = (m) => m === "open" || m === "joy";

  // ---------- shared props ----------
  const leaf = (color) => [lit("M0 0C-9 -3 -11 -12 -6 -19C4 -16 7 -7 0 0Z", color, 2.7, [
    P("M0 1C7 -7 4 -16 -6 -19C-5 -12 -3 -6 0 1Z", darker(color, 0.16)), L("M-0.5 -2C-2 -8 -3.5 -12 -5 -15", 1.3, darker(color, 0.36))])];
  const dust = (x, y, k, flip) => put([lit("M-8 5C-13 5 -13 -2 -8 -2C-8 -8 1 -9 2 -4C8 -6 11 5 4 5Z", "#fff3dc", 2.6)], x, y, k, 0, flip);

  // ==================== LAND 1 ====================

  // Stump: always pleased to see you. A ladybird rides along on top.
  function stump(m) {
    const bark = "#cd7f50", deep = "#a05a35";
    const arm = by(m, { open: "M-15 8C-23 10 -29 8 -33 3", joy: "M-15 7C-24 6 -31 0 -34 -8", hurt: "M-15 8C-24 13 -31 12 -36 7", meh: "M-15 9C-23 9 -28 14 -29 20", attack: "M-15 5C-26 3 -32 -5 -32 -14" });
    const twig = [...limb("M0 3C0 -4 -2 -8 -4 -13", 4.6, "#b86f45", 5.6), ...put(leaf("#7fd97a"), -4, -10, 1.02, -46), ...put(leaf("#a6e67f"), -3, -11, 0.84, 44)];
    const body = lit("M-21 -13C-21 3 -22 12 -27 20C-30 24 -36 26 -36 30C-36 33.5 -29 33 -24.5 29.5C-22.5 34 -18 36 -14.5 33.5C-12 31.5 -11 29.5 -9 27.5C-7 31 -4 34 0 34C4 34 7 31 9 27.5C11 29.5 12 31.5 14.5 33.5C18 36 22.5 34 24.5 29.5C29 33 36 33.5 36 30C36 26 30 24 27 20C22 12 21 3 21 -13Z", bark, 3.3, [
      P("M14 -14C14 4 17 17 30 36H46V-14Z", "#b5683f"), P("M-22 -14C-21 4 -20 14 -26 24L-20 26C-16 14 -16 0 -16 -14Z", "#e09c6c"),
      L("M-17 -6V-1M17 14C17.5 19 20 23 24 26M-18 18C-19 22 -22 25 -26 27M16.5 -5V0", 1.9, deep),
      L("M-2 31C-8 29 -7 21.5 -1 21.5C4 21.5 5 27 0.5 27C-2 27 -2 25 0 25", 1.9, deep), cast(E(0, -13, 22, 7.6), 0, 4, 0.3)]);
    const arms = both(limb(arm, 10, bark));
    return [
      ...put(twig, -12, -16, 1, -6), ...put(twig, 12, -16, 1, 6, true),
      arms[0], arms[3], body, arms[1], arms[2], arms[4], arms[5],
      lit(E(0, -13, 21.8, 7.6), "#fbdfa9", 3.2, [L(E(-0.5, -13, 14.6, 4.6), 1.8, "#d9a162"), L("M-7 -13.5C-5 -16.5 5 -16.5 6 -13C6 -11.5 1 -11 -1 -12.5", 1.7, "#d9a162")]),
      ...put([S(E(-6, 0.6, 2.6), INK, 2), lit("M-6 3C-6 -6.5 6 -6.5 6 3Z", "#f2544b", 2.3, [L("M0.5 -5V3", 1.5), P(E(-2.8, -0.2, 1.4) + E(3.6, -0.4, 1.4), INK)])], 1, -17.5, 1, 5),
      ...eyes(m, -9.4, 9.4, 3, 3.9), ...cheeks(-16, 16, 10.5, 1.05), ...mouth(m, 0, 7.6, 1.08),
    ];
  }

  // Rock golem: wants to look scary. Keeps a daisy on his head.
  function golem(m) {
    const c = "#bcacdf", hi = "#e2d9f6", mid = "#a591cf", low = "#8573b4", seam = "#6d5b9c70";
    const [fx, fy, turn] = by(m, { open: [-37, -8, 0], joy: [-36, -20, 14], hurt: [-40, 3, -20], meh: [-34, 13, -30], attack: [-34, -25, 24] });
    const fist = [lit(poly([[-10.5, -4], [-5, -10.5], [4, -11], [10.5, -5], [11, 4], [5, 10.5], [-4, 10.5], [-11, 4]], 3), c, 3.2, [
      P("M-13 -13H1L-2 -4L-13 0Z", hi), P("M13 -1L4 3L-1 13H13Z", mid), L("M-5 -3.5C-4 -7 0 -7 0.5 -3.5C1 -6.5 5 -6.5 5.5 -3", 2)])];
    return [
      ...both([lit(poly([[-23, 20], [-28, 32], [-6, 33], [-5, 21]], 3), mid, 3.2, [P("M-30 27H-4V36H-30Z", low), P("M-30 18H-18L-22 28H-30Z", c)])]),
      ...both([...limb(`M-22 3L${fx} ${fy + 5}`, 9.5, mid, 6), ...put(fist, fx, fy, 1, turn)]),
      lit(poly([[-20, -4], [-30, 5], [-31, 16], [-23, 26], [-9, 30], [9, 30], [23, 26], [31, 16], [30, 5], [20, -4]], 4), c, 3.3, [
        P("M-34 15L-21 21L-8 17L4 22L18 17L34 13V36H-34Z", mid), P("M-26 25L-8 28L8 25L26 27V36H-26Z", low), P("M-32 4L-20 10L-16 -2V-10H-32Z", hi), P("M20 -4L18 8L32 13V-6Z", mid),
        L("M-21 21L-20 10M18 17L18 8M-8 17L-10 30M4 22L6 30", 1.4, seam), cast("M-26 -12H26V1H-26Z", 0, 5, 0.3)]),
      ...both([lit(poly([[-34, -1], [-27, -8.5], [-16, -4], [-18, 6], [-30, 8]], 2.5), hi, 3, [P("M-21 -10L-24 1L-32 10H-13V-10Z", c)])]),
      lit(poly([[-23, -1], [-26, -13], [-20, -25], [-7, -30], [8, -30], [21, -25], [26, -13], [23, -1], [9, 3.5], [-9, 3.5]], 4), "#c9bbe7", 3.3, [
        P("M-29 -9L-18 -14L-12 -32H-30Z", hi), P("M13 -32L19 -14L15 5H30V-32Z", "#ad9ad6"), P("M-26 -2L-10 0.5L0 5H-26Z", "#b2a1d9"), P("M19 -14L15 5H29V-9Z", low + "b0"),
        L("M-18 -14L-12 -32M19 -14L13 -32", 1.3, seam)]),
      lit(poly([[-15, -26], [-12, -33], [-1, -37.5], [11, -34], [15, -26], [6, -22], [-7, -22]], 2.6), mid, 3, [P("M-18 -26L-6 -30L-2 -40H-18Z", hi), P("M4 -40L6 -29L3 -20H18V-40Z", low), L("M-6 -30L6 -29", 1.3, seam)]),
      ...daisy(13, -33, 0.78),
      lit(poly([[0, 7], [7.5, 16], [0, 25], [-7.5, 16]], 1.6), "#ffd23d", 2.8, [P("M0 6V26H9V6Z", "#f0a92290"), P("M0 7L-7 16H0Z", "#fff1a6")]),
      ...eyes(m, -10, 10, -12.5, 3.9), ...cheeks(-17.5, 17.5, -5.5, 1.05), ...mouth(m, 0, -8, 1.05),
      ...(smiles(m) ? [L("M-16 -21.5L-7 -18.8M16 -21.5L7 -18.8", 3)] : []),
    ];
  }

  // Bat: it is far past his bedtime. The sleep mask is still on his forehead.
  function bat(m) {
    const fur = "#9c85e0", wingc = "#7159bc", pink = "#ff9fb4";
    const wing = [lit("M-12 -6C-16 -15 -23 -22 -33 -26C-36 -27 -37 -24 -35.5 -21C-43 -16 -47 -5 -45 7C-41 1 -36 1 -33 8C-29 3 -24 4 -21 13C-18 10 -14 10 -10 11Z", wingc, 3.2, [
      P("M-35 -21C-28 -12 -20 -4 -10 2V-10L-34 -30Z", lighter(wingc, 0.16)), L("M-35 -21C-36 -11 -35 -2 -33 7M-35 -21C-29 -11 -24 0 -21 11", 2, darker(wingc, 0.4))])];
    const up = by(m, { open: 0, joy: 12, hurt: -24, meh: -14, attack: 20 });
    return [
      ...put(wing, 0, 0, 1, up), ...put(wing, 0, 0, 1, -up, true),
      ...both([lit("M-22 -8C-30 -20 -31 -34 -26 -38.5C-17 -37 -9 -29 -6 -19Z", fur, 3.2, [P("M-19.5 -13C-25 -21 -25.5 -29 -23.5 -33C-17.5 -31 -13 -26 -10.5 -20Z", "#ffa9b8")]),
        lit("M-12 21C-14 30 -10 32 -7.5 30.5C-4.5 32 -2 30 -3 22Z", wingc, 2.8)]),
      lit("M-23 0C-22 -15 -13 -22 -4 -23C-4 -26 -1 -28 1 -29C1 -26 3 -25 5 -25C5 -24 5 -23 4.5 -22.8C13 -22 22 -15 23 0C23 3 25 7 28 9C25 11 22 11 20.5 11C17 21 9 26 0 26C-9 26 -17 21 -20.5 11C-22 11 -25 11 -28 9C-25 7 -23 3 -23 0Z", fur, 3.3, [
        P("M-16 32C-20 20 -14 13 -9.5 15.5C-7 18 -6 14 0 14C6 14 7 18 9.5 15.5C14 13 20 20 16 32Z", "#e6dcfc")]),
      L("M-22 -8C-14 -12 14 -12 22 -8", 4.6), L("M-22 -8C-14 -12 14 -12 22 -8", 1.7, pink),
      lit("M0 -17.5C8 -21 16.5 -18 15.5 -12C14.5 -6.5 5 -6 2 -9.5Q0 -11 -2 -9.5C-5 -6 -14.5 -6.5 -15.5 -12C-16.5 -18 -8 -21 0 -17.5Z", pink, 2.8, [L("M-11.5 -13.5Q-8 -10.5 -4.5 -13.5M4.5 -13.5Q8 -10.5 11.5 -13.5", 1.9, "#a83d5f")]),
      ...eyes(m, -9.4, 9.4, 3, 4.1), ...cheeks(-17, 17, 10, 1.05),
      ...(m === "hurt" ? mouth(m, 0, 8) : m === "meh" ? [L("M-5 12Q0 10.5 5 11.5", 2.4)] : m === "open" ? [L("M-6 9Q-3 12.8 0 10Q3 12.8 6 9", 2.4)] : mouth(m, 0, 8, 1)),
      ...(m === "hurt" ? [] : [S("M2 10.5L4 15.9L6.4 9.9Z", "#fff", 1.6)]),
    ];
  }

  // Mushroom knight: takes guard duty very seriously. Armed with a soup spoon.
  function mushroom(m) {
    const cream = "#fff0d6", plate = "M-17 -14Q0 -9 17 -14C20 3 12 14 0 20C-12 14 -20 3 -17 -14Z";
    const lift = by(m, { open: 0, joy: -5, hurt: 3, meh: 4, attack: -9 });
    const spoon = [...limb("M0 16V-8", 3.8, "#c98a52", 5), lit(E(0, -15, 6.8, 8.6), "#d99b60", 2.8, [P(E(0.6, -14, 4.2, 5.8), "#b3743f"), P(E(-0.4, -13.4, 3, 4), "#c5854c")])];
    const foot = [lit("M-12 24C-16 34 -8 34 -7 34H-1Q2 34 1 25Z", "#e6c99b", 3.1)];
    return [
      ...foot, ...put(foot, 12, 0, 1, 0, true),
      ...put(spoon, 36, 10 + lift, 1, by(m, { open: 8, attack: -16, meh: 42, hurt: 34 })),
      ...limb(`M18 17Q28 ${20 + lift * 0.5} 34 ${15 + lift}`, 7, cream, 6),
      lit("M-13 -8C-15 6 -17 19 -13 27C-7 32 19 32 25 27C29 19 27 6 25 -8Z", cream, 3.3, [P("M17 -6C20 8 21 22 12 34H34V-6Z", "#edd3aa"), cast("M-31 -12C-18 -4 22 -4 34 -12V-20H-31Z", 0, 6, 0.24)]),
      lit("M-32 -12C-34 -29 -17 -38.5 2 -38.5C21 -38.5 38 -29 36 -12C32 -5 22 -3 2 -3C-18 -3 -28 -5 -32 -12Z", "#f2605a", 3.4, [
        P("M19 -42C28 -30 30 -16 26 2H46V-42Z", "#d5423f"),
        P(E(-14, -26, 7.4, 6) + E(10, -31.5, 8, 5) + E(29, -22, 5.6, 6.6) + E(6, -18.5, 4.6, 3.6) + E(-28, -15, 3.8, 4.4), "#fff4df")], { rim: 0.8 }),
      lit("M-33 -15C-20 -8 24 -8 37 -15L36 -7.5C26 0.5 -22 0.5 -32 -7.5Z", "#cfd3de", 3.1, [P("M17 -15V3H42V-17Z", "#a3a8ba"), L("M-31 -10.5C-19 -4.5 22 -4.5 35 -10.5", 1.3, "#ffffffb0")]),
      P(E(-24, -7.2, 1.7) + E(-9, -4.4, 1.7) + E(9, -4.2, 1.7) + E(27, -7.2, 1.7), INK),
      ...eyes(m, -0.6, 15, 8, 3.7), ...cheeks(-6.6, 20.6, 14.5, 0.95), ...mouth(m, 7.2, 12.5, 0.92),
      ...(smiles(m) ? [L("M-5 1.4L2.5 3.4M19.5 1.4L12 3.4", 2.8)] : []),
      ...put([lit(plate, "#e4e8ee", 3.6, [P("M0 -20V24H20V-20Z", "#b4bac9"), L(plate, 8.8, "#7c8399"), L(plate, 5.4, "#c3c8d6")], { rim: 0.9 }), ...put(goldStar(9, 2.8), 0, 1)],
        by(m, { open: -26, attack: -23, hurt: -28, meh: -27 }), by(m, { open: 18.5, attack: 16, meh: 19 }), 0.9, by(m, { open: -4, hurt: -14, attack: 4 })),
    ];
  }

  // Acorn chipmunks: one cheers, one has his cheeks full, one guards the snack.
  function chipmunks(m) {
    const cream = "#fff1d6";
    const chip = (x, y, k, flip, fur, stripe, job) => {
      const face = m === "open" && job !== "cheer" ? "joy" : m, cheer = job === "cheer" && smiles(m);
      const full = job === "full" && smiles(m), wide = full ? 2.5 : 0;
      const paw = (px, py) => S(E(px, py, 3.4, 3), fur, 2.6);
      return put([
        lit("M7 16C22 20 30 6 23 -4C17 -12 7 -9 10 -1C12 3 17 1 15.5 -2C20 3 16 9 6 8Z", fur, 3.2, [L("M12 14.5C23 15 26 3 19 -5", 4, stripe)]),
        lit("M-10 6C-14 18 -9 23 0 23C9 23 14 18 10 6Z", fur, 3.1, [P(E(0, 18, 7, 9), cream), cast(E(0, 0, 17, 13), 0, 4, 0.28)]),
        ...both([lit(E(-6.5, 22, 4.6, 2.8), fur, 2.6)]),
        ...(cheer ? both(limb("M-10 12L-19 3", 5, fur, 5)) : []),
        lit(blob([[-17 - wide, 5], [-15.5, -6], [-7, -14], [7, -14], [15.5, -6], [17 + wide, 5], [10, 13], [0, 14], [-10, 13]]), fur, 3.3, [
          P(E(-9, 8, 12.5, 9) + E(9, 8, 12.5, 9), cream), P("M-2.8 -18H2.8L1.8 -2Q0 0 -1.8 -2ZM-15 -14L-8.5 -16L-7.5 -5L-11 -4ZM15 -14L8.5 -16L7.5 -5L11 -4Z", stripe)]),
        ...put([acornCap(14, 11.5), ...limb("M0 -9.5Q0 -12.5 2.8 -14.5", 3, "#a8623a", 4.8)], 0, -9.5),
        ...eyes(face, -7.4, 7.4, 0, 3.3), ...cheeks(-12.8 - wide * 0.6, 12.8 + wide * 0.6, 6, 0.9), P(E(0, 3.4, 2.1, 1.5), INK),
        ...(full || (m === "open" && job === "snack") ? [L("M-3.8 6.2Q-1.9 9 0 6.4Q1.9 9 3.8 6.2", 2)] : cheer || m === "attack" || m === "joy" ? mouth(m, 0, 5.6, 0.72) : m === "hurt" ? mouth(m, 0, 4.8, 0.68) : [L("M-3 8.3H3", 2.1)]),
        ...(job === "snack" ? [...put([lit("M-6.5 0C-6.5 6 -3 9 0 10.5C3 9 6.5 6 6.5 0Z", "#f4a746", 2.6), acornCap(8, 6)], 0, 15), paw(-8, 17.5), paw(8, 17.5)] : job === "full" ? [paw(-5.5, 16), paw(5.5, 16)] : []),
      ], x, y, k, 0, flip);
    };
    return [...chip(0, -16, 0.92, false, "#e8a765", "#a8623a", "cheer"), ...chip(-19.5, 10.5, 0.9, true, "#dc9a5b", "#97552f", "full"), ...chip(19.5, 10.5, 0.9, false, "#f2bb7e", "#b06c40", "snack")];
  }

  // Fox kit: sure he is a superhero. The cape was a napkin until this morning.
  function fox(m) {
    const fur = "#f58a3c", low = "#d9682a", white = "#fff6e8", sock = "#5a3a33", cape = "#2fa9a4";
    const back = limb("M22 12C28 16 32 21 38 25", 8, fur, 6), front = limb("M-4 15C-10 19 -15 22 -22 24", 7.6, fur, 6);
    const boot = (d) => L(d, 7.8, sock);
    const flap = by(m, { open: 0, joy: -5, hurt: 12, meh: 9, attack: -6 });
    const ear = (x, s) => lit(`M${x} -11C${x - 7 * s} -23 ${x - 8 * s} -34 ${x - 5 * s} -39C${x + 4 * s} -36 ${x + 13 * s} -29 ${x + 17 * s} -20Z`, fur, 3.2, [
      P(`M${x + 2 * s} -13C${x - 3 * s} -22 ${x - 4 * s} -28 ${x - 2.6 * s} -32C${x + 4 * s} -30 ${x + 10 * s} -25 ${x + 13 * s} -20Z`, "#ffe3cf"), P(`M${x - 12 * s} -44H${x + 14 * s}L${x + 1 * s} -31L${x - 10 * s} -27Z`, sock)]);
    return [
      // the big tail
      lit("M18 14C24 2 23 -8 31 -17C36 -23 44 -25 48 -23C46 -19 50 -11 48 -2C46 10 34 20 20 19Z", fur, 3.3, [P("M28 -30H54V-6C48 -4 46 -9 41 -6C38 -11 34 -8 29 -12Z", white), P("M20 20C36 18 44 6 46 -6L54 0V24H20Z", low + "90")]),
      ...limb("M13 17C16 23 19 26 23 30", 7, low, 6), boot("M18.5 25.5L23 30"), ...limb("M3 17C0 23 -4 27 -10 30.5", 7, low, 6), boot("M-5 27.5L-10 30.5"),
      back[0], front[0],
      lit("M-8 5C2 -9 22 -8 27 5C29 14 22 20 8 20C-5 20 -13 16 -8 5Z", fur, 3.3, [P("M-10 28C0 13 12 17 22 14L18 30H-10Z", white), cast(E(-10, -4, 24, 18), 3, 4, 0.28)]),
      back[1], back[2], front[1], front[2], boot("M32.5 20.5L38 25"), boot("M-16.5 21.8L-22 24"), L("M18 7C15 10 15 14 18 17", 1.9, low),
      // the cape streams out behind
      ...put([lit("M-2 2C8 -12 20 -5 34 -15C40 -18 45 -16 47 -12C44 -10 45 -5 47 -2C40 -4 38 2 33 3C27 4 24 0 18 5C13 9 8 10 4 13Z", cape, 3.2, [P("M2 12C14 2 26 2 34 0C40 -4 44 -4 48 -4V14H2Z", "#1f8583"), L("M10 -1C20 -4 28 -5 38 -11", 1.8, "#7fdcd3")])], 0, 0, 1, flap),
      ear(-30, 1), ear(6, -1),
      // head: wide pointed cheeks and a small neat snout
      lit("M-12 -26C0 -26 8 -19 9 -8C12 -5 15 -2 19 1C15 4 11 5 8 5C3 11 -5 17 -12 17C-19 17 -27 11 -32 5C-35 5 -39 4 -43 1C-39 -2 -36 -5 -33 -8C-32 -19 -24 -26 -12 -26Z", "#ff9d4f", 3.4, [
        P("M-46 1C-37 -6 -24 -6 -16.5 3C-15 5 -9 5 -7.5 3C0 -6 13 -6 22 1V22H-46Z", white), P("M2 -28C9 -15 9 -5 3 -4L22 -4V-28Z", "#e8742c80"), P("M-15 -30C-14 -22 -13 -17 -12 -13C-11 -17 -10 -22 -9 -30Z", "#ffd0a0")]),
      ...put([lit("M-13 -4C-8 0 8 0 13 -4C16 -1 15 4 12 5C6 8 -6 8 -12 5C-15 4 -16 -1 -13 -4Z", cape, 3, [])], -10, 17, 0.9, -4), ...put(goldStar(5.6, 2.3), -12, 19.5),
      ...eyes(m, -22.5, -1.5, -5, 4), ...cheeks(-31, 7, 3, 1), lit("M-15.6 3C-15.6 0.5 -8.4 0.5 -8.4 3C-8.4 5 -10.5 6.5 -12 6.5C-13.5 6.5 -15.6 5 -15.6 3Z", "#3d2a30", 2, [P(E(-13.2, 2.6, 1.4, 0.8), "#fff")], { rim: 0 }),
      ...(m === "open" ? [L("M-17.5 8Q-14.5 11.8 -12 8.6Q-9.5 11.8 -6.5 8", 2.3)] : mouth(m, -12, 7.4, 0.78)),
    ];
  }

  // ==================== LAND 2 ====================

  // Cactus: only wants a hug. Nobody has said yes yet.
  function cactus(m) {
    const g = "#5fb866", dark = "#3d8f52";
    const [l, r] = by(m, {
      open: ["M-12 4H-23Q-31 4 -31 -5V-11", "M12 9H22Q30 9 30 0V-4"], joy: ["M-12 2H-22Q-31 1 -33 -10L-34 -16", "M12 5H22Q31 4 33 -7L34 -13"],
      hurt: ["M-12 4C-24 4 -30 8 -38 4", "M12 6C24 6 30 11 38 8"], meh: ["M-12 3H-22Q-30 3 -30 12V15", "M12 6H22Q30 6 30 14V17"], attack: ["M-12 2C-24 2 -30 -8 -29 -20", "M12 2C24 2 30 -8 29 -20"] });
    const spikes = (list) => L(list.map(([x, y]) => `M${x - 1.8} ${y - 2}L${x} ${y}L${x + 1.8} ${y - 2}`).join(""), 1.7, "#f4ffd9");
    const al = limb(l, 10.4, g, 6.2), ar = limb(r, 10.4, g, 6.2);
    const petals = [0, 60, 120, 180, 240, 300].flatMap((a) => put([lit("M0 0C-5 -3 -5 -11 0 -12C5 -11 5 -3 0 0Z", "#ff7fae", 2.6)], 0, 0, 1, a));
    return [
      ...both([lit("M-12 26C-15 34 -10 34 -8 34H-4Q-1 34 -2 26Z", "#c0623a", 3)]),
      al[0], ar[0],
      lit("M-17.5 22V-14C-17.5 -28 -10 -34 0 -34C10 -34 17.5 -28 17.5 -14V22Z", g, 3.3, [
        P("M9 -40C14 -20 14 4 12 26H24V-40Z", "#4da45b"), P("M-12 -26C-15 -12 -15 6 -14 24H-9C-10 4 -10 -14 -7 -30Z", "#8ed67f"),
        L("M-8 -31C-11 -18 -11 -12 -11 -11M8 -31C11 -18 11 -12 11 -11M0 -33V-22", 1.9, dark), spikes([[-13, 14], [13, 13], [0, -18], [-13.5, -14], [13.5, -13]])]),
      al[1], al[2], ar[1], ar[2],
      // the pot, with a heart on it
      lit("M-18 17H18L14 30Q13 33 9 33H-9Q-13 33 -14 30Z", "#d9774a", 3.2, [P("M6 14V36H22V14Z", "#bd5f38"), cast("M-22 12H22V21H-22Z", 0, 3, 0.3),
        P("M0 30.8C-7.5 26.5 -5 21.8 -2.2 22C-0.8 22.1 0 23.3 0 24.2C0 23.3 0.8 22.1 2.2 22C5 21.8 7.5 26.5 0 30.8Z", "#ffe3c4")]),
      lit(poly([[-21, 13], [21, 13], [20, 20.5], [-20, 20.5]], 2.6), "#e88a59", 3.1),
      ...put([...petals, lit(E(0, 0, 3.6), "#ffd23d", 2.2)], 8, -34, 0.78, 8),
      ...eyes(m, -7.8, 7.8, -8, 3.5), ...cheeks(-12.5, 12.5, -1.5, 0.95), ...mouth(m, 0, -4),
    ];
  }

  // Totem: three blocks in a wobbly pile. A lizard has claimed the top one for sunbathing.
  function totem(m) {
    const c = "#eab36c", hi = "#fbd596", low = "#c07b42", mark = "#7d4a2b", teal = "#3fc4bd";
    const slide = by(m, { open: 0, joy: 1.5, hurt: 4, meh: -1 }), y = by(m, { open: 6, joy: -8, hurt: 0, meh: 14, attack: -16 });
    const hand = [...limb(`M-24 4L-35 ${y}`, 7.5, low, 6), lit(poly([[-28, y - 9], [-44, y - 8], [-45, y + 8], [-29, y + 9]], 3), c, 3.2, [
      P(`M-46 ${y + 3}H-28V${y + 12}H-46Z`, "#c8874b"), L(`M-36.5 ${y + 9}V${y + 3}M-32.5 ${y + 9}V${y + 4}M-40.5 ${y + 9}V${y + 4}`, 1.8, mark)])];
    const zigzag = "M-22 23L-17 17L-12 23L-7 17L-2 23L3 17L8 23L13 17L18 23L22 18";
    return [
      ...both([lit(poly([[-25, 24], [-27, 33], [-7, 33], [-6, 24]], 2.6), low, 3.1)]),
      lit(poly([[-24, 8], [25, 9], [27, 28], [-26, 28]], 3), c, 3.3, [
        P("M-30 20H30V32H-30Z", "#c8874b"), P("M12 6L16 30H32V6Z", "#d6955078"), cast("M-32 4H32V12H-32Z", 0, 3, 0.32), L(zigzag, 4.6, mark), L(zigzag, 2, teal)]),
      ...both(hand),
      ...put([lit(poly([[-28, -16], [27, -17], [29, 10], [-29, 11]], 3.6), "#f2bf79", 3.4, [
        P("M-32 -20H-14L-20 -4L-32 0Z", hi), P("M16 -20L20 -2L16 14H32V-20Z", "#d99a5490"), P("M-32 6L-12 8L8 5L32 8V16H-32Z", "#d6954f"), L("M-28 2L-24 4L-23 8M27 -10L23 -7", 1.9, low), cast("M-26 -24H26V-14H-26Z", 0, 3, 0.3)])], slide, 0),
      ...put([lit(poly([[-19, -33], [17, -34], [21, -16], [-22, -15]], 3), c, 3.2, [
        P("M-26 -36H-6L-12 -14H-26Z", hi), P("M10 -36L14 -14H26V-36Z", "#c8874b"),
        S(E(0, -24, 5), teal, 2.4, [P(E(-1.6, -25.8, 1.8, 1.3), "#d8fff8")]), L("M0 -31.5V-31M-7.5 -24H-8.5M7.5 -24H8.5M-5.5 -29.5L-6 -30M5.5 -29.5L6 -30", 2.2, mark)])], -slide * 0.7, 0, 1, slide * 0.7),
      // the lizard
      ...put([...limb("M11 1C17 1 20 5 18 10C17 13 21 14 22 12", 2.6, "#8ecf5a", 4.6), ...limb("M-3 1L-5 4M7 1L9 4", 2, "#8ecf5a", 4),
        lit("M-13 -1C-13 -6 -6 -6 -3 -4C3 -6 11 -4 12 0C12 3 2 3 -4 2.5C-9 3 -13 2 -13 -1Z", "#8ecf5a", 2.6), L("M-10.5 -1.5Q-9 -3 -7.5 -1.5", 1.6)], 1, -36, 0.86, -2),
      ...put([...eyes(m, -11, 11, -5.5, 3.6), ...cheeks(-19, 19, 1.5), ...mouth(m, 0, -2.2), ...(smiles(m) ? [L("M-15.5 -12.5H-7M15.5 -12.5H7", 2.8)] : [])], slide, 0),
    ];
  }

  // Vulture chick: dressed for dinner. Has never caught any.
  function vulture(m) {
    const f = "#86647a", deep = "#543c4c";
    const up = by(m, { open: 0, joy: 14, hurt: -26, meh: -16, attack: 24 });
    const wing = [lit("M-10 4C-18 -6 -28 -13 -42 -14C-46 -14 -46 -10 -42 -9C-47 -8 -47 -3 -42 -2.5C-46 0 -44 5 -39 4C-41 8 -37 11 -33 9C-32 14 -24 15 -12 16Z", f, 3.2, [
      P("M-10 0C-20 -8 -30 -12 -44 -13V-18H-10Z", lighter(f, 0.2)), L("M-41 -9C-34 -8 -28 -5 -24 -2M-41 -2.5C-35 -2 -30 0 -26 3M-38 4C-33 4 -30 5 -27 7", 1.9, deep)])];
    return [
      ...put(wing, 0, 2, 1, up), ...put(wing, 0, 2, 1, -up, true),
      ...both(limb("M-6 26V30M-6 30L-10 33M-6 30L-5.5 34M-6 30L-2 32.5", 2.4, "#f7a43b", 4.4)),
      lit(blob([[-17, 4], [-20, 12], [-23, 17, 1], [-18, 19], [-18, 25, 1], [-9, 25], [-4, 29, 1], [2, 26], [9, 28, 1], [11, 24], [18, 24, 1], [18, 18], [23, 15, 1], [20, 9], [16, 3], [0, -2]]), f, 3.3, [
        P("M-12 32C-14 16 -6 12 0 12C6 12 14 16 12 32Z", "#b393a4"), L("M-13 19l3 3l3 -3M7 19l3 3l3 -3", 1.8, "#6a4c5c")]),
      lit(cloud(0, 4, 20, 7.4, 11, 0.1, 0.56), "#fff3e2", 3.1, [cast(E(0, -13, 20, 16), 0, 4, 0.24)]),
      // napkin
      lit("M-10 4Q0 8 10 4L12 17Q6 22 0 24Q-6 22 -12 17Z", "#fffdf7", 2.8, [P("M-13 7H13V11H-13ZM-13 15H13V19H-13Z", "#ef6a6490"), P("M-7 0H-3V28H-7ZM3 0H7V28H3Z", "#ef6a6490")]),
      L("M-2 -30C-5 -35 -9 -36 -12 -34M1 -31C1 -37 -1 -39 -4 -41M4 -30C7 -36 11 -36 13 -34", 3),
      lit(blob([[-20, -11], [-16.5, -25], [0, -32], [16.5, -25], [20, -11], [14, 1], [0, 4], [-14, 1]]), "#ffb8a6", 3.3, [P(E(0, 1, 13, 7), "#ff9c8d80"), P(E(-8, -26, 6, 3), "#ffe2d6")]),
      ...eyes(m, -10, 10, -15, 4.2), ...cheeks(-15.5, 15.5, -6.5, 0.95),
      ...(m === "joy" || m === "attack" || m === "hurt" ? [lit("M-6 -4C-5 5 5 5 6 -4Z", "#e08a26", 2.7), P("M-4 -4C-3 1.5 3 1.5 4 -4Z", "#8f2436")] : []),
      lit("M-8 -8.5C-5.5 -12 5.5 -12 8 -8.5C8 -5 5 -4 3.5 -2.5C3 1 0 3.5 -2 2C-1 0 -2 -2 -4 -3.5C-6.5 -4 -8 -5 -8 -8.5Z", "#ffb63d", 3, [P(E(-2.6, -8.7, 3.2, 1.3), "#ffe39a"), L("M-3 -7V-6.6M3 -7V-6.6", 1.8, "#a8611a")]),
    ];
  }

  // Tortoise: his shell is his shield, so there he stands in his spotty shorts.
  function tortoise(m) {
    const g = "#9ccb62", dark = "#74a745", mark = "#7d4a2b";
    const [sx, sy, st] = by(m, { open: [-15, 13, 0], joy: [-17, 14, -8], hurt: [-20, 16, -18], meh: [-16, 15, 4], attack: [-13, 15, 8] });
    const wave = by(m, { open: "M15 8C22 10 27 8 31 3", joy: "M15 7C24 8 30 2 33 -7", hurt: "M15 7C24 12 31 11 36 6", meh: "M15 8C24 9 27 14 24 20", attack: "M15 6C26 4 32 -4 31 -13" });
    return [
      ...both([lit("M-15 22C-18 31 -17 34 -12 34H-5Q-2 34 -2 30V22Z", g, 3.1, [P("M-20 30H0V36H-20Z", dark)])]),
      ...limb("M15 25L22 29", 3.6, g, 5),
      lit("M-15 -4C-19 6 -20 18 -16 26C-10 29 10 29 16 26C20 18 19 6 15 -4Z", "#f7e3a4", 3.2, [L("M-18 6H18M-18 13H18M0 -6V16", 1.6, "#dcbf72"), cast(E(0, -17, 18, 16), 0, 5, 0.28)]),
      lit("M-18.5 14C-10 17 10 17 18.5 14C19 20 18 25 17 29Q9 31 2.5 29.5L0 24L-2.5 29.5Q-9 31 -17 29C-18 25 -19 20 -18.5 14Z", "#ff8fa3", 3, [P(E(13, 20, 2.2) + E(7, 25.5, 2.2) + E(5, 18.5, 2) + E(14, 27, 1.8), PAPER), L("M-19 16C-8 19 8 19 19 16", 2.4, "#fff")]),
      ...limb(wave, 7.4, g, 6),
      lit(blob([[-18, -14], [-16, -28], [-5, -35], [7, -35], [17, -27], [18, -14], [13, -4], [0, -1], [-13, -4]]), "#a9d56d", 3.3, [P(E(0, -2, 16, 6), "#c7e890"), P(E(-7, -29, 6, 3), "#d5f2a4"), P(E(10, -29, 2.6, 2) + E(14, -24, 1.8, 1.5), dark)]),
      ...eyes(m, -8.5, 8.5, -17, 3.8), ...cheeks(-14, 14, -10), ...mouth(m, 0, -12, 0.95),
      ...(m === "open" ? [L("M-12.5 -25.5Q-9 -27.5 -6 -26M12.5 -25.5Q9 -27.5 6 -26", 2.2)] : []),
      ...put([lit(E(0, 0, 21.5, 20.5), "#c98a4a", 3.5, [
        L(E(0, 0, 21.5, 20.5), 10, "#f1c987"), P("M22 -22V22H-22C0 20 16 4 22 -22Z", "#8a522f38"),
        L("M0 -9V-20M8 -4.5L18 -10M8 4.5L18 10M0 9V20M-8 4.5L-18 10M-8 -4.5L-18 -10", 2.6, mark),
        S("M0 -9L8 -4.5V4.5L0 9L-8 4.5V-4.5Z", "#dda05c", 2.6, [P("M-9 -10H4L-9 5Z", "#f2c283")]), L(E(0, 0, 16.6, 15.6), 2, mark)], { rim: 0.9 }),
        P(E(-11, -11.5, 4, 2.4), "#fff3d0c0")], sx, sy, 1, st),
      lit(E(sx + 17, sy + 5, 4.6, 4), g, 2.8),
    ];
  }

  // Meerkats: professional lookouts. One is looking the wrong way, one only popped up to check.
  function meerkats(m) {
    const cream = "#fff0d2", patch = "#7c4f38";
    const kat = (x, y, k, fur, job) => {
      const side = job === "wrong" ? 1 : 0, f = m === "open" && job === "peek" ? "joy" : m, fx = side * 2.4;
      // closed eyes are drawn in cream so they show up on the dark patches
      const look = eyes(f, -6.4 + fx, 6.4 + fx, -14, 3.2, side).map((s) => (f !== "open" && f !== "attack" && s.s ? Object.assign({}, s, { s: "#fff6e2" }) : s));
      const arms = job === "wrong" ? "M-8.5 6C-13 11 -9 15 -4 14" : job === "boss" ? "M-9 6C-16 7 -17 13 -10 14" : "M-8.5 7C-12 11 -9 13 -7 12";
      return put([
        ...(job === "peek" ? [] : both([lit(E(-5.5, 30, 5.2, 3.2), fur, 2.6)])),
        lit("M-9.5 -4C-12 8 -13 22 -9 28C-5 31 5 31 9 28C13 22 12 8 9.5 -4Z", fur, 3.1, [P("M-5.5 34C-8 20 -6 6 0 6C6 6 8 20 5.5 34Z", cream), cast(E(0, -12, 14, 13), 0, 4, 0.26)]),
        ...both(limb(arms, 4, fur, 5)),
        ...both([lit(E(-14, -20, 3.8, 4.2), "#8a5a3c", 2.6)]),
        lit("M-14.5 -14C-15 -24 -8 -29 0 -29C8 -29 15 -24 14.5 -14C14 -6 8 -1 0 -1C-8 -1 -14 -6 -14.5 -14Z", fur, 3.2, [P(E(fx, -5, 9, 7), cream), P(E(-7 + fx, -14, 5.4, 6) + E(7 + fx, -14, 5.4, 6), patch)]),
        ...look, P(E(fx, -8, 2.6, 1.9), INK),
        ...(m === "hurt" ? mouth(m, fx, -7, 0.62) : f === "joy" || m === "attack" ? mouth(m, fx, -5.8, 0.66) : [L(m === "meh" ? "M-2.5 -3.5H2.5" : `M${fx - 3.4} -5.3Q${fx - 1.7} -3 ${fx} -5.3Q${fx + 1.7} -3 ${fx + 3.4} -5.3`, 1.9)]),
        ...cheeks(-11 + fx, 11 + fx, -6.5, 0.72),
        // the boss has a hat
        ...(job === "boss" ? [lit("M-11 -24C-11 -36 -5 -39 0 -39C5 -39 11 -36 11 -24Z", "#f7ecd0", 3, [P("M-14 -29H14V-24H-14Z", "#c2703f"), P("M4 -42H14V-20H4Z", "#dcc9a080")]), lit("M-19 -22C-19 -26 -10 -26.5 0 -26.5C10 -26.5 19 -26 19 -22C19 -19.5 10 -21.5 0 -21.5C-10 -21.5 -19 -19.5 -19 -22Z", "#f7ecd0", 3)] : []),
      ], x, y, k);
    };
    return [
      ...kat(0, 0.5, 0.98, "#e8b277", "boss"), ...kat(-24, 6, 0.84, "#d1965c", "wrong"), ...kat(24, 11, 0.86, "#f3c790", "peek"),
      lit("M5 32C5 24 13 21 18 24C23 20 33 21 35 25C42 24 45 29 43 33C33 36 13 36 5 32Z", "#f8d79c", 3.1, [P("M5 36C15 29 33 31 45 27V40H5Z", "#dcae69"), P(E(16, 27.6, 1.2) + E(29, 26.4, 1.4) + E(36, 30, 1.1), "#b98748")]),
    ];
  }

  // Fennec: mostly ears. Hears a snack packet from two canyons away.
  function fennec(m) {
    const fur = "#f6cd8e", low = "#dca45f", white = "#fffaf0", band = "#e9536e";
    const back = limb("M-14 14C-20 18 -25 22 -31 26", 7, fur, 5.8), front = limb("M6 17C12 21 17 24 24 26", 6.8, fur, 5.8);
    const flop = by(m, { open: 0, joy: 5, hurt: 22, meh: 14, attack: -6 });
    const ear = [lit("M-9 4C-21 -6 -25 -22 -20 -34C-6 -32 7 -18 8 1Z", fur, 3.3, [P("M-6 3C-15 -6 -19 -18 -16.5 -28C-6 -25 3 -12 4 2Z", "#ff9fa8"), P("M-2 3C-5 -6 -10 -16 -16.5 -28C-6 -25 3 -12 4 2Z", "#ffc9c2"), L("M-8 -2L-5 -6.5M-11 -8L-7.5 -11.5", 1.7, white)])];
    return put([
      lit("M-18 14C-30 16 -44 8 -43 -5C-43 -14 -35 -19 -29 -17C-31 -12 -27 -10 -25 -8C-21 -2 -17 2 -13 6Z", fur, 3.3, [P("M-50 -4C-40 -10 -34 -8 -26 -14V-26H-50Z", "#8a5f42"), P("M-46 4C-36 14 -24 12 -14 10V22H-46Z", low)]),
      ...limb("M-5 18C-8 23 -11 27 -16 30.5", 6.4, low, 5.8), ...limb("M2 19C5 24 9 28 14 30.5", 6.4, low, 5.8),
      back[0], front[0],
      lit("M13 5C3 -8 -17 -7 -21 5C-23 14 -16 20.5 -4 20.5C9 20.5 18 16 13 5Z", fur, 3.3, [P("M-18 28C-14 16 4 14 16 22V30H-18Z", white), cast(E(12, -2, 24, 17), -3, 4, 0.28)]),
      back[1], back[2], front[1], front[2], L("M-10 6C-7 9 -7 13 -10 16", 1.9, low),
      ...put(ear, -5, -10, 1, -12 - flop), ...put(ear, 27, -8, 1, 18 + flop * 0.6, true),
      lit("M12 -20.5C23 -20.5 30 -15 31 -5C33 -3 35 -1.5 38 0C35 2 32 3 30 3C24 9 17 14 11.5 14C6 14 -1 9 -7 3.5C-10 3.5 -13 3 -16 1C-12 -1 -10 -3 -9 -5C-8 -15 0 -20.5 12 -20.5Z", "#fbd9a4", 3.4, [
        P("M-18 2C-9 -6 4 -5 11.5 2C19 -6 31 -7 40 -1V20H-18Z", white), P("M26 -22C32 -12 32 -4 27 -6L42 -4V-22Z", "#e9b46c80")]),
      lit("M-1 12C9 18 20 16 27 9C30 13 30 17 27 19C22 21 20 28 12 30C8 25 1 21 -2 17Z", band, 3, [P("M12 32C10 24 18 16 30 12V30Z", "#c23558"), P(E(5, 17, 1.6) + E(12, 20, 1.6) + E(19, 18, 1.6) + E(12, 25.5, 1.5), "#fff3c8")]),
      ...eyes(m, 1, 22, -4.5, 4.1), ...cheeks(-6, 29, 3, 1), P(E(11.7, 1, 3.3, 2.5), INK), P(E(10.7, 0.2, 1.1, 0.7), "#fff"),
      ...(m === "open" ? [L("M6 5.2Q8.8 9 11.7 5.8Q14.6 9 17.5 5.2", 2.3), S("M12.2 7.8C11.7 12.5 17 13 17 7.6Z", "#ff8f96", 1.9)] : mouth(m, 11.7, 5, 0.86)),
      ...dust(-40, 28, 0.8),
    ], -4, 0.5, 0.96);
  }


  // ---------- the list of lands ----------
  // rest: the usual face. cracks: drawn on top when a creature is badly hurt.
  const one = (name, shapes, rest, cracks, flies) => ({ name, rest, flies: !!flies, shapes, cracks });
  const crack = (d) => [L(d, 2.3)];
  const LANDS = {
    1: {
      treant: one("Stump", stump, "joy", plaster(-10, -7, -18, 0.8)),
      rock: one("Rock golem", golem, "open", crack("M5 -29L0 -23L5 -18L2 -15M-25 6L-16 11L-19 18L-12 24M23 4L15 9L20 17")),
      bat: one("Bat", bat, "open", plaster(12, 14, -24, 0.8), true),
      guard: one("Mushroom Knight", mushroom, "open", plaster(-8, -30, -24, 0.9)),
      rats: one("Chipmunks", chipmunks, "open", plaster(-18, 6, -14, 0.62)),
      wolf: one("Fox", fox, "open", plaster(-26, -18, -28, 0.8)),
    },
    2: {
      treant: one("Cactus", cactus, "open", plaster(-9, -22, -20, 0.8)),
      rock: one("Totem", totem, "open", crack("M8 -33L4 -27L8 -22M-28 -8L-21 -5L-24 1L-17 6M26 14L18 18L22 26")),
      bat: one("Vulture", vulture, "open", plaster(9, -24, 24, 0.7), true),
      guard: one("Tortoise", tortoise, "open", plaster(-9, -29, -20, 0.8)),
      rats: one("Meerkats", meerkats, "open", plaster(3, -23, -14, 0.6)),
      wolf: one("Fennec", fennec, "open", plaster(20, -15, 20, 0.7)),
    },
  };
  const get = (land, type) => (LANDS[land] || LANDS[1])[type];
  // A picture for menus, with the off-white sticker edge.
  function portrait(land, type, mood, cls) {
    const c = get(land, type);
    return Art.svg(c.shapes(mood || c.rest), "-56 -50 112 100", cls || "portrait", 3.4);
  }

  // The older names keep working and always mean land 1.
  for (const type of Object.keys(LANDS[1])) { Art.ENEMY[type] = LANDS[1][type].shapes; Art.REST[type] = LANDS[1][type].rest; }

  return { LANDS, get, portrait };
})();
