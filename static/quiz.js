/* Four-choice questions, one at a time: a lesson's quiz and the practice page. KhyQuiz(host, questions, opts).
   A question is {q, a:[right, wrong, wrong, wrong], why, t?, l?}: the first answer is the right one and the choices are shuffled here. */
(function () {
  'use strict';
  var FA = '۰۱۲۳۴۵۶۷۸۹';
  window.khyFa = function (n) { return String(n).replace(/\d/g, function (d) { return FA[d]; }); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) fill(e, text); return e; }
  function fill(e, s) {                                                      // formulas and English keep their own left-to-right order
    s = String(s);
    if (!/[\u0600-\u06FF]/.test(s.replace(/[۰-۹٫]/g, ''))) { e.textContent = s; e.dir = 'ltr'; return; }
    if (window.MathDir) window.MathDir.fill(e, s); else e.textContent = s;
  }
  window.khyShuffle = function (list) {
    var a = list.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a;
  };

  window.KhyQuiz = function (host, questions, opts) {
    opts = opts || {};
    var at = 0, right = 0, missed = [];
    function clear() { host.textContent = ''; }
    function show(focus) {
      clear();
      var q = questions[at], done = false;
      if (opts.title) host.appendChild(el('h2', 'qz-h', opts.title));
      var top = el('div', 'qz-top'); top.appendChild(el('span', '', 'سؤال ' + khyFa(at + 1) + ' از ' + khyFa(questions.length)));
      if (q.t) top.appendChild(el('span', 'qz-topic', q.t));
      host.appendChild(top);
      var bar = el('div', 'qz-bar'), fillBar = el('i'); fillBar.style.width = (at / questions.length * 100) + '%'; bar.appendChild(fillBar); host.appendChild(bar);
      var qt = el('p', 'qz-q', q.q); qt.id = 'qz-q'; qt.tabIndex = -1; host.appendChild(qt);
      var box = el('div', 'qz-a'); box.setAttribute('role', 'group'); box.setAttribute('aria-labelledby', 'qz-q');
      var after = el('div', 'qz-after'); after.setAttribute('aria-live', 'polite');
      khyShuffle(q.a.map(function (t, i) { return { t: t, ok: i === 0 }; })).forEach(function (c) {
        var b = el('button', 'qz-c'); b.type = 'button'; b.appendChild(el('span', '', c.t)); b._ok = c.ok;
        b.onclick = function () {
          if (done) return; done = true;
          if (c.ok) right++; else missed.push(q);
          [].forEach.call(box.children, function (x) { x.disabled = true; if (x._ok) x.classList.add('ok'); });
          if (!c.ok) b.classList.add('no');
          var w = el('p', 'qz-why ' + (c.ok ? 'ok' : 'no')); w.appendChild(el('b', '', c.ok ? 'درست! ' : 'این بار نه. ')); w.appendChild(el('span', '', q.why)); after.appendChild(w);
          var n = el('button', 'btn btn-emerald', at + 1 < questions.length ? 'سؤال بعدی' : 'دیدن نتیجه'); n.type = 'button';
          n.onclick = function () { at++; if (at < questions.length) show(true); else finish(); };
          after.appendChild(n); fillBar.style.width = ((at + 1) / questions.length * 100) + '%'; n.focus({ preventScroll: true });
          if (n.getBoundingClientRect().bottom > innerHeight - 90) n.scrollIntoView({ block: 'center', behavior: 'smooth' });
        };
        box.appendChild(b);
      });
      host.appendChild(box); host.appendChild(after);
      if (focus) { qt.focus({ preventScroll: true }); if (host.getBoundingClientRect().top < 0) host.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
    }
    function finish() {
      clear();
      var pct = right / questions.length, r = el('div', 'qz-end');
      var h = el('h2', 'qz-h', right === questions.length ? 'آفرین! همه درست بود' : pct >= .7 ? 'خیلی خوب!' : 'هر بار بهتر می‌شود'); h.tabIndex = -1; r.appendChild(h);
      r.appendChild(el('p', 'qz-score', khyFa(right) + ' درست از ' + khyFa(questions.length)));
      var gained = el('p', 'qz-xp'); gained.hidden = true; r.appendChild(gained);
      if (missed.length && missed[0].l) {
        var links = {}, ul = el('div', 'qz-links'); r.appendChild(el('p', '', 'این درس‌ها را دوباره ببینید:'));
        missed.forEach(function (q) { if (links[q.l]) return; links[q.l] = 1; var a = el('a', 'chip', q.t); a.href = '/lessons/' + q.l; ul.appendChild(a); }); r.appendChild(ul);
      }
      var row = el('div', 'qz-row'), again = el('button', 'btn btn-emerald', opts.again || 'دوباره'); again.type = 'button';
      again.onclick = function () { if (opts.onAgain) opts.onAgain(); else { at = right = 0; missed = []; show(true); } };
      row.appendChild(again);
      if (missed.length && opts.ask) { var a = el('a', 'btn btn-gold', 'پرسیدن از استاد'); a.href = opts.ask(missed); row.appendChild(a); }
      (opts.links || []).forEach(function (l) { var x = el('a', 'btn btn-ghost', l[0]); x.href = l[1]; row.appendChild(x); });
      r.appendChild(row); host.appendChild(r); h.focus({ preventScroll: true });
      if (opts.onDone) opts.onDone(right, questions.length, function (xp) { if (xp > 0) { gained.textContent = khyFa(xp) + ' امتیاز تازه گرفتید'; gained.hidden = false; } });
    }
    show(false);
    return { missed: function () { return missed; } };
  };
})();
