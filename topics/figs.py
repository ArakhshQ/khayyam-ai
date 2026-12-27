"""Drawings made of numbers: each returns {'w', 'h', 'art': [parts]} for the board operation «fig». Parts, in page units from the top left corner:
  ['p', [[x, y], ..], colour]  a line      ['a', [[x, y], ..], colour]  with an arrow head      ['t', x, y, text, colour, size]  words around that point"""
import math
import re

SAFE = {k: getattr(math, k) for k in 'sin cos tan sqrt exp log pi'.split()}


def _fa(n):
    s = ('%g' % n).replace('-', '−')
    return s.translate(str.maketrans('0123456789.', '۰۱۲۳۴۵۶۷۸۹٫'))


def _circ(x, y, r, c='white', a=0, b=360, ry=None):
    n = max(10, int(r * abs(b - a) / 360 * 1.2) + 8)
    return ['p', [[round(x + r * math.cos(math.radians(a + (b - a) * i / n)), 1), round(y + (ry or r) * math.sin(math.radians(a + (b - a) * i / n)), 1)] for i in range(n + 1)], c]


def _func(f):
    if not re.fullmatch(r'(?:sin|cos|tan|sqrt|exp|log|pi|x|\d{1,4}(?:\.\d+)?|[-+*/() ])+', f) or '***' in f or re.search(r'\*\*\s*\(?\s*(?:\d{2,}|.*\*\*)', f):
        raise ValueError('not a plain function of x: ' + f)          # these files may be written by others: nothing but arithmetic
    return lambda x: eval(f, {'__builtins__': {}}, dict(SAFE, x=x))


def _hatch(poly, c, gap=9, ang=-50, w=1.1):
    """Shading: one thin line to and fro inside a shape"""
    co, si, out = math.cos(math.radians(ang)), math.sin(math.radians(ang)), []
    o = [-x * si + y * co for x, y in poly]
    v = min(o) + gap * .6
    while v < max(o):
        t = sorted((poly[i][0] + (poly[(i + 1) % len(poly)][0] - poly[i][0]) * k) * co + (poly[i][1] + (poly[(i + 1) % len(poly)][1] - poly[i][1]) * k) * si
                   for i in range(len(poly)) for a, b in [(o[i] - v, o[(i + 1) % len(poly)] - v)] if (a < 0) != (b < 0) for k in [a / (a - b)])
        for a, b in zip(t[::2], t[1::2]):
            if b - a > 5:
                out.append(['p', [[round(q * co - v * si, 1), round(q * si + v * co, 1)] for q in (a + 2, b - 2)], c, w])
        v += gap
    return out


