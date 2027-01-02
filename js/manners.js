// Names that players choose for themselves are seen by everyone in the lobby. One that is plainly rude isn't
// shown: its player goes by what they build, the Woodsman or the Mason. This happens on the screen of whoever
// is looking (`hides` in online.js), who can show such a name after all, or hide any other.
//
// The lists are short on purpose: words nobody would want to come upon, in English and the worst of a few other
// languages. People's real names matter as much, so most words count only when they stand alone.
//
// The words are turned by thirteen letters, so that nobody has to read them here. To see whether a name is
// hidden, and by which word, or to turn a word for one of the lists:
//
//   node tools/manners.mjs "Some Name"
//   node tools/manners.mjs --turn word

export const turn = s => s.replace(/[a-z]/gi, c => { const a = c <= 'Z' ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - a + 13) % 26 + a); });
const code = s => turn(s).split(/\s+/);

// anywhere, even inside another word
const ANYWHERE = code(`shpx cuhpx sipx shkx avttre avttn snttbg ovgpu juber nffubyr nefrubyr qvpxurnq oybjwbo unaqwbo evzwbo sbbgwbo uvgyre wvmm qvyqb znfgheong cnrqbcuvy
  crqbcuvy gbjryurnq pbpxfhpx ohggcyht tnatonat tnatencr pernzcvr phzfubg qrrcguebng fvrturvy juvgrcbjre ubybpnhfg ohyyfuvg ubefrfuvg qvcfuvg ongfuvg
  ncrfuvg fuvgurnq fuvgsnpr fuvgubyr fuvgont fuvgfgnva fuvgybeq fuvgfubj fuvgcbfg chffl ovtgvg ovtobbo ovtnff xhejn oylng uvwbqrchgn nefpuybpu uherafbua
  inssnaphyb`);
// at the start of a word
const START = code(`phag cvmq ergneqrq cbeab cbeafgne cbeauho zbyrfg`);
// at the end of one
const END = code(`phag fyhg`);
// as a word by itself, or in the plural
const WHOLE = code(`fuvg fuvgr fuvggl fuvggre nff nefr nffung nffjvcr qhzonff wnpxnff sngnff pbpx pbpxurnq pbpxsnpr phz phzqhzc nany nahf gvgf gvggl gvggvrf obbo obbovrf
  cravf intvan pyvg pyvgbevf fpebghz onyyfnpx ahgfnpx grfgvpyr fcrez obare rerpgvba betnfz ubeal cebfgvghgr frk frkl frkgvat ahqr oqfz svfgvat baylsnaf
  uragnv kkk cbea zvys fyhggl enturnq gjng cevpx jnax jnaxre jnaxvat obyybpxf cvff cvffbss snt snttl ubzb qlxr yrfob furznyr genaal genaavrf ergneq
  artebvq pbba fcvp fcvpx puvax tbbx xvxr cnxv ornare jrgonpx xnssve wnc tlccb cvxrl qnexvr wvtnobb tbyyvjbt fdhnj erqfxva vawha xxx anmv arbanmv
  uvzzyre tbrooryf encr encrq encvfg encvat crqb cnrqb vaprfg xlf fgsh onfgneq shx shxre shxva shxvat shxobv shd spx spxvat spxre sphx plxn zvreqn chgn
  chgb craqrwb znevpba pnoeba chgnva zreqr pbaaneq fnybcr raphyr sbgmr jvpufre fpuynzcr fpurvffr pnenyub ohprgn pnmmb fgebamb xybbgmnx puhw wronp wronal
  fvxgve bebfch qvpxf qvpxsnpr qvpxjnq qvpxyrff qvpxohgg`);
// of several parts, written together or apart
const PARTS = code(`xvyy-lbhefrys xvyy-lbhe-frys unat-lbhefrys arpx-lbhefrys xvyy-wrjf tnf-gur-wrjf fhpx-zl-qvpx fhpx-zl-pbpx fhpx-zl fhpx-qvpx ovt-qvpx fznyy-qvpx
  gval-qvpx uhtr-qvpx ybat-qvpx zl-qvpx qvpx-cvp shx-lbh shx-h spx-lbh s-lbh shpx-lbh ohyy-fuvg ubefr-fuvg qbt-fuvg rng-fuvg fuvg-urnq fuvg-snpr
  qhzo-nff sng-nff zl-nff nff-ubyr nefr-ubyr qvpx-urnq unaq-wbo oybj-wbo ovt-gvg ovt-obbo ahg-fnpx onyy-fnpx ovt-pbpx uhtr-pbpx fznyy-pbpx gval-pbpx
  nqbys-uvgyre urvy-uvgyre fvrt-urvy juvgr-cbjre`);
// and what is fine, though one of those words is in it or beside it
const FINE = new RegExp(turn(`fphagubecr|avttneq|juvgg?yre|chffl ?pngf?|chffl ?jvyybj|bpgbchffl|chffl ?sbbg|ina ?qlxr|znvar ?pbba|pbba ?ubhaq|pbpx ?ebova|pbpx ?n ?qbbqyr|phz ynhqr|ubzb ?(?:fncvraf|rerpghf|yhqraf)|fcrez ?junyr`), 'g');

