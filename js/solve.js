// A puzzle being solved: which moves have been found, how each one tried measures up, and what comes back.
// It keeps no board of its own: main.js plays the moves, and asks here what became of them.

import { measure, still, GRADES } from './puzzles.js';
import { createReader } from './ahead.js';

const keyOf = cells => cells.join('');

export class Solve {
  constructor(puzzle, setter) {
    this.q = puzzle; this.setter = setter;
    this.marks = [];             // for each move found: 'best', 'strong', 'late' (after a miss or a nudge) or 'shown'
    this.trouble = '';           // with the move being looked for: '', 'missed', 'nudged' or 'shown'
    this.busy = false;           // a move of the player's is being judged or answered
    this.left = puzzle.find;     // moves still to find
    this.looks = new Map();      // cells → a promise of the look at them
    this.looks.set(keyOf(this.start()), Promise.resolve(puzzle.look));
  }

  // The board as the puzzle opens.
  start() {
    const cells = new Int8Array(this.q.n * this.q.n);
    this.q.moves.forEach((c, i) => { cells[c] = 1 + i % 2; });
    return cells;
  }

  get clean() { return this.marks.every(m => m === 'best' || m === 'strong'); }
  // The next stage up the trail, for one solved cleanly; null at the Summit, where there is none.
  get harder() { return this.clean && GRADES[this.q.grade + 1] || null; }
  get done() { return !this.q.toEnd && this.left <= 0; }        // one played to the end is done when the game is won

  // Once nothing can stop the player's chain there is nothing left to find, where the puzzle was all about getting
  // there: the cells that finish it, to be played by both sides in turn. null while there is more to do.
  home(cells) {
    const { n, grade, toMove } = this.q, way = GRADES[grade].deep ? (this.reader ||= createReader(n)).home(cells, toMove) : null;
    if (way) this.left = 0;                      // now and then it is there a move sooner than could be proved
    return way;
  }

  // The look at a position with the player to move. `soon`: not needed yet, but it will be.
  at(cells, soon = false) {
    const k = keyOf(cells), { n, toMove, grade, drill } = this.q;
    if (!this.looks.has(k)) {
      const p = this.setter.look(n, cells, toMove, grade, soon, drill);
      this.looks.set(k, p);
      p.catch(() => this.looks.delete(k));
    }
    return this.looks.get(k);
  }

  // The player is thinking about this position. How far there is to go is known once it has been looked at,
  // and meanwhile the position after the strongest move and its answer is looked at too: that is where they
  // will most likely be next.
  async ponder(cells) {
    const look = await this.at(cells);
    if (this.q.toEnd) this.left = look.left || Math.max(1, this.left);
    const m = look.moves.find(x => x.move === look.best);
    if (this.left > 1 && m && m.reply >= 0) {
      const next = Int8Array.from(cells);
      next[m.move] = this.q.toMove; next[m.reply] = 3 - this.q.toMove;
      this.at(next, true).catch(() => {});
    }
    return look;
  }

  // The player has built on `move`: { verdict: 'best' | 'strong' | 'weak', reply, best, tells, still }. `tells`:
  // the reply is one of the very moves to find, so showing it would give the puzzle away. `still`: a weak move
  // that wins as well, only later.
  async judge(cells, move) {
    const { n, toMove } = this.q, look = await this.at(cells);
    let m = look.moves.find(x => x.move === move);
    if (!m) { m = await this.setter.attempt(n, cells, toMove, move, look, this.q.grade, this.q.drill); look.moves.push(m); }
    const tells = look.moves.some(x => x.move === m.reply && measure(x.w, look) !== 'weak');
    return { verdict: measure(m.w, look), reply: m.reply, best: look.best, tells, still: still(m.w, look) };
  }

  found(verdict) {
    const mark = this.trouble === 'shown' ? 'shown' : this.trouble ? 'late' : verdict;
    this.marks.push(mark);
    this.trouble = '';
    this.left--;
    return mark;
  }
  missed() { if (this.trouble !== 'shown') this.trouble = 'missed'; }

  // Where to look, without giving it away: the strongest move among a few that aren't.
  async nudge(cells, k = 4) {
    const look = await this.at(cells), picks = [look.best];
    if (this.trouble !== 'shown') this.trouble = this.trouble || 'nudged';
    const weak = look.moves.filter(m => m.move !== look.best && measure(m.w, look) === 'weak').map(m => m.move);
    // too few of those (a win that only one move keeps, say): cells close by
    const { n } = this.q, off = c => { const dr = Math.floor(c / n) - Math.floor(look.best / n), dc = c % n - look.best % n; return Math.max(Math.abs(dr), Math.abs(dc), Math.abs(dr + dc)); };
    const near = Array.from(cells, (v, c) => c).filter(c => cells[c] === 0 && !look.moves.some(m => m.move === c)).sort((a, b) => off(a) - off(b) || a % 5 - b % 5);
    for (const c of [...weak, ...near]) if (picks.length < k) picks.push(c);
    return picks.sort((a, b) => a - b);
  }
}
