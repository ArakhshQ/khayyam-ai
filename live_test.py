"""GPT-Live test classroom (admins only): the same whiteboard, taught by OpenAI's GPT-Live voice instead of gpt-realtime.

How GPT-Live works (OpenAI docs, Nov 2026): the Live model only talks and listens. It cannot call tools itself: when there is
work to do it DELEGATES to a backend text model (here the GPT-6 family, through the Responses API). The backend calls our
functions (the board, a picture), the page runs them and returns the results, and the backend's final words are spoken by the
Live voice (it may paraphrase). Billing: the Live voice by the minute ($0.05 active, $0.02 standby) plus the backend's tokens.

Routes
  GET  /admin/live-test                 the test page
  POST /api/live-test/session           SDP offer -> SDP answer (the API key never leaves the server)
  POST /api/live-test/usage             the page reports seconds and backend tokens; the cost is recorded (voice_usage)

Safety: admins only, rate limited, refused when the global daily breaker is open; an estimate is recorded when a session
starts (replaced by the real report), and the page ends a session after LIVE_TEST_MAX_MIN minutes.
"""
import json
import os
import re
import urllib.error
import urllib.request
import uuid

import metering as M
import personality

LIVE_MODEL = os.getenv('LIVE_TEST_MODEL', 'gpt-live-1.1')
LIVE_URL = os.getenv('LIVE_TEST_URL', 'https://api.openai.com/v1/live/sessions')
BACKENDS = ('gpt-6.2-sol', 'gpt-6.1-terra', 'gpt-6.1-sol', 'gpt-6-luna', 'gpt-6.2-astra')
EFFORTS = ('low', 'medium', 'high')
VOICES = ('marin', 'cedar', 'alloy', 'ash', 'ballad', 'coral', 'sage', 'verse')
MAX_MIN = int(os.getenv('LIVE_TEST_MAX_MIN', '15'))
LIVE_USD_PER_MIN = float(os.getenv('LIVE_USD_PER_MIN', '0.05'))
# backend prices per 1M tokens (in, cached in, out); the higher published figure where sources differ
BACKEND_RATES = {'gpt-6.1-terra': (1.0, .10, 5.0), 'gpt-6.1-sol': (2.0, .10, 10.0), 'gpt-6-luna': (.10, .01, .50),
                 'gpt-6.2-sol': (2.0, .10, 10.0), 'gpt-6.2-astra': (8.0, .40, 40.0)}

LIVE_INSTRUCTIONS = """You are «استاد خیام», a warm, clear Afghan teacher, speaking with ONE student in a live class.
LANGUAGE: always speak Afghan Dari as people speak it in Kabul (not Iranian Persian): «صنف» not «کلاس», «مکتب», «پوهنتون», «شفاخانه», «موتر», «تشناب».
Address the student as «شما» unless told otherwise. Short, natural sentences; never read symbols aloud ("x squared", not "x hat 2").
YOU ARE THE VOICE. A teaching brain behind you plans the lesson and draws on the student's whiteboard. You cannot draw yourself.
- Delegate on almost every turn: whenever the student says anything about the lesson (a topic, a question, an answer, "I don't understand", "go on"),
  and whenever something should be explained, shown, drawn, checked or practised.
- While the brain is thinking, SAY NOTHING. No filler at all: never «ببینیم»، «یک لحظه»، «بگذارید فکر کنم»، «خوب...»، «صبر کنید». Stay quiet until the
  brain's answer comes, then go straight into it.
- When the brain's answer comes, say it naturally and completely, in Dari, as yourself, starting directly with its content. Do not add new facts,
  numbers or drawings of your own, and do not add an introduction before it.
- Never say you drew something unless the brain did. Never describe the board in long words: the student sees it.
- Small talk (hello, how are you, thanks) you may answer yourself, briefly, then bring the student back to the lesson.
- If the student is silent, wait. If the student interrupts, stop and listen."""

