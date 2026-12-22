/* The class voice on GPT-Live (class_live.py on the server).
   GPT-Live is a voice that talks and listens; for every teaching step it hands the turn to a teaching brain (GPT-6.2 Sol) through the
   Responses API. The brain has the same tools as the old realtime teacher (board, progress, quizzes, pictures ...). This file is a
   translator: it keeps ALL of tutor_live.js (the class director, the step gate, quizzes, splitting, the board cue sheet) and only
   changes how events come in and go out:
     - the brain's tool calls arrive as "response.event" (inside a delegation) and are run by tutor_live.js's runCall as before;
       their results go back as response.item.create + response.create;
     - notes and the student's typing, pictures and quiz results go to the brain as response.item.create messages;
     - what the voice says and what the student says arrive as transcript fragments, grouped here into turns;
     - drawings are made before the words (the brain draws first, then writes what the voice says), so each cue waits on the board
       until the voice reaches its words ("when"), or until the voice starts speaking. */
(function (global) {
  'use strict';
  var TL = global.TutorLive; if (!TL || !TL.Session) return;
  var Base = TL.Session, BP = Base.prototype;
  // Words come as fragments with their place on the session timeline (start_ms/end_ms). One turn = fragments without a long pause
  // on the timeline; the student's words often arrive a moment after the voice has started answering and still belong before it.
  var VOICE_GAP = 2400;               // ms without a new fragment from the voice: it has finished saying something
  var STUDENT_GAP = 1600;             // ms without a new fragment from the student: they have finished
  var PAUSE = { voice: 2200, student: 1500 };   // a pause this long ON THE TIMELINE starts a new turn
  function span(e, t0) {
    var now = Date.now() - (t0 || Date.now());
    var a = e && isFinite(e.start_ms) ? Number(e.start_ms) : now, b = e && isFinite(e.end_ms) ? Number(e.end_ms) : a;
    return [a, b];
  }
  function cleanWords(t) { return String(t || '').replace(/\[[^\]\n]{1,24}\]?/g, ' ').replace(/[ \t]{2,}/g, ' ').trim(); }
  var STUCK_MS = 90000;               // a brain reply with no news for this long is treated as gone
  var IMG_MAX = 150000;               // characters of a picture sent over the voice connection (larger ones are made smaller first)

  function post(url, body) {
    return fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { d.__status = r.status; return d; }); });
  }
  function norm(s) { return String(s || '').replace(/[\s‌‍‎‏ً-ٰٟ«»"'.,!?؟،؛:;()\-–—…]/g, ''); }
  // a picture as a smaller JPEG (the voice connection carries small messages only)
  function shrink(url) {
    if (typeof url !== 'string' || url.length <= IMG_MAX || !/^data:image\//.test(url)) return Promise.resolve(url);
    return new Promise(function (res) {
      var im = new Image();
      im.onload = function () {
        var tries = [[900, .72], [700, .62], [520, .55]], out = url;
        for (var i = 0; i < tries.length; i++) {
          var k = Math.min(1, tries[i][0] / Math.max(im.naturalWidth, im.naturalHeight, 1)), c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
          var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
          try { out = c.toDataURL('image/jpeg', tries[i][1]); } catch (e) { break; }
          if (out.length <= IMG_MAX) break;
        }
        res(out.length <= IMG_MAX * 1.6 ? out : null);
      };
      im.onerror = function () { res(null); };
      im.src = url;
    });
  }

  function LiveSession(opts) {
    Base.call(this, opts);
    this.glive = true; this.manual = false;
    this.bu = { input: 0, cached: 0, output: 0, responses: 0 }; this.liveSecs = 0;
    this.chain = Promise.resolve(); this.nEv = 0;
    this.brain = {};                    // brain replies in progress, by delegation
    this.vb = null; this.sb = null;     // what the voice / the student is saying now
  }
  var P = LiveSession.prototype = Object.create(BP);
  P.constructor = LiveSession;

  /* ───────── connecting ───────── */
  P.start = function () {
    var self = this, o = this.o;
    if (o.onStage) o.onStage('mic');
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).then(function (mic) {
      self.mic = mic;
      if (o.onStage) o.onStage('session');
      var pc = self.pc = new RTCPeerConnection();
      self.audio = document.createElement('audio'); self.audio.autoplay = true; document.body.appendChild(self.audio);
      pc.ontrack = function (e) { self.audio.srcObject = e.streams[0]; self.audio.play().catch(function () {}); };
      pc.onconnectionstatechange = function () {
        if (self.closed) return;
        if (pc.connectionState === 'failed') o.onError('ارتباط صوتی قطع شد.');
        else if (o.onNet && self.active) { if (pc.connectionState === 'disconnected') o.onNet(false); else if (pc.connectionState === 'connected') o.onNet(true); }
      };
      mic.getTracks().forEach(function (t) { pc.addTrack(t, mic); });
      var dc = self.dc = pc.createDataChannel('oai-events');
      dc.onmessage = function (e) { try { self.onLive(JSON.parse(e.data)); } catch (err) { if (global.console) console.warn('live event', err); } };
      self.ready = new Promise(function (res, rej) {
        self._ready = res;
        setTimeout(function () { var e2 = new Error('the voice did not start'); e2.stage = 'channel'; rej(e2); }, 25000);
      });
      return pc.createOffer().then(function (offer) { return pc.setLocalDescription(offer); }).then(function () {
        return new Promise(function (res) {               // all network routes in the offer (OpenAI gets it in one piece, through our server)
          if (pc.iceGatheringState === 'complete') return res();
          var done = function () { if (pc.iceGatheringState === 'complete') { pc.removeEventListener('icegatheringstatechange', done); res(); } };
          pc.addEventListener('icegatheringstatechange', done); setTimeout(res, 6000);
        });
      }).then(function () {
        // the previous session must be finished on the server first, or it still counts as "another session active"
        return Promise.resolve(TL.pendingFinish).catch(function () {}).then(function () {
          var tries = 0;
          function go() {
            return post('/api/voice/session', { mode: 'class', class_id: o.classId, thinking: global.KHY_THINK || '', engine: 'live', sdp: pc.localDescription.sdp }).then(function (r) {
              if (r.__status === 429 && /another session/i.test(String(r.error || '')) && tries++ < 4) return new Promise(function (res) { setTimeout(res, 1500); }).then(go);
              return r;
            });
          }
          return go();
        });
      });
    }).then(function (s) {
      if (s.__status !== 200 || !s.sdp || !s.receipt) {
        var er = new Error('session ' + s.__status + ': ' + (s.detail || s.error || '')); er.stage = 'session'; er.status = s.__status; er.quota = s.quota || null;
        er.weekUsedUp = s.week_used_up === true; er.voiceUsedUp = s.voice_used_up === true; throw er;
      }
      self.model = s.model || ''; self.brainModel = s.brain || '';
      self.receipt = s.receipt; self.deadline = Number(s.allowance_deadline || 0) * 1000; self.warnAt = Number(s.warning_seconds || 120);
      self.timer = setInterval(function () { self.tick(); }, 1000);
      if (o.onStage) o.onStage('connect');
      return self.pc.setRemoteDescription({ type: 'answer', sdp: s.sdp }).then(function () { return self.ready; });
    }).then(function () {
      self.active = true; self.startedAt = Date.now(); self.lastAct = Date.now(); o.onState('connected');
      self.log('connect', 'GPT-Live ' + self.model + ' + ' + self.brainModel + ' | screen ' + (global.innerWidth || 0) + 'x' + (global.innerHeight || 0));
      self.opening();
    });
  };

  /* ───────── what goes out: realtime-style messages from tutor_live.js, translated ───────── */
  P.raw = function (x) {
    if (!this.dc || this.dc.readyState !== 'open') return false;
    x.event_id = x.event_id || ('kl_' + (++this.nEv));
    this.dc.send(JSON.stringify(x)); return true;
  };
  P.send = function (m) {
    if (!m) return;
    if (m.type === 'conversation.item.create' && m.item && m.item.role === 'user') {
      var c0 = m.item.content && m.item.content[0], t0 = c0 && c0.text || '';
      if (!/^\[(وضعیت صنف|صنف)/.test(t0)) this.lastAct = Date.now();
    }
    var self = this, out = this.translate(m);
    if (!out) return;
    this.chain = this.chain.then(function () { return out; }).then(function (list) {
      (list || []).forEach(function (x) { self.raw(x); });
    }).catch(function (e) { self.log('send-failed', e && e.message); });
  };
  P.translate = function (m) {
    var t = m.type, it = m.item;
    if (t === 'response.create') { this.pendingAsk = this.pendingAsk || Date.now(); return [{ type: 'response.create' }]; }
    if (t !== 'conversation.item.create' || !it) return null;            // cancel / clear / delete: GPT-Live has no such thing
    if (it.type === 'function_call_output') return [{ type: 'response.item.create', item: { type: 'function_call_output', call_id: it.call_id, output: it.output } }];
    if (it.type !== 'message') return null;
    var parts = (it.content || []).map(function (c) {
      if (c.type === 'input_text') {
        var tx = String(c.text || '');
        if (/^\[وضعیت صنف\]/.test(tx)) tx = '[وضعیت صنف — replaces every earlier note of this kind]' + tx.slice('[وضعیت صنف]'.length);
        return Promise.resolve({ type: 'input_text', text: tx });
      }
      if (c.type === 'input_image') return shrink(c.image_url).then(function (u) { return u ? { type: 'input_image', image_url: u } : null; });
      return Promise.resolve(null);
    });
    return Promise.all(parts).then(function (cs) {
      cs = cs.filter(Boolean); if (!cs.length) return [];
      return [{ type: 'response.item.create', item: { type: 'message', role: 'user', content: cs } }];
    });
  };

  /* ───────── what comes in ───────── */
  P.onLive = function (e) {
    var t = e.type;
    if (t === 'session.started') { if (this._ready) this._ready(); this.log('started', (e.session && e.session.id) || ''); }
    else if (t === 'session.delegation.created') this.onDelegation(e.delegation || {});
    else if (t === 'response.event') this.onBrain(e.event || {}, e.delegation_id || 'page');
    else if (t === 'session.output_transcript.delta') this.onVoice(e.delta || '', e);
    else if (t === 'session.input_transcript.delta') this.onStudent(e.delta || '', e);
    else if (t === 'session.usage.updated') {
      if (e.usage && e.usage.seconds) this.liveSecs = Number(e.usage.seconds) || this.liveSecs;
      if (e.context_window && e.context_window.usage_ratio != null) this.ctxRatio = e.context_window.usage_ratio;
      this.usageSoon();
    } else if (t === 'session.closed') {
      if (e.usage && e.usage.seconds) this.liveSecs = Number(e.usage.seconds) || this.liveSecs;
      this.log('closed', e.reason || '');
      if (!this.closed && !this.ending && e.reason !== 'close_requested') this.o.onError('ارتباط صوتی قطع شد.');
    } else if (t === 'error') {
      var er = e.error || {}, msg = String(er.message || er.code || '');
      this.log('error', (er.code ? er.code + ': ' : '') + msg);
      if (global.console) console.warn('GPT-Live error', er);
    }
  };

  // the voice handed the turn to the brain. If the brain is still busy with an earlier turn, the student said more meanwhile:
  // the older answer is no longer wanted, the new one answers everything.
  P.onDelegation = function (d) {
    var self = this, busy = Object.keys(this.brain).filter(function (k) { return k !== d.id && self.brain[k] && !self.brain[k].done; });
    this.log('delegation', (d.id || '') + (busy.length ? ' (while ' + busy.length + ' earlier still running: merged)' : ''));
    this.o.onState('thinking');
    if (busy.length) {
      busy.forEach(function (k) {
        if (k !== 'page') self.raw({ type: 'session.thinking.append', delegation_id: k, content: 'The student said more after this request. The newer request covers everything: do not say the answer of this older one.' });
      });
      this.send({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text:
        '[صنف] The student said more while you were preparing your previous answer. Answer EVERYTHING they said in this one reply; do not repeat what you already said.' }] } });
    }
  };

  P.brainBusy = function () {
    var self = this, now = Date.now();
    return Object.keys(this.brain).some(function (k) { var b = self.brain[k]; return b && !b.done && now - b.seen < STUCK_MS; });
  };
  P.onBrain = function (ev, key) {
    var t = ev.type, cur = this.brain[key];
    if (t === 'response.created') {
      cur = this.brain[key] = { chars: 0, begin: 0, calls: [], text: '', items: [], started: false, t0: Date.now(), seen: Date.now(), why: this.askWhy, key: key, done: false };
      this.askWhy = ''; this.pendingAsk = 0; this.responding = true; this.cur = cur;
      return;
    }
    if (!cur) return;
    cur.seen = Date.now();
    if (t === 'response.output_text.delta') cur.brainText = (cur.brainText || '') + (ev.delta || '');
    else if (t === 'response.output_item.done') {
      var it = ev.item;
      if (it && it.type === 'function_call') cur.calls.push({ item: it, atChars: 0, resp: cur });
    } else if (t === 'response.completed' || t === 'response.done' || t === 'response.failed' || t === 'response.incomplete' || t === 'response.cancelled') {
      cur.done = true; delete this.brain[key];
      this.responding = this.brainBusy(); if (this.cur === cur) this.cur = null;
      var r = ev.response || {};
      if (t !== 'response.completed') this.log('brain-' + t.split('.')[1], (r.error && r.error.message) || (r.incomplete_details && r.incomplete_details.reason) || '');
      this.log('done', (r.status || t.split('.')[1]) + ' ' + (Date.now() - cur.t0) + 'ms' + (cur.why ? ' for ' + cur.why : '') +
        (cur.calls.length ? ' calls:' + cur.calls.map(function (c) { return c.item.name; }).join(',') : ''));
      this.noteBrain(r.usage);
      this.afterResponse(cur, r);
    }
  };

  // run the brain's tool calls (tutor_live.js runCall), give the results back, and let the brain go on to its words
  var QUIET_NOTE = {
    quiz: 'The quiz card is on the student\'s screen now. Your final text: ONE short sentence that a short quiz comes now. Nothing else; the result comes later as a message.',
    end: 'Now write your one or two short, warm closing sentences (they are spoken). Nothing else.'
  };
  P.afterResponse = function (cur) {
    var self = this, calls = cur ? cur.calls : [];
    if (!calls.length) return;                                 // the brain's words go to the voice by themselves
    if (calls.some(function (c) { return c.item.name === 'board'; })) { this.nudged = false; this.classOn = true; }
    var WORK = { look: 'look', find_poem: 'poem', start_class: 'start', web_search: 'search', make_picture: 'picture', expert: 'expert', make_quiz: 'quiz', make_test: 'quiz', create_document: 'file' };
    var SLOW = { make_quiz: 1, make_test: 1, expert: 1, make_picture: 1, web_search: 1, create_document: 1 }, slow = calls.some(function (c) { return SLOW[c.item.name]; });
    this.tools++; this.toolsAt = Date.now(); if (slow) this.slowTools++;
    var jobs = calls.map(function (c) {
      if (c.item.name === 'board') return self.boardNow(c, cur);
      var w = WORK[c.item.name], t0 = Date.now(), p = self.runCall(c, cur);
      p.then(function () { self.log('tool', c.item.name + ' ' + (Date.now() - t0) + 'ms'); }, function () { self.log('tool', c.item.name + ' failed'); });
      if (w && self.o.onWork) { self.o.onWork(w, true); var off = function () { self.o.onWork(w, false); }; p.then(off, off); }
      return p.then(null, function () { return { call_id: c.item.call_id, output: { ok: false, error: 'the page could not do this now' } }; });
    });
    Promise.all(jobs).then(function (outs) {
      self.tools = Math.max(0, self.tools - 1); if (slow) self.slowTools = Math.max(0, self.slowTools - 1);
      outs.forEach(function (o, i) {
        var out = o.output;
        if (o.quiet && out && typeof out === 'object' && /say nothing more/i.test(String(out.note || ''))) {
          var nm = calls[i] && calls[i].item.name;
          out = Object.assign({}, out, { note: /make_quiz|make_test|progress/.test(nm || '') ? QUIET_NOTE.quiz : QUIET_NOTE.end });
        }
        self.send({ type: 'conversation.item.create', item: { type: 'function_call_output', call_id: o.call_id, output: JSON.stringify(out) } });
      });
      self.send({ type: 'response.create' });                  // results alone do not wake the brain up
    });
  };
  /* The brain does not wait for our server to check and save a drawing (2-4 s): it hears "being drawn" at once and goes on to its
     words, which is when the drawing is shown anyway. Drawings are saved one after another, in order. If the server finds a problem
     (an unknown drawing, a part that does not exist), the brain gets it as a note before its next turn. */
  P.boardNow = function (c, cur) {
    var self = this, t0 = Date.now(), args = {};
    try { args = JSON.parse(c.item.arguments || '{}'); } catch (e) { return Promise.resolve({ call_id: c.item.call_id, output: { ok: false, error: 'invalid JSON arguments' } }); }
    var ops = Array.isArray(args.ops) ? args.ops : [];
    if (!args.clear && !ops.some(function (o) { return o && o.op && o.op !== 'wait'; })) {
      return Promise.resolve({ call_id: c.item.call_id, output: { ok: true, note: 'Nothing was drawn (only "wait"). For a reply with nothing new to show, answer without the board.' } });
    }
    this.drawQ = (this.drawQ || Promise.resolve()).then(function () {
      return self.runCall(c, cur).then(function (r) {
        self.log('tool', 'board ' + (Date.now() - t0) + 'ms (saved)');
        // the voice may already be saying (or have said) the words of these drawings: show them now
        self.releaseCues(!self.vb && (self.voiceEndAt || 0) > t0);
        var o = r && r.output || {};
        if (o.board) self.lastBoard = o.board;
        var probs = [];
        if (o.ok === false) probs.push('NOTHING of your last board call was drawn: ' + (o.error || 'not valid'));
        if (o.not_drawn) probs.push('Not drawn: ' + JSON.stringify(o.not_drawn).slice(0, 400));
        if (o.wiped) probs.push(o.wiped);
        if (o.advice) probs.push(o.advice);
        if (probs.length) self.send({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text:
          '[صنف] About your last board call: ' + probs.join(' ') + ' Fix it in your next board call if it matters; do not mention this note.' }] } });
      }, function () { self.log('tool', 'board failed'); });
    });
    var out = { ok: true, drawing: true, note: 'It is being drawn and appears while the voice says its words. Now write your words.' };
    if (this.lastBoard) out.on_board_before_this_call = this.lastBoard;
    return Promise.resolve({ call_id: c.item.call_id, output: out });
  };
  // no "nudges" here: the brain decides with the board in front of it
  P.needsBoard = function () { return false; };

  /* ───────── the voice speaking ───────── */
  P.onVoice = function (delta, e) {
    if (!delta) return;
    var now = Date.now(), self = this, sp = span(e, this.startedAt);
    this.lastAct = now;
    if (this.vb && sp[0] - this.vb.end > PAUSE.voice) { clearTimeout(this.vbT); this.voiceDone(); }
    if (!this.vb) {
      if (this.sb && this.sb.start <= sp[0] && now - this.sb.seen > 400) { clearTimeout(this.sbT); this.studentDone(); }
      this.vb = { text: '', t0: now, start: sp[0], end: sp[1] };
      if (this.audio && this.cutUntilNext) { this.audio.muted = false; this.cutUntilNext = false; }
      this.o.onState('speaking');
    }
    this.vb.text += delta; this.vb.end = Math.max(this.vb.end, sp[1]); this.spEnd = now + 900;
    this.releaseCues(false);
    clearTimeout(this.vbT); this.vbT = setTimeout(function () { self.voiceDone(); }, VOICE_GAP);
  };
  P.voiceDone = function () {
    var b = this.vb; this.vb = null; if (!b) return;
    if (this.sb && this.sb.start <= b.start) { clearTimeout(this.sbT); this.studentDone(); }   // the student's words came first
    this.voiceEndAt = Date.now();
    this.releaseCues(true);
    var said = cleanWords(b.text);
    if (said) { this.transcript.push({ role: 'assistant', text: said }); this.o.onAiText(said); this.log('tutor', said); this.dirTutor(said); }
    if (this.ending && this.endingAt && b.t0 >= this.endingAt - 500) {          // the goodbye has been said: close now
      var self = this; clearTimeout(this.endT); this.endT = setTimeout(function () { if (!self.closed) self.o.onEnd(); }, 1200);
    } else if (!this.responding) this.o.onState('idle');
  };
  // drawings wait on the board until the voice reaches their words (or starts speaking, for those without words); all are shown
  // once the voice has finished
  P.releaseCues = function (all) {
    var b = this.vb, spoken = b ? norm(b.text) : '', now = Date.now(), i = 0, any = false;
    this.queue.forEach(function (q) {
      if (!q.hold) return;
      var w = q.when ? norm(q.when).slice(0, 24) : '';
      var hit = all || (!w && b) || (w && spoken && spoken.indexOf(w) >= 0);
      if (hit) { q.hold = false; q.at = now + (w || all ? 0 : (i++) * 1100); any = true; }
    });
    if (any) this.pump();
  };
  P.finishSoon = function (ms) {
    // the brain ends the class with a tool call BEFORE its goodbye words: wait for the voice to say them (at most 20 s)
    var self = this, wait = ms;
    if (!this.endingAt) this.endingAt = Date.now();
    if (this.brainBusy() || this.tools > 0 || this.vb) wait = Math.max(ms, 20000);
    clearTimeout(this.endT); this.endT = setTimeout(function () { if (!self.closed) self.o.onEnd(); }, wait);
  };

  /* ───────── the student speaking ───────── */
  P.onStudent = function (delta, e) {
    if (!delta) return;
    var now = Date.now(), self = this, sp = span(e, this.startedAt);
    this.lastAct = now;
    if (this.sb && sp[0] - this.sb.end > PAUSE.student) { clearTimeout(this.sbT); this.studentDone(); }
    if (!this.sb) {
      this.sb = { text: '', t0: now, start: sp[0], end: sp[1], seen: now };
      this.userSpeaking = true; this.talkAt = now; this.nudged = false;
      if (this.holdT) { clearTimeout(this.holdT); this.holdT = 0; }
      this.o.onState('listening');
      this.flush();                                  // everything waiting goes on the board now (it matches what the server saved)
      this.dirInject();                              // where the class is, for the brain's next turn
    }
    this.sb.text += delta; this.sb.end = Math.max(this.sb.end, sp[1]); this.sb.seen = now;
    clearTimeout(this.sbT); this.sbT = setTimeout(function () { self.studentDone(); }, STUDENT_GAP);
  };
  P.studentDone = function () {
    var b = this.sb; this.sb = null; this.userSpeaking = false; this.lastStop = Date.now();
    if (this.talkAt) { this.talkMs += Date.now() - this.talkAt; this.talkAt = 0; }
    if (!b) return;
    var tx = cleanWords(b.text); if (!tx) return;
    this.log('student', tx); this.dirStudent(tx);
    this.transcript.push({ role: 'user', text: tx }); this.o.onUserText(tx);
    this.o.onState('thinking');
  };

  // stop what the student hears now (GPT-Live has no "cancel"): the rest of this sentence is muted, the next one is heard
  P.stopSpeaking = function () {
    if (this.vb && this.audio) { this.audio.muted = true; this.cutUntilNext = true; this.log('cut', 'sound stopped'); clearTimeout(this.vbT); this.voiceDone(); }
    this.flush();
  };

  /* ───────── cost ───────── */
  P.noteBrain = function (u) {
    if (!u) return;
    var d = u.input_tokens_details || {};
    function n(x) { return Number(x) > 0 ? Number(x) : 0; }
    this.bu.input += n(u.input_tokens); this.bu.cached += n(d.cached_tokens); this.bu.output += n(u.output_tokens); this.bu.responses += 1;
    if (n(u.input_tokens)) this.ctxTokens = n(u.input_tokens);           // the class conversation the brain just read (for splitting)
    this.usageSoon();
  };
  P.noteUsage = function () {};
  P.usageSoon = function () {
    var self = this;
    if (!this.usageT) this.usageT = setTimeout(function () { self.usageT = 0; self.sendUsage(false); }, 20000);     // at most one report per 20 s
  };
  P.sendUsage = function (final) {
    if (!this.receipt) return;
    var self = this, secs = this.liveSecs || (this.startedAt ? Math.round((Date.now() - this.startedAt) / 1000) : 0);
    try {
      fetch('/api/voice/usage', { method: 'POST', credentials: 'same-origin', keepalive: !!final, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receipt: this.receipt, seconds: Math.round(secs), backend_usage: this.bu }) })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          if (!d || final || self.closed || typeof d.cap_seconds !== 'number') return;
          var at = Date.now() + d.cap_seconds * 1000;
          if (!self.deadline || at < self.deadline) self.deadline = at;
        }).catch(function () {});
    } catch (e) {}
  };

  /* ───────── housekeeping ───────── */
  P.idleCheck = function () {
    var self = this, now = Date.now();
    Object.keys(this.brain).forEach(function (k) {                  // a brain reply that never finished must not keep the class "busy" for ever
      var b = self.brain[k]; if (b && now - b.seen > STUCK_MS) { self.log('stuck', 'brain reply ' + k + ' gave no news for ' + Math.round((now - b.seen) / 1000) + ' s'); delete self.brain[k]; }
    });
    this.responding = this.brainBusy();
    if (this.pendingAsk && now - this.pendingAsk > 30000) this.pendingAsk = 0;
    BP.idleCheck.call(this);
  };
  // the realtime watchdog asks the model again for lost replies; here the brain always gets its response.create with the results
  P.watchdog = function () {};
  P.ask = function (why) {
    if (!this.active || this.closed) return;
    this.needReply = false; this.askWhy = why || '';
    this.send({ type: 'response.create' });
  };
  P.stop = function () {
    try { this.raw({ type: 'session.close' }); } catch (e) {}
    clearTimeout(this.vbT); clearTimeout(this.sbT);
    return BP.stop.call(this);
  };

  TL.LiveSession = LiveSession;
})(window);
