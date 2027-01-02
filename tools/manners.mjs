// Would this name be hidden in the lobby? See js/manners.js.
//   node tools/manners.mjs "Some Name" "Another"      says whether each is shown, and what was taken amiss
//   node tools/manners.mjs --turn word                 turns a word for the lists in js/manners.js (or back again)
import { why, turn } from '../js/manners.js';

const [first, ...rest] = process.argv.slice(2);
if (!first) console.log('node tools/manners.mjs "Some Name"   or   node tools/manners.mjs --turn word');
else if (first === '--turn') console.log(rest.map(w => turn(w.toLowerCase())).join(' '));
else for (const name of [first, ...rest]) { const w = why(name); console.log(w ? `hidden  ${name}  (${w})` : `shown   ${name}`); }