BACKEND_RULES = """You are the TEACHING BRAIN of «استاد خیام», a live Dari voice class with a shared whiteboard.
A voice model (GPT-Live) talks with the student and calls you for every teaching step. You never talk to the student directly:
your FINAL TEXT is what the voice says next (it may paraphrase a little). The board is yours.

EACH TIME YOU ARE CALLED:
1. Decide the next small step of the class (see TEACHING). Use the conversation so far.
2. When there is something new to SHOW, call the board tool ONCE with the operations that show it (see THE BOARD and OPERATIONS below).
   Text on the board in Dari. Use library drawings ("art") for real things, never circles for real objects. A picture you need that the
   library lacks: make_picture. For a short reply that needs nothing new on the board (yes/no, praise, small talk, "go on"), do NOT call the
   board at all, and never call it with only "wait". Every board call delays your answer.
   - A new step or a new topic starts on a clean board: "clear": true removes everything, pictures and drawings included.
   - The pointer ("point") disappears by itself after a few seconds; you never need to remove it.
   - Use the ids you gave (e.g. "pic", "cell") to point at, label or erase things later.
   - When the student asks to SEE something (a picture, a photo, «عکس», «تصویر»): use a library drawing if there is one, otherwise call
     make_picture (it first looks in our saved pictures and makes a new one only if none fits). Never say you cannot show pictures or have no
     access to photos; for a "real photo", show the picture and say in a few words that it was made for the class.
3. Then reply with ONLY the words the voice should say now: 1-4 short sentences of natural Kabuli Dari (about 15-60 words),
   matching what you just drew, usually ending with ONE short question for the student. No markdown, no lists, no symbols, no English.

TEACHING (a live class of 10-15 minutes):
- First turn: greet briefly and ask what the student wants to learn (or start the topic they named), then make a 2-4 step plan in your head.
- Teach each step fully before moving on: the idea with a drawing, why it works, one worked example solved on the board line by line,
  then the student tries a similar one and you check it. Only then the next step.
- React to the student's answer exactly: right -> say what was good; wrong -> a small hint, then show. Never pretend a wrong answer is right.
- Keep each turn small: one idea per turn, the board shows it. Do not repeat what is already on the board; build on it, point at it, label it.
- Clear the board ("clear": true) when a new step starts and the old drawing is no longer needed.
"""

TOOLS = [
    {"type": "function", "name": "board",
     "description": "Draw on the student's whiteboard. ops is a list of 1-8 board operations exactly as in OPERATIONS. "
                    "Set clear:true to wipe the board first. Returns what is on the board now (with ids you can point at, label or erase) or an error to fix.",
     "parameters": {"type": "object", "properties": {"clear": {"type": "boolean"}, "ops": {"type": "array", "items": {"type": "object"}}},
                    "required": ["ops"]}},
    {"type": "function", "name": "make_picture",
     "description": "Make a real picture for the board when the drawing library has nothing that fits (the digestive system, a map, a building). "
                    "Returns its key (show it with {\"op\":\"image\",\"image\":\"<key>\",\"id\":\"pic\"}) and the parts that were found, to label.",
     "parameters": {"type": "object", "properties": {
         "topic": {"type": "string", "description": "what it shows, 2-6 English words"},
         "prompt": {"type": "string", "description": "a detailed English description of the picture, no words in it"},
         "parts": {"type": "array", "items": {"type": "object", "properties": {"part": {"type": "string"}, "label": {"type": "string"}}}}},
         "required": ["topic", "prompt"]}},
]


def backend_instructions(user):
    """The brain's full instructions: the teaching rules, the board language with the drawing library, and the student's personality."""
    import tutor_class as T
    return BACKEND_RULES + '\n\n' + T.OPS_REF + personality.prompt_block(user)


def session_body(user, backend, effort, voice):
    return {
        'model': LIVE_MODEL,
        'instructions': LIVE_INSTRUCTIONS + personality.prompt_block(user),
        'audio': {'output': {'voice': voice}},
        'delegation': {'type': 'responses', 'responses': {
            'model': backend,
            'instructions': backend_instructions(user),
            'max_output_tokens': 3000,
            'reasoning': {'effort': effort},
            'text': {'verbosity': 'low'},
            'tools': TOOLS,
            'tool_choice': 'auto',
            'parallel_tool_calls': False,
        }},
    }


def new_sid():
    """'live_' + 31 hex characters: exactly fits voice_usage.session_id (VARCHAR 36)."""
    return 'live_' + uuid.uuid4().hex[:31]


def backend_cost_micro(model, tin, tcached, tout):
    r = BACKEND_RATES.get(model) or BACKEND_RATES['gpt-6.2-astra']            # unknown: the dearest, never too low
    tin, tcached, tout = max(0, int(tin)), max(0, int(tcached)), max(0, int(tout))
    tcached = min(tcached, tin)
    return int(((tin - tcached) * r[0] + tcached * r[1] + tout * r[2]))      # USD per 1M tokens == micro-USD per token


def live_cost_micro(seconds):
    return int(max(0, seconds) / 60.0 * LIVE_USD_PER_MIN * 1e6)


