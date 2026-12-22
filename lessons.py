"""Ready lessons: /lessons, /lessons/<slug>, /practice. Free, open to everyone, no AI call while watching.

- The lessons are files (static/lessons/*.json, made and checked by tools/make_lessons.py) and play on the real board in the browser.
- The teacher's voice for a scene is made ONCE (about $0.003), kept in the database and served from there for ever. Only the fixed text of
  our own lessons can be spoken, so the whole cost is bounded: all lessons together are well under one dollar.
- For a signed-in student the result goes into the tutor's memory of them (what is strong, what is weak), so the live teacher knows.
"""
import hashlib
import json
import os
import tempfile
import threading
import time
from datetime import datetime
from io import BytesIO

from flask import Response, abort, jsonify, render_template, request, send_file
from sqlalchemy import text

import metering

DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'static', 'lessons')
PROFILE_SUBJECT = {'math': 'math', 'english': 'english'}          # the rest are "science" in the tutor's memory
VOICE_STYLE = ('You are a warm, patient male teacher in Kabul giving a lesson to one student. Read the text exactly as written in clear, natural Afghan Dari '
               '(Kabul pronunciation, not Iranian), at a calm teaching pace, with small pauses between sentences. Say English words in English. No extra words.')


def _load():
    with open(os.path.join(DIR, 'index.json'), encoding='utf-8') as f:
        index = json.load(f)
    full = {}
    for m in index:
        with open(os.path.join(DIR, m['slug'] + '.json'), encoding='utf-8') as f:
            full[m['slug']] = json.load(f)
    return index, full


INDEX, LESSONS = _load()
SUBJECTS = []
for _m in INDEX:
    if (_m['subject'], _m['subject_fa']) not in SUBJECTS:
        SUBJECTS.append((_m['subject'], _m['subject_fa']))


def voice_on():
    return os.getenv('LESSON_VOICE', 'on').lower() not in ('off', '0', 'false', 'no') and bool(os.getenv('OPENAI_API_KEY'))


def voice_model():
    return os.getenv('LESSON_TTS_MODEL') or os.getenv('TTS_MODEL', 'gpt-4o-mini-tts')


def voice_name():
    return os.getenv('LESSON_VOICE_NAME') or os.getenv('KHAYYAM_VOICE', 'cedar')


def voice_key(say):
    """Changes when the text, the voice or the model changes: then (and only then) a new recording is made."""
    return hashlib.sha256('\n'.join((voice_model(), voice_name(), VOICE_STYLE, say)).encode()).hexdigest()[:32]


