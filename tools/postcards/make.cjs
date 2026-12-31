// Makes the pages an invitation's link leads to (js/invite.js), one for each board and seat, each with its own
// picture and words for the preview a messaging app shows:
//   node tools/postcards/make.cjs http://localhost:8765/
// with FarBank served from this folder and Playwright installed. Writes join/<board>[-<seat>]/index.html and card.jpg.
const fs = require('fs'), path = require('path');

const ROOT = path.join(__dirname, '../..'), HOME = 'https://vuvrtroopers.github.io/FarBank/';
const SIZES = [7, 9, 11, 13];
// By who is asking: what the picture and the title say, and the seat that is left (as invite.js names it).
const HOSTS = {
  wood: { says: ['Come and', 'stop my bridge'], seat: 'mason', offer: 'You\'d be the Mason, raising a wall from falls to falls', alt: 'a red timber bridge reaching across the river gorge, nearly there, with a few blue stone towers in its way' },
  stone: { says: ['Come and get', 'past my wall'], seat: 'woodsman', offer: 'You\'d be the Woodsman, building a bridge from bank to bank', alt: 'a blue stone wall coming down the river gorge from the falls, with a few red timber decks trying to get past' },
  lots: { says: ['Meet me at', 'the gorge'], seat: '', offer: 'Build a bridge from bank to bank or a wall from falls to falls: you draw for sides', alt: 'red timber decks and blue stone towers starting out across the river gorge' },
};
const folder = (n, host) => `join/${n}x${n}${HOSTS[host].seat ? `-${HOSTS[host].seat}` : ''}`;

