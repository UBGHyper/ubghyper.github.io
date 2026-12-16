'use strict';
// node --test scripts/lib/stats-core.test.js — the Stats page's numbers, from ubg_pt ({ slug: { 'YYYY-MM-DD' (UTC): seconds } })
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../../assets/js/stats-core');

const NOW = new Date('2026-12-16T15:00:00Z'); // a Wednesday
const day = n => new Date(NOW.getTime() - n * 864e5).toISOString().slice(0, 10);
const GAMES = [
  { name: 'Drive Mad', url: 'Drive-Mad', tags: ['racing', 'skill'] },
  { name: 'Slope', url: 'Slope', tags: ['skill'] },
  { name: 'Granny', url: 'Granny', tags: ['horror'] },
];
const PT = {
  'Drive-Mad': { [day(0)]: 600, [day(1)]: 1200 },
  Slope: { [day(2)]: 900, [day(0)]: 300 },
  'Gone-Game': { [day(5)]: 120 },              // no longer on the site
  '<img src=x>': { [day(0)]: 60 },             // planted key
  Granny: { [day(3)]: 'lots', [day(4)]: -5, nope: 99 }, // garbage values are ignored
};

test('summary: totals, games played and the streak (counting from yesterday if today is empty)', () => {
  const s = S.summarize(PT, GAMES, NOW);
  assert.equal(s.totalSecs, 600 + 1200 + 900 + 300 + 120 + 60);
  assert.equal(s.gamesPlayed, 4, 'every key with real playtime, listed or not');
  assert.equal(s.streak, 3);
  assert.equal(s.streakSince, day(2));
  const y = S.summarize({ Slope: { [day(1)]: 60, [day(2)]: 60 } }, GAMES, NOW);
  assert.equal(y.streak, 2, 'nothing yet today: the run up to yesterday still counts');
  assert.equal(S.summarize({}, GAMES, NOW).streak, 0);
});

test('last 14 days: oldest first, ending today, minutes rounded', () => {
  const s = S.summarize(PT, GAMES, NOW);
  assert.equal(s.last14.length, 14);
  assert.equal(s.last14[13].date, day(0));
  assert.equal(s.last14[0].date, day(13));
  assert.equal(s.last14[13].min, 16, '600+300+60 s');
  assert.equal(s.last14[12].min, 20);
  assert.equal(s.last14.filter(d => d.min > 0).length, 4);
});

test('top games: only games on the site, by playtime, with when they were last played', () => {
  const s = S.summarize(PT, GAMES, NOW);
  assert.deepEqual(s.top.map(t => [t.game.url, t.secs, t.last]), [['Drive-Mad', 1800, 'Today'], ['Slope', 1200, 'Today']]);
  assert.equal(s.otherSecs, 180);
  assert.equal(s.otherCount, 2);
  assert.equal(S.lastPlayedLabel(day(1), NOW), 'Yesterday');
  assert.equal(S.lastPlayedLabel(day(4), NOW), '4 days ago');
  assert.equal(S.lastPlayedLabel(day(40), NOW), 'Nov 6');
});

test('categories: first tag of each listed game, the rest as Other, shares add up to 100', () => {
  const s = S.summarize(PT, GAMES, NOW);
  assert.deepEqual(s.cats.map(c => [c.label, c.secs]), [['Racing', 1800], ['Skill', 1200], ['Other', 180]]);
  assert.equal(s.cats.reduce((a, c) => a + c.pct, 0), 100);
});

test('heatmap: 12 weeks of Monday-first columns, future days marked, fixed minute bins', () => {
  const s = S.summarize(PT, GAMES, NOW);
  assert.equal(s.heat.length, 84);
  assert.equal(new Date(s.heat[0].date + 'T00:00:00Z').getUTCDay(), 1, 'starts on a Monday');
  const today = s.heat.findIndex(c => c.date === day(0));
  assert.equal(today, 77 + 2, 'this week, Wednesday');
  assert.ok(s.heat.slice(today + 1).every(c => c.future));
  assert.deepEqual([0, 1, 14, 15, 29, 30, 44, 45, 59, 60, 300].map(S.heatBin), [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
});

test('format: minutes and hours', () => {
  assert.deepEqual([0, 5, 59, 60, 61, 125].map(S.fmt), ['0 min', '5 min', '59 min', '1h', '1h 1m', '2h 5m']);
});
