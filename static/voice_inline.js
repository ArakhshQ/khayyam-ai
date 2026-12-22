/* Khayyam AI inline Live Voice: shared by Chat and Tutor. */
(() => {
  'use strict';
  let state = null;
  const status = () => document.getElementById('voice-status');
  const button = () => document.getElementById('voice-record-btn');
  let toastTimer = null;
  function showToast(text, isError = false) {
    let toast = document.getElementById('khayyam-voice-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'khayyam-voice-toast';
      toast.setAttribute('role', 'status');
      Object.assign(toast.style, {
        position: 'fixed', top: 'max(16px, env(safe-area-inset-top))',
        left: '50%', transform: 'translate(-50%, -12px)',
        zIndex: '99999', maxWidth: 'min(92vw, 440px)',
        padding: '11px 18px', borderRadius: '12px',
        background: '#0f3a2f', color: '#fbf7ec',
        border: '1px solid #d8b25a',
        boxShadow: '0 8px 28px rgba(0,0,0,.35)',
        fontFamily: 'Vazirmatn, Tahoma, sans-serif',
        fontSize: '13px', textAlign: 'center', direction: 'rtl',
        opacity: '0', pointerEvents: 'none',
        transition: 'opacity .2s ease, transform .2s ease'
      });
      document.body.appendChild(toast);
    }
    clearTimeout(toastTimer);
    toast.textContent = text;
    toast.style.borderColor = isError ? '#d77575' : '#d8b25a';
    toast.style.opacity = '1';
    toast.style.transform = 'translate(-50%, 0)';
    toastTimer = setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translate(-50%, -12px)';
    }, 2800);
  }
  const note = (text, popup = false) => {
    if (status()) status().textContent = text;
    if (popup) showToast(text, /خطا|ناموفق|قطع شد|نشد/.test(text));
  };
  const setButton = active => {
    const el = button(); if (!el) return;
    el.classList.toggle('recording', active);
    el.innerHTML = active
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="6.5" width="11" height="11" rx="2.5" fill="currentColor"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></g></svg>';
    el.title = active ? 'پایان گفتگوی زنده' : 'شروع گفتگوی زنده';
    el.setAttribute('aria-label', el.title);
  };
  const render = (role, content) => {
    if (!content) return;
    if (typeof window.khayyamVoiceRender === 'function') window.khayyamVoiceRender(role, content);
  };
  // ?voicews=1 reliable (TCP) voice, ?voicews=0 normal WebRTC voice, ?voicews=auto: follow the server setting
  const WS_FLAG = (() => {
    try {
      const q = location.search || '';
      if (/[?&]voicews=1/.test(q)) sessionStorage.setItem('khy_voicews', '1');
      if (/[?&]voicews=0/.test(q)) sessionStorage.setItem('khy_voicews', '0');
      if (/[?&]voicews=auto/.test(q)) sessionStorage.removeItem('khy_voicews');
      const w = sessionStorage.getItem('khy_voicews');
      return w === '1' ? true : w === '0' ? false : null;
    } catch (_) { return null; }
  })();
  function teardown(s) {
    if (!s || s.closed) return;
    s.closed = true;
    if (s.quotaInterval) clearInterval(s.quotaInterval);
    try { s.dc?.close(); } catch (_) {}
    try { s.pc?.close(); } catch (_) {}
    try { s.mic?.getTracks().forEach(t => t.stop()); } catch (_) {}
    try { s.audio?.pause(); s.audio?.remove(); } catch (_) {}
    if (state === s) state = null;
    setButton(false);
  }
  const STORAGE_KEY = 'khayyam_voice_pending_v3';
  function persist(s) {
    try {
      if (s.pending.length) localStorage.setItem(STORAGE_KEY, JSON.stringify({receipt:s.receipt, pending:s.pending}));
      else localStorage.removeItem(STORAGE_KEY);
    } catch (err) { console.warn('Could not persist voice queue:', err); }
  }
  async function flush(s) {
    if (s.saving || !s.receipt || !s.pending.length) return;
    s.saving = true;
    try {
      while (s.pending.length) {
        const batch = s.pending.slice(0, 12);
        const response = await fetch('/api/voice/save', {
          method: 'POST', headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({receipt:s.receipt, turns:batch})
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Could not save voice messages');
        s.pending.splice(0, batch.length);
        persist(s);
        if (result.conversation_id && typeof window.khayyamVoiceSavedConversation === 'function')
          window.khayyamVoiceSavedConversation(result.conversation_id);
      }
    } catch (err) {
      console.error('Voice save:', err);
      persist(s);
      note('ذخیره پیام صوتی ناموفق بود؛ پیام‌ها برای تلاش دوباره نگه داشته شدند.', true);
    } finally {
      s.saving = false;
    }
  }
  function complete(s, role, key, text) {
    text = String(text || '').trim();
    const turn_id = role + ':' + String(key || (++s.seq)).replace(/[^A-Za-z0-9:_-]/g, '_').slice(0, 145);
    if (!text || s.completed.has(turn_id)) return;
    s.completed.add(turn_id);
    render(role, text);
    s.pending.push({turn_id, role, content:text});
    persist(s);
    flush(s);
  }
  function onEvent(s, d) {
    if (d.type === 'input_audio_buffer.speech_started' || d.type === 'response.created' || d.type === 'response.done') s.lastAct = Date.now();
    if (d.type === 'input_audio_buffer.speech_started') note('در حال شنیدن...');
    if (d.type === 'conversation.item.input_audio_transcription.completed') {
      complete(s, 'user', d.item_id || 'u' + (++s.seq), d.transcript);
    }
    if (d.type === 'response.created') note('خیام در حال پاسخ دادن است...');
    if (d.type === 'response.output_audio_transcript.delta' || d.type === 'response.audio_transcript.delta') {
      const id = d.response_id || 'current';
      s.assistantDrafts.set(id, (s.assistantDrafts.get(id) || '') + (d.delta || ''));
    }
    if (d.type === 'response.output_audio_transcript.done' || d.type === 'response.audio_transcript.done') {
      const id = d.response_id || 'current';
      s.assistantDrafts.set(id, d.transcript || s.assistantDrafts.get(id) || '');
    }
    if (d.type === 'response.done') {
      const id = d.response?.id || 'a' + (++s.seq);
      const fromOutput = (d.response?.output || []).flatMap(o => o.content || [])
        .map(c => c.transcript || c.text || '').filter(Boolean).join(' ');
      const text = fromOutput || s.assistantDrafts.get(id) || '';
      // A cancelled/interrupted reply may be partial. Save only if there is actual text.
      if (text) complete(s, 'assistant', id, text);
      note('متصل است — صحبت کنید.');
    }
    if (d.type === 'error') {
      console.error('Realtime:', d.error);
      note('خطای صوتی رخ داد. اتصال را بررسی کنید.');
    }
  }
  /* ───────── GPT-Live (chat voice; server switch CHAT_VOICE_ENGINE) ─────────
     One live voice that answers most things itself at once and asks a fast backend for facts and maths. Our server opens the session
     (the WebRTC offer goes through it, the key stays there). The words come as fragments, grouped here into turns and saved as before. */
  const liveWanted = context => context && context.mode === 'chat' && window.KHY_CHAT_VOICE_ENGINE === 'live';
  function liveSend(s, m) { if (s.dc && s.dc.readyState === 'open') { m.event_id = 'kv_' + (++s.seq); s.dc.send(JSON.stringify(m)); } }
  // The words come as fragments with their place on the session's timeline (start_ms/end_ms). A turn is the fragments of one speaker
  // with no long pause and no speech of the other speaker between them ON THE TIMELINE: the student's words are often transcribed
  // a moment after Khayyam has started answering, and must still land in the student's turn, before the answer.
  const GAP = { user: 1500, assistant: 2200 };             // ms of pause on the timeline that end a turn
  const QUIET = { user: 1600, assistant: 2400 };           // ms without a new fragment before a turn is shown
  const clean = t => String(t || '').replace(/\[[^\]\n]{1,24}\]?/g, ' ').replace(/[ \t]{2,}/g, ' ').trim();   // [laugh], [music]...
  function liveTurn(s, role) {
    const k = role === 'user' ? 'ut' : 'at', t = s[k]; s[k] = null;
    clearTimeout(s[k + 'T']);
    const text = t && clean(t.text);
    if (text) complete(s, role, role[0] + (++s.seq), text);
  }
  function liveFragment(s, role, d) {
    const k = role === 'user' ? 'ut' : 'at', o = role === 'user' ? 'at' : 'ut';
    const now = Date.now();
    const start = Number.isFinite(d.start_ms) ? d.start_ms : now - (s.t0 || now), end = Number.isFinite(d.end_ms) ? d.end_ms : start;
    let t = s[k];
    // a new turn: a long pause, or the other speaker spoke in between on the timeline
    if (t && (start - t.end > GAP[role] || (s[o] && s[o].start > t.end && s[o].start < start) || (s.last && s.last[o] > t.end && s.last[o] < start))) {
      liveTurn(s, role); t = null;
    }
    if (!t) t = s[k] = { text: '', start, end };
    t.text += d.delta; t.end = Math.max(t.end, end);
    s.last = s.last || {}; s.last[k] = Math.max(s.last[k] || 0, end);
    clearTimeout(s[k + 'T']);
    s[k + 'T'] = setTimeout(() => {
      if (role === 'assistant') { if (s.ut && s.ut.start <= (s.at && s.at.start)) liveTurn(s, 'user'); note('متصل است — صحبت کنید.'); }
      else if (s.at && s.at.start < (s.ut && s.ut.start)) liveTurn(s, 'assistant');
      liveTurn(s, role);
    }, QUIET[role]);
  }
  function liveUsage(s, final) {
    if (!s.receipt) return;
    try {
      fetch('/api/voice/usage', { method: 'POST', headers: {'Content-Type': 'application/json'}, keepalive: !!final,
        body: JSON.stringify({ receipt: s.receipt, seconds: Math.round(s.liveSecs || (Date.now() - (s.t0 || Date.now())) / 1000), backend_usage: s.bu }) })
        .then(r => r.ok ? r.json() : null).then(d => {
          if (!d || final || s.closed || typeof d.cap_seconds !== 'number') return;
          const at = Date.now() + d.cap_seconds * 1000; if (!s.deadline || at < s.deadline) s.deadline = at;
        }).catch(() => {});
    } catch (_) {}
  }
  function liveUsageSoon(s) { if (!s.usageT) s.usageT = setTimeout(() => { s.usageT = 0; liveUsage(s, false); }, 20000); }
  // the backend asked for a picture, a search or a file: our server runs it (same allowance as the chat), the picture or file is
  // shown in the conversation, and the backend gets the result so the voice can say it is ready
  async function liveTools(s, calls) {
    for (const c of calls) {
      let res = { output: { ok: false, error: 'failed', message: 'Temporarily not possible.' }, markers: [] };
      s.tools = (s.tools || 0) + 1; s.lastAct = Date.now();
      const label = { generate_image: 'در حال ساختن تصویر...', edit_image: 'در حال ویرایش تصویر...', add_text_to_image: 'در حال نوشتن متن روی تصویر...',
                      web_search: 'در حال جستجو در وب...', create_document: 'در حال ساختن فایل...', calculate: 'در حال حساب کردن...', make_chart: 'در حال کشیدن نمودار...',
                      read_link: 'در حال خواندن صفحه...', look_at_picture: 'در حال دیدن عکس...', remember: 'در حال به یاد سپردن...' }[c.name] || 'در حال کار...';
      note(label, true);
      try {
        const r = await fetch('/api/voice/tool', { method: 'POST', headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({ receipt: s.receipt, name: c.name, arguments: c.arguments || '{}' }) });
        if (r.ok) res = await r.json();
      } catch (_) {}
      s.tools -= 1; s.lastAct = Date.now();
      if (s.closed) return;
      if (res.markers && res.markers.length) {
        if (s.ut) liveTurn(s, 'user');
        complete(s, 'assistant', 'm' + (++s.seq), res.markers.join('\n'));
      }
      liveSend(s, { type: 'response.item.create', item: { type: 'function_call_output', call_id: c.call_id, output: JSON.stringify(res.output || {}) } });
    }
    if (!s.closed) { liveSend(s, { type: 'response.create' }); note('متصل است — صحبت کنید.'); }
  }
  function onLiveEvent(s, d) {
    const t = d.type;
    if (t === 'session.input_transcript.delta' && d.delta) {
      s.lastAct = Date.now(); note('در حال شنیدن...');
      liveFragment(s, 'user', d);
    } else if (t === 'session.output_transcript.delta' && d.delta) {
      s.lastAct = Date.now(); note('خیام صحبت می‌کند...');
      liveFragment(s, 'assistant', d);
    } else if (t === 'session.delegation.created') {
      s.lastAct = Date.now(); note('خیام فکر می‌کند...');
    } else if (t === 'response.event' && d.event) {
      const ev = d.event, key = d.delegation_id || 'page';
      s.calls = s.calls || {};
      if (ev.type === 'response.output_item.done' && ev.item && ev.item.type === 'function_call') {
        (s.calls[key] = s.calls[key] || []).push({ name: ev.item.name, arguments: ev.item.arguments, call_id: ev.item.call_id });
      } else if (ev.type === 'response.completed' || ev.type === 'response.failed' || ev.type === 'response.incomplete') {
        const u = (ev.response || {}).usage;
        if (u) { s.bu.input += u.input_tokens || 0; s.bu.cached += (u.input_tokens_details || {}).cached_tokens || 0; s.bu.output += u.output_tokens || 0; s.bu.responses += 1; liveUsageSoon(s); }
        const calls = s.calls[key] || []; delete s.calls[key];
        if (calls.length) liveTools(s, calls);
      }
    } else if (t === 'session.usage.updated') {
      if (d.usage && d.usage.seconds) s.liveSecs = Number(d.usage.seconds) || s.liveSecs; liveUsageSoon(s);
    } else if (t === 'session.closed') {
      if (!s.ending && !s.closed) note('اتصال صوتی قطع شد. برای پایان میکروفون را بزنید.', true);
    } else if (t === 'error') {
      console.error('GPT-Live:', d.error);
    }
  }
  // a photo sent while talking: our server keeps it in this chat, and the backend is told to look at it
  async function livePhoto(s, file) {
    note('در حال فرستادن عکس...', true); s.lastAct = Date.now();
    try {
      const f = new FormData(); f.append('receipt', s.receipt || ''); f.append('image', file);
      const r = await fetch('/api/voice/photo', { method: 'POST', body: f }), d = await r.json();
      if (!r.ok) throw new Error(d.error || 'عکس فرستاده نشد.');
      if (s.ut) liveTurn(s, 'user');
      render('user', d.marker);
      if (d.conversation_id && typeof window.khayyamVoiceSavedConversation === 'function') window.khayyamVoiceSavedConversation(d.conversation_id);
      if (s.closed) return;
      liveSend(s, { type: 'response.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text:
        '[page] The user has just sent a photo in this chat. Call look_at_picture now. If they already said what they want with it, do that; otherwise say in one short sentence what you see and ask what they would like to know.' }] } });
      liveSend(s, { type: 'response.create' });
      note('خیام عکس را می‌بیند...');
    } catch (err) { note(err.message || 'عکس فرستاده نشد. دوباره تلاش کنید.', true); }
  }
  async function startLive(s, context) {
    s.live = true; s.bu = { input: 0, cached: 0, output: 0, responses: 0 }; s.liveSecs = 0; s.ut = null; s.at = null;
    s.pc = new RTCPeerConnection();
    s.audio = document.createElement('audio'); s.audio.autoplay = true; document.body.appendChild(s.audio);
    s.pc.ontrack = event => { s.audio.srcObject = event.streams[0]; s.audio.play().catch(console.warn); };
    s.pc.onconnectionstatechange = () => {
      if (s.closed) return;
      if (['failed', 'disconnected', 'closed'].includes(s.pc.connectionState)) note('اتصال صوتی قطع شد. برای پایان میکروفون را بزنید.', true);
    };
    s.mic.getTracks().forEach(track => s.pc.addTrack(track, s.mic));
    s.dc = s.pc.createDataChannel('oai-events');
    s.dc.onmessage = e => { if (!s.closed) { try { onLiveEvent(s, JSON.parse(e.data)); } catch (err) { console.warn(err); } } };
    await s.pc.setLocalDescription(await s.pc.createOffer());
    await new Promise(res => {
      if (s.pc.iceGatheringState === 'complete') return res();
      const done = () => { if (s.pc.iceGatheringState === 'complete') { s.pc.removeEventListener('icegatheringstatechange', done); res(); } };
      s.pc.addEventListener('icegatheringstatechange', done); setTimeout(res, 6000);
    });
    if (s.closed) return null;
    const response = await fetch('/api/voice/session', { method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(Object.assign({}, context, { engine: 'live', sdp: s.pc.localDescription.sdp })) });
    const session = await response.json();
    if (!response.ok || !session.sdp || !session.receipt) return { response, session };
    await s.pc.setRemoteDescription({ type: 'answer', sdp: session.sdp });
    s.t0 = Date.now();
    return { response, session };
  }
  async function start(context) {
    await recoverPending();
    if (localStorage.getItem(STORAGE_KEY)) {
      note('پیام‌های قبلی هنوز ذخیره نشده‌اند. دوباره تلاش کنید.', true);
      return;
    }
    const s = {closed:false, ending:false, saving:false, pending:[], completed:new Set(),
      assistantDrafts:new Map(), seq:0, receipt:null, pc:null, dc:null, mic:null, audio:null};
    state = s;
    if (WS_FLAG !== false && window.RealtimeWS) window.RealtimeWS.prepare();      // some phones only start sound inside the tap
    setButton(true);
    note('در حال اتصال...', true);
    try {
      s.mic = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
      if (s.closed) return;
      let response, session;
      if (liveWanted(context)) {
        const r = await startLive(s, context); if (!r) return;
        response = r.response; session = r.session;
      } else {
        response = await fetch('/api/voice/session', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(context)});
        session = await response.json();
      }
      if (!response.ok || !(session.value || session.sdp) || !session.receipt) {
        // this week's voice is used up: offer half of next week's allowance (next week gets that much less)
        const wk = session.quota && session.quota.week;
        if (response.status === 429 && session.week_used_up && wk && wk.can_borrow &&
            window.confirm('سهمیهٔ صدای این هفته تمام شد. نیمی از سهمیهٔ هفتهٔ بعد را حالا استفاده می‌کنید؟ (هفتهٔ بعد همان‌قدر کمتر می‌شود)')) {
          const b = await fetch('/api/voice/borrow', {method:'POST', headers:{'Content-Type':'application/json'}, body:'{}'}).then(r => r.json()).catch(() => ({}));
          if (b && b.ok) { teardown(s); note('سهمیهٔ تازه فعال شد؛ دوباره میکروفون را بزنید.', true); return; }
          throw new Error((b && b.error) || 'ممکن نشد.');
        }
        throw new Error(session.error || 'Voice session unavailable');
      }
      if (s.closed) return;
      s.receipt = session.receipt;
      // The quota deadline is issued by the backend, not trusted client input.
      s.deadline = Number(session.allowance_deadline || 0) * 1000;
      s.warningSeconds = Number(session.warning_seconds || 120);
      s.warned = false;
      s.lastAct = Date.now();
      s.quotaInterval = setInterval(() => {
        if (s.closed) return;
        // nobody has spoken for a few minutes (the student left it on): close it so it cannot use the allowance
        if (Date.now() - (s.lastAct || Date.now()) > (window.VOICE_IDLE_MS || 3 * 60000)) {
          note('چند دقیقه کسی صحبت نکرد، پس گفتگوی صوتی را بستم تا سهمیهٔ شما مصرف نشود.', true);
          stop(s);
          return;
        }
        if (!s.deadline) return;
        const left = Math.max(0, Math.ceil((s.deadline - Date.now()) / 1000));
        if (!s.warned && left <= s.warningSeconds && left > 0) {
          s.warned = true;
          note(`از سهمیه صوتی شما ${Math.ceil(left / 60)} دقیقه باقی مانده است.`, true);
        }
        if (left === 0) {
          note('سهمیه صوتی این جلسه تمام شد.', true);
          stop(s);
        }
      }, 1000);
      if (s.live) { note('متصل شد — صحبت کنید.', true); return; }        // GPT-Live: already connected above
      const viaWs = window.RealtimeWS && (WS_FLAG === true || (WS_FLAG === null && session.transport === 'ws'));
      if (viaWs) {
        // reliable connection (TCP): the page sends and plays the audio itself (see realtime_ws.js)
        s.dc = await window.RealtimeWS.open({
          model: session.model, key: session.value, mic: s.mic, autoInterrupt: true,
          onEvent: d => { if (!s.closed) { try { onEvent(s, d); } catch (err) { console.warn(err); } } },
          onClose: () => { if (!s.closed) note('اتصال صوتی قطع شد. برای پایان میکروفون را بزنید.', true); }
        });
        if (s.closed) { try { s.dc.close(); } catch (_) {} return; }
        note('متصل شد — صحبت کنید.', true);
        return;
      }
      if (window.RealtimeWS) window.RealtimeWS.discard();
      s.pc = new RTCPeerConnection();
      s.audio = document.createElement('audio');
      s.audio.autoplay = true;
      document.body.appendChild(s.audio);
      s.pc.ontrack = event => { s.audio.srcObject = event.streams[0]; s.audio.play().catch(console.warn); };
      s.pc.onconnectionstatechange = () => {
        if (s.closed) return;
        if (['failed','disconnected','closed'].includes(s.pc.connectionState)) note('اتصال صوتی قطع شد. برای پایان میکروفون را بزنید.', true);
      };
      s.mic.getTracks().forEach(track => s.pc.addTrack(track, s.mic));
      s.dc = s.pc.createDataChannel('oai-events');
      s.dc.onopen = () => { if (!s.closed) note('متصل شد — صحبت کنید.', true); };
      s.dc.onmessage = e => { if (!s.closed) { try { onEvent(s, JSON.parse(e.data)); } catch (err) { console.warn(err); } } };
      const offer = await s.pc.createOffer();
      await s.pc.setLocalDescription(offer);
      const answer = await fetch('https://api.openai.com/v1/realtime/calls', {
        method:'POST', headers:{Authorization:'Bearer ' + session.value,'Content-Type':'application/sdp'}, body:offer.sdp
      });
      if (!answer.ok) throw new Error('Realtime connection failed: ' + answer.status);
      const sdp = await answer.text();
      if (s.closed) return;
      await s.pc.setRemoteDescription({type:'answer',sdp});
      if (!s.closed) note('متصل شد — صحبت کنید.', true);
    } catch (err) {
      console.error('Live Voice:', err);
      teardown(s);
      note('اتصال برقرار نشد: ' + err.message, true);
    }
  }
  async function stop(s) {
    if (!s || s.ending) return;
    s.ending = true;
    note('در حال پایان گفتگو...');
    // Give the transcription service a short opportunity to finish the last utterance.
    if (s.dc?.readyState === 'open') await new Promise(resolve => setTimeout(resolve, 1500));
    if (s.live) {                       // GPT-Live: the last words become turns, the cost is reported, the session is closed
      if (s.at && s.ut && s.at.start < s.ut.start) liveTurn(s, 'assistant');
      liveTurn(s, 'user'); liveTurn(s, 'assistant');
      clearTimeout(s.usageT); liveUsage(s, true);
      liveSend(s, { type: 'session.close' });
    }
    teardown(s);
    if (s.receipt) {
      try { await fetch('/api/voice/finish', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({receipt:s.receipt}), keepalive:true
      }); } catch (err) { console.warn('Voice quota finalize:', err); }
    }
    if (s.saving) {
      while (s.saving) await new Promise(resolve => setTimeout(resolve, 80));
    }
    await flush(s);
    if (s.pending.length) note('بعضی پیام‌ها هنوز ذخیره نشده‌اند؛ بعداً دوباره تلاش می‌شود.', true);
    else note('گفتگوی صوتی پایان یافت.', true);
  }
  window.KhayyamInlineVoice = {
    toggle: async context => {
      if (state) { await stop(state); return; }
      await start(context);
    },
    isActive: () => !!state,
    takesPhoto: () => !!(state && state.live && state.receipt && !state.ending),
    photo: file => livePhoto(state, file),
    retrySave: () => { if (state) return flush(state); return recoverPending(); },
    stop: () => state ? stop(state) : Promise.resolve()
  };
  async function recoverPending() {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!data?.receipt || !Array.isArray(data.pending) || !data.pending.length) return;
      const recovery = {receipt:data.receipt, pending:data.pending, saving:false};
      await flush(recovery);
    } catch (err) { console.warn('Voice recovery:', err); }
  }
  // Recover acknowledged-or-not saves after refresh. The server deduplicates turn IDs.
  recoverPending();
  window.addEventListener('online', recoverPending);
  window.addEventListener('pagehide', () => {
    if (state) {
      persist(state);
      if (state.receipt) {
        try { navigator.sendBeacon('/api/voice/finish',
          new Blob([JSON.stringify({receipt:state.receipt})], {type:'application/json'})); }
        catch (_) { /* server reserves abandoned time */ }
      }
      teardown(state);
    }
  });
})();
