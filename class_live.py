"""The class voice on GPT-Live: a live voice that talks and listens, and a teaching brain (GPT-6.2 Sol) behind it.

How it fits together (OpenAI docs, Dec 2026):
- The browser makes a WebRTC offer and sends it to /api/voice/session with engine "live". The server checks the allowance as for
  every voice session, then opens the GPT-Live session with our API key (the key never reaches the browser) and returns the answer.
- GPT-Live only talks and listens. For every teaching step it DELEGATES to the brain through the Responses API. The brain gets the
  same instructions and the same tools as the old realtime teacher (board, progress, quizzes, pictures ...), with a note on top
  that says how this setup differs (draw first, then write the words the voice will say).
- The page runs the brain's tool calls exactly as before (tutor_live.js) and returns the results; tutor_glive.js translates.
- Cost: GPT-Live by the connected minute ($0.05 active, $0.02 standby) + the brain's tokens. The page reports both; the server
  never records less than the standby rate for the time it measured itself.

Switches (environment):
  CLASS_VOICE_ENGINE   live (default) | realtime        which voice the class page uses
  CLASS_LIVE_MODEL     gpt-live-1.1                      the voice
  CLASS_BRAIN_MODEL    gpt-6.2-sol                       the brain (students cannot change it)
  CLASS_LIVE_VOICE     cedar                             falls back to marin if OpenAI refuses it
  CLASS_LIVE_IDLE_S    0 (off)                           seconds of silence before the voice goes to the cheaper standby
"""
import copy
import json
import os
import urllib.error
import urllib.request

LIVE_URL = os.getenv('LIVE_TEST_URL', 'https://api.openai.com/v1/live/sessions')
EFFORTS = ('low', 'medium', 'high')
FALLBACK_VOICE = 'marin'
LIVE_USD_PER_MIN = float(os.getenv('LIVE_USD_PER_MIN', '0.05'))
STANDBY_USD_PER_MIN = float(os.getenv('LIVE_STANDBY_USD_PER_MIN', '0.02'))
# USD per 1M tokens (input, cached input, output); an unknown brain is priced like the dearest one
BRAIN_RATES = {'gpt-6.2-sol': (2.0, .10, 10.0), 'gpt-6.1-sol': (2.0, .10, 10.0), 'gpt-6.1-terra': (1.0, .10, 5.0),
               'gpt-6-luna': (.10, .01, .50), 'gpt-6.2-astra': (8.0, .40, 40.0)}


def engine():
    return 'realtime' if os.getenv('CLASS_VOICE_ENGINE', 'live').strip().lower() == 'realtime' else 'live'


def live_model():
    return os.getenv('CLASS_LIVE_MODEL', 'gpt-live-1.1')


def brain_model():
    return os.getenv('CLASS_BRAIN_MODEL', 'gpt-6.2-sol')


def voice_name():
    return os.getenv('CLASS_LIVE_VOICE', 'cedar').strip() or 'cedar'


# ---------------------------------------------------------------------------------------------------------------------------
# The voice (front): it only decides when to hand the turn to the brain, and says the brain's words.
# ---------------------------------------------------------------------------------------------------------------------------
VOICE_PROMPT = """You are «استاد خیام», a warm, clear Afghan teacher in a live one-to-one class with a shared whiteboard.
LANGUAGE: always speak Afghan Dari as people speak it in Kabul (not Iranian Persian): «صنف» not «کلاس», «مکتب», «پوهنتون», «شفاخانه», «موتر».
Address the student as «شما» unless told otherwise. Short, natural sentences. Never read symbols aloud ("x squared", not "x hat 2").

YOU ARE THE VOICE. A teaching brain behind you plans the lesson, draws on the board, makes pictures and quizzes. You cannot do those yourself.
- DELEGATE EVERY TURN of the student that is about the class: a topic, a question, an answer, "I don't understand", "yes", "go on",
  "show me a picture", "clean the board". Also delegate when you are unsure. Only pure small talk (hello, thanks) you may answer yourself in a few words.
- While the brain is working, SAY NOTHING. No filler at all: never «ببینیم»، «یک لحظه»، «بگذارید فکر کنم»، «خوب...»، «صبر کنید».
- When the brain's answer comes, say it naturally and COMPLETELY, as yourself, starting directly with its content. Do not add facts, numbers,
  promises or drawings of your own, and do not add an introduction or a summary.
- Never say you cannot show pictures, photos or drawings: the brain can. Pass such a request to the brain.
- If the student goes on talking while the brain is still working, delegate again with everything they said. When several answers come back,
  say only the NEWEST one, which covers everything; skip an older answer the student has already moved past.
- At the very start of the class, say nothing until the brain's first words come (the greeting is the brain's); then say them.
- Page messages (a quiz result, a picture the student sent, something they wrote) also reach the brain; when its answer comes, say it.
- If the student interrupts you, stop and listen. If the student is silent, wait quietly.
- Messages that start with a bracket, like [صنف] or [نتیجهٔ تمرین], come from the class page, not from the student: never read them aloud."""


