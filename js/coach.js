// The coach: a second search, in a worker of its own, that studies the player's position while they
// think, so it can tell them how a move changed their chances, show where the strong moves are and
// give hints at full strength. It never plays: the computer opponent keeps its own worker (brain.js),
// so the coach never slows it down.
//
// A study of a position reports, for the side to move: `value`, their chance of winning with best play;
// `best`, the move the search likes most; and `moves`, every move it looked at with the attention it got
// (n) and the chance it leaves (w), best first. Studies fill in as they run (progress), can be cut short
// and are remembered for a while, so going back to a position (a take-back) finds its study ready.

import { createSearcher, asksJudge } from './ai.js';
import { loadCoachJudge } from './judge.js';

const KEEP = 48;              // studies remembered
const ENOUGH = 24000;         // iterations a study needs before a move is judged by it
const TRUSTED = 900;          // visits a move needs in a study before its own figure is trusted

export const positionKey = ({ n, cells, toMove }) => `${n}:${toMove}:${Array.from(cells).join('')}`;

class Study {
  constructor(id, key, level) {
    this.id = id; this.key = key; this.level = level;
    this.latest = null;        // the newest progress report, or the result once done
    this.done = false;
    this.listeners = new Set();
    this.promise = new Promise((resolve, reject) => { this.resolve = resolve; this.reject = reject; });
    this.promise.catch(() => {});
  }
  get iterations() { return this.latest ? this.latest.iterations : 0; }
  onProgress(fn) { this.listeners.add(fn); if (this.latest) fn(this.latest, this); return () => this.listeners.delete(fn); }
  tell(summary) { this.latest = summary; for (const fn of this.listeners) fn(summary, this); }
}

export class Coach {
  constructor() {
    this.seq = 0;
    this.worker = null;
    this.workerOk = typeof Worker !== 'undefined';
    this.studies = new Map();    // id → running study
    this.current = null;         // the study the worker is busy with
    this.cache = new Map();      // position key → finished study result (newest last)
    this.local = new Map();      // board size → main-thread searcher, if there is no worker
  }

  ensureWorker() {
    if (this.worker || !this.workerOk) return this.worker;
    try {
      // the same worker file as the computer player's, with this file's version stamp (see tools/stamp.mjs)
      const w = new Worker(new URL('./ai-worker.js' + new URL(import.meta.url).search, import.meta.url), { type: 'module' });
      w.onmessage = e => this.onMessage(e.data);
      w.onerror = e => { e.preventDefault?.(); this.workerFailed(); };
      w.onmessageerror = () => this.workerFailed();
      this.worker = w;
    } catch { this.workerOk = false; }
    return this.worker;
  }

  workerFailed() {
    if (this.worker) { try { this.worker.terminate(); } catch { /* gone */ } }
    this.worker = null; this.workerOk = false;
    const s = this.current;
    if (s && !s.done) this.runLocal(s);
  }

  onMessage(msg) {
    const s = msg && this.studies.get(msg.id);
    if (!s) return;
    if (msg.progress) { s.tell(msg.progress); return; }
    this.finish(s, msg.ok ? msg.result : null, msg.ok ? null : msg);
  }

  finish(s, result, err) {
    if (s.done) return;
    s.done = true;
    this.studies.delete(s.id);
    if (this.current === s) this.current = null;
    if (!result) { const e = new Error(err && err.error || 'study failed'); e.cancelled = !!(err && err.replaced); s.reject(e); return; }
    s.tell(result);
    if (result.iterations >= ENOUGH || result.reason === 'win') this.remember(s.key, result);
    s.resolve(result);
  }

  remember(key, result) {
    const had = this.cache.get(key);
    if (had && had.iterations > result.iterations) return;
    this.cache.delete(key);
    this.cache.set(key, result);
    while (this.cache.size > KEEP) this.cache.delete(this.cache.keys().next().value);
  }

  known(pos) { return this.cache.get(positionKey(pos)) || null; }

