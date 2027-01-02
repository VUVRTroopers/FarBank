// Another player's card: a tap on a name, in the lobby or in a game, shows their crest and what it was won for, and
// whether to show the name. A hidden one goes by what they build, here and everywhere else. They aren't told.

import { markArt, paintArt } from './sprites.js';
import { readMark, tierOf, describe, rankLine } from './marks.js';

const $ = id => document.getElementById(id);
const SAYS = { rude: 'This name may be rude, so it\'s hidden.', you: 'You hid this name.' };

export class NameCard {
  // host: online, stands(p) gives what the one building p goes by with no name, click()
  constructor(host) { this.host = host; this.at = null; }

  bind() {
    this.el = $('namecard');
    $('nc-hide').addEventListener('click', () => {
      const { online } = this.host, { by } = this.at;
      this.host.click();
      online.setHidden(by, !online.hides(by));
      this.lay();
    });
    this.el.addEventListener('click', e => { if (e.target === this.el) this.el.close(); });          // beside the card
  }

  get open() { return !!this.el && this.el.open; }

  // Player `by`, who builds p and has crest `mark`.
  show(by, p, mark) {
    this.at = { by, p, mark: readMark(mark) };
    this.lay();
    if (!this.el.open) { this.el.showModal(); this.el.focus(); }
  }

  lay() {
    const { online } = this.host, { by, p, mark } = this.at, hidden = online.hides(by), t = tierOf(mark), c = $('nc-crest');
    $('nc-name').textContent = online.nameOf(by) || this.host.stands(p);
    $('nc-says').textContent = SAYS[hidden] || ''; $('nc-says').hidden = !hidden;
    c.hidden = !t;
    if (t) paintArt(c, markArt(t), 3);
    $('nc-wins').innerHTML = t ? describe(mark).map(d => `<li>${rankLine(d)}</li>`).join('') : '<li>No crest yet</li>';
    $('nc-hide').textContent = hidden ? 'Show this name' : 'Hide this name';
  }
}
