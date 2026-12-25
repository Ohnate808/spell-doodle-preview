"use strict";
// Pictures of the things on a board that are not creatures: treats, walls, puddles, fireworks, crowns.
// Every picture is a list of shapes, drawn by Art. "land" is 1 (wood), 2 (canyon) or 3 (snow).
const Extras = (function () {
  const { S, P, L, E, PAPER, ELEMENT, put } = Art;
  const bone = () => [
    S("M-13 -6C-19 -14 -28 -8 -24 0C-28 8 -19 14 -13 6H13C19 14 28 8 24 0C28 -8 19 -14 13 -6Z", "#fff6e0", 3.2, [P("M-26 3H26V14H-26Z", "#ead7b4"), P("M-12 -4H12V-1.500H-12Z", "#ffffff")]),
  ];
  // A wall is a row of these
  const BLOCK = {
    1: () => [S("M-15 11C-20 3 -17 -8 -9 -10C-7 -17 7 -17 9 -10C17 -8 20 3 15 11Q0 16 -15 11Z", "#3f9a35", 3.2, [P("M-18 3Q0 13 18 3V16H-18Z", "#26712f"), P(E(-6, -7, 5, 3.4) + E(5, -9, 4, 2.6), "#8ed14b")]), P(E(-8, 2, 2.2, 2.2) + E(7, -1, 2.2, 2.2), "#ffd9e4")],
    2: () => [S("M-15 -10Q0 -14 15 -10L16 10Q0 14 -16 10Z", "#e08a55", 3.2, [P("M-18 3H18V15H-18Z", "#b95f3a"), P("M-18 -14H18V-8H-18Z", "#ffc083")]), L("M-7 -2L-2 1L1 -2", 1.8, "#8f3b2b")],
    3: () => [S("M-14 -9L-4 -14L13 -10L16 8L4 13L-15 9Z", "#8fd2f2", 3.2, [P("M-18 3L18 0V16H-18Z", "#5aa3d8"), P("M-14 -9L-4 -14L4 -12L-6 4Z", "#d9f5ff")]), L("M5 -5L9 2", 1.8, "#ffffff")],
  };
  const TILE = {
    water: () => [S("M-30 2C-30 -14 -14 -20 2 -20C20 -21 31 -12 30 2C30 17 14 22 -2 22C-20 22 -30 15 -30 2Z", "#3f9ff0", 3, [P(E(4, 8, 27, 12), "#2b83d8"), P(E(-10, -10, 11, 3.4), "#a9dcff")]), L("M-20 6Q-12 1 -4 6M10 -8Q17 -12 22 -7", 2.2, "#d6f0ff"), ...put(ELEMENT.water, 3, -1, 0.95, 0)],
    fire: () => [S("M-30 3C-31 -12 -17 -21 0 -20C18 -21 31 -11 30 3C29 17 16 22 0 22C-17 22 -29 16 -30 3Z", "#6a3a35", 3, [P(E(0, 4, 23, 13), "#b3402e"), P(E(0, 5, 15, 8), "#ff9a3c")]), P(E(-20, -5, 3, 2) + E(19, -7, 3, 2) + E(-14, 14, 3, 2) + E(17, 12, 3, 2), "#ffb84a"), ...put(ELEMENT.fire, 0, -4, 0.95, 0)],
    wind: () => [S("M-30 2C-30 -13 -16 -20 0 -20C17 -20 30 -13 30 2C30 16 17 22 0 22C-17 22 -30 16 -30 2Z", "#c9d8d2", 3, [P(E(0, 5, 24, 14), "#4f9f8c"), P(E(0, 6, 19, 10), "#2f7a6e")]), ...put(ELEMENT.wind, 0, -4, 1, 0)],
  };
  const rocket = () => [
    L("M0 14V31", 4, "#a4602f"),
    S("M-12 13L-19 22L-11 21ZM12 13L19 22L11 21Z", "#ffd23d", 2.6),
    S("M-12 18V-8H12V18Z", "#f2605a", 3.2, [P("M-14 -2H14V5H-14ZM-14 11H14V15H-14Z", "#fff6e0"), P("M6 -10H14V20H6Z", "#00000022")]),
    S("M-15 -7L0 -27L15 -7Z", "#7a5fd0", 3.2, [P("M2 -26L15 -7H5Z", "#5a3fae")]),
    L("M12 14C20 12 17 4 24 2", 2.4, "#6b371d"),
  ];
  const crown = () => [S("M-22 8L-26 -14L-12 -4L0 -20L12 -4L26 -14L22 8Q0 13 -22 8Z", "#ffd23d", 3.2, [P("M-26 2Q0 9 26 2V14H-26Z", "#f0a92a")]), P(E(0, -2, 4, 5), "#f2605a"), P(E(-14, 1, 3, 3.6) + E(14, 1, 3, 3.6), "#58b8f5")];
  // The mask a creature holds when it is about to change its badge
  const swap = () => [L("M-9 -3A10 10 0 0 1 8 -6M9 3A10 10 0 0 1 -8 6", 4.6, PAPER), L("M-9 -3A10 10 0 0 1 8 -6M9 3A10 10 0 0 1 -8 6", 2.8), L("M8 -12V-5H1M-8 12V5H-1", 2.8)];
  return { bone, BLOCK, TILE, rocket, crown, swap };
})();
