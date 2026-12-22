/* Ready lessons, shared by the list, the lesson and the practice page: what was finished (on this phone, and in the account when signed in),
   the subject filter, and the installable app's worker. */
(function () {
  'use strict';
  var KEY = 'khy_lessons';
  function read() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function write(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }
  var L = window.KhyLessons = {
    get: read,
    seen: function (slug, i, n) { var d = read(); d[slug] = d[slug] || {}; d[slug].at = i; d[slug].n = n; d[slug].when = Date.now(); if (i >= n - 1) d[slug].end = 1; write(d); },
    score: function (slug, pct) { var d = read(); d[slug] = d[slug] || {}; d[slug].best = Math.max(d[slug].best || 0, pct); d[slug].end = 1; write(d); },
    event: function (slug, kind, right) {
      return fetch('/api/lesson/event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: slug, kind: kind, right: right || 0 }) })
        .then(function (r) { return r.json(); }).catch(function () { return {}; });
    }
  };
  var fa = function (n) { return String(n).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[d]; }); };

  function paint() {
    var d = read(), last = null;
    document.querySelectorAll('.lc').forEach(function (c) {
      var s = d[c.dataset.slug], b = c.querySelector('.lc-done'); if (!s) return;
      if (s.best != null) { b.textContent = '٪' + fa(s.best); b.textContent = fa(s.best) + '٪'; b.hidden = false; c.classList.add('done'); }
      else if (s.end) { b.textContent = 'دیده‌شده'; b.hidden = false; }
      if (s.when && !s.end && s.at > 0 && (!last || s.when > d[last.dataset.slug].when)) last = c;
    });
    var r = document.getElementById('ls-resume');
    if (r && last) { r.href = last.getAttribute('href') + '#' + (d[last.dataset.slug].at + 1); r.textContent = 'ادامهٔ «' + last.querySelector('.lc-t').textContent + '» از بخش ' + fa(d[last.dataset.slug].at + 1); r.hidden = false; }
  }
  if (document.querySelector('.lc')) {
    paint();
    fetch('/api/lesson/done').then(function (r) { return r.json(); }).then(function (x) {
      var d = read(), ch = false; Object.keys(x.done || {}).forEach(function (k) { d[k] = d[k] || {}; if ((d[k].best || -1) < x.done[k]) { d[k].best = x.done[k]; d[k].end = 1; ch = true; } });
      if (ch) { write(d); paint(); }
    }).catch(function () {});
  }

  var f = document.querySelector('.ls-filter'), grid = document.getElementById('ls-grid');
  if (f) f.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    f.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
    if (b.scrollIntoView) b.scrollIntoView({ block: 'nearest', inline: 'center' });
    if (grid) grid.querySelectorAll('.lc').forEach(function (c) { c.hidden = !!b.dataset.s && c.dataset.s !== b.dataset.s; });
    f.dispatchEvent(new CustomEvent('subject', { detail: b.dataset.s }));
  });
  var say = document.querySelector('.ls-more form');
  if (say) say.addEventListener('submit', function (e) { if (!say.say.value.trim()) e.preventDefault(); });
})();