def plot(rng, *what):
    """plot -4,4,-2,8 x*x-1 dot:2,3,A area:x*x@1,3 tan:x*x@1      a graph with its axes; a second function gets another colour;
    xy:V,I  the names of the axes"""
    x0, x1, y0, y1 = map(float, rng.split(','))
    w, h = 340, 270
    X, Y = lambda x: round((x - x0) / (x1 - x0) * w, 1), lambda y: round(h - (y - y0) / (y1 - y0) * h, 1)
    ax, ay = min(max(0, y0), y1), min(max(0, x0), x1)
    art = [['a', [[0, Y(ax)], [w, Y(ax)]], 'white'], ['a', [[X(ay), h], [X(ay), 0]], 'white'], ['t', w - 6, Y(ax) + 16, 'x', 'white', 19], ['t', X(ay) + 16, 8, 'y', 'white', 19]]
    for (lo, hi, f) in ((x0, x1, lambda v: [[X(v), Y(ax) - 4], [X(v), Y(ax) + 4]]), (y0, y1, lambda v: [[X(ay) - 4, Y(v)], [X(ay) + 4, Y(v)]])):
        step = next(s for s in (.5, 1, 2, 5, 10, 20, 50, 90, 100, 200, 500, 1000) if (hi - lo) / s <= 9)
        v = math.ceil(lo / step) * step
        while v < hi - step * .4:
            if abs(v) > 1e-9:
                art.append(['p', f(v), 'white'])
                q = f(v)
                art.append(['t', q[0][0], q[1][1] + 12, _fa(v), 'white', 16] if lo is x0 and hi is x1 and f(v)[0][0] == f(v)[1][0] else ['t', q[0][0] - 10, q[0][1], _fa(v), 'white', 16])
            v += step
    for t in [t for t in what if t.startswith('xy:')]:
        art[2][3], art[3][3] = t[3:].split(',')
    what = [t for t in what if not t.startswith('xy:')]
    col = iter(('yellow', 'green', 'pink', 'blue'))
    for t in what:
        if t.startswith('dot:'):
            a = t[4:].split(',')
            x, y = X(float(a[0])), Y(float(a[1]))
            art += [_circ(x, y, 3, 'orange'), _circ(x, y, 1.5, 'orange')] + ([['t', x + 16, y - 13, a[2], 'orange', 18]] if len(a) > 2 else [])
        elif t.startswith('area:') or t.startswith('tan:'):             # area:x*x@1,3 the surface under it;  tan:x*x@1 the tangent there
            f, at = t.split(':', 1)[1].split('@')
            g = _func(f)
            if t[0] == 'a':
                lo, hi = map(float, at.split(','))
                art += _hatch([[X(lo), Y(0)]] + [[X(lo + (hi - lo) * i / 30), Y(min(y1, max(y0, g(lo + (hi - lo) * i / 30))))] for i in range(31)] + [[X(hi), Y(0)]], 'blue') + [['p', [[X(v), Y(0)], [X(v), Y(g(v))]], 'blue'] for v in (lo, hi)]
            else:
                v = float(at)
                m, run = (g(v + 1e-4) - g(v - 1e-4)) / 2e-4, [x0 + (x1 - x0) * i / 60 for i in range(61)]
                run = [[X(x), Y(g(v) + m * (x - v))] for x in run if y0 <= g(v) + m * (x - v) <= y1]
                art += [['p', [run[0], run[-1]], 'pink'], _circ(X(v), Y(g(v)), 3, 'orange')]
        elif t.startswith('up:'):
            a = [float(v) for v in t[3:].split(',')]
            art.append(['p', [[X(a[0]), Y(a[1])], [X(a[0]), Y(a[2])]], 'pink'])
        else:
            c, run = next(col), []
            f, lo, hi = (t.split('@') + [None])[0], x0, x1
            if '@' in t:
                lo, hi = map(float, t.split('@')[1].split(','))
            g = _func(f)
            for i in range(91):
                x = lo + (hi - lo) * i / 90
                try:
                    y = g(x)
                except (ZeroDivisionError, ValueError):
                    y = 1e9
                if y0 <= y <= y1:
                    run.append([X(x), Y(y)])
                elif run:
                    art.append(['p', run, c])
                    run = []
            if len(run) > 1:
                art.append(['p', run, c])
    return dict(w=w, h=h + 20, art=[a for a in art if a[0] == 't' or len(a[1]) > 1])


def tri(a='a', b='b', c='c', kind='right', A='', B=''):
    """A triangle: right angle at the lower left; a = height, b = base, c = the long side; A, B: angles at the right and at the top"""
    w, h = 260, 180
    p = [[30, h - 24], [w - 20, h - 24], [30, 14]] if kind == 'right' else [[20, h - 24], [w - 20, h - 24], [w * .4, 14]]
    art = [['p', p + [p[0]], 'white'], ['t', 12 if kind == 'right' else 48, 80, a, 'red', 22], ['t', 125, h - 8, b, 'blue', 22], ['t', 156 if kind == 'right' else 190, 62, c, 'yellow', 22]]
    if kind == 'right':
        art.append(['p', [[30, h - 42], [48, h - 42], [48, h - 24]], 'white'])
    if A:
        art += [_circ(p[1][0], p[1][1], 34, 'green', 180, 215 if kind == 'right' else 222), ['t', p[1][0] - 52, p[1][1] - 12, A, 'green', 20]]
    if B:
        art += [_circ(p[2][0], p[2][1], 26, 'green', 45, 90), ['t', p[2][0] + 18, p[2][1] + 42, B, 'green', 20]]
    return dict(w=w, h=h + 6, art=art)


def atom(core, *shells):
    """atom Na 2 8 1"""
    R = 34 + 26 * len(shells)
    art = [_circ(R, R, 19, 'red'), ['t', R, R, core, 'yellow', 19]]
    for i, n in enumerate(shells):
        r = 34 + 26 * i + 8
        art.append(_circ(R, R, r, 'white'))
        for k in range(int(n)):
            t = 2 * math.pi * k / int(n) - math.pi / 2 + i * .35
            art.append(_circ(R + r * math.cos(t), R + r * math.sin(t), 4, 'blue'))
    return dict(w=2 * R, h=2 * R, art=art)


