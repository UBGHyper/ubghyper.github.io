'use strict';
// node --test scripts/lib/seo-extract.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { extractSeo } = require('./seo-extract');

const page = (head, body) => `<!DOCTYPE html><html><head>${head}</head><body>${body}</body></html>`;

test('extracts title, description, canonical, robots', () => {
  const r = extractSeo(page(
    `<title>Slope  Unblocked &amp; Free</title>
     <meta content="Roll down the slope." name="description">
     <link rel="canonical" href="https://ubghyper.github.io/games/Slope.html">
     <meta name="robots" content="index,follow">`, '<main>x</main>'));
  assert.equal(r.title, 'Slope Unblocked & Free');
  assert.equal(r.description, 'Roll down the slope.');
  assert.equal(r.canonical, 'https://ubghyper.github.io/games/Slope.html');
  assert.equal(r.robots, 'index,follow');
});

test('missing head fields come back as empty strings', () => {
  const r = extractSeo(page('', '<main>x</main>'));
  assert.deepEqual([r.title, r.description, r.canonical, r.robots], ['', '', '', '']);
});

test('ignores text and links inside site nav, header, footer and [data-shell]', () => {
  const r = extractSeo(page('', `
    <nav>one two three <a href="/games/Nav.html">four</a></nav>
    <header class="site">five six</header>
    <div data-shell="side"><a href="/games/Side.html">seven</a> <div>eight <span>nine</span></div> ten</div>
    <main>alpha beta gamma <a href="/games/Main.html">delta</a> epsilon</main>
    <footer>eleven <a href="/games/Foot.html">twelve</a></footer>`));
  assert.equal(r.words, 5);
  assert.deepEqual(r.gameLinks, ['/games/Main.html']);
});

test('keeps a header or nav that sits inside main', () => {
  const r = extractSeo(page('', `
    <main><header class="abt-hero">About us</header>
    <nav class="game-breadcrumb"><a href="/games/Slope.html">Slope</a></nav></main>`));
  assert.equal(r.words, 3);
  assert.deepEqual(r.gameLinks, ['/games/Slope.html']);
});

test('ignores script and style text but keeps noscript links', () => {
  const r = extractSeo(page('<style>p { color: red }</style>', `
    <main>one<script>var a = "<a href='/games/Js.html'>x</a> two three";</script>
    <noscript><a href="/games/NoJs.html">No Js</a></noscript></main>`));
  assert.equal(r.words, 3);
  assert.deepEqual(r.gameLinks, ['/games/NoJs.html']);
});

test('parses JSON-LD and normalises whitespace', () => {
  const r = extractSeo(page(
    `<script type="application/ld+json">{"@type":"VideoGame","name":"a  \\n b","x":[" c "]}</script>
     <script type='application/ld+json'>{"@type":"FAQPage"}</script>`, '<main></main>'));
  assert.deepEqual(r.jsonld, [{ '@type': 'VideoGame', name: 'a b', x: ['c'] }, { '@type': 'FAQPage' }]);
});

test('resolves relative game links', () => {
  const a = extractSeo(page('', '<main><a href="games/Slope.html">s</a></main>'), '/unblocked-games-66.html');
  const b = extractSeo(page('', '<main><a href="../games/Slope.html?x=1#top">s</a></main>'), '/games/cat-x.html');
  const c = extractSeo(page('', '<main><a href="https://ubghyper.github.io/games/Slope.html">s</a> <a href="https://example.com/games/Other.html">o</a></main>'));
  assert.deepEqual(a.gameLinks, ['/games/Slope.html']);
  assert.deepEqual(b.gameLinks, ['/games/Slope.html']);
  assert.deepEqual(c.gameLinks, ['/games/Slope.html']);
});

test('game links are sorted and unique', () => {
  const r = extractSeo(page('', '<main><a href="/games/b.html">b</a><a href="/games/a.html">a</a><a href="/games/b.html">b</a></main>'));
  assert.deepEqual(r.gameLinks, ['/games/a.html', '/games/b.html']);
});

test('returns every h1', () => {
  const r = extractSeo(page('', '<main><h1 class="x">Drive <span>Mad</span></h1><h1>Second</h1></main>'));
  assert.deepEqual(r.h1, ['Drive Mad', 'Second']);
});

// A crawler reading the raw HTML sees spans as inline: "<span>Games:</span><span>Play</span>" is "Games:Play", whatever
// the CSS does later. Reading tags as spaces hid three landing-page h1s that lost a space (final review).
test('an h1 reads as raw text: adjacent inline tags add no space, <br> does', () => {
  const r = extractSeo(page('', '<main><h1><span>Free Online Games:</span><span>Play 720+</span></h1><h1>One<br>Two</h1></main>'));
  assert.deepEqual(r.h1, ['Free Online Games:Play 720+', 'One Two']);
});
