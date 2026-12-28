"""The free class as a small website of its own, for testing from any phone or computer.

    gunicorn free_site:app --workers 1 --threads 8 --timeout 120

It has no accounts and does not know the database, the users or the paid keys of the real site. Whoever has the access code can use it.
Settings: FREE_SITE_CODE (the access code, 8 characters or more), SECRET_KEY, and the keys described in free_class.py.
Its counters live in a temporary file and start again with every restart; the free plans at Google and Azure are the real limit.
"""
import functools
import hmac
import os
import secrets
import tempfile
from datetime import timedelta

from flask import Flask, jsonify, redirect, render_template, request, session
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from flask_sqlalchemy import SQLAlchemy
from flask_wtf.csrf import CSRFError, CSRFProtect

import free_class

app = Flask(__name__)
app.config.update(SECRET_KEY=os.getenv('SECRET_KEY') or secrets.token_hex(32),
                  SQLALCHEMY_DATABASE_URI='sqlite:///' + os.path.join(tempfile.mkdtemp(), 'free.db').replace('\\', '/'),
                  SESSION_COOKIE_SECURE=os.getenv('COOKIE_SECURE', 'true').lower() != 'false', SESSION_COOKIE_SAMESITE='Lax',
                  PERMANENT_SESSION_LIFETIME=timedelta(days=14), WTF_CSRF_TIME_LIMIT=None, MAX_CONTENT_LENGTH=1024 * 1024)          # a spoken question of 20 s is 640 KB
db = SQLAlchemy(app)
CSRFProtect(app)
limiter = Limiter(key_func=lambda: session.get('sid') or get_remote_address(), app=app, storage_uri='memory://')


class _Visitor:
    @property
    def id(self):
        return session.get('sid')


def code_required(f):
    @functools.wraps(f)
    def inner(*a, **k):
        if session.get('sid'):
            return f(*a, **k)
        return (jsonify(error='code'), 401) if request.path.startswith('/api/') else redirect('/')
    return inner


@app.context_processor
def _names():
    return {'public_url': request.url_root.rstrip('/'), 'standalone': True}


@app.after_request
def _headers(r):
    r.headers.setdefault('X-Content-Type-Options', 'nosniff')
    r.headers.setdefault('X-Frame-Options', 'DENY')
    r.headers.setdefault('Referrer-Policy', 'same-origin')
    r.headers.setdefault('Permissions-Policy', 'microphone=(self), camera=(), geolocation=(), payment=()')
    r.headers.setdefault('X-Robots-Tag', 'noindex')
    return r


@app.route('/', methods=['GET', 'POST'])
@limiter.limit('30 per minute', methods=['POST'], key_func=lambda: 'code')          # everyone together: guessing the code is hopeless
def door():
    want, bad = (os.getenv('FREE_SITE_CODE') or '').strip(), False
    if request.method == 'POST' and len(want) >= 8:
        if hmac.compare_digest((request.form.get('code') or '').strip().encode(), want.encode()):
            session.clear()
            session.permanent = True
            session['sid'] = secrets.token_hex(8)
            return redirect('/free')
        bad = True
    elif session.get('sid'):
        return redirect('/free')
    return render_template('free_door.html', closed=len(want) < 8, bad=bad)


@app.errorhandler(CSRFError)
def old_page(e):
    """The page is older than the last restart, or the browser keeps no cookies: a fresh code page, never the raw error. Nothing is let through."""
    if request.path.startswith('/api/'):
        return (jsonify(error='csrf'), 400) if session.get('sid') else (jsonify(error='code'), 401)
    return render_template('free_door.html', closed=len((os.getenv('FREE_SITE_CODE') or '').strip()) < 8, bad=False, old=True), 400


@app.route('/healthz')
def healthz():
    return 'ok'


free_class.register(app, db=db, limiter=limiter, login_required=code_required, current_user=_Visitor())
