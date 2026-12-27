// Makes puzzles (puzzles.js) off the main thread, and judges the moves tried in them.
//   { id, ask: 'make' | 'look' | 'attempt', ... }  is answered with { id, ok, result }; what each asks for is
//   what the function of that name takes. { ask: 'cancel' } gives up the puzzle being made.
// Workers have no import map, so what it needs is loaded with this file's own version stamp (tools/stamp.mjs).
const stamp = new URL(import.meta.url).search;
const ready = (async () => {
  const { createPuzzler } = await import('./puzzles.js' + stamp);
  const judge = await import('./judge.js' + stamp).then(m => m.loadCoachJudge()).catch(() => null);
  return createPuzzler({ judge });
})();
ready.catch(err => setTimeout(() => { throw err; }));       // reaches the page, which then manages on its own

self.onmessage = async e => {
  const { id, ask, a = [] } = e.data || {};
  const P = await ready;
  if (ask === 'cancel') { P.cancel(); return; }
  try { self.postMessage({ id, ok: true, result: await P[ask](...a) }); }
  catch (err) { self.postMessage({ id, ok: false, error: String(err && err.message || err) }); }
};
