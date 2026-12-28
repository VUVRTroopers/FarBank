// How the coach talks. His words write themselves out at the pace he says them, his mouth keeps time, and so do
// the notes he talks in (coach-voice.js). What he says is in coach-words.js, and his face in coach-face.js.
//
// A tap or a key anywhere shows the rest at once. With reduced motion the words are simply there, his face is
// still, and there are only a few notes.
//
// Some of his words can be picked out, to have them coloured and to be told as he comes to each: see marked().

import { faceArt, WISPS } from './coach-face.js';
import { paintArt } from './sprites.js';

// Milliseconds: for each letter, more at a comma and at the end of a sentence, and the longest he may take.
export const PACE = { letter: 14, comma: 80, stop: 170, most: 3300 };
const GAP = 122;                         // the least time between two syllables that are sounded
const STILL = 3;                         // how many are, with reduced motion

// When each letter of `text` appears, and the syllables to be heard: when, which vowel (for his mouth), whether
// it is leant on, and what kind of end it brings a phrase to ('down', 'up', 'on' or none).
export function plan(text) {
  const raw = [];
  let t = 0;
  for (let i = 0; i < text.length; i++) {
    raw.push(t);
    const end = i + 1 >= text.length || text[i + 1] === ' ';
    t += PACE.letter + (end && /[.!?]/.test(text[i]) ? PACE.stop : end && /[,;:]/.test(text[i]) ? PACE.comma : 0);
  }
  const k = t > PACE.most ? PACE.most / t : 1, at = raw.map(v => v * k);
  const syllables = [];
  for (const word of text.matchAll(/[a-z\d]+(?:'[a-z]+)?/gi)) {
    const w = word[0].toLowerCase(), groups = [...w.matchAll(/[aeiouy]+|\d/g)].filter((g, i) => !(i && g[0] === 'e' && g.index === w.length - 1));
    (groups.length ? groups : [{ 0: 'e', index: 0 }]).forEach((g, i) => {
      const when = at[word.index + g.index], last = syllables[syllables.length - 1];
      if (last && when - last.at < GAP) return;
      syllables.push({
        at: when, i: word.index + g.index, vowel: /\d/.test(g[0]) ? 'i' : g[0][0] === 'y' ? 'i' : g[0].startsWith('oo') ? 'u' : g[0][0],
        stress: i === 0 && w.length > 3, end: '',
      });
    });
  }
  // the last one before a stop carries the end of the phrase
  syllables.forEach((s, j) => {
    const next = syllables[j + 1], mark = text.slice(s.i, next ? next.i : text.length).match(/[.!?,;:](?=\s|$)/);
    if (mark) s.end = mark[0] === '.' ? 'down' : /[!?]/.test(mark[0]) ? 'up' : 'on';
    s.for = Math.min(210, next ? next.at - s.at : 210);
  });
  return { at, syllables, span: t * k };
}

// A line with words picked out in it, {name:like so}: the plain text, and where each of them stands.
export function marked(line) {
  const marks = [];
  let text = '', i = 0;
  for (const m of line.matchAll(/\{([a-z]+):([^{}]+)\}/g)) {
    text += line.slice(i, m.index);
    marks.push({ name: m[1], from: text.length, to: text.length + m[2].length });
    text += m[2];
    i = m.index + m[0].length;
  }
  return { text: text + line.slice(i), marks };
}

// One mouth: whatever he says next cuts short what he was saying.
export class Teller {
  // still(): no motion wanted. speak(syllables, mood, after) makes the sound and hands back what hushes it.
  constructor({ still, speak }) {
    this.still = still; this.speak = speak; this.now = null;
    this.cut = -1e9;                    // when he was last hurried
    const rest = () => this.finish();
    addEventListener('pointerdown', rest, true);
    addEventListener('keydown', rest, true);
  }

  // Say `text` in the element `words`, with his face on the canvas `face` at `unit` css pixels for each of its own.
  // Hands back how long it takes, in milliseconds. `told` is called once it is all there. With `marks` (from
  // marked()), those words are each in an element of their own, dressed by `reach(mark, element)` as he gets to them.
  tell({ text, words, face, mood = 'plain', unit, wait = 220, told = null, marks = [], reach = null }) {
    this.hush();
    const still = this.still(), p = plan(text), parts = [];
    const piece = (from, to, mark = null) => {
      const said = document.createElement('span'), rest = document.createElement('span');
      rest.className = 'unsaid';
      const el = mark ? document.createElement('span') : null;
      if (el) { el.className = 'key'; el.append(said, rest); }
      parts.push({ from, to, mark, el, said, rest, shown: -1 });
    };
    let i = 0;
    for (const m of marks) { if (m.from > i) piece(i, m.from); piece(m.from, m.to, m); i = m.to; }
    if (i < text.length || !parts.length) piece(i, text.length);
    const T = this.now = { text, words, face, mood, unit, told, reach, p, parts, still, start: performance.now() + (still ? 0 : wait), shown: -1, look: '', done: false, next: 0 };
    words.replaceChildren(...parts.flatMap(q => (q.el ? [q.el] : [q.said, q.rest])));
    this.write(T, still ? text.length : 0);
    this.draw(T, {});
    T.quiet = this.speak(still ? p.syllables.slice(0, STILL).map((s, i, all) => ({ ...s, end: i === all.length - 1 ? 'down' : '' })) : p.syllables, mood, still ? 0 : wait);
    if (still) this.end(T); else this.step(T);
    return still ? 0 : p.span + wait;
  }

  // The words not said yet hold their place, so the card never changes size as he talks.
  write(T, k) {
    if (k === T.shown) return;
    T.shown = k;
    for (const q of T.parts) {
      const at = Math.max(q.from, Math.min(q.to, k));
      if (at === q.shown) continue;
      const first = q.mark && at > q.from && !(q.shown > q.from);
      q.shown = at;
      q.said.textContent = T.text.slice(q.from, at);
      q.rest.textContent = T.text.slice(at, q.to);
      if (first && T.reach) T.reach(q.mark, q.el);
    }
  }

  draw(T, how) {
    const unit = T.unit(), look = [how.mouth || 0, how.blink ? 1 : 0, how.smoke ?? -1, unit, devicePixelRatio].join();
    if (look === T.look) return;
    T.look = look;
    paintArt(T.face, faceArt(T.mood, how), unit);
  }

  step(T) {
    if (T !== this.now) return;
    const now = performance.now(), t = now - T.start;
    if (!T.done) {
      const { at, syllables, span } = T.p;
      let k = T.shown;
      while (k < at.length && at[k] <= t) k++;
      this.write(T, k);
      if (t >= span) this.end(T);
      else {
        let mouth = 0;
        for (const s of syllables) if (t >= s.at && t < s.at + s.for * 0.68) mouth = 'aoe'.includes(s.vowel) && t < s.at + s.for * 0.45 ? 2 : 1;
        this.draw(T, { mouth });
      }
      requestAnimationFrame(() => this.step(T));
      return;
    }
    if (!T.face.isConnected || !T.face.getClientRects().length) { this.now = null; return; }     // the card has gone
    // between times he blinks, and draws on his pipe
    if (!T.idle) T.idle = { blink: now + 1200 + Math.random() * 1800, puff: now + 700 };
    const I = T.idle;
    if (now > I.blink + 130) I.blink = now + 2600 + Math.random() * 3200;
    const wisp = Math.floor((now - I.puff) / 380);
    if (wisp >= WISPS.length) I.puff = now + 2600 + Math.random() * 2600;
    this.draw(T, { blink: now > I.blink, smoke: wisp < WISPS.length ? wisp : -1 });
    setTimeout(() => this.step(T), 90);
  }

  end(T) {
    if (T.done) return;
    T.done = true;
    this.write(T, T.text.length);
    this.draw(T, {});
    if (T.told) T.told();
  }

  // The rest of it at once.
  finish() {
    const T = this.now;
    if (!T || T.done || performance.now() < T.start - 60) return;     // not by the very tap that asked for it
    this.cut = performance.now();
    if (T.quiet) T.quiet();
    this.end(T);
  }

  // Is he still at it, or was he until this very press?
  get talking() { return (!!this.now && !this.now.done) || performance.now() - this.cut < 400; }

  // Nothing more from him (in the card `el`, if one is given): the words, where they are still to be seen, are
  // left whole.
  hush(el = null) {
    const T = this.now;
    if (el && T && !el.contains(T.words)) return;
    this.now = null;
    if (!T) return;
    if (T.quiet) T.quiet();
    T.reach = null;
    if (!T.done) { this.write(T, T.text.length); if (T.told) T.told(); }
  }
}
