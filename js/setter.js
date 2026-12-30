// Sets the puzzles: takes one from the stock (stock.js) where there is one, or asks for it to be made, in a
// worker of their own, and keeps the next one of a kind in hand, so there is hardly ever a wait. Those in hand,
// and the marks of those already played, are kept between visits.

import { createPuzzler, puzzleKey, GRADES } from './puzzles.js';
import { loadCoachJudge } from './judge.js';
import { pick } from './stock.js';

const KEY = 'farbank-puzzles', KNOWN = 400, IN_HAND = 16;
const GRADING = 2;             // goes up when the grades change what they ask for: those in hand are then made anew
const kind = (n, grade) => `${n}:${grade}`;

// A puzzle from storage, if it is whole and says what it should.
export function readPuzzle(q) {
  try {
    const { n, grade, moves, find, look } = q, S = n * n, on = c => Number.isInteger(c) && c >= 0 && c < S;
    if (![7, 9, 11, 13].includes(n) || !GRADES[grade] || !moves.every(on) || new Set(moves).size !== moves.length || !(find > 0 && find < 40)) return null;
    const cells = new Int8Array(S);
    moves.forEach((c, i) => { cells[c] = 1 + i % 2; });
    const open = c => on(c) && cells[c] === 0;
    if (!open(look.best) || !(look.line >= 0 && look.line <= 1 && look.value >= look.line) || !look.moves.length || !look.moves.every(m => open(m.move) && m.w >= 0 && m.w <= 1 && (m.reply === -1 || open(m.reply)))) return null;
    if (puzzleKey(n, cells) !== q.key) return null;
    return { ...q, toMove: 1 + moves.length % 2, toEnd: !!q.toEnd };
  } catch { return null; }
}

export class Setter {
  constructor(store = globalThis.localStorage, stock = null) {
    this.store = store;
    this.stock = stock;          // in place of the game's own stock, for testing
    this.worker = null;
    this.workerOk = typeof Worker !== 'undefined';
    this.seq = 0;
    this.asked = new Map();      // id → { ask, a, resolve, reject }
    this.making = null;          // { kind, promise }
    this.known = []; this.hand = new Map();
    try {
      const d = JSON.parse(this.store.getItem(KEY)) || {};
      this.known = (d.known || []).filter(k => typeof k === 'string').slice(-KNOWN);
      for (const q of (d.grading === GRADING && d.hand || []).map(readPuzzle)) if (q && !this.known.includes(q.key)) this.hand.set(kind(q.n, q.grade), q);
    } catch { /* nothing kept, or nowhere to keep it */ }
  }

  save() {
    while (this.hand.size > IN_HAND) this.hand.delete(this.hand.keys().next().value);
    try { this.store.setItem(KEY, JSON.stringify({ grading: GRADING, known: this.known, hand: [...this.hand.values()] })); } catch { /* full or private: do without */ }
  }

  ask(ask, ...a) {
    return new Promise((resolve, reject) => {
      const job = { id: ++this.seq, ask, a, resolve, reject };
      this.asked.set(job.id, job);
      this.send(job);
    });
  }

  send(job) {
    if (this.workerOk && !this.worker) {
      try {
        const w = new Worker(new URL('./puzzle-worker.js' + new URL(import.meta.url).search, import.meta.url), { type: 'module' });
        w.onmessage = e => { const j = this.asked.get(e.data.id); if (j) { this.asked.delete(j.id); e.data.ok ? j.resolve(e.data.result) : j.reject(new Error(e.data.error)); } };
        w.onerror = e => { e.preventDefault?.(); this.failed(); };
        w.onmessageerror = () => this.failed();
        this.worker = w;
      } catch { this.workerOk = false; }
    }
    if (this.worker) { try { this.worker.postMessage({ id: job.id, ask: job.ask, a: job.a }); return; } catch { this.failed(); return; } }
    this.here(job);
  }

  // No worker to be had: everything still waiting is done on the page, a few milliseconds at a time.
  failed() {
    try { this.worker?.terminate(); } catch { /* gone */ }
    this.worker = null; this.workerOk = false;
    for (const job of [...this.asked.values()]) this.here(job);
  }
  async here(job) {
    try {
      this.local ||= loadCoachJudge().then(judge => createPuzzler({ judge, slice: 10 }));
      job.resolve(await (await this.local)[job.ask](...job.a));
    } catch (err) { job.reject(err); }
    this.asked.delete(job.id);
  }
  cancel() {
    this.making = null;
    if (this.worker) this.worker.postMessage({ ask: 'cancel' }); else this.local?.then(P => P.cancel());
  }

  // Have a puzzle of this kind in hand soon. Only one is made at a time: the kind asked for last.
  prepare(n, grade) {
    const k = kind(n, grade);
    if (this.hand.has(k)) return Promise.resolve(this.hand.get(k));
    if (this.making && this.making.kind === k) return this.making.promise;
    if (this.making) this.cancel();
    const mine = this.making = { kind: k, promise: null };
    mine.promise = this.kept(n, grade).then(q => q || (this.making === mine ? this.ask('make', { n, grade, known: this.known }) : null)).then(q => {
      if (this.making === mine) this.making = null;
      if (q) { this.hand.set(k, q); this.save(); }
      return q;
    }, err => { if (this.making === mine) this.making = null; throw err; });
    mine.promise.catch(() => {});
    return mine.promise;
  }
  // One from the stock that hasn't come up yet, or null.
  async kept(n, grade) {
    try { const q = await pick(n, grade, this.known, this.stock); return q && readPuzzle(q); } catch { return null; }
  }
  has(n, grade) { return this.hand.has(kind(n, grade)); }

  // The puzzle to play now: it won't come up again. Null if another kind was asked for meanwhile.
  async take(n, grade) {
    const q = await this.prepare(n, grade);
    if (!q) return null;
    this.hand.delete(kind(n, grade));
    this.known = [...this.known.filter(k => k !== q.key), q.key].slice(-KNOWN);
    this.save();
    return q;
  }

  // A position in the middle of one, and one move in it (see puzzles.js).
  look(n, cells, p, grade, soon = false, drill = false) { return this.ask('look', n, Array.from(cells), p, grade, soon, drill); }
  attempt(n, cells, p, move, look, grade, drill = false) { return this.ask('attempt', n, Array.from(cells), p, move, { value: look.value, line: look.line, left: look.left }, grade, drill); }
}
