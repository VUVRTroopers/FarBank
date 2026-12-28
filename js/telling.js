// How the coach talks. His words write themselves out at the pace he says them, his mouth keeps time, and each
// syllable has a sound (coach-voice.js). What he says is in coach-words.js, and his face in coach-face.js.
//
// A tap or a key anywhere shows the rest at once. With reduced motion the words are simply there, his face is
// still, and he only clears his throat.

import { faceArt, WISPS } from './coach-face.js';
import { paintArt } from './sprites.js';

// Milliseconds: for each letter, more at a comma and at the end of a sentence, and the longest he may take.
export const PACE = { letter: 14, comma: 80, stop: 170, most: 3300 };
const GAP = 122;                         // the least time between two syllables that are sounded
const STILL = 3;                         // how many are, with reduced motion

// When each letter of `text` appears, and the syllables to be heard: when, which vowel, what the mouth does
// just before it ('lips', 'tongue', 'throat' or ''), whether it is leant on, and how the voice goes at the
// end of a phrase ('down', 'up' or 'on').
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
      const before = w[g.index - 1] || '';
      syllables.push({
        at: when, i: word.index + g.index, vowel: /\d/.test(g[0]) ? 'i' : g[0][0] === 'y' ? 'i' : g[0].startsWith('oo') ? 'u' : g[0][0],
        from: /[pbmfvw]/.test(before) ? 'lips' : /[tdnslrz]/.test(before) ? 'tongue' : /[kgcqhx]/.test(before) ? 'throat' : '',
        hard: /[ptkcqbdg]/.test(before), stress: i === 0 && w.length > 3, end: '',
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

// One mouth: whatever he says next cuts short what he was saying.
export class Teller {
  // still(): no motion wanted. speak(syllables, mood, after) makes the sound and hands back what hushes it.
  constructor({ still, speak }) {
    this.still = still; this.speak = speak; this.now = null;
    const rest = () => this.finish();
    addEventListener('pointerdown', rest, true);
    addEventListener('keydown', rest, true);
  }

  // Say `text` in the element `words`, with his face on the canvas `face` at `unit` css pixels for each of its own.
  // Hands back how long it takes, in milliseconds. `told` is called once it is all there.
  tell({ text, words, face, mood = 'plain', unit, wait = 220, told = null }) {
    this.hush();
    const still = this.still(), p = plan(text), said = document.createElement('span'), rest = document.createElement('span');
    const T = this.now = { text, words, face, mood, unit, told, p, said, rest, still, start: performance.now() + (still ? 0 : wait), shown: -1, look: '', done: false, next: 0 };
    rest.className = 'unsaid';
    words.replaceChildren(said, rest);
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
    T.said.textContent = T.text.slice(0, k);
    T.rest.textContent = T.text.slice(k);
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
    if (T.quiet) T.quiet();
    this.end(T);
  }

  // Nothing more from him (in the card `el`, if one is given): the words, where they are still to be seen, are
  // left whole.
  hush(el = null) {
    const T = this.now;
    if (el && T && !el.contains(T.words)) return;
    this.now = null;
    if (!T) return;
    if (T.quiet) T.quiet();
    if (!T.done) { this.write(T, T.text.length); if (T.told) T.told(); }
  }
}
