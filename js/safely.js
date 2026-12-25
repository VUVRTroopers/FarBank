// The gorge's life is there for show: the birds, the moss, the keeper, the sounds. Whatever trips in it,
// the game goes on: the move is finished, the computer is asked for its answer, the picture keeps moving.
// So whatever the game calls that is only for show, it calls through here.

export const stumbles = [];              // what has tripped so far (each kind once), for the console and the tests

export function stumbled(what, err) {
  const line = `${what}: ${err && err.message || err}`;
  if (stumbles.includes(line) || stumbles.length > 40) return;
  stumbles.push(line);
  console.error(`FarBank carried on without something that is only for show. ${what}:`, err);
}

// Run `fn`; if it trips, say so in the console and hand back `otherwise`.
export function safely(what, fn, otherwise) {
  try { return fn(); } catch (err) { stumbled(what, err); return otherwise; }
}

const MOST = 4;

// Something for show that moves every frame. If a step trips, `tidy` puts it back in order and it goes on;
// if that keeps happening, it rests until the next board.
export class ForShow {
  constructor(what, tidy) { this.what = what; this.tidy = tidy; this.trips = 0; }

  fresh() { this.trips = 0; }

  step(fn) {
    if (this.trips >= MOST) return;
    try { fn(); } catch (err) {
      this.trips++;
      stumbled(this.what, err);
      safely(`${this.what}, tidying up`, this.tidy);
    }
  }
}