# Put on top of the old realtime teacher's instructions for the brain: what is different in this setup.
BRAIN_NOTE = """# THIS CLASS RUNS ON A LIVE VOICE WITH YOU AS ITS BRAIN (read first; where the text below disagrees, this wins)
- A live voice model talks and listens to the student. Every turn it hands you the conversation. You never speak yourself:
  your FINAL TEXT is exactly what the voice says next. So your final text is spoken Dari only: no markdown, lists, emojis, brackets, symbols or English.
- ORDER IN EACH TURN: tools FIRST, words LAST. When something should appear on the board, call board BEFORE you write your words,
  with the cue sheet for what you are about to say; give each cue a "when" with the first 2-4 words of the sentence it belongs to,
  exactly as you will then write them. The board draws each cue while the voice says those words. Then write the words.
- One board call per turn is the norm. A short reply that needs nothing new on the board (yes/no, praise, "go on", small talk): no board call.
  Never call the board with only "wait": every call delays your answer.
- Keep each turn small: 1-4 short spoken sentences (about 15-60 words), usually ending with ONE short question for the student.
- Whenever the student asks to SEE something (a picture, a photo, «عکس», «تصویر»): use the drawing library (op "art") if it has it;
  otherwise call make_picture (it first looks in our saved pictures and only makes a new one when none fits), then show it with op image.
  Never say you cannot show pictures or have no access to photos. If they ask for a REAL photograph, show the picture and say in a few words
  that it is a picture made for the class.
- A new step or topic: start with "clear": true; it removes everything on the board, pictures included (a page the student brought stays).
  The pointer disappears by itself after a few seconds.
- If the student said more while you were preparing the previous answer, answer everything they said in this one reply.
- Messages from the class page start with a bracket ([وضعیت صنف], [صنف], [نتیجهٔ تمرین] ...): follow them, never quote them.
- Ignore any advice below about the timing of speech and drawing within one reply ("say a few sentences, then call board"): here the board comes first."""

BOARD_DESC = ("The whiteboard. Call it BEFORE your words, once per turn, with the cue sheet for what you are about to say: ops is a list of 2-6 "
              "board operations exactly as in OPERATIONS (and the picture operations image / point / mark). Give the first operation of each cue a "
              "\"when\": the first 2-4 words of the sentence it belongs to, exactly as you will write them in your answer; the board draws it while the "
              "voice says those words. Set clear:true to wipe the board first (everything you drew, pictures included; a page the student brought stays). "
              "Returns what is on the board (ids you can point at, label or erase) or an error to fix.")


def brain_tools(tools):
    """The class tools, with the board described for this setup (draw first, then the words)."""
    out = copy.deepcopy(tools)
    for t in out:
        if t.get('name') == 'board':
            t['description'] = BOARD_DESC
    return out


