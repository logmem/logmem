// skills-filter.js: interactive category filter, search, and copy-prompt actions for /skills.
(function () {
  'use strict';

  var pills = Array.prototype.slice.call(document.querySelectorAll('[data-skill-cat]'));
  var search = document.getElementById('skills-search');
  var cards = Array.prototype.slice.call(document.querySelectorAll('.agent-grid [data-skill]'));
  var countEl = document.getElementById('skills-count');
  var statusEl = document.getElementById('skills-status');
  var activeCat = 'all';

  function applyFilter() {
    var q = search ? search.value.trim().toLowerCase() : '';
    var shown = 0;
    cards.forEach(function (card) {
      var cat = card.getAttribute('data-cat') || '';
      var hay = (card.textContent || '').toLowerCase();
      var okCat = activeCat === 'all' || cat === activeCat;
      var okSearch = !q || hay.indexOf(q) !== -1;
      var vis = okCat && okSearch;
      card.hidden = !vis;
      if (vis) shown += 1;
    });
    if (countEl) {
      countEl.textContent = shown + ' of ' + cards.length + ' skills';
    }
  }

  pills.forEach(function (btn) {
    btn.addEventListener('click', function () {
      activeCat = btn.getAttribute('data-skill-cat') || 'all';
      pills.forEach(function (b) {
        b.setAttribute('aria-pressed', String(b === btn));
      });
      applyFilter();
    });
  });

  if (search) {
    search.addEventListener('input', applyFilter);
  }

  document.querySelectorAll('[data-copy-skill]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var name = btn.getAttribute('data-copy-skill');
      if (!name) return;
      var prompt = 'Read https://logmem.si/skills/' + name + '/SKILL.md before starting.';
      var done = function () {
        var prev = btn.textContent;
        btn.textContent = 'Copied!';
        if (statusEl) statusEl.textContent = 'Copied prompt for ' + name + '.';
        window.setTimeout(function () {
          btn.textContent = prev || 'Copy prompt';
        }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(prompt).then(done).catch(done);
      } else {
        done();
      }
    });
  });

  applyFilter();
})();
