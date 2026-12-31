// Draws the notebook's pictures again, after the models have changed (see draw.js):
//   node tools/sketches/make.cjs http://localhost:8765/
// with FarBank served from this folder and Playwright installed. Writes js/sketch-set.js.
const fs = require('fs'), path = require('path');

exports.draw = async page => {
  await page.evaluate(() => { document.querySelector('#f-mode input[value=local]').click(); document.querySelector('#f-size input[value="9"]').click(); document.querySelector('#menu-start').click(); });
  await page.waitForFunction(() => { const a = window.__farbank.app; return a.phase === 'play' && !a.starting; }, null, { timeout: 60000 });
  return page.evaluate(async () => (await import(`/tools/sketches/draw.js?${Date.now()}`)).drawAll());
};
exports.write = ({ url, names, cols, W, H }) => {
  fs.writeFileSync(path.join(__dirname, '../../js/sketch-set.js'), `// The drawings in the old man's notebook, ${W} × ${H} pixels each, ${cols} to a row. Made by tools/sketches/make.cjs from
// the game's own models: don't edit this by hand.
export const SKETCH = { w: ${W}, h: ${H}, cols: ${cols}, names: ${JSON.stringify(names).replace(/"/g, "'").replace(/,/g, ', ')} };
export const SHEET = '${url}';
`);
};
if (require.main === module) (async () => {
  const { chromium } = require('playwright'), browser = await chromium.launch(), page = await browser.newPage();
  await page.goto(process.argv[2] || 'http://localhost:8765/');
  await page.waitForFunction(() => window.__farbank && window.__farbank.stage && document.getElementById('menu').open, null, { timeout: 60000 });
  const set = await exports.draw(page);
  if (set.faults.length) console.log(set.faults.join('\n')); else exports.write(set);
  await browser.close();
})();