const words = (n, host) => {
  const { says, offer, alt } = HOSTS[host], dir = folder(n, host);
  const title = `${says.join(' ')}: a game of FarBank`, about = `There's a seat waiting for you at a game of Hex, ${n}×${n}. ${offer}. Open the link to sit down.`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<meta name="description" content="${about}">
<meta name="robots" content="noindex">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#140d08">
<meta property="og:type" content="website">
<meta property="og:site_name" content="FarBank">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${about}">
<meta property="og:url" content="${HOME}${dir}/">
<meta property="og:image" content="${HOME}${dir}/card.jpg">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="A postcard from FarBank: ${alt}. It says: ${says.join(' ')}.">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" sizes="32x32" href="../../brand/favicon-32.png">
<style>html, body { margin: 0; height: 100%; background: #140d08; color: #e8d6b0; font: 16px/1.5 system-ui, sans-serif } body { display: grid; place-items: center } a { color: #f0b54a } p { opacity: 0; animation: late 0.4s 2.5s forwards } @keyframes late { to { opacity: 1 } }</style>
</head>
<body>
<p><a id="on" href="../../">Open FarBank</a></p>
<script>
// On to the game, with the rest of the link. Only once this page is really being looked at: some messaging apps
// open it out of sight to make their preview, and would otherwise describe the game instead of the invitation.
var on = '../../' + (location.hash.length > 1 ? '#join=${dir.slice(5)}.' + location.hash.slice(1) : '');
document.getElementById('on').href = on;
requestAnimationFrame(function () { requestAnimationFrame(function () { location.replace(on); }); });
</script>
</body>
</html>
`;
};

// ---- the picture --------------------------------------------------------------------------------

// In the game's page: a position in which the sender is well on the way.
const setScene = ({ n, host }) => {
  const f = window.__farbank, b = f.stage.board, W = 1, S = 2, cells = new Int8Array(n * n), mid = (n - 1) / 2;
  const put = (r, c, p) => { r = Math.round(r); c = Math.round(c); if (r >= 0 && c >= 0 && r < n && c < n && !cells[r * n + c]) cells[r * n + c] = p; };
  // a run that joins up all the way: a step along, or along and back, but never along and on
  const sway = k => -Math.floor((k + 1) / 3), low = Math.round(mid + n / 6);
  const across = (from, to, r0) => { for (let c = from; c < to; c++) put(r0 + sway(c), c, W); };
  const down = (from, to, c0) => { for (let r = from; r < to; r++) put(r, c0 + sway(r), S); };
  if (host === 'wood') { across(0, Math.round(n * 0.7), low); down(1, Math.round(n * 0.62), n - 1); down(0, 2, Math.floor(mid)); put(n - 1, mid, S); put(n - 3, mid + 2, S); }
  else if (host === 'stone') { down(0, Math.round(n * 0.7), low); across(1, Math.round(n * 0.62), n - 1); across(0, 2, Math.floor(mid)); put(mid, n - 1, W); put(mid + 2, n - 3, W); }
  else { across(0, Math.ceil(n * 0.4), low); across(n - Math.floor(n * 0.24), n, low); down(0, Math.ceil(n * 0.4), low); down(n - Math.floor(n * 0.24), n, low); }
  b.sync(cells); b.setLastMove(-1);
};

// The rest is drawn round it, in the game's page as well, where its lettering and portraits are.
const drawCard = async ({ shot, n, host, says }) => {
  const { drawEmblem } = await import('/js/sprites.js'), { builderArt } = await import('/js/builder-face.js');
  const W = 1200, H = 630, u = 3, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const img = new Image(); img.src = shot; await img.decode();
  await document.fonts.load('60px "Pixelify Sans"');
  // the card, and the picture on it
  const edge = 8 * u;
  g.fillStyle = '#f4e7cb'; g.fillRect(0, 0, W, H);
  g.drawImage(img, edge, edge, W - 2 * edge, H - 2 * edge);
  g.fillStyle = 'rgba(58, 30, 12, 0.55)';
  for (const [x, y, w, h] of [[edge, edge, W - 2 * edge, u], [edge, H - edge - u, W - 2 * edge, u], [edge, edge, u, H - 2 * edge], [W - edge - u, edge, u, H - 2 * edge]]) g.fillRect(x, y, w, h);
  // shade for the words to stand on
  const shade = g.createLinearGradient(0, H - 300, 0, H - edge); shade.addColorStop(0, 'rgba(20, 10, 4, 0)'); shade.addColorStop(1, 'rgba(20, 10, 4, 0.72)');
  g.fillStyle = shade; g.fillRect(edge + u, H - 300, W - 2 * (edge + u), 300 - edge - u);
  // who is asking
  const who = host === 'lots' ? ['wood', 'stone'] : [host], cell = 7, fw = 24 * cell;
  let x = edge + 30;
  for (const w of who) {
    const art = builderArt(w, { mouth: 'smile', eyes: w === 'wood' && who.length > 1 ? 'right' : who.length > 1 ? 'left' : 'rest' }), y = H - edge - 30 - fw;
    g.fillStyle = '#2a1509'; g.fillRect(x - 9, y - 9, fw + 18, fw + 18);
    g.fillStyle = w === 'wood' ? '#e0a184' : '#87a9cc'; g.fillRect(x - 3, y - 3, fw + 6, fw + 6);
    art.px.forEach((k, i) => { if (k) { g.fillStyle = k; g.fillRect(x + i % 24 * cell, y + Math.floor(i / 24) * cell, cell, cell); } });
    x += fw + 30;
  }
  // and what they say
  const size = 84; g.font = `700 ${size}px "Pixelify Sans"`; g.textBaseline = 'alphabetic'; g.lineJoin = 'miter';
  says.forEach((line, k) => {
    const y = H - edge - 44 - (says.length - 1 - k) * 82, at = x + 4;
    g.fillStyle = '#1c0d05';
    for (const [dx, dy] of [[-6, 0], [6, 0], [0, -6], [0, 6], [-6, -6], [6, -6], [-6, 6], [6, 6], [0, 12], [6, 12], [-6, 12]]) g.fillText(line, at + dx, y + dy);
    g.fillStyle = '#fbeecb'; g.fillText(line, at, y);
  });
  // the stamp, with its perforations, and the postmark across it
  const sw = 40 * u, sh = 48 * u, sx = W - edge - 36 - sw, sy = edge + 33, ink = host === 'wood' ? '#2f5f9e' : host === 'stone' ? '#b23a2b' : '#4c7a3f';
  g.fillStyle = 'rgba(20, 10, 4, 0.45)'; g.fillRect(sx + 6, sy + 9, sw, sh);
  g.fillStyle = '#fdf5df'; g.fillRect(sx, sy, sw, sh);
  const bite = (bx, by) => g.drawImage(img, bx - edge, by - edge, 2 * u, 2 * u, bx, by, 2 * u, 2 * u);
  for (let k = 0; k < sw / (4 * u); k++) { bite(sx + (4 * k + 1) * u, sy - u); bite(sx + (4 * k + 1) * u, sy + sh - u); }
  for (let k = 0; k < sh / (4 * u); k++) { bite(sx - u, sy + (4 * k + 1) * u); bite(sx + sw - u, sy + (4 * k + 1) * u); }
  g.fillStyle = ink; g.fillRect(sx + 4 * u, sy + 4 * u, sw - 8 * u, sh - 8 * u);
  const em = drawEmblem(document.createElement('canvas')), es = Math.floor((sw - 12 * u) / em.width);
  g.drawImage(em, sx + (sw - em.width * es) / 2, sy + 8 * u, em.width * es, em.height * es);
  g.fillStyle = '#fdf5df'; g.font = `700 ${n > 9 ? 33 : 42}px "Pixelify Sans"`; g.textAlign = 'center'; g.fillText(`${n}×${n}`, sx + sw / 2, sy + sh - 8 * u);
  // rings and waves, a block at a time: dark on the stamp, pale where they run on over the picture
  const px = sx - 40, py = sy + 54, R = 26, mark = (x, y) => { const on = x >= sx && x < sx + sw && y >= sy && y < sy + sh; g.fillStyle = on ? 'rgba(28, 16, 10, 0.7)' : 'rgba(253, 245, 223, 0.86)'; g.fillRect(x, y, u, u); };
  for (let y = -R - 1; y <= R + 1; y++) for (let q = -R - 1; q <= R + 1; q++) { const d = Math.hypot(q, y); if (Math.abs(d - R) < 0.6 || Math.abs(d - R + 5) < 0.55) mark(px + q * u, py + y * u); }
  g.fillStyle = 'rgba(253, 245, 223, 0.92)'; g.font = '700 30px "Pixelify Sans"'; g.fillText('FAR', px, py - 3); g.fillText('BANK', px, py + 25);
  for (let k = 0; k < 4; k++) for (let q = 0; q < 58; q++) if (px + (R + 3 + q) * u < W - edge - u) mark(px + (R + 3 + q) * u, py + (k * 7 - 11 + Math.round(1.6 * Math.sin(q / 3.2))) * u);
  g.textAlign = 'start';
  return c.toDataURL('image/jpeg', 0.86);
};

exports.make = async (page, { sizes = SIZES, hosts = Object.keys(HOSTS), log = console.log } = {}) => {
  await page.setViewportSize({ width: 1152, height: 582 });
  await page.addStyleTag({ content: '#hud, #menu, #menu-hang, #toast, .zoom-tools, dialog::backdrop { visibility: hidden !important; animation: none !important } body > *:not(#view):not(canvas) { visibility: hidden !important }' });
  for (const n of sizes) {
    await page.evaluate(n => { const f = window.__farbank; document.querySelector('#f-mode input[value=local]').click(); document.querySelector(`#f-size input[value="${n}"]`).click(); document.querySelector('#menu-start').click(); }, n);
    await page.waitForFunction(n => { const a = window.__farbank.app; return a.phase === 'play' && !a.starting && a.game.n === n; }, n, { timeout: 60000 });
    for (const host of hosts) {
      await page.evaluate(setScene, { n, host });
      await page.evaluate(() => { const s = window.__farbank.stage; s.fit(innerWidth, innerHeight, 1, { top: 26, bottom: 128, left: 20, right: 20 }, false); });
      await page.evaluate(() => { const f = window.__farbank; f.app.settings.light = 'day'; f.stage.world.setTime('day', true); });
      await page.waitForTimeout(1500);
      const shot = `data:image/png;base64,${(await page.screenshot()).toString('base64')}`;
      const card = await page.evaluate(drawCard, { shot, n, host, says: HOSTS[host].says });
      const dir = path.join(ROOT, folder(n, host));
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'card.jpg'), Buffer.from(card.split(',')[1], 'base64'));
      fs.writeFileSync(path.join(dir, 'index.html'), words(n, host));
      log(folder(n, host), fs.statSync(path.join(dir, 'card.jpg')).size);
    }
    await page.evaluate(() => { document.getElementById('btn-menu').click(); });
    await page.waitForTimeout(600);
  }
};
Object.assign(exports, { words, folder, HOSTS, SIZES });

if (require.main === module) (async () => {
  const { chromium } = require('playwright'), browser = await chromium.launch(), page = await browser.newPage();
  await page.goto(process.argv[2] || 'http://localhost:8765/');
  await page.waitForFunction(() => window.__farbank && window.__farbank.stage && document.getElementById('menu').open, null, { timeout: 60000 });
  await exports.make(page);
  await browser.close();
})();
