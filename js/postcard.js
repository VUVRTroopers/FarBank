// The postcard: an invitation to a private match (invite.js), as it is seen in the game. Its sender signs it
// and sends the link; the friend who opens the link finds the same card, and sits down or doesn't.

import { WOOD, STONE, other } from './hex.js';
import { cleanName } from './netplay.js';
import { joinPage, toInvite } from './invite.js';

const $ = id => document.getElementById(id);
const NAME = { [WOOD]: 'Woodsman', [STONE]: 'Mason' }, KIND = { [WOOD]: 'wood', [STONE]: 'stone' };
const GOAL = { [WOOD]: 'bridge from bank to bank', [STONE]: 'wall from falls to falls' };
const SAYS = { 0: 'Meet me at the gorge', [WOOD]: 'Come and stop my bridge', [STONE]: 'Come and get past my wall' };   // as on the picture

export class Postcard {
  // `host` is what the card needs of the page around it (main.js).
  constructor(host) {
    this.host = host;
    this.online = host.online;
    this.inv = null;            // the invitation shown
    this.ours = false;          // is it this player's to send?
    this.due = null;            // one that was brought here, and has no answer yet
    this.acts = [];
  }

  bind() {
    this.el = $('postcard');
    ['pc-main', 'pc-second', 'pc-third'].forEach((id, k) => $(id).addEventListener('click', () => { const act = this.acts[k]; if (act) act.go($(id)); }));
    $('pc-close').addEventListener('click', () => { this.host.click(); this.away(); });
    this.el.addEventListener('cancel', e => { if (e.target === this.el) { e.preventDefault(); this.away(); } });
    this.el.addEventListener('submit', e => e.preventDefault());
    $('pc-name').addEventListener('change', () => this.sign());
    $('pc-name').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); this.sign(); $('pc-name').blur(); } });
    // the keyboard goes down again, and the page with it: it never scrolls
    $('pc-name').addEventListener('blur', () => setTimeout(() => { if (scrollX || scrollY) scrollTo(0, 0); }, 120));
  }

  get open() { return !!this.el && this.el.open; }

  // This player's own, to send. `rec`: it is out already, from another tab that may be gone.
  send(inv = this.online.invitation, rec = null) { this.rec = rec; this.lay(inv, true); }

  // A friend's, to answer. It waits here until there is an answer (`due`).
  bring(inv) { this.due = inv; }
  answer() { if (this.due) this.lay(this.due, false); }

  lay(inv, ours) {
    if (!inv) return;
    this.inv = inv; this.ours = ours;
    const img = $('pc-picture'), src = `${joinPage(inv.n, inv.hs)}card.jpg`;
    if (img.getAttribute('src') !== src) { img.classList.remove('in'); img.src = src; }
    img.alt = `A postcard from the gorge: ${SAYS[inv.hs]}.`;
    $('pc-name').value = this.online.myName;
    $('pc-name-of').textContent = ours ? 'From' : 'Your name';
    this.shown = '';
    this.refresh();
    if (this.el.open) return;
    this.el.showModal();
    this.host.lands();
    this.settle();
  }

  sign() {
    const name = cleanName($('pc-name').value);
    $('pc-name').value = name;
    if (name !== this.online.myName) this.online.setMyName(name);
  }

  close() { if (this.open) this.el.close(); }

  // Put away without an answer: a friend's card is not asked about again.
  away() {
    this.sign();
    this.done();
    this.host.put();
  }

  get link() { this.sign(); return toInvite(this.host.home(), { ...this.inv, name: this.online.myName }); }

  // What the card says and offers, by how things stand now. Called whenever that may have changed.
  refresh() {
    if (!this.inv || (this.el.open && !this.inv)) return;
    const { inv, online, host } = this, who = inv.name || 'Your friend', terms = `${inv.n}×${inv.n} · ${inv.clock ? `${inv.clock} min each` : 'no clock'} · ${inv.swap ? 'swap rule' : 'no swap rule'}`;
    let title, seat, state, acts, faint = '';
    if (this.ours) {
      title = 'Your invitation';
      seat = inv.hs ? [inv.hs, `You're the ${NAME[inv.hs]}`] : [0, 'You draw for sides'];
      state = 'Send your friend the link. Nobody else can sit down, and it stays open until you withdraw it.';
      const copy = { says: 'Copy link', go: async () => { $('pc-state').textContent = await host.copy(this.link) ? 'Copied. Paste it wherever your friend will see it.' : 'Couldn\'t copy the link.'; } }, share = { says: 'Send', icon: 'letter', go: () => host.share(this.link, `${SAYS[inv.hs]}! A game of Hex at FarBank:`) };
      acts = host.canShare() ? [share, copy] : [{ ...copy, icon: 'letter' }, null];
      acts.push(this.rec ? { says: 'Wait here', go: () => host.resume(this.rec) } : { says: 'Withdraw', go: () => host.withdraw() });
    } else {
      const at = online.status === 'ready' ? online.standing(inv) : { state: online.status === 'unavailable' ? 'offline' : 'connecting' };
      if (at.state === 'seated' || (at.state === 'saved' && !(at.own && at.rec.local.phase === 'waiting'))) { this.done(); host.back(at.rec); return; }
      if (at.state === 'mine' || at.state === 'saved') { this.done(); this.send({ ...inv, name: online.myName }, at.rec || null); return; }
      title = inv.name ? `${inv.name} invites you` : 'You\'re invited';
      seat = inv.hs ? [other(inv.hs), `You'd be the ${NAME[other(inv.hs)]}: ${GOAL[other(inv.hs)]}`] : [0, 'You draw for sides'];
      const sit = { says: 'Sit down', go: () => { this.sign(); this.done(); host.sit(inv); } }, no = { says: 'Not now', go: () => { host.click(); this.away(); } }, how = { says: 'How to play', go: () => host.rules() };
      acts = [sit, no, how];
      state = at.state === 'open' ? `${who} is here, waiting for you.`
        : at.state === 'away' ? `${who} isn't here just now. Sit down all the same: it begins when they're back.`
        : at.state === 'taken' ? 'Someone else has sat down already. You can watch them play.'
        : at.state === 'spent' ? 'That game is over. You could invite them back.'
        : at.state === 'offline' ? 'Can\'t reach the online game right now.' : 'Looking across the gorge…';
      if (at.state === 'taken') acts = [{ says: 'Watch', icon: 'eye', go: () => { this.done(); host.watch(at.table); } }, no, null];
      if (at.state === 'spent') acts = [{ says: 'To the menu', go: () => { host.click(); this.away(); } }, null, null];
      if (at.state === 'offline') acts = [{ says: 'Try again', go: () => { host.click(); online.retry(); this.refresh(); } }, no, how];
      if (at.state === 'connecting') sit.off = true;
      faint = at.state;
    }
    const key = JSON.stringify([title, seat, terms, state, acts]);
    this.acts = acts;
    if (key === this.shown) return;                    // a button is never redrawn under the finger
    this.shown = key;
    $('pc-title').textContent = title;
    $('pc-seat').innerHTML = `${seat[0] ? host.mark(KIND[seat[0]]) : host.icon('die')}<span></span>`;
    $('pc-seat').lastChild.textContent = seat[1];
    $('pc-terms').textContent = terms;
    $('pc-state').textContent = state;
    this.el.dataset.state = faint;
    ['pc-main', 'pc-second', 'pc-third'].forEach((id, k) => {
      const b = $(id), act = acts[k];
      b.hidden = !act;
      if (!act) return;
      if (act.icon) b.dataset.icon = act.icon; else delete b.dataset.icon;
      b.innerHTML = act.icon ? host.icon(act.icon) : '';
      b.append(act.says);
      b.disabled = !!act.off;
    });
    if (this.open && document.activeElement === this.el) this.settle();
  }

  // The button to press next is under the Enter key; on a touch screen there is no such key, and nothing is lit up.
  settle() {
    const b = $('pc-main');
    (b.disabled || matchMedia('(pointer: coarse)').matches ? this.el : b).focus({ preventScroll: true });
  }

  // Answered, one way or another.
  done() { this.due = null; this.close(); if (!this.ours) this.host.answered(); }
}
