// The card for a player's progress, opened from Settings: what there is of it, and the ways of keeping it safe.
// It can go to another device, as a link or a square to scan (carry.js, qr.js), or into a file, which has every
// game as well (notebook.js). And it can be brought back, here or there: a link opened, or pasted in, or a
// file. What comes in is shown first, and only ever added to what is there.

import { markArt, paintArt, icon } from './sprites.js';
import { tierOf, describe, rankLine } from './marks.js';
import { GRADES } from './puzzles.js';
import { SIGHTS } from './notebook-words.js';
import { worthKeeping } from './notebook.js';
import { toProgress, fromProgress, brings } from './carry.js';
import { square } from './qr.js';

const $ = id => document.getElementById(id);
const INK = '#2a180d', PAPER = '#f8eed6';                  // the square's own, whatever a browser does to the page's colours
const QUIET = 4;                                           // cells left clear around it, as readers need

const seen = p => SIGHTS.filter(s => [...s.ids, ...(s.more || [])].some(id => p.sights[id] || p.book.seen[id])).length;
export const figures = p => ({ games: p.book.sum.games, stages: Object.keys(p.book.stages).length, seen: seen(p) });

export class Progress {
  // host: sheet, which lets the card down and hauls it up (hung.js); mine() gives { book, mark, sights }; take(theirs) adds to them; home(), copy(url), canShare(), share(url),
  // save(button), open(), kept(), note(), click(), sounds(name), still()
  constructor(host) { this.host = host; this.due = null; this.theirs = null; }

