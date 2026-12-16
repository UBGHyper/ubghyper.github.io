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
