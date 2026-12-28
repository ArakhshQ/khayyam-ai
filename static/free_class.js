/* The free class: sentences arrive one by one, each with its drawings. A sentence starts when its voice is here; the board then draws at
   the pace of that voice, and the next sentence waits until both are finished. Meanwhile the following voices are already being fetched. */
(function () {
  'use strict';
  var F = window.FREE, $ = function (id) { return document.getElementById(id); };
  var board = null, queue = [], turn = 0, now = null, asking = false, ctl = null, started = false, T = {};
  var pen = window.KB.ChalkSound ? new window.KB.ChalkSound() : null, spot = null, chip = null, holdTill = 0, holdT = 0;      // spot: what the student circled just now
  var audio = new Audio(), devVoice = null, synth = window.speechSynthesis;
  var SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
  var MSG = { limit: 'سهمیهٔ رایگان فعلاً تمام شده است. کمی بعد دوباره بپرسید.', key: 'کلید گوگل قبول نشد. کلید را در فایل ‎.env ببینید.',
    old: 'این صنف در جای دیگری باز شده است. صفحه را تازه کنید.', busy: 'سرویس رایگان گوگل فعلاً مصروف است. یک دقیقه بعد دوباره بپرسید.', empty: 'استاد جواب روشنی نداد. لطفاً سؤال را کمی دیگر بپرسید.' };

  function pickVoice() { devVoice = synth ? synth.getVoices().filter(function (v) { return /^(fa|prs)/i.test(v.lang); })[0] || null : null; mode(); }
  function mode() {
    $('mode').textContent = (F.brain ? 'جواب زنده' : 'جواب نمونه (بدون کلید گوگل، هر سؤال همین جواب را دارد)') + ' · ' +
      (F.voice ? 'صدای Azure' : devVoice ? 'صدای دستگاه' : 'بدون صدا');
  }
  /* the caption lights up word by word with the voice */
  var words = [];
  function capWords(say, at) {
    var box = $('cap'); box.textContent = ''; words = [];
    say.split(/(\s+)/).reduce(function (i, w) {
      if (w.trim()) { var s = document.createElement('span'); s.textContent = w; box.appendChild(s); words.push([at(i), s]); } else if (w) box.appendChild(document.createTextNode(w));
      return i + w.length;
    }, 0);
  }
  function light(t) { for (var i = 0; i < words.length; i++) { var on = t >= words[i][0] - .04, last = i + 1 === words.length || t < words[i + 1][0] - .04; words[i][1].className = on ? (last ? 'now' : 'said') : ''; } }
  function samplesOf(blob) {                                         // the sound itself, to see when each word is spoken
    var OA = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OA || !blob.arrayBuffer) return Promise.resolve(null);
    return blob.arrayBuffer().then(function (b) { return new Promise(function (ok) { new OA(1, 1, 24000).decodeAudioData(b, ok, function () { ok(null); }); }); }).catch(function () { return null; });
  }
  function cap(t) { words = []; if (window.MathDir) window.MathDir.fill($('cap'), t); else $('cap').textContent = t; }
  function secs(ms) { return (ms / 1000).toFixed(1) + 's'; }
  function times() { $('times').textContent = T.beat ? (T.model || '') + ' · first sentence ' + secs(T.beat) + (T.voice ? ' · starts teaching ' + secs(T.voice) : '') + (T.done ? ' · all written ' + secs(T.done) : '') : ''; }
  function ui() { $('stop').hidden = !(now || queue.length || asking); }

  /* ── one sentence ── */
  function voiceOf(i) {
    if (!F.voice) return Promise.resolve({ url: '' });
    var c = window.AbortController ? new AbortController() : null, tm = setTimeout(function () { if (c) c.abort(); }, 12000);
    return fetch('/api/free/voice/' + F.cls + '/' + i, c ? { signal: c.signal } : {}).then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); })
      .then(function (b) { return samplesOf(b).then(function (s) { return { url: URL.createObjectURL(b), pcm: s }; }); }).catch(function () { return { url: '' }; }).then(function (u) { clearTimeout(tm); return u; });
  }
  function length(url) {                                             // how long the voice is, before it starts
    return new Promise(function (res) {
      var ok = function () { clearTimeout(tm); res(isFinite(audio.duration) ? audio.duration : 0); }, tm = setTimeout(ok, 1500);
      audio.onloadedmetadata = ok; audio.onerror = ok; audio.src = url;
    });
  }
  function next() {
    if (now || !queue.length) { ui(); return; }
    var wait = queue[0].first ? 0 : holdTill - performance.now(); clearTimeout(holdT); if (wait > 0) { holdT = setTimeout(next, wait + 20); return; }      // the student is pointing or typing: he waits for the question
    var it = now = queue.shift(), my = turn; ui();
    it.voice.then(function (v) {
      if (my !== turn) return;
      var url = v.url, pcm = v.pcm;
      return (url ? length(url) : Promise.resolve(0)).then(function (d) {
        if (pcm) d = pcm.duration;
        if (my !== turn) return;
        var say = it.beat.say; it.drawn = false; it.said = true;
        var said = function () { if (now === it && !it.said) { it.said = true; clearTimeout(it.guard); finish(it); } };
        var full = window.KB.speechSecs(say), len = d || full, speed = d ? window.KB.clamp(full / d, .5, 2) : 1;
        board.setSpeed(speed);                                       // the board writes as fast as this voice speaks
        var at = window.KB.voiceMap ? window.KB.voiceMap(say, pcm ? pcm.getChannelData(0) : null, pcm ? pcm.sampleRate : 0, len) : function (i) { return len * i / (say.length || 1); };
        var ops = (it.beat.do || []).map(function (o) { if (typeof o.cue !== 'number') return o; var c = {}; for (var k in o) c[k] = o[k]; c.t0 = Math.max(0, at(o.cue) - .08) * speed; return c; });
        var began = performance.now();
        // seconds of this sentence already spoken: from the sound itself when there is one
        var heard = function () { return url ? (audio.src === url && audio.currentTime > 0 && !audio.paused ? audio.currentTime : null) : (performance.now() - began) / 1000; };
        board.follow = url && say ? function () { var t = now === it && !it.said ? heard() : null; return t == null ? null : t * speed; } : null;
        clearInterval(T.tick); if (say) T.tick = setInterval(function () { if (now !== it) { clearInterval(T.tick); return; } var t = heard(); if (t != null) light(t); else if (it.said) light(1e6); }, 40);
        if (url) {
          it.said = false; audio.onended = said; audio.onerror = said;
          it.guard = setTimeout(said, ((d || 15) + 4) * 1000);
          var p = audio.play(); if (p && p.catch) p.catch(said);
        } else if (devVoice && say) {
          it.said = false; var u = new SpeechSynthesisUtterance(say); u.voice = devVoice; u.lang = devVoice.lang; u.onend = said; u.onerror = said;
          it.guard = setTimeout(said, (window.KB.speechSecs(say) * 2 + 4) * 1000); synth.speak(u);
        }
        if (say && T.voice == null) { T.voice = performance.now() - T.t0; times(); }
        if (say) capWords(say, at);
        var n = board.lesson.scenes.length, sc = { say: say, do: ops, page: it.beat.page || (it.beat.clear ? (it.first && n ? 'new' : true) : undefined), focus: it.beat.focus, resume: it.beat.resume, first: it.first };
        if (!ops.some(function (o) { return o.op === 'look' || o.op === 'spot'; }) && !it.beat.stay && board.home) board.home();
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
    clearTimeout(holdT); holdTill = 0; var cut = !!now && now.at != null && !(now.said && now.drawn);
    if (now) { clearTimeout(now.guard); if (now.at != null) { board.pause(); board.completeScene(); } now = null; }
    ui(); return cut;
  }

  /* ── the student circles something ── */
  var ASK = [['این چیست؟', 'این چیست؟'], ['چرا؟', 'چرا این‌طور است؟'], ['ساده‌تر', 'این را ساده‌تر بگویید'], ['مثال', 'یک مثال برای این بدهید']];
  function unspot() { spot = null; if (chip) chip.hidden = true; }
  function hold(ms) { holdTill = Math.max(holdTill, performance.now() + ms); }
  function onPoint(p) {
    if (!p) { unspot(); return; } spot = p; hold(9000); clearTimeout(T.chip); T.chip = setTimeout(function () { if (spot === p && !$('q').value.trim()) unspot(); }, 14000);
    if (!chip) {
      chip = document.createElement('div'); chip.className = 'fc-chip'; chip.dir = 'rtl'; var l = document.createElement('b'); chip.appendChild(l); chip.name = l;
      ASK.forEach(function (a) { var b = document.createElement('button'); b.type = 'button'; b.textContent = a[0]; b.onclick = function () { ask(a[1]); }; chip.appendChild(b); });
      var x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', 'بستن'); x.onclick = function () { unspot(); holdTill = 0; next(); }; chip.appendChild(x); $('board').appendChild(chip);
    }
    var t = p.part || (/^(note|head|arr|tie)$/.test(p.op) ? p.text : p.op === 'eq' ? 'فورمول' : 'رسم'); chip.name.textContent = 'دربارهٔ «' + (t.length > 26 ? t.slice(0, 25) + '…' : t) + '»'; chip.hidden = false;
    var b = p.box, c = board.cam, u = board.u * c.z, w = $('board').clientWidth, h = $('board').clientHeight, cw = chip.offsetWidth || 360, y = (b[1] + b[3] - c.y) * u + 14; if (y > h - 60) y = Math.max(8, (b[1] - c.y) * u - 62);
    chip.style.left = Math.max(8, Math.min(w - cw - 22, (b[0] + b[2] / 2 - c.x) * u - cw / 2)) + 'px'; chip.style.top = y + 'px';
  }

  /* ── a question ── */
  function begin() {
    if (started) return started;
    board = window.__board = new KB.Board($('board')); board.live = true; board.holdAtEnd = true; board.sound = pen;
    board.on('point', onPoint); board.on('sceneEnd', function (k) { if (now && now.at === k) { now.drawn = true; finish(now); } });
    return (started = board.load({ v: 1, title: '', scenes: [] }));
  }
  function ask(q) {
    q = q.trim(); if (!q) return; var pt = spot, cut = false, lead = true; unspot();
    if (pen) pen.start();
    try { audio.onended = audio.onerror = null; audio.src = SILENCE; var p = audio.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}      // inside the tap: phones allow sound only then
    if (board) cut = hush(); else turn++;
    var my = turn, c = ctl = new AbortController(); asking = true; T = { t0: performance.now() }; times(); cap('استاد فکر می‌کند…'); ui();
    var fail = function (code) { if (my === turn) { asking = false; ctl = null; if (!now && !queue.length) cap(MSG[code] || 'ارتباط با استاد نشد. لطفاً دوباره بپرسید.'); ui(); } };
    begin().then(function () {
      return fetch('/api/free/ask', { method: 'POST', signal: c.signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cls: F.cls, q: q, model: $('model').value, shown: board.lesson.scenes.length, cut: cut, point: pt ? { id: pt.id, part: pt.part, ids: pt.ids } : null }) });
    }).then(function (r) {
      if (!r.ok) return r.json().catch(function () { return {}; }).then(function (d) { fail(d.error || (r.status === 429 ? 'limit' : '')); });
      var rd = r.body.getReader(), dec = new TextDecoder(), buf = '';
      function got(o) {
        if (my !== turn) return;
        if (o.type === 'beat') { if (T.beat == null) { T.beat = performance.now() - T.t0; T.model = o.model; } queue.push({ first: lead, beat: o.beat, voice: o.beat.say ? voiceOf(o.i) : Promise.resolve({ url: '' }) }); lead = false; next(); }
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
  $('q').oninput = function () { if (this.value.trim()) hold(6000); };      // someone who begins to type wants to say something
  $('snd').onchange = function () { if (pen) pen.on = this.checked; };
  $('stop').onclick = function () { hush(); };

  /* ── speaking ──
     The page records the question and stops by itself when the student is silent; Azure turns it into text (free plan). Without Azure, or when its
     free hours are used up, the browser's own recognition is tried: not every browser has it. */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, mic = null, azure = F.voice;
  var AC = window.AudioContext || window.webkitAudioContext, canRecord = !!(AC && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  $('mic').hidden = !SR && !canRecord;
  function micUi(on, text) { $('mic').setAttribute('aria-pressed', on ? 'true' : 'false'); $('mic').textContent = text || 'گپ زدن'; }
  // he holds his breath while the student speaks; when nothing was said he simply goes on
  function wait() { hold(40000); clearTimeout(T.chip); if (now) clearTimeout(now.guard); audio.pause(); if (synth) synth.pause(); if (board) board.pause(); }
  function goOn() { holdTill = 0; if (synth) synth.resume(); if (now) { if (now.at != null && board && !now.drawn) board.play(); if (!now.said && audio.src && audio.paused && !audio.ended) { var it = now, p = audio.play(); it.guard = setTimeout(function () { if (now === it && !it.said && audio.onended) audio.onended(); }, 25000); if (p && p.catch) p.catch(function () { if (audio.onended) audio.onended(); }); } } else next(); }
  function heard(t) { mic = null; micUi(false); t = (t || '').trim(); if (t) { if (synth) synth.resume(); $('q').value = ''; ask(t); } else goOn(); return !!t; }
  function wav(parts, rate) {                                          // everything recorded -> 16 kHz, 16 bit, one channel
    var n = parts.reduce(function (a, p) { return a + p.length; }, 0), all = new Float32Array(n), at = 0, k = rate / 16000, m = Math.floor(n / k), v = new DataView(new ArrayBuffer(44 + m * 2)), i;
    parts.forEach(function (p) { all.set(p, at); at += p.length; }); function str(o, s) { for (var j = 0; j < s.length; j++) v.setUint8(o + j, s.charCodeAt(j)); }
    str(0, 'RIFF'); v.setUint32(4, 36 + m * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, m * 2, true);
    for (i = 0; i < m; i++) { var a = Math.floor(i * k), b = Math.max(a + 1, Math.floor((i + 1) * k)), s = 0; for (var j = a; j < b; j++) s += all[j] || 0; s = Math.max(-1, Math.min(1, s / (b - a))); v.setInt16(44 + i * 2, s * 32767, true); }
    return new Blob([v], { type: 'audio/wav' });
  }
  function record() {
    var me = mic = { stop: function () { me.off = true; } }; micUi(true, '…'); cap('مرورگر اجازهٔ میکروفون را می‌پرسد. لطفاً «Allow» را بزنید.');
    navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).then(function (st) {
      if (me.off) { st.getTracks().forEach(function (t) { t.stop(); }); heard(''); return; }
      var ac = new AC(), src = ac.createMediaStreamSource(st), pr = ac.createScriptProcessor(4096, 1, 1), mute = ac.createGain(), parts = [], t0 = 0, floor = 1, loud = 0, quiet = 0, talked = false, ended = false; mute.gain.value = 0; if (ac.resume) ac.resume();
      cap('بگویید، می‌شنوم…'); micUi(true, 'تمام شد');
      function end() {
        if (ended) return; ended = true; clearTimeout(limit); pr.onaudioprocess = null; src.disconnect(); pr.disconnect(); st.getTracks().forEach(function (t) { t.stop(); }); var rate = ac.sampleRate; ac.close(); $('mic').style.boxShadow = '';
        if (!parts.length || !talked && !me.off) { heard(''); cap('صدا شنیده نشد. نزدیک‌تر به میکروفون بگویید، یا بنویسید.'); return; }
        micUi(true, '…'); cap('یک لحظه…'); me.stop = function () {};
        fetch('/api/free/hear', { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: wav(parts, rate) }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) throw new Error(d.error || r.status); return d.text; }); })
          .then(function (t) { if (!heard(t)) cap('نفهمیدم چه گفتید. لطفاً یک بار دیگر بگویید، یا بنویسید.'); })
          .catch(function (e) { if (window.console) console.warn('hear', e.message); heard(''); if (SR && /off|limit|hear/.test(e.message)) { azure = false; cap('لطفاً یک بار دیگر دکمه را بزنید و بگویید.'); } else cap('صدا به متن تبدیل نشد. لطفاً بنویسید.'); });
      }
      var limit = setTimeout(end, 21000); me.stop = function () { me.off = true; end(); };
      pr.onaudioprocess = function (e) {
        var d = e.inputBuffer.getChannelData(0), s = 0, i, dt = d.length / ac.sampleRate; for (i = 0; i < d.length; i++) s += d[i] * d[i]; s = Math.sqrt(s / d.length); parts.push(new Float32Array(d)); t0 += dt;
        floor = Math.min(floor * 1.01 + 1e-6, Math.max(s, .0008)); var on = s > Math.max(.008, floor * 3); loud = on ? loud + dt : loud; quiet = on ? 0 : quiet + dt; if (loud > .25) talked = true;
        $('mic').style.boxShadow = '0 0 0 ' + Math.min(12, s * 130).toFixed(1) + 'px rgba(226, 189, 98, .45)';      // the button breathes with the voice: it does hear you
        if (talked && quiet > 1.5 || !talked && t0 > 9 || t0 > 19.8) end();
      };
      src.connect(pr); pr.connect(mute); mute.connect(ac.destination);
    }).catch(function (e) {
      heard(''); cap(/NotAllowed|Security/.test(e.name) ? 'میکروفون بسته است. روی قفل کنار آدرس سایت بزنید و Microphone را Allow کنید.' : /NotFound|Overconstrained/.test(e.name) ? 'میکروفونی پیدا نشد. می‌توانید بنویسید.' : 'میکروفون باز نشد. شاید برنامهٔ دیگری آن را گرفته است.');
    });
  }
  function browserMic() {
    var r = mic = new SR(), said = '', live = false, bad = false, tm = setTimeout(function () { if (!live) { bad = true; r.onend = null; try { r.abort(); } catch (e) { void e; } heard(''); cap('این مرورگر صدا را به متن تبدیل نمی‌کند. با Chrome امتحان کنید، یا بنویسید.'); } }, 6000); r.lang = 'fa-IR'; r.interimResults = true; r.continuous = false;
    r.onaudiostart = function () { live = true; clearTimeout(tm); cap('بگویید، می‌شنوم…'); };
    r.onresult = function (e) { said = [].map.call(e.results, function (x) { return x[0].transcript; }).join(' '); $('q').value = said; };
    r.onerror = function (e) { bad = true; said = ''; T.mic = e.error === 'not-allowed' ? 'میکروفون بسته است. روی قفل کنار آدرس سایت بزنید و Microphone را Allow کنید.' : /network|service|language/.test(e.error) ? 'این مرورگر صدا را به متن تبدیل نمی‌کند. با Chrome امتحان کنید، یا بنویسید.' : 'صدا شنیده نشد. دوباره بگویید یا بنویسید.'; };
    r.onend = function () { clearTimeout(tm); heard(said); if (bad) cap(T.mic); };
    micUi(true); cap('بگویید، می‌شنوم…'); try { r.start(); } catch (e) { clearTimeout(tm); heard(''); }
  }
  $('mic').onclick = function () { if (mic) { mic.stop(); return; } if (pen) pen.start(); wait(); if (canRecord && (azure || !SR)) record(); else browserMic(); };
  if (synth) { synth.onvoiceschanged = pickVoice; } pickVoice();
})();
