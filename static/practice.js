/* Practice: ten random questions from all ready lessons, or from one subject. */
(function () {
  'use strict';
  var host = document.getElementById('quiz'), subject = new URLSearchParams(location.search).get('s') || '', lastSeen = {};
  function start() {
    var pool = window.BANK.filter(function (q) { return !subject || q.s === subject; });
    // questions not seen in this visit come first
    pool = khyShuffle(pool).sort(function (a, b) { return (lastSeen[a.q] || 0) - (lastSeen[b.q] || 0); }).slice(0, 10);
    pool.forEach(function (q) { lastSeen[q.q] = (lastSeen[q.q] || 0) + 1; });
    KhyQuiz(host, pool, { again: 'ده سؤال دیگر', onAgain: start, links: [['درس‌های آماده', '/lessons']],
      ask: function (missed) { return '/tutor?say=' + encodeURIComponent('در تمرین، این موضوع‌ها را غلط کردم: ' + missed.map(function (m) { return m.t; }).filter(function (t, i, a) { return a.indexOf(t) === i; }).slice(0, 4).join('، ') + '. کمکم کن یاد بگیرم.'); } });
  }
  var f = document.getElementById('pr-subs');
  f.addEventListener('subject', function (e) { subject = e.detail; start(); });
  if (subject && f.querySelector('[data-s="' + CSS.escape(subject) + '"]')) f.querySelector('[data-s="' + CSS.escape(subject) + '"]').click(); else { subject = ''; start(); }
})();
