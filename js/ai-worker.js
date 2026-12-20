// Runs the CPU's search off the main thread so the scene keeps animating while it thinks.
// Workers have no import map, so the search is loaded with this file's own version stamp (see
// tools/stamp.mjs). If it can't be loaded, the error reaches the page, which then searches on its own.
const ai = import('./ai.js' + new URL(import.meta.url).search);
ai.catch(err => setTimeout(() => { throw err; }));

let searcher = null, size = 0;

self.onmessage = async e => {
  const { id, n, cells, toMove, level, swapAllowed, swapRule } = e.data || {};
  const { createSearcher } = await ai;
  try {
    if (!searcher || size !== n) { searcher = createSearcher(n); size = n; }
    const result = searcher.choose({ cells: Int8Array.from(cells), toMove, level, swapAllowed, swapRule });
    self.postMessage({ id, ok: true, result });
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.message || err) });
  }
};