  // Study a position (pos: { n, cells, toMove }). Returns a Study: watch it with onProgress, wait for
  // its promise, cut it short with stop(). Asking again for the position being studied returns the same
  // study; a position studied before comes back at once.
  study(pos, level = 'coach') {
    const key = positionKey(pos);
    const cur = this.current;
    if (cur && !cur.done && cur.key === key) return cur;
    const known = this.cache.get(key);
    if (known && (level !== 'coach' || known.iterations >= 150000 || known.reason === 'win')) {
      const s = new Study(-1, key, level);
      s.done = true; s.tell(known); s.resolve(known);
      return s;
    }
    if (cur && !cur.done) this.drop(cur);
    const s = new Study(++this.seq, key, level);
    this.studies.set(s.id, s);
    this.current = s;
    s.request = { type: 'study', id: s.id, n: pos.n, cells: Array.from(pos.cells), toMove: pos.toMove, level };
    const w = this.ensureWorker();
    if (w) { try { w.postMessage(s.request); } catch { this.workerFailed(); } }
    else this.runLocal(s);
    return s;
  }

  // Cut a study short: it still resolves, with what it has found so far.
  stop(s) {
    if (!s || s.done) return s ? s.promise : null;
    if (s.local) s.local.stop = true;
    else if (this.worker) this.worker.postMessage({ type: 'stop', id: s.id });
    return s.promise;
  }

  // Forget a study nobody needs any more (a new game, a page being left).
  drop(s) {
    if (!s || s.done) return;
    if (s.local) s.local.cancel = true;
    else if (this.worker) this.worker.postMessage({ type: 'stop', id: s.id });
    this.finish(s, null, { error: 'replaced', replaced: true });
  }

  cancel() { if (this.current) this.drop(this.current); }

  // Without a worker the study runs here, a few milliseconds at a time.
  async runLocal(s) {
    const { n, cells, toMove, level } = s.request, ctl = s.local = { stop: false, cancel: false };
    const judge = asksJudge(level, n) ? await loadCoachJudge() : null;
    if (ctl.cancel || s.done) return;
    let searcher = this.local.get(n);
    if (!searcher) { searcher = createSearcher(n); this.local.set(n, searcher); }
    let job;
    try { job = searcher.start({ cells: Int8Array.from(cells), toMove, level, study: true, judge }); }
    catch (err) { this.finish(s, null, { error: String(err) }); return; }
    let told = 0;
    const step = () => {
      if (ctl.cancel || s.done) return;
      if (ctl.stop) job.stop(); else job.run(10);
      if (job.done) { this.finish(s, job.result); return; }
      const t = performance.now();
      if (t - told > 350) { told = t; s.tell(job.summary()); }
      setTimeout(step, 0);
    };
    setTimeout(step, 0);
  }

  // A study good enough to judge by: wait until it has looked long enough, then cut it short.
  async settle(s) {
    if (s.done) return s.promise;
    if (s.iterations < ENOUGH) {
      await new Promise(res => {
        const off = s.onProgress(sum => { if (sum.iterations >= ENOUGH) { off(); res(); } });
        s.promise.then(() => { off(); res(); }, () => { off(); res(); });
      });
    }
    return this.stop(s);
  }

  // How a move changed the mover's chances. `before` is the position the move was made in (its study
  // may already be running), `after` the position it left. Resolves with
  // { before, after, drop, best, bestW, move, study }: chances for the side that moved, 0..1.
  async judge(before, move, after) {
    let s = this.current && this.current.key === positionKey(before) ? this.current : this.study(before, 'judge');
    const r = await this.settle(s);
    const v0 = r.value, entry = r.moves.find(m => m.move === move);
    let v1;
    if (move === r.best && entry) v1 = Math.max(entry.w, v0 - 0.04);
    else if (entry && entry.n >= Math.max(TRUSTED, 0.02 * (r.visits || 0))) v1 = entry.w;
    else {
      const known = this.known(after);
      const ra = known || await this.study(after, 'judge').promise;
      v1 = 1 - ra.value;
    }
    const bestEntry = r.moves.find(m => m.move === r.best);
    return { before: v0, after: v1, drop: v0 - v1, best: r.best, bestW: bestEntry ? bestEntry.w : v0, move, study: r };
  }

  // A quick look at a whole game, one position at a time: the chances of the side to move in each.
  // positions: [{ n, cells, toMove }]. onStep(i, value) is told as each one is done.
  async goOver(positions, onStep, isCancelled = () => false) {
    const values = [];
    for (let i = 0; i < positions.length; i++) {
      if (isCancelled()) return null;
      const known = this.known(positions[i]);
      let r;
      try { r = known || await this.study(positions[i], 'review').promise; } catch (err) { if (err && err.cancelled) return null; throw err; }
      values.push(r);
      onStep && onStep(i, r);
    }
    return values;
  }
}
