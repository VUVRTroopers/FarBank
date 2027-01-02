// A sheet that hangs on two ropes, as the home menu does: Settings, the rules and a player's progress. It is let down from above
// until the ropes catch it, and hauled up again when it is closed. The ropes are its own (style.css, .hung).
//
// It is closed from the moment it starts to leave, so nothing waits for it. What is seen to go is the same
// sheet shown once more as a popover, which alone can pass in front of the home menu and take no clicks.

export const DOWN = 620, UP = 420;                       // ms, as in the style sheet's let-down and haul-up

export class Hung {
  // calm(): is the motion turned down? play(name): a sound
  constructor(el, { calm, play }) {
    this.el = el; this.calm = calm; this.play = play; this.timer = 0;
    this.page = el.querySelector('form');                // what scrolls: the sheet itself has its ropes outside it
    el.classList.add('hung');
    el.addEventListener('submit', e => { e.preventDefault(); if (e.submitter && e.submitter.value === 'close') this.up(); });      // its close button
    el.addEventListener('cancel', e => { if (e.target === el) { e.preventDefault(); this.up(); } });       // the Escape key
    el.addEventListener('close', () => { if (!el.classList.contains('leaving')) this.rest(); });       // closed by something else, at once
  }

  // `shown`: only to be looked at, for the tour.
  down({ shown = false } = {}) {
    const el = this.el;
    if (el.open) return;
    this.rest();
    el.inert = shown;
    if (shown) el.show(); else el.showModal();
    // where the page is long enough to scroll, a browser may take that for the first thing to put the focus on
    if (document.activeElement === this.page) el.querySelector('[value=close]').focus({ preventScroll: true });
    this.page.scrollTop = 0;
    if (this.calm()) return;
    this.haul();
    el.classList.add('arriving');                        // for as long as it takes only: a change of motion in Settings must not let it down again
    this.timer = setTimeout(() => this.rest(), DOWN + 60);
    this.play('let-down');
  }

  up() {
    const el = this.el, shown = el.inert;
    if (!el.open) return;
    this.rest();
    if (this.calm()) { el.close(); el.inert = false; return; }
    this.haul();
    el.classList.add('leaving');
    el.close();
    const back = document.activeElement;
    if (!shown && el.showPopover) {
      el.popover = 'manual';
      el.showPopover();
      if (back && document.activeElement !== back) back.focus({ preventScroll: true });
    }
    this.timer = setTimeout(() => { this.rest(); el.inert = false; }, UP);
    this.play('haul-up');
  }

  rest() {
    clearTimeout(this.timer);
    this.el.classList.remove('arriving', 'leaving');
    if (this.el.popover) this.el.removeAttribute('popover');         // which hides it too
  }
  haul() { this.el.style.setProperty('--haul', `${this.el.offsetTop + this.el.offsetHeight + 16}px`); }      // how far up is out of sight
}
