// Time running out: how pressed a player is, and the moments worth telling them of. A warning is a word at
// one minute, a firmer one at thirty seconds, then every second of the last ten.

// 0: plenty, 1: under a minute, 2: under thirty seconds, 3: the last ten. Goes by the seconds as shown.
export const seconds = ms => Math.max(0, Math.ceil(ms / 1000));
export const urgency = ms => { const s = seconds(ms); return s <= 10 ? 3 : s <= 30 ? 2 : s <= 60 ? 1 : 0; };

export class Hurry {
  constructor() { this.reset(); }

  reset() { this.last = {}; }              // a new game, or one picked up again

  // Player p, whose clock is running, has `ms` left: what to tell them now, if anything. A game picked up
  // with little time left does not repeat a warning already given.
  tell(p, ms) {
    const s = seconds(ms), was = this.last[p];
    if (s === was) return null;
    this.last[p] = s;
    if (s <= 0) return null;
    if (s <= 10) return { kind: 'second', s };
    if (was === undefined || urgency(ms) <= urgency(was * 1000)) return null;
    return { kind: s <= 30 ? 'half' : 'minute', s };
  }
}
