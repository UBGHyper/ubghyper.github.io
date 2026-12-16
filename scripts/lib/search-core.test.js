'use strict';
// node --test scripts/lib/search-core.test.js — the search shared by the top bar, the homepage grid and the 404 page
const test = require('node:test');
const assert = require('node:assert/strict');
const { levenshtein, suggest, didYouMean } = require('../../assets/js/search-core');

const G = (name, tags = []) => ({ name, url: name.replace(/\s+/g, '-'), tags });
const GAMES = [G('Slope 2', ['arcade']), G('Drive Mad', ['racing']), G('Slope', ['arcade']), G('Drift Boss', ['racing']),
  G('Granny', ['horror']), G('Moto X3M Slopes', ['racing']), G('Hollow Knight', ['adventure'])];
const names = r => r.map(g => g.name);

test('levenshtein', () => {
  assert.equal(levenshtein('kitten', 'sitting'), 3);
  assert.equal(levenshtein('', 'abc'), 3);
  assert.equal(levenshtein('same', 'same'), 0);
});

test('names that start with the query come first, then a word that starts with it, then a name that contains it', () => {
  assert.deepEqual(names(suggest('slo', GAMES)), ['Slope', 'Slope 2', 'Moto X3M Slopes']);
  assert.deepEqual(names(suggest('mad', GAMES)), ['Drive Mad']);
  assert.deepEqual(names(suggest('rift', GAMES)), ['Drift Boss']);
});

test('a tag match comes after every name match', () => {
  assert.deepEqual(names(suggest('horror', GAMES)), ['Granny']);
  const r = names(suggest('racing', GAMES));
  assert.deepEqual(r, ['Drift Boss', 'Drive Mad', 'Moto X3M Slopes']);
});

test('case, spaces and the limit', () => {
  assert.deepEqual(names(suggest('  SLOPE ', GAMES)), ['Slope', 'Slope 2', 'Moto X3M Slopes']);
  assert.equal(suggest('s', GAMES, 2).length, 2);
  assert.deepEqual(suggest('', GAMES), []);
  assert.deepEqual(suggest('zzzz', GAMES), []);
});

test('did you mean: the closest name within reach', () => {
  assert.equal(didYouMean('slopr', GAMES).name, 'Slope');
  assert.equal(didYouMean('hollow night', GAMES).name, 'Hollow Knight');
  assert.equal(didYouMean('granyy', GAMES).name, 'Granny');
  assert.equal(didYouMean('zzzzzz', GAMES), null);
  assert.equal(didYouMean('', GAMES), null);
});

// The 404 page's guess at a dead game URL (moved here from 404.html's inline script, same rule).
test('guessFromPath: a dead game URL finds the game, ignoring filler words', () => {
  const { guessFromPath } = require('../../assets/js/search-core');
  const games = [{ name: 'Drive Mad', url: 'Drive-Mad' }, { name: 'Retro Bowl', url: 'Retro-Bowl' },
    { name: 'Retro Bowl College', url: 'Retro-Bowl-College' }, { name: 'Slope', url: 'Slope' }, { name: 'Slope 2', url: 'Slope-2' }];
  const r = guessFromPath('/games/drive-mad-unblocked.html', games);
  assert.equal(r.game.url, 'Drive-Mad');
  assert.equal(r.score, 1);
  assert.equal(r.cleaned, 'drive mad');
  assert.equal(guessFromPath('/games/retro-bowl.html', games).game.url, 'Retro-Bowl', 'the tighter match wins a tie');
  assert.equal(guessFromPath('/slope-2-game', games).game.url, 'Slope-2', 'digits are kept for sequels');
  const weak = guessFromPath('/games/retro-soccer-cup.html', games);
  assert.ok(weak.score > 0 && weak.score < 0.5, 'one word in three is weak');
  assert.equal(guessFromPath('/games/zzz.html', games).score, 0);
  assert.equal(guessFromPath('/', games).game, null);
  assert.equal(guessFromPath('/games/%E0%A4%A.html', games).game, null, 'a malformed escape does not throw');
});