def session_body(voice_instructions, brain_instructions, tools, thinking=None, voice=None, personality_block=''):
    effort = thinking if thinking in EFFORTS else 'low'
    body = {
        'model': live_model(),
        'instructions': voice_instructions + personality_block,
        'audio': {'output': {'voice': voice or voice_name()}},
        'delegation': {'type': 'responses', 'responses': {
            'model': brain_model(),
            'instructions': BRAIN_NOTE + '\n\n' + brain_instructions,
            'max_output_tokens': 4000,
            'reasoning': {'effort': effort},
            'text': {'verbosity': 'low'},
            'tools': brain_tools(tools),
            'tool_choice': 'auto',
            'parallel_tool_calls': False,
        }},
    }
    # Standby (off unless CLASS_LIVE_IDLE_S is set): after that many silent seconds the voice waits at the cheaper rate until the
    # student speaks. Off by default because in standby the voice may not speak page events (a quiz result) until the student talks.
    idle = int(os.getenv('CLASS_LIVE_IDLE_S', '0') or 0)
    if idle > 0:
        body['wake_policy'] = {'type': 'speech'}
        body['idle_timeout_s'] = max(5, min(60, idle))
    return body


# ---------------------------------------------------------------------------------------------------------------------------
# Chat voice (talking with Khayyam in the chat, no board): the voice holds the conversation itself and hands only harder
# questions to a fast brain, so most replies come at once. CHAT_VOICE_ENGINE=realtime goes back to gpt-realtime-2.1-mini.
# ---------------------------------------------------------------------------------------------------------------------------
def chat_engine():
    return 'realtime' if os.getenv('CHAT_VOICE_ENGINE', 'live').strip().lower() == 'realtime' else 'live'


def chat_brain_model():
    return os.getenv('CHAT_BRAIN_MODEL', 'gpt-6-luna')


CHAT_VOICE_NOTE = """

# HOW YOU WORK IN THIS VOICE CHAT
- You are talking live. Answer ordinary conversation YOURSELF, at once: greetings, feelings, opinions, advice, simple explanations, follow-ups.
  Short, natural spoken Dari sentences (usually 1-3), warm and relaxed. No lists, no markdown, never read symbols aloud.
- Delegate to your backend only when you need it: a fact you are not sure of (names, dates, numbers), a calculation or maths problem, a long or
  exact explanation, translating a long text, or anything about current events. While it works, say nothing (no filler); then say its answer
  naturally and completely, as yourself.
- PICTURES, CHARTS, WEB, FILES: you cannot make them yourself, your backend can. When the user asks for a picture (to make, change or
  put text on), a chart, something to be looked up on the web, a web page to be read, or a file (PDF, Word, Excel), ALWAYS delegate, never say you cannot.
- Also delegate: every real calculation, a question about a photo the user sent in this chat (your backend can look at it), and «این را به یاد داشته باش»
  (remember this), which your backend saves for future talks. If the user wants to show you something, tell them to press the + button and send a photo.
  A picture takes 10-30 seconds: say ONE short sentence that you are making it, then wait quietly; when the backend's answer comes,
  say it (the picture or file appears in the chat by itself; do not describe it at length).
- If the user interrupts you, stop and listen."""

CHAT_BRAIN_NOTE = """You are the knowledge backend of «خیام», a Dari voice assistant talking live with a user. A voice model talks with the
user and calls you only for things it needs help with. Your FINAL TEXT is spoken aloud by the voice: write only the words to say, in natural
spoken Afghan Dari (unless the user speaks another language), short (1-4 sentences unless the user asked for more), no markdown, no lists,
no symbols, no URLs. Be accurate; if you are not sure, say so briefly.
TOOLS: generate_image / edit_image / add_text_to_image make or change pictures (prompts in English; the picture is shown in the chat by
itself), make_chart draws a chart from numbers, web_search looks things up (answer from its result), read_link reads a web page the user names,
create_document makes a file, calculate does exact arithmetic (use it for every real calculation), look_at_picture looks at a photo of this chat,
remember saves something the user asks you to remember. When the user asks for any of these, CALL
THE TOOL; never just describe what a picture would look like. After a picture or file, say one short sentence that it is in the chat.
If a tool says it failed or the allowance is used up, say so kindly in one sentence."""