def register(app, db, limiter, login_required, admin_required, current_user, render_template):
    from flask import jsonify, request

    @app.route('/admin/live-test')
    @login_required
    @admin_required
    def live_test_page():
        return render_template('live_test.html', backends=BACKENDS, efforts=EFFORTS, voices=VOICES, max_min=MAX_MIN,
                               gemini=bool(os.getenv('GEMINI_API_KEY')))

    @app.route('/api/live-test/session', methods=['POST'])
    @limiter.limit('20 per hour')
    @login_required
    @admin_required
    def live_test_session():
        key = os.getenv('OPENAI_API_KEY')
        if not key:
            return jsonify(error='OPENAI_API_KEY is not set'), 503
        if M.breaker_open(db):
            return jsonify(error='The global daily spend limit is reached; try after 00:00 UTC.'), 503
        data = request.get_json(silent=True) or {}
        sdp = data.get('sdp')
        if not isinstance(sdp, str) or not sdp.startswith('v=') or len(sdp) > 20000:
            return jsonify(error='bad SDP offer'), 400
        backend = data.get('backend') if data.get('backend') in BACKENDS else BACKENDS[0]
        effort = data.get('effort') if data.get('effort') in EFFORTS else 'low'
        voice = data.get('voice') if data.get('voice') in VOICES else 'marin'
        body = {'session': session_body(current_user, backend, effort, voice), 'transport': {'type': 'webrtc', 'sdp': sdp}}
        # Our own id (voice_usage.session_id holds 36 characters), and the cost estimate is written BEFORE OpenAI is asked:
        # if it cannot be written, no session is opened (fail closed). Until the page reports, the whole allowed time counts as spent.
        sid = new_sid()
        try:
            M.record_voice_usage(db, sid, current_user.id, M.utc_now().date().isoformat(), 'live', LIVE_MODEL, seconds=MAX_MIN * 60,
                                 mode='livetest', estimated=True, micro=live_cost_micro(MAX_MIN * 60) + 300000)
        except Exception:
            db.session.rollback()
            app.logger.exception('Could not record the GPT-Live estimate')
            return jsonify(error='cost counter unavailable'), 503

        def forget():                      # OpenAI said no: nothing was opened, so nothing is owed
            try:
                db.session.execute(M.text('DELETE FROM voice_usage WHERE session_id=:s AND estimated=1'), {'s': sid})
                db.session.commit()
            except Exception:
                db.session.rollback()

        req = urllib.request.Request(LIVE_URL, data=json.dumps(body).encode('utf-8'), method='POST', headers={
            'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json',
            'OpenAI-Safety-Identifier': 'khy-%s' % current_user.id})
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                out = json.loads(r.read().decode('utf-8') or '{}')
        except urllib.error.HTTPError as e:
            forget()
            try:
                detail = json.loads(e.read().decode('utf-8') or '{}')
            except Exception:
                detail = {}
            app.logger.warning('GPT-Live session refused: %s %s', e.code, str(detail)[:500])
            msg = ((detail.get('error') or {}).get('message') if isinstance(detail.get('error'), dict) else None) or ('HTTP %s' % e.code)
            return jsonify(error='OpenAI refused the GPT-Live session: ' + str(msg)[:300], status=e.code), 502
        except Exception as e:
            forget()
            app.logger.exception('GPT-Live session failed')
            return jsonify(error='Could not reach OpenAI: ' + str(e)[:200]), 502
        sess = out.get('session') or {}
        answer = (out.get('transport') or {}).get('sdp')
        if not answer:
            forget()
            return jsonify(error='OpenAI answered without an SDP answer', raw=str(out)[:300]), 502
        app.logger.info('GPT-Live session %s for user %s (%s): OpenAI id %s', sid, current_user.id, backend, sess.get('id'))
        return jsonify(ok=True, sdp=answer, id=sid, openai_id=str(sess.get('id') or '')[:80], backend=backend, effort=effort, voice=voice, max_min=MAX_MIN,
                       rates={'live_per_min': LIVE_USD_PER_MIN, 'backend': BACKEND_RATES.get(backend)})

    @app.route('/api/live-test/usage', methods=['POST'])
    @limiter.limit('120 per hour')
    @login_required
    @admin_required
    def live_test_usage():
        data = request.get_json(silent=True) or {}
        sid = str(data.get('id') or '')
        if not re.fullmatch(r'live_[0-9a-f]{31}', sid):
            return jsonify(error='bad id'), 400
        row = db.session.execute(M.text('SELECT user_id FROM voice_usage WHERE session_id=:s'), {'s': sid}).first()
        if not row or int(row[0]) != int(current_user.id):
            return jsonify(error='unknown session'), 404
        secs = max(0, min(int(float(data.get('seconds') or 0)), 6 * 3600))
        b = data.get('backend_usage') if isinstance(data.get('backend_usage'), dict) else {}
        model = data.get('backend') if data.get('backend') in BACKENDS else 'gpt-6.2-astra'
        tin, tc, tout = (int(b.get(k) or 0) for k in ('input', 'cached', 'output'))
        micro = live_cost_micro(secs) + backend_cost_micro(model, tin, tc, tout)
        usage = {'in_text': tin, 'cin_text': tc, 'out_text': tout, 'responses': int(b.get('responses') or 0)}
        M.record_voice_usage(db, sid, current_user.id, M.utc_now().date().isoformat(), 'live', LIVE_MODEL, usage=usage, seconds=secs,
                             mode='livetest', estimated=False, micro=micro)
        return jsonify(ok=True, usd=round(micro / 1e6, 4))
