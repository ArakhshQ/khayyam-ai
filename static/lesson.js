/* The player of a ready lesson: the real board, the teacher's recorded voice and the caption move together.
   A scene ends when BOTH the drawing and the voice are finished. Without sound (muted, offline, not recorded yet) the caption carries the lesson. */
(function () {
  'use strict';
  var D = window.LESSON, $ = function (id) { return document.getElementById(id); }, n = D.scenes.length;
  var board = null, at = 0, started = false, playing = false, boardDone = false, voiceDone = true, token = 0, gap = 0, ended = false, sentStart = false;
  var SPEEDS = [1, 1.25, 1.5, .75], speed = 1, quizOn = false;
  var audio = new Audio(); audio.preload = 'auto';
  var clips = {}, noVoice = !(D.voice || []).length, saver = !!(navigator.connection && navigator.connection.saveData);
  var sound = !noVoice; try { var s0 = localStorage.getItem('khy_lesson_sound'); if (s0 === '0' || (s0 == null && saver)) sound = false; } catch (e) {}
  // a moment of silence, played inside the first tap: phones only let a page speak after that
  var SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

  /* ── the voice ── */
  function clip(i) {
    if (i >= n || !D.voice[i]) return Promise.resolve('');
    if (!clips[i]) {
      var ctl = window.AbortController ? new AbortController() : null, tm = setTimeout(function () { if (ctl) ctl.abort(); }, 25000);
      clips[i] = fetch('/lessons/' + D.slug + '/voice/' + i + '.mp3?v=' + D.voice[i], ctl ? { signal: ctl.signal } : {}).then(function (r) {
        clearTimeout(tm); if (!r.ok) throw new Error(r.status); return r.blob();
      }).then(function (b) { return URL.createObjectURL(b); }).catch(function () { delete clips[i]; return ''; });
    }
    return clips[i];
  }
  audio.addEventListener('ended', function () { if (audio.dataset.i === String(at)) { voiceDone = true; maybeNext(); } });
  audio.addEventListener('error', function () { if (audio.dataset.i === String(at)) { voiceDone = true; maybeNext(); } });
  audio.addEventListener('timeupdate', function () { if (sound && !voiceDone && audio.duration > 0) caption(audio.currentTime / audio.duration); });

  /* ── the caption: one part of the sentence at a time ── */
  var parts = [], partAt = -1;
  function cut(say) {
    var out = [], cur = '';
    say.split(/(?<=[.!?؟؛:،])\s+/).forEach(function (p) { if (cur && (cur + ' ' + p).length > 95) { out.push(cur); cur = p; } else cur = cur ? cur + ' ' + p : p; });
    if (cur) out.push(cur);
    var tot = say.length, acc = 0; return out.map(function (t) { acc += t.length + 1; return { t: t, to: acc / tot }; });
  }
  function caption(q) {
    var k = 0; while (k < parts.length - 1 && q > parts[k].to) k++;
    if (k !== partAt && parts[k]) { partAt = k; if (window.MathDir) window.MathDir.fill($('cap'), parts[k].t); else $('cap').textContent = parts[k].t; }
  }

  /* ── playing ── */
  function ui() {
    $('player').classList.toggle('playing', playing); $('play').setAttribute('aria-label', playing ? 'توقف' : 'پخش');
    [].forEach.call($('steps').children, function (b, i) { b.classList.toggle('past', i < at || ended); b.classList.toggle('now', i === at && !ended); if (i === at) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    $('prev').disabled = !started || at === 0; $('next').disabled = !started || (at === n - 1 && ended);
  }
  function scene(i, go) {
    var my = ++token; clearTimeout(gap); at = i; ended = false; boardDone = false; voiceDone = true; playing = go !== false; audio.pause(); audio.dataset.i = '';
    parts = cut(D.scenes[i].say); partAt = -1; caption(0); ui(); KhyLessons.seen(D.slug, i, n);
    if (!playing) { board.gotoScene(i, false); return; }
    if (!sound) { board.gotoScene(i, true); return; }
    var slow = setTimeout(function () { if (my === token) $('wait').hidden = false; }, 700);
    // the voice of a scene is normally here already; the very first time it may still have to be recorded
    Promise.race([clip(i), new Promise(function (r) { setTimeout(function () { r(null); }, 9000); })]).then(function (url) {
      clearTimeout(slow); if (my !== token) return; $('wait').hidden = true;
      if (!playing) { board.gotoScene(i, false); return; }
      if (url && sound) { voiceDone = false; audio.dataset.i = String(i); audio.src = url; audio.playbackRate = speed; var p = audio.play(); if (p && p.catch) p.catch(function () { if (my === token) { voiceDone = true; maybeNext(); } }); }
      board.gotoScene(i, true);
      setTimeout(function () { if (my === token) clip(i + 1); }, 400);
    });
  }
  function maybeNext() {
    if (!playing || !boardDone || !voiceDone) return;
    var my = token; clearTimeout(gap);
    if (at >= n - 1) { finish(); return; }
    gap = setTimeout(function () { if (my === token && playing) scene(at + 1, true); }, (sound ? 650 : 1100) / speed);
  }
  function finish() {
    playing = false; ended = true; ui(); $('cap').textContent = 'درس تمام شد. حالا چند سؤال!';
    KhyLessons.seen(D.slug, n - 1, n); KhyLessons.event(D.slug, 'finish'); showQuiz(true);
  }
  function pause() { if (!playing) return; playing = false; clearTimeout(gap); audio.pause(); board.pause(); $('wait').hidden = true; ui(); }
  function play() {
    if (!started) return begin(0);
    if (ended) return scene(0, true);
    if (playing) return;
    playing = true; ui();
    if (boardDone && voiceDone) { maybeNext(); return; }
    if (audio.dataset.i !== String(at) && !boardDone) { scene(at, true); return; }
    if (!voiceDone) { var p = audio.play(); if (p && p.catch) p.catch(function () {}); }
    if (!boardDone) board.play();
  }
  function begin(i) {
    if (started) return; started = true;
    if (sound) { try { audio.src = SILENCE; var p = audio.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {} clip(i); }
    $('start').hidden = true; if (innerWidth < 700) $('player').scrollIntoView({ block: 'center', behavior: 'smooth' }); $('player').classList.add('on');
    board = window.__board = new KB.Board($('board')); board.holdAtEnd = true; board.setSpeed(speed);
    board.on('sceneEnd', function (k) { if (k === at) { boardDone = true; maybeNext(); } });
    board.on('time', function (t, dur) { if (!sound || voiceDone) caption(Math.min(1, t / Math.max(1, dur))); });
    board.load({ v: 1, title: D.title, auto: D.auto, digits: D.digits, scenes: D.scenes }).then(function () { scene(i, true); });
    if (!sentStart) { sentStart = true; KhyLessons.event(D.slug, 'start'); }
  }

  /* ── the quiz ── */
  function showQuiz(scroll) {
    var q = $('quiz');
    if (!quizOn) {
      quizOn = true;
      KhyQuiz(q, D.quiz, { title: q.dataset.title, links: [['تمرین بیشتر', '/practice?s=' + D.subject]],
        ask: function (missed) { return '/tutor?say=' + encodeURIComponent('در درس «' + D.title + '» این سؤال را غلط کردم: ' + missed[0].q + ' لطفاً این موضوع را از راه دیگری یادم بده.'); },
        onDone: function (right, total, xp) { KhyLessons.score(D.slug, Math.round(right / total * 100)); KhyLessons.event(D.slug, 'quiz', right).then(function (r) { xp(r.xp || 0); }); } });
    }
    if (scroll) { if (document.fullscreenElement) document.exitFullscreen(); setTimeout(function () { q.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 900); }
  }

  /* ── buttons ── */
  D.scenes.forEach(function (s, i) { var b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', 'بخش ' + khyFa(i + 1)); b.onclick = function () { if (!started) begin(i); else scene(i, true); }; $('steps').appendChild(b); });
  var from = Math.min(n, parseInt(location.hash.slice(1), 10) || 1) - 1;
  $('start').onclick = function () { begin(Math.max(0, from)); };
  $('play').onclick = function () { if (playing) pause(); else if (!started) begin(Math.max(0, from)); else play(); };
  $('board').addEventListener('click', function () { if (playing) pause(); else play(); });
  $('prev').onclick = function () { if (started) scene(Math.max(0, at - 1), true); };
  $('next').onclick = function () { if (!started) return; if (at < n - 1) scene(at + 1, true); else { audio.pause(); board.pause(); token++; finish(); } };
  $('speed').onclick = function () { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; $('speed').firstChild.textContent = khyFa(String(speed).replace('.', '٫')) + '×'; if (board) board.setSpeed(speed); audio.playbackRate = speed; };
  function soundUi() { $('voice').setAttribute('aria-pressed', sound ? 'true' : 'false'); $('voice').hidden = noVoice; }
  $('voice').onclick = function () {
    sound = !sound; try { localStorage.setItem('khy_lesson_sound', sound ? '1' : '0'); } catch (e) {} soundUi();
    if (!started) return;
    if (!sound) { audio.pause(); audio.dataset.i = ''; if (!voiceDone) { voiceDone = true; maybeNext(); } }
    else if (playing) scene(at, true);
  };
  var pl = $('player'), canFull = pl.requestFullscreen && document.fullscreenEnabled;
  $('full').hidden = !canFull; $('full').onclick = function () { if (document.fullscreenElement) document.exitFullscreen(); else pl.requestFullscreen().catch(function () {}); };
  document.addEventListener('keydown', function (e) {
    if (e.target.closest('input,textarea,button,a,summary') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === ' ' || e.key === 'k') { e.preventDefault(); $('play').click(); }
    else if (e.key === 'ArrowLeft') $('next').click(); else if (e.key === 'ArrowRight') $('prev').click();
  });
  document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); });
  $('sh-copy').onclick = function () { var b = this, u = location.origin + '/lessons/' + D.slug, ok = function () { b.textContent = 'کاپی شد'; setTimeout(function () { b.textContent = 'کاپی لینک'; }, 1800); }; if (navigator.clipboard) navigator.clipboard.writeText(u).then(ok).catch(function () { prompt('لینک درس', u); }); else prompt('لینک درس', u); };
  soundUi(); ui(); showQuiz(false);
  if ('serviceWorker' in navigator) navigator.serviceWorker.ready.then(function (r) { if (r.active) r.active.postMessage({ keep: '/lessons/' + D.slug }); }).catch(function () {});
})();