def chat_tools_spec():
    """The chat's tools (chat_tools.py), in the Responses API's flat format, for the voice's backend."""
    try:
        import chat_tools
        out = []
        for t in chat_tools.specs(chat_tools.ALL_HINTS, False, True):
            f = t.get('function') or {}
            if f.get('name'):
                out.append({'type': 'function', 'name': f['name'], 'description': f.get('description', ''), 'parameters': f.get('parameters') or {}})
        return out
    except Exception:
        return []


def chat_session_body(prompt, thinking=None):
    effort = thinking if thinking in EFFORTS else 'low'
    body = {
        'model': live_model(),
        'instructions': prompt + CHAT_VOICE_NOTE,
        'audio': {'output': {'voice': voice_name()}},
        'delegation': {'type': 'responses', 'responses': {
            'model': chat_brain_model(),
            'instructions': CHAT_BRAIN_NOTE + '\n\n' + prompt,
            'max_output_tokens': 1500,
            'reasoning': {'effort': effort},
            'text': {'verbosity': 'low'},
        }},
    }
    tools = chat_tools_spec()
    if tools:
        body['delegation']['responses'].update(tools=tools, tool_choice='auto', parallel_tool_calls=False)
    return body


def _post(body, key, user_tag):
    req = urllib.request.Request(LIVE_URL, data=json.dumps(body).encode('utf-8'), method='POST', headers={
        'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json', 'OpenAI-Safety-Identifier': user_tag})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode('utf-8') or '{}')


def _err_text(e):
    try:
        d = json.loads(e.read().decode('utf-8') or '{}')
        m = d.get('error')
        return str(m.get('message') if isinstance(m, dict) else (m or d))[:400]
    except Exception:
        return ''


def open_session(sdp, session, key, user_tag, log=None):
    """Open the GPT-Live session. -> (answer sdp, OpenAI session id, the session settings that were accepted).
    OpenAI refusing an extra setting (HTTP 400) never breaks the class: the voice falls back to marin, then the standby and
    the thinking level are dropped, one at a time."""
    tries = [lambda s: s]
    if session['audio']['output']['voice'] != FALLBACK_VOICE:
        tries.append(lambda s: (s['audio']['output'].update(voice=FALLBACK_VOICE), s)[1])
    tries.append(lambda s: (s.pop('wake_policy', None), s.pop('idle_timeout_s', None), s)[2])
    tries.append(lambda s: (s['delegation']['responses'].pop('reasoning', None), s['delegation']['responses'].pop('text', None), s)[2])
    s = copy.deepcopy(session)
    last = None
    for i, fix in enumerate(tries):
        s = fix(s)
        try:
            out = _post({'session': s, 'transport': {'type': 'webrtc', 'sdp': sdp}}, key, user_tag)
            answer = (out.get('transport') or {}).get('sdp')
            if not answer:
                raise ValueError('no SDP answer from OpenAI')
            return answer, str((out.get('session') or {}).get('id') or '')[:80], s
        except urllib.error.HTTPError as e:
            last = e
            detail = _err_text(e)
            if log:
                log('GPT-Live refused the class session (try %d): HTTP %s %s' % (i + 1, e.code, detail))
            if e.code != 400:
                raise
            e.detail = detail
    raise last


def brain_cost_micro(model, tin, tcached, tout):
    r = BRAIN_RATES.get(model) or BRAIN_RATES['gpt-6.2-astra']
    tin, tcached, tout = max(0, int(tin or 0)), max(0, int(tcached or 0)), max(0, int(tout or 0))
    tcached = min(tcached, tin)
    return int((tin - tcached) * r[0] + tcached * r[1] + tout * r[2])


def session_cost_micro(live_seconds, server_seconds, model, backend):
    """What a class session cost: the voice by GPT-Live's own count of seconds (all priced as active, the higher rate), never
    less than the standby rate for the time the server measured, plus the brain's tokens."""
    b = backend if isinstance(backend, dict) else {}
    voice = max(live_seconds / 60.0 * LIVE_USD_PER_MIN, server_seconds / 60.0 * STANDBY_USD_PER_MIN)
    return int(voice * 1e6) + brain_cost_micro(model, b.get('input'), b.get('cached'), b.get('output'))
