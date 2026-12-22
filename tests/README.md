Checks to run before every push. Nothing here calls a real AI provider.

    python tests/test_limits.py          spending limits, sign-in, pages
    python tests/test_lessons.py         ready lessons: voice cache, limits, points, caching
    python tests/serve.py                a test site on port 8765 (a@t.t / password1, admin b@t.t); start it again before each browser test
    python tests/browser_lessons.py wide|phone
    python tests/browser_visitor.py wide|phone
