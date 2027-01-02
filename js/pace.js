// How often the picture is redrawn. A screen may ask for 120 pictures a second or more, and nothing in the gorge moves fast
// enough to need them, nor as many as sixty while nobody is doing anything: this spares the battery.
//
//   somebody is playing    about 60 a second
//   left alone a while     about 30: the river, the falls and the animals go on
//   the view is moving     as often as the screen can show it, for zooming and sliding to stay with the finger
//
// Pictures are left out evenly, every second or every third, so that motion stays steady. One that can't keep up with
// its screen as it is isn't held back further.

const ALONE = 6000;                 // ms with no touch, key or move before it slows down
const USUAL = 1000 / 60;

export class Pace {
  constructor(now = 0) {
    this.stirred = now;             // when something last happened
    this.seen = this.drawn = -1;    // when the screen last asked, and was last given a picture
    this.gaps = [];                 // between the last few times it asked
    this.beat = USUAL;              // ms between them, as a rule
  }

  // Something happened: a touch, a key, a move.
  stir(now) { this.stirred = now; }

  get resting() { return this.seen - this.stirred > ALONE; }

  // The screen asks for a picture: is one due? `brisk`: the view itself is moving.
  due(now, brisk = false) {
    if (this.seen >= 0) this.learn(now - this.seen);
    this.seen = now;
    if (this.drawn >= 0 && now > this.drawn && now - this.drawn < (this.every(brisk) - 0.5) * this.beat) return false;
    this.drawn = now;
    return true;
  }

  // One picture for every so many times the screen asks. Screens of 90 a second get 45, and 30 at rest.
  every(brisk) {
    const hz = 1000 / this.beat;
    return brisk ? 1 : Math.max(1, Math.floor(this.resting ? hz / 30 + 0.25 : hz / 60 + 0.55));
  }

  // The screen's own beat: the gaps in between, leaving out the shortest and the longest.
  learn(gap) {
    if (gap <= 0 || gap > 100) return;
    this.gaps.push(gap);
    if (this.gaps.length < 24) return;
    this.beat = Math.min(50, Math.max(3, this.gaps.sort((a, b) => a - b).slice(6, 18).reduce((a, b) => a + b) / 12));
    this.gaps = [];
  }
}
