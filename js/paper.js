// The notebook's sounds: paper, leather and a quill. Like everything else here they are made of many small
// touches rather than one wash of noise, and kept low: this is a book being opened in a quiet room.

const rand = (a, b) => a + Math.random() * (b - a);

// Paper bending: tiny dry touches that swell and fall away as the sheet goes over.
function rustle(S, t, { n = 16, span = 0.3, low = 900, high = 2300, gain = 0.05, up = 0.5 }) {
  for (let i = 0; i < n; i++) {
    const u = (i + rand(0, 1)) / n, swell = Math.sin(Math.min(1, u / up) * Math.PI / 2) * Math.cos(Math.max(0, (u - up) / (1 - up)) * Math.PI / 2);
    S.hit(t + u * span, { freq: rand(low, low + (high - low) * (0.4 + 0.6 * u)), q: rand(0.8, 1.8), gain: gain * swell * rand(0.5, 1), attack: 0.004, decay: rand(0.012, 0.03) });
  }
}
// Something flat laid down on wood.
function pat(S, t, { f = 150, gain = 0.1, snap = 0.3 }) {
  S.tone(t, { freq: f * 1.25, to: f, type: 'sine', gain, attack: 0.002, decay: 0.09 });
  S.hit(t, { freq: 620, q: 0.8, gain: gain * snap, attack: 0.002, decay: 0.03 });
}

export const PAPER = {
  // the book set down on the desk
  'book-down': (S, t) => { pat(S, t, { f: 105, gain: 0.17, snap: 0.45 }); pat(S, t + 0.045, { f: 128, gain: 0.05 }); },
  // the cover swung open: the spine gives, then the board lies down
  'book-open'(S, t) {
    for (let i = 0; i < 5; i++) S.hit(t + 0.03 + i * rand(0.035, 0.05), { freq: 420 + i * 60, q: 5, gain: 0.05, attack: 0.002, decay: 0.022 });
    rustle(S, t + 0.16, { n: 9, span: 0.22, gain: 0.03 });
    pat(S, t + 0.42, { f: 118, gain: 0.11 });
  },
  'book-shut'(S, t) { rustle(S, t + 0.05, { n: 10, span: 0.25, gain: 0.035 }); pat(S, t + 0.36, { f: 98, gain: 0.19, snap: 0.6 }); },
  // one leaf over; `quick` for the first of several
  page(S, t, o = {}) { rustle(S, t, { n: o.quick ? 9 : 16, span: o.quick ? 0.16 : 0.32, gain: o.quick ? 0.035 : 0.05 }); if (!o.quick) pat(S, t + 0.33, { f: 210, gain: 0.03, snap: 0.5 }); },
  // a few strokes of the quill
  quill(S, t, o = {}) {
    let at = t;
    for (let i = 0, n = o.n || 5; i < n; i++) { const len = rand(0.04, 0.09); for (let k = 0; k < 4; k++) S.hit(at + k * len / 4, { freq: rand(2100, 2900), q: 2.4, gain: 0.016 * rand(0.6, 1), attack: 0.003, decay: 0.014 }); at += len + rand(0.02, 0.07); }
  },
  // a crest pressed onto the page
  seal: (S, t) => { pat(S, t, { f: 170, gain: 0.09, snap: 0.5 }); S.tone(t + 0.01, { freq: 880, to: 870, type: 'sine', gain: 0.018, attack: 0.002, decay: 0.22 }); },
};
