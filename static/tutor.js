/* Tutor classroom: one continuous class on the whiteboard.
   The teacher writes the class a few short steps at a time (/api/class/*); this file plays them on the board, keeps the next steps
   ready before they are needed, takes the student's questions and answers at any moment, and saves the place so the class can
   continue another day. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var isMobile = function () { return window.matchMedia('(max-width: 860px)').matches; };
  var sidebarOpen = !isMobile();
  var board = null;
  var cls = null;            // the class on the board: { id, title, outline, step, status, done }
  var sampleOn = false;      // the built-in sample is showing (no server)
  var handUp = false;
  var busy = false;          // a message from the student is being answered
  var inflight = false;      // the next steps are being written
  var failures = 0;
  var spoken = {};           // step index -> true when its line should also appear in the conversation
  var stopAt = -1;           // step after which the class is saved and closed
  var closing = false;       // the class is being saved: nothing more is fetched or played
  var posTimer = 0, retryTimer = 0, delTimer = 0;
  var saved = [];            // the student's saved classes
  var live = null;           // the live voice session, when the class is spoken
  var liveAll = [];          // every beat the server has accepted for the live class, in order (the board may still be catching up)
  var liveWanted = !!window.__LIVE_VOICE && !!window.TutorLive;
  // The class voice of this week (or month) is used up: everything goes on in WRITING (the teacher writes on the board, the
  // student types). Nothing tries to connect the voice again until the allowance comes back or next week's part is used.
  var voiceOut = false;

  /* ───────── helpers ───────── */
  /* Status popups: one small pill per thing that is happening. A "busy" pill (spinner) stays until that thing is finished, then turns into
     a check mark ("ok") and leaves by itself; "warn" / "fail" stay a few seconds; "info" is a short note. delay = show a busy pill only if it
     lasts longer than that (so quick things do not flash); max = give up showing it after this long (never stuck forever). */
  var Stat = (function () {
    var stack = $('status-stack'), items = {}, seq = 0;
    function hide(key) {
      var it = items[key]; if (!it) return;
      clearTimeout(it.t); clearTimeout(it.d); delete items[key];
      if (!it.el) return;
      it.el.classList.remove('in'); it.el.classList.add('out');
      setTimeout(function () { if (it.el && it.el.parentNode) it.el.parentNode.removeChild(it.el); }, 380);
    }
    function paint(key, text, kind, ms) {
      var it = items[key]; if (!it) return;
      if (!it.el) {
        var el = document.createElement('div'); el.className = 'status';
        el.innerHTML = '<i class="st-ic" aria-hidden="true"></i><span class="st-tx"></span>';
        stack.appendChild(el); it.el = el;
        var kids = stack.children; while (kids.length > 4) { var first = kids[0]; for (var k in items) if (items[k].el === first) { delete items[k]; } first.parentNode.removeChild(first); }
        requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('in'); }); });
      }
      it.el.className = 'status in ' + kind;
      it.el.querySelector('.st-tx').textContent = text;
      clearTimeout(it.t); if (ms) it.t = setTimeout(function () { hide(key); }, ms);
    }
    function set(key, text, kind, ms, delay) {
      var it = items[key];
      if (!it) it = items[key] = { el: null, t: 0, d: 0 };
      clearTimeout(it.d);
      if (delay && !it.el) it.d = setTimeout(function () { paint(key, text, kind, ms); }, delay); else paint(key, text, kind, ms);
    }
    return {
      busy: function (key, text, delay, max) { set(key, text, 'busy', max || 120000, delay || 0); },
      ok: function (key, text, ms) { var it = items[key]; if (it && !it.el && it.d) { hide(key); return; } set(key, text, 'ok', ms || 2400, 0); },     // a quick thing that never showed leaves no trace
      warn: function (key, text, ms) { set(key, text, 'warn', ms || 6000, 0); },
      fail: function (key, text, ms) { set(key, text, 'fail', ms || 6000, 0); },
      info: function (text, ms) { set('i' + (++seq), text, 'info', ms || 3600, 0); },
      clear: hide,
      has: function (key) { return !!(items[key] && items[key].el); }
    };
  })();
  function toast(text) { Stat.info(text, 3600); }
  function faNum(n) { return String(n).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[d]; }); }
  function api(url, body, method) {
    var init = { method: method || (body ? 'POST' : 'GET'), credentials: 'same-origin', headers: {} };
    if (body) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
    return fetch(url, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) { d.__status = r.status; return d; });
    });
  }
  window.toggleSidebar = function () { sidebarOpen = !sidebarOpen; applySidebar(); };
  function applySidebar() {
    $('sidebar').classList.toggle('collapsed', !sidebarOpen);
    $('scrim').classList.toggle('show', sidebarOpen && isMobile());
  }
  window.showPane = function (name) {
    $('classroom').dataset.pane = name;
    ['board', 'chat'].forEach(function (n) {
      var t = $('tab-' + n); t.classList.toggle('active', n === name); t.setAttribute('aria-selected', n === name ? 'true' : 'false');
    });
    if (name === 'board') { var tb = $('tab-board'); if (tb) tb.classList.remove('news'); }
    if (name === 'board' && board) setTimeout(function () { if (board) board.onResize(); }, 60);
  };
  // the board changed while the student is on the chat screen (phone, or a narrow window that shows the two tabs): take them to
  // the board, unless they are in the middle of typing; then a dot on the «تخته» tab says there is something new.
  // (A student who typed their topic stayed on the chat screen and never saw the board: «تخته کو؟».)
  function boardNews() {
    var room = $('classroom');
    if (room.dataset.pane !== 'chat' || !window.matchMedia('(max-width: 980px)').matches) return;
    var inp = $('user-input'), typingNow = document.activeElement === inp && inp.value.trim();
    if (typingNow) { var tb = $('tab-board'); if (tb) tb.classList.add('news'); return; }
    showPane('board');
  }
  window.voiceSoon = function () {
    if (live) { var m = !live.muted; live.setMuted(m); $('voice-record-btn').classList.toggle('muted', m); toast(m ? 'میکروفون خاموش شد.' : 'میکروفون روشن شد.'); return; }
    if (voiceOut) {                            // look again first: the voice may be back (a new week), or next week's part can be used
      if (window.__voiceCheck) return;
      window.__voiceCheck = true;
      api('/api/voice/quota').then(function (q) {
        window.__voiceCheck = false;
        if (q && q.__status === 200) { lastQuota = q; loadVoice(); if (q.remaining_seconds > 0) { setVoiceOut(false); voiceOutSaid = false; window.voiceSoon(); return; } }
        voiceOutNote(lastQuota, true);
      }).catch(function () { window.__voiceCheck = false; voiceOutNote(lastQuota, true); });
      return;
    }
    if (liveWanted && closing) { pendingVoice = true; Stat.info('صنف در حال ذخیره است؛ بعد از آن به استاد وصل می‌شوم…', 4000); return; }
    if (liveWanted && !busy && !closing) { if (cls && cls.id && cls.d) { resumeVoiceNow(); return; } startLiveClass(''); return; }
    toast('گفتگوی صوتی هنوز برای حساب شما باز نشده است.');
  };

  /* ───────── conversation ───────── */
  function svgIcon(id) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    var u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    u.setAttribute('href', '#' + id); s.appendChild(u); return s;
  }
  function addMessage(role, text, extra) {
    var wrap = document.createElement('div'); wrap.className = 'message ' + role;
    var av = document.createElement('div'); av.className = 'avatar ' + role;
    if (role === 'ai') av.appendChild(svgIcon('i-cap'));
    var bubble = document.createElement('div'); bubble.className = 'bubble';
    var c = document.createElement('div'); c.className = 'bubble-content';
    mtext(c, text);
    if (extra) c.appendChild(extra);
    bubble.appendChild(c); wrap.appendChild(av); wrap.appendChild(bubble);
    $('messages').appendChild(wrap); scrollDown();
    if (role === 'ai') markUnread();
    return wrap;
  }
  function linkRow(label, fn, cname) {
    var row = document.createElement('div'); row.style.marginTop = '10px'; if (cname) row.className = cname;
    var a = document.createElement('a'); a.href = '#'; a.textContent = label;
    a.addEventListener('click', function (e) { e.preventDefault(); fn(a); });
    row.appendChild(a); return row;
  }
  function typing() {
    if ($('typing')) return;
    var wrap = document.createElement('div'); wrap.className = 'message ai'; wrap.id = 'typing';
    var av = document.createElement('div'); av.className = 'avatar ai'; av.appendChild(svgIcon('i-cap'));
    var b = document.createElement('div'); b.className = 'bubble';
    var d = document.createElement('div'); d.className = 'typing-dots';
    d.innerHTML = '<span></span><span></span><span></span>';
    b.appendChild(d); wrap.appendChild(av); wrap.appendChild(b);
    $('messages').appendChild(wrap); scrollDown();
  }
  function untyping() { var t = $('typing'); if (t) t.remove(); }
  function scrollDown() { var w = $('chat-wrapper'); w.scrollTop = w.scrollHeight; }
  function placeholder(t) { $('user-input').placeholder = t; }

  function showStart() {
    var m = $('messages'); m.textContent = '';
    m.appendChild($('start-tpl').content.cloneNode(true));
    m.querySelectorAll('[data-say]').forEach(function (b) {
      b.addEventListener('click', function () { $('user-input').value = b.dataset.say; sendMessage(); });
    });
    renderResumeBox();
  }
  function renderResumeBox() {
    var box = document.getElementById('resume-box'); if (!box) return;
    box.textContent = '';
    saved.slice(0, 3).forEach(function (c) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'resume-card';
      var t = document.createElement('span'); t.className = 'rc-title'; t.textContent = c.title;
      var m = document.createElement('span'); m.className = 'rc-meta'; m.textContent = (c.status === 'done' ? 'تمام‌شده' : c.status === 'continued' ? 'ادامه در قسمت بعد' : 'ادامه از همان‌جا') + ' · ' + faNum(Math.max(1, Math.round(c.minutes))) + ' دقیقه';
      b.appendChild(t); b.appendChild(m);
      b.addEventListener('click', function () { openSaved(c.id); });
      box.appendChild(b);
    });
  }

  /* the notes of the class as a PDF: fetched here so that «nothing yet» is a sentence, not an error page */
  if ($('class-notes')) $('class-notes').addEventListener('click', function (e) {
    e.preventDefault(); var a = this; if (a.dataset.busy) return; a.dataset.busy = '1'; a.classList.add('busy');
    fetch(a.href).then(function (r) {
      if (!r.ok) return r.json().then(function (d) { throw new Error(d.error); });
      return r.blob().then(function (b) {
        var u = URL.createObjectURL(b), l = document.createElement('a'); l.href = u; l.download = 'khayyam-' + (cls ? cls.id : 'class') + '.pdf'; document.body.appendChild(l); l.click(); l.remove();
        setTimeout(function () { URL.revokeObjectURL(u); }, 30000);
      });
    }).catch(function (err) { toast(err && err.message && /[\u0600-\u06FF]/.test(err.message) ? err.message : 'یادداشت‌ها آماده نشد. دوباره تلاش کنید.'); })
      .then(function () { delete a.dataset.busy; a.classList.remove('busy'); });
  });

  /* ───────── the sidebar ───────── */
  function renderPath() {
    renderClassBar();
    var box = $('path-box');
    if (!cls || cls.lobby || !(cls.outline || []).length) { box.hidden = true; return; }
    box.hidden = false;
    $('course-name').textContent = cls.title;
    var list = $('lesson-list'); list.textContent = '';
    var out = cls.outline || [];
    out.forEach(function (title, i) {
      var b = document.createElement('div');
      b.className = 'lesson' + (i < cls.step ? ' done' : '') + (i === cls.step ? ' current' : '');
      b.style.setProperty('--i', i);
      var dot = document.createElement('span'); dot.className = 'lesson-dot';
      if (i < cls.step) dot.appendChild(svgIcon('i-check')); else dot.textContent = faNum(i + 1);
      var t = document.createElement('span'); t.textContent = title;
      b.appendChild(dot); b.appendChild(t); list.appendChild(b);
    });
    var n = Math.max(1, out.length);
    $('course-count').textContent = 'مرحلهٔ ' + faNum(Math.min(cls.step + 1, n)) + ' از ' + faNum(n);
    var nb = $('class-notes'); if (nb) nb.href = '/api/class/' + cls.id + '/notes.pdf';
    $('course-progress-fill').style.width = (Math.min(cls.step, n) / n * 100) + '%';
  }
  function renderSaved() {
    var list = $('class-list'); list.textContent = '';
    if (!saved.length) {
      var e = document.createElement('div'); e.className = 'sidebar-empty'; e.id = 'class-empty';
      e.innerHTML = 'هنوز صنفی شروع نشده است.<br>به استاد بگویید چه چیزی می‌خواهید بیاموزید؛ صنف‌هایتان همین‌جا ذخیره می‌شوند و هر روز از همان‌جا ادامه می‌دهید.';
      list.appendChild(e); return;
    }
    saved.forEach(function (c, i) {
      var row = document.createElement('div'); row.className = 'class-item' + (cls && cls.id === c.id ? ' current' : ''); row.style.setProperty('--i', i);
      var b = document.createElement('button'); b.type = 'button'; b.className = 'class-open';
      var t = document.createElement('span'); t.className = 'ci-title'; t.textContent = c.title;
      var m = document.createElement('span'); m.className = 'ci-meta';
      m.textContent = (c.status === 'done' ? 'تمام‌شده' : c.status === 'continued' ? 'ادامه در قسمت بعد' : c.status === 'paused' ? 'ذخیره‌شده' : 'در جریان') + ' · ' + faNum(Math.max(1, Math.round(c.minutes))) + ' دقیقه';
      b.appendChild(t); b.appendChild(m);
      b.addEventListener('click', function () { openSaved(c.id); if (isMobile()) { sidebarOpen = false; applySidebar(); } });
      var d = document.createElement('button'); d.type = 'button'; d.className = 'class-del'; d.setAttribute('aria-label', 'حذف صنف');
      d.appendChild(svgIcon('i-close'));
      d.addEventListener('click', function () {
        if (d.classList.contains('sure')) { removeClass(c.id); return; }
        d.classList.add('sure'); d.textContent = 'مطمئنید؟';
        clearTimeout(delTimer); delTimer = setTimeout(function () { d.classList.remove('sure'); d.textContent = ''; d.appendChild(svgIcon('i-close')); }, 3000);
      });
      row.appendChild(b); row.appendChild(d); list.appendChild(row);
    });
  }
  function loadSaved() {
    return api('/api/class/list').then(function (d) {
      if (d.__status !== 200) return;
      saved = d.classes || []; renderSaved(); renderResumeBox();
    }).catch(function () {});
  }
  function removeClass(id) {
    api('/api/class/' + id, null, 'DELETE').then(function (d) {
      if (d.ok) { if (cls && cls.id === id) newClass(); loadSaved(); } else toast('حذف ممکن نشد.');
    });
  }

  /* ───────── the board ───────── */
  function ensureBoard() {
    if (board) return board;
    board = new KB.Board($('board-stage')); window.__board = board;
    board.on('say', onSay).on('scene', onScene).on('time', onTime).on('state', onState).on('end', onEnd)
      .on('ask', onAsk).on('timeline', buildScrub).on('sceneEnd', onSceneEnd);
    wireStudent(board);
    return board;
  }
  function stepCount() { return board && board.model ? board.model.scenes.length : 0; }
  // anything taught on the board yet? (a live board may hold an empty scene waiting for the teacher)
  function boardHasContent() {
    return !!(board && board.model && board.model.scenes.some(function (sc) { return (sc.acts || []).some(function (a) { return a.type !== 'erase'; }); }));
  }
  function buildScrub() {
    var box = $('scrub'); if (!board || !board.model) return;
    var n = stepCount();
    box.textContent = ''; box.classList.toggle('dense', n > 40);
    for (var i = 0; i < n; i++) {
      (function (i) {
        var b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', 'بخش ' + faNum(i + 1));
        b.appendChild(document.createElement('i'));
        b.addEventListener('click', function () { lookAround(function () { board.gotoScene(i, board.playing || !!live); }); setHand(false); });
        box.appendChild(b);
      })(i);
    }
    markScrub(board.sceneIdx);
  }
  function markScrub(i) {
    var kids = $('scrub').children;
    for (var k = 0; k < kids.length; k++) {
      kids[k].classList.toggle('now', k === i); kids[k].classList.toggle('done', k < i);
      kids[k].firstChild.style.setProperty('--p', k < i ? 1 : 0);
    }
    $('btn-prev').disabled = i === 0 && board.st < 2;
    $('btn-next').disabled = i >= stepCount() - 1;
  }
  function setWaiting(on, text) {
    var cap = $('caption');
    cap.classList.toggle('waiting', !!on); cap.textContent = '';
    if (on) Stat.busy('wait', text || 'استاد در حال نوشتن است…', 350, 60000); else Stat.clear('wait');
  }
  function onScene(i) {
    setWaiting(false);
    markScrub(i);
    if (!cls || live || cls.voiceClass) return;
    savePosSoon(i);
    var left = stepCount() - 1 - i;
    if (left <= 1) fetchNext();
  }
  function onSay(text, i) {
    if (live || (cls && cls.voiceClass)) return;
    var cap = $('caption'); cap.classList.remove('waiting'); cap.textContent = '';
    var s = document.createElement('span'); s.textContent = text; cap.appendChild(s);
    var tr = $('transcript'); var p = document.createElement('p'); p.textContent = text; tr.appendChild(p);
    var sc = board.lesson && board.lesson.scenes[i];
    if (cls && (spoken[i] || (sc && sc.ask))) addMessage('ai', text);
  }
  function onTime(t, dur) {
    var kids = $('scrub').children, i = board.sceneIdx;
    if (kids[i]) kids[i].firstChild.style.setProperty('--p', Math.min(1, t / dur));
  }
  function onState() {
    var b = $('btn-play'); if (!b) return;
    b.classList.toggle('playing', !!board.playing);
    b.setAttribute('aria-label', board.playing ? 'ایست' : 'پخش');
  }
  function onSceneEnd(i) {
    if (cls && stopAt >= 0 && i >= stopAt) { stopAt = -1; closing = true; board.holdAtEnd = true; board.pause(); setTimeout(function () { saveAndClose(true); }, 700); }
  }
  function onAsk() {
    placeholder('جواب شما…');
    if (isMobile()) showPane('chat');
    $('user-input').focus();
    var row = linkRow('ادامه بدون جواب', function (a) { a.parentNode.remove(); placeholder('سؤال یا جوابتان را بنویسید…'); showPane('board'); board.play(); }, 'skiprow');
    var last = $('messages').lastChild;
    if (last && last.querySelector('.bubble-content')) last.querySelector('.bubble-content').appendChild(row);
  }
  function onEnd() {
    if (closing || live || (cls && cls.voiceClass)) return;
    if (!cls) { if (sampleOn) addMessage('ai', 'درس نمونه تمام شد. بنویسید چه می‌خواهید یاد بگیرید تا استاد برایتان یک صنف واقعی بچیند.'); return; }
    if (cls.done) {
      if (cls.endNoted) return; cls.endNoted = true;
      addMessage('ai', 'این مسیر تمام شد. اگر سؤالی دارید همین‌جا بنویسید، یا «امروز کافی است» را بزنید تا صنف ذخیره شود.');
      return;
    }
    if (inflight) setWaiting(true); else { setWaiting(true); fetchNext(); }
  }
  window.boardToggle = function () {
    if (!board) return;
    if (board.playing) board.pause();
    else { if (reviewing) { reviewing = false; reviewNew = 0; showNowChip(); clearTimeout(reviewT); } board.play(); }      // play: follow the class again from here
    setHand(false);
  };
  // phone: the toolbar's hand button shows its state; the class bar is only shown while a live class runs
  try {
    new MutationObserver(function () { document.body.classList.toggle('class-live', !!$('classroom').dataset.live); }).observe($('classroom'), { attributes: true, attributeFilter: ['data-live'] });
  } catch (err) { /* old browser: the buttons stay in the controls row */ }

  /* ───────── focus: in a live class on a wide screen the board has the room and the conversation is a drawer ───────── */
  var wideMQ = window.matchMedia('(min-width: 981px)'), focusOn = false, sideWasOpen = null, dockT = 0;
  function drawerOpen() { return $('classroom').classList.contains('drawer-open'); }
  function setDrawer(open) {
    var room = $('classroom'), btn = $('dock-chat');
    room.classList.toggle('drawer-open', !!open);
    if (btn) { btn.setAttribute('aria-expanded', open ? 'true' : 'false'); if (open) btn.classList.remove('unread'); }
    if (open) scrollDown();
  }
  function markUnread() { var btn = $('dock-chat'); if (btn && focusOn && !drawerOpen()) btn.classList.add('unread'); }
  window.toggleDrawer = function (open) {
    if (!focusOn) { showPane(open === false ? 'board' : 'chat'); return; }
    setDrawer(open == null ? !drawerOpen() : open);
  };
  function syncFocus() {
    var room = $('classroom'), be = $('board-empty'), liveNow = !!room.dataset.live, boardUp = !be || be.hidden, dock = $('class-dock');
    if (!liveNow && reviewing) { reviewing = false; reviewNew = 0; clearTimeout(reviewT); showNowChip(); }      // the live class ended: no more looking back
    if (dock) dock.hidden = !(liveNow && boardUp);
    var f = liveNow && boardUp && wideMQ.matches;
    if (f === focusOn) return;
    focusOn = f; room.classList.toggle('focus', f);
    if (f) { sideWasOpen = sidebarOpen; if (sidebarOpen) { sidebarOpen = false; applySidebar(); } setDrawer(false); }
    else {
      setDrawer(false); var ub = $('dock-chat'); if (ub) ub.classList.remove('unread');
      if (sideWasOpen && !isMobile()) { sidebarOpen = true; applySidebar(); }
      sideWasOpen = null;
    }
    if (board) setTimeout(function () { if (board) board.onResize(); }, 320);
  }
  function dockAwake() {
    var room = $('classroom'); room.classList.remove('dock-idle'); clearTimeout(dockT);
    dockT = setTimeout(function () { if (room.dataset.live) room.classList.add('dock-idle'); }, 3500);
  }
  try {
    var syncObs = new MutationObserver(syncFocus);
    syncObs.observe($('classroom'), { attributes: true, attributeFilter: ['data-live'] });
    if ($('board-empty')) syncObs.observe($('board-empty'), { attributes: true, attributeFilter: ['hidden'] });
    if (wideMQ.addEventListener) wideMQ.addEventListener('change', syncFocus); else if (wideMQ.addListener) wideMQ.addListener(syncFocus);
    // the dock's and the phone's microphone buttons show the same state as the one in the composer
    new MutationObserver(function () {
      var src = $('voice-record-btn');
      ['dock-mic', 'top-mic'].forEach(function (id) { var b = $(id); if (!b) return; ['live', 'muted', 'talking'].forEach(function (k) { b.classList.toggle(k, src.classList.contains(k)); }); });
    }).observe($('voice-record-btn'), { attributes: true, attributeFilter: ['class'] });
  } catch (err) { /* old browser: the two-column room stays */ }
  ['pointermove', 'pointerdown', 'keydown'].forEach(function (n) { $('classroom').addEventListener(n, dockAwake, { passive: true }); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && focusOn && drawerOpen()) setDrawer(false); });
  // swipe the board sideways to look at what came before / comes next (not while the student's own pen, pointer or keyboard tool is open)
  (function () {
    var st = $('board-stage'), x0 = 0, y0 = 0, t0 = 0, on = false, indT = 0;
    if (!st) return;
    st.addEventListener('touchstart', function (e) { on = e.touches.length === 1 && !document.querySelector('.stu-btn.on'); if (on) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now(); } }, { passive: true });
    st.addEventListener('touchend', function (e) {
      if (!on || !board || !board.model) return; on = false;
      var t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
      if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8 || Date.now() - t0 > 900) return;
      if (dx < 0) window.boardNext(); else window.boardPrev();
      var ind = $('swipe-ind'), n = stepCount();
      if (ind && n) { ind.textContent = faNum(board.sceneIdx + 1) + ' از ' + faNum(n); ind.hidden = false; clearTimeout(indT); indT = setTimeout(function () { ind.hidden = true; }, 1400); }
    }, { passive: true });
  })();
  /* ───── looking back during a live class ─────
     Back / next / the step dots / a swipe during a live class let the student look at earlier writing without being pulled away
     by each new drawing; a chip shows how many new drawings came and brings them back to now. After a minute without looking
     around they are brought back by themselves, so nobody is left behind. */
  var reviewing = false, reviewNew = 0, reviewT = 0;
  function showNowChip() { var c = $('now-chip'); if (!c) return; c.hidden = !reviewing; $('now-count').textContent = faNum(reviewNew); }
  function startReview() {
    if (!live || !board || !board.model) return;
    reviewing = true; showNowChip();
    clearTimeout(reviewT); reviewT = setTimeout(function () { window.boardNow(); }, 60000);
  }
  window.boardNow = function () {
    clearTimeout(reviewT); var was = reviewing; reviewing = false; reviewNew = 0; showNowChip();
    if (was && board && board.model) board.gotoScene(board.model.scenes.length - 1, true);
  };
  function lookAround(go) {
    if (!board) return;
    go();
    if (!live) return;
    if (board.sceneIdx >= stepCount() - 1) window.boardNow(); else startReview();
  }
  window.boardNext = function () { lookAround(function () { board.next(); }); };
  window.boardPrev = function () { lookAround(function () { board.prev(); }); };
  window.boardSpeed = function () {
    if (!board) return;
    var steps = [1, 1.25, 1.5, .75], cur = steps.indexOf(board.speed), v = steps[(cur + 1) % steps.length];
    board.setSpeed(v);
    $('btn-speed').textContent = { 1: '۱', 1.25: '۱٫۲۵', 1.5: '۱٫۵', .75: '۰٫۷۵' }[v] + '×';
  };
  function setHand(on) { handUp = on; ['btn-hand', 'top-hand', 'dock-hand'].forEach(function (id) { var b = $(id); if (b) b.classList.toggle('on', on); }); }
  window.raiseHand = function () {
    if (live) { live.interrupt(); $('voice-record-btn').classList.remove('muted'); toast('استاد گوش می‌دهد؛ صحبت کنید.'); return; }
    if (!board || !board.model) { toast('اول یک صنف شروع کنید.'); return; }
    if (handUp) { setHand(false); board.play(); return; }
    board.pause(); setHand(true);
    toast('درس ایستاد. سؤالتان را بنویسید.');
    if (isMobile()) showPane('chat');
    $('user-input').focus();
  };

  /* ───────── writing the class ahead of the student ───────── */
  function fetchNext() {
    if (live || (cls && cls.voiceClass) || !cls || inflight || cls.done || cls.limited || busy || stopAt >= 0 || closing) return;
    inflight = true;
    var have = board.lesson.scenes.length, id = cls.id;
    api('/api/class/' + id + '/next', { have: have }).then(function (d) {
      inflight = false;
      if (!cls || cls.id !== id) return;
      if (d.busy) { clearTimeout(retryTimer); retryTimer = setTimeout(fetchNext, 2500); return; }
      if (d.resync) { reloadFromServer(); return; }
      if (d.limited) { limitNotice(d.reset_ts); cls.limited = true; setWaiting(false); return; }
      if (d.__status !== 200 || d.error) { failNext(); return; }
      failures = 0;
      if (typeof d.step === 'number') { cls.step = d.step; renderPath(); }
      if (d.action === 'done') cls.done = true;
      if (d.beats && d.beats.length) board.setTimeline(d.from, d.beats);
      else if (board.atEnd && !cls.done) { clearTimeout(retryTimer); retryTimer = setTimeout(fetchNext, 2500); }
      if (cls.done && board.atEnd) onEnd();
      var left = stepCount() - 1 - board.sceneIdx;
      if (left <= 1 && !cls.done) setTimeout(fetchNext, 400);
    }).catch(function () { inflight = false; failNext(); });
  }
  function failNext() {
    failures++;
    if (failures <= 2) { clearTimeout(retryTimer); retryTimer = setTimeout(fetchNext, 4000); return; }
    setWaiting(false);
    addMessage('ai', 'ارتباط با استاد قطع شد.', linkRow('دوباره امتحان کنید', function (a) { a.parentNode.remove(); failures = 0; fetchNext(); }));
  }
  function limitNotice(ts) {
    var when = '';
    if (ts) { try { when = ' دوباره از ' + new Date(ts * 1000).toLocaleString('fa-AF', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'long' }) + ' می‌توانید ادامه بدهید.'; } catch (e) {} }
    addMessage('ai', 'سهمیهٔ امروز استاد تمام شد.' + when + ' صنف شما ذخیره است. می‌توانید پلان‌ها را در صفحهٔ قیمت‌ها ببینید.',
      linkRow('دیدن پلان‌ها', function () { location.href = '/pricing'; }));
  }
  function reloadFromServer() {
    if (!cls) return;
    api('/api/class/' + cls.id).then(function (d) { if (d.__status === 200) openClass(d, { keepPlace: true }); });
  }
  var posPending = -1;
  function savePosSoon(i) {
    posPending = i; clearTimeout(posTimer);
    posTimer = setTimeout(function () { if (cls && posPending >= 0) { api('/api/class/' + cls.id + '/save', { pos: posPending }); posPending = -1; } }, 2500);
  }
  window.addEventListener('pagehide', function () {
    if (live && cls) {
      try { var tr = live.stop(); fetch('/api/class/' + cls.id + '/pause', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pos: Math.max(0, stepCount() - 1), transcript: tr }) }); } catch (e) {}
      live = null; return;
    }
    if (cls && board && board.model) {
      try { fetch('/api/class/' + cls.id + '/save', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pos: board.sceneIdx }) }); } catch (e) {}
    }
  });

  /* ───────── starting, opening, stopping a class ───────── */
  function setPrep(on, title, text, quiet) {
    if (!quiet) { if (on) Stat.busy('prep', title, 0, 90000); else Stat.clear('prep'); }
    var box = $('board-empty');
    var h = box.querySelector('h2'), p = box.querySelector('p');
    if (on) { h.textContent = title; p.innerHTML = text; box.classList.add('prep'); }
    else { h.textContent = 'به صنف خیام خوش آمدید'; p.innerHTML = 'هر چیزی که می‌خواهید بیاموزید را بگویید.<br>استاد درس را روی همین تخته می‌نویسد و می‌کشد و برایتان توضیح می‌دهد.'; box.classList.remove('prep'); }
  }
  /* What the visitor wanted to learn is kept (on this device, two days) while they make an account, and waits in the box when they come back. */
  var signedIn = false;
  function keepAsk(t) { try { t ? localStorage.setItem('khy_ask', JSON.stringify({ t: String(t).slice(0, 300), at: Date.now() })) : localStorage.removeItem('khy_ask'); } catch (e) {} }
  function keptAsk() { try { var k = JSON.parse(localStorage.getItem('khy_ask') || 'null'); return k && k.t && Date.now() - k.at < 172800000 ? String(k.t) : ''; } catch (e) { return ''; } }
  function putAsk(t) { var i = $('user-input'); if (!t || i.value) return; i.value = t; i.dispatchEvent(new Event('input')); if (isMobile()) showPane('chat'); else i.focus(); }
  function loginNotice() {
    var row = linkRow('ساخت حساب رایگان', function () { location.href = '/register'; }, 'two-links');
    showPane('chat');
    row.appendChild(linkRow('ورود', function () { location.href = '/login'; }).firstChild);
    addMessage('ai', 'یک قدم مانده! برای شروع صنف یک حساب رایگان بسازید؛ موضوع شما را نگه می‌داریم.', row);
  }
  function startClass(text, classic, echoed) {
    keepAsk(signedIn ? '' : text);
    if (liveWanted && !classic && !voiceOut) { startLiveClass(text); return; }
    var start = document.querySelector('.class-start'); if (start) start.remove();
    if (!echoed) addMessage('user', text);                       // (already shown when it was first sent for a voice class)
    if (liveWanted && voiceOut) voiceOutNote(lastQuota);
    $('user-input').value = ''; $('user-input').style.height = 'auto';
    busy = true; $('send-btn').disabled = true; typing();
    setPrep(true, 'استاد درس را آماده می‌کند…', 'چند لحظه صبر کنید؛ مسیر درس چیده می‌شود.');
    showPane('board');
    api('/api/class/start', { topic: text }).then(function (d) {
      busy = false; $('send-btn').disabled = false; untyping();
      if (d.__status === 401) { setPrep(false); loginNotice(); return; }
      if (d.limited) { setPrep(false); limitNotice(d.reset_ts); return; }
      if (d.chat) { setPrep(false); addMessage('ai', d.chat); return; }
      if (d.__status !== 200 || d.error) { setPrep(false); addMessage('ai', d.error || 'شروع صنف ممکن نشد. دوباره امتحان کنید.'); return; }
      addMessage('ai', 'خوب است. به تخته نگاه کنید؛ من می‌نویسم و می‌کشم و توضیح می‌دهم. هر وقت خواستید «دست بالا» را بزنید یا همین‌جا بنویسید.');
      Stat.clear('prep');                     // the lesson is here: the "preparing" note goes
      openClass(d, { fresh: true }); loadSaved();
    }).catch(function () { busy = false; $('send-btn').disabled = false; untyping(); setPrep(false); addMessage('ai', 'ارتباط برقرار نشد. اینترنت را بررسی کنید.'); });
  }
  // the address bar always says which class is open: /tutor/12
  function setUrl(id, replace) {
    try {
      var want = id ? '/tutor/' + id : '/tutor';
      if (location.pathname === want) return;
      if (replace) history.replaceState({ c: id || 0 }, '', want); else history.pushState({ c: id || 0 }, '', want);
    } catch (e) {}
  }
  window.addEventListener('popstate', function () {
    var m = location.pathname.match(/^\/tutor\/(\d+)\/?$/);
    if (m) { if (!cls || cls.id !== +m[1]) openSaved(+m[1]); } else if (cls) newClass();
  });
  // stop the voice of the class we are leaving, quietly, and keep what was said
  function leaveLive() {
    if (!live || !cls) return;
    var id = cls.id, tr = live.stop(); live = null; closing = false;
    $('voice-record-btn').classList.remove('live', 'muted', 'talking'); delete $('classroom').dataset.live;
    resetStu(); afterLive = [];
    Stat.clear('think'); Stat.clear('wait'); Stat.clear('voice');
    try { fetch('/api/class/' + id + '/pause', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pos: Math.max(0, stepCount() - 1), transcript: tr }) }); } catch (e) {}
  }
  // show the board with every beat finished: an empty last scene after the real ones (the same slot the next live drawing replaces)
  function showAsLeft() {
    var n = liveAll.length;
    board.setTimeline(n, [{ say: '', do: [] }]); board.gotoScene(n, false);
  }
  function openClass(d, o) {
    o = o || {};
    if (!o.keepPlace) {                       // a different class (or a fresh one): a clean board, never a mix of two
      if (live && cls && cls.id !== d.id) leaveLive();
      if (board) { try { board.pause(); board.destroy(); } catch (e) {} board = null; window.__board = null; }
      ['turn', 'ask', 'sel', 'ink', 'typed', 'think', 'wait'].forEach(function (k) { Stat.clear(k); });
      afterLive = [];
    }
    cls = { id: d.id, d: d, title: d.title, outline: d.outline || [], step: d.step || 0, status: d.status, done: d.status === 'done', limited: false,
            lobby: liveWanted && !(d.outline || []).length && !(d.count > 0) };
    if (o.keepPlace) cls.voiceClass = !!(live && live.active);
    sampleOn = false; spoken = {}; stopAt = -1; closing = false; failures = 0; inflight = false;
    placeholder('سؤال یا جوابتان را بنویسید…');
    $('board-empty').hidden = true; $('board-controls').hidden = false; $('lesson-title').textContent = d.title;
    $('btn-stop').hidden = false;
    renderPath(); renderSaved();
    if (!o.keepPlace) setUrl(d.id);
    if (liveWanted) { var bar = $('stu-tools'); if (bar) bar.hidden = false; }          // the writing tools are there as soon as a class is open
    var lesson = { v: 1, digits: 'fa', title: d.title, scenes: d.beats || [], auto: liveWanted };
    liveAll = (d.beats || []).slice();
    ensureBoard().live = true; board.askDone = {}; board.atEnd = false; board.waitingAsk = -1; board.stack = []; board.holdAtEnd = false;
    if (!o.keepPlace) { $('transcript').textContent = ''; $('caption').textContent = ''; }
    api('/api/class/' + d.id + '/materials').then(function (r) { if (r && r.ok) feedRegions(r.items); }).catch(function () {});
    return board.load(lesson).then(function () {
      board.live = true; buildScrub();
      if (o.fresh) { board.gotoScene(0, true); }
      else if (liveWanted && liveAll.length) { showAsLeft(); setWaiting(false); }       // the whole board exactly as it was left
      else { board.gotoScene(Math.min(d.pos || 0, stepCount() - 1), false); setWaiting(false); }
      sidebarOpen = false; applySidebar();
      showPane('board');
    });
  }
  var openToken = 0;
  function openSaved(id) {
    if (closing) return;
    if (busy) busy = false;                   // a stuck "busy" must never block opening a class
    if (cls && cls.id === id && !live && board) { showPane('board'); if (isMobile()) { sidebarOpen = false; applySidebar(); } return; }
    if (live && cls && cls.id !== id) leaveLive();
    if (board) board.pause();
    var tok = ++openToken;
    Stat.busy('open', 'در حال باز کردن صنف…', 400, 30000);
    api('/api/class/' + id).then(function (d) {
      if (tok !== openToken) return;          // the student already clicked another class
      Stat.clear('open');
      if (d.__status !== 200) { Stat.fail('open', 'باز کردن صنف ممکن نشد.'); setUrl(cls ? cls.id : 0, true); return; }
      $('messages').textContent = '';
      addMessage('ai', 'خوش آمدید. ' + (d.summary ? d.summary : 'از همان‌جا که مانده بودیم ادامه می‌دهیم.'),
        linkRow(liveWanted && !voiceOut ? 'ادامهٔ صنف با صدا' : 'ادامهٔ صنف', function (a) { a.parentNode.remove(); if (cls && cls.id === d.id) resumeClass(); else openSaved(d.id); }));
      openClass(d, {}).then(function () { showPane('chat'); if (!isMobile()) showPane('board'); });
    }).catch(function () { if (tok === openToken) Stat.fail('open', 'باز کردن صنف ممکن نشد.'); });
  }
  // bring the voice back to the class that is open (never starts a different class)
  function resumeVoiceNow() {
    if (live || closing || !cls || !cls.id || !cls.d || voiceOut) return;
    if (busy) busy = false;
    if (cls.lobby && !liveAll.length) { Stat.busy('voice', 'در حال اتصال به استاد…', 0, 60000); connectLive(cls.d, false).then(function () { loadSaved(); }); return; }
    resumeLive(cls.d);
  }
  var afterLive = [], pendingVoice = false;
  // run something that needs the teacher's ear; if the voice is off, bring it back first and do it as soon as it is on
  function withLive(fn) {
    if (live && live.active) { fn(); return; }
    if (voiceOut) { toast('این کار به صدای استاد نیاز دارد. صدای صنف فعلاً تمام شده است؛ سؤال‌تان را بنویسید.'); return; }
    if (!cls || !cls.id) { toast('اول یک صنف را باز کنید.'); return; }
    afterLive.push(fn);
    if (!live && !closing) { Stat.info('استاد وصل می‌شود تا این را ببیند…', 2600); resumeVoiceNow(); }
  }
  function flushAfterLive() {
    var f = afterLive; afterLive = [];
    setTimeout(function () { f.forEach(function (fn) { if (live && live.active) { try { fn(); } catch (e) {} } }); }, 1400);
  }
  function resumeClass(d) {
    if (busy) busy = false;
    if (liveWanted && !voiceOut) { resumeVoiceNow(); return; }
    if (cls) cls.voiceClass = false;
    d = d || (cls && cls.d); if (!d) return;
    busy = true; typing(); setWaiting(true, 'استاد مرور را آماده می‌کند…'); showPane('board');
    var tries = 0;
    (function go() {
      api('/api/class/' + d.id + '/resume', {}).then(function (r) {
        if (r.busy && tries++ < 6) { setTimeout(go, 1800); return; }
        busy = false; untyping(); setWaiting(false);
        if (r.limited) { limitNotice(r.reset_ts); board.play(); return; }
        if (r.__status !== 200 || r.error) { addMessage('ai', r.error || 'ادامهٔ صنف ممکن نشد.'); return; }
        cls.status = 'active'; cls.done = false; board.holdAtEnd = false;
        if (r.resume_from != null && r.beats) {
          var from = r.resume_from;
          for (var k = from; k < from + 2; k++) spoken[k] = true;
          board.setTimeline(from, r.beats.slice(from));
          board.gotoScene(from, true);
        } else { board.play(); }
        loadSaved();
      }).catch(function () { busy = false; untyping(); setWaiting(false); toast('ارتباط برقرار نشد.'); });
    })();
  }
  window.stopClass = function () {
    if (!cls) { toast('صنفی در جریان نیست.'); return; }
    saveAndClose(false);
  };
  function saveAndClose(auto) {
    if (!cls || !board) return;
    if (live) { finishLive(); return; }
    closing = true; stopAt = -1;
    board.pause(); setHand(false);
    var id = cls.id;
    typing(); Stat.busy('save', 'صنف ذخیره می‌شود…', 0, 90000);
    api('/api/class/' + id + '/pause', { pos: board.sceneIdx }).then(function (d) {
      untyping(); closing = false;
      if (d.__status !== 200) { closing = false; Stat.fail('save', 'ذخیرهٔ صنف ممکن نشد.'); return; }
      Stat.ok('save', 'صنف ذخیره شد ✓', 2600); loadVoice();
      cls.status = 'paused';
      var txt = 'صنف ذخیره شد. هر وقت خواستید از همین‌جا ادامه می‌دهیم.' + (d.summary ? '\n\n' + d.summary : '');
      addMessage('ai', txt, linkRow('صنف تازه', function () { newClass(); }));
      loadSaved();
    }).catch(function () { untyping(); closing = false; Stat.fail('save', 'ذخیرهٔ صنف ممکن نشد.'); });
  }

  /* ───────── the student speaks ───────── */
  window.sendMessage = function () {
    var input = $('user-input'); var text = input.value.trim();
    if (!text || busy) return;
    if (text.length > 600) { toast('پیام خیلی طولانی است (حداکثر ۶۰۰ حرف).'); return; }
    if (!cls) { startClass(text); return; }
    if (!live && !closing && cls.id && !boardHasContent()) {
      // an empty class (the voice never started teaching, or it ran out first): this message starts the written class
      var empty = cls.id; cls = null;
      api('/api/class/' + empty, null, 'DELETE').then(function () { loadSaved(); });
      startClass(text, voiceOut);
      return;
    }
    if (live) {
      addMessage('user', text); input.value = ''; input.style.height = 'auto';
      if (!live.sendText(text)) toast('هنوز به استاد وصل نیستید.');
      return;
    }
    document.querySelectorAll('.skiprow').forEach(function (e) { e.remove(); });
    board.holdAtEnd = false; closing = false;
    addMessage('user', text);
    input.value = ''; input.style.height = 'auto';
    board.pause(); setHand(false); setWaiting(true, 'استاد جواب را آماده می‌کند…');
    placeholder('سؤال یا جوابتان را بنویسید…');
    busy = true; $('send-btn').disabled = true; typing();
    if (isMobile()) showPane('board');
    ask(text, 0);
  };
  function ask(text, tries) {
    var id = cls.id, pos = board.sceneIdx;
    api('/api/class/' + id + '/ask', { text: text, pos: pos }).then(function (d) {
      if (!cls || cls.id !== id) return;
      if (d.busy && tries < 8) { setTimeout(function () { ask(text, tries + 1); }, 1800); return; }
      busy = false; $('send-btn').disabled = false; untyping(); setWaiting(false);
      if (d.limited) { limitNotice(d.reset_ts); return; }
      if (d.__status !== 200 || d.error) {
        addMessage('ai', d.error || 'جواب آماده نشد. دوباره امتحان کنید.', linkRow('ادامهٔ درس', function (a) { a.parentNode.remove(); board.play(); }));
        return;
      }
      var from = d.from;
      Object.keys(spoken).forEach(function (k) { if (+k >= from) delete spoken[k]; });
      for (var k = from; k < from + d.beats.length; k++) spoken[k] = true;
      if (Array.isArray(d.outline) && d.outline.length > 1) cls.outline = d.outline;
      if (typeof d.step === 'number') { cls.step = d.step; renderPath(); }
      if (d.action === 'done') cls.done = true;
      if (d.action === 'stop') stopAt = from + d.beats.length - 1;
      board.setTimeline(from, d.beats);
      board.gotoScene(from, true);
    }).catch(function () {
      busy = false; $('send-btn').disabled = false; untyping(); setWaiting(false);
      addMessage('ai', 'ارتباط برقرار نشد.', linkRow('ادامهٔ درس', function (a) { a.parentNode.remove(); board.play(); }));
    });
  }

  /* ───────── the built-in sample (no server) ───────── */
  window.loadSample = function () {
    fetch('/static/lessons/sample.json').then(function (r) { return r.json(); }).then(function (lesson) {
      cls = null; sampleOn = true; spoken = {};
      $('messages').textContent = '';
      addMessage('user', 'می‌خواهم کسرها را از اول یاد بگیرم.');
      addMessage('ai', 'این یک درس نمونه است. برای یک صنف واقعی، بنویسید چه می‌خواهید یاد بگیرید.');
      renderPath(); $('board-empty').hidden = true; $('board-controls').hidden = false; $('btn-stop').hidden = true;
      $('lesson-title').textContent = lesson.title || 'درس نمونه';
      $('transcript').textContent = ''; $('caption').textContent = '';
      showPane('board'); sidebarOpen = false; applySidebar();
      ensureBoard().live = false;
      board.load(lesson).then(function () { board.live = false; buildScrub(); board.gotoScene(0, true); });
    }).catch(function () { toast('بارگیری نمونه ممکن نشد.'); });
  };
  window.newClass = function () {
    if (live) { try { live.stop(); } catch (e) {} live = null; $('voice-record-btn').classList.remove('live', 'muted'); }
    showStuTools(false); delete $('classroom').dataset.live;
    if (board) { board.pause(); board.destroy(); board = null; window.__board = null; }
    if (cls && posPending >= 0) { api('/api/class/' + cls.id + '/save', { pos: posPending }); posPending = -1; }
    cls = null; sampleOn = false; stopAt = -1; closing = false; inflight = false; busy = false; handUp = false; spoken = {};
    clearTimeout(retryTimer); clearTimeout(posTimer);
    $('send-btn').disabled = false; setHand(false); setPrep(false);
    renderPath(); renderSaved();
    hideQuiz(); $('board-empty').hidden = false; $('board-controls').hidden = true; $('caption').textContent = ''; $('caption').classList.remove('waiting');
    $('lesson-title').textContent = 'صنف درس'; placeholder('بگویید چه می‌خواهید بیاموزید…');
    $('scrub').textContent = '';
    afterLive = []; setUrl(0);
    showStart(); showPane('chat'); if (!isMobile()) showPane('board');
    if (isMobile()) { sidebarOpen = false; applySidebar(); }
  };

  /* ───────── the live voice class ───────── */
  function liveHandlers() {
    return {
      preview: function (from, beat) {
        liveAll.length = Math.min(liveAll.length, from); liveAll[from] = beat;
        var m = KB.buildModel({ v: 1, digits: 'fa', auto: true, scenes: liveAll.slice(0, from + 1) }, board && board.profile);
        var S = m.scenes[from] || {}, st = m.state;
        return { board: st.board, text_lines_left: st.text_lines_left, picture_slots_free: st.picture_slots_free,
                 wiped: !!S.wiped && !beat.clear && !(st.page && st.page.length), wiped_pictures: !!S.wipedPictures, dropped: S.dropped, page: st.page };
      },
      onBeat: function (from, beat) {
        if (!board || !board.model) return;
        leaveLobby(true);
        // a drawing came: the welcome panel must never stay over the board, whatever path got here
        if (!$('board-empty').hidden) { $('board-empty').hidden = true; $('board-controls').hidden = false; }
        quizToBoard();
        boardNews();
        board.setTimeline(from, [beat]);
        // the student is looking back at earlier writing: do not pull them away; the chip counts what is new
        if (reviewing) { reviewNew++; showNowChip(); return; }
        if (board.sceneIdx >= from || board.model.scenes.length === 1) board.gotoScene(from, true);
        // a live board always follows the teacher: if it stopped somewhere behind (nothing playing), go on to the next drawing
        else if (!board.playing && board.sceneEnded && board.sceneIdx < from) board.gotoScene(board.sceneIdx + 1, true);
      },
      getPlan: function () { return cls && cls.outline && cls.outline.length > 1 ? { step: cls.step || 0, outline: cls.outline } : null; },
      onProgress: function (d) {
        if (!cls) return;
        if (Array.isArray(d.outline) && d.outline.length) cls.outline = d.outline;
        if (typeof d.step === 'number') cls.step = d.step;
        if (d.title && !(cls.lobby && !d.started)) { cls.title = d.title; $('lesson-title').textContent = d.title; }
        if (d.started || (cls.outline && cls.outline.length > 1)) leaveLobby();
        renderPath();
        gainXP(d);
      },
      onUserText: function (t) { stuSpoke(); addMessage('user', t); },
      onAiText: function (t) { addMessage('ai', t); },          // the conversation is the only text; the board has no captions
      onState: function (st) {
        var b = $('voice-record-btn');
        b.classList.toggle('live', st !== 'idle');
        b.classList.toggle('talking', st === 'listening');
        if (st === 'listening' || st === 'speaking') stuSpoke(true);
        if (st === 'thinking') Stat.busy('think', 'استاد فکر می‌کند…', 900, 40000);
        else if (st !== 'connected') { Stat.clear('think'); if (st === 'speaking') Stat.clear('wait'); }
      },
      onStage: function (s) {
        if (s === 'mic') Stat.busy('voice', 'اجازهٔ میکروفون را بدهید…', 0, 90000);
        else if (s === 'session') Stat.busy('voice', 'در حال اتصال به استاد…', 0, 60000);
        else if (s === 'connect') Stat.busy('voice', 'در حال برقراری ارتباط صوتی…', 0, 60000);
      },
      onWork: function (kind, on) {
        var txt = { look: 'استاد تصویر را دقیق نگاه می‌کند…', poem: 'استاد شعر را در مجموعه می‌جوید…', start: 'استاد درس را آماده می‌کند…', search: 'استاد در وب جستجو می‌کند…', picture: 'استاد تصویر را آماده می‌کند…', expert: 'استاد مسئله را دقیق حل می‌کند…', file: 'استاد فایل را آماده می‌کند…', quiz: 'استاد تمرین را آماده می‌کند…' }[kind];
        if (!txt) return;
        if (on) Stat.busy('work-' + kind, txt, 500, 40000); else Stat.clear('work-' + kind);
      },
      onFile: function (f) {              // a worksheet or notes the teacher made: a download card in the class chat
        var a = document.createElement('a'); a.className = 'media-card file'; a.href = '/media/' + f.id + '?dl=1'; a.setAttribute('download', '');
        [['ft', String(f.kind || '').toUpperCase()], ['fn', f.name || 'فایل'], ['fd', 'دانلود']].forEach(function (x) { var s = document.createElement('span'); s.className = x[0]; s.textContent = x[1]; a.appendChild(s); });
        var strip = document.createElement('div'); strip.className = 'media-strip'; strip.appendChild(a);
        addMessage('ai', 'فایل شما آماده است.', strip);
      },
      onQuiz: function (quiz, done) { showQuiz(quiz, done); },
      onNet: function (up) {
        if (!up) Stat.busy('net', 'اتصال ضعیف است؛ دوباره وصل می‌شویم…', 1500, 60000);
        else if (Stat.has('net')) Stat.ok('net', 'اتصال برگشت ✓', 2000); else Stat.clear('net');
      },
      onEnd: function () { if (live && !closing) finishLive(); },
      onIdle: function () { if (live && !closing) { idleEnded = true; finishLive(); } },
      onContinueSoon: function () { Stat.busy('cont', 'ادامه در صنف تازه، از همین‌جا…', 0, 60000); },
      onQuota: function (kind, minutes) {
        if (kind === 'warn') Stat.warn('quota', 'از سهمیهٔ گفتگوی صوتی حدود ' + faNum(minutes) + ' دقیقه باقی مانده است.', 9000);
        else voiceEnded();
      },
      onError: function (msg) { Stat.fail('err', msg, 6000); }
    };
  }
  // the quiz card under the board: tap an answer, see right/wrong with the reason, next; the result goes back to the teacher
  // The quiz has its own view: while it is open it takes the place of the board (the chat stays), with a switch to look at the board.
  var quizActive = false;
  window.setView = function (v) {
    if (v === 'quiz' && !quizActive) v = 'board';
    var c = $('classroom'); if (!c) return;
    c.dataset.view = v;
    $('vs-board').classList.toggle('on', v === 'board'); $('vs-quiz').classList.toggle('on', v === 'quiz');
    $('vs-board').setAttribute('aria-selected', v === 'board' ? 'true' : 'false'); $('vs-quiz').setAttribute('aria-selected', v === 'quiz' ? 'true' : 'false');
    if (v === 'board' && board) setTimeout(function () { if (board) board.onResize(); }, 60);
  };
  // the teacher explains something on the board while the student is on the quiz: take them to the board
  function quizToBoard() { if (quizActive && $('classroom').dataset.view === 'quiz') { window.setView('board'); if ($('classroom').dataset.pane === 'chat') showPane('board'); } }
  function hideQuiz() {
    var q = $('quizcard'); if (q) { q.hidden = true; q.textContent = ''; }
    quizActive = false; var sw = $('view-switch'); if (sw) sw.hidden = true;
    if ($('classroom')) window.setView('board');
  }
  // maths in its real left-to-right order (MathDir in main.js); plain text if that helper is missing
  function mtext(node, s) { if (window.MathDir) window.MathDir.fill(node, s); else node.textContent = s == null ? '' : s; return node; }
  function showQuiz(quiz, done) {
    var box = $('quizcard'); if (!box || !quiz || !quiz.questions || !quiz.questions.length) return;
    var qs = quiz.questions, i = 0, answers = [], finished = false, srv = null;
    var isTest = quiz.kind === 'test';
    quizActive = true; $('view-switch').hidden = false;
    if ($('classroom').dataset.pane === 'chat') showPane('board');       // the student is taken straight to the quiz
    window.setView('quiz');
    function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
    function report() {                       // grade on the server (XP), tell the teacher
      var res = { answers: answers.slice() };
      while (res.answers.length < qs.length) res.answers.push(-1);
      if (quiz.token && cls && answers.length) api('/api/class/' + cls.id + '/quiz_result', { token: quiz.token, answers: res.answers }).then(function (d) {
        if (d && d.ok) { srv = d; gainXP(d); if (box.querySelector('.qz-score')) renderResult(); }
      });
      try { done(res); } catch (err) { /* ignore */ }
      return res;
    }
    function closeNow() {                     // closed in the middle: what was answered still counts
      if (finished) { hideQuiz(); return; }
      finished = true; hideQuiz();
      if (answers.length) report();
    }
    function finish() { finished = true; report(); renderResult(); }
    function right() { var n = 0; qs.forEach(function (q, k) { if (answers[k] === q.answer) n++; }); return n; }
    function head() {
      var h = el('div', 'qz-head'), l = el('span', 'qz-label' + (quiz.level ? ' ' + quiz.level : ''), quiz.label || quiz.title || 'تمرین');
      h.appendChild(l);
      h.appendChild(el('span', 'qz-count', faNum(Math.min(i + 1, qs.length)) + ' از ' + faNum(qs.length)));
      var x = el('button', 'qz-x', 'بستن'); x.type = 'button'; x.onclick = closeNow; h.appendChild(x); box.appendChild(h);
      var dots = el('div', 'qz-dots');
      qs.forEach(function (q, k) { var d = el('i', k === i && !finished ? 'cur' : (answers[k] === undefined ? '' : (answers[k] === q.answer ? 'ok' : 'no'))); dots.appendChild(d); });
      box.appendChild(dots);
    }
    function renderResult() {
      box.textContent = ''; box.hidden = false; i = qs.length;
      var h = el('div', 'qz-head'); h.appendChild(el('span', 'qz-label' + (quiz.level ? ' ' + quiz.level : ''), (quiz.label || 'تمرین') + ' · نتیجه'));
      var x = el('button', 'qz-x', 'بستن'); x.type = 'button'; x.onclick = hideQuiz; h.appendChild(x); box.appendChild(h);
      var n = qs.length, ok = srv ? srv.right : right(), sk = answers.filter(function (a) { return a < 0; }).length + (n - answers.length);
      var pct = ok / n;
      box.appendChild(el('div', 'qz-score', faNum(ok) + ' از ' + faNum(n)));
      box.appendChild(el('div', 'qz-msg', pct === 1 ? 'عالی بود! همه را درست جواب دادید.' : pct >= 0.8 ? 'خیلی خوب! تقریباً همه را درست جواب دادید.' : pct >= 0.5 ? 'خوب است؛ جاهای ضعیف را با هم مرور می‌کنیم.' : 'اشکال ندارد؛ همین‌جا یاد می‌گیریم. استاد برایتان دوباره توضیح می‌دهد.'));
      if (sk) box.appendChild(el('div', 'qz-sub', faNum(sk) + ' پرسش را رد کردید'));
      if (srv && srv.xp_gain) box.appendChild(el('div', 'qz-xp', '+' + faNum(srv.xp_gain) + ' امتیاز'));
      var weak = (srv && srv.wrong_topics) || [];
      if (isTest && weak.length) box.appendChild(el('div', 'qz-sub', 'برای مرور: ' + weak.join('، ')));
      var nb = el('button', 'qz-next', 'ادامه'); nb.type = 'button'; nb.onclick = hideQuiz; box.appendChild(nb);
    }
    function render() {
      box.textContent = ''; box.hidden = false;
      head();
      var q = qs[i]; box.appendChild(mtext(el('div', 'qz-q'), q.q));
      if (live && live.active && live.quizAt) live.quizAt(q, i + 1, qs.length);      // so the teacher knows which question they are on
      var opts = el('div', 'qz-opts'), btns = [], acts = el('div', 'qz-acts'), hintBox = el('div', 'qz-hint'); hintBox.hidden = true;
      function reveal(k) {                    // k = chosen index, or -1 when skipped
        answers[i] = k;
        btns.forEach(function (bb, kk) { bb.disabled = true; if (kk === q.answer) bb.classList.add('right'); else if (kk === k) bb.classList.add('wrong'); });
        acts.remove(); hintBox.hidden = true;
        box.appendChild(mtext(el('div', 'qz-why'), (k === q.answer ? 'درست ✓ ' : k < 0 ? 'پاسخ درست این بود. ' : 'درست نیست. ') + (q.why || '')));
        var nb = el('button', 'qz-next', i + 1 < qs.length ? 'بعدی' : 'دیدن نتیجه'); nb.type = 'button';
        nb.onclick = function () { if (i + 1 < qs.length) { i++; render(); } else finish(); };
        box.appendChild(nb);
        var dots = box.querySelectorAll('.qz-dots i'); if (dots[i]) dots[i].className = k === q.answer ? 'ok' : 'no';
      }
      q.options.forEach(function (t, k) {
        var b = mtext(el('button', 'qz-opt'), t); b.type = 'button'; btns.push(b);
        b.onclick = function () { if (answers[i] !== undefined) return; reveal(k); };
        opts.appendChild(b);
      });
      box.appendChild(opts);
      if (q.hint) { var hb = el('button', 'qz-act', 'کمک'); hb.type = 'button'; hb.onclick = function () { mtext(hintBox, q.hint); hintBox.hidden = false; hb.disabled = true; }; acts.appendChild(hb); }
      if (live && live.active) { var ab = el('button', 'qz-act', 'از استاد بپرسم'); ab.type = 'button'; ab.onclick = function () { if (live.explainQuestion(q, i + 1)) { ab.disabled = true; ab.textContent = 'استاد توضیح می‌دهد…'; quizToBoard(); } }; acts.appendChild(ab); }
      var sb = el('button', 'qz-act skip', 'رد کردن'); sb.type = 'button'; sb.onclick = function () { if (answers[i] === undefined) reveal(-1); }; acts.appendChild(sb);
      box.appendChild(acts); box.appendChild(hintBox);
    }
    render();
  }
  window.khayyamShowQuiz = showQuiz;
  // a plain-words reason for a failed voice connection (the technical text is shown under it)
  function voiceWhy(err) {
    var m = String((err && err.message) || ''), st = err && err.stage, code = err && err.status;
    if (st === 'session') {
      if (code === 429 && /another session/i.test(m)) return 'جلسهٔ صوتی قبلی هنوز بسته نشده است. چند ثانیه صبر کنید و دوباره امتحان کنید.';
      if (code === 429 && err.weekUsedUp) return 'سهمیهٔ صدای این هفته تمام شد.';
      if (code === 429) return 'سهمیهٔ صوتی امروز تمام شده است.';
      if (code === 403) return 'این حساب هنوز اجازهٔ گفتگوی صوتی ندارد (ایمیل تأیید نشده یا حساب آزمایشی نیست).';
      if (code === 401) return 'وارد حساب‌تان نیستید؛ دوباره وارد شوید.';
      if (code === 502 || code === 503) return 'سرویس صوتی پاسخ نداد. کمی بعد دوباره امتحان کنید.';
    }
    if (st === 'webrtc') return 'اتصال به سرور صدا رد شد. اینترنت یا فیلترشکن را بررسی کنید.';
    if (st === 'channel') return 'اتصال صدا برقرار نشد (کانال باز نشد). اینترنت را بررسی کنید.';
    return 'اتصال صوتی برقرار نشد.';
  }
  function connectLive(d, resumed, pic, carry) {
    if (cls) cls.voiceClass = true;
    var h = liveHandlers(); h.classId = d.id; h.resumed = !!resumed; h.firstText = resumed ? '' : (d.request || ''); if (pic) h.firstPicture = pic;
    if (carry) { h.continued = true; h.carry = carry; }
    // the class voice: GPT-Live with a teaching brain (tutor_glive.js), or the older realtime voice (server switch CLASS_VOICE_ENGINE)
    live = (window.KHY_CLASS_ENGINE === 'live' && TutorLive.LiveSession) ? new TutorLive.LiveSession(h) : new TutorLive.Session(h);
    setPrep(true, 'در حال اتصال به استاد…', 'اگر مرورگر اجازهٔ میکروفون را پرسید، «اجازه» را بزنید.', true);
    Stat.busy('voice', 'در حال اتصال به استاد…', 0, 60000);
    return live.start().then(function () {
      setPrep(false, '', '', true);
      Stat.ok('voice', 'به استاد وصل شدید ✓', 2600);
      showStuTools(true); flushAfterLive();
      Stat.busy('wait', 'استاد می‌آید…', 0, 30000);
      $('board-empty').hidden = !cls.lobby; $('board-controls').hidden = !!cls.lobby; $('lesson-title').textContent = cls.lobby ? 'گفتگو با استاد' : cls.title;
      $('classroom').dataset.live = '1';
      $('voice-record-btn').classList.add('live');
      placeholder('هر وقت خواستید صحبت کنید، یا اینجا بنویسید…');
      showPane('board');
    }).catch(function (err) {
      if (global_console()) console.warn('live voice failed', err);
      var sess = live; live = null; try { sess.stop(); } catch (e) {}
      $('voice-record-btn').classList.remove('live', 'muted');
      setPrep(false, '', '', true); setWaiting(false); resetStu(); afterLive = [];
      var denied = err && /Permission|NotAllowed|denied/i.test(String(err.name || err.message || err));
      var why = voiceWhy(err), tech = String((err && (err.message || err.name)) || '').slice(0, 160);
      Stat.fail('voice', denied ? 'میکروفون اجازه نگرفت. اجازه بدهید و دوباره امتحان کنید.' : why, 9000);
      if (err && err.status === 429 && (err.voiceUsedUp || err.weekUsedUp)) {        // the class voice is used up: go on in writing at once
        Stat.clear('voice');
        if (err.quota) lastQuota = err.quota;
        setVoiceOut(true); loadVoice();
        var empty = !(d.beats || []).length && !(d.outline || []).length;
        voiceOutNote(lastQuota);
        if (empty) {                           // nothing was taught yet: the same request becomes a written class
          var req = d.request || '';
          api('/api/class/' + d.id, null, 'DELETE').then(function () {
            if (cls && cls.id === d.id) cls = null;
            loadSaved();
            if (req) startClass(req, true, true); else { setPrep(false, '', '', true); placeholder('بنویسید چه می‌خواهید بیاموزید…'); }
          });
        } else textContinue([]);               // a class with a board: the teacher goes on writing from where it was
        return false;
      }
      addMessage('ai', denied ? 'برای صنف صوتی به میکروفون نیاز است. اجازهٔ میکروفون را بدهید و دوباره امتحان کنید.' : why + (tech ? '\n(' + tech + ')' : ''),
        linkRow('ادامه با نوشتن', function (a) {
          a.parentNode.remove();
          var req = d.request || d.title || '';
          api('/api/class/' + d.id, null, 'DELETE').then(function () { if (cls && cls.id === d.id) { cls = null; } loadSaved(); if (req) startClass(req, true); });
        }));
      return false;
    });
  }
  // the conversation became a class (the teacher called start_class, or began drawing): show the board
  function leaveLobby(drawn) {
    if (!cls || !cls.lobby) return;
    cls.lobby = false;
    $('board-empty').hidden = true; $('board-controls').hidden = false;
    boardNews();
    if (drawn && cls.title === 'گفتگو با استاد') $('lesson-title').textContent = 'گفتگو با استاد';
    renderPath();
  }
  function global_console() { return typeof console !== 'undefined'; }
  function startLiveClass(text) {
    var start = document.querySelector('.class-start'); if (start) start.remove();
    if (text) addMessage('user', text);
    $('user-input').value = ''; $('user-input').style.height = 'auto';
    busy = true; $('send-btn').disabled = true;
    setPrep(true, 'در حال اتصال به استاد…', 'اگر مرورگر اجازهٔ میکروفون را پرسید، «اجازه» را بزنید.', true);
    Stat.busy('voice', 'در حال آماده‌کردن صنف…', 0, 60000);
    showPane('board');
    api('/api/class/voice/new', { topic: text }).then(function (d) {
      busy = false; $('send-btn').disabled = false;
      if (d.__status === 401) { setPrep(false, '', '', true); Stat.fail('voice', 'برای شروع باید وارد حساب‌تان شوید.'); loginNotice(); return; }
      if (d.__status !== 200 || d.error) { setPrep(false, '', '', true); Stat.fail('voice', d.error || 'شروع صنف ممکن نشد.'); addMessage('ai', d.error || 'شروع صنف ممکن نشد.'); return; }
      return openClass(d, {}).then(function () { board.live = true; return connectLive(d, false); }).then(function () { loadSaved(); });
    }).catch(function () { busy = false; $('send-btn').disabled = false; setPrep(false, '', '', true); Stat.fail('voice', 'ارتباط برقرار نشد. اینترنت را بررسی کنید.'); addMessage('ai', 'ارتباط برقرار نشد. اینترنت را بررسی کنید.'); });
  }
  function resumeLive(d) {
    if (busy) return;
    if (liveAll.length) showAsLeft();   // the board as it was left
    cls.status = 'active'; cls.done = false;
    Stat.busy('voice', 'در حال برگرداندن صنف…', 0, 60000);
    connectLive(d, true).then(function () { loadSaved(); });
  }
  // the teacher continues the lesson in a NEW class (a fresh voice and a clean board, same plan and step): save this one, open that one
  function continueLive() {
    var info = live.continueNew || {}, carry = null;
    try { carry = live.carry(); } catch (e) { carry = null; }
    closing = true;
    var id = cls.id, tr = live.stop(); live = null; resetStu(); afterLive = [];
    Stat.clear('think'); Stat.clear('wait'); hideQuiz();
    $('voice-record-btn').classList.remove('live', 'muted', 'talking'); delete $('classroom').dataset.live;
    Stat.busy('cont', 'صنف تازه آماده می‌شود…', 0, 90000);
    function sameClass() {                    // no new class could be made: the same class goes on with a fresh voice
      return api('/api/class/' + id).then(function (o) {
        closing = false; Stat.clear('cont');
        if (o.__status !== 200) { Stat.fail('save', 'باز کردن صنف ممکن نشد.'); loadSaved(); return; }
        return openClass(o, {}).then(function () { board.live = true; return connectLive(o, true); }).then(function () { loadSaved(); });
      });
    }
    api('/api/class/' + id + '/continue', { pos: Math.max(0, stepCount() - 1), transcript: tr, left_off: info.left_off || '' }).then(function (d) {
      if (d.__status !== 200 || !d.id) { Stat.warn('cont', 'صنف تازه باز نشد؛ همین صنف ادامه می‌یابد.', 5000); return sameClass(); }
      closing = false; Stat.clear('cont');
      addMessage('ai', 'ادامهٔ درس در صنف تازه: «' + d.title + '». تخته تازه است و از همان‌جا ادامه می‌دهیم.');
      return openClass(d, {}).then(function () { board.live = true; return connectLive(d, true, null, carry || {}); }).then(function () { loadSaved(); });
    }).catch(function () { Stat.warn('cont', 'صنف تازه باز نشد؛ همین صنف ادامه می‌یابد.', 5000); sameClass().catch(function () { closing = false; }); });
  }
  // ---- writing instead of voice ----
  function setVoiceOut(on) {
    voiceOut = !!on;
    var room = $('classroom'); if (voiceOut) room.dataset.textonly = '1'; else delete room.dataset.textonly;
    var pill = $('text-mode'); if (pill) pill.hidden = !voiceOut;
    ['voice-record-btn', 'top-mic', 'dock-mic'].forEach(function (id) {
      var b = $(id); if (!b) return;
      b.classList.toggle('voice-out', voiceOut);
      b.title = voiceOut ? 'صدای صنف فعلاً تمام شده است؛ صنف با نوشتن ادامه دارد' : (id === 'voice-record-btn' ? 'گفتگوی صوتی با استاد' : 'روشن یا خاموش کردن میکروفون');
    });
    if (voiceOut && !live) placeholder(cls ? 'سؤال یا جوابتان را بنویسید…' : 'بنویسید چه می‌خواهید بیاموزید…');
  }
  // tell the student once (or again when they press the mic): why, what happens now, when the voice comes back
  var voiceOutSaid = false;
  // how deeply the teacher thinks: remembered on this device, sent when the class voice starts
  (function () {
    var sel = $('think-level'); if (!sel) return;
    var saved = ''; try { saved = localStorage.getItem('khy_think') || ''; } catch (e) {}
    if (['', 'medium', 'high'].indexOf(saved) < 0) saved = '';
    sel.value = saved; window.KHY_THINK = saved;
    sel.addEventListener('change', function () {
      window.KHY_THINK = sel.value; try { localStorage.setItem('khy_think', sel.value); } catch (e) {}
      var live = window.__live && window.__live.active;
      addMessage('ai', (sel.value === 'high' ? 'استاد از این به بعد خیلی عمیق فکر می‌کند: برای سوال‌های سخت بهتر است، اما جواب‌ها دیرتر می‌آیند و سهمیهٔ صدا زودتر تمام می‌شود.'
        : sel.value === 'medium' ? 'استاد از این به بعد عمیق‌تر فکر می‌کند: جواب‌ها کمی دیرتر می‌آیند.' : 'استاد دوباره به اندازهٔ عادی فکر می‌کند و زودتر جواب می‌دهد.')
        + (live ? ' این تغییر از وصل شدن بعدی صدا اثر می‌کند.' : ''));
    });
  })();
  function voiceOutNote(q, again) {
    if (voiceOutSaid && !again) return;
    voiceOutSaid = true;
    var wk = q && q.week, month = q && q.usd_left != null && q.usd_left <= 0;
    var back = month ? ' صدای صنف با ماه بعد دوباره باز می‌شود.' : (wk && wk.resets_at ? ' صدای صنف دوباره: ' + weekDay(wk.resets_at) + '.' : '');
    var t = (month ? 'صدای صنف این ماه تمام شد' : 'صدای صنف این هفته تمام شد') + '؛ صنف با نوشتن ادامه دارد: استاد روی تخته می‌نویسد و شما همین‌جا بنویسید.' + back;
    if (!offerBorrow(q, voiceBack, t)) addMessage('ai', t);
  }
  // next week's part was moved into this week: the voice is back
  function voiceBack() {
    setVoiceOut(false); voiceOutSaid = false;
    if (cls && cls.id && cls.d) addMessage('ai', 'صدای صنف دوباره باز شد.', linkRow('ادامهٔ صنف با صدا', function (a) { a.parentNode.remove(); resumeVoiceNow(); }));
    else addMessage('ai', 'صدای صنف دوباره باز شد. میکروفون را بزنید یا بنویسید چه می‌خواهید بیاموزید.');
  }
  // the live session's allowance ran out in the middle of a class
  function voiceEnded() {
    if (!live || !cls || closing) return;
    var tr = live.stop(); live = null; resetStu(); afterLive = [];
    Stat.clear('think'); Stat.clear('wait'); hideQuiz();
    $('voice-record-btn').classList.remove('live', 'muted', 'talking'); delete $('classroom').dataset.live;
    Stat.busy('quota', 'صدای صنف تمام شد؛ ادامه با نوشتن…', 0, 30000);
    api('/api/voice/quota').then(function (q) {
      Stat.clear('quota');
      if (q && q.__status === 200 && q.remaining_seconds > 0 && q.cost_check_ok !== false) {   // only this session's time was over
        if (cls && cls.d) resumeLive(cls.d);
        return;
      }
      if (q && q.__status === 200) lastQuota = q;
      setVoiceOut(true); loadVoice(); voiceOutNote(lastQuota, true); textContinue(tr);
    }).catch(function () { Stat.clear('quota'); setVoiceOut(true); voiceOutNote(lastQuota, true); textContinue(tr); });
  }
  // the same class goes on in writing from where the voice left it
  function textContinue(tr) {
    if (!cls || !board) return;
    var id = cls.id, tries = 0;
    cls.voiceClass = false; board.holdAtEnd = false;
    busy = true; $('send-btn').disabled = true; typing(); setWaiting(true, 'استاد ادامهٔ درس را می‌نویسد…'); showPane('board');
    (function go() {
      api('/api/class/' + id + '/to_text', { transcript: tr || [] }).then(function (d) {
        if (!cls || cls.id !== id) return;
        if (d.busy && tries++ < 6) { setTimeout(go, 1800); return; }
        busy = false; $('send-btn').disabled = false; untyping(); setWaiting(false);
        if (d.limited) { limitNotice(d.reset_ts); return; }
        if (d.empty) { placeholder('بنویسید چه می‌خواهید بیاموزید…'); return; }
        if (d.__status !== 200 || d.error) {
          addMessage('ai', d.error || 'ادامه با نوشتن ممکن نشد.', linkRow('دوباره امتحان کنید', function (a) { a.parentNode.remove(); textContinue(tr); }));
          return;
        }
        for (var k = d.from; k < d.from + d.beats.length; k++) spoken[k] = true;
        if (typeof d.step === 'number') { cls.step = d.step; renderPath(); }
        if (d.action === 'done') cls.done = true;
        placeholder('سؤال یا جوابتان را بنویسید…');
        board.setTimeline(d.from, d.beats); board.gotoScene(d.from, true);
        loadSaved();
      }).catch(function () {
        busy = false; $('send-btn').disabled = false; untyping(); setWaiting(false);
        addMessage('ai', 'ارتباط برقرار نشد.', linkRow('دوباره امتحان کنید', function (a) { a.parentNode.remove(); textContinue(tr); }));
      });
    })();
  }
  var idleEnded = false;                     // the voice was closed because nobody spoke for a few minutes
  function finishLive() {
    if (!live || !cls || closing) return;
    if (live.continueNew) { continueLive(); return; }
    closing = true;
    var idle = idleEnded; idleEnded = false;
    var IDLE_T = 'چند دقیقه کسی صحبت نکرد، پس صدا را بستم تا سهمیهٔ شما بیهوده مصرف نشود.';
    var id = cls.id, nx = live.nextClass || null, tr = live.stop(); live = null; resetStu(); afterLive = [];
    Stat.clear('think'); Stat.clear('wait'); Stat.busy('save', 'صنف ذخیره می‌شود…', 0, 90000);
    hideQuiz();
    $('voice-record-btn').classList.remove('live', 'muted', 'talking'); delete $('classroom').dataset.live;
    typing();
    api('/api/class/' + id + '/pause', { pos: Math.max(0, stepCount() - 1), transcript: tr }).then(function (d) {
      untyping(); closing = false; setWaiting(false);
      if (d.__status !== 200) { Stat.fail('save', 'ذخیرهٔ صنف ممکن نشد.'); pendingVoice = false; return; }
      Stat.ok('save', 'صنف ذخیره شد ✓', 2600);
      if (pendingVoice && cls && !d.deleted) { pendingVoice = false; setTimeout(resumeVoiceNow, 300); }
      pendingVoice = false;
      if (d.deleted) { addMessage('ai', (idle ? IDLE_T + ' ' : '') + 'هر وقت خواستید دوباره بیایید و بگویید چه می‌خواهید بیاموزید.', linkRow('شروع تازه', function () { newClass(); })); cls = null; loadSaved(); return; }
      if (cls) cls.status = 'paused';
      var links = nx ? linkRow('ادامه با صنف تازه: ' + nx.title, function () { startLiveClass(nx.request); }) : linkRow('صنف تازه', function () { newClass(); });
      if (idle) links = linkRow('ادامهٔ صنف', function (a) { a.parentNode.remove(); resumeVoiceNow(); });
      addMessage('ai', (idle ? IDLE_T + ' ' : '') + 'صنف ذخیره شد. هر وقت خواستید از همین‌جا ادامه می‌دهیم.' + (d.summary && !idle ? '\n\n' + d.summary : ''), links);
      loadSaved();
    }).catch(function () { untyping(); closing = false; pendingVoice = false; setWaiting(false); Stat.fail('save', 'ذخیرهٔ صنف ممکن نشد.'); });
  }

  /* ───────── pictures and document pages ───────── */
  function toJpeg(file, maxSide, q) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var k = Math.min(1, maxSide / Math.max(im.naturalWidth, im.naturalHeight, 1)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { if (b) resolve(b); else reject(new Error('jpeg')); }, 'image/jpeg', q);
      };
      im.onerror = function () { URL.revokeObjectURL(url); reject(new Error('decode')); };
      im.src = url;
    });
  }
  function blobUrl(blob) {
    return new Promise(function (resolve, reject) { var r = new FileReader(); r.onload = function () { resolve(r.result); }; r.onerror = function () { reject(r.error); }; r.readAsDataURL(blob); });
  }
  function regionsNote(info) {
    var L = [];
    if (info.summary) L.push('What it shows: ' + info.summary);
    if (info.regions && info.regions.length) {
      L.push('Parts you can point at (use these ids as "region"):');
      info.regions.slice(0, 18).forEach(function (r) { L.push('  ' + r.id + ': ' + r.label + (r.what ? ' - ' + r.what : '') + (r.text ? ' ; "' + String(r.text).slice(0, 90) + '"' : '')); });
    }
    if (info.text) L.push('Text in it: ' + String(info.text).slice(0, 700));
    return L.join('\n');
  }
  function pictureNote(items, pdf, info, words) {
    var first = items[0], last = items[items.length - 1], L = [];
    L.push('[تصویر از شاگرد] The student has just sent ' + (pdf ? 'a document' : 'a picture') + ' ("' + first.title + '").');
    if (pdf) L.push('It has ' + (first.pages || items.length) + ' pages' + (items.length < (first.pages || 0) ? ' (only the first ' + items.length + ' can be used)' : '') + '. The pages are the keys ' + first.key + (items.length > 1 ? ' to ' + last.key : '') + ' in order (page 1 = ' + first.key + '). The image attached is page 1 (' + first.key + ').');
    else L.push('Its key is ' + first.key + '. The image is attached.');
    L.push(info ? regionsNote(info) : 'You have not looked at it closely yet: call the tool "look" with its key before you point at anything.');
    if (words) L.push('The student wrote with it: «' + words + '»');
    L.push('Put the picture on the board ONCE (board op "image", image "' + first.key + '"); it then stays there for the whole talk, so never show it again.');
    L.push(words
      ? 'Do what the student asked, using the picture (see PICTURES: the tasks).'
      : 'The student has not said what they want. Do not start explaining yet. Say in one short sentence what you see, then ask ONE short question in Dari offering the choices that fit this picture (for example: solve it with you, learn the lesson in it, translate it, check their answer, or something else), and wait for the answer.');
    return L.join('\n');
  }
  function addPictureMessage(items, pdf) {
    var first = items[0], img = document.createElement('img');
    img.className = 'chat-thumb'; img.src = first.url; img.alt = first.title;
    addMessage('user', pdf ? 'فایل «' + first.title + '»' + (first.pages ? ' (' + faNum(first.pages) + ' صفحه)' : '') : 'یک تصویر فرستادم.', img);
  }
  window.pickFile = function () {
    if (!liveWanted) { Stat.warn('pic', 'فرستادن عکس در صنف صوتی فعال است.', 4500); return; }
    if (busy || closing) { Stat.warn('pic', 'یک لحظه صبر کنید.', 4500); return; }
    if (cls && cls.id && !live) { Stat.warn('pic', 'برای فرستادن عکس، اول صنف را با صدا ادامه بدهید.', 4500); return; }
    $('file-input').click();
  };
  function sendFile(file) {
    if (!file) return Promise.resolve();
    if (busy || closing) { Stat.warn('pic', 'یک لحظه صبر کنید.', 4500); return Promise.resolve(); }
    if (!liveWanted) { Stat.warn('pic', 'فرستادن عکس در صنف صوتی فعال است.', 4500); return Promise.resolve(); }
    if (cls && cls.id && !live) { Stat.warn('pic', 'برای فرستادن عکس، اول صنف را با صدا ادامه بدهید.', 4500); return Promise.resolve(); }
    var pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
    if (!pdf && !/^image\//.test(file.type || '')) { Stat.warn('pic', 'فقط عکس یا فایل PDF بفرستید.', 4500); return Promise.resolve(); }
    if (file.size > 40 * 1024 * 1024) { Stat.warn('pic', 'فایل خیلی بزرگ است (حداکثر ۱۲ مگابایت, 4500).', 4500); return Promise.resolve(); }
    busy = true; $('send-btn').disabled = true;
    var fresh = !(cls && cls.id), d = null, items = null, info = null, small = null;
    var words = ($('user-input').value || '').trim().slice(0, 400);
    if (words) { $('user-input').value = ''; $('user-input').style.height = 'auto'; }
    Stat.busy('pic', pdf ? 'در حال فرستادن فایل…' : 'در حال فرستادن تصویر…', 0, 90000);
    if (fresh) { var st = document.querySelector('.class-start'); if (st) st.remove(); setPrep(true, 'استاد تصویر را می‌بیند…', 'چند لحظه صبر کنید.', true); showPane('board'); }
    var p = fresh ? api('/api/class/voice/new', { topic: '' }).then(function (r) {
      if (r.__status === 401) { loginNotice(); throw { quiet: true }; }
      if (r.__status !== 200 || r.error) throw new Error(r.error || 'شروع صنف ممکن نشد.');
      d = r; return openClass(r, {}).then(function () { board.live = true; });
    }) : Promise.resolve().then(function () { d = { id: cls.id }; });
    return p.then(function () {
      return (pdf ? Promise.resolve(file) : toJpeg(file, 1600, .88).catch(function () { return file; }));
    }).then(function (blob) {
      var fd = new FormData(); fd.append('file', blob, pdf ? (file.name || 'file.pdf') : String(file.name || 'photo').replace(/\.\w+$/, '') + '.jpg');
      return fetch('/api/class/' + d.id + '/upload', { method: 'POST', body: fd, credentials: 'same-origin' });
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (up) {
        if (!r.ok || !up.ok || !(up.items || []).length) throw new Error(up.error || 'بارگذاری ممکن نشد.');
        items = up.items; addPictureMessage(items, pdf); feedRegions(items);
      });
    }).then(function () {
      Stat.busy('pic', pdf ? 'استاد صفحه‌ها را می‌خواند…' : 'استاد تصویر را بررسی می‌کند…', 0, 90000);
      var tm = new Promise(function (res) { setTimeout(function () { res(null); }, 30000); });
      return Promise.race([api('/api/class/' + d.id + '/look', { image: items[0].key }), tm]).then(function (lk) { if (lk && lk.ok) { info = lk; feedRegions(null, lk); } }).catch(function () {});
    }).then(function () {
      return (pdf ? fetch(items[0].url, { credentials: 'same-origin' }).then(function (r) { return r.blob(); }) : Promise.resolve(file))
        .then(function (b) { return toJpeg(b, 1280, .82); }).then(blobUrl).then(function (u) { small = u; }).catch(function () { small = null; });
    }).then(function () {
      var pic = { note: pictureNote(items, pdf, info, words), dataUrl: small, title: items[0].title };
      busy = false; $('send-btn').disabled = false;
      if (live) {
        setWaiting(false);
        if (!live.sendPicture(pic)) { Stat.fail('pic', 'هنوز به استاد وصل نیستید.'); return; }
        Stat.ok('pic', (pdf ? 'فایل' : 'تصویر') + ' به استاد رسید ✓', 2400); Stat.busy('think', 'استاد ' + (pdf ? 'فایل' : 'تصویر') + ' را می‌بیند…', 0, 40000);
        return;
      }
      Stat.busy('pic', 'در حال اتصال به استاد…', 0, 90000);
      return connectLive(d, false, pic).then(function (r) {
        if (r === false) Stat.clear('pic');
        else { Stat.ok('pic', (pdf ? 'فایل' : 'تصویر') + ' به استاد رسید ✓', 2400); Stat.busy('think', 'استاد ' + (pdf ? 'فایل' : 'تصویر') + ' را می‌بیند…', 0, 40000); }
        loadSaved();
      });
    }).catch(function (err) {
      busy = false; $('send-btn').disabled = false; setWaiting(false);
      if (words && !$('user-input').value) $('user-input').value = words;
      if (fresh) {
        setPrep(false, '', '', true);
        if (d && d.id) api('/api/class/' + d.id, null, 'DELETE').then(function () { if (cls && cls.id === d.id) newClass(); loadSaved(); });   // nothing came of it: no empty class is left behind
      }
      if (err && err.quiet) { Stat.clear('pic'); return; }
      Stat.fail('pic', (err && err.message) || 'فرستادن تصویر ممکن نشد.', 7000);
    });
  }
  (function pictureInit() {
    var inp = $('file-input'), room = $('classroom'), ta = $('user-input');
    if (liveWanted) { $('attach-btn').hidden = false; document.body.classList.add('live-on'); }
    inp.addEventListener('change', function () { var f = inp.files && inp.files[0]; inp.value = ''; if (f) sendFile(f); });
    var hasFiles = function (e) { return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0; };
    ['dragenter', 'dragover'].forEach(function (n) { room.addEventListener(n, function (e) { if (hasFiles(e)) { e.preventDefault(); room.classList.add('dropping'); } }); });
    ['dragleave', 'drop'].forEach(function (n) { room.addEventListener(n, function () { room.classList.remove('dropping'); }); });
    room.addEventListener('drop', function (e) { if (!hasFiles(e)) return; e.preventDefault(); var f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) sendFile(f); });
    ta.addEventListener('paste', function (e) { var fs = e.clipboardData && e.clipboardData.files; if (fs && fs.length) { e.preventDefault(); sendFile(fs[0]); } });
  })();


  /* ───────── the student on the board: pointing, writing, typing ───────── */
  var stuTimer = 0;
  function showStuTools(on) {
    var bar = $('stu-tools'); if (!bar) return;
    bar.hidden = !on;
    if (!on) resetStu();
  }
  // forget the temporary marks and popups (the toolbar itself stays while a class is open)
  function resetStu() {
    clearTimeout(stuTimer); var sb = $('stu-send'); if (sb) sb.hidden = true; Stat.clear('ask'); Stat.clear('turn');
    if (board && board.setTool) { board.setTool(null); board.studentClear(); }
    var bar = $('stu-tools'); if (bar && !(cls && cls.id && liveWanted)) bar.hidden = true;
  }
  function stuSpoke(quiet) { clearTimeout(stuTimer); Stat.clear('ask'); }       // the student (or the teacher) is talking: the "say what you want" hint is over
  function descText(d) {
    var L = [];
    if (d.lines && d.lines.length) { L.push('Text lines under it (element id: text):'); d.lines.slice(0, 8).forEach(function (l) { L.push('  ' + l.id + ': «' + l.s + '»'); }); }
    if (d.formulas && d.formulas.length) { L.push('Formulas under it:'); d.formulas.slice(0, 4).forEach(function (f) { L.push('  ' + f.id + ': ' + f.m); }); }
    (d.pictures || []).forEach(function (p) {
      L.push('Picture ' + p.key + ' (its element id ' + p.id + '): it covers this area of the picture [' + p.area.join(', ') + '] (thousandths: left, top, width, height)' +
        (p.regions.length ? '; named parts under it: ' + p.regions.map(function (r) { return r.id + ' (' + r.label + (r.text ? ': «' + String(r.text).slice(0, 80) + '»' : '') + ')'; }).join(', ')
          : '; no named part is there, so point with "area" or call look with find'));
    });
    if (d.things && d.things.length) L.push('Other things there: ' + d.things.slice(0, 5).map(function (x) { return x.id + ' (' + x.kind + (x.label ? ' ' + x.label : '') + ')'; }).join(', '));
    if (!L.length) L.push('Nothing you drew is under it (empty board).');
    return L.join('\n');
  }
  function padRect(r, pad) { return [Math.max(0, r[0] - pad), Math.max(0, r[1] - pad), r[2] + 2 * pad, r[3] + 2 * pad]; }
  function thumbMessage(text, dataUrl) {
    var img = document.createElement('img'); img.className = 'chat-thumb'; img.src = dataUrl; img.alt = text;
    addMessage('user', text, img);
  }
  function onStuSelect(info) {
    var whole = board.snapshot({ targetW: 1000 }), crop = board.snapshot({ rect: padRect(info.rect, 36), targetW: 640 });
    var note = '[انتخاب شاگرد] The student pointed at a part of the board with their gold pointer (outlined in yellow in the first picture; the second picture is a close-up of it).\n' + descText(info.desc) +
      '\nThis is exactly what they mean. Answer about THIS part only: first point at it with a cue (point with "target" = the element id, or the picture "region"/"area"), say in a sentence what it is, then explain it more simply. If they have not asked anything yet, say you see it and ask which part troubles them, then wait.';
    thumbMessage('این قسمت را نشان دادم.', crop);
    withLive(function () {
      live.sendBoardNote(note, [whole, crop], false, '[انتخاب شاگرد روی تخته]');
      Stat.ok('sel', 'این قسمت را به استاد نشان دادید ✓', 1800);
      Stat.busy('ask', 'حالا بگویید چه می‌خواهید دربارهٔ آن بدانید…', 0, 14000);
      clearTimeout(stuTimer);
      stuTimer = setTimeout(function () { Stat.clear('ask'); if (live) live.nudge(); }, 8500);          // marked it and said nothing: the teacher asks which part
    });
  }
  // the named parts (with their boxes) of the student's pictures, so the board can tell which part a marker covers
  function feedRegions(items, info) {
    if (!board || !board.setPicInfo) return;
    (items || []).forEach(function (m) { if (m && m.key && m.regions && m.regions.length) board.setPicInfo(m.key, m.regions); });
    if (info && info.image && info.regions) board.setPicInfo(info.image, info.regions);
  }
  function onStuInk() { var b = $('stu-send'); if (cls && cls.id) b.hidden = false; }
  function sendInk() {
    if (!board || !cls) return;
    var t = board.takeInk(); if (!t) { $('stu-send').hidden = true; return; }
    $('stu-send').hidden = true; Stat.clear('turn'); stuSpoke();
    thumbMessage('روی تخته نوشتم.', t.crop);
    Stat.busy('ink', 'استاد نوشتهٔ شما را می‌خواند…', 0, 40000);
    var id = cls && cls.id;
    var tm = new Promise(function (res) { setTimeout(function () { res(null); }, 25000); });
    Promise.race([api('/api/class/' + id + '/read_ink', { image: t.crop }), tm]).catch(function () { return null; }).then(function (d) {
      var rd = d && d.ok ? d : null, L = [];
      L.push('[نوشتهٔ شاگرد روی تخته] The student wrote this BY HAND on the board with their own pen (' + (t.color || 'blue') + ' ink).');
      if (rd && rd.text) L.push('My reading of it: «' + rd.text + '» (kind: ' + rd.kind + ', confidence ' + rd.confidence.toFixed(2) + (rd.note ? '; unclear: ' + rd.note : '') + ').');
      else L.push('The reading tool could not read it; read it yourself from the first picture and say what you read.');
      L.push('Where it is: ' + descText(t.desc));
      L.push('The first picture is their writing alone (dark on white), the second is the whole board. React like their teacher: say back what you read if it is uncertain or matters, then judge it kindly (a green tick or a red circle on it, one sentence why, a hint before the full answer).');
      Stat.clear('ink');
      withLive(function () {
        live.sendBoardNote(L.join('\n'), [t.crop, t.board], true, '[نوشتهٔ شاگرد روی تخته] ' + (rd && rd.text ? rd.text : ''));
        Stat.ok('ink', 'نوشته به استاد رسید ✓', 2000); Stat.busy('think', 'استاد نوشتهٔ شما را می‌بیند…', 0, 40000);
      });
    });
  }
  function onStuTyped(info) {
    stuSpoke(); Stat.clear('turn');
    var note = '[نوشتهٔ تایپی شاگرد] The student typed this on the board (in their ' + (info.color || 'blue') + ' pen): «' + info.text + '».\nWhere it is: ' + descText(info.desc) +
      '\nReact like their teacher: judge it kindly (a green tick or a red circle on it, one sentence why, a hint before the full answer), or answer it if it is a question.';
    var imgs = [board.snapshot({ rect: padRect(info.rect, 60), targetW: 700 }), board.snapshot({ targetW: 1000 })];
    addMessage('user', info.text);
    withLive(function () {
      live.sendBoardNote(note, imgs, true, '[نوشتهٔ تایپی روی تخته] ' + info.text);
      Stat.ok('typed', 'نوشته به استاد رسید ✓', 1800); Stat.busy('think', 'استاد نوشتهٔ شما را می‌بیند…', 0, 40000);
    });
  }
  function wireStudent(b) {
    var bar = $('stu-tools');
    b.on('color', function (hex) { [].forEach.call(document.querySelectorAll('.stu-col'), function (x) { var on = x.dataset.color === hex; x.classList.toggle('on', on); x.setAttribute('aria-checked', on ? 'true' : 'false'); }); });
    b.on('select', onStuSelect).on('ink', onStuInk).on('typed', onStuTyped).on('tool', function (name) {
      [].forEach.call(bar.querySelectorAll('.stu-btn[data-tool]'), function (x) { x.classList.toggle('on', x.dataset.tool === name); });
      var cols = $('stu-colors'); if (cols) cols.hidden = name !== 'pen';
      if (name === 'point') Stat.info('با موس یا انگشت روی تخته نشان بدهید یا دور چیزی خط بکشید؛ بعد بگویید چه می‌خواهید.', 5200);
      else if (name === 'pen') Stat.info('با انگشت یا قلم بنویسید؛ وقتی تمام شد «فرستادن نوشته» را بزنید.', 5200);
      else if (name === 'type') Stat.info('روی تخته بزنید، بنویسید و Enter بزنید.', 4500);
    }).on('turn', function (turn) {
      if (!live || !live.active) return;
      showStuTools(true);
      if (!b.stu || b.stu.tool !== 'pen') b.setTool('pen');
      Stat.busy('turn', 'نوبت شماست: ' + (turn.label || 'روی تخته بنویسید') + ' — بعد «فرستادن نوشته» را بزنید.', 0, 240000);
    });
  }
  (function stuInit() {
    var bar = $('stu-tools'); if (!bar) return;
    [].forEach.call(bar.querySelectorAll('.stu-btn[data-tool]'), function (x) { x.addEventListener('click', function () { if (board) board.setTool(x.dataset.tool); }); });
    var cols = $('stu-colors');
    if (cols && window.KB && KB.PEN_COLORS) KB.PEN_COLORS.forEach(function (c, i) {
      var x = document.createElement('button'); x.type = 'button'; x.className = 'stu-col' + (i ? '' : ' on'); x.dataset.color = c.hex;
      x.style.setProperty('--c', c.hex); x.setAttribute('role', 'radio'); x.setAttribute('aria-checked', i ? 'false' : 'true'); x.setAttribute('aria-label', 'قلم ' + c.fa); x.title = c.fa;
      x.addEventListener('click', function () { if (board && board.setPenColor) board.setPenColor(c.hex); });
      cols.appendChild(x);
    });
    $('stu-undo').addEventListener('click', function () { if (board && board.studentUndo()) { if (!board.unsent().length) $('stu-send').hidden = true; } });
    $('stu-send').addEventListener('click', sendInk);
  })();

  /* ───────── level, XP, class progress and "what the tutor knows" ───────── */
  var me = null, popT = 0;
  var SUBJ_FA = { math: 'ریاضی', science: 'ساینس', english: 'انگلیسی', social: 'علوم اجتماعی', dari: 'ادبیات', computer: 'کمپیوتر', other: 'مضمون‌های دیگر' };
  function renderStrip() {
    var strip = $('pstrip'); if (!strip || !me) return;
    strip.hidden = false;
    var x = me.xp || {};
    $('ps-lv-n').textContent = faNum(x.level || 1); $('ps-lv-name').textContent = x.name || '';
    $('ps-xp-fill').style.width = Math.max(2, Math.min(100, (x.into || 0) / Math.max(1, x.need || 100) * 100)) + '%';
    $('ps-xp-t').textContent = faNum(x.into || 0) + ' / ' + faNum(x.need || 100);
    renderClassBar();
  }
  function renderClassBar() {
    var box = $('ps-cls'); if (!box) return;
    var out = cls && !cls.lobby ? (cls.outline || []) : [];
    if (!out.length) { box.hidden = true; return; }
    var n = out.length, done = Math.min(cls.step || 0, n);
    box.hidden = false;
    $('ps-cls-t').textContent = 'این صنف: ' + faNum(done) + ' از ' + faNum(n);
    $('ps-cls-fill').style.width = Math.max(done ? 3 : 0, done / n * 100) + '%';
  }
  function loadMe() {
    api('/api/class/me').then(function (d) { if (d && d.ok) { me = d; renderStrip(); } });
  }
  // Voice allowance: the month's voice is split into four weeks. The chip shows how much of THIS week is used; a tap explains it
  // (and offers next week's allowance when this week is used up). Plans without a week (old server) show what is left, as before.
  var lastQuota = null;
  function weekDay(ts) {
    try { return new Date(ts * 1000).toLocaleDateString('fa-AF', { weekday: 'long', day: 'numeric', month: 'long' }); } catch (e) { return ''; }
  }
  function loadVoice() {
    var el = $('ps-voice'); if (!el) return;
    api('/api/voice/quota').then(function (q) {
      if (!q || q.__status !== 200 || !q.usd_cap) { el.hidden = true; return; }
      lastQuota = q;
      var wk = q.week, pct, title;
      if (wk) {
        pct = Math.max(0, Math.min(100, wk.pct_used || 0));
        if (q.usd_day_cap && q.usd_day_left != null && q.usd_day_left <= 0) pct = 100;
        $('ps-voice-t').textContent = faNum(pct) + '٪';
        el.className = 'ps-voice' + (pct >= 90 ? ' low' : pct >= 70 ? ' mid' : '');
        title = (wk.monthly ? 'صدای این ماه: ' : 'صدای این هفته: ') + faNum(pct) + '٪ استفاده شده' + (wk.resets_at ? '؛ تازه می‌شود: ' + weekDay(wk.resets_at) : '');
      } else {
        var left = q.usd_left, cap = q.usd_cap, label = 'این ماه';
        if (q.usd_day_cap && q.usd_day_left != null && q.usd_day_left < q.usd_left) { left = q.usd_day_left; cap = q.usd_day_cap; label = 'امروز'; }
        pct = Math.max(0, Math.min(100, Math.round(left / Math.max(0.0001, cap) * 100)));
        $('ps-voice-t').textContent = faNum(pct) + '٪';
        el.className = 'ps-voice' + (pct <= 10 ? ' low' : pct <= 30 ? ' mid' : '');
        title = 'صدای باقی‌مانده ' + label + ': ' + faNum(pct) + '٪';
      }
      el.title = title; el.setAttribute('aria-label', title);
      el.hidden = false;
      if (liveWanted && !live) {                // the class voice is used up: the classroom works in writing
        var out = q.remaining_seconds <= 0 && q.cost_check_ok !== false;
        if (out !== voiceOut) setVoiceOut(out);
      }
    }).catch(function () { el.hidden = true; });
  }
  // the student taps the chip: what the week looks like, in words
  window.showVoiceWeek = function () {
    var q = lastQuota, wk = q && q.week; if (!wk) return;
    var t = (wk.monthly ? 'صدای این ماه: ' : 'صدای این هفته: ') + faNum(wk.pct_used || 0) + '٪ استفاده شده.' + (wk.resets_at ? ' سهمیهٔ تازه: ' + weekDay(wk.resets_at) + '.' : '') +
      (wk.monthly ? '\nوقتی صدا تمام شد، صنف با نوشتن ادامه پیدا می‌کند.' : '\nسهمیهٔ صدای هر ماه به چهار هفته تقسیم شده است.') + (wk.borrowed ? ' این هفته از سهمیهٔ هفتهٔ بعد هم استفاده کرده‌اید.' : '');
    if (!offerBorrow(q, null, t)) addMessage('ai', t);
    showPane('chat');
  };
  // this week is used up: offer half of next week's allowance now (next week gets that much less)
  function offerBorrow(q, then, lead) {
    var wk = q && q.week; if (!wk || !wk.can_borrow) return false;
    addMessage('ai', (lead ? lead + '\n\n' : 'سهمیهٔ صدای این هفته تمام شد. ') + 'اگر بخواهید، نیمی از سهمیهٔ هفتهٔ بعد را همین حالا استفاده کنید؛ هفتهٔ بعد همان‌قدر کمتر می‌شود.',
      linkRow('استفاده از سهمیهٔ هفتهٔ بعد', function (a) {
        if (a.dataset.busy) return; a.dataset.busy = '1';
        api('/api/voice/borrow', {}).then(function (d) {
          if (d && d.ok) { a.parentNode.remove(); Stat.ok('quota', 'سهمیهٔ تازه فعال شد ✓', 3000); loadVoice(); if (then) then(); }
          else { delete a.dataset.busy; Stat.fail('quota', (d && d.error) || 'حالا ممکن نشد.', 6000); }
        }).catch(function () { delete a.dataset.busy; Stat.fail('quota', 'ارتباط برقرار نشد.', 5000); });
      }));
    return true;
  }
  function gainXP(d) {
    if (!d || !d.xp || !me) return;
    var before = (me.xp || {}).level || 1;
    me.xp = d.xp; renderStrip();
    if (d.xp_gain > 0) {
      var p = $('xp-pop'); p.textContent = '+' + faNum(d.xp_gain) + ' امتیاز'; p.hidden = false;
      p.style.animation = 'none'; void p.offsetWidth; p.style.animation = '';
      clearTimeout(popT); popT = setTimeout(function () { p.hidden = true; }, 1900);
    }
    if (d.xp.level > before) Stat.info('آفرین! به سطح «' + d.xp.name + '» رسیدید.', 4800);
  }
  window.openMemory = function () {
    $('mem-back').hidden = false; $('mem-sheet').hidden = false;
    api('/api/class/me').then(function (d) { if (d && d.ok) { me = d; renderStrip(); renderMemory(); } });
  };
  window.closeMemory = function () { $('mem-back').hidden = true; $('mem-sheet').hidden = true; };
  function renderMemory() {
    var body = $('mem-body'); body.textContent = '';
    var mem = (me && me.memory) || {}, subs = mem.subjects || {}, keys = Object.keys(subs), style = mem.style || [];
    function line(label, arr) {
      if (!arr || !arr.length) return null;
      var p = document.createElement('p');
      if (label) { var b = document.createElement('b'); b.textContent = label + ': '; p.appendChild(b); }
      p.appendChild(document.createTextNode(Array.isArray(arr) ? arr.join('، ') : arr)); return p;
    }
    function forget(payload, btn) {
      btn.disabled = true;
      api('/api/class/student', payload, 'DELETE').then(function (d) { if (d && d.ok) openMemory(); else btn.disabled = false; });
    }
    keys.forEach(function (k) {
      var v = subs[k] || {}, card = document.createElement('div'); card.className = 'mem-card';
      var h = document.createElement('h4'), t = document.createElement('span'); t.textContent = SUBJ_FA[k] || k; h.appendChild(t);
      var del = document.createElement('button'); del.type = 'button'; del.className = 'mem-del'; del.textContent = 'فراموش کن';
      del.onclick = function () { forget({ subject: k }, del); }; h.appendChild(del); card.appendChild(h);
      [line('سطح', v.level ? [v.level] : null), line('نقطه‌های قوی', v.strong), line('نیاز به تمرین بیشتر', v.weak)].forEach(function (p) { if (p) card.appendChild(p); });
      body.appendChild(card);
    });
    if (style.length) {
      var sc = document.createElement('div'); sc.className = 'mem-card';
      var sh = document.createElement('h4'), st = document.createElement('span'); st.textContent = 'چه جور توضیحی به شما کمک می‌کند'; sh.appendChild(st);
      var sd = document.createElement('button'); sd.type = 'button'; sd.className = 'mem-del'; sd.textContent = 'فراموش کن';
      sd.onclick = function () { forget({ style: true }, sd); }; sh.appendChild(sd); sc.appendChild(sh);
      var sp = line('', style); if (sp) sc.appendChild(sp); body.appendChild(sc);
    }
    if (!keys.length && !style.length) {
      var e = document.createElement('div'); e.className = 'mem-empty'; e.textContent = 'استاد هنوز چیزی دربارهٔ شما یاد نگرفته است. بعد از چند صنف، اینجا می‌بینید که چه می‌داند.'; body.appendChild(e);
    }
    var all = $('mem-all'); all.hidden = !(keys.length || style.length); all.classList.remove('sure'); all.textContent = 'فراموش کردن همه';
    all.onclick = function () {
      if (!all.classList.contains('sure')) { all.classList.add('sure'); all.textContent = 'مطمئن هستید؟ دوباره بزنید'; return; }
      forget({}, all);
    };
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('mem-sheet').hidden) closeMemory(); });

  /* ───────── init ───────── */
  var input = $('user-input');
  input.addEventListener('input', function () { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 140) + 'px'; });
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendMessage(); } });

  if (liveWanted) $('classroom').dataset.voiceui = '1';
  applySidebar(); showStart(); renderPath(); renderSaved();
  if (isMobile()) showPane('chat');
  loadMe(); loadVoice();

  var Q = new URLSearchParams(location.search), wants = (Q.get('say') || '').trim().slice(0, 300);
  if (wants) { keepAsk(wants); putAsk(wants); }
  if (Q.get('sample')) window.loadSample();
  if (wants || Q.get('sample')) try { history.replaceState(null, '', '/tutor'); } catch (e) {}
  fetch('/api/me').then(function (r) { return r.json(); }).then(function (d) {
    if (!d || !d.logged_in) return;
    signedIn = true;
    if (!/^\/tutor\/\d/.test(location.pathname)) putAsk(keptAsk());
    if (window.KhyPersona) window.KhyPersona.maybeAsk(d);
    $('auth-buttons').style.display = 'none';
    var menu = $('user-menu'); menu.style.display = 'flex';
    $('nav-username').textContent = d.username;
    $('nav-avatar').textContent = (d.username || '').trim().charAt(0).toUpperCase();
    if (d.is_admin) { var a = document.createElement('a'); a.href = '/admin'; a.className = 'side-btn gold'; a.textContent = 'مدیریت'; menu.appendChild(a); }
    loadSaved().then(function () {
      var m = location.pathname.match(/^\/tutor\/(\d+)\/?$/);
      if (m) openSaved(+m[1]);                // the address says which class: open exactly that one
    });
  }).catch(function () {});
})();