def bond(a, b, n='1', la='', lb=''):
    """bond H Cl 1 δ+ δ-      two atoms that share n pairs"""
    art = [_circ(62, 60, 52, 'blue'), _circ(148, 60, 52, 'green'), ['t', 40, 60, a, 'yellow', 24], ['t', 170, 60, b, 'yellow', 24]]
    for i in range(int(n)):
        y = 60 + (i - (int(n) - 1) / 2) * 16
        art += [_circ(99, y, 3.4, 'orange'), _circ(111, y, 3.4, 'orange')]
    for x, s in ((40, la), (170, lb)):
        if s:
            art.append(['t', x, 124, s, 'red', 20])
    return dict(w=212, h=136 if la or lb else 116, art=art)


def bars(*pairs):
    """bars علی:4 زهرا:7"""
    v = [(p.split(':')[0], float(p.split(':')[1])) for p in pairs]
    top, w = max(x for _n, x in v), 40 + 58 * len(v)
    art = [['p', [[20, 0], [20, 190], [w, 190]], 'white']]
    for i, (n, x) in enumerate(v):
        a, y = 36 + 58 * i, 190 - 160 * x / top
        art += [['p', [[a, 190], [a, y], [a + 36, y], [a + 36, 190]], ('yellow', 'blue', 'green', 'pink', 'orange')[i % 5]], ['t', a + 18, 204, n, 'white', 17], ['t', a + 18, y - 13, _fa(x), 'white', 16]]
    return dict(w=w, h=218, art=art)


def _lamp(x, y):
    d = 11
    return [_circ(x, y, 16, 'yellow'), ['p', [[x - d, y - d], [x + d, y + d]], 'yellow'], ['p', [[x + d, y - d], [x - d, y + d]], 'yellow']]


def circuit(kind='one'):
    """one | series | parallel | open"""
    w, h = 300, 190
    art = [['p', [[20, 80], [20, 20]], 'white'], ['p', [[20, 110], [20, 170], [w - 20, 170]], 'white'], ['p', [[4, 80], [36, 80]], 'red'], ['p', [[11, 94], [29, 94]], 'red'],
           ['p', [[4, 104], [36, 104]], 'red'], ['t', 54, 92, 'بطری', 'red', 17], ['p', [[20, 170], [20, 112]], 'white']]
    if kind == 'series':
        art += [['p', [[20, 20], [94, 20]], 'white'], ['p', [[126, 20], [194, 20]], 'white'], ['p', [[226, 20], [w - 20, 20], [w - 20, 170]], 'white']] + _lamp(110, 20) + _lamp(210, 20)
    elif kind == 'parallel':
        art += [['p', [[20, 20], [w - 20, 20], [w - 20, 79]], 'white'], ['p', [[w - 20, 111], [w - 20, 170]], 'white'], ['p', [[180, 20], [180, 79]], 'white'], ['p', [[180, 111], [180, 170]], 'white']] + _lamp(180, 95) + _lamp(w - 20, 95)
    else:
        art += [['p', [[20, 20], [120, 20], [152, 2]] if kind == 'open' else [[20, 20], [w - 20, 20]], 'white'], ['p', [[158, 20], [w - 20, 20]], 'white'], ['p', [[w - 20, 20], [w - 20, 79]], 'white'], ['p', [[w - 20, 111], [w - 20, 170]], 'white']] + _lamp(w - 20, 95)
        if kind != 'open':
            art.append(['a', [[110, 38], [190, 38]], 'blue'])
    return dict(w=w + 4, h=h - 8, art=art)


def wave(kind='plain'):
    """plain (with its names) | fast"""
    n = 5 if kind == 'fast' else 2.5
    art = [['a', [[0, 80], [360, 80]], 'white'], ['p', [[i * 3, round(80 - 50 * math.sin(i * 3 / 340 * n * 2 * math.pi), 1)] for i in range(114)], 'yellow']]
    if kind == 'plain':
        art += [['a', [[34, 80], [34, 33]], 'red'], ['t', 52, 60, 'A', 'red', 20], ['a', [[102, 146], [36, 146]], 'blue'], ['a', [[102, 146], [170, 146]], 'blue'], ['t', 102, 162, 'λ', 'blue', 22]]
    return dict(w=364, h=176 if kind == 'plain' else 140, art=art)


