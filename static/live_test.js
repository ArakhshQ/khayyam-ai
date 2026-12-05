/* Khayyam — GPT-Live test classroom (admins only; see live_test.py).
   GPT-Live talks and listens; for teaching it delegates to a backend model (GPT-6 family) that calls our tools:
     board        -> /api/class/<id>/draw (the same server check as every class), then drawn on this board
     make_picture -> /api/class/<id>/make_picture
   The page answers each tool call (response.item.create) and lets the backend go on (response.create).
   It measures what matters for the decision: time to the first drawing, time to a full answer, board errors, and cost. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var CFG = window.LIVE_TEST || { maxMin: 15, gemini: false };
  var IDLE_MS = window.LIVE_TEST_IDLE_MS || 180000;
  var S = null, nEv = 0;

  function fresh() {
    return { pc: null, dc: null, mic: null, audio: null, sid: null, cls: null, board: null, beats: [], backend: '', rates: null,
             t0: 0, secs: 0, closed: false, started: false, lastAct: 0, timer: null, reportAt: 0, muted: false,
             use: { input: 0, cached: 0, output: 0, responses: 0 }, dl: {}, st: { deleg: 0, first: [], done: [], ok: 0, err: 0, server: [] },
             drawQ: Promise.resolve(), problems: [], lastDigest: null,
             lastWho: '', bubble: null };
  }
  function post(u, b) {
    return fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b || {}) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { d.__status = r.status; return d; }); });
  }
  function log(dir, what) {
    var box = $('log'), line = new Date().toISOString().slice(11, 23) + ' ' + dir + ' ' + (typeof what === 'string' ? what : JSON.stringify(what));
    var lines = (box.textContent ? box.textContent.split('\n') : []); lines.push(line.slice(0, 600));
    box.textContent = lines.slice(-300).join('\n'); box.scrollTop = box.scrollHeight;
    (window.__liveLog = window.__liveLog || []).push(line);
  }
  function status(t, cls) { var e = $('status'); e.textContent = t; e.className = cls || ''; }
  function send(o) {
    if (!S || !S.dc || S.dc.readyState !== 'open') return false;
    o.event_id = o.event_id || ('kt_' + (++nEv));
    S.dc.send(JSON.stringify(o)); log('→', o.type + (o.item ? ' ' + o.item.type : '')); return true;
  }
  function say(who, delta) {
    if (!delta) return;
    S.lastAct = Date.now();
    if (S.lastWho !== who || !S.bubble) {
      var d = document.createElement('div'); d.className = 'msg ' + who;
      var s = document.createElement('small'); s.textContent = who === 'stu' ? 'شاگرد' : 'استاد خیام';
      d.appendChild(s); d.appendChild(document.createTextNode(''));
      $('talk').appendChild(d); S.bubble = d; S.lastWho = who;
    }
    S.bubble.lastChild.nodeValue += delta; $('talk').scrollTop = $('talk').scrollHeight;
  }
  function money(x) { return '$' + x.toFixed(3); }
  function brainUsd() {
    var r = S.rates || [1, .1, 5], u = S.use;
    return ((u.input - u.cached) * r[0] + u.cached * r[1] + u.output * r[2]) / 1e6;
  }
  function avg(a) { return a.length ? (a.reduce(function (x, y) { return x + y; }, 0) / a.length / 1000).toFixed(1) + ' s' : '–'; }
  function render() {
    if (!S) return;
    var secs = S.secs || (S.t0 ? (Date.now() - S.t0) / 1000 : 0), voice = secs / 60 * 0.05, brain = brainUsd(), tot = voice + brain;
    $('s-time').textContent = Math.floor(secs / 60) + ':' + String(Math.floor(secs % 60)).padStart(2, '0');
    $('s-voice').textContent = money(voice); $('s-brain').textContent = money(brain);
    $('s-total').textContent = money(tot) + ' · ' + money(secs > 5 ? tot / (secs / 60) : 0) + '/min';
    $('s-deleg').textContent = String(S.st.deleg);
    $('s-lat').textContent = avg(S.st.first); $('s-done').textContent = avg(S.st.done);
    $('s-board').textContent = S.st.ok + ' / ' + S.st.err + (S.st.server.length ? ' · ' + avg(S.st.server) : '');
    $('s-tok').textContent = S.use.input + ' / ' + S.use.cached + ' / ' + S.use.output;
  }
  function controls(on) {
    ['backend', 'effort', 'voice', 'topic', 'start'].forEach(function (id) { $(id).disabled = on; });
    ['stop', 'mute', 'typed', 'send'].forEach(function (id) { $(id).disabled = !on; });
  }
  function report(final) {
    if (!S || !S.sid) return Promise.resolve();
    var secs = Math.round(S.secs || (Date.now() - S.t0) / 1000);
    return post('/api/live-test/usage', { id: S.sid, seconds: secs, backend: S.backend, backend_usage: S.use })
      .then(function (d) { if (final) log('$', 'recorded ' + (d.usd != null ? '$' + d.usd : JSON.stringify(d))); }).catch(function () {});
  }

  /* ---------- the backend's tools ---------- */
  // The brain does not wait for our server to check and save a drawing (2-4 s on the server): it gets an answer at once and goes on
  // to its words, while the drawing is checked, saved and drawn here in order. A problem found by the server reaches the brain with
  // its next board call (and the board shows only what passed the check).
  function runTool(name, args) {
    var id = S.cls;
    if (name === 'board') {
      var ops = Array.isArray(args.ops) ? args.ops : [], clear = args.clear === true;
      if (!clear && ops.every(function (o) { return o && (o.op === 'wait' || !o.op); })) {
        var w = { ok: true, note: 'Nothing was drawn (only "wait"). For a reply with nothing new to show, answer without the board.' };
        if (S.problems.length) w.problems_with_earlier_board_calls = S.problems.splice(0);
        return Promise.resolve(w);
      }
      var out = { ok: true, drawing: true, note: 'It is being drawn now. Use the ids you gave to point at, label or erase things later.' };
      if (S.lastDigest) out.on_board_before = S.lastDigest;
      if (S.problems.length) out.problems_with_earlier_board_calls = S.problems.splice(0);
      var t0 = Date.now();
      S.drawQ = S.drawQ.then(function () {
        return post('/api/class/' + id + '/draw', { ops: ops, clear: clear }).then(function (d) {
          S.st.server.push(Date.now() - t0);
          if (!d.ok) { S.st.err++; S.problems.push('NOT drawn: ' + (d.error || 'nothing valid') + ' (ops: ' + JSON.stringify(ops).slice(0, 160) + ')'); log('!', 'board refused: ' + d.error); return; }
          if (d.on_board) S.lastDigest = d.on_board;
          if (d.not_drawn) S.problems.push(d.not_drawn);
          if (d.from != null && d.beat) {
            S.beats[d.from] = d.beat; S.st.ok++;
            try { S.board.setTimeline(d.from, [d.beat]); S.board.gotoScene(d.from, true); } catch (e) { log('!', 'board: ' + e.message); }
          }
        });
      }).catch(function (e) { S.st.err++; S.problems.push('NOT drawn: connection problem'); log('!', 'draw failed: ' + (e && e.message)); }).then(render);
      return Promise.resolve(out);
    }
    if (name === 'make_picture') {
      if (!CFG.gemini) return Promise.resolve({ ok: false, error: 'Pictures are off on this server. Use a library drawing ("art") instead.' });
      return post('/api/class/' + id + '/make_picture', args).then(function (d) {
        if (!d.ok) return { ok: false, error: d.error || 'no picture' };
        return { ok: true, key: d.key, parts: d.parts, missing: d.missing, note: d.note };
      });
    }
    return Promise.resolve({ ok: false, error: 'unknown tool ' + name });
  }
  // one delegation = one backend response at a time; its function calls are answered together once the response has ended
  function delegation(did) { return S.dl[did] || (S.dl[did] = { t: Date.now(), calls: [], outs: [], running: 0, ended: false, first: false }); }
  function flush(did) {
    var D = delegation(did);
    if (!D.ended || D.running > 0 || !D.outs.length) return;
    var outs = D.outs.splice(0);
    outs.forEach(function (o) { send({ type: 'response.item.create', item: { type: 'function_call_output', call_id: o.call_id, output: o.output } }); });
    D.ended = false;
    send({ type: 'response.create' });
  }
  function onResponseEvent(did, ev) {
    if (!ev || !ev.type) return;
    var D = delegation(did);
    if (ev.type === 'response.created') { D.ended = false; return; }
    if (ev.type === 'response.output_item.done' && ev.item && ev.item.type === 'function_call') {
      var args = {}; try { args = JSON.parse(ev.item.arguments || '{}'); } catch (e) { args = {}; }
      log('fn', ev.item.name + ' ' + String(ev.item.arguments || '').slice(0, 300));
      if (!D.first) { D.first = true; S.st.first.push(Date.now() - D.t); }
      D.running++;
      runTool(ev.item.name, args).catch(function (e) { return { ok: false, error: 'connection problem: ' + (e && e.message) }; }).then(function (out) {
        D.outs.push({ call_id: ev.item.call_id, output: JSON.stringify(out) }); D.running--; flush(did); render();
      });
      return;
    }
    if (ev.type === 'response.completed' || ev.type === 'response.done' || ev.type === 'response.incomplete' || ev.type === 'response.failed') {
      var r = ev.response || {}, u = r.usage || {};
      S.use.input += u.input_tokens || 0; S.use.output += u.output_tokens || 0;
      S.use.cached += (u.input_tokens_details && u.input_tokens_details.cached_tokens) || 0; S.use.responses++;
      if (ev.type !== 'response.completed') log('!', ev.type + ' ' + JSON.stringify(r.error || r.incomplete_details || '').slice(0, 200));
      D.ended = true;
      if (!D.outs.length && !D.running) { S.st.done.push(Date.now() - D.t); status('در صنف', 'live'); }
      flush(did); render();
    }
  }
  function onEvent(m) {
    var e; try { e = JSON.parse(m.data); } catch (x) { return; }
    var t = e.type || '';
    if (t !== 'session.input_transcript.delta' && t !== 'session.output_transcript.delta' && t !== 'response.event') log('←', t);
    if (t === 'session.started') {
      S.started = true; status('در صنف', 'live'); S.lastAct = Date.now();
      var topic = $('topic').value.trim().slice(0, 120);
      if (topic) send({ type: 'session.thinking.append', delegation_id: null, content: 'The student opened this class to learn about: ' + topic + '. Greet briefly and start this topic.' });
      send({ type: 'session.commentary.append', delegation_id: null, content: topic ? ('سلام! من استاد خیام هستم. امروز در بارهٔ ' + topic + ' با هم یاد می‌گیریم. آماده‌اید؟') : 'سلام! من استاد خیام هستم. امروز چه چیزی را می‌خواهید یاد بگیرید؟' });
    } else if (t === 'session.input_transcript.delta') say('stu', e.delta);
    else if (t === 'session.output_transcript.delta') say('ai', e.delta);
    else if (t === 'session.delegation.created') {
      var dg = e.delegation || {}; delegation(dg.id); S.st.deleg++; status('مغز فکر می‌کند…', 'live'); log('←', 'delegation ' + dg.id + ' → ' + dg.target);
    } else if (t === 'response.event') { if (e.event && e.event.type !== 'response.output_text.delta') log('←', 'response.event ' + (e.event && e.event.type)); onResponseEvent(e.delegation_id, e.event); }
    else if (t === 'session.usage.updated') { if (e.usage && e.usage.seconds) S.secs = e.usage.seconds; if (e.context_window) $('s-ctx').textContent = Math.round((e.context_window.usage_ratio || 0) * 100) + '%'; }
    else if (t === 'session.closed') { if (e.usage && e.usage.seconds) S.secs = e.usage.seconds; log('←', 'closed: ' + e.reason); S.closed = true; cleanup(); }
    else if (t === 'error') { log('!', JSON.stringify(e.error || e).slice(0, 400)); if (!S.started) { status('خطا', 'err'); } }
    render();
  }

  /* ---------- start and stop ---------- */
  function start() {
    if (S && S.pc) return;
    S = fresh(); S.backend = $('backend').value;
    controls(true); status('در حال آماده‌سازی…'); $('talk').textContent = ''; $('log').textContent = '';
    post('/api/class/voice/new', {}).then(function (c) {
      if (!c.id) throw new Error(c.error || 'could not open a class');
      S.cls = c.id;
      S.board = new KB.Board($('board')); window.__board = S.board; S.board.live = true;
      return S.board.load({ v: 1, digits: 'fa', title: 'GPT-Live', auto: true, scenes: [] });
    }).then(function () {
      return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    }).then(function (mic) {
      S.mic = mic; status('در حال اتصال به GPT-Live…');
      var pc = S.pc = new RTCPeerConnection();
      S.audio = document.createElement('audio'); S.audio.autoplay = true;
      pc.ontrack = function (ev) { S.audio.srcObject = ev.streams[0]; };
      mic.getTracks().forEach(function (tr) { pc.addTrack(tr, mic); });
      var dc = S.dc = pc.createDataChannel('oai-events');
      dc.onmessage = onEvent; dc.onopen = function () { log('·', 'data channel open'); };
      pc.onconnectionstatechange = function () { log('·', 'webrtc ' + pc.connectionState); if (pc.connectionState === 'failed') { status('ارتباط قطع شد', 'err'); stop(); } };
      return pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).then(function () {
        return new Promise(function (res) {
          if (pc.iceGatheringState === 'complete') return res();
          var done = function () { if (pc.iceGatheringState === 'complete') { pc.removeEventListener('icegatheringstatechange', done); res(); } };
          pc.addEventListener('icegatheringstatechange', done); setTimeout(res, 10000);
        });
      }).then(function () {
        return post('/api/live-test/session', { sdp: pc.localDescription.sdp, backend: S.backend, effort: $('effort').value, voice: $('voice').value });
      });
    }).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.error) || 'session refused');
      S.sid = r.id; S.rates = r.rates && r.rates.backend; S.t0 = Date.now(); S.lastAct = Date.now();
      log('·', 'session ' + r.id + (r.openai_id ? ' (OpenAI ' + r.openai_id + ')' : '') + ' backend=' + r.backend + ' effort=' + r.effort + ' voice=' + r.voice);
      S.timer = setInterval(tick, 1000);
      setTimeout(function () { if (S && !S.started && S.pc) { log('!', 'no session.started after 20 s'); status('GPT-Live جواب نداد', 'err'); } }, 20000);
      return S.pc.setRemoteDescription({ type: 'answer', sdp: r.sdp });
    }).catch(function (e) {
      log('!', e.message || String(e)); status(e.message && e.message.length < 80 ? e.message : 'شروع نشد', 'err');
      cleanup();
    });
  }
  function tick() {
    if (!S) return;
    render();
    var el = Date.now() - S.t0;
    if (el > CFG.maxMin * 60000) { log('·', 'time limit'); stop(); return; }
    if (S.started && Date.now() - S.lastAct > IDLE_MS) { log('·', 'nobody spoke for a while'); stop(); return; }
    if (Date.now() - S.reportAt > 30000) { S.reportAt = Date.now(); report(false); }
  }
  function stop() {
    if (!S || !S.pc) return;
    status('در حال بستن…');
    if (!send({ type: 'session.close' })) return cleanup();
    setTimeout(function () { if (S && S.pc) { log('!', 'no session.closed after 15 s'); cleanup(); } }, 15000);
  }
  function cleanup() {
    if (!S) return;
    var s = S;
    clearInterval(s.timer); s.timer = null;
    try { if (s.dc) s.dc.close(); } catch (e) {}
    try { if (s.pc) s.pc.close(); } catch (e) {}
    try { if (s.mic) s.mic.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    s.pc = null; s.dc = null;
    report(true); render(); controls(false);
    if ($('status').className !== 'err') status('پایان یافت');
  }
  function sendTyped() {
    var v = $('typed').value.trim(); if (!v || !S || !S.dc) return;
    $('typed').value = ''; S.lastWho = ''; say('stu', v);
    send({ type: 'response.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text: v }] } });
    send({ type: 'response.create' });
  }
  $('start').addEventListener('click', start);
  $('stop').addEventListener('click', stop);
  $('mute').addEventListener('click', function () {
    if (!S) return; S.muted = !S.muted;
    send({ type: S.muted ? 'session.input_audio.mute' : 'session.input_audio.unmute' });
    $('mute').textContent = S.muted ? 'صدا روشن' : 'بی‌صدا';
  });
  $('send').addEventListener('click', sendTyped);
  $('typed').addEventListener('keydown', function (e) { if (e.key === 'Enter') sendTyped(); });
  $('copy').addEventListener('click', function () {
    var t = (window.__liveLog || []).join('\n');
    try { navigator.clipboard.writeText(t).then(function () { status('کپی شد'); }); } catch (e) {}
  });
  window.addEventListener('beforeunload', function () { if (S && S.pc) { send({ type: 'session.close' }); report(true); } });
  window.__liveTest = { state: function () { return S; } };
})();