// ---- reading what was meant --------------------------------------------------------------------------
// Letters that are drawn alike, and the figures and signs that stand in for letters.
const ALIKE = { а: 'a', в: 'b', с: 'c', е: 'e', ё: 'e', н: 'h', і: 'i', ї: 'i', к: 'k', м: 'm', о: 'o', р: 'p', ѕ: 's', т: 't', у: 'y', х: 'x', ј: 'j', α: 'a', β: 'b', ε: 'e', η: 'n', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x',
  ß: 'ss', ø: 'o', æ: 'ae', œ: 'oe', ł: 'l', đ: 'd', ð: 'd', ı: 'i', ŧ: 't', ħ: 'h', þ: 'p' };
const SOUNDS = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'j', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
const SIGNS = { 0: 'o', 3: 'e', 4: 'a', 5: 's', 6: 'g', 7: 't', 8: 'b', 9: 'g', '@': 'a', $: 's', '€': 'e', '£': 'l', '+': 't', '(': 'c' };
const swap = (s, by) => s.replace(/./gsu, c => by[c] ?? c);
// letters in boxes and circles, which plain folding leaves as they are
const boxed = s => s.replace(/[\u{1F130}-\u{1F149}\u{1F150}-\u{1F169}\u{1F170}-\u{1F189}\u{1F1E6}-\u{1F1FF}]/gu, c => { const k = c.codePointAt(0); return String.fromCharCode(97 + (k >= 0x1F1E6 ? k - 0x1F1E6 : (k - 0x1F130) % 32)); });

// A star stands for any letter, and a letter may be drawn out: f**k, fuuuuck. Two alike in a row are only that in
// the words looked for everywhere: otherwise a Bonner or a Cummings would be taken amiss.
const spell = drawn => w => w.replace(/-/g, '').replace(/(.)\1*/g, (run, c) => (run.length > 1 ? `[${c}*]{${run.length},}` : drawn ? `[${c}*]+` : `[${c}*](?:[${c}*]{2,})?`));
const any = (list, drawn = false) => `(?:${list.map(spell(drawn)).join('|')})`;
const plural = list => [...list, ...list.map(w => w + (/(?:[sx]|ch)$/.test(w) ? 'es' : 's')), ...list.map(w => `${w}z`)];
const INSIDE = new RegExp(any(ANYWHERE, true)), ENDS = new RegExp(`^${any(START)}|${any(plural(END))}$`), ALONE = new RegExp(`^${any(plural([...WHOLE, ...PARTS]))}$`);
const ACROSS = new RegExp(`^(?:${any(plural([...ANYWHERE, ...START, ...END]), true)}|${any(plural(PARTS))}|${any(ANYWHERE, true)}(?:e[rd]s?|ing?))$`);

const starry = w => w.includes('*') && !(/^[a-z]/.test(w) && w.replace(/\*/g, '').length > 1);      // too little left to tell
const bad = w => !starry(w) && (INSIDE.test(w) || ENDS.test(w) || ALONE.test(w));

// The words in it, and any spelled out letter by letter (h e l l o) or dressed up.
function wordsOf(s) {
  const out = s.split(/[^a-z*]+/).filter(w => /[a-z]/.test(w)), more = [];
  for (const w of out) { const bare = /^x+(.+?)x+$/.exec(w); if (bare) more.push(bare[1]); }            // dressed up: xXsomebodyXx
  for (let i = 0; i < out.length; i++) { let j = i; while (j < out.length && out[j].length === 1) j++; if (j - i > 1) { more.push(out.slice(i, j).join('')); i = j; } }
  return [out, more];
}

function readings(name) {
  const all = new Set(), had = [...new Set([name, name.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')])];      // BigTree is two words, perhaps
  const scripts = (/\p{Script=Cyrillic}/u).test(name) ? [ALIKE, SOUNDS] : [ALIKE];
  for (const t of had) for (const letters of scripts) {
    const s = swap(boxed(t.normalize('NFKD').replace(/\p{M}/gu, '')).toLowerCase(), letters);
    all.add(s.replace(/\d+/g, ' '));                                             // the figures are only figures
    for (const one of ['i', 'l']) for (const trim of [false, true]) {            // or they stand for letters, but never all of a word
      const signs = { ...SIGNS, 1: one, '!': one, '|': one };
      all.add(s.replace(/[\p{L}\d@$€£+(!|*]+/gu, w => { if (trim) w = w.replace(/^\d+|\d+$/g, ''); return /[a-z]/.test(w) && !w.includes('2') ? swap(w, signs) : ' '; }));
    }
  }
  return all;
}

const known = new Map();
// Is this a name nobody would want to come upon?
export function rude(name) {
  const text = String(name ?? '').slice(0, 60);
  if (!known.has(text)) { if (known.size > 400) known.clear(); known.set(text, !!why(text)); }
  return known.get(text);
}

// What in it was taken for a rude word, or ''.
export function why(name) {
  if (/(^|\D)14[^\p{L}\d]?88(\D|$)/u.test(name)) return '1488';
  for (const s of readings(name)) {
    const [words, spelled] = wordsOf(s.replace(/[^a-z*]+/g, ' ').replace(FINE, ' ')), hit = [...words, ...spelled].find(bad);
    if (hit) return hit;
    for (let i = 0; i < words.length; i++) for (let j = i + 1, t = words[i]; j < words.length; j++) { t += words[j]; if (!starry(t) && ACROSS.test(t)) return t; }
  }
  return '';
}
