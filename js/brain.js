// The CPU's thinking, kept off the main thread. A module worker runs the search; if workers are not
// available, the same search runs on the main thread in short slices between frames.

import { createSearcher, asksJudge } from './ai.js';
import { loadJudge } from './judge.js';

export class Brain {
  constructor() {
    this.seq = 0;
    this.current = null;        // { id, resolve, reject, cancelled }
    this.local = new Map();     // board size → main-thread searcher (fallback)
    this.useWorker = typeof Worker !== 'undefined';
    this.spawn();
  }

  spawn() {
    this.worker = null;
    if (!this.useWorker) return;
    try {
      // the worker gets this file's version stamp, and passes it on to what it loads (see tools/stamp.mjs)
      const w = new Worker(new URL('./ai-worker.js' + new URL(import.meta.url).search, import.meta.url), { type: 'module' });
      w.onmessage = e => this.onMessage(e.data);
      w.onerror = e => { e.preventDefault?.(); this.workerFailed(); };
      w.onmessageerror = () => this.workerFailed();
      this.worker = w;
    } catch {
      this.useWorker = false;
    }
  }

  // The worker could not start (or died): fall back to the main thread for good.
  workerFailed() {
    if (this.worker) { try { this.worker.terminate(); } catch { /* already gone */ } }
    this.worker = null;
    this.useWorker = false;
    const job = this.current;
    if (job && !job.cancelled && !job.local) this.runLocal(job);
  }

  onMessage(msg) {
    const job = this.current;
    if (!job || !msg || msg.id !== job.id) return;
    this.current = null;
    if (msg.ok) job.resolve(msg.result);
    else job.reject(new Error(msg.error || 'search failed'));
  }

  // Ask for a move. Resolves with { move: cell | 'swap', reason, winrate, ... }.
  think({ n, cells, toMove, level, swapAllowed, swapRule }) {
    this.cancel();
    return new Promise((resolve, reject) => {
      const job = { id: ++this.seq, resolve, reject, cancelled: false, local: false, request: { n, cells: Array.from(cells), toMove, level, swapAllowed, swapRule } };
      this.current = job;
      if (this.worker) {
        try { this.worker.postMessage({ id: job.id, ...job.request }); return; } catch { this.workerFailed(); return; }
      }
      this.runLocal(job);
    });
  }

  async runLocal(job) {
    job.local = true;
    const { n, cells, toMove, level, swapAllowed, swapRule } = job.request;
    const judge = asksJudge(level, n) ? await loadJudge() : null;
    if (job.cancelled) return;
    let searcher = this.local.get(n);
    if (!searcher) { searcher = createSearcher(n); this.local.set(n, searcher); }
    let search;
    try { search = searcher.start({ cells: Int8Array.from(cells), toMove, level, swapAllowed, swapRule, judge }); }
    catch (err) { this.current = null; job.reject(err); return; }
    const step = () => {
      if (job.cancelled) return;
      try { search.run(14); } catch (err) { this.current = null; job.reject(err); return; }
      if (search.done) { if (this.current === job) this.current = null; job.resolve(search.result); return; }
      setTimeout(step, 0);
    };
    setTimeout(step, 0);
  }

  // Drop the request in flight: its promise rejects with err.cancelled, and a busy worker is replaced
  // so the next request does not queue behind a long search.
  cancel() {
    const job = this.current;
    if (!job) return;
    job.cancelled = true;
    this.current = null;
    if (this.worker && !job.local) {
      try { this.worker.terminate(); } catch { /* ignore */ }
      this.spawn();
    }
    const err = new Error('cancelled');
    err.cancelled = true;
    job.reject(err);
  }

  get busy() { return !!this.current; }
}
