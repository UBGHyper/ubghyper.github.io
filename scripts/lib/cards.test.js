// Tests for assets/js/cards.js: the one card and row template shared by the page generators and the browser.
// Run: node --test scripts/lib/cards.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { cardHtml, rowHtml } = require('../../assets/js/cards.js');

const NOW = new Date('2026-12-16T12:00:00Z');
const daysAgo = (n) => new Date(NOW.getTime() - n * 864e5).toISOString().slice(0, 10);
const G = (o) => ({ name: 'Slope', url: 'Slope', tags: ['action', 'skill'], image: 'slope.png', ...o });

test('href is the canonical game page and the name is escaped', () => {
  const html = cardHtml(G({ name: 'A<b>&"c', url: 'Odd Name' }), { thumb: '/assets/thumbs/x.webp', now: NOW });
  assert.match(html, /<a href="\/games\/Odd%20Name\.html"/);
  assert.ok(html.includes('A&lt;b&gt;&amp;&quot;c'), 'name escaped');
  assert.ok(!html.includes('A<b>'), 'no raw name');
  assert.match(html, /<span class="lb-meta">Action/);
  assert.match(html, /<img src="\/assets\/thumbs\/x\.webp" alt="" width="200" height="200" loading="lazy" decoding="async"/);
  assert.match(cardHtml(G(), { thumb: '/t.webp', eager: true, now: NOW }), /loading="eager"/);
});

test('New and Fixed labels', () => {
  const flag = (o) => (cardHtml(G(o), { thumb: '/t.webp', now: NOW }).match(/<span class="lb-flag[^"]*">[^<]*<\/span>/) || [''])[0];
  assert.equal(flag({ new: true }), '<span class="lb-flag">New</span>');
  assert.equal(flag({ fixed: daysAgo(5) }), '<span class="lb-flag fixed">Fixed</span>');
  assert.equal(flag({ fixed: daysAgo(40) }), '');
  assert.equal(flag({ fixed: daysAgo(5), status: 'buggy' }), '');
  assert.equal(flag({ fixed: daysAgo(5), new: true }), '<span class="lb-flag fixed">Fixed</span>', 'one flag: Fixed wins');
  assert.equal(flag({}), '');
});

test('no image gives an empty thumbnail box, not a broken img', () => {
  const html = cardHtml(G({ image: '' }), { thumb: '', now: NOW });
  assert.match(html, /<span class="lb-thumb"><\/span>/);
  assert.ok(!html.includes('<img'), 'no img element');
});

test('heart button has a name and the pressed state', () => {
  const off = cardHtml(G({ name: 'Drive & Mad', url: 'Drive-Mad' }), { thumb: '/t.webp', now: NOW });
  assert.match(off, /<button class="lb-fav" type="button" data-fav="Drive-Mad" aria-pressed="false" aria-label="Add Drive &amp; Mad to favorites">/);
  assert.match(cardHtml(G(), { thumb: '/t.webp', fav: true, now: NOW }), /aria-pressed="true"/);
  // A button inside a link is invalid HTML and swallows the click; the heart sits beside the link.
  assert.match(off, /<\/a>\s*<button/);
});

test('rowHtml carries the meta line', () => {
  const html = rowHtml(G({ name: 'Tom & Jerry', url: 'Tom-Jerry' }), { thumb: '/t.webp', meta: 'Played 2 days ago' });
  assert.match(html, /^<a class="lb-row" href="\/games\/Tom-Jerry\.html">/);
  assert.match(html, /<img src="\/t\.webp" alt="" width="44" height="44" loading="lazy" decoding="async"/);
  assert.match(html, /<b>Tom &amp; Jerry<\/b><span>Played 2 days ago<\/span>/);
  assert.match(rowHtml(G(), { thumb: '', meta: 'x' }), /<span class="lb-row-ic"><\/span>/);
});
