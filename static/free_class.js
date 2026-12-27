/* The free class: sentences arrive one by one, each with its drawings. A sentence starts when its voice is here; the board then draws at
   the pace of that voice, and the next sentence waits until both are finished. Meanwhile the following voices are already being fetched. */
(function () {
  'use strict';
  var F = window.FREE, $ = function (id) { return document.getElementById(id); };
  var board = null, queue = [], turn = 0, now = null, asking = false, ctl = null, started = false, T = {};
  var pen = window.KB.Sound ? new window.KB.Sound('marker') : null;
  var audio = new Audio(), devVoice = null, synth = window.speechSynthesis;
  var SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
  var MSG = { limit: 'سهمیهٔ رایگان فعلاً تمام شده است. کمی بعد دوباره بپرسید.', key: 'کلید گوگل قبول نشد. کلید را در فایل ‎.env ببینید.',
    old: 'این صنف در جای دیگری باز شده است. صفحه را تازه کنید.', busy: 'سرویس رایگان گوگل فعلاً مصروف است. یک دقیقه بعد دوباره بپرسید.', empty: 'استاد جواب روشنی نداد. لطفاً سؤال را کمی دیگر بپرسید.' };

  function pickVoice() { devVoice = synth ? synth.getVoices().filter(function (v) { return /^(fa|prs)/i.test(v.lang); })[0] || null : null; mode(); }
  function mode() {
    $('mode').textContent = (F.brain ? 'جواب زنده' : 'جواب نمونه (بدون کلید گوگل، هر سؤال همین جواب را دارد)') + ' · ' +
      (F.voice ? 'صدای Azure' : devVoice ? 'صدای دستگاه' : 'بدون صدا');
  }
  function cap(t) { if (window.MathDir) window.MathDir.fill($('cap'), t); else $('cap').textContent = t; }
  function secs(ms) { return (ms / 1000).toFixed(1) + 's'; }
  function times() { $('times').textContent = T.beat ? (T.model || '') + ' · first sentence ' + secs(T.beat) + (T.voice ? ' · starts teaching ' + secs(T.voice) : '') + (T.done ? ' · all written ' + secs(T.done) : '') : ''; }
  function ui() { $('stop').hidden = !(now || queue.length || asking); }

  /* ── one sentence ── */
  function voiceOf(i) {
    if (!F.voice) return Promise.resolve('');
    var c = window.AbortController ? new AbortController() : null, tm = setTimeout(function () { if (c) c.abort(); }, 12000);
    return fetch('/api/free/voice/' + F.cls + '/' + i, c ? { signal: c.signal } : {}).then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); })
      .then(function (b) { return URL.createObjectURL(b); }).catch(function () { return ''; }).then(function (u) { clearTimeout(tm); return u; });
  }
  function length(url) {                                             // how long the voice is, before it starts
    return new Promise(function (res) {
      var ok = function () { clearTimeout(tm); res(isFinite(audio.duration) ? audio.duration : 0); }, tm = setTimeout(ok, 1500);
      audio.onloadedmetadata = ok; audio.onerror = ok; audio.src = url;
    });
  }
  function next() {
    if (now || !queue.length) { ui(); return; }
    var it = now = queue.shift(), my = turn; ui();
    it.voice.then(function (url) {
      if (my !== turn) return;
      return (url ? length(url) : Promise.resolve(0)).then(function (d) {
        if (my !== turn) return;
        var say = it.beat.say; it.drawn = false; it.said = true;
        var said = function () { if (now === it && !it.said) { it.said = true; clearTimeout(it.guard); finish(it); } };
        board.setSpeed(d ? window.KB.speechSecs(say) / d : 1);       // the board writes as fast as this voice speaks
        if (url) {
          it.said = false; audio.onended = said; audio.onerror = said;
          it.guard = setTimeout(said, ((d || 15) + 4) * 1000);
          var p = audio.play(); if (p && p.catch) p.catch(said);
        } else if (devVoice) {
          it.said = false; var u = new SpeechSynthesisUtterance(say); u.voice = devVoice; u.lang = devVoice.lang; u.onend = said; u.onerror = said;
          it.guard = setTimeout(said, (window.KB.speechSecs(say) * 2 + 4) * 1000); synth.speak(u);
        }
        if (T.voice == null) { T.voice = performance.now() - T.t0; times(); }
        cap(say);
        var n = board.lesson.scenes.length, sc = { say: say, do: it.beat.do || [] }; if (it.beat.clear && board.world.length + board.anims.length) sc.clear = true;
        board.atEnd = false; board.setTimeline(n, [sc]); it.at = n; board.gotoScene(n, true);
      });
    });
  }
  function finish(it) {
    if (now !== it || !it.drawn || !it.said) return;
    var my = turn; now = null;
    setTimeout(function () { if (my === turn) next(); }, 180); ui();
  }
  function hush() {                                                  // the student interrupts: stop the voice, finish the line being drawn
    turn++; queue = []; if (ctl) ctl.abort(); ctl = null; asking = false;
    audio.onended = audio.onerror = null; audio.pause(); if (synth) synth.cancel();
    if (now) { clearTimeout(now.guard); if (now.at != null) { board.pause(); board.completeScene(); } now = null; }
    ui();
  }

  /* ── a question ── */
  function begin() {
    if (started) return started;
    board = window.__board = new KB.Board($('board')); board.live = true; board.holdAtEnd = true; board.sound = pen;
    board.on('sceneEnd', function (k) { if (now && now.at === k) { now.drawn = true; finish(now); } });
    return (started = board.load({ v: 1, title: '', scenes: [] }));
  }
  function ask(q) {
    q = q.trim(); if (!q) return;
    if (pen) pen.start();
    try { audio.onended = audio.onerror = null; audio.src = SILENCE; var p = audio.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}      // inside the tap: phones allow sound only then
    if (board) hush(); else turn++;
    var my = turn, c = ctl = new AbortController(); asking = true; T = { t0: performance.now() }; times(); cap('استاد فکر می‌کند…'); ui();
    var fail = function (code) { if (my === turn) { asking = false; ctl = null; if (!now && !queue.length) cap(MSG[code] || 'ارتباط با استاد نشد. لطفاً دوباره بپرسید.'); ui(); } };
    begin().then(function () {
      return fetch('/api/free/ask', { method: 'POST', signal: c.signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cls: F.cls, q: q, model: $('model').value, shown: board.lesson.scenes.length }) });
    }).then(function (r) {
      if (!r.ok) return r.json().catch(function () { return {}; }).then(function (d) { fail(d.error || (r.status === 429 ? 'limit' : '')); });
      var rd = r.body.getReader(), dec = new TextDecoder(), buf = '';
      function got(o) {
        if (my !== turn) return;
        if (o.type === 'beat') { if (T.beat == null) { T.beat = performance.now() - T.t0; T.model = o.model; } queue.push({ beat: o.beat, voice: voiceOf(o.i) }); next(); }
        else if (o.type === 'done') { T.done = performance.now() - T.t0; }
        else if (o.type === 'error') fail(o.code);
        else if (window.console) console.warn('free class', JSON.stringify(o));
        times();
      }
      return (function read() {
        return rd.read().then(function (x) {
          buf += x.done ? dec.decode() : dec.decode(x.value, { stream: true });
          var ls = buf.split('\n'); buf = ls.pop();
          ls.forEach(function (l) { if (l.trim()) got(JSON.parse(l)); });
          if (!x.done) return read();
          if (my === turn) { asking = false; ctl = null; if (T.beat == null && $('cap').textContent === 'استاد فکر می‌کند…') fail('empty'); ui(); }
        });
      })();
    }).catch(function (e) { if (e.name !== 'AbortError') { if (window.console) console.warn('free class', e); fail(''); } });
  }
  $('form').onsubmit = function (e) { e.preventDefault(); var v = $('q').value; $('q').value = ''; ask(v); };
  $('snd').onchange = function () { if (pen) pen.on = this.checked; };
  $('stop').onclick = function () { hush(); };

  /* ── speaking (the browser's own recognition, free) ── */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, rec = null;
  $('mic').hidden = !SR;
  $('mic').onclick = function () {
    if (rec) { rec.stop(); return; }
    if (board) hush();
    var r = rec = new SR(), heard = ''; r.lang = 'fa-IR'; r.interimResults = true; r.continuous = false;
    r.onresult = function (e) { heard = [].map.call(e.results, function (x) { return x[0].transcript; }).join(' '); $('q').value = heard; };
    r.onerror = function (e) { if (e.error !== 'aborted') cap(e.error === 'not-allowed' ? 'اجازهٔ میکروفون داده نشده است. می‌توانید بنویسید.' : 'صدا شنیده نشد. دوباره بگویید یا بنویسید.'); };
    r.onend = function () { rec = null; $('mic').setAttribute('aria-pressed', 'false'); if (heard.trim()) { $('q').value = ''; ask(heard); } };
    $('mic').setAttribute('aria-pressed', 'true'); cap('بگویید، می‌شنوم…');
    try { r.start(); } catch (e) { rec = null; $('mic').setAttribute('aria-pressed', 'false'); }
  };
  if (synth) { synth.onvoiceschanged = pickVoice; } pickVoice();
})();
