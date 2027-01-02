import test from 'node:test';
import assert from 'node:assert/strict';
import { rude, why, turn } from '../js/manners.js';

// The rude ones are turned by thirteen letters here too, so that nobody has to read them.
const HIDDEN = `shpx|SHPX|Shpx Lbh|shhhpx|S h p x|s.h.p.x|s_h_p_x|sh 
px|ShPx|s*px|s**x|süpx|sυpx|shсx|ｆｕｃｋ|𝓯𝓾𝓬𝓴|🅵🆄🅲🅺|cuhpx|sipx|kKshpxreKk|zbgureshpxre|shpx69|69shpx|shpxre99|Sh Pxre|a1ttre|av66re|a1tt3e|A V T T R 
E|avttref|avtttnnn|s4tt0g|snttbgf|snt|sntf|S@T|fu1g|5u1g|$uvg|fu!g|f u v g|fuvg99|Fuvgurnq|ohyyfuvg|OhyyFuvg|Ohyy 
Fuvg|phag|p*ag|Phagf|FghcvqPhag|fghcvqphag|phagsnpr|n55ubyr|nffu0yr|Nffubyr|nff|n$$|NFF69|OvtNff Obo|ovt qvpx|OvtQvpx|ovtqvpx99|Q1pxurnq|fhpx zl 
qvpx|FhpxZlQvpx|pbpx|p0px|Pbpxf|chffl|ch$$l|ChfflFynlre|o1gpu|ovngpu ovgpu|juber|ju0er|FbaBsNOvgpu|cravf|C3A15|cra1f|obbof|o00of|80085 
obbof|gvgf|phz|p h z|nany|cbea|c0ea|frk|F3K|Uvgyre|u1gyre|UrvyUvgyre|Nqbys Uvgyre|kKUvgyreKk|Anmv|a4m1|A n m v|1488|Obo1488|14/88|xxx|XXXyna 
xxx|encr|e4cr|EncrZna|Gur Encvfg|crqb|c3qb|Xvyy Lbhefrys|XvyyLbhefrys|xlf|X L F|ergneq|e3gneq|ergneqrq|gjng|gj4g|jnaxre|J4axre|wvmm|qvyqb|сука|хуй чуй
 пизда|блять|plxn oylng|chgn|uvwb qr chgn|zreqr|raphyr|raphyé|Nefpuybpu|xhejn|fyhg|fyhgf|qveglfyhg|zvys|anmvf|juberf|ovgpurf|nffrf|ohggcyht`.replace(/\n/g, '').split('|').map(turn);

// People, places, trades and creatures with something in them, or side by side, that looks like one of those words.
const SHOWN = `Alice|Bob|Cara|Ana L|Nic Untold|Mass Hit|Tom 455|Scunthorpe Jim|Milford|Mr Bonner|E. Cummings|D'Acunto|Semmens|Craghead|Whittler|Old Whittler|Whitler|Hancock|Peacock|Hitchcock|
Cockburn|Woodcock|Cock Robin|Sussex|Essex Lad|Middlesex|Sexton|Dick|Dick Van Dyke|Moby Dick|Dickens|Dickinson|Bass|Glass|Cass|Cassandra|Assad|Massimo|Grasshopper|Classic|Atwater|Kshitij|Takeshita|Matsushita|
Shiitake|Fukuda|Fukushima|Niger|Nigel|Nigeria|Montenegro|Rio Negro|Therapist|Grapes|Draper|Raper|Nazir|Nazim|Ashkenazi|Pornchai|Siriporn|Slutsky|Jaap|Japan|Penistone|Analyst|Annals|Canal|Titus|Titan|Titmouse|Blue Tit|
Octopussy|Pussycat|Pussy Willow|Maine Coon|Cocoon|Tycoon|Raccoon|Homo Sapiens|Sperm Whale|Circumspect|Documents|Cucumber|Summa Cum Laude|Arsenal|Arsene|Parsec|Shirt|Shift|Sh|Bitcoin|Paris Luton|Kiki|Spice|Spicy|
Gay|Queer|Lesbian|Trans Am|Jew|Jewish|Muslim|Black|Foxx|Maxx|xXAliceXx|Xavier Hex|Class of 88|Kelley_F492|Bob88|R2D2|C3PO|Hex4Life|L33tPlayer|M4st3r|Иван|Сергей|Дмитрий|Ольга|Müller|Çelik|Ngô|José|Zoë|Łukasz|Σωκράτης|日本|محمد|דוד|🪓🌲|***|1234||  `
  .replace(/\n/g, '').split('|');

test('rude names are found out, however they are written', () => {
  const missed = HIDDEN.filter(n => !rude(n)).map(turn);
  assert.deepEqual(missed, []);
  assert.ok(HIDDEN.length > 130);
});

test('people are not taken for something else', () => {
  assert.deepEqual(SHOWN.filter(rude).map(n => [n, turn(why(n))]), []);
});

test('anything at all can be asked about', () => {
  for (const x of [null, undefined, 12, {}, 'q'.repeat(5000), '*'.repeat(60), '\ud800', 'a'.repeat(60), '1'.repeat(60)]) assert.equal(rude(x), false);
});
