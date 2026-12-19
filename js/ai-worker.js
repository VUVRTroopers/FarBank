// Runs the CPU's search off the main thread so the scene keeps animating while it thinks.
import { createSearcher } from './ai.js';

let searcher = null, size = 0;

self.onmessage = e => {
  const { id, n, cells, toMove, level, swapAllowed, swapRule } = e.data || {};
  try {
    if (!searcher || size !== n) { searcher = createSearcher(n); size = n; }
    const result = searcher.choose({ cells: Int8Array.from(cells), toMove, level, swapAllowed, swapRule });
    self.postMessage({ id, ok: true, result });
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.message || err) });
  }
};