  bind() {
    const { host } = this;
    this.sheet = host.sheet; this.el = host.sheet.el;
    $('pg-link').addEventListener('click', async e => {
      const b = e.currentTarget, url = toProgress(host.home(), host.mine());
      host.click();
      const how = host.canShare() ? await host.share(url) : await host.copy(url) ? 'copied' : 'failed';
      if (how === 'copied') this.says('Copied. Open it on your other device.', b); else if (how === 'failed') this.says('Couldn\'t copy the link.');
      if (how === 'copied' || how === 'sent') this.kept();
    });
    $('pg-file').addEventListener('click', async e => { host.click(); if (await host.save(e.currentTarget) !== false) this.kept(); });
    $('pg-open').addEventListener('click', () => { host.click(); host.open(); });
    $('pg-add').addEventListener('click', () => this.add());
    $('pg-no').addEventListener('click', () => { host.click(); this.sheet.up(); });
    const paste = $('pg-paste');
    paste.addEventListener('input', () => {
      const t = paste.value.trim(), got = fromProgress(t);
      $('pg-wrong').hidden = true;
      if (got) { paste.value = ''; paste.blur(); this.bring(got); this.answer(); }
      else if (t.length > 11) { if (host.read(t)) paste.value = ''; else $('pg-wrong').hidden = false; }
    });
    paste.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); paste.blur(); } });       // done typing: that is not the close button's press
    this.el.addEventListener('close', () => { this.theirs = null; host.away(); });
    this.el.addEventListener('click', e => { if (e.target === this.el) this.sheet.up(); });          // beside the card
    addEventListener('resize', () => { if (this.open && !this.theirs) this.drawSquare(); });
  }

  get open() { return !!this.el && this.el.open; }

  // `wrong`: a link that should have had some in it, and hasn't, brought the player here.
  show({ wrong = false } = {}) {
    this.theirs = null;
    this.lay();
    $('pg-wrong').hidden = !wrong;
    this.sheet.down();
    this.sheet.page.scrollTop = 0;
    this.drawSquare();
  }

  // Some that came with a link. It waits here until it can be shown (`answer`).
  bring(p) { this.due = p; }
  answer() {
    if (!this.due) return false;
    this.theirs = this.due; this.due = null; this.done = false;
    this.lay();
    if (!this.el.open) { this.sheet.down(); if (this.host.still()) this.host.sounds('card'); this.el.focus(); }      // on the card itself, not its first button
    this.sheet.page.scrollTop = 0;
    return true;
  }

  add() {
    if (!this.theirs) return;
    if (this.done) { this.host.click(); this.sheet.up(); return; }
    this.host.take(this.theirs);
    this.done = true;
    this.lay();
    if (!this.host.still()) { const h = $('pg-have'); h.classList.remove('fresh'); void h.offsetWidth; h.classList.add('fresh'); }
  }

  kept() { this.host.kept(); this.foot(); }

  // ---- what it says -----------------------------------------------------------------------------------

  lay() {
    const { theirs } = this, mine = this.host.mine();
    if (!theirs) this.done = false;
    const news = !!theirs && !this.done && brings(mine, theirs), state = !theirs ? 'mine' : this.done ? 'added' : news ? 'arriving' : 'known';
    this.el.dataset.state = state;
    $('pg-title').textContent = { mine: 'Your progress', arriving: 'Add this progress?', known: 'Nothing new here', added: 'Added' }[state];
    this.have(theirs && !this.done ? theirs : mine);
    const some = worthKeeping(mine.book) || !!mine.mark;
    $('pg-have').hidden = state === 'mine' && !some;
    $('pg-send').hidden = state !== 'mine' || !some;
    $('pg-bring').hidden = state !== 'mine';
    $('pg-answer').hidden = state === 'mine';
    $('pg-paste').value = ''; $('pg-wrong').hidden = true;
    $('pg-tells').textContent = { arriving: 'It joins what is on this device. Nothing here is lost.', known: 'This device has all of it already.', added: 'It\'s all here now.', mine: some ? '' : 'Nothing to keep yet. If you\'ve played on another device, you can bring it in here.' }[state];
    $('pg-tells').hidden = !$('pg-tells').textContent;
    $('pg-add').textContent = { arriving: 'Add it here', known: 'Close', added: 'Done' }[state] || '';
    $('pg-no').hidden = state !== 'arriving';
    if (state === 'known') this.done = true;
    const share = this.host.canShare(), b = $('pg-link');
    b.dataset.icon = 'letter'; b.innerHTML = icon('letter'); b.append(share ? 'Send the link' : 'Copy the link');
    if (state === 'mine') this.foot(); else $('pg-foot').hidden = true;
  }

  // The crest, and what goes with it in numbers.
  have(p) {
    const c = $('pg-crest'), t = tierOf(p.mark), f = figures(p);
    paintArt(c, markArt(t || { level: 1, size: 0 }), 3);
    c.classList.toggle('none', !t);
    const words = t ? describe(p.mark).map(rankLine).join(', ') : 'No crest yet';
    c.title = words; c.setAttribute('aria-label', words);
    $('pg-sums').innerHTML = [['ledger', f.games, f.games === 1 ? 'game' : 'games'], ['trail', `${f.stages}<i>/${GRADES.length - 1}</i>`, 'stages'], ['paw', `${f.seen}<i>/${SIGHTS.length}</i>`, 'seen']]
      .map(([ic, n, words]) => `<li>${icon(ic)}<b>${typeof n === 'number' ? n.toLocaleString() : n}</b><span>${words}</span></li>`).join('');
  }

  foot() {
    const words = this.host.note(), el = $('pg-foot');
    el.textContent = words; el.hidden = !words;
  }

  says(words, b) {
    const el = $('pg-how');
    el.textContent = words;
    clearTimeout(this.saying);
    this.saying = setTimeout(() => { el.textContent = HOW; }, 4200);
    if (b) this.host.ticked(b);
  }

  // The square to scan, as large as fits in whole pixels.
  drawSquare() {
    const c = $('pg-square');
    if ($('pg-send').hidden) return;
    const q = square(toProgress(this.host.home(), this.host.mine()));
    c.parentElement.hidden = !q;
    if (!q) return;
    const dpr = devicePixelRatio || 1, W = q.size + 2 * QUIET, k = Math.max(1, Math.floor(c.parentElement.clientWidth * dpr / W));
    c.width = c.height = W * k;
    c.style.width = c.style.height = `${W * k / dpr}px`;
    const g = c.getContext('2d');
    g.fillStyle = PAPER; g.fillRect(0, 0, W * k, W * k);
    g.fillStyle = INK;
    for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.dark(x, y)) g.fillRect((x + QUIET) * k, (y + QUIET) * k, k, k);
  }
}
const HOW = 'Scan this with your other device, or send yourself the link. It carries your progress as it stands now.';
