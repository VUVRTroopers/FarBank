// Takes the photos that stand in, in the notebook, for ones whose picture isn't there (they came by a progress
// link), again, after the models have changed:
//   node tools/photos/make.cjs http://localhost:8765/
// with FarBank served from this folder and Playwright installed. Writes js/photo-set.js.
const fs = require('fs'), path = require('path');

exports.take = async page => {
  await page.evaluate(() => { for (const s of ['#f-mode input[value=local]', '#f-size input[value="9"]', '#menu-start']) document.querySelector(s).click(); });
  await page.waitForFunction(() => { const a = window.__farbank.app; return a.phase === 'play' && !a.starting; }, null, { timeout: 60000 });
  return page.evaluate(async () => {
    const { app, stage: st } = window.__farbank, { STAND } = await import('/js/board.js'), { PHOTO_IDS } = await import('/js/notebook.js'), A = st.album, K = st.keeper, { wood, stone } = st.cast, out = {};
    const pass = (c, s) => { for (let t = 0; t < s; t += 0.05) { c.cameraYaw = st.yaw; c.update(0.05, false); } };
    const take = async (id, light, about) => {
      st.world.setTime(light, true); st.frame(0.016, 1);
      const img = new Image(); img.src = await A.picture(id, about); await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0);
      out[id] = c.toDataURL('image/webp', 0.9);
    };
    app.settings.light = 'x';                                     // the hour stays as it is set here
    for (let t = 0; t < 30; t += 0.05) st.frame(0.05, t);          // smoke from the fires, and so on
    wood.goHome(); wood.start('rest'); pass(wood, 2.4); await take('woodsman', 'afternoon'); wood.goHome();
    stone.goHome(); stone.glance(wood.root.position); pass(stone, 1); await take('mason', 'day'); stone.goHome();
    await take('two', 'golden');
    const visit = (things, lantern, s) => { K.place(); K.visit(things, { lantern }); for (let t = 0; t < 30 && !(K.step && K.step.time === 9 && K.t > s); t += 0.05) K.update(0.05); };
    visit([{ do: 'face', yaw: K.cameraYaw() }, { do: 'pose', pose: 'wave', time: 9 }], false, 0.6); await take('knock', 'day');
    st.world.setTime('night', true);
    visit([{ do: 'walk', path: [K.spots.front || K.spots.step], speed: 0.33 }, { do: 'face', yaw: K.outYaw() + 0.5 }, { do: 'pose', pose: 'stars', time: 9 }], true, 2);
    for (let i = 0; i < 20; i++) K.update(0.05);
    await take('dark', 'night'); K.place();
    // a wall that winds a little, for the Mason to walk home on, with the Woodsman's decks beside it
    const cells = new Int8Array(81), path = []; let c = 5;
    for (let r = 0; r < 9; r++) { path.push(r * 9 + c); if (r % 3 === 1 && c > 2) path.push(r * 9 + --c); }
    for (const i of path) cells[i] = 2; for (const i of path) if (i % 9 < 8 && !cells[i + 1]) cells[i + 1] = 1;
    st.board.sync(cells); for (let t = 0; t < 6; t += 0.05) st.frame(0.05, t);
    const k = Math.floor(path.length / 2) - 3, [a, b] = [k, k + 1].map(i => st.board.cellPos(path[i]));
    for (const i of path) st.board.waveCell(i, { instant: true });
    for (let t = 6; t < 7; t += 0.05) st.frame(0.05, t);
    await take('home', 'golden', { hero: stone, still: { at: [(a[0] + b[0]) / 2, STAND.stone, (a[2] + b[2]) / 2], yaw: Math.atan2(a[0] - b[0], a[2] - b[2]) } });
    return Object.fromEntries(PHOTO_IDS.map(id => [id, out[id]]));
  });
};
exports.write = set => {
  fs.writeFileSync(path.join(__dirname, '../../js/photo-set.js'), `// Photos for the old man's notebook that stand in for ones whose picture is missing (book.js). Taken in the game
// itself by tools/photos/make.cjs: don't edit this by hand.
export const STOCK = {
${Object.entries(set).map(([id, url]) => `  ${id}: '${url}',`).join('\n')}
};
`);
};
if (require.main === module) (async () => {
  const { chromium } = require('playwright'), browser = await chromium.launch(), page = await browser.newPage();
  await page.goto(process.argv[2] || 'http://localhost:8765/');
  await page.waitForFunction(() => window.__farbank && window.__farbank.stage && document.getElementById('menu').open, null, { timeout: 60000 });
  exports.write(await exports.take(page));
  await browser.close();
})();