def register(app, *, db, limiter, admin_required, current_user, openai_client, site_url):
    ready, making, state = {'ok': False}, threading.Lock(), {'fail_until': 0.0, 'job': False}

    def storage():
        if ready['ok']:
            return
        blob = 'BYTEA' if db.engine.dialect.name == 'postgresql' else 'BLOB'
        for attempt in (1, 2):                                   # two server processes may create the tables in the same moment: try once more
            try:
                with db.engine.begin() as c:
                    c.execute(text('CREATE TABLE IF NOT EXISTS lesson_voice (id VARCHAR(32) PRIMARY KEY, slug VARCHAR(60) NOT NULL, scene INTEGER NOT NULL, '
                                   'data %s NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)' % blob))
                    c.execute(text('CREATE TABLE IF NOT EXISTS lesson_stats (day VARCHAR(10) NOT NULL, slug VARCHAR(60) NOT NULL, kind VARCHAR(10) NOT NULL, '
                                   'n INTEGER NOT NULL DEFAULT 0, score INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, slug, kind))'))
                break
            except Exception:
                if attempt == 2:
                    raise
        ready['ok'] = True

    disk = os.path.join(tempfile.gettempdir(), 'khayyam-lesson-voice')

    def recorded(key):
        """From a copy on this server's own disk, else from the database (read once per start, so replays cost the database nothing)."""
        path = os.path.join(disk, key + '.mp3')
        try:
            with open(path, 'rb') as f:
                return f.read()
        except OSError:
            pass
        row = db.session.execute(text('SELECT data FROM lesson_voice WHERE id=:i'), {'i': key}).first()
        if not row:
            return None
        data = bytes(row[0])
        try:
            os.makedirs(disk, exist_ok=True)
            tmp = '%s.%d.%d' % (path, os.getpid(), threading.get_ident())
            with open(tmp, 'wb') as f:
                f.write(data)
            os.replace(tmp, path)
        except OSError:
            pass
        return data

    def record(slug, i):
        """The recording of one scene: from the database, or made now. None when it cannot be made (the page then goes on without sound)."""
        say = LESSONS[slug]['scenes'][i]['say']
        key = voice_key(say)
        storage()
        data = recorded(key)
        if data or not voice_on() or time.time() < state['fail_until']:
            return data
        db.session.rollback()                                    # do not hold a database connection while waiting
        if not making.acquire(timeout=8):
            return None
        try:
            data = recorded(key)
            if data:
                return data
            if time.time() < state['fail_until'] or metering.breaker_open(db):      # the one before us in the queue has just failed, or the day's limit is reached
                return None
            db.session.rollback()
            data = openai_client.audio.speech.create(model=voice_model(), voice=voice_name(), input=say, instructions=VOICE_STYLE,
                                                     response_format='mp3', timeout=40).read()
            if not data or len(data) < 500:
                raise RuntimeError('empty speech')
            db.session.execute(text('INSERT INTO lesson_voice (id, slug, scene, data) VALUES (:i, :s, :n, :d) ON CONFLICT (id) DO NOTHING'),
                               {'i': key, 's': slug, 'n': i, 'd': data})
            db.session.commit()
            try:
                secs = max(3, len(say) // 11)
                metering.record_voice_usage(db, ('lv' + key)[:36], 0, metering.utc_now().strftime('%Y-%m-%d'), 'listen', voice_model(), seconds=secs,
                                            mode='lesson', micro=int(secs / 60.0 * float(os.getenv('PRICE_TTS_PER_MIN', metering.TTS_PER_MIN)) * 1e6))
            except Exception:
                db.session.rollback()
                app.logger.exception('lesson voice cost not recorded')
            return data
        except Exception:
            db.session.rollback()
            state['fail_until'] = time.time() + 300              # the provider is down or has no credit: do not ask again for five minutes
            app.logger.exception('lesson voice could not be made')
            return None
        finally:
            making.release()

    def public(slug):
        L = LESSONS[slug]
        return dict({k: L[k] for k in ('slug', 'title', 'auto', 'digits', 'scenes', 'quiz', 'ask', 'subject')},
                    voice=[voice_key(s['say'])[:10] for s in L['scenes']] if voice_on() else [])

    app.add_template_filter(lambda v: str(v).translate(str.maketrans('0123456789', '۰۱۲۳۴۵۶۷۸۹')), 'fa')

    @app.route('/lessons')
    def lessons_page():
        return render_template('lessons.html', lessons=INDEX, subjects=SUBJECTS)

    @app.route('/lessons/<slug>')
    def lesson_page(slug):
        if slug not in LESSONS:
            abort(404)
        i = next(k for k, m in enumerate(INDEX) if m['slug'] == slug)
        same = [m for m in INDEX if m['subject'] == INDEX[i]['subject'] and m['slug'] != slug]
        rest = [m for m in INDEX[i + 1:] + INDEX[:i] if m not in same]
        return render_template('lesson.html', m=INDEX[i], lesson=LESSONS[slug], data=public(slug), more=(same + rest)[:3])

    @app.route('/practice')
    def practice_page():
        bank = [dict(q, s=m['subject'], l=m['slug'], t=m['title']) for m in INDEX for q in LESSONS[m['slug']]['quiz']]
        return render_template('practice.html', bank=bank, subjects=SUBJECTS)

    @app.route('/lessons/<slug>/voice/<int:i>.mp3')
    @limiter.limit('120 per minute')
    def lesson_voice(slug, i):
        if slug not in LESSONS or not 0 <= i < len(LESSONS[slug]['scenes']):
            abort(404)
        data = record(slug, i)
        if not data:
            return Response('', 503, headers={'Cache-Control': 'no-store', 'Retry-After': '300'})
        r = send_file(BytesIO(data), mimetype='audio/mpeg', conditional=True, etag=voice_key(LESSONS[slug]['scenes'][i]['say']), max_age=31536000)
        r.headers['Accept-Ranges'] = 'bytes'
        return r

    @app.route('/api/lesson/event', methods=['POST'])
    @limiter.limit('60 per hour')
    def lesson_event():
        """Anonymous counters (how often a lesson is started, finished, its quiz done); for a signed-in student also the tutor's memory."""
        d = request.get_json(silent=True) or {}
        slug, kind = d.get('slug'), d.get('kind')
        if slug not in LESSONS or kind not in ('start', 'finish', 'quiz'):
            return jsonify(ok=False), 400
        total = len(LESSONS[slug]['quiz'])
        try:
            right = max(0, min(total, int(d.get('right') or 0)))
        except (TypeError, ValueError):
            right = 0
        gain = 0
        try:
            storage()
            db.session.execute(text('INSERT INTO lesson_stats (day, slug, kind, n, score) VALUES (:d, :s, :k, 1, :r) '
                                    'ON CONFLICT (day, slug, kind) DO UPDATE SET n = lesson_stats.n + 1, score = lesson_stats.score + :r'),
                               {'d': metering.utc_now().strftime('%Y-%m-%d'), 's': slug, 'k': kind, 'r': right if kind == 'quiz' else 0})
            if kind == 'quiz' and current_user.is_authenticated:
                gain = remember(slug, right, total)
            db.session.commit()
        except Exception:
            db.session.rollback()
            app.logger.exception('lesson event not saved')
            return jsonify(ok=False), 200
        return jsonify(ok=True, xp=gain)

    def remember(slug, right, total):
        import tutor_class as T
        from database import TutorStudent
        row = db.session.get(TutorStudent, current_user.id)
        data = T._jl(row.data, {}) if row else {}
        done = data.setdefault('lessons', {})
        first = slug not in done
        done[slug] = max(int(done.get(slug) or 0), int(round(100.0 * right / max(1, total))))
        title, good = LESSONS[slug]['title'], right * 10 >= total * 7
        sub = PROFILE_SUBJECT.get(LESSONS[slug]['subject'], 'science')
        entry = {'level': '', 'strong': [title] if good else [], 'weak': [] if good else [title], 'style': []}
        cur = (data.get('subjects') or {}).get(sub) or {}
        for k in ('strong', 'weak'):                             # the newest result replaces the older one about the same lesson
            if isinstance(cur.get(k), list):
                cur[k] = [x for x in cur[k] if x != title]
        T.merge_profile(data, sub, entry)
        gain = T.xp_add(data, right * T.XP_PER_RIGHT, datetime.utcnow().date().isoformat()) if first else 0
        out = json.dumps(data, ensure_ascii=False)
        if len(out) > 16000:
            return 0
        if row:
            row.data, row.updated_at = out, datetime.utcnow()
        else:
            db.session.add(TutorStudent(user_id=current_user.id, data=out, updated_at=datetime.utcnow()))
        return gain

    @app.route('/api/lesson/done')
    def lesson_done():
        """Which ready lessons this student has finished (best score), so the marks follow them to another phone."""
        if not current_user.is_authenticated:
            return jsonify(done={})
        import tutor_class as T
        from database import TutorStudent
        row = db.session.get(TutorStudent, current_user.id)
        return jsonify(done=(T._jl(row.data, {}) if row else {}).get('lessons') or {})

    @app.route('/api/admin/lessons', methods=['GET', 'POST'])
    @admin_required
    def admin_lessons():
        """GET: the counters and how many recordings exist. POST: make the missing recordings now, in the background."""
        storage()
        want = {voice_key(s['say']): (slug, i) for slug, L in LESSONS.items() for i, s in enumerate(L['scenes'])}

        def missing():
            have = {r[0] for r in db.session.execute(text('SELECT id FROM lesson_voice')).all()}
            return [v for k, v in want.items() if k not in have]
        todo = missing()
        if request.method == 'POST' and todo and not state['job'] and voice_on():
            state.update(job=True, fail_until=0.0)

            def work():
                with app.app_context():
                    try:
                        for slug, i in todo:
                            if not record(slug, i):
                                break
                    finally:
                        state['job'] = False
                        db.session.remove()
            threading.Thread(target=work, daemon=True).start()
        rows = db.session.execute(text('SELECT slug, kind, SUM(n), SUM(score) FROM lesson_stats GROUP BY slug, kind')).all()
        stats = {}
        for slug, kind, n, score in rows:
            stats.setdefault(slug, {})[kind] = int(n or 0)
            if kind == 'quiz' and n and slug in LESSONS:
                stats[slug]['pct'] = int(round(100.0 * int(score or 0) / (int(n) * len(LESSONS[slug]['quiz']))))
        return jsonify(voices=len(want) - len(todo), voices_total=len(want), working=state['job'], voice_on=voice_on(),
                       lessons=[dict(slug=m['slug'], title=m['title'], **stats.get(m['slug'], {})) for m in INDEX])
