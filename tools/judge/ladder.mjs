// How the computer's ten levels stand to each other: every one plays the next, on every board.
//   node tools/judge/ladder.mjs [games a pair] [board sizes, e.g. 7,13] [first level] [last level]
// Each opening is played twice, with the sides changed. The higher levels take their time, so a full
// run is a matter of hours; give each copy a board of its own to share out the work.
import { createSearcher } from '../../js/ai.js';
import { loadJudge } from '../../js/judge.js';
import { HexGame, WOOD } from '../../js/hex.js';
import { levelName, TOP } from '../../js/levels.js';

const [games = 40, sizes = '7,9,11,13', first = 1, last = TOP] = process.argv.slice(2);
const judge = await loadJudge();

for (const n of String(sizes).split(',').map(Number)) {
  const S = createSearcher(n);
  const winner = (wood, stone, opening) => {
    const g = new HexGame({ n, swap: false });
    g.play(opening);
    while (!g.over) g.play(S.choose({ cells: g.cells, toMove: g.toMove, level: g.toMove === WOOD ? wood : stone, judge }).move);
    return g.winner;
  };
  for (let level = Number(first); level < Number(last); level++) {
    let won = 0;
    for (let k = 0; k < games / 2; k++) {
      // somewhere on the rim, where going first is worth little
      const at = Math.floor(Math.random() * n), side = k % 4;
      const opening = side === 0 ? at : side === 1 ? n * n - 1 - at : side === 2 ? at * n : at * n + n - 1;
      if (winner(level + 1, level, opening) === WOOD) won++;
      if (winner(level, level + 1, opening) !== WOOD) won++;
    }
    console.log(`${n}×${n}  ${levelName(level + 1)} beat ${levelName(level)} in ${won} of ${Math.ceil(games / 2) * 2}`);
  }
}
process.exit(0);
