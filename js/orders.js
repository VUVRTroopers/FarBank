// The orders a board's tiles come and go in (raise.js). Each says when a cell's turn is, from 0 (first) to 1 (last).

export const ORDERS = {
  outwards: (r, c, n) => far(r, c, n),                                     // from the middle, like a ring on water
  inwards: (r, c, n) => 1 - far(r, c, n),
  downstream: (r, c, n) => (r + c) / (2 * n - 2),                          // the way the river runs
  upstream: (r, c, n) => 1 - (r + c) / (2 * n - 2),
  across: (r, c, n) => (c / (n - 1)) * 0.85 + (r / (n - 1)) * 0.15,        // bank to bank, as the Woodsman builds
  along: (r, c, n) => (r / (n - 1)) * 0.85 + (c / (n - 1)) * 0.15,         // falls to falls, as the Mason does
  meeting: (r, c, n) => 1 - Math.abs(2 * c / (n - 1) - 1),                 // from both banks, meeting in the middle
  round: (r, c, n) => {                                                    // round and round, from the rim inwards
    const k = Math.min(r, c, n - 1 - r, n - 1 - c), m = n - 1 - 2 * k, before = n * n - (n - 2 * k) ** 2;
    const a = r - k, b = c - k;
    const at = !m ? 0 : a === 0 ? b : b === m ? m + a : a === m ? 2 * m + (m - b) : 3 * m + (m - a);
    return (before + at) / (n * n - 1);
  },
};
function far(r, c, n) {                  // hexagonal steps from the middle, as a share of the most there can be
  const h = (n - 1) / 2, a = c - h, b = r - h;
  return Math.max(Math.abs(a), Math.abs(b), Math.abs(a + b)) / (n - 1);
}
let lastOrder = '';
// One of them, and never the same twice running.
export function anOrder() {
  const names = Object.keys(ORDERS).filter(k => k !== lastOrder);
  return ORDERS[lastOrder = names[Math.floor(Math.random() * names.length)]];
}
