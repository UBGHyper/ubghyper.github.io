'use strict';
// node --test scripts/lib/saves-core.test.js — the Saves page's rules (no DOM)
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../../assets/js/saves-core');

// Cookie Clicker 2.x, as our copy writes it: escape(utf8_to_b64(str) + '!END!') into localStorage.CookieClickerGame
const utf8ToB64 = s => Buffer.from(s, 'utf8').toString('base64');
const ccStore = s => escape(utf8ToB64(s) + '!END!');
const CC = "2.058||1734300000000;1734300000000;1734390000000;Hyper's bakery;rkqzt;0,0,0|1111110110011101001|184467288013;1203911044518;8812;4;0;0;0;0|132,132,25012345,0;";

test('site keys: the exact live list, plus any ubg_ / ubg- key', () => {
  for (const k of ['theme', 'ubg_fav', 'favorites', 'ubg_pt', 'ubg_recent', 'ubg_camo', 'ubg_filter', 'ubg_stats', 'ubg_focus', 'ubg_ratings', 'ubg_gamesData', 'ubg_anything', 'UBG-x'])
    assert.equal(C.isSiteKey(k), true, k);
  for (const k of ['CookieClickerGame', 'RetroBowl.0.savedata.ini', 'ubgx', 'themes']) assert.equal(C.isSiteKey(k), false, k);
  assert.equal(C.MAX_IMPORT_BYTES, 25 * 1024 * 1024);
});

test('export: game saves only, the v1 backup format', () => {
  const store = { theme: 'dark', ubg_fav: '["Slope"]', CookieClickerGame: 'abc', 'slope_best': '182' };
  assert.deepEqual(C.exportData(store), { CookieClickerGame: 'abc', slope_best: '182' });
  assert.equal(C.backupName(new Date('2026-12-16T10:00:00Z')), 'ubghyper-saves-2026-12-16.json');
});

test('import plan: strings only, site keys skipped, overwrites counted', () => {
  const p = C.planImport({ a: '1', b: 2, ubg_pt: '{}', theme: 'light', c: 'x', '': 'y' }, { c: 'old' });
  assert.deepEqual(p.entries, [['a', '1'], ['c', 'x']]);
  assert.equal(p.skipped, 4);
  assert.equal(p.overwrites, 1);
  assert.equal(C.planImport([1, 2], {}), null, 'an array is not a backup');
  assert.equal(C.planImport(null, {}), null);
});

test('formats', () => {
  assert.equal(C.detectFmt(ccStore(CC)), 'encoded', 'a real Cookie Clicker 2.x save');
  assert.equal(C.detectFmt(Buffer.from(CC).toString('base64') + ';!END!;'), 'encoded', 'the older marker still works');
  assert.equal(C.detectFmt('{"level":4}'), 'json');
  assert.equal(C.detectFmt('182'), 'number');
  assert.equal(C.detectFmt('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'), 'hash');
  assert.equal(C.detectFmt('a%20b'), 'urlenc');
  assert.equal(C.detectFmt(utf8ToB64('{"stage":3,"level":9}')), 'b64');
  assert.equal(C.detectFmt('hello'), 'raw');
  assert.equal(C.detectFmt(''), 'empty');
});

test('Cookie Clicker: the editor reads bakery name, bank and baked from the right fields', () => {
  const info = C.parseCookieClicker(C.ccDecode(ccStore(CC)));
  assert.deepEqual([info.name, info.cookies, info.cookiesBaked], ["Hyper's bakery", '184467288013', '1203911044518']);
});

test('Cookie Clicker: editing changes only those three fields and stores it the way the game reads it', () => {
  const stored = ccStore(CC);
  const info = C.parseCookieClicker(C.ccDecode(stored));
  const out = C.ccEncode(C.ccRebuild(info, 'Ünïcode bakery', '5', '6'), stored);
  assert.ok(out.endsWith('%21END%21'), 'same marker as the game writes');
  const back = C.ccDecode(out).split('|');
  const orig = CC.split('|');
  assert.deepEqual(back[2].split(';'), orig[2].split(';').map((v, i) => (i === 3 ? 'Ünïcode bakery' : v)), 'seed and appearance untouched');
  assert.deepEqual(back[4].split(';'), orig[4].split(';').map((v, i) => (i === 0 ? '5' : i === 1 ? '6' : v)));
  assert.equal(back.slice(5).join('|'), orig.slice(5).join('|'));
  const legacy = Buffer.from(CC).toString('base64') + ';!END!;';
  assert.ok(C.ccEncode(C.ccDecode(legacy), legacy).endsWith(';!END!;'), 'an old-marker save is written back the same way');
  assert.equal(C.parseCookieClicker('not|a|save'), null);
});

test('grouping by key prefix: two or more keys share a group, the rest are loose', () => {
  const g = C.groupKeys(['RetroBowl.0.a', 'RetroBowl.0.b', 'slope_best', 'snowrider3d.gifts', 'snowrider3d.sled', 'lastVisit']);
  assert.deepEqual([...g.entries()].map(([k, v]) => [k, v.length]), [['', 2], ['retrobowl', 2], ['snowrider3d', 2]]);
});

test('hex dump and printable check', () => {
  assert.match(C.hexDump('AB'), /^000000  41 42/);
  assert.equal(C.isPrintable('plain text'), true);
  assert.equal(C.isPrintable('\u0000\u0001\u0002\u0003'), false);
  assert.equal(C.fmtSize('x'.repeat(2048)), '2.0 KB');
});
