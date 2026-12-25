"use strict";
// All music and sound effects. Everything is made in code: there are no audio files.
//
//   1. INSTRUMENTS  each one paints a few short sound samples into memory, once
//   2. SONGS        the sheet music, written as text you can read and edit
//   3. BAND         turns the sheet music into notes and plays them a moment ahead of time
//   4. EFFECTS      taps, spells, hits, creature voices and jingles
//   5. DRAWING      the soft whoosh under the player's finger
//   6. SWITCHES     turning on, off, pausing, vibration
//
// Every call is safe at any time, even if the phone has no sound.
(function (root) {
  const RATE = 32000;            // samples per second for everything painted here
  const TAU = Math.PI * 2;
  const hasPage = typeof window !== "undefined" && typeof document !== "undefined";
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);   // piano key number to pitch (60 is middle C)

  // Dice that roll the same way every time, so the sound never changes between visits.
  function dice(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let x = Math.imul(s ^ (s >>> 15), 1 | s);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ============================================================
  // 1. INSTRUMENTS
  // ============================================================
  const blank = (seconds) => new Float32Array(Math.ceil(seconds * RATE));

  // Adds one fading tone, like one part of a struck bar. "fade" is the seconds until it is silent.
  function ring(out, f, loud, fade, from) {
    if (f > RATE * 0.42) return;
    const r = Math.pow(0.001, 1 / (fade * RATE)), w = TAU * f / RATE;
    const a = 2 * r * Math.cos(w), b = r * r;
    let y1 = 0, y2 = -loud * Math.sin(w) / r;
    for (let i = Math.floor((from || 0) * RATE); i < out.length; i++) {
      out[i] += y1;
      const y = a * y1 - b * y2;
      y2 = y1; y1 = y;
    }
  }
  // Colours a sound: "low" keeps the dark part, "high" the bright part, "band" a slice.
  function shape(buf, kind, f, q) {
    const w = TAU * Math.min(f, RATE * 0.45) / RATE, c = Math.cos(w), al = Math.sin(w) / (2 * (q || 0.7));
    const k = kind === "low" ? (1 - c) / 2 : (1 + c) / 2;
    const [b0, b1, b2] = kind === "band" ? [al, 0, -al] : kind === "low" ? [k, 2 * k, k] : [k, -2 * k, k];
    const n = 1 + al;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < buf.length; i++) {
      const x = buf[i], y = (b0 * x + b1 * x1 + b2 * x2 + 2 * c * y1 - (1 - al) * y2) / n;
      x2 = x1; x1 = x; y2 = y1; y1 = y; buf[i] = y;
    }
    return buf;
  }
  function hiss(seconds, seed) {
    const out = blank(seconds), roll = dice(seed || 7);
    for (let i = 0; i < out.length; i++) out[i] = roll() * 2 - 1;
    return out;
  }
  // Adds a short burst of hiss that rises for "rise" seconds and then fades.
  function dust(out, noise, loud, rise, fade, from) {
    const start = Math.floor((from || 0) * RATE);
    for (let i = start; i < out.length && i - start < noise.length; i++) {
      const t = (i - start) / RATE;
      out[i] += noise[i - start] * loud * (t < rise ? t / rise : Math.pow(0.001, (t - rise) / fade));
    }
  }
  // A drum skin: the pitch falls from f + drop to f.
  function skin(out, f, drop, speed, fade, loud, over) {
    let p = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / RATE;
      p += TAU * (f + drop * Math.exp(-t / speed)) / RATE;
      out[i] += (Math.sin(p) + over * Math.sin(p * 2) + over * 0.5 * Math.sin(p * 3)) * loud * Math.pow(0.001, t / fade);
    }
  }
  // A plucked string. "at" is where it is plucked, "dull" how fast the bright part goes.
  function string(out, f, loud, fade, tones, at, dull) {
    for (let k = 1; k <= tones; k++) {
      ring(out, f * k * Math.sqrt(1 + 0.00012 * k * k), loud * Math.sin(Math.PI * k * at) / k, fade / (1 + dull * k * k));
    }
  }
  // A blown note that can be held. "tones" is the loudness of each overtone.
  // One turn of the wave is drawn once and then read again and again, which is very quick.
  function blow(f, seconds, tones, wobble, breath) {
    const out = blank(seconds), breeze = shape(hiss(seconds, Math.round(f)), "band", f * 2.2, 1.2), wave = new Float32Array(1025);
    for (let i = 0; i < 1025; i++) tones.forEach((loud, k) => { wave[i] += loud * Math.sin(TAU * (k + 1) * i / 1024); });
    let p = 0, vib = 0, start = 1;
    for (let i = 0; i < out.length; i++) {
      if (i % 32 === 0) {   // these change slowly, so now and then is enough
        const t = i / RATE;
        vib = clamp((t - 0.22) / 0.5, 0, 1) * Math.sin(TAU * 5.1 * t);
        start = Math.exp(-t / 0.025);
      }
      p += f * (1 + wobble * vib - 0.012 * start) / RATE;
      p -= Math.floor(p);
      const at = p * 1024, k = at | 0;
      out[i] = (wave[k] + (wave[k + 1] - wave[k]) * (at - k)) * (1 + 0.07 * vib) + breeze[i] * breath * (1 + 9 * start);
    }
    return out;
  }

  // paint: makes the sample. from/to/every: the keys that get their own sample; the ones
  // between are bent to pitch. hold: the note lasts as long as it is written. echo: room sound.
  const INSTRUMENTS = {
    marimba: { from: 48, to: 96, every: 6, echo: 0.16, paint(f) {
      const T = 1.5 * Math.sqrt(262 / f), out = blank(T * 0.9);
      ring(out, f, 0.8, T); ring(out, f * 4, 0.3, T * 0.34); ring(out, f * 9.8, 0.13, T * 0.12);
      dust(out, shape(hiss(0.03, 3), "low", 1400), 0.5, 0.001, 0.02); dust(out, shape(hiss(0.02, 21), "band", 3200, 0.7), 0.22, 0.0005, 0.01);
      return out;
    } },
    musicbox: { from: 60, to: 102, every: 6, echo: 0.34, paint(f) {
      const T = 2.3 * Math.sqrt(523 / f), out = blank(T * 0.85);
      ring(out, f, 0.55, T); ring(out, f * 1.0025, 0.25, T * 0.8); ring(out, f * 2.001, 0.2, T * 0.45);
      ring(out, f * 3.01, 0.17, T * 0.3); ring(out, f * 5.4, 0.13, T * 0.16); ring(out, f * 8.9, 0.06, 0.05);
      return out;
    } },
    bells: { from: 66, to: 102, every: 6, echo: 0.45, paint(f) {
      const T = 3 * Math.sqrt(523 / f), out = blank(T * 0.8);
      ring(out, f, 0.55, T); ring(out, f * 1.0018, 0.25, T * 0.9); ring(out, f * 2.76, 0.17, T * 0.3); ring(out, f * 5.4, 0.09, T * 0.14);
      return out;
    } },
    kalimba: { from: 52, to: 88, every: 6, echo: 0.2, paint(f) {
      const T = 1.5 * Math.sqrt(262 / f), out = blank(T * 0.9);
      ring(out, f, 0.75, T); ring(out, f * 2, 0.17, T * 0.5); ring(out, f * 5.9, 0.2, 0.14); ring(out, f * 9.1, 0.08, 0.05);
      dust(out, shape(hiss(0.03, 5), "band", 900, 0.8), 0.6, 0.001, 0.02);
      return out;
    } },
    pizz: { from: 45, to: 88, every: 6, echo: 0.24, paint(f) {
      const T = 0.75 * Math.pow(262 / f, 0.4), out = blank(T * 0.95);
      string(out, f * 0.9985, 0.5, T, 18, 0.21, 0.02); string(out, f * 1.0015, 0.5, T, 18, 0.17, 0.02);
      dust(out, shape(hiss(0.03, 9), "band", 420, 0.8), 0.8, 0.001, 0.025);
      return out;
    } },
    harp: { from: 48, to: 90, every: 6, echo: 0.28, paint(f) {
      const T = 2 * Math.pow(262 / f, 0.5), out = blank(T * 0.8);
      string(out, f, 0.9, T, 16, 0.29, 0.022);
      return out;
    } },
    uke: { from: 55, to: 84, every: 6, echo: 0.12, paint(f) {
      const T = 0.85 * Math.pow(392 / f, 0.4), out = blank(T * 0.9);
      string(out, f, 0.8, T, 20, 0.2, 0.011);
      dust(out, shape(hiss(0.02, 11), "band", 700, 0.8), 0.5, 0.001, 0.015);
      return out;
    } },
    bass: { from: 34, to: 60, every: 5, echo: 0.04, paint(f) {
      const T = 1.5 * Math.pow(82 / f, 0.35), out = blank(T * 0.85);
      ring(out, f, 0.55, T); ring(out, f * 2, 0.42, T * 0.7); ring(out, f * 3, 0.26, T * 0.45);
      ring(out, f * 4, 0.14, T * 0.3); ring(out, f * 5, 0.09, T * 0.2); ring(out, f * 6, 0.05, T * 0.15);
      dust(out, shape(hiss(0.04, 13), "band", 500, 0.8), 0.7, 0.001, 0.03);
      return out;
    } },
    flute: { from: 60, to: 90, every: 5, echo: 0.34, hold: 0.045, paint: (f) => blow(f, 3.2, [0.7, 0.3, 0.18, 0.1, 0.05, 0.025], 0.0045, 0.11) },
    whistle: { from: 60, to: 90, every: 5, echo: 0.24, hold: 0.03, paint: (f) => blow(f, 2.8, [0.8, 0.14, 0.12, 0.05, 0.02], 0.006, 0.09) },
    reed: { from: 50, to: 82, every: 5, echo: 0.22, hold: 0.05, paint: (f) => blow(f, 3.2, [0.6, 0.05, 0.22, 0.03, 0.08, 0.01, 0.03], 0.003, 0.03) },
    horn: { from: 50, to: 84, every: 5, echo: 0.2, hold: 0.035, paint: (f) => shape(blow(f, 2.6, [0.42, 0.3, 0.22, 0.14, 0.09, 0.05], 0.005, 0.03), "low", 4800) },
    pad: { from: 48, to: 80, every: 6, echo: 0.4, hold: 0.35, paint(f) {
      const out = blank(4);
      for (const [bend, loud] of [[0.998, 0.2], [1.0023, 0.2], [1, 0.42]]) {
        for (let k = 1; k <= 7; k++) ring(out, f * k * bend, loud / Math.pow(k, 1.7), 1e6);
      }
      return out;
    } },

    // Drums and paper. They have no keys, only a speed.
    kick: { drum: 1, echo: 0.03, paint() {
      const out = blank(0.32);
      skin(out, 62, 95, 0.028, 0.34, 0.8, 0.28);
      dust(out, shape(hiss(0.05, 1), "band", 320, 0.7), 1.1, 0.001, 0.05);
      return out;
    } },
    box: { drum: 1, echo: 0.1, paint() {   // a slapped cardboard box
      const out = blank(0.22);
      ring(out, 196, 0.45, 0.13); ring(out, 311, 0.25, 0.08);
      dust(out, shape(hiss(0.2, 2), "band", 1700, 0.6), 0.9, 0.001, 0.14);
      return out;
    } },
    brush: { drum: 1, echo: 0.1, paint() {
      const out = blank(0.26);
      dust(out, shape(hiss(0.25, 4), "band", 2600, 0.6), 0.9, 0.018, 0.2);
      return out;
    } },
    clap: { drum: 1, echo: 0.2, paint() {
      const out = blank(0.26), n = shape(hiss(0.25, 6), "band", 1350, 1);
      for (const [at, loud, fade] of [[0, 0.8, 0.02], [0.011, 0.7, 0.02], [0.024, 1.3, 0.17]]) dust(out, n, loud, 0.0008, fade, at);
      return out;
    } },
    snap: { drum: 1, echo: 0.25, paint() {
      const out = blank(0.16);
      dust(out, shape(hiss(0.15, 8), "band", 2100, 2.2), 1.7, 0.002, 0.07);
      ring(out, 1650, 0.16, 0.05);
      return out;
    } },
    shaker: { drum: 1, echo: 0.05, paint() {
      const out = blank(0.13);
      dust(out, shape(shape(hiss(0.13, 10), "high", 4200), "low", 8500), 1.1, 0.016, 0.1);
      return out;
    } },
    wood: { drum: 1, echo: 0.14, paint() {
      const out = blank(0.13);
      ring(out, 880, 0.7, 0.1); ring(out, 1330, 0.3, 0.07); ring(out, 2420, 0.12, 0.03);
      return out;
    } },
    doum: { drum: 1, echo: 0.08, paint() {
      const out = blank(0.5);
      skin(out, 84, 50, 0.03, 0.55, 0.7, 0.3);
      dust(out, shape(hiss(0.04, 12), "band", 420, 0.7), 0.8, 0.001, 0.035);
      return out;
    } },
    tek: { drum: 1, echo: 0.14, paint() {
      const out = blank(0.14);
      ring(out, 430, 0.35, 0.11); ring(out, 985, 0.3, 0.06);
      dust(out, shape(hiss(0.1, 14), "band", 1900, 1.1), 1, 0.0008, 0.06);
      return out;
    } },
    palm: { drum: 1, echo: 0.12, paint() {   // open hand drum
      const out = blank(0.32);
      skin(out, 212, 30, 0.02, 0.32, 0.6, 0.12); ring(out, 338, 0.2, 0.15);
      dust(out, shape(hiss(0.03, 15), "band", 800, 0.8), 0.7, 0.001, 0.025);
      return out;
    } },
    sleigh: { drum: 1, echo: 0.3, paint() {
      const out = blank(0.24);
      [3850, 4420, 5130, 5790, 6480].forEach((f, i) => { ring(out, f, 0.09, 0.2, i * 0.004); ring(out, f * 1.011, 0.06, 0.16, 0.03 + i * 0.003); });
      return out;
    } },
    triangle: { drum: 1, echo: 0.4, paint() {
      const out = blank(0.9);
      ring(out, 2637, 0.22, 1); ring(out, 4186, 0.12, 0.8); ring(out, 5920, 0.06, 0.5);
      return out;
    } },
    pop: { drum: 1, echo: 0.1, paint() {   // a paper cup pop
      const out = blank(0.14);
      skin(out, 330, 640, 0.012, 0.11, 0.75, 0.1);
      dust(out, shape(hiss(0.06, 16), "band", 1500, 0.7), 0.9, 0.0008, 0.05);
      return out;
    } },
    pat: { drum: 1, echo: 0.06, paint() {   // paper on paper
      const out = blank(0.1);
      dust(out, shape(hiss(0.09, 17), "band", 950, 0.7), 1.5, 0.001, 0.07);
      ring(out, 170, 0.35, 0.07);
      return out;
    } },
    rustle: { drum: 1, echo: 0.08, paint() {   // many tiny crinkles
      const out = blank(0.36), roll = dice(18), a = shape(hiss(0.02, 19), "band", 2300, 0.8), b = shape(hiss(0.02, 20), "band", 3700, 0.9);
      for (let i = 0; i < 70; i++) {
        const at = Math.pow(roll(), 1.25) * 0.33, swell = Math.sin(Math.PI * clamp(at / 0.34, 0.06, 1));
        dust(out, i % 2 ? a : b, (0.25 + roll() * roll()) * swell, 0.0008, 0.006 + roll() * 0.012, at);
      }
      return out;
    } },
  };

  // Six loops for the finger whoosh. They join up at the ends, so they never click.
  function loop(seconds, seed, kind, f, q) {
    const one = hiss(seconds, seed), lead = 1500, long = new Float32Array(one.length + lead);
    long.set(one.subarray(one.length - lead)); long.set(one, lead);   // the end also comes before the start
    return shape(long, kind, f, q).slice(lead);
  }
  function sprinkle(out, count, seed, grain) {   // grain(size 0..1) gives a tiny sound to drop in
    const roll = dice(seed);
    for (let i = 0; i < count; i++) {
      const at = Math.floor(roll() * out.length), g = grain(roll(), roll);
      for (let j = 0; j < g.length; j++) out[(at + j) % out.length] += g[j];
    }
  }
  function add(out, other, k) { for (let i = 0; i < out.length; i++) out[i] += other[i] * k; return out; }
  const tiny = (f, loud, fade) => { const g = blank(fade); ring(g, f, loud, fade); return g; };
  const crackle = (loud) => (s, roll) => { const g = blank(0.012); dust(g, shape(hiss(0.012, 1 + Math.floor(roll() * 99)), "band", 1000 + s * 2600, 1.4), loud * (0.3 + s * s * 1.6), 0.0004, 0.005 + s * 0.006); return g; };
  const bubble = (s) => { const g = blank(0.07), f = 420 + s * 900; let p = 0; for (let i = 0; i < g.length; i++) { const t = i / g.length; p += TAU * f * (1 + t * 0.7) / RATE; g[i] = Math.sin(p) * Math.sin(Math.PI * t) * (0.05 + s * 0.1); } return g; };
  const LOOPS = {
    fire() { const o = loop(2.1, 31, "band", 430, 0.6); for (let i = 0; i < o.length; i++) o[i] *= 0.9; sprinkle(o, 110, 32, crackle(0.9)); return o; },
    water() { const o = add(loop(2.3, 33, "band", 1150, 0.9), loop(2.3, 34, "band", 2400, 1.6), 0.5); for (let i = 0; i < o.length; i++) o[i] *= 0.7; sprinkle(o, 60, 35, bubble); return o; },
    wind() {
      const o = add(loop(2.6, 36, "band", 560, 1.2), loop(2.6, 37, "band", 1250, 7), 0.8);
      for (let i = 0; i < o.length; i++) o[i] *= 1.25 * (0.78 + 0.22 * Math.sin(TAU * 2 * i / o.length));
      return o;
    },
    steam() { const o = add(loop(1.9, 38, "band", 3100, 0.8), loop(1.9, 39, "band", 900, 0.8), 0.5); return o; },
    firestorm() {
      const o = add(loop(2.2, 40, "band", 360, 0.6), loop(2.2, 41, "band", 850, 1), 0.5);
      for (let i = 0; i < o.length; i++) o[i] *= 1.1 + 0.4 * Math.sin(TAU * 13 * i / o.length);
      sprinkle(o, 170, 42, crackle(0.9)); return o;
    },
    ice() {
      const o = loop(2.4, 43, "band", 3300, 1.1), notes = [84, 86, 88, 91, 93, 96];
      for (let i = 0; i < o.length; i++) o[i] *= 0.4;
      sprinkle(o, 46, 44, (s, roll) => tiny(hz(notes[Math.floor(roll() * 6)]), 0.03 + s * 0.06, 0.22)); return o;
    },
  };

  // Samples are painted once and kept. A short fade at the end means no clicks.
  const shelf = {};
  const keyOf = (name, midi) => {
    const i = INSTRUMENTS[name];
    return i.drum ? 0 : clamp(i.from + Math.round((midi - i.from) / i.every) * i.every, i.from, i.to);
  };
  function paint(name, key) {
    const id = name + key;
    if (shelf[id]) return shelf[id];
    const looped = key === "Loop", data = looped ? LOOPS[name]() : INSTRUMENTS[name].paint(hz(key));
    if (!looped) {
      const n = data.length, up = Math.min(24, n), down = Math.min(640, n >> 2);
      for (let i = 0; i < up; i++) data[i] *= i / up;
      for (let i = 0; i < down; i++) data[n - 1 - i] *= i / down;
    }
    return (shelf[id] = { data, buffer: null });
  }
  function bufferOf(name, key) {
    const s = paint(name, key);
    if (!s.buffer) {
      s.buffer = A.ctx.createBuffer(1, s.data.length, RATE);
      s.buffer.getChannelData(0).set(s.data);
      s.data = null;
    }
    return s.buffer;
  }

  // ============================================================
  // 2. SONGS
  // ============================================================
  // How to read the sheet music
  //   |        next bar           C5  a note      c5  the same note, softer    .  silence
  //   -        hold the note      C5/D5  two quick notes in one step
  //   chords:  one per bar, or two with a comma: "F,G7"
  //   bass:    1 3 5 7 8 are steps of the chord, n leads into the next chord
  //   comp:    1 2 3 ... are the notes of the chord from low to high, x strums them all
  //   drums:   X loud, x normal, o soft. "fill" is what they play in the last bar of a section
  //   band:    instrument, loudness, and for "twin" how many keys above the lead it doubles
  // steps: how many steps in a bar. key: how far the song's home is from C (effects follow it).
  // form: the order of the sections. The first one is the intro and is not repeated.
  const SONGS = {
    // A pop-up book opens. The five notes "C F A, G F" are the game's own little theme:
    // the map strolls on it and the level clear jingle sings it.
    title: {
      bpm: 94, loud: 0.87, beats: 4, steps: 8, swing: 0.12, key: 5,
      band: { lead: "flute 74", reply: "musicbox 80", counter: "reed 54", comp: "harp 64 60", bass: "bass 83", pad: "pad 26 60" },
      sections: {
        intro: {
          chords: "Fadd9 | Bbmaj7 | Gm7 | C7sus,C7",
          reply: "C6 F6 A6 - - - g6 f6 | D6 F6 A6 - - - . . | Bb5 D6 G6 - - - f6 d6 | G6 - F6 - E6 c6 g5 e5",
          comp: "1 3 5 . . . . .",
          bass: "1 - - - - - - -",
          drums: { triangle: "x...............|................", rustle: "................|............o..." },
        },
        A: {
          chords: "F | Bbmaj7 | Gm7 | C7 | F | Am7 | Bb,Bbm6 | F",
          lead: "C5 F5 A5 - - - G5 F5 | D5 - - - . . D5 F5 | Bb5 - - A5 G5 - F5 G5 | E5 - - - - . . . | C5 F5 A5 - - - Bb5 A5 | C6 - - - . . A5 C6 | D6 - C6 D6 Db6 - Bb5 Db6 | C6 - - - A5 - - .",
          reply: ". . . . . . . . | . . F6 D6 A5 - . . | . . . . . . . . | . . G5 C6 E6 G6 - . | . . . . . . . . | . . e6 c6 g5 - . . | . . . . . . . . | . . F6 C6 A5 C6 F6 -",
          comp: "1 3 5 3 4 3 5 3",
          bass: "1 - - . 5 - - .",
          drums: { shaker: "..o...o...o...o.", kick: "x...............|........o......." },
        },
        A2: {
          counter: "A4 - - - C5 - - - | F4 - - - A4 - - - | D5 - - - Bb4 - - - | G4 - - - Bb4 - - - | A4 - - - C5 - - - | E5 - - - C5 - - - | F5 - - - G5 - - - | F5 - - - C5 - - -",
          bass: "1 - - 5 8 - 5 .",
          drums: { shaker: "x.o.x.o.x.o.x.o.", kick: "X.........X.....", snap: "....X.......X..." },
          fill: { shaker: "x.o.x.o.x.x.xxxx", triangle: "............x..." },
        },
        B: {
          chords: "Dm7 | Am7 | Bb | F | Gm7 | A7 | Dm7,G7 | C7sus,C7",
          lead: "A5 - F5 A5 D6 - - C6 | C6 - - A5 E5 - - . | F5 - D5 F5 Bb5 - - A5 | A5 - - F5 C5 - - . | D5 G5 Bb5 - - - A5 G5 | E5 - - - . . E5 A5 | D6 - - E6 F6 - E6 D6 | C6 - - - Bb5 - G5 .",
          counter: "F4 - - - A4 - - - | G4 - - - C5 - - - | Bb4 - - - D5 - - - | C5 - - - A4 - - - | Bb4 - - - D5 - - - | C#5 - - - A4 - - - | F5 - - - F5 - - - | F5 - - - E5 - - -",
          reply: ". . . . . . . . | . . . . . G5 C6 E6 | . . . . . . . . | . . . . . A5 C6 F6 | . . . . . . . . | . . A5 C#6 E6 - . . | . . . . . . . . | . . . . . . . .",
          comp: "1 3 5 6 5 3 5 3",
          bass: "1 - - . 5 - 1 .",
          drums: { kick: "x...............", triangle: "x...............|................|................|................", brush: "....o.......o..." },
        },
        A3: {
          twin: 1,
          counter: "A4 - - - C5 - - - | F4 - - - A4 - - - | D5 - - - Bb4 - - - | G4 - - - Bb4 - - - | A4 - - - C5 - - - | E5 - - - C5 - - - | Bb4 - - - G4 - - - | A4 - - - - - . .",
          lead: "C5 F5 A5 - - - G5 F5 | D5 - - - . . D5 F5 | Bb5 - - A5 G5 - F5 G5 | E5 - - - . . . . | C5 F5 A5 - C6 - Bb5 A5 | C6 - - - . . A5 C6 | D6 - C6 D6 Db6 - Bb5 G5 | F5 - - - - - . .",
          reply: ". . . . . . . . | . . F6 D6 A5 - . . | . . . . . . . . | . . G5 C6 E6 G6 - . | . . . . . . . . | . . e6 c6 g5 - . . | . . . . . . . . | . . A5 C6 F6 C6 A6 -",
          drums: { shaker: "x.o.x.o.x.o.x.o.", kick: "X.........X.....", clap: "....X.......X..." },
          fill: { clap: "....X...........", triangle: "x..............." },
        },
      },
      form: ["intro", "A", ["A", "A2"], "B", ["A", "A2", "A3"]],
      twin: "musicbox 52 12",
      tense: { shaker: "o.o.o.o.o.o.o.o." },
    },

    // Hands in pockets, whistling down the road.
    map: {
      bpm: 112, loud: 1.07, beats: 4, steps: 8, swing: 0.75, key: 0,
      band: { lead: "whistle 68", reply: "marimba 87", counter: "reed 51", comp: "uke 84 62", bass: "bass 92", pad: "pad 0 60" },
      sections: {
        intro: {
          chords: "C | G7",
          reply: ". . . . . . . . | . . G4 A4 B4 D5 F5 .",
          comp: ". . x . . . x .",
          bass: "1 - 3 - 5 - n -",
          drums: { wood: "x.......o.......|x.......o......." , snap: "....x.......x..." },
        },
        A: {
          chords: "C | Am7 | Dm7 | G7 | C | F | C,G7 | C",
          lead: "G5 - E5 C5 . D5 E5 - | C5 - A4 - . . . . | A4 - D5 F5 . E5 D5 - | B4 - G4 - . . . . | G5 - E5 C5 . D5 E5 - | A5 - - F5 . G5 A5 - | G5 - E5 C5 D5 - F5 - | E5 - D5 C5 - . . .",
          reply: ". . . . . . . . | . . . . E5 G5 A5 . | . . . . . . . . | . . . . D5 F5 G5 . | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . G5 . C6",
          comp: ". . x . . . x .",
          bass: "1 - 3 - 5 - n -",
          drums: { kick: "x.......x.......", snap: "....x.......x...", shaker: "..o...o...o...o." },
        },
        A2: {
          band: { lead: "marimba 75", reply: "whistle 70" },
          counter: "C5 - - - G4 - - - | A4 - - - G4 - - - | F4 - - - A4 - - - | G4 - - - F4 - - - | E4 - - - G4 - - - | A4 - - - C5 - - - | C5 - - - B4 - - - | C5 - - - - - . .",
          reply: ". . . . . . . . | . . . . E5 - G5 - | . . . . . . . . | . . . . D5 - F5 - | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . G5 - - -",
          comp: ". . x . . x x .",
          drums: { kick: "x.......x..o....", snap: "....x.......x...", shaker: "x.o.x.o.x.o.x.o." },
          fill: { box: "..........o.x.xx" },
        },
        B: {
          chords: "Fmaj7 | Em7 | Dm7 | G7 | Fmaj7 | E7 | Am7,D7 | G7",
          lead: "A5 - . A5 G5 - F5 - | G5 - . E5 B4 - - . | F5 - . F5 E5 - D5 - | D5 - . B4 G4 - - . | A4 C5 F5 A5 - - G5 F5 | G#5 - - E5 - - B4 . | C5 E5 A5 C6 - - A5 F#5 | G5 - - F5 . E5 . D5",
          reply: ". . . . . . . . | . . . . . G5 B5 D6 | . . . . . . . . | . . . . . F5 G5 B5 | . . . . . . . . | . . . . . . E5 G#5 | . . . . . . . . | . . . . . . . .",
          comp: "1 . 3 . 2 . 3 .",
          bass: "1 - - 1 5 - n -",
          drums: { kick: "x.....o.x.......", box: "............o...", shaker: "x.o.x.o.x.o.x.o." },
          fill: { box: "x...x...x.x.xxxx", kick: "x.......x......." },
        },
        A3: {
          counter: "C5 - - - G4 - - - | A4 - - - G4 - - - | F4 - - - A4 - - - | G4 - - - F4 - - - | E4 - - - G4 - - - | A4 - - - C5 - - - | C5 - - - B4 - - - | C5 - - - - - . .",
          twin: 1,
          comp: ". . x . . x x .",
          drums: { kick: "x.......x..o....", clap: "....x.......x...", shaker: "x.o.x.o.x.o.x.o.", wood: "..............o." },
          fill: { clap: "....x...x.x.x...", wood: "..............x." },
        },
      },
      form: ["intro", "A", ["A", "A2"], "B", ["A", "A3"]],
      twin: "marimba 62 0",
      tense: { shaker: "o.o.o.o.o.o.o.o." },
    },

    // Sunny Grove: short hops up, little steps down.
    land1: {
      bpm: 122, loud: 1.2, beats: 4, steps: 8, swing: 0.3, key: -5,
      band: { lead: "marimba 85", reply: "whistle 67", counter: "reed 49", comp: "uke 88 62", bass: "bass 92", pad: "pad 0 60" },
      sections: {
        intro: {
          chords: "G | C | G | D7",
          reply: ". . . . . . . . | . . . . . . . . | . . . . D5 - G5 - | F#5 - - - A5 - - .",
          comp: "x . x x . x x .",
          bass: "1 - . . 5 - . .",
          drums: { clap: "................|................|....x.......x...|....x.......x.xx", shaker: "x.o.x.o.x.o.x.o." },
        },
        A: {
          chords: "G | C | Am7 | D7sus,D7,D7,D7 | G | Em7 | C,D7 | G",
          lead: "D5 . . G5 . . B5 . | A5 . G5 . E5 . . . | C5 . . E5 . . A5 . | G5 . F#5 . D5 . . . | D5 . . G5 . . B5 . | D6 . B5 . G5 . A5 B5 | C6 . B5 C6 . A5 . F#5 | G5 . . D5 G5 . . .",
          reply: ". . . . . . . . | . . . . . E5 G5 C6 | . . . . . . . . | . . . . . A5 F#5 A5 | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . B5 D6 -",
          comp: "x . x x . x x .",
          bass: "1 - . . 5 - . .",
          drums: { kick: "x.......x.......", clap: "....x.......x...", shaker: "x.o.x.o.x.o.x.o." },
        },
        A2: {
          twin: 1,
          counter: "B4 - - - D5 - - - | C5 - - - G4 - - - | A4 - - - C5 - - - | C5 - - - A4 - - - | B4 - - - D5 - - - | G4 - - - B4 - - - | E5 - - - D5 - - - | D5 - B4 - D5 - - .",
          bass: "1 - . 1 5 - 8 .",
          drums: { kick: "x.....x.x.......", clap: "....x.......x...", shaker: "x.o.x.o.x.o.x.o.", wood: "......o.......o." },
          fill: { clap: "....x...x.x.x...", box: "............o.xx" },
          lead: "D5 . . G5 . . B5 . | A5 . G5 . E5 . D5/E5 G5 | C5 . . E5 . . A5 . | G5 . F#5 . D5 . E5/F#5 A5 | D5 . . G5 . . B5 . | D6 . B5 . G5 . A5 B5 | C6 . B5 C6 . A5 . F#5 | G5 . . D5 G5 . G5 .",
          reply: ". . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | B4 - D5 - - - . . | G5 - - - - - . . | . . . . . . . . | . . . . . B5 D6 G6",
        },
        B: {
          chords: "C | G | C | G/B | Am7 | B7 | C | D7",
          band: { lead: "flute 70", reply: "marimba 84" },
          lead: "E5 - G5 - C6 - B5 C6 | D6 - - B5 G5 - - . | E5 - G5 - C6 - B5 C6 | B5 - - G5 D5 - - . | C6 - - B5 A5 - G5 - | B5 - - A5 F#5 - D#5 - | E5 - G5 - C6 - E6 - | D6 - C6 - A5 - F#5 .",
          reply: ". . . . . . . . | . . . . . D5 G5 B5 | . . . . . . . . | . . . . . B4 D5 G5 | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . .",
          counter: "C5 - - - G4 - - - | B4 - - - D5 - - - | C5 - - - E5 - - - | D5 - - - B4 - - - | E5 - - - C5 - - - | D#5 - - - A4 - - - | G4 - - - C5 - - - | A4 - - - C5 - - -",
          comp: "1 . 3 2 . 3 1 .",
          bass: "1 - - 5 8 - 5 -",
          drums: { kick: "x.......x.......", snap: "....x.......x...", shaker: "..o...o...o...o." },
          fill: { snap: "....x.......x...", box: "x..x..x.x.x.xxxx" },
        },
      },
      form: ["intro", "A", ["A", "A2"], "B", ["A", "A2"]],
      twin: "musicbox 60 12",
      tense: { wood: "x...o...x...o...", shaker: "ooooooooooooooo." },
    },

    // Sundrop Canyon: hand drums in the shade.
    land2: {
      bpm: 92, loud: 0.95, beats: 4, steps: 16, swing: 0.16, key: 5,
      band: { lead: "flute 72", reply: "kalimba 96", counter: "reed 51", comp: "kalimba 64 60", bass: "bass 94", pad: "pad 20 57" },
      sections: {
        intro: {
          chords: "Dm7 | Am7",
          reply: ". . . . . . . . A4 - C5 - D5 - - - | . . . . . . . . E5 - D5 - C5 - A4 -",
          comp: "1 . 3 . 4 . 3 1 . 3 . 4 . 3 . .",
          bass: "1 - - - . . 1 - 5 - - - . . . .",
          drums: { doum: "x.......o.x.....", tek: "................|....x.......x.oo", shaker: "o.x.o.x.o.x.o.x." },
        },
        A: {
          chords: "Dm7 | G | Dm7 | Am7 | Dm7 | F,C | Bbmaj7,C | Dm7",
          lead: "A4 - - D5 - - E5 - F5 - - - E5 - D5 - | D5 - - - B4 - - - - - . . . . . . | C5 - - D5 - - F5 - E5 - - - D5 - C5 - | A4 - - - - - - . . . . . . . . . | A4 - - D5 - - E5 - F5 - - - G5 - F5 - | A5 - - - G5 - F5 - E5 - - - G5 - - . | F5 - - D5 - - F5 - E5 - - C5 - - E5 - | D5 - - - - - - . . . . . . . . .",
          reply: ". . . . . . . . . . . . . . . . | . . . . . . . . . . G4 B4 D5 - B4 - | . . . . . . . . . . . . . . . . | . . . . . . . . E5 - G5 - E5 D5 C5 - | . . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . . . | . . . . . . . . A4 - C5 - D5 - F5 -",
          comp: "1 . 3 . 4 . 3 1 . 3 . 4 . 3 . .",
          bass: "1 - - . . . 1 - 5 - - . 8 - 5 -",
          drums: { doum: "x.......o.x.....", tek: "....x.......x.o.", shaker: "o.x.o.x.o.x.o.x.", palm: "..............o.|......o.......oo" },
        },
        A2: {
          counter: "F4 - - - - - - - A4 - - - - - - - | G4 - - - - - - - B4 - - - - - - - | A4 - - - - - - - A4 - - - - - - - | E4 - - - - - - - G4 - - - - - - - | F4 - - - - - - - A4 - - - - - - - | C5 - - - - - - - C5 - - - - - - - | A4 - - - - - - - G4 - - - - - - - | F4 - - - - - - - A4 - - - - - - -",
          band: { lead: "flute 74" },
          drums: { doum: "x.....o.o.x.....", tek: "....x.......x.o.", clap: "................|............x...", shaker: "o.x.o.x.o.x.o.x.", palm: "..o.......o...o.|..o...o.......oo" },
          fill: { palm: "..x...x...x.x.xx", clap: "....x.......x...", doum: "x.....x...x....." },
        },
        B: {
          chords: "F | C | Gm7 | Dm7 | Bb | C | Gm7 | A7",
          lead: "C5 - F5 - A5 - - - G5 - F5 - A5 - - - | G5 - - - - - E5 - - - - . . . . . | Bb4 - D5 - G5 - - - F5 - D5 - F5 - - - | F5 - - E5 - - D5 - A4 - - - . . . . | D5 - F5 - A5 - - - C6 - - Bb5 - - A5 - | G5 - - - E5 - - - G5 - - - . . . . | F5 - - G5 - - F5 - D5 - - - Bb4 - - - | E5 - - - C#5 - - - A4 - - - . . . .",
          reply: ". . . . . . . . . . . . . . . . | . . . . . . . . . . E5 G5 C6 - G5 - | . . . . . . . . . . . . . . . . | . . . . . . . . . . . . D5 - F5 - | . . . . . . . . . . . . . . . . | . . . . . . . . . . . . E5 - C5 - | . . . . . . . . . . . . . . . . | . . . . . . . . . . . . C#5 - E5 -",
          counter: "A4 - - - - - - - C5 - - - - - - - | C5 - - - - - - - G4 - - - - - - - | G4 - - - - - - - Bb4 - - - - - - - | A4 - - - - - - - F4 - - - - - - - | F4 - - - - - - - G4 - - - - - - - | C5 - - - - - - - E5 - - - - - - - | G4 - - - - - - - Bb4 - - - - - - - | A4 - - - - - - - G4 - - - - - - -",
          comp: ". . 1 3 . . 2 4 . . 1 3 . . 2 4",
          bass: "1 - - - - - 5 - 8 - - - 5 - - -",
          drums: { doum: "x.........x.....", tek: "............x...", brush: "....o.......o...", shaker: "o.x.o.x.o.x.o.x." },
          fill: { palm: "x..x..x.x.x.xxxx", tek: "....x.......x..." },
        },
        A3: { twin: 1 },
      },
      form: ["intro", "A", ["A", "A2"], "B", ["A", "A2", "A3"]],
      twin: "kalimba 60 0",
      tense: { shaker: "xoxoxoxoxoxoxoxo", palm: "x..x..x.x..x..x.", wood: "x...o...x...o..." },
    },

  };

  // ============================================================
  // 3. BAND
  // ============================================================
  const LETTERS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const CHORDS = {
    "": [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], m6: [0, 3, 7, 9],
    sus: [0, 5, 7], "7sus": [0, 5, 7, 10], add9: [0, 2, 4, 7],
  };
  const MAJOR = [0, 2, 4, 5, 7, 9, 11];
  const PANS = { reply: 0.32, counter: -0.22, comp: -0.3, twin: 0.18, shaker: 0.3, wood: -0.35, tek: 0.22, palm: -0.25, sleigh: 0.3, triangle: -0.3 };
  const DRUM_LOUD = {
    kick: 1, box: 0.72, brush: 0.75, clap: 0.8, snap: 0.9, shaker: 0.9, wood: 0.6, doum: 1.15, tek: 0.8,
    palm: 0.8, sleigh: 1, triangle: 0.8, rustle: 1,
  };
  const HITS = { X: 1, x: 0.75, o: 0.42 };
  const pitchClass = (t) => (LETTERS[t[0]] + (t[1] === "#" ? 1 : t[1] === "b" ? 11 : 0)) % 12;
  const pianoKey = (t) => LETTERS[t[0].toUpperCase()] + (t[1] === "#" ? 1 : t[1] === "b" ? -1 : 0) + 12 * (+t[t.length - 1] + 1);

  function readChord(text) {
    const [, name, kind, , low] = /^([A-G][#b]?)([^/]*)(\/([A-G][#b]?))?$/.exec(text);
    const top = pitchClass(name);
    return { text, root: top, low: low ? pitchClass(low) : top, tones: CHORDS[kind].map((n) => (top + n) % 12), minor: CHORDS[kind].includes(3), seven: CHORDS[kind].find((n) => n > 9) || 9 };
  }
  // The notes of a chord nearest to the middle key, low to high.
  // In a maj7 chord the bass has the root, so here a softer 9th takes its place.
  function voicing(chord, middle) {
    const keys = [], maj7 = chord.seven === 11;
    for (let k = middle - 5; k <= middle + 6; k++) if (chord.tones.includes((maj7 && k % 12 === (chord.root + 2) % 12 ? k - 2 : maj7 && k % 12 === chord.root ? -1 : k) % 12)) keys.push(k);
    return (n) => keys[(n - 1) % keys.length] + 12 * Math.floor((n - 1) / keys.length);
  }
  const barsOf = (text) => text.split("|").map((b) => b.trim());

  // Turns a song into one long list of notes, sorted by time. Times are in beats.
  function writeOut(song) {
    const notes = [], sections = [], perBeat = song.steps / song.beats, roll = dice(5);
    // Swing: the second half of each pair comes a little late.
    const beatOf = (step) => {
      const pair = Math.floor(step / 2), x = step / 2 - pair, late = 0.5 + song.swing / 6;
      return (pair + (x < 0.5 ? x * 2 * late : late + (x - 0.5) * 2 * (1 - late))) * 2 / perBeat;
    };
    let bar0 = 0;
    song.form.forEach((names, index) => {
      const list = [].concat(names), sec = Object.assign({}, ...list.map((n) => song.sections[n]));
      const band = Object.assign({}, song.band, { twin: song.twin }, ...list.map((n) => song.sections[n].band || {}));
      const chords = barsOf(sec.chords).map((b) => b.split(",").map(readChord)), bars = chords.length, S = song.steps;
      const chordAt = (bar, step) => { const c = chords[bar % bars]; return c[Math.floor(step / S * c.length)]; };
      sections.push({ beat: bar0 * song.beats, names: list });
      const put = (part, name, bar, step, len, key, loud, extra) => {
        const at = beatOf((bar0 + bar) * S + step), end = beatOf((bar0 + bar) * S + step + len);
        notes.push(Object.assign({ at, len: end - at, name, key, loud, part, pan: PANS[part] || PANS[name] || 0, bar: bar0 + bar, step, sec: index, chord: chordAt(bar, Math.floor(step)) }, extra));
      };
      const player = (part) => { const [name, loud, more] = (band[part] || "").split(" "); return { name, loud: loud / 100, more: +more }; };

      for (const part of ["lead", "reply", "counter"]) {
        if (!sec[part]) continue;
        const who = player(part), twin = part === "lead" && sec.twin ? player("twin") : null;
        const line = [];
        let last = null;
        barsOf(sec[part]).forEach((text, bar) => text.split(/\s+/).forEach((token, step) => {
          if (token === "-") { if (last) last.len++; return; }
          if (token === ".") { last = null; return; }
          const bits = token.split("/");
          bits.forEach((bit, i) => {
            const now = { bar, step: step + i / bits.length, len: 1 / bits.length, key: pianoKey(bit), soft: bit[0] >= "a", tied: !!last };
            line.push(now); last = now;
          });
        }));
        // Playing with feeling: strong beats and high notes a touch louder, phrases rise and fall.
        for (const n of line) {
          const strong = n.step === 0 ? 1.06 : n.step % (2 * perBeat) === 0 ? 1 : n.step % perBeat === 0 ? 0.95 : 0.88;
          const loud = who.loud * strong * [0.94, 0.98, 1.05, 0.97][n.bar % 4] * (1 + (n.key - 76) * 0.008) * (n.soft ? 0.62 : 1) * (0.96 + roll() * 0.08);
          put(part, who.name, n.bar, n.step, n.len, n.key, loud, { tied: n.tied, late: roll() * 0.007 });
          if (twin) put("twin", twin.name, n.bar, n.step, n.len, n.key + twin.more, loud * twin.loud / who.loud);
        }
      }

      if (sec.bass) {
        const who = player("bass"), pattern = barsOf(sec.bass);
        for (let bar = 0; bar < bars; bar++) {
          const tokens = pattern[bar % pattern.length].split(/\s+/);
          tokens.forEach((t, step) => {
            if (t === "." || t === "-") return;
            const c = chordAt(bar, step), low = 36 + c.low;
            let key = low, len = 1;
            if (t === "3") key = low + ((c.root + (c.minor ? 3 : 4) - c.low + 24) % 12 || 12);
            if (t === "5") key = low + ((c.root + 7 - c.low + 24) % 12 || 12);
            if (t === "7") key = low + ((c.root + c.seven - c.low + 24) % 12 || 12);
            if (t === "8") key = low + 12;
            if (t === "n") {   // the scale note just next to where the bass goes
              const next = 36 + chordAt((bar + 1) % bars, 0).low, home = (song.key + 24) % 12;
              key = low + 7 > next ? next + 1 : next - 1;
              if (!MAJOR.includes((key - home + 24) % 12)) key += key > next ? 1 : -1;
            }
            while (tokens[step + len] === "-") len++;
            put("bass", who.name, bar, step, len, key, who.loud * (step === 0 ? 1.05 : 0.88) * (0.96 + roll() * 0.08));
          });
        }
      }

      if (sec.comp) {
        const who = player("comp"), pattern = barsOf(sec.comp);
        for (let bar = 0; bar < bars; bar++) {
          pattern[bar % pattern.length].split(/\s+/).forEach((t, step) => {
            if (t === ".") return;
            const v = voicing(chordAt(bar, step), who.more || 60), loud = who.loud * (step % perBeat ? 0.82 : 1) * (0.92 + roll() * 0.16);
            if (t !== "x") { put("comp", who.name, bar, step, 1, v(+t), loud * (1 + +t * 0.02), { late: roll() * 0.009 }); return; }
            const up = step % perBeat !== 0;   // down strums on the beat, up strums off it
            for (let i = 1; i <= 4; i++) put("comp", who.name, bar, step, 1, v(up ? 5 - i : i), loud * 0.62 * (up ? 0.8 : 1), { late: i * 0.011 });
          });
        }
      }

      const soft = player("pad");
      if (soft.loud) {
        chords.forEach((list, bar) => list.forEach((c, i) => {
          const v = voicing(c, soft.more), len = S / list.length;
          for (let n = 1; n <= Math.min(4, c.tones.length); n++) put("pad", soft.name, bar, i * len, len, v(n), soft.loud);
        }));
      }

      const beatBox = (drums, tense, fill) => {
        for (const name of Object.keys(Object.assign({}, drums, fill))) {
          const pattern = barsOf((drums || {})[name] || ".");
          for (let bar = 0; bar < bars; bar++) {
            const text = fill && fill[name] && bar === bars - 1 ? fill[name] : pattern[bar % pattern.length];
            [...text].forEach((ch, i) => {
              if (HITS[ch]) put("drums", name, bar, i * S / text.length, 1, 0, DRUM_LOUD[name] * HITS[ch] * (0.88 + roll() * 0.24), { tense, pan: PANS[name] || 0 });
            });
          }
        }
      };
      beatBox(sec.drums, false, sec.fill);
      if (index) beatBox(song.tense, true);
      bar0 += bars;
    });
    notes.sort((a, b) => a.at - b.at);
    return { notes, sections, start: sections[1].beat, end: bar0 * song.beats };
  }
  const written = {};
  const sheet = (track) => written[track] || (written[track] = writeOut(SONGS[track]));

  // ---------- the audio desk: every sound goes through here ----------
  let A = null;                              // the live desk, made on the first touch
  const on = { music: true, sfx: true };
  let wanted = null, tension = 0;            // the track the game asked for, and how tense it is
  const MUSIC = 0.1;                         // music sits under the effects
  const places = {};                         // where each track was when it last stopped

  function build(ctx) {
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    // everything > no rumble > limiter > a last soft ceiling > the speaker
    const ceiling = ctx.createWaveShaper(), curve = new Float32Array(1025);
    for (let i = 0; i < 1025; i++) {
      const x = (i - 512) / 512, a = Math.abs(x);
      curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.17 * Math.tanh((a - 0.7) / 0.17));
    }
    ceiling.curve = curve;
    ceiling.connect(ctx.destination);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9; limiter.knee.value = 6; limiter.ratio.value = 12;
    limiter.attack.value = 0.002; limiter.release.value = 0.14;
    limiter.connect(ceiling);
    const rumble = ctx.createBiquadFilter();
    rumble.type = "highpass"; rumble.frequency.value = 42; rumble.connect(limiter);
    const main = gain(1, rumble);

    // A small warm room, made from fading noise.
    const room = ctx.createConvolver(), n = Math.floor(ctx.sampleRate * 1.5), air = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let side = 0; side < 2; side++) {
      const d = air.getChannelData(side), roll = dice(100 + side);
      let low = 0, deep = 0;
      for (let i = 0; i < n; i++) {
        const t = i / ctx.sampleRate, dark = 0.55 * Math.exp(-t * 2.2) + 0.05;
        low += dark * ((roll() * 2 - 1) - low);
        deep += 0.02 * (low - deep);   // take the boom out
        d[i] = (low - deep) * Math.pow(0.001, t / 1.35) * Math.min(1, Math.max(0, (t - 0.011) / 0.004));
      }
    }
    room.buffer = air;
    room.connect(gain(0.9, main));
    const sky = ctx.createBiquadFilter();   // a little extra sparkle on the music
    sky.type = "highshelf"; sky.frequency.value = 3000; sky.gain.value = 4; sky.connect(main);
    return { ctx, main, room, music: gain(MUSIC, sky), sfx: gain(0.7, main), decks: [], busy: 0, crowd: {}, draw: null };
  }
  const now = () => A.ctx.currentTime;
  // Counts the sounds effects are making, so there can never be too many.
  function count(src) {
    const desk = A;
    desk.busy++;
    src.onended = () => { desk.busy--; };
  }
  const glide = (param, to, at, soft) => { param.cancelScheduledValues(at); param.setTargetAtTime(to, at, soft); };

  // Plays one painted sample. Used by the band and by the effects.
  function strike(to, name, key, at, loud, len, extra) {
    const inst = INSTRUMENTS[name], home = keyOf(name, key), src = A.ctx.createBufferSource(), g = A.ctx.createGain();
    src.buffer = bufferOf(name, home);
    src.playbackRate.value = inst.drum ? (extra && extra.speed) || 1 : Math.pow(2, (key - home) / 12);
    src.connect(g); g.connect(to);
    if (inst.hold) {
      const rise = extra && extra.tied ? 0.025 : inst.hold, end = at + Math.max(len, rise + 0.02), soft = inst.hold > 0.1 ? 0.16 : 0.045;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(loud, at + rise);
      g.gain.setTargetAtTime(loud * 0.8, at + rise, 0.5);
      g.gain.setTargetAtTime(0, end, soft);
      src.start(at, extra && extra.tied ? 0.07 : 0);
      src.stop(end + soft * 7);
    } else {
      g.gain.value = loud;
      src.start(at);
    }
    if (to === bus) count(src);
    return src;
  }

  // ---------- one deck plays one track ----------
  function makeDeck(track) {
    const d = { track, sheet: sheet(track), beat: 60 / SONGS[track].bpm, chans: {}, next: 0, zero: null, loud: SONGS[track].loud };
    d.out = A.ctx.createGain(); d.out.gain.value = d.loud; d.out.connect(A.music);
    d.wet = A.ctx.createGain(); d.wet.connect(A.room); d.wet.gain.value = MUSIC * d.loud;
    d.tense = A.ctx.createGain(); d.tense.gain.value = tension; d.tense.connect(d.out);
    return d;
  }
  // A channel per instrument and side, shared by all its notes.
  function channel(d, note) {
    const id = note.name + note.pan + !!note.tense;
    if (d.chans[id]) return d.chans[id];
    const c = A.ctx.createGain(), send = A.ctx.createGain();
    let last = c;
    if (note.pan && A.ctx.createStereoPanner) { last = A.ctx.createStereoPanner(); last.pan.value = note.pan; c.connect(last); }
    last.connect(note.tense ? d.tense : d.out);
    send.gain.value = note.tense ? 0 : INSTRUMENTS[note.name].echo;
    c.connect(send); send.connect(d.wet);
    return (d.chans[id] = c);
  }
  // Starts the deck at a section, so a tune always begins at the start of a phrase.
  function startDeck(d, at, section) {
    const from = d.sheet.sections[section || 0].beat;
    d.zero = at - from * d.beat;
    d.next = d.sheet.notes.findIndex((n) => n.at >= from - 1e-6);
  }
  function pump(d, until) {
    const { notes, start, end } = d.sheet;
    for (;;) {
      if (d.next >= notes.length) {   // back to the first section after the intro
        d.zero += (end - start) * d.beat;
        d.next = notes.findIndex((n) => n.at >= start - 1e-6);
      }
      const n = notes[d.next], at = d.zero + n.at * d.beat + (n.late || 0);
      if (at > until) return;
      d.next++;
      if (n.tense && tension < 0.03) continue;
      if (at < now() - 0.04) continue;   // missed while the page was busy: skip, never bunch up
      strike(channel(d, n), n.name, n.key, Math.max(at, now()), n.loud, n.len * d.beat, n);
    }
  }

  // ---------- painting samples in quiet moments ----------
  let queue = [], painting = false;
  function samplesFor(track) {
    const ids = new Set(sheet(track).notes.map((n) => n.name + "," + keyOf(n.name, n.key)));
    return [...ids].map((id) => id.split(",")).map(([name, key]) => [name, +key]);
  }
  const isPainted = (track) => samplesFor(track).every(([name, key]) => shelf[name + key]);
  function warm(jobs, first) {
    queue = first ? jobs.concat(queue) : queue.concat(jobs);
    if (!painting) { painting = true; setTimeout(paintSome, 30); }
  }
  function paintSome() {
    const start = performance.now();
    while (queue.length && performance.now() - start < 6) paint(...queue.shift());
    if (queue.length) setTimeout(paintSome, 16); else painting = false;
  }

  // ============================================================
  // 4. EFFECTS
  // ============================================================
  // Effects use the five-note scale of whatever song is playing, so they always fit in.
  const FIVE = [0, 2, 4, 7, 9];
  const shift = () => (wanted ? SONGS[wanted].key : 0);
  const P = (n) => 72 + shift() + FIVE[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5);   // step n of the scale
  const K = (n) => 72 + shift() + n;                                                  // n piano keys above home
  const HOME = { fire: 0, water: 2, wind: 3, steam: 2, firestorm: 3, ice: 4 };        // each element has its own note

  let bus = null;   // where the effect being played right now is connected
  const note = (name, key, at, loud, len, extra) => strike(bus, name, key, at, loud, len || 0.2, extra);
  const drum = (name, at, loud, speed) => strike(bus, name, 0, at, loud, 0, { speed: speed || 1 });

  // A volume curve: up in "rise" seconds, silent after "len".
  // "stay" keeps it up a while longer before it fades.
  function swell(at, loud, rise, len, stay) {
    const g = A.ctx.createGain(), fall = Math.max(rise, stay || 0);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(loud, at + rise);
    if (stay > rise) g.gain.linearRampToValueAtTime(loud * 0.85, at + fall);
    g.gain.setTargetAtTime(0, at + fall, Math.max(0.005, (len - fall) / 5));
    g.connect(bus);
    return g;
  }
  // One plain tone that can slide through several pitches.
  function tone(kind, pitches, at, len, loud, rise, wobble) {
    const o = A.ctx.createOscillator();
    o.type = kind;
    o.frequency.setValueAtTime(pitches[0], at);
    for (let i = 1; i < pitches.length; i++) o.frequency.exponentialRampToValueAtTime(pitches[i], at + len * i / (pitches.length - 1));
    if (wobble) {
      const w = A.ctx.createOscillator(), depth = A.ctx.createGain();
      w.frequency.value = wobble[0]; depth.gain.value = wobble[1];
      w.connect(depth); depth.connect(o.detune); w.start(at); w.stop(at + len * 1.5 + 0.05);
    }
    o.connect(swell(at, loud, rise || 0.004, len));
    o.start(at); o.stop(at + len * 1.5 + 0.05);
    count(o);
  }
  // Moving air: hiss through a filter that slides from one pitch to another.
  function air(pitches, q, at, len, loud, rise) {
    const src = A.ctx.createBufferSource(), f = A.ctx.createBiquadFilter();
    if (!shelf.hiss) { shelf.hiss = { buffer: A.ctx.createBuffer(1, RATE * 2, RATE) }; shelf.hiss.buffer.getChannelData(0).set(hiss(2, 77)); }
    src.buffer = shelf.hiss.buffer; src.loop = true;
    f.type = "bandpass"; f.Q.value = q;
    f.frequency.setValueAtTime(pitches[0], at);
    for (let i = 1; i < pitches.length; i++) f.frequency.exponentialRampToValueAtTime(pitches[i], at + len * i / (pitches.length - 1));
    src.connect(f); f.connect(swell(at, loud, rise || len * 0.4, len));
    src.start(at, (at * 0.37) % 1.5); src.stop(at + len * 1.5 + 0.05);
    count(src);
  }
  // A little paper throat: a buzz through two mouth shapes.
  function voice(pitches, mouth, at, len, loud, wobble) {
    const o = A.ctx.createOscillator(), g = swell(at, loud, 0.018, len, len * 0.45);
    o.type = "sawtooth";
    o.frequency.setValueAtTime(pitches[0], at);
    for (let i = 1; i < pitches.length; i++) o.frequency.exponentialRampToValueAtTime(pitches[i], at + len * i / (pitches.length - 1));
    if (wobble) {
      const w = A.ctx.createOscillator(), depth = A.ctx.createGain();
      w.frequency.value = wobble[0]; depth.gain.value = wobble[1];
      w.connect(depth); depth.connect(o.detune); w.start(at); w.stop(at + len * 1.5 + 0.05);
    }
    mouth.forEach((f, i) => {
      const b = A.ctx.createBiquadFilter(), k = A.ctx.createGain();
      b.type = "bandpass"; b.frequency.value = f; b.Q.value = i ? 6 : 4; k.gain.value = i ? 0.8 : 1.5;
      o.connect(b); b.connect(k); k.connect(g);
    });
    o.start(at); o.stop(at + len * 1.5 + 0.05);
    count(o);
  }
  // The hero: a small fluffy puppy. Its voice slides up and over like a real yip, kept soft
  // and tuned to the song. "key" is the highest note, "open" how wide the mouth is (0 to 1).
  function yip(key, at, len, loud, open, bend) {
    const top = hz(key), out = A.ctx.createBiquadFilter(), g = swell(at, loud, 0.014, len, len * 0.5), o = A.ctx.createOscillator();
    const [low, end] = bend || [0.68, 0.76];
    out.type = "lowpass"; out.frequency.value = 3200; out.Q.value = 0.5; out.connect(g);
    o.type = "sawtooth";
    o.frequency.setValueAtTime(top * low, at);
    o.frequency.exponentialRampToValueAtTime(top, at + len * 0.36);
    o.frequency.exponentialRampToValueAtTime(top * end, at + len * 1.1);
    for (const [from, peak, q, k] of [[380, 620 + 420 * open, 3, 1.3], [900, 1350 + 750 * open, 5, 0.7]]) {   // the mouth opens and shuts
      const b = A.ctx.createBiquadFilter(), v = A.ctx.createGain();
      b.type = "bandpass"; b.Q.value = q; v.gain.value = k;
      b.frequency.setValueAtTime(from, at);
      b.frequency.exponentialRampToValueAtTime(peak, at + len * 0.35);
      b.frequency.exponentialRampToValueAtTime(from, at + len);
      o.connect(b); b.connect(v); v.connect(out);
    }
    o.start(at); o.stop(at + len * 1.5 + 0.05);
    count(o);
  }
  // "Arf": a yip with a little breath at the end.
  function arf(key, at, loud) { yip(key, at, 0.15, loud, 0.8, [0.62, 0.6]); air([2100, 1500], 0.8, at + 0.1, 0.07, loud * 0.12, 0.02); }
  const pant = (at, loud) => { for (let i = 0; i < 4; i++) air(i % 2 ? [900, 1200] : [1500, 1100], 1.1, at + i * 0.1, 0.075, loud * (i % 2 ? 0.7 : 1), 0.025); };
  function whimper(at, loud) { yip(P(4), at, 0.24, loud, 0.05, [0.86, 0.8]); yip(P(3), at + 0.3, 0.34, loud * 0.8, 0.05, [0.92, 0.7]); }
  const YIPS = [
    (t) => arf(P(4), t, 0.5),                                                                    // arf!
    (t) => { yip(P(4), t, 0.1, 0.46, 0.6); yip(P(5), t + 0.15, 0.12, 0.5, 0.7); },               // yip-yip!
    (t) => { yip(P(3), t, 0.09, 0.36, 0.3); yip(P(6), t + 0.14, 0.2, 0.42, 0.5, [0.6, 0.96]); }, // mm-rrip?
    (t) => { arf(P(3), t, 0.44); pant(t + 0.24, 0.2); },                                         // arf, happy panting
  ];
  let yips = 0;

  // Turns the music down for a moment so a jingle can shine.
  function duck(level, seconds) {
    const g = A.music.gain, t = now();
    glide(g, MUSIC * level, t, 0.06);
    g.setTargetAtTime(MUSIC, t + seconds, 0.45);
  }

  // The sound of an element or reaction, in small. Used by several effects.
  function flavor(spell, t, size, k) {
    k = k || 1;
    if (spell === "fire") {   // fwoosh, with sparks
      air([500, 1700, 700], 0.8, t, 0.26 * size, 0.8 * k);
      for (let i = 0; i < 5; i++) drum("tek", t + 0.02 + i * 0.042 * size, 0.16 * k, 1.9 + (i * 0.37) % 0.7);
    } else if (spell === "water") {   // two drops and a splash
      tone("sine", [430, 980], t, 0.1, 0.3 * k); tone("sine", [620, 1500], t + 0.075 * size, 0.09, 0.22 * k); tone("sine", [840, 1900], t + 0.14 * size, 0.07, 0.12 * k);
      air([900, 2600], 1, t, 0.2 * size, 0.4 * k);
    } else if (spell === "wind") {   // a breath that comes and goes
      air([420, 1500, 650], 1.8, t, 0.42 * size, 0.95 * k); air([1200, 3400, 1500], 3, t + 0.03, 0.36 * size, 0.4 * k);
    } else if (spell === "steam") {   // a kettle
      air([1500, 4600, 3200], 0.8, t, 0.6 * size, 1.1 * k, 0.05); tone("sine", [1000, 1580, 1680], t + 0.04, 0.34 * size, 0.06 * k, 0.08, [28, 45]);
    } else if (spell === "firestorm") {   // a deep roar full of sparks
      air([180, 900, 300], 0.7, t, 0.6 * size, 1.5 * k, 0.07); air([800, 2600, 900], 0.8, t, 0.5 * size, 0.5 * k, 0.09);
      tone("triangle", [90, 170, 70], t, 0.42 * size, 0.4 * k, 0.03, [17, 120]);
      for (let i = 0; i < 7; i++) drum("tek", t + 0.04 + i * 0.045 * size, 0.24 * k, 1.5 + (i * 0.43) % 0.9);
    } else if (spell === "ice") {   // tiny chimes and frost
      for (let i = 0; i < 5; i++) note("bells", P(9 + [0, 2, 1, 4, 3][i]), t + i * 0.035 * size, 0.16 * k);
      air([5400, 3400], 1.6, t, 0.24 * size, 0.4 * k, 0.01);
    }
  }
  const LEAD = { fire: "marimba", water: "kalimba", wind: "harp", steam: "harp", firestorm: "marimba", ice: "bells" };

  // The silly voices. Each creature says its own thing when it is beaten.
  const FALL = {
    treant(t) { voice([210, 235, 118], [430, 820], t, 0.42, 0.75, [13, 90]); drum("wood", t + 0.05, 0.4, 0.55); },
    rock(t) { voice([128, 140, 74], [300, 620], t, 0.42, 1, [24, 110]); for (let i = 0; i < 4; i++) drum("wood", t + 0.14 + i * 0.07, 0.34 - i * 0.05, 0.42 + (i % 2) * 0.12); },
    bat(t) { voice([820, 1500, 900], [1250, 2700], t, 0.13, 0.75); voice([1000, 1650, 700], [1250, 2700], t + 0.15, 0.17, 0.7, [30, 70]); },
    guard(t) { note("bells", K(-3), t, 0.3); drum("wood", t, 0.4, 0.75); voice([300, 262, 150], [520, 980], t + 0.06, 0.26, 0.75); },
    rats(t) { [[1150, 1500], [1400, 1800], [1000, 1650]].forEach((p, i) => voice([p[0], p[1], p[0] * 0.8], [1500, 3000], t + i * 0.085, 0.09, 0.62)); },
    wolf(t) { voice([330, 640, 590, 300], [560, 1150], t, 0.46, 0.8, [6, 40]); },
  };
  const LAUGH = {   // pitch, mouth, how many, seconds apart (the puppy has its own yips above)
    treant: [175, [460, 860], 3, 0.15], rock: [112, [340, 700], 3, 0.17], bat: [1050, [1100, 2700], 4, 0.075],
    guard: [265, [420, 1000], 3, 0.13], rats: [1350, [1400, 3000], 5, 0.065], wolf: [370, [600, 1400], 3, 0.12],
  };

  const EFFECTS = {
    // ---- buttons and pages ----
    tap(t) { drum("pop", t, 0.36, 1.25); note("marimba", P(3), t + 0.004, 0.3); },
    back(t) { drum("pop", t, 0.32, 1); note("marimba", P(3), t, 0.24); note("marimba", P(1), t + 0.07, 0.26); },
    open(t) { air([500, 1900], 0.9, t, 0.2, 0.4); drum("pat", t + 0.1, 0.4, 1.1); note("musicbox", P(2), t + 0.05, 0.22); note("musicbox", P(5), t + 0.12, 0.26); },
    close(t) { air([1700, 480], 0.9, t, 0.18, 0.36); drum("pat", t + 0.1, 0.42, 0.9); note("musicbox", P(2), t + 0.03, 0.18); note("musicbox", P(0), t + 0.09, 0.2); },
    page(t) { drum("rustle", t, 0.55, 1.05); air([900, 2600], 0.8, t + 0.02, 0.2, 0.24); drum("pat", t + 0.23, 0.5, 1.15); note("harp", P(4), t + 0.23, 0.16); },
    pin(t) { drum("wood", t, 0.55, 0.8); drum("pat", t + 0.012, 0.45, 0.8); note("marimba", P(0), t + 0.01, 0.22); },
    locked(t) { drum("wood", t, 0.5, 0.55); drum("wood", t + 0.095, 0.42, 0.5); drum("pat", t, 0.35, 0.7); tone("triangle", [165, 150], t, 0.16, 0.2, 0.004, [22, 60]); },

    // ---- the world map ----
    step(t, o) {   // four light paws
      [0, 0.045, 0.1, 0.14].forEach((d, i) => drum("pat", t + d, i % 2 ? 0.15 : 0.22, 1.5 + (i % 3) * 0.14));
      note("marimba", P([0, 2, 1, 3, 2, 4, 3, 5][o.n % 8 || 0]), t, 0.26);
    },
    unlockLand(t) {
      duck(0.25, 2.6);
      drum("rustle", t, 0.4, 0.8);
      for (let i = 0; i < 13; i++) note("harp", P(i - 3), t + 0.08 + i * 0.055, 0.2 + i * 0.012);
      for (const k of [-12, 0, 4, 7]) note("horn", K(k), t + 0.86, 0.16, 0.9);
      for (const k of [12, 16, 19, 24]) note("bells", K(k), t + 0.86 + (k - 12) * 0.006, 0.2);
      note("bass", K(-24), t + 0.86, 0.5); drum("kick", t + 0.86, 0.5); drum("triangle", t + 0.88, 0.3);
      [P(10), P(12), P(11), P(14)].forEach((k, i) => note("musicbox", k, t + 1.25 + i * 0.13, 0.17));
    },

    // ---- choosing and drawing ----
    pick(t, o) { const e = o.element; drum("pop", t, 0.26, 1.4); note(LEAD[e] || "marimba", P(HOME[e] | 0), t, 0.4); flavor(e, t, 0.55); },
    launch(t, o) {
      const e = o.element, n = HOME[e] | 0;
      flavor(e, t, 1.1);
      [n, n + 2, n + 5].forEach((k, i) => note(LEAD[e] || "marimba", P(k), t + i * 0.05, 0.26 + i * 0.05));
    },
    // The more enemies one line touches, the higher and brighter it sings.
    touch(t, o) {
      const n = clamp((o.n || 1) - 1, 0, 10), e = o.element;
      drum("pat", t, 0.32, 1.1 + n * 0.04);
      note("marimba", P(n), t, 0.34);
      note(LEAD[e] || "marimba", P(n), t + 0.01, 0.34);
      flavor(e, t, 0.45, 0.45);
      if (n > 1) note("musicbox", P(n + 5), t + 0.03, Math.min(0.2, 0.05 * n));
      if (n > 3) drum("triangle", t, 0.1);
    },
    fetch(t, o) { const k = Math.min(6, o.n | 0); drum("pop", t, 0.4, 1.3); note("musicbox", P(3 + k), t, 0.3); note("musicbox", P(5 + k), t + 0.07, 0.32); yip(P(5), t + 0.05, 0.1, 0.4, 0.6); },
    lit(t) { air([900, 4200], 0.8, t, 0.36, 0.5); drum("rustle", t, 0.4, 1.7); note("bells", P(6), t + 0.12, 0.22); },
    boom(t) { drum("kick", t, 0.95, 0.8); drum("box", t, 0.6, 0.6); air([3000, 300], 0.8, t, 0.5, 0.7); [4, 7, 9, 11].forEach((k, i) => note("bells", P(k), t + 0.08 + i * 0.05, 0.26)); drum("rustle", t + 0.12, 0.5, 1.5); },
    mark(t, o) { drum("pat", t + 0.02, 0.42, 0.9); note("kalimba", P((HOME[o.element] | 0) - 2), t + 0.02, 0.3); },
    react(t, o) {
      const s = o.spell || "steam", n = HOME[s];
      drum("kick", t, 0.42, 1.2);
      flavor(s, t, 1.25);
      [n, n + 2, n + 4, n + 7].forEach((k, i) => note(s === "firestorm" ? "marimba" : "musicbox", P(k), t + i * 0.045, 0.2 - i * 0.012));
      if (s === "ice") drum("triangle", t + 0.1, 0.28);
    },
    fizzle(t) { tone("triangle", [420, 300, 130], t, 0.34, 0.3, 0.005, [19, 130]); air([1500, 380], 0.8, t, 0.34, 0.5, 0.02); drum("pat", t + 0.3, 0.4, 0.75); },

    // ---- the clock ----
    tick(t, o) { const odd = o.n % 2; drum("wood", t, 0.5, odd ? 1.33 : 1); note("pizz", P(odd ? 0 : -2), t, 0.26); },
    timeUp(t) { note("bells", P(5), t, 0.34); note("bells", P(8), t + 0.1, 0.3); drum("triangle", t, 0.2); drum("box", t + 0.1, 0.24); drum("kick", t + 0.1, 0.4); air([1800, 500], 0.8, t, 0.24, 0.26); },

    // ---- everything lands ----
    // n climbs over the whole turn, so a good turn plays a rising tune.
    hit(t, o) {
      const n = clamp((o.n || 1) - 1, 0, 12), s = o.spell;
      drum("kick", t, 0.62, 1.15); drum("pat", t, 0.5, 1);
      note("marimba", P(n), t, 0.55); note("marimba", P(n - 5), t, 0.34);
      note("musicbox", P(n + 5), t + 0.02, 0.2);
      flavor(s, t, 0.6);
    },
    weak(t) { drum("wood", t, 0.34, 0.42); tone("triangle", [190, 135], t, 0.11, 0.3); drum("pat", t, 0.26, 0.6); },
    defeat(t, o) { drum("pop", t, 0.75, 0.95); drum("rustle", t + 0.02, 0.35, 1.5); (FALL[o.type] || FALL.treant)(t + 0.03); note("musicbox", P(7), t + 0.05, 0.16); note("musicbox", P(9), t + 0.11, 0.14); },
    jump(t) { tone("sine", [260, 620, 540], t, 0.24, 0.34, 0.01, [15, 160]); drum("pat", t + 0.36, 0.35, 0.9); },
    hurt(t) { drum("box", t, 0.36, 0.8); drum("kick", t, 0.45, 1); note("reed", K(3 - 12), t + 0.03, 0.3, 0.12); note("reed", K(-12), t + 0.17, 0.3, 0.2); },
    heal(t) { [0, 2, 4, 5].forEach((k, i) => note("harp", P(k), t + i * 0.07, 0.34)); note("bells", P(7), t + 0.29, 0.22); note("flute", P(5), t + 0.26, 0.14, 0.3); },

    // ---- jingles ----
    win(t) {   // the game's little theme, answered with a big finish
      duck(0.12, 2.5);
      const tune = [[7, 0, 0.12], [12, 0.13, 0.12], [16, 0.26, 0.3], [14, 0.585, 0.1], [16, 0.715, 0.11], [19, 0.845, 0.75]];
      for (const [k, at, len] of tune) { note("horn", K(k - 12), t + at, 0.24, len); note("marimba", K(k), t + at, 0.44); note("musicbox", K(k + (at ? 12 : 0)), t + at, 0.2); }
      const strum = (keys, at, loud) => keys.forEach((k, i) => note("uke", K(k - 12), t + at + i * 0.012, loud));
      strum([0, 4, 7, 12], 0.26, 0.24); strum([5, 9, 12, 14], 0.585, 0.24); strum([2, 7, 11, 14], 0.715, 0.24); strum([0, 4, 7, 12], 0.845, 0.3);
      [[0, 0.26], [5 - 12, 0.585], [7 - 12, 0.715], [0, 0.845]].forEach(([k, at]) => note("bass", K(k - 24), t + at, 0.5));
      for (const at of [0.26, 0.845]) { drum("kick", t + at, 0.5); drum("clap", t + at, 0.34); }
      drum("box", t + 0.585, 0.26); drum("box", t + 0.715, 0.3); drum("triangle", t + 0.85, 0.32);
      [24, 28, 31, 36].forEach((k, i) => note("musicbox", K(k - 12), t + 1.1 + i * 0.085, 0.16));
      note("marimba", K(0), t + 1.56, 0.34); note("marimba", K(12), t + 1.56, 0.34); drum("wood", t + 1.56, 0.3);
      yip(P(5), t + 1.74, 0.11, 0.36, 0.6);   // and one happy yip
    },
    star(t, o) {
      const n = clamp(o.n || 1, 1, 3), base = [0, 2, 3][n - 1];
      drum("pop", t, 0.4, 1 + n * 0.12);
      [base, base + 2, base + 5].forEach((k, i) => { note("musicbox", P(k), t + i * 0.055, 0.3); note("marimba", P(k), t + i * 0.055, 0.28); });
      note("bells", P(base + 7), t + 0.17, 0.12 + n * 0.05);
      if (n === 3) { drum("triangle", t + 0.17, 0.3); [10, 12, 13, 15].forEach((k, i) => note("musicbox", P(k), t + 0.24 + i * 0.06, 0.17)); }
    },
    lose(t) {   // a small sigh, then a hand on the shoulder
      duck(0.2, 2.1);
      const tune = [[16, 0], [14, 0.24], [12, 0.48], [9, 0.8], [7, 1.12], [12, 1.44]];
      for (const [k, at] of tune) { note("reed", K(k - 12), t + at, 0.26, 0.24); note("kalimba", K(k - 12), t + at, 0.3); }
      for (const [keys, at] of [[[0, 4, 9], 0], [[5, 9, 12], 0.8], [[0, 4, 7, 12], 1.44]]) keys.forEach((k, i) => note("harp", K(k - 12), t + at + i * 0.02, 0.2));
      [[-3, 0], [5 - 12, 0.8], [0, 1.44]].forEach(([k, at]) => note("bass", K(k - 24), t + at, 0.4));
      note("musicbox", K(12), t + 1.62, 0.16); note("musicbox", K(16), t + 1.72, 0.14);
      whimper(t + 0.5, 0.2);
    },
    roundStart(t) {
      drum("box", t, 0.26, 0.95); drum("box", t + 0.09, 0.3, 1); drum("kick", t + 0.18, 0.5);
      [[7, 0.0], [7, 0.09], [12, 0.18]].forEach(([k, at], i) => { note("horn", K(k - 12), t + at, 0.24, i < 2 ? 0.05 : 0.26); note("marimba", K(k), t + at, 0.3); });
      note("horn", K(4 - 12), t + 0.18, 0.18, 0.26); drum("clap", t + 0.18, 0.24);
    },
    newBest(t) {
      duck(0.15, 2.3);
      for (let i = 0; i < 6; i++) drum("box", t + i * 0.05, 0.1 + i * 0.03);
      [[7, 0.3, 0.1], [7, 0.42, 0.06], [9, 0.54, 0.1], [11, 0.66, 0.1], [12, 0.8, 0.8]].forEach(([k, at, len]) => { note("horn", K(k), t + at, 0.22, len); note("horn", K(k - (k === 12 ? 8 : 5)), t + at, 0.16, len); note("musicbox", K(k + 12), t + at, 0.2); });
      drum("kick", t + 0.8, 0.55); drum("clap", t + 0.8, 0.36); drum("triangle", t + 0.8, 0.32); note("bass", K(-24), t + 0.8, 0.5);
      for (let i = 0; i < 6; i++) note("bells", P(5 + i), t + 0.95 + i * 0.07, 0.15);
    },
    gift(t) {   // the spell book opens
      duck(0.25, 2.4);
      drum("rustle", t, 0.55, 0.8); drum("pat", t + 0.28, 0.5, 0.7); air([400, 2400], 0.9, t + 0.1, 0.5, 0.4);
      [0, 2, 4, 6, 7, 9, 11, 14].forEach((k, i) => note("musicbox", K(FIVE_UP[i]), t + 0.36 + i * 0.075, 0.18 + i * 0.012));
      for (const k of [-12, -5, 0, 4]) note("pad", K(k), t + 0.4, 0.13, 1);
      for (const k of [12, 16, 19]) note("bells", K(k), t + 1, 0.2);
      drum("triangle", t + 1, 0.28); note("bass", K(-24), t + 1, 0.36);
    },
    bark(t) { arf(P(4), t, 0.55); },   // one happy arf
    giggle(t, o) {   // tapping a character. Anyone who is not a creature is the puppy.
      const who = String(o.who);
      if (!LAUGH[who]) { YIPS[yips++ % YIPS.length](t); return; }
      const [pitch, mouth, times, gap] = LAUGH[who];
      for (let i = 0; i < times; i++) {
        const p = pitch * [1, 1.12, 1.02, 1.16, 1.05][i], up = who === "rats" && i % 2 ? 1.22 : 1;
        voice([p * up, p * up * 1.16, p * up * 0.86], mouth, t + i * gap, gap * 0.8, 0.6 - i * 0.05);
      }
    },
  };
  const FIVE_UP = [0, 4, 7, 9, 12, 16, 19, 24];

  // The final loudness of each effect, so they balance with each other and the music.
  const MIX = {
    tap: 0.94, back: 0.71, open: 0.71, close: 0.75, page: 1.15, pin: 1.07, locked: 1.1, unlockLand: 0.55, step: 0.98,
    pick: 0.84, launch: 0.7, touch: 0.73, mark: 0.89, react: 0.79, fizzle: 1.35, tick: 1.55, timeUp: 0.84, hit: 0.75,
    weak: 1.64, fetch: 0.8, lit: 0.9, boom: 0.75, defeat: 0.63, jump: 1.38, win: 0.55, star: 0.58, lose: 0.48, heal: 0.57, hurt: 0.76, roundStart: 0.69,
    newBest: 0.84, gift: 0.71, bark: 1.75, giggle: 1.7,
  };

  // Plays an effect by name. Many at once get softer, then are skipped, so it never turns to noise.
  let waiting = null;
  function play(name, opts) {
    if (!on.sfx || !EFFECTS[name] || !A) return;
    if (A.ctx.state !== "running" && !A.test) { waiting = { name, opts, at: Date.now() }; return; }   // the very first tap
    const t = now(), past = (A.crowd[name] || []).filter((x) => t - x < 0.25);
    if (past.length > 3 || (past.length && t - past[past.length - 1] < 0.018) || A.busy > 90) return;
    A.crowd[name] = past.concat(t);
    bus = A.ctx.createGain();
    bus.gain.value = (MIX[name] || 1) / (1 + past.length * 0.45);
    const wet = A.ctx.createGain();
    wet.gain.value = 0.2;
    bus.connect(A.sfx); bus.connect(wet); wet.connect(A.room);
    const o = Object.assign({}, opts);
    if (o.n !== undefined) o.n = clamp(Math.round(+o.n) || 0, 0, 999);
    EFFECTS[name](t + 0.004, o);
    bus = null;
  }

  // ============================================================
  // 5. DRAWING
  // ============================================================
  // One loop runs while the finger is down. Faster finger: louder and brighter.
  const DRAW_LOUD = { fire: 0.62, water: 0.27, wind: 0.35, steam: 0.15, firestorm: 0.4, ice: 0.32 };
  function drawLoop(spell) {
    const d = A.draw, src = A.ctx.createBufferSource(), g = A.ctx.createGain(), t = now();
    src.buffer = bufferOf(LOOPS[spell] ? spell : "fire", "Loop");
    src.loop = true;
    g.gain.setValueAtTime(0, t);
    g.gain.setTargetAtTime(DRAW_LOUD[spell] || 0.5, t, 0.04);
    src.connect(g); g.connect(d.tint);
    src.start(t);
    d.loops.push({ src, g });
  }
  function dropLoops(d, t, soft) {
    for (const { src, g } of d.loops) { glide(g.gain, 0, t, soft); src.stop(t + soft * 8); }
    d.loops = [];
  }
  function drawStart(element) {
    if (!A || !on.sfx || A.ctx.state !== "running" && !A.test) return;
    drawEnd();
    const tint = A.ctx.createBiquadFilter(), out = A.ctx.createGain();
    tint.type = "lowpass"; tint.frequency.value = 1400; tint.Q.value = 0.4;
    out.gain.value = 0.1;
    tint.connect(out); out.connect(A.sfx);
    A.draw = { tint, out, loops: [], last: -1 };
    drawLoop(element);
  }
  function drawMove(speed) {
    const d = A && A.draw;
    if (!d) return;
    const t = now(), s = clamp(+speed || 0, 0, 1);
    if (t - d.last < 0.03) return;   // no need to update more often than this
    d.last = t;
    glide(d.out.gain, 0.16 + 0.6 * Math.sqrt(s), t, 0.05);
    d.out.gain.setTargetAtTime(0.1, t + 0.12, 0.16);   // the finger may simply stop moving
    glide(d.tint.frequency, 1500 + 6500 * s, t, 0.06);
    for (const l of d.loops) glide(l.src.playbackRate, 0.9 + 0.3 * s, t, 0.08);
  }
  function drawChange(spell) {
    if (!A || !A.draw) return;
    dropLoops(A.draw, now(), 0.05);
    drawLoop(spell);
  }
  function drawEnd() {
    const d = A && A.draw;
    if (!d) return;
    A.draw = null;
    dropLoops(d, now(), 0.06);
  }

  // ============================================================
  // 6. SWITCHES
  // ============================================================
  let timer = 0;
  // Runs about ten times a second and keeps a third of a second of music ready.
  function tick() {
    if (!A || A.ctx.state !== "running") return;
    const t = now();
    for (const d of A.decks) {
      if (d.over) continue;
      if (d.zero === null) {
        if (!isPainted(d.track)) continue;   // still painting its instruments
        startDeck(d, t + 0.12, places[d.track] || 0);
        d.out.gain.setValueAtTime(0.0001, t);
        d.out.gain.setTargetAtTime(d.loud, t + 0.05, places[d.track] ? 0.25 : 0.05);
      }
      pump(d, t + 0.36);
    }
    A.decks = A.decks.filter((d) => {
      if (!d.over || t < d.over) return true;
      d.out.disconnect(); d.wet.disconnect();
      return false;
    });
  }
  // Fades the old track out and the wanted one in.
  function changeDeck() {
    if (!A) return;
    const t = now(), track = on.music ? wanted : null;
    for (const d of A.decks) {
      if (d.over) continue;
      if (d.zero !== null) {   // next time, carry on from the next phrase, so every part gets heard
        const beat = (t - d.zero) / d.beat, list = d.sheet.sections;
        let i = 0;
        while (i + 1 < list.length && list[i + 1].beat <= beat) i++;
        places[d.track] = beat - list[i].beat > SONGS[d.track].beats * 2 ? (i + 1 < list.length ? i + 1 : 1) : i;
      }
      d.over = t + 1.8;
      glide(d.out.gain, 0, t, 0.28);
      glide(d.wet.gain, 0, t, 0.45);
    }
    if (track) {
      warm(samplesFor(track), true);
      A.decks.push(makeDeck(track));
    }
  }
  function music(track) {
    const next = SONGS[track] ? track : null;
    if (next === wanted) return;
    wanted = next;
    changeDeck();
  }
  function intensity(x) {
    const v = clamp(+x || 0, 0, 1);
    if (Math.abs(v - tension) < 0.02 && (v || !tension)) return;
    tension = v;
    if (A) for (const d of A.decks) if (!d.over) glide(d.tense.gain, v, now(), 0.15);
  }
  function set(options) {
    const o = options || {};
    if (typeof o.sfx === "boolean") { on.sfx = o.sfx; if (!o.sfx) drawEnd(); }
    if (typeof o.music === "boolean" && o.music !== on.music) { on.music = o.music; changeDeck(); }
  }

  // Phones only allow sound after a touch, and may take it away again (a call, the lock screen).
  // So every touch checks that the sound is really running.
  let lastClock = -1, lastLook = 0;
  function unlock() {
    if (!hasPage) return;
    const Desk = window.AudioContext || window.webkitAudioContext;
    if (!Desk) return;
    const t = Date.now();
    // It says it runs but its clock stands still: throw it away and make a new one.
    if (A && A.ctx.state === "running" && t - lastLook > 1500) {
      if (A.ctx.currentTime === lastClock) { A.ctx.close(); A = null; }
      else { lastClock = A.ctx.currentTime; lastLook = t; }
    }
    if (!A) {
      // "ambient": obeys the silent switch and lets the player's own music carry on
      try { if (navigator.audioSession) navigator.audioSession.type = "ambient"; } catch (err) { /* older phones */ }
      A = build(new Desk({ latencyHint: "interactive" }));
      A.ctx.onstatechange = wake;
      lastClock = -1; lastLook = t;
      changeDeck();
      if (!timer) timer = setInterval(guard(tick), 90);
    }
    if (A.ctx.state !== "running") resume();
  }
  function resume() {
    if (!A || document.hidden) return;
    const p = A.ctx.resume();
    if (p && p.catch) p.catch(() => { /* the next touch tries again */ });
  }
  function wake() {
    if (!A || A.ctx.state !== "running" || !waiting) return;
    const w = waiting;
    waiting = null;
    if (Date.now() - w.at < 400) api.play(w.name, w.opts);
  }

  const BUZZ = { light: 8, medium: 20, success: [14, 50, 14, 50, 32] };
  function buzz(kind) {
    if (on.sfx && hasPage && navigator.vibrate && BUZZ[kind]) navigator.vibrate(BUZZ[kind]);
  }

  // Sound is a treat, never a reason to break the game: any problem is swallowed here.
  const guard = (fn) => (...args) => { try { return fn(...args); } catch (err) { api.problem = err; return undefined; } };
  const api = {
    unlock: guard(unlock), set: guard(set), get: () => ({ music: on.music, sfx: on.sfx }),
    music: guard(music), intensity: guard(intensity), play: guard(play), buzz: guard(buzz),
    drawStart: guard(drawStart), drawMove: guard(drawMove), drawChange: guard(drawChange), drawEnd: guard(drawEnd),
    problem: null,   // the last thing that went wrong, for checking only
    // For measuring and tests only: puts the desk on another audio context.
    lab: {
      SONGS, EFFECTS, INSTRUMENTS, LOOPS, sheet, samplesFor, paint, shelf,
      use(ctx) { A = build(ctx); A.test = true; return A; },
      deck(track, section) { wanted = track; const d = makeDeck(track); startDeck(d, 0.1, section); return d; },
      pump,
      key(track) { wanted = track; },
      get desk() { return A; }, get wanted() { return wanted; },
    },
  };

  if (hasPage) {
    // A finger lifting is what iPhones count as a touch, so this also listens by itself.
    for (const type of ["touchend", "pointerup", "click", "keydown"]) {
      document.addEventListener(type, () => { if (on.music || on.sfx) api.unlock(); }, { capture: true, passive: true });
    }
    document.addEventListener("visibilitychange", guard(() => {
      if (!A) return;
      if (document.hidden) { drawEnd(); A.ctx.suspend(); } else resume();
    }));
    window.addEventListener("pageshow", guard(resume));
    // Paint the title song and the spell sounds first, everything else after that.
    setTimeout(guard(() => {
      warm(samplesFor("title"));
      warm(Object.keys(INSTRUMENTS).filter((n) => INSTRUMENTS[n].drum).map((n) => [n, 0]));
      warm(Object.keys(LOOPS).map((n) => [n, "Loop"]));
      for (const track of Object.keys(SONGS)) if (track !== "title") warm(samplesFor(track));
    }), 250);
  }

  if (typeof module !== "undefined") module.exports = api;
  else root.Sound = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
