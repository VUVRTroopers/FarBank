// The pages an invitation's link opens: what a messaging app shows of it, and where it leads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { joinPage, readInvite, toInvite, makeKey } from '../js/invite.js';
import { SIZES, CLOCKS } from '../js/netplay.js';
import { WOOD, STONE } from '../js/hex.js';

const root = new URL('../', import.meta.url), game = 'https://vuvrtroopers.github.io/FarBank/';

test('there is a page, with its own picture, for every board and seat, and no others', () => {
  const pages = [];
  for (const n of SIZES) for (const hs of [0, WOOD, STONE]) {
    const at = joinPage(n, hs), html = readFileSync(new URL(`${at}index.html`, root), 'utf8');
    pages.push(at.slice(5, -1));
    const tag = name => (html.match(new RegExp(`(?:name|property)="${name}" content="([^"]*)"`)) || [])[1];
    assert.equal(tag('og:url'), game + at); assert.equal(tag('og:image'), `${game}${at}card.jpg`);
    assert.equal(tag('twitter:card'), 'summary_large_image'); assert.equal(tag('robots'), 'noindex');
    assert.ok(tag('og:title').length < 60 && tag('og:image:alt'), at);
    assert.match(tag('og:description'), new RegExp(`${n}×${n}`));
    if (hs) assert.match(tag('og:description'), hs === WOOD ? /be the Mason/ : /be the Woodsman/, 'the seat that is left');
    // some apps leave out a picture over 300 KB
    assert.ok(statSync(new URL(`${at}card.jpg`, root)).size < 300000, at);
  }
  assert.deepEqual(readdirSync(new URL('join/', root)).sort(), pages.sort());
});

test('a page sends the friend on to the game with the whole invitation', () => {
  for (const n of SIZES) for (const hs of [0, WOOD, STONE]) {
    const link = toInvite(game, { n, hs, key: makeKey(), clock: CLOCKS.at(-1), swap: true, name: 'Ann O\'Hara (2)' }), url = new URL(link);
    const script = readFileSync(new URL(`${joinPage(n, hs)}index.html`, root), 'utf8').match(/<script>([^]*)<\/script>/)[1];
    let to = '';
    new Function('location', 'document', 'requestAnimationFrame', script)({ hash: url.hash, replace: u => { to = new URL(u, url).href; } }, { getElementById: () => ({}) }, f => f());
    assert.ok(to.startsWith(`${game}#join=`), to);
    assert.deepEqual(readInvite(to), readInvite(link));
    assert.equal(readInvite(to).hs, hs);
  }
  assert.ok(existsSync(new URL('index.html', root)));
});
