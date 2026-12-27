import test from 'node:test';
import assert from 'node:assert/strict';
import { PARTS, BREATH, CHORDS, BAR, BARS, TOP, arrange, chordsOf, lift, nextPart, paceOf } from '../js/score.js';
import { TUNES, read } from '../js/tunes.js';

const mod = n => ((n % 12) + 12) % 12;
const tones = name => new Set([...CHORDS[name].bass.slice(0, 1), ...CHORDS[name].in].map(mod));
const bars = fn => { for (const p of PARTS) for (let b = 0; b < BARS; b++) fn(p, b); };

test('every part is eight bars, with its notes in order and in range', () => {
  assert.equal(new Set(PARTS.map(p => p.name)).size, PARTS.length);
  for (const p of PARTS) {
    assert.equal(chordsOf(p).length, BARS, p.name);
    for (const c of chordsOf(p)) assert.ok(CHORDS[c], `${p.name}: ${c}`);
    for (const line of ['lead', 'wood', 'stone']) {
      let last = -1;
      for (const { at, notes: [n] } of read(p[line])) {
        assert.ok(at > last && at < BAR * BARS && at % 0.5 === 0, `${p.name} ${line} @${at}`);
        assert.ok(Number.isInteger(n) && n >= -5 && n <= TOP, `${p.name} ${line}: ${n}`);
        last = at;
      }
    }
  }
});

test('the melody sits on its chords: what falls on a strong beat belongs to the chord or settles onto it', () => {
  for (const p of PARTS) {
    const chords = chordsOf(p), lead = read(p.lead);
    lead.forEach(({ at, notes: [n] }, i) => {
      if (at % 2) return;
      const chord = tones(chords[Math.floor(at / BAR)]);
      if (chord.has(mod(n))) return;
      const next = lead[i + 1];
      assert.ok(![1, 11].some(d => chord.has(mod(n + d))) || (next && Math.abs(next.notes[0] - n) <= 3), `${p.name}: ${n} at beat ${at} grates`);
    });
    for (const line of ['wood', 'stone']) for (const { at, notes: [n] } of read(p[line])) assert.ok(![1].some(d => chordsOf(p)[Math.floor(at / BAR)] !== 'V' && tones(chordsOf(p)[Math.floor(at / BAR)]).has(mod(n + d)) && !tones(chordsOf(p)[Math.floor(at / BAR)]).has(mod(n))), `${p.name} ${line}: ${n} at ${at}`);
  }
});

test('the theme opens like the songbook, and the top of the winning run is kept for a win', () => {
  const morning = read(TUNES.start.find(t => t.name === 'Morning').lead).map(e => e.notes[0]);
  for (const p of PARTS.filter(p => p.theme)) assert.deepEqual(read(p.lead).slice(0, 3).map(e => e.notes[0]), morning, p.name);
  bars((p, b) => { for (const e of arrange(p, b, 1)) assert.ok([e.n].flat().every(n => n <= TOP && n < 19), p.name); });
});

test('the music fills out with the game, a little at a time', () => {
  bars((p, b) => {
    let last = null;
    for (let h = 0; h <= 1.0001; h += 0.05) {
      const now = new Map();
      for (const e of arrange(p, b, h)) { assert.ok(e.at >= 0 && e.at < BAR && e.v > 0 && e.v <= 1, `${p.name} ${b}`); const k = `${e.by}@${e.at}:${e.n}`; now.set(k, Math.max(now.get(k) || 0, e.v)); }
      if (last) {
        for (const [k, v] of last) assert.ok((now.get(k) || 0) >= v - 1e-9, `${p.name} bar ${b}: ${k} fades as it warms`);
        for (const [k, v] of now) assert.ok(v - (last.get(k) || 0) <= 0.35, `${p.name} bar ${b}: ${k} comes in at once`);
      }
      last = now;
    }
  });
  const count = h => { let n = 0; bars((p, b) => { n += arrange(p, b, h).length; }); return n / PARTS.length / BARS; };
  assert.ok(count(0) >= 3 && count(0) < 9, `quiet: ${count(0)} notes a bar`);
  assert.ok(count(1) > 2.5 * count(0) && count(1) < 40, `warm: ${count(1)}`);
  assert.ok(paceOf(1) > paceOf(0) && paceOf(1) < 1.35 * paceOf(0));
  assert.equal(lift(0.1, -1), 1);
});

test('the accompaniment keeps out of the melody\'s way', () => {
  bars((p, b) => {
    const notes = arrange(p, b, 1), lead = notes.filter(e => e.by === 'lead');
    for (const e of notes.filter(e => /pick|brush/.test(e.by))) {
      const under = lead.filter(l => l.at <= e.at).pop();
      if (under) for (const n of [e.n].flat()) {
        const apart = Math.abs(under.n - n), close = e.by === 'pick' ? apart <= 2 : apart === 1;
        assert.ok(!close && ![1, 11].includes(apart % 12), `${p.name} bar ${b}: ${e.by} ${n} against ${under.n} at ${e.at}`);
      }
    }
  });
});

test('the theme comes round every other time, and nothing else twice running', () => {
  for (const heat of [0, 0.3, 0.6, 1]) {
    const past = [];
    for (let k = 0; k < 300; k++) { const p = nextPart(past, heat); past.push(p.name); }
    assert.equal(past[0], PARTS[0].name);
    const played = past.filter(n => n !== BREATH.name), theme = n => PARTS.find(p => p.name === n).theme;
    played.forEach((n, i) => assert.equal(!!theme(n), i % 2 === 0, `${heat}: ${i} ${n}`));
    for (let i = 2; i < played.length; i++) assert.notEqual(played[i], played[i - 2], `heat ${heat}`);     // so the theme takes its two forms by turns
    for (const n of played) { const p = PARTS.find(q => q.name === n); assert.ok(heat >= p.heat[0] && heat <= p.heat[1]); }
    assert.equal(past.slice(1).includes(BREATH.name), heat < 0.5);
  }
});
