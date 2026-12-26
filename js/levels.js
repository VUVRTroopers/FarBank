// The computer's ten levels: a climb through four trades, three steps in each of the first three
// (Apprentice I, II, III, Journeyman I…) and the Master alone at the top. How strong each one plays is
// set in ai.js.
export const TOP = 10;
export const TRADES = ['', 'Apprentice', 'Journeyman', 'Foreman', 'Master'];
const STEPS = ['', ' I', ' II', ' III'];

export const tradeOf = level => (level >= TOP ? 4 : Math.ceil(level / 3));               // 1 to 4
export const stepOf = level => (level >= TOP ? 0 : (level - 1) % 3 + 1);                 // 1 to 3, or 0 for the Master
export const levelName = level => TRADES[tradeOf(level)] + STEPS[stepOf(level)];

// From when there were four levels, one for each trade: where each of those stands among the ten (as
// their matches against these came out, on the big boards).
export const FROM_FOUR = [0, 3, 5, 8, TOP];
const OLD = { apprentice: 1, journeyman: 2, foreman: 3, master: 4 };

// A level from anywhere (the menu, a saved game of either age), as a number from 1 to 10.
export function readLevel(v, otherwise = 4) {
  if (Object.hasOwn(OLD, v)) return FROM_FOUR[OLD[v]];
  const k = Number(v);
  return Number.isInteger(k) && k >= 1 && k <= TOP ? k : otherwise;
}