def shape(kind, *l):
    """rect w h | circle r | angle deg | cubes n"""
    if kind == 'rect':
        return dict(w=250, h=160, art=[['p', [[30, 10], [230, 10], [230, 120], [30, 120], [30, 10]], 'white'], ['t', 130, 138, l[0], 'blue', 22], ['t', 13, 65, l[1], 'red', 22]])
    if kind == 'circle':
        return dict(w=180, h=180, art=[_circ(90, 90, 80, 'white'), _circ(90, 90, 2, 'orange'), ['p', [[90, 90], [168, 90]], 'red'], ['t', 128, 76, l[0], 'red', 22]])
    t = math.radians(float(l[0]))
    return dict(w=230, h=150, art=[['a', [[40, 125], [215, 125]], 'white'], ['a', [[40, 125], [40 + 130 * math.cos(t), 125 - 118 * math.sin(t)]], 'yellow'], _circ(40, 125, 40, 'green', -float(l[0]), 0), ['t', 100, 100, _fa(float(l[0])) + '°', 'green', 20]])


def unit(deg='35'):
    """The unit circle with one angle"""
    t, R, o = math.radians(float(deg)), 105, 125
    x, y = o + R * math.cos(t), o - R * math.sin(t)
    return dict(w=258, h=250, art=[_circ(o, o, R, 'white'), ['a', [[4, o], [250, o]], 'white'], ['a', [[o, 246], [o, 4]], 'white'], ['p', [[o, o], [x, y]], 'yellow'], ['p', [[x, y], [x, o]], 'red'], ['p', [[o, o + 2], [x, o + 2]], 'blue'],
                                     ['t', x - 21, (y + o) / 2 + 6, 'sin', 'red', 18], ['t', (o + x) / 2, o + 16, 'cos', 'blue', 18], _circ(o, o, 24, 'green', -float(deg), 0), ['t', o + 36, o - 11, 'θ', 'green', 17]])


def dna():
    art = [['p', [[60 + 40 * math.sin(i / 9), 4 + i * 4] for i in range(60)], 'blue'], ['p', [[60 - 40 * math.sin(i / 9), 4 + i * 4] for i in range(60)], 'red']]
    for i in range(3, 60, 5):
        d = 40 * math.sin(i / 9)
        if abs(d) > 12:
            art.append(['p', [[60 - d * .85, 4 + i * 4], [60 + d * .85, 4 + i * 4]], ('yellow', 'green')[i % 2]])
    return dict(w=120, h=246, art=art)


def balance(l, r):
    """A pair of scales in balance: what lies left and right"""
    return dict(w=330, h=170, art=[['p', [[150, 160], [180, 160], [165, 40], [150, 160]], 'orange'], ['p', [[45, 40], [285, 40]], 'white'], ['p', [[45, 40], [12, 104], [90, 104], [45, 40]], 'white'], ['p', [[285, 40], [245, 104], [322, 104], [285, 40]], 'white'],
                                     ['t', 50, 122, l, 'yellow', 23], ['t', 284, 122, r, 'yellow', 23]])


def scale(lo, hi, *marks):
    """A line with marks: scale 0 14 7:خنثی"""
    lo, hi, w = float(lo), float(hi), 390
    X = lambda v: 14 + (v - lo) / (hi - lo) * (w - 28)
    art = [['p', [[8, 40], [w - 8, 40]], 'white']]
    for m in marks:
        v, _, t = m.partition(':')
        art += [['p', [[X(float(v)), 32], [X(float(v)), 48]], 'orange'], ['t', X(float(v)), 18, _fa(float(v)), 'yellow', 18], ['t', X(float(v)), 64, t, 'white', 17]]
    return dict(w=w, h=80, art=[a for a in art if a[0] != 't' or a[3]])


def draw(name, args):
    """The one door for written topics: only the public figures, by name"""
    f = globals().get(name)
    if name.startswith('_') or name == 'draw' or getattr(f, '__module__', '') not in (__name__, 'topics.figs_more', 'topics.figs_live') or not callable(f):
        raise ValueError('there is no figure «%s»' % name)
    r = f(*args)
    if r['w'] > 520 or r['h'] > 430:
        raise ValueError('figure too large')
    return r


from .figs_more import *  # noqa: E402,F401,F403
from .figs_live import *  # noqa: E402,F401,F403
