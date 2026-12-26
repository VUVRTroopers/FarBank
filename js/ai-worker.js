// Runs the CPU's search off the main thread so the scene keeps animating while it thinks.
// Workers have no import map, so the search is loaded with this file's own version stamp (see
// tools/stamp.mjs). If it can't be loaded, the error reaches the page, which then searches on its own.
//
// Two kinds of request:
//   { id, n, cells, toMove, level, ... }          a move to play: searched in one go
//   { id, type: 'study', n, cells, toMove, level } the coach's study of a position: searched in short
//     slices, so it can report how it is going ({ id, progress }) and be cut short ({ type: 'stop', id })
//     or replaced by the next study. A stopped study still answers, with what it has found.
const stamp = new URL(import.meta.url).search;
const ai = import('./ai.js' + stamp);
ai.catch(err => setTimeout(() => { throw err; }));
// The judge is only fetched when a search will ask it; without it (null) the search manages on its own.
// The coach's studies have a judge of their own.
const fetchJudge = coach => import('./judge.js' + stamp).then(m => (coach ? m.loadCoachJudge() : m.loadJudge()), () => null);

let searcher = null, size = 0;
let study = null;   // { id, job, timer, told }
let dropped = 0;    // the last study told to stop, in case it has yet to start

function searcherFor(createSearcher, n) {
  if (!searcher || size !== n) { searcher = createSearcher(n); size = n; }
  return searcher;
}

function endStudy(s) {
  clearTimeout(s.timer);
  if (study === s) study = null;
  self.postMessage({ id: s.id, ok: true, result: s.job.result });
}

self.onmessage = async e => {
  const d = e.data || {};
  if (d.type === 'stop') {
    if (study && study.id === d.id) { study.job.stop(); endStudy(study); } else dropped = d.id;
    return;
  }
  const { createSearcher, asksJudge } = await ai;
  const judge = asksJudge(d.level, d.n) ? await fetchJudge(d.type === 'study') : null;
  if (d.type === 'study') {
    if (study) { clearTimeout(study.timer); self.postMessage({ id: study.id, ok: false, error: 'replaced', replaced: true }); study = null; }
    let job;
    try { job = searcherFor(createSearcher, d.n).start({ cells: Int8Array.from(d.cells), toMove: d.toMove, level: d.level, study: true, judge }); }
    catch (err) { self.postMessage({ id: d.id, ok: false, error: String(err && err.message || err) }); return; }
    const s = { id: d.id, job, timer: 0, told: performance.now() };
    study = s;
    if (dropped === d.id) job.stop();
    const step = () => {
      if (study !== s) return;
      try { job.run(40); } catch (err) { study = null; self.postMessage({ id: s.id, ok: false, error: String(err && err.message || err) }); return; }
      if (job.done) { endStudy(s); return; }
      const t = performance.now();
      if (t - s.told > 350) { s.told = t; self.postMessage({ id: s.id, progress: job.summary() }); }
      s.timer = setTimeout(step, 0);
    };
    step();
    return;
  }
  const { id, n, cells, toMove, level, swapAllowed, swapRule } = d;
  try {
    const result = searcherFor(createSearcher, n).choose({ cells: Int8Array.from(cells), toMove, level, swapAllowed, swapRule, judge });
    self.postMessage({ id, ok: true, result });
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.message || err) });
  }
};
