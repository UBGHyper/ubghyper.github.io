/* Category pages (/games/cat-*.html): sort, card size and Random over the cards gen-cat-pages.js wrote.
   Every card is in the HTML (search engines follow each one), so this only reorders them. The in-grid ad row
   (.lb-infeed) sits in grid row 3 by CSS and is never moved: moving it would reload the ad. */
(function () {
  'use strict';
  var grid = document.getElementById('gamesGrid');
  if (!grid) return;
  var cards = function () { return [].slice.call(grid.querySelectorAll(':scope > .lb-card')); };
  var original = cards();
  var infeed = grid.querySelector(':scope > .lb-infeed');
  var urlOf = function (card) {
    var m = (card.querySelector('a').getAttribute('href') || '').match(/\/games\/([^/?#]+)\.html/);
    return m ? decodeURIComponent(m[1]) : '';
  };
  var nameOf = function (card) { return card.querySelector('.lb-name').textContent; };

  function place(list) {
    list.forEach(function (c) { grid.insertBefore(c, infeed); });
  }

  function press(group, btn) {
    [].forEach.call(group.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
  }

  // "Newest": games marked new first, the order kept otherwise (the homepage's rule, app.js).
  var newSet = null;
  function newest() {
    if (newSet) return Promise.resolve(newSet);
    return loadGamesList().then(function (list) {
      newSet = new Set(list.filter(function (g) { return g && g.new; }).map(function (g) { return g.url; }));
      return newSet;
    });
  }

  function sortBy(kind) {
    if (kind === 'az') return Promise.resolve(original.slice().sort(function (a, b) { return nameOf(a).localeCompare(nameOf(b)); }));
    if (kind === 'new') {
      return newest().then(function (set) {
        var fresh = original.filter(function (c) { return set.has(urlOf(c)); });
        return fresh.concat(original.filter(function (c) { return !set.has(urlOf(c)); }));
      });
    }
    return Promise.resolve(original.slice());
  }

  document.addEventListener('click', function (e) {
    var s = e.target.closest('[data-sort]');
    if (s) {
      press(s.parentNode, s);
      sortBy(s.dataset.sort).then(place, function () { /* games list unavailable: leave the order */ });
      return;
    }
    if (e.target.closest('#vGrid, #vDense')) {
      var dense = !!e.target.closest('#vDense');
      grid.classList.toggle('dense', dense);
      press(e.target.closest('.lb-seg'), document.getElementById(dense ? 'vDense' : 'vGrid'));
      return;
    }
    if (e.target.closest('[data-random]')) {
      var list = cards();
      if (!list.length) return;
      location.assign(list[Math.floor(Math.random() * list.length)].querySelector('a').getAttribute('href'));
    }
  });
})();
