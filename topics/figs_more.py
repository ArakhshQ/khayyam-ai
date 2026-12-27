"""More drawings made of numbers (see figs.py): solids seen from any side, statistics, forces, light, fields, molecules, life."""
import math

from . import figs as F

C5 = ('yellow', 'blue', 'green', 'pink', 'orange', 'red')
ZERO = str.maketrans('۰۱۲۳۴۵۶۷۸۹٫−', '0123456789.-')


def _num(s):
    s = str(s).translate(ZERO)
    if '/' in s:
        a, b = s.split('/')
        return float(a) / float(b)
    return float(s)


def _p(pts, c='white', w=None):
    return ['p', [[round(x, 1), round(y, 1)] for x, y in pts], c] + ([w] if w else [])


def _a(x0, y0, x1, y1, c='white', w=None):
    return ['a', [[round(x0, 1), round(y0, 1)], [round(x1, 1), round(y1, 1)]], c] + ([w] if w else [])


def _t(x, y, t, c='white', z=19):
    return ['t', round(x, 1), round(y, 1), str(t), c, z]


def _dash(pts, c='white', on=7, off=6, w=1.5):
    out, run, left, pen = [], [pts[0]], on, True
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        d = math.hypot(x1 - x0, y1 - y0)
        at = 0
        while d - at > left:
            at += left
            q = [x0 + (x1 - x0) * at / d, y0 + (y1 - y0) * at / d]
            if pen:
                out.append(_p(run + [q], c, w))
            run, pen = [q], not pen
            left = on if pen else off
        left -= d - at
        run.append([x1, y1])
    if pen and len(run) > 1:
        out.append(_p(run, c, w))
    return out


def _opts(a):
    o = dict(x.split(':', 1) for x in a if ':' in x)
    return [x for x in a if ':' not in x], o


def _box(art, pad=6, grow=()):
    """Move everything so that it starts at the corner"""
    pts = [q for a in art if a[0] != 't' for q in a[1]] + [[a[1] + s * (len(a[3]) * a[5] * .26 + 3), a[2] + s * a[5] * .62] for a in art if a[0] == 't' for s in (-1, 1)]
    x0, y0 = min(p[0] for p in pts) - pad, min(p[1] for p in pts) - pad
    out = [[a[0], round(a[1] - x0, 1), round(a[2] - y0, 1)] + a[3:] if a[0] == 't' else [a[0], [[round(x - x0, 1), round(y - y0, 1)] for x, y in a[1]]] + a[2:] for a in art]
    return dict(w=round(max(p[0] for p in pts) - x0 + pad), h=round(max(p[1] for p in pts) - y0 + pad), art=out)


# ———————————————————————— solids ————————————————————————
def _ngon(n, r, y, off=0.):
    return [(r * math.cos(off + 2 * math.pi * i / n), y, r * math.sin(off + 2 * math.pi * i / n)) for i in range(n)]


def _mesh(kind):
    """-> points, faces (counter-clockwise from outside not needed), smooth faces, named lines {letter: (point, point)}"""
    if kind in ('cube', 'box'):
        a, b, c = (1, 1, 1) if kind == 'cube' else (1.45, .8, .9)
        p = [(x * a, y * b, z * c) for y in (-1, 1) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        f = [(0, 1, 2, 3), (4, 5, 6, 7)] + [(i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4) for i in range(4)]
        return p, f, set(), {'a': (3, 2), 'b': (2, 1), 'c': (3, 7), 'd': (3, 5)}
    if kind.startswith('prism') or kind == 'cylinder':
        n = 48 if kind == 'cylinder' else int(kind[5:] or 3)
        r, h = (.85, 1.15) if n > 8 else (1.05, 1.1)
        p = _ngon(n, r, -h, math.pi / 2) + _ngon(n, r, h, math.pi / 2) + [(0, -h, 0), (0, h, 0)]
        f = [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
        return p, f, set(range(2, n + 2)) if n > 8 else set(), {'r': (2 * n + 1, n + n * 3 // 4), 'h': (2 * n, 2 * n + 1), 'a': (0, 1)}
    n = 48 if kind == 'cone' else int(kind[7:] or 4)                    # pyramid3, pyramid4 .. and the cone
    r, h = (.95, 1.25) if n > 8 else (1.2, 1.15)
    p = _ngon(n, r, -h, math.pi / 2 if n != 4 else math.pi / 4) + [(0, h, 0), (0, -h, 0)]
    return p, [tuple(range(n))] + [(i, (i + 1) % n, n) for i in range(n)], set(range(1, n + 1)) if n > 8 else set(), {'r': (n + 1, n * 3 // 4), 'h': (n + 1, n), 'l': (n, n // 4 if n > 8 else 1), 'a': (0, 1)}


def _chain(edges):
    out = []
    for a, b in edges:
        for c in out:
            if c[-1] == a:
                c.append(b); break
            if c[-1] == b:
                c.append(a); break
            if c[0] == a:
                c.insert(0, b); break
            if c[0] == b:
                c.insert(0, a); break
        else:
            out.append([a, b])
    return out


def solid(kind='cube', *a):
    """solid cube|box|cylinder|cone|sphere|half|prism3|prism6|pyramid3|pyramid4  rx:20 ry:30 rz:0  and names of lines: r:۳ h:۵ l:.. a:.. b:.. c:.. d:..
    rx: how far we look from above, ry: turned around itself, rz: laid on its side. Hidden edges are broken lines."""
    _, o = _opts(a)
    rx, ry, rz = (math.radians(_num(o.pop(k, v))) for k, v in (('rx', 20), ('ry', 28), ('rz', 0)))
    S = 82
    if kind in ('sphere', 'half'):
        R, e, art = 92, max(.12, abs(math.sin(rx))), []
        if kind == 'sphere':
            art += [F._circ(0, 0, R), F._circ(0, 0, R, 'white', 0, 180, R * e)] + _dash(F._circ(0, 0, R, 'white', 180, 360, R * e)[1])
            art += F._hatch([[R * .98 * math.cos(t / 20 * math.pi - .55), R * .98 * math.sin(t / 20 * math.pi - .55)] for t in range(17)] + [[R * .62 * math.cos(t / 20 * math.pi - .55), R * .62 * math.sin(t / 20 * math.pi - .55)] for t in range(16, -1, -1)], 'white')
        else:
            art += [F._circ(0, 0, R, 'white', 0, 180), F._circ(0, 0, R, 'white', 0, 360, R * e)]
        if 'r' in o:
            art += [F._circ(0, 0, 2.5, 'orange'), _p([[0, 0], [R, 0]], 'red'), _t(R * .5, -14, o['r'], 'red', 21)]
        if 'd' in o:
            art += [_p([[-R, 0], [R, 0]], 'red'), _t(0, -14, o['d'], 'red', 21)]
        return _box(art)
    P, faces, smooth, names = _mesh(kind)

    def turn(q):
        x, y, z = q
        x, y = x * math.cos(rz) - y * math.sin(rz), x * math.sin(rz) + y * math.cos(rz)
        x, z = x * math.cos(ry) + z * math.sin(ry), -x * math.sin(ry) + z * math.cos(ry)
        y, z = y * math.cos(rx) - z * math.sin(rx), y * math.sin(rx) + z * math.cos(rx)
        return x, y, z
    Q = [turn(q) for q in P]
    V = [[S * x, -S * y] for x, y, _z in Q]
    see, side = [], {}
    for i, f in enumerate(faces):
        a3, b3, c3 = (Q[f[k]] for k in (0, len(f) // 3 or 1, 2 * len(f) // 3 or 2))
        u, v = [b3[k] - a3[k] for k in range(3)], [c3[k] - a3[k] for k in range(3)]
        nz, m = u[0] * v[1] - u[1] * v[0], [sum(Q[k][j] for k in f) / len(f) for j in range(3)]
        n3 = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], nz)
        see.append((nz if sum(n3[j] * m[j] for j in range(3)) > 0 else -nz) > 1e-9)      # the solid lies around the middle: a face looks away from it
        for k in range(len(f)):
            side.setdefault(tuple(sorted((f[k], f[(k + 1) % len(f)]))), []).append(i)
    full, hid = [], []
    for e, fs in side.items():
        on = [see[i] for i in fs]
        if all(i in smooth for i in fs):
            if on[0] != on[-1]:
                full.append(e)
        else:
            (full if any(on) else hid).append(e)
    art = [_p([V[i] for i in c]) for c in _chain(full)]
    for c in _chain(hid):
        art += _dash([V[i] for i in c])
    dark = max((i for i in range(len(faces)) if see[i] and i not in smooth and len(faces[i]) < 9), key=lambda i: sum(V[k][0] for k in faces[i]) / len(faces[i]), default=None)
    if dark is not None:
        art += F._hatch([V[k] for k in faces[dark]], 'white', 10)
    else:                                                       # a round side: shade its right edge
        vis = sorted((i for i in smooth if see[i]), key=lambda i: -sum(V[k][0] for k in faces[i]) / len(faces[i]))[:7]
        for i in vis[1:]:
            f = faces[i]
            top = V[f[2]] if len(f) == 3 else V[f[3]]
            art.append(_p([V[f[0]], [V[f[0]][0] + (top[0] - V[f[0]][0]) * (.55 + .06 * (i % 5)), V[f[0]][1] + (top[1] - V[f[0]][1]) * (.55 + .06 * (i % 5))]], 'white', 1.1))
    mid = [sum(p[k] for p in V) / len(V) for k in (0, 1)]
    for j, (k, t) in enumerate(o.items()):
        if k not in names:
            raise ValueError('%s has no line «%s», only %s' % (kind, k, ' '.join(names)))
        (x0, y0), (x1, y1) = (V[i] for i in names[k])
        c, d = ('red', 'blue', 'green', 'orange')[j % 4], math.hypot(x1 - x0, y1 - y0) or 1
        nx, ny = -(y1 - y0) / d, (x1 - x0) / d
        s = 1 if ((x0 + x1) / 2 - mid[0]) * nx + ((y0 + y1) / 2 - mid[1]) * ny >= 0 else -1
        if k == 'h' or k == 'r':
            s = 1 if (nx if k == 'h' else -ny) > 0 else -1
        g = 15 + 4.5 * len(t) * abs(nx)
        art += (_dash([[x0, y0], [x1, y1]], c, w=2.2) if k == 'h' else [_p([[x0, y0], [x1, y1]], c)]) + [_t((x0 + x1) / 2 + nx * s * g, (y0 + y1) / 2 + ny * s * g, t, c, 21)]
    return _box(art)


def net(kind='cube'):
    """net cube|box|cylinder      a solid cut open and laid flat"""
    if kind == 'cylinder':
        return _box([_p([[0, 60], [220, 60], [220, 150], [0, 150], [0, 60]]), F._circ(60, 25, 34, 'yellow'), F._circ(60, 185, 34, 'yellow'), _t(110, 105, '2πr × h', 'blue', 20), _t(60, 25, 'πr²', 'yellow', 19), _t(60, 185, 'πr²', 'yellow', 19)])
    a, b, c = (58, 58, 58) if kind == 'cube' else (88, 44, 58)
    art, x = [], 0
    for i, w in enumerate((a, c, a, c)):
        art.append(_p([[x, 0], [x + w, 0], [x + w, b], [x, b], [x, 0]], 'yellow' if i % 2 == 0 else 'blue'))
        x += w
    return _box(art + [_p([[0, 0], [0, -c], [a, -c], [a, 0]], 'green'), _p([[0, b], [0, b + c], [a, b + c], [a, b]], 'green')])


def cubes(a='3', b='2', c='2'):
    """cubes 4 3 2      small cubes: long, deep, high"""
    a, b, c = (int(_num(v)) for v in (a, b, c))
    s = min(44, 230 / (a + b * .5))
    k = s * .5
    W, H = a * s, c * s
    g = [_p([[0, i * s], [W, i * s]]) for i in range(c + 1)] + [_p([[i * s, 0], [i * s, H]]) for i in range(a + 1)]
    g += [_p([[j * k, -j * k * .8], [W + j * k, -j * k * .8]], 'yellow') for j in range(1, b + 1)] + [_p([[i * s, 0], [i * s + b * k, -b * k * .8]], 'yellow') for i in range(a + 1)]
    g += [_p([[W + j * k, -j * k * .8], [W + j * k, H - j * k * .8]], 'blue') for j in range(1, b + 1)] + [_p([[W, i * s], [W + b * k, i * s - b * k * .8]], 'blue') for i in range(1, c + 1)]
    return _box(g + [_t(W / 2, H + 18, F._fa(a), 'white', 20), _t(W + b * k / 2 + 16, H - b * k * .4 + 10, F._fa(b), 'yellow', 20), _t(-16, H / 2, F._fa(c), 'blue', 20)])


# ———————————————————————— numbers and shapes ————————————————————————
def pie(*parts):
    """pie آب:70 خاک:30"""
    v = [(p.split(':')[0], _num(p.split(':')[1])) for p in parts]
    s, a, art = sum(x for _n, x in v), -90, [F._circ(0, 0, 95)]
    for i, (n, x) in enumerate(v):
        b = a + 360 * x / s
        m, c = math.radians((a + b) / 2), C5[i % 6]
        art += [_p([[0, 0], [95 * math.cos(math.radians(b)), 95 * math.sin(math.radians(b))]])]
        art += F._hatch([[0, 0]] + [[93 * math.cos(math.radians(a + (b - a) * k / 24)), 93 * math.sin(math.radians(a + (b - a) * k / 24))] for k in range(25)], c, 9, 20 + 45 * i)
        art += [_t((112 + 4.6 * len(n) * abs(math.cos(m))) * math.cos(m), 114 * math.sin(m) - 9, n, c, 18), _t((112 + 4.6 * len(n) * abs(math.cos(m))) * math.cos(m), 114 * math.sin(m) + 10, F._fa(round(100 * x / s, 1)) + '٪', c, 17)]
        a = b
    return _box(art)


def frac(a='3', b='4', kind='circle'):
    """frac 3 4 [bar]      a parts of b are shaded"""
    a, b = int(_num(a)), int(_num(b))
    if kind == 'bar':
        s = min(60, 330 / b)
        return _box([_p([[i * s, 0], [i * s + s, 0], [i * s + s, 58], [i * s, 58], [i * s, 0]]) for i in range(b)] + [h for i in range(a) for h in F._hatch([[i * s, 0], [i * s + s, 0], [i * s + s, 58], [i * s, 58]], 'yellow', 8)])
    pt = lambda i, r=88: [r * math.cos(2 * math.pi * i / b - math.pi / 2), r * math.sin(2 * math.pi * i / b - math.pi / 2)]
    return _box([F._circ(0, 0, 88)] + [_p([[0, 0], pt(i)]) for i in range(b if b > 1 else 0)] + F._hatch([[0, 0]] + [pt(a * k / 40, 85) for k in range(41)], 'yellow', 8))


def hist(*bins):
    """hist 0:3 10:7 20:5 30:0      beginning of the class : how many (the last one closes the axis)"""
    v = [(_num(p.split(':')[0]), _num(p.split(':')[1])) for p in bins]
    top, w = max(y for _x, y in v), min(56, 330 / len(v))
    art = [_a(0, 180, w * len(v) + 24, 180), _a(0, 180, 0, -14)]
    for i, (x, y) in enumerate(v):
        a = 8 + i * w
        art.append(_t(a, 196, F._fa(x), 'white', 16))
        if y:
            t = 180 - 150 * y / top
            art += [_p([[a, 180], [a, t], [a + w, t], [a + w, 180]], 'yellow'), _t(a + w / 2, t - 12, F._fa(y), 'yellow', 16)] + F._hatch([[a, 180], [a, t], [a + w, t], [a + w, 180]], 'yellow', 10)
    return _box(art)


def _axes(xs, ys, names, w=310, h=210):
    x0, x1, y0, y1 = min(xs + [0]), max(xs), min(ys + [0]), max(ys)
    X, Y = lambda v: (v - x0) / ((x1 - x0) or 1) * (w - 30), lambda v: h - (v - y0) / ((y1 - y0) or 1) * (h - 24)
    art = [_a(X(0) if x0 < 0 else 0, Y(0), w, Y(0)), _a(0, h + (8 if y0 < 0 else 0), 0, -8)]
    nx, ny = (names.split(',') + ['y'])[:2]
    return X, Y, art + [_t(w - 10, Y(0) + 34, nx, 'white', 17), _t(16 + 4 * len(ny), -4, ny, 'white', 17)]


def scatter(*a):
    """scatter 1,2 2,3 3,5 xy:ساعت,نمره fit:1      points and the line that fits them best"""
    p, o = _opts(a)
    p = [tuple(map(_num, q.split(','))) for q in p]
    X, Y, art = _axes([x for x, _ in p], [y for _, y in p], o.get('xy', 'x,y'))
    for x, y in p:
        art += [F._circ(X(x), Y(y), 3.6, 'orange'), F._circ(X(x), Y(y), 1.6, 'orange')]
    if o.get('fit'):
        n, mx, my = len(p), sum(x for x, _ in p) / len(p), sum(y for _, y in p) / len(p)
        m = sum((x - mx) * (y - my) for x, y in p) / (sum((x - mx) ** 2 for x, _ in p) or 1)
        lo, hi = min(x for x, _ in p), max(x for x, _ in p)
        art.append(_p([[X(lo), Y(my + m * (lo - mx))], [X(hi), Y(my + m * (hi - mx))]], 'green'))
    return _box(art)


def line(*a):
    """line xy:زمان,حرارت 0,-10 2,0 5,0 9,100 13,100 a:2,ذوب      straight pieces between points (heating curve, distance and time)"""
    p, o = _opts([x for x in a if not x.startswith('a:')])
    p = [tuple(map(_num, q.split(','))) for q in p]
    X, Y, art = _axes([x for x, _ in p], [y for _, y in p], o.get('xy', 'x,y'))
    art.append(_p([[X(x), Y(y)] for x, y in p], 'yellow'))
    for v in sorted({y for _, y in p}):
        art += [_p([[-4, Y(v)], [4, Y(v)]]), _t(-20, Y(v), F._fa(v), 'white', 15)]
    for v in sorted({x for x, _ in p} - {0}):
        art += [_p([[X(v), Y(0) - 4], [X(v), Y(0) + 4]]), _t(X(v), Y(0) + 15, F._fa(v), 'white', 15)]
    for t in [x[2:] for x in a if x.startswith('a:')]:
        i, n = t.split(',')
        (x0, y0), (x1, y1) = p[int(_num(i)) - 1:int(_num(i)) + 1]
        art.append(_t((X(x0) + X(x1)) / 2, (Y(y0) + Y(y1)) / 2 - 16, n, 'green', 17))
    return _box(art)


def boxplot(lo, q1, m, q3, hi):
    """boxplot 2 5 7 10 14"""
    v = [_num(x) for x in (lo, q1, m, q3, hi)]
    X = lambda x: (x - v[0]) / (v[4] - v[0]) * 330
    x = [X(q) for q in v]
    return _box([_p([[x[1], 0], [x[3], 0], [x[3], 60], [x[1], 60], [x[1], 0]], 'yellow'), _p([[x[2], 0], [x[2], 60]], 'red'), _p([[x[0], 30], [x[1], 30]]), _p([[x[3], 30], [x[4], 30]]), _p([[x[0], 14], [x[0], 46]]), _p([[x[4], 14], [x[4], 46]])] +
                [_t(q, 80, F._fa(n), c, 18) for q, n, c in zip(x, v, ('white', 'yellow', 'red', 'yellow', 'white'))])


def venn(a, b, only_a='', both='', only_b=''):
    """venn A B ۱،۲ ۳ ۴،۵"""
    lens = [[60 + 78 * math.cos(math.radians(t)), 78 * math.sin(math.radians(t))] for t in range(-52, 53, 8)] + [[156 - 78 * math.cos(math.radians(t)), -78 * math.sin(math.radians(t))] for t in range(-52, 53, 8)]
    return _box([F._circ(60, 0, 78, 'yellow'), F._circ(156, 0, 78, 'blue')] + (F._hatch(lens, 'green', 9) if not both else []) + [_t(14, -84, a, 'yellow', 21), _t(202, -84, b, 'blue', 21), _t(28, 0, only_a or ' ', 'white', 18), _t(108, 0, both or ' ', 'green', 19), _t(188, 0, only_b or ' ', 'white', 18)])


def ptree(a, pa, b, pb, steps='2'):
    """ptree شیر 1/2 خط 1/2 [2]      a tree of chances"""
    n, art = int(_num(steps)), []
    fa = str.maketrans('0123456789.', '۰۱۲۳۴۵۶۷۸۹٫')

    def go(x, y, d, k):
        if k == n:
            return
        for s, t, p, c in ((-1, a, pa, 'yellow'), (1, b, pb, 'blue')):
            x2, y2 = x + 92, y + s * d
            art.append(_p([[x + (16 if k else 0), y], [x2 - 16, y2]]))
            art.append(_t((x + x2) / 2, (y + y2) / 2 + s * 15, p.translate(fa), 'white', 16))
            art.append(_t(x2, y2, t, c, 19))
            go(x2 + 8, y2, d / 2.1, k + 1)
    go(0, 0, 62 if n > 1 else 44, 0)
    return _box(art)


def hop(start, by):
    """hop -2 5      a number line with a jump"""
    s, d = int(_num(start)), int(_num(by))
    lo, hi = min(s, s + d, 0) - 1, max(s, s + d, 0) + 1
    g = min(34, 380 / (hi - lo))
    X = lambda v: (v - lo) * g
    art = [_a(-10, 0, X(hi) + 16, 0)] + [_p([[X(v), -5], [X(v), 5]]) for v in range(lo, hi + 1)] + [_t(X(v), 20, F._fa(v), 'white', 16) for v in range(lo, hi + 1)]
    a = 1 if d > 0 else -1
    for i in range(abs(d)):
        m = X(s + a * i) + a * g / 2
        art.append(_p([[m - a * g / 2 * math.cos(math.pi * k / 10), -8 - g * .55 * math.sin(math.pi * k / 10)] for k in range(11)], 'yellow'))
    return _box(art + [F._circ(X(s), 0, 4, 'orange'), F._circ(X(s + d), 0, 5, 'green'), _t((X(s) + X(s + d)) / 2, -g * .55 - 24, ('+' if d > 0 else '−') + F._fa(abs(d)), 'yellow', 19)])


def rows(a='3', b='4'):
    """rows 3 4      a rows of b things: multiplication"""
    a, b = int(_num(a)), int(_num(b))
    g = min(38, 300 / b, 220 / a)
    return _box([F._circ(j * g, i * g, g * .27, C5[i % 5]) for i in range(a) for j in range(b)] + [_t(-28, (a - 1) * g / 2, F._fa(a), 'white', 21), _t((b - 1) * g / 2, a * g - g * .2 + 6, F._fa(b), 'white', 21)])


def poly(n='6', *a):
    """poly 6 a:side name angle:۱۲۰°      a regular polygon"""
    n, (_, o) = int(_num(n)), _opts(a)
    P = [[95 * math.cos(2 * math.pi * i / n + math.pi / 2 + math.pi / n), 95 * math.sin(2 * math.pi * i / n + math.pi / 2 + math.pi / n)] for i in range(n + 1)]
    art = [_p(P)]
    if 'a' in o:
        art.append(_t((P[0][0] + P[-2][0]) / 2, P[0][1] + 18, o['a'], 'blue', 21))
    if 'angle' in o:
        d = 180 - 360 / n
        q = P[0]
        art += [F._circ(q[0], q[1], 22, 'green', -d, 0), _t(q[0] + 40 * math.cos(math.radians(d / 2)), q[1] - 40 * math.sin(math.radians(d / 2)), o['angle'], 'green', 18)]
    return _box(art)


def triangle(A, B, *a):
    """triangle 50 60 A:۵۰° B:۶۰° C:؟ a:.. b:.. c:..      true to its angles (left, right); sides lie opposite to the angles"""
    _, o = _opts(a)
    x, y = math.radians(_num(A)), math.radians(_num(B))
    W = 230
    h = W * math.sin(x) * math.sin(y) / math.sin(x + y)
    k = min(1, 190 / h)
    W, h = W * k, h * k
    P = {'A': [0, 0], 'B': [W, 0], 'C': [h / math.tan(x), -h]}
    m = [sum(p[i] for p in P.values()) / 3 for i in (0, 1)]
    art = [_p([P['A'], P['B'], P['C'], P['A']]), F._circ(0, 0, 26, 'green', -_num(A), 0), F._circ(W, 0, 26, 'yellow', 180, 180 + _num(B)), F._circ(P['C'][0], P['C'][1], 22, 'red', math.degrees(y), 180 - math.degrees(x))]
    for q, c in (('A', 'green'), ('B', 'yellow'), ('C', 'red')):
        if q in o:
            d = math.hypot(P[q][0] - m[0], P[q][1] - m[1])
            art.append(_t(P[q][0] + (P[q][0] - m[0]) / d * 26, P[q][1] + (P[q][1] - m[1]) / d * 20, o[q], c, 19))
    for q, (u, v), c in (('a', 'BC', 'green'), ('b', 'AC', 'yellow'), ('c', 'AB', 'red')):
        if q in o:
            x, y = [(P[u][i] + P[v][i]) / 2 for i in (0, 1)]
            d = math.hypot(x - m[0], y - m[1])
            art.append(_t(x + (x - m[0]) / d * 20, y + (y - m[1]) / d * 18, o[q], c, 20))
    return _box(art)


def parallel(deg='60', *names):
    """parallel 60 [۱ ۲ ۳ ۴ ۵ ۶ ۷ ۸]      two parallel lines and one that cuts them; the angles from the upper right, turning left"""
    t = math.radians(_num(deg))
    dx = 110 / math.tan(t)
    art = [_p([[0, 0], [300, 0]]), _p([[0, 110], [300, 110]]), _p([[150 + dx / 2 + 42 / math.tan(t), -42], [150 - dx / 2 - 42 / math.tan(t), 152]], 'yellow')]
    nm = names or tuple('۱۲۳۴۵۶۷۸')
    for j, (x, y) in enumerate(((150 + dx / 2, 0), (150 - dx / 2, 110))):
        for i, a in enumerate((t / 2, (math.pi + t) / 2, math.pi + t / 2, (3 * math.pi + t) / 2)):
            if j * 4 + i < len(nm):
                art.append(_t(x + 27 * math.cos(a), y - 24 * math.sin(a), nm[j * 4 + i], ('green', 'orange')[i % 2], 17))
    return _box(art)


def circle(*what):
    """circle radius:r diameter:d chord:وتر tangent:مماس sector:60 center:O inscribed:35      the parts of a circle"""
    _, o = _opts(what)
    R, art = 98, [F._circ(0, 0, 98), F._circ(0, 0, 2.6, 'orange')]
    q = lambda d, r=R: [r * math.cos(math.radians(d)), -r * math.sin(math.radians(d))]
    for k, v in o.items():
        if k == 'radius':
            art += [_p([[0, 0], q(0)], 'red'), _t(50, -14, v, 'red', 20)]
        elif k == 'diameter':
            art += [_p([q(180), q(0)], 'blue'), _t(-48, -14, v, 'blue', 20)]
        elif k == 'chord':
            art += [_p([q(120), q(200)], 'green'), _t(-54, -42, v, 'green', 18)]
        elif k == 'tangent':
            art += [_p([[-90, 98], [90, 98]], 'pink'), _t(60, 116, v, 'pink', 18)]
        elif k == 'center':
            art.append(_t(-14, 14, v, 'orange', 18))
        elif k == 'sector':
            d = _num(v)
            art += [_p([q(0), [0, 0], q(d)], 'yellow')] + F._hatch([[0, 0]] + [q(d * i / 20) for i in range(21)], 'yellow', 9) + [_t(*q(d / 2, 118), F._fa(d) + '°', 'yellow', 19)]
        elif k == 'inscribed':
            d = _num(v)
            a, b, c = q(270 - d), q(270 + d), q(80)
            art += [_p([a, c, b], 'yellow'), _p([a, [0, 0], b], 'blue'), _t(c[0] - 2, c[1] + 42, F._fa(d) + '°', 'yellow', 18), _t(0, 34, F._fa(2 * d) + '°', 'blue', 18)]
        else:
            raise ValueError('circle does not know ' + k)
    return _box(art)


def vectors(a='3,1', b='1,3', na='a', nb='b', ns='a+b'):
    """vectors 3,1 1,3 a b a+b      the second begins where the first ends"""
    (x1, y1), (x2, y2) = [tuple(map(_num, v.split(','))) for v in (a, b)]
    k = 230 / max(abs(x1) + abs(x2), abs(y1) + abs(y2), 1)
    p, s = [x1 * k, -y1 * k], [(x1 + x2) * k, -(y1 + y2) * k]
    out = [_a(0, 0, *p, 'yellow'), _a(*p, *s, 'blue'), _a(0, 0, *s, 'green')]
    turn = 1 if x1 * y2 - x2 * y1 > 0 else -1
    for (u, v), n, c, g in (((0, 0), na, 'yellow', turn), ((p[0], p[1]), nb, 'blue', turn), ((0, 0), ns, 'green', -turn)):
        e = p if n == na and c == 'yellow' else s
        d = math.hypot(e[0] - u, e[1] - v) or 1
        out.append(_t((u + e[0]) / 2 - (e[1] - v) / d * 17 * g, (v + e[1]) / 2 + (e[0] - u) / d * 17 * g, n, c, 20))
    return _box(out)


# ———————————————————————— physics ————————————————————————
def forces(*a):
    """forces up:N down:W right:F*2 left:f [on:متر]      a body with its forces; *2 = twice as long"""
    _, o = _opts(a)
    art = [_p([[-34, -28], [34, -28], [34, 28], [-34, 28], [-34, -28]]), _t(0, 0, o.pop('on', 'm'), 'white', 20)]
    if 'up' in o:
        art += [_p([[-120, 30], [120, 30]], 'orange')]
    for k, v in o.items():
        t, _, z = v.partition('*')
        l = 56 * (_num(z) if z else 1)
        dx, dy = dict(up=(0, -1), down=(0, 1), left=(-1, 0), right=(1, 0))[k]
        c = dict(up='blue', down='red', left='pink', right='green')[k]
        x, y = dx * 36, dy * 32
        art += [_a(x, y, x + dx * l, y + dy * l, c), _t(x + dx * l + (18 if dy else dx * (6 + 5 * len(t))), y + dy * l + (0 if dy else -16), t, c, 21)]
    return _box(art)


def incline(deg='30', *names):
    """incline 30 [N W f]      a body on a slope with its forces"""
    t = math.radians(_num(deg))
    n = list(names) + ['N', 'W', 'f'][len(names):]
    W = 270
    H = W * math.tan(t)
    if H > 190:
        W, H = W * 190 / H, 190
    u, v = [math.cos(t), -math.sin(t)], [-math.sin(t), -math.cos(t)]
    at = lambda a, b: [W * .5 + a * u[0] + b * v[0], -H * .5 + a * u[1] + b * v[1]]
    m = at(0, 20)
    end = at(0, 100)
    up = at(88, 20)
    return _box([_p([[0, 0], [W, 0], [W, -H], [0, 0]]), F._circ(0, 0, 44, 'green', -_num(deg), 0), _t(60, -12 - 6 * math.tan(t), F._fa(_num(deg)) + '°', 'green', 18), _p([at(-28, 2), at(28, 2), at(28, 40), at(-28, 40), at(-28, 2)], 'yellow'),
                 _a(*at(0, 40), *end, 'blue'), _t(end[0] - 16, end[1], n[0], 'blue', 20), _a(*m, m[0], m[1] + 92, 'red'), _t(m[0] + 18, m[1] + 84, n[1], 'red', 20), _a(*at(28, 20), *up, 'pink'), _t(up[0] + 4, up[1] - 16, n[2], 'pink', 20)])


def pulley(kind='fixed'):
    """pulley fixed|movable"""
    r = 30
    top = [_p([[-70, -60], [90, -60]])] + [_p([[-60 + 18 * i, -60], [-50 + 18 * i, -70]], 'white', 1.4) for i in range(8)]
    if kind == 'fixed':
        art = top + [_p([[0, -60], [0, 0]]), F._circ(0, 0, r, 'yellow'), F._circ(0, 0, 3), _p([[-r, 0], [-r, 90]], 'orange'), _p([[-r - 20, 90], [-r + 20, 90], [-r + 20, 124], [-r - 20, 124], [-r - 20, 90]], 'red'), _a(r, 0, r, 100, 'orange'), _t(-r, 107, 'W', 'red', 19), _t(r + 18, 88, 'F', 'orange', 20)]
    else:
        art = top + [_p([[-r, -60], [-r, 60]], 'orange'), F._circ(0, 60, r, 'yellow'), F._circ(0, 60, 3), _a(r, 60, r, -40, 'orange'), _p([[0, 60], [0, 106]]), _p([[-22, 106], [22, 106], [22, 142], [-22, 142], [-22, 106]], 'red'), _t(0, 124, 'W', 'red', 19), _t(r + 24, -26, 'W/2', 'orange', 19)]
    return _box(art)


def lens(kind='convex', far='2.5'):
    """lens convex|concave 2.5      the thing stands 2.5 focal lengths away; the image is calculated"""
    f, u = 52, _num(far) * 52
    if abs(u - f) < 6:
        raise ValueError('at the focus there is no image')
    f1 = f if kind == 'convex' else -f
    v = 1 / (1 / f1 - 1 / u)
    h = 44
    hi = -h * v / u
    k = min(1, 200 / max(abs(v), u), 92 / max(h, abs(hi)))
    u, v, f1, f, h, hi = u * k, v * k, f1 * k, f * k, h * k, hi * k
    R = max(150, v + 26, 0)
    L = max(u + 20, -v + 20)
    e = 9 if kind == 'convex' else 4
    H = max(78, abs(hi) + 14, h + 14)
    if kind == 'convex':
        glass = _p([[0, -H]] + [[13 * math.sin(math.pi * i / 12), -H + 2 * H * i / 12] for i in range(1, 12)] + [[0, H]] + [[-13 * math.sin(math.pi * i / 12), H - 2 * H * i / 12] for i in range(1, 12)] + [[0, -H]], 'blue')
    else:
        glass = _p([[-14, -H], [14, -H]] + [[14 - 10 * math.sin(math.pi * i / 12), -H + 2 * H * i / 12] for i in range(1, 12)] + [[14, H], [-14, H]] + [[-14 + 10 * math.sin(math.pi * i / 12), H - 2 * H * i / 12] for i in range(1, 12)] + [[-14, -H]], 'blue')
    art = [_p([[-L, 0], [R, 0]], 'white', 1.6), glass, _a(-u, 0, -u, -h, 'yellow')]
    for x, n in ((-f, 'F'), (f, 'F')):
        art += [F._circ(x, 0, 2.6, 'orange'), _t(x, 17, n, 'orange', 17)]
    end = v if v > 0 else R - 8
    for y0, m in ((-h, h / f1), (-h, h / u)):                    # parallel ray, ray through the middle: height at the lens and slope behind it
        start = -h if m == h / f1 else 0
        art.append(_p([[-u, -h], [0, start], [end, start + m * end]], 'green' if start else 'pink'))
        if v < 0:
            art += _dash([[0, start], [v, start + m * v]], 'green' if start else 'pink')
    art += [_a(v, 0, v, -hi, 'red')] if v > 0 else _dash([[v, 0], [v, -hi]], 'red', w=2.4)
    return _box(art)


def mirror(deg='35'):
    """mirror 35      the angle in and the angle out"""
    t = math.radians(_num(deg))
    x, y = 135 * math.sin(t), 135 * math.cos(t)
    n = F._fa(_num(deg)) + '°'
    return _box([_p([[-150, 0], [150, 0]], 'blue')] + [_p([[-140 + 20 * i, 0], [-150 + 20 * i, 11]], 'blue', 1.4) for i in range(15)] + _dash([[0, 0], [0, -145]]) + [_a(-x, -y, 0, 0, 'yellow'), _a(0, 0, x, -y, 'orange'),
                 F._circ(0, 0, 42, 'green', -90 - _num(deg), -90), F._circ(0, 0, 42, 'green', -90, -90 + _num(deg)), _t(-62 * math.sin(t / 2), -62 * math.cos(t / 2), n, 'green', 17), _t(62 * math.sin(t / 2), -62 * math.cos(t / 2), n, 'green', 17)])


def refraction(a='50', n='1.33', top='هوا', low='آب'):
    """refraction 50 1.33 هوا آب      the angle below is calculated from n"""
    t, m = math.radians(_num(a)), _num(n)
    s = math.sin(t) / m
    art = [_p([[-150, 0], [150, 0]], 'blue')] + _dash([[0, -120], [0, 120]]) + [_a(-125 * math.sin(t), -125 * math.cos(t), 0, 0, 'yellow'), _t(120, -22, top, 'white', 18), _t(120, 22, low, 'blue', 18), _t(-62 * math.sin(t / 2), -62 * math.cos(t / 2), F._fa(_num(a)) + '°', 'green', 17), F._circ(0, 0, 40, 'green', -90 - _num(a), -90)]
    if s <= 1:
        r = math.asin(s)
        art += [_a(0, 0, 125 * math.sin(r), 125 * math.cos(r), 'orange'), F._circ(0, 0, 40, 'pink', 90 - math.degrees(r), 90), _t(66 * math.sin(r / 2) + 6, 64 * math.cos(r / 2), F._fa(round(math.degrees(r))) + '°', 'pink', 17)] + _dash([[0, 0], [70 * math.sin(t), 70 * math.cos(t)]], 'yellow')
    else:
        art += [_a(0, 0, 125 * math.sin(t), -125 * math.cos(t), 'orange')]
    return _box(art)


def projectile(deg='45'):
    """projectile 45      the path of a thrown ball with the two parts of its speed"""
    t = math.radians(_num(deg))
    R, W = math.sin(2 * t), 330
    H = W * math.tan(t) / 4
    if H > 180:
        W, H = W * 180 / H, 180
    y = lambda x: -4 * H * x * (W - x) / W ** 2
    art = [_a(0, 0, W + 24, 0), _p([[W * i / 40, y(W * i / 40)] for i in range(41)], 'yellow')]
    for q in (.0, .25, .5, .75):
        x = W * q
        vy = -math.tan(t) * (1 - 2 * q) * 46
        art += [F._circ(x, y(x), 4, 'orange'), _a(x, y(x), x + 46, y(x), 'blue')] + ([_a(x, y(x), x, y(x) + vy, 'red')] if abs(vy) > 6 else [])
    return _box(art)


def field(kind='plus'):
    """field plus|minus|dipole|same|plates|magnet      lines of a field"""
    art = []
    if kind in ('plus', 'minus'):
        for i in range(12):
            a = i * math.pi / 6
            p = [[r * math.cos(a), r * math.sin(a)] for r in (20, 72, 112)]
            art += [_a(*p[0], *p[1], 'yellow'), _p(p[1:], 'yellow')] if kind == 'plus' else [_a(*p[2], *p[1], 'yellow'), _p(p[:2], 'yellow')]
        return _box(art + [F._circ(0, 0, 17, 'red' if kind == 'plus' else 'blue'), _t(0, 0, '+' if kind == 'plus' else '−', 'white', 22)])
    if kind == 'plates':
        for y, c, s in ((0, 'red', '+'), (130, 'blue', '−')):
            art += [_p([[0, y], [260, y]], c, 4)] + [_t(20 + 44 * i, y + (-14 if y == 0 else 14), s, c, 18) for i in range(6)]
        return _box(art + [_a(20 + 44 * i, 8, 20 + 44 * i, 122, 'yellow') for i in range(6)])
    d = 78
    q = [(-d, 1), (d, 1 if kind == 'same' else -1)]
    if kind == 'magnet':
        art += [_p([[-d, -18], [0, -18], [0, 18], [-d, 18], [-d, -18]], 'red'), _p([[0, -18], [d, -18], [d, 18], [0, 18]], 'blue'), _t(-d / 2, 0, 'N', 'red', 22), _t(d / 2, 0, 'S', 'blue', 22)]
    else:
        art += [F._circ(x, 0, 15, 'red' if s > 0 else 'blue') for x, s in q] + [_t(x, 0, '+' if s > 0 else '−', 'white', 20) for x, s in q]
    r0 = 18 if kind != 'magnet' else 6
    for x0, s0 in q if kind == 'same' else q[:1]:
        for i in range(10):
            a = (i + .5) * math.pi / 5
            x, y, run = x0 + r0 * math.cos(a), r0 * math.sin(a), []
            for _ in range(400):
                if kind != 'magnet' or abs(y) > 18 or abs(x) > d:
                    run.append([x, y])
                ex = ey = 0
                for qx, s in q:
                    r = math.hypot(x - qx, y) ** 3 + 1e-6
                    ex, ey = ex + s * (x - qx) / r, ey + s * y / r
                e = math.hypot(ex, ey) or 1
                x, y = x + 3 * ex / e, y + 3 * ey / e
                if abs(x) > 175 or abs(y) > 115 or (kind != 'same' and math.hypot(x - d, y) < r0):
                    break
            if len(run) > 12:
                k = len(run) // 2
                art += [['a', [[round(u, 1), round(w, 1)] for u, w in run[:k:4] + [run[k]]], 'yellow'], _p(run[k::4] + [run[-1]], 'yellow')]
                if kind != 'same' and (abs(run[-1][0]) > 172 or abs(run[-1][1]) > 112):          # it left the picture: it comes back on the other side
                    back = [[-u, w] for u, w in reversed(run)]
                    art += [['a', [[round(u, 1), round(w, 1)] for u, w in back[:k:4] + [back[k]]], 'yellow'], _p(back[k::4] + [back[-1]], 'yellow')]
    return _box(art)


def orbit(sun='آفتاب', planet='زمین', e='0.5'):
    """orbit آفتاب زمین 0.5      an ellipse, the sun in one focus"""
    a, e = 150, min(.8, _num(e))
    b = a * math.sqrt(1 - e * e)
    x, y = a * math.cos(-.9), b * math.sin(-.9)
    return _box([F._circ(0, 0, a, 'white', 0, 360, b), F._circ(-a * e, 0, 17, 'yellow'), _t(-a * e, 32, sun, 'yellow', 18), F._circ(x, y, 9, 'blue'), _t(x + 26, y - 20, planet, 'blue', 18), _a(x - 8, y - 5, x - 58, y - 27, 'green'), _a(x - 8, y + 6, -a * e + 60 * math.cos(-.55), 60 * math.sin(-.55), 'red')])


def solar():
    """solar      the sun and the eight planets in their order (not to scale)"""
    art, x = [F._circ(-40, 0, 62, 'yellow', -60, 60)], 40
    for n, r, c in (('عطارد', 5, 'white'), ('زهره', 8, 'orange'), ('زمین', 9, 'blue'), ('مریخ', 7, 'red'), ('مشتری', 22, 'orange'), ('زحل', 17, 'yellow'), ('اورانوس', 12, 'green'), ('نپتون', 12, 'blue')):
        x += r + 14
        art += [F._circ(x, 0, r, c), _t(x, 40 if len(art) % 4 < 2 else 60, n, c, 15)]
        if n == 'زحل':
            art.append(F._circ(x, 0, 28, 'white', 0, 360, 7))
        x += r + 2
    return _box(art)


def levels(*a):
    """levels n=1:-13.6 n=2:-3.4 n=3:-1.5 jump:3,2      steps of energy; a jump down sends out light"""
    p, o = _opts([x for x in a if x.startswith('jump:')])
    v = [x.split(':') for x in a if not x.startswith('jump:')]
    e = [_num(x[1]) for x in v]
    lo, hi = min(e), max(e)
    Y = [180 * (1 - ((q - lo) / ((hi - lo) or 1)) ** .8) for q in e]
    Y = [min(y, 180 - 26 * i) if i == 0 else y for i, y in enumerate(Y)]
    for i in range(1, len(Y)):
        Y[i] = min(Y[i], Y[i - 1] - 26)
    art = [x for i, y in enumerate(Y) for x in (_p([[0, y], [170, y]], C5[i % 5]), _t(-26, y, v[i][0], C5[i % 5], 17), _t(206, y, F._fa(e[i]), C5[i % 5], 16))]
    if 'jump' in o:
        i, j = [int(_num(q)) - 1 for q in o['jump'].split(',')]
        art += [_a(90, Y[i], 90, Y[j], 'red')]
        if i > j:
            m = (Y[i] + Y[j]) / 2
            art.append(['a', [[96 + 3 * k, round(m + 5 * math.sin(k * 1.1), 1)] for k in range(18)] + [[156, m]], 'yellow'])
    return _box(art)


def spectrum():
    """spectrum      the waves from radio to gamma, long to short"""
    n = ['رادیویی', 'مایکرو', 'مادون سرخ', 'نور دیدنی', 'ماورای بنفش', 'ایکس', 'گاما']
    x, ph, pts = 0, 0., []
    while x < 420:
        pts.append([x, 34 * math.sin(ph) * .8])
        ph += .05 * math.exp(x / 420 * 2.9)
        x += 1.6
    return _box([_p(pts, 'yellow')] + [_p([[60 * i, 44], [60 * i, 58]], 'white', 1.6) for i in range(8)] + [_t(30 + 60 * i, 72 + 19 * (i % 2), t, ('red', 'orange', 'pink', 'green', 'blue', 'white', 'yellow')[i], 15) for i, t in enumerate(n)])


def transformer(a='۲۲۰_V', b='۱۲_V', n1='10', n2='4'):
    """transformer ۲۲۰_V ۱۲_V 10 4      two coils on one iron core; the last two: how many turns are drawn"""
    art = [_p([[0, 0], [200, 0], [200, 160], [0, 160], [0, 0]], 'white', 3), _p([[36, 34], [164, 34], [164, 126], [36, 126], [36, 34]], 'white', 3)]
    for x, n, c, s, t in ((0, int(_num(n1)), 'red', -1, a), (164, int(_num(n2)), 'blue', 1, b)):
        g = 84 / n
        art += [_p([[x - 6, 80 + (i - n / 2) * g + 3], [x + 42, 80 + (i - n / 2) * g]], c) for i in range(n)]
        e = -40 if s < 0 else 240
        art += [_p([[x if s < 0 else 206, 80 - n / 2 * g], [e, 80 - n / 2 * g]], c), _p([[x if s < 0 else 206, 80 + n / 2 * g], [e, 80 + n / 2 * g]], c), _t(e + s * 8, 80, t.replace('_', ' '), c, 18)]
    return _box(art)


# ———————————————————————— chemistry ————————————————————————
ATOM = {'H': (12, 'white'), 'O': (18, 'red'), 'C': (18, 'yellow'), 'N': (18, 'blue'), 'S': (20, 'yellow'), 'Cl': (20, 'green'), 'Na': (20, 'pink'), 'F': (16, 'green'), 'Br': (21, 'orange')}
_HEX = [(1.25 * math.cos(math.pi / 6 + i * math.pi / 3), 1.25 * math.sin(math.pi / 6 + i * math.pi / 3)) for i in range(6)]
MOL = {'h2': ('H:-.6,0 H:.6,0', '1-2'), 'o2': ('O:-.7,0 O:.7,0', '1=2'), 'n2': ('N:-.7,0 N:.7,0', '1#2'), 'hcl': ('H:-.7,0 Cl:.6,0', '1-2'), 'h2o': ('O:0,0 H:-1,.75 H:1,.75', '1-2 1-3'), 'co2': ('C:0,0 O:-1.4,0 O:1.4,0', '1=2 1=3'),
       'nh3': ('N:0,-.2 H:-1.1,.5 H:1.1,.5 H:0,1.1', '1-2 1-3 1-4'), 'ch4': ('C:0,0 H:0,-1.2 H:-1.15,.5 H:1.15,.5 H:.25,1.1', '1-2 1-3 1-4 1-5'), 'c2h6': ('C:-.75,0 C:.75,0 H:-.75,-1.15 H:-.75,1.15 H:-1.9,0 H:.75,-1.15 H:.75,1.15 H:1.9,0', '1-2 1-3 1-4 1-5 2-6 2-7 2-8'),
       'c2h4': ('C:-.75,0 C:.75,0 H:-1.45,-.95 H:-1.45,.95 H:1.45,-.95 H:1.45,.95', '1=2 1-3 1-4 2-5 2-6'), 'c2h2': ('C:-.75,0 C:.75,0 H:-1.95,0 H:1.95,0', '1#2 1-3 2-4'), 'nacl': ('Na:-.7,0 Cl:.7,0', '1-2'),
       'c2h5oh': ('C:-1.5,0 C:0,0 O:1.45,0 H:-1.5,-1.15 H:-1.5,1.15 H:-2.65,0 H:0,-1.15 H:0,1.15 H:2.4,-.6', '1-2 2-3 1-4 1-5 1-6 2-7 2-8 3-9'), 'h2so4': ('S:0,0 O:0,-1.4 O:0,1.4 O:-1.4,0 O:1.4,0 H:-2.3,-.6 H:2.3,-.6', '1=2 1=3 1-4 1-5 4-6 5-7'),
       'ch3cooh': ('C:-1.5,0 C:0,0 O:.7,-1.25 O:1.25,.75 H:-1.5,-1.15 H:-1.5,1.15 H:-2.65,0 H:2.3,.4', '1-2 2=3 2-4 1-5 1-6 1-7 4-8'), 'c6h6': (' '.join('C:%.2f,%.2f' % p for p in _HEX) + ' ' + ' '.join('H:%.2f,%.2f' % (x * 1.85, y * 1.85) for x, y in _HEX), '1=2 2-3 3=4 4-5 5=6 6-1 1-7 2-8 3-9 4-10 5-11 6-12')}


def mol(*a):
    """mol h2o   (h2 o2 n2 hcl h2o co2 nh3 ch4 c2h6 c2h4 c2h2 c2h5oh ch3cooh h2so4 c6h6 nacl)   or free: mol O:0,0 H:-1,.7 H:1,.7 1-2 1-3   with - = # for one, two, three bonds"""
    import re
    if len(a) == 1:
        if a[0].lower() not in MOL:
            raise ValueError('unknown molecule %s; write its atoms' % a[0])
        a = ' '.join(MOL[a[0].lower()]).split()
    big = 62 if sum(':' in x for x in a) < 6 else 46
    P = [(x.split(':')[0], [_num(v) * big for v in x.split(':')[1].split(',')]) for x in a if ':' in x]
    art = []
    for x in a:
        m = re.fullmatch(r'(\d+)([-=#])(\d+)', x)
        if not m:
            continue
        (n, p), (k, q) = P[int(m[1]) - 1], P[int(m[3]) - 1]
        d = math.hypot(q[0] - p[0], q[1] - p[1])
        u = [(q[0] - p[0]) / d, (q[1] - p[1]) / d]
        r, s, z = ATOM.get(n, (18, 0))[0] + 1, ATOM.get(k, (18, 0))[0] + 1, '-=#'.index(m[2]) + 1
        for i in range(z):
            o = (i - (z - 1) / 2) * 8
            art.append(_p([[p[0] + u[0] * r - u[1] * o, p[1] + u[1] * r + u[0] * o], [q[0] - u[0] * s - u[1] * o, q[1] - u[1] * s + u[0] * o]]))
    for n, (x, y) in P:
        r, c = ATOM.get(n, (18, 'orange'))
        art += [F._circ(x, y, r, c), _t(x, y, n, c, 19 if r > 14 else 16)]
    return _box(art)


def lattice(a='Na+', b='Cl-'):
    """lattice Na+ Cl-      ions in a crystal, in space"""
    art, s = [], 62
    for z in (2, 1, 0):
        for y in range(3):
            for x in range(3):
                X, Y = x * s + z * 27, y * s - z * 20
                k = (x + y + z) % 2
                if x < 2:
                    art.append(_p([[X + 10, Y], [X + s - 10, Y]], 'white', 1.2))
                if y < 2:
                    art.append(_p([[X, Y + 10], [X, Y + s - 10]], 'white', 1.2))
                if z < 2:
                    art.append(_p([[X + 7, Y - 5], [X + 20, Y - 15]], 'white', 1.2))
                art.append(F._circ(X, Y, (7, 10)[k], ('pink', 'green')[k]))
    up = lambda t: t.replace('+', '⁺').replace('-', '⁻')
    return _box(art + [F._circ(206, 60, 7, 'pink'), _t(236, 60, a.replace('-', '−'), 'pink', 18), F._circ(206, 92, 10, 'green'), _t(238, 92, b.replace('-', '−'), 'green', 18)])


def particles(kind='all'):
    """particles solid|liquid|gas|all"""
    art = []
    for j, k in enumerate(('solid', 'liquid', 'gas') if kind == 'all' else (kind,)):
        x0 = j * 140
        art += [_p([[x0, 0], [x0, 120], [x0 + 118, 120], [x0 + 118, 0]])]
        if k == 'solid':
            art += [F._circ(x0 + 15 + 22 * c, 107 - 22 * r, 10, 'blue') for r in range(4) for c in range(5)]
        elif k == 'liquid':
            art += [F._circ(x0 + 15 + 22 * c + 5 * math.sin(r * 9 + c * 5), 107 - 24 * r + 4 * math.sin(c * 7 + r), 9, 'green') for r in range(3) for c in range(5) if (r, c) != (2, 3)]
        else:
            for i, (x, y, d) in enumerate(((22, 96, 40), (60, 60, 200), (96, 100, 120), (28, 30, 320), (92, 24, 70))):
                art += [F._circ(x0 + x, y, 8, 'orange'), _a(x0 + x + 10 * math.cos(math.radians(d)), y + 10 * math.sin(math.radians(d)), x0 + x + 27 * math.cos(math.radians(d)), y + 24 * math.sin(math.radians(d)), 'white', 1.6)]
        art.append(_t(x0 + 59, 138, {'solid': 'جامد', 'liquid': 'مایع', 'gas': 'گاز'}[k], ('blue', 'green', 'orange')[('solid', 'liquid', 'gas').index(k)], 19))
    return _box(art)


def reaction(kind='exo', cat=''):
    """reaction exo|endo [cat]      energy along the way of a reaction; cat adds the lower way with a catalyst"""
    a, b = (90, 150) if kind == 'exo' else (150, 90)

    def way(top):
        g = lambda x: a + (b - a) / (1 + math.exp(-(x - 160) / 16)) - (min(a, b) - top) * math.exp(-((x - 160) / 38) ** 2)
        return [[x, g(x)] for x in range(20, 311, 6)]
    pk = min(way(20), key=lambda q: q[1])
    art = [_a(0, 190, 330, 190), _a(0, 190, 0, 0), _t(16, -8, 'E', 'white', 20), _p(way(20), 'yellow')] + (_dash(way(56), 'green', w=2.2) if cat else [])
    return _box(art + _dash([[60, a], [310, a]]) + [_a(284, a, 284, b, 'red'), _t(306, 120, 'ΔH', 'red', 19), _a(pk[0], a, pk[0], pk[1], 'blue'), _t(pk[0], pk[1] - 16, 'Ea', 'blue', 19)])


def galvanic(a='Zn', b='Cu'):
    """galvanic Zn Cu      two half-cells with a salt bridge; the electrons run from the first to the second"""
    art = []
    for x, m, c in ((0, a, 'blue'), (190, b, 'orange')):
        art += [_p([[x, 60], [x, 170], [x + 120, 170], [x + 120, 60]]), _p([[x + 3, 90], [x + 117, 90]], 'blue', 1.6), _p([[x + 28, 34], [x + 48, 34], [x + 48, 146], [x + 28, 146], [x + 28, 34]], c), _t(x + 38, 158, m, c, 19)]
    return _box(art + [_p([[98, 130], [98, 50], [212, 50], [212, 130]], 'pink'), _p([[38, 34], [38, 0], [136, 0]]), F._circ(152, 0, 16, 'yellow'), _t(152, 0, 'V', 'yellow', 18), _p([[168, 0], [228, 0], [228, 34]]), _a(66, -14, 116, -14, 'green'), _t(92, -30, 'e⁻', 'green', 18)])


def orbital(kind='p'):
    """orbital s|p|d"""
    if kind == 's':
        return _box([_a(-90, 0, 90, 0), _a(0, 80, 0, -90), F._circ(0, 0, 52, 'yellow')] + F._hatch(F._circ(0, 0, 50)[1], 'yellow'))
    n, art = (2, 4)[kind == 'd'], [_a(-110, 0, 110, 0), _a(0, 100, 0, -110)]
    for i in range(n):
        a = 2 * math.pi * i / n + (math.pi / 4 if n == 4 else math.pi / 2)
        lob = [[88 * abs(math.cos(t * (1.6 if n == 4 else 1))) * math.cos(a + t), 88 * abs(math.cos(t * (1.6 if n == 4 else 1))) * math.sin(a + t)] for t in [(-1 + k / 12) * (math.pi / 2 / (1.6 if n == 4 else 1)) for k in range(25)]]
        art += [_p(lob, ('yellow', 'blue')[i % 2])] + F._hatch(lob, ('yellow', 'blue')[i % 2])
    return _box(art)


# ———————————————————————— life and processes ————————————————————————
def cycle(*w):
    """cycle تبخیر ابر باران دریا      a circle of 3 to 6 steps, clockwise"""
    n, R = len(w), 92
    k = max(1, max(len(x) for x in w) * 9.5 / 78)
    art = []
    for i, t in enumerate(w):
        a = 2 * math.pi * i / n - math.pi / 2
        art.append(_t(R * k * math.cos(a), R * math.sin(a), t, C5[i % 5], 20))
        g = [a + 2 * math.pi / n * q for q in (.3, .4, .5, .6, .7)] if n > 3 else [a + 2 * math.pi / n * q for q in (.24, .37, .5, .63, .76)]
        art.append(['a', [[round(R * k * math.cos(q), 1), round(R * math.sin(q), 1)] for q in g], 'white'])
    return _box(art)


def pyramid(*w):
    """pyramid عقاب مار موش گندم      levels from the top down"""
    n, W, H = len(w), 330, min(210, 46 * len(w))
    art = [_p([[W / 2, 0], [W, H], [0, H], [W / 2, 0]])]
    for i, t in enumerate(w):
        y = H * (i + 1) / n
        if i < n - 1:
            art.append(_p([[W / 2 * (1 - (i + 1) / n), y], [W / 2 * (1 + (i + 1) / n), y]]))
        wide = W * (i + .6) / n
        art.append(_t(W / 2, y - H / n * .38, t, C5[i % 5], 18) if len(t) * 9 < wide else _t(W / 2 + W / 2 * (i + .7) / n + 14 + 5 * len(t), y - H / n * .5, t, C5[i % 5], 18))
    return _box(art)


def timeline(*w):
    """timeline 1900:.. 1950:..      years in order"""
    v = [x.split(':') for x in w]
    y, g = [_num(x[0]) for x in v], 400 / max(1, len(v))
    art = [_a(-20, 0, 400, 0)]
    for i, (_, t) in enumerate(v):
        x, s = i * g + 20, 1 if i % 2 else -1
        art += [F._circ(x, 0, 4, 'orange'), _p([[x, s * 5], [x, s * 22]], 'white', 1.6), _t(x, s * 34, F._fa(y[i]) if y[i] < 100000 else v[i][0], 'yellow', 17), _t(x, s * 55, t, 'white', 17)]
    return _box(art)


def layers(*w):
    """layers پوسته جبه هستهٔ_بیرونی هستهٔ_درونی      from outside to inside (the earth, the sun)"""
    n, R = len(w), 108
    art = [F._circ(0, 0, R * (n - i) / n, C5[i % 5]) for i in range(n)]
    for i, t in enumerate(w):
        r = R * (n - i - .5) / n
        y = -78 + i * 156 / max(1, n - 1)
        art += [_p([[r * math.cos(math.radians(-50 + i * 60 / n)), r * math.sin(math.radians(-50 + i * 60 / n))], [134, y]], C5[i % 5], 1.6), _t(144 + 5 * len(t), y, t, C5[i % 5], 18)]
    return _box(art)


def pedigree(father, mother, *kids):
    """pedigree Aa Aa f:AA m:Aa f:aa      m: a son (square), f: a daughter (circle); who has two small letters is shaded"""
    art = []

    def one(x, y, g, son):
        sq = [[x - 19, y - 19], [x + 19, y - 19], [x + 19, y + 19], [x - 19, y + 19], [x - 19, y - 19]]
        o = [_p(sq, 'blue') if son else F._circ(x, y, 20, 'pink'), _t(x, y + 34, g, 'yellow', 18)]
        return o + (F._hatch(sq if son else F._circ(x, y, 20)[1], 'red', 7) if g.islower() and g.isalpha() else [])
    n, g = len(kids), 78
    W = (n - 1) * g
    art += one(W / 2 - 50, 0, father, True) + one(W / 2 + 50, 0, mother, False) + [_p([[W / 2 - 31, 0], [W / 2 + 30, 0]]), _p([[W / 2, 0], [W / 2, 66]]), _p([[0, 66], [W, 66]]) if n > 1 else _p([[0, 60], [0, 70]])]
    for i, k in enumerate(kids):
        s, _, t = k.partition(':')
        art += [_p([[i * g, 66], [i * g, 88]])] + one(i * g, 108, t, s == 'm')
    return _box(art)


def membrane():
    """membrane      the double layer of fat with a channel, and small things passing through it"""
    art = []
    for i in range(15):
        x = i * 24
        if i in (7, 8):
            continue
        for s in (-1, 1):
            art += [F._circ(x, s * 40, 9, 'yellow'), _p([[x - 4, s * 31], [x - 5, s * 17], [x - 3, s * 4]], 'white', 1.6), _p([[x + 4, s * 31], [x + 5, s * 17], [x + 3, s * 4]], 'white', 1.6)]
    for s in (-1, 1):
        art.append(_p([[180 + s * 9, -52], [180 + s * 24, -46], [180 + s * 20, 0], [180 + s * 24, 46], [180 + s * 9, 52], [180 + s * 8, 0], [180 + s * 9, -52]], 'blue'))
    return _box(art + [F._circ(180, -84, 6, 'red'), F._circ(205, -90, 6, 'red'), F._circ(156, -92, 6, 'red'), _a(180, -72, 180, 76, 'red'), F._circ(180, 90, 6, 'red')])


def division(kind='mitosis'):
    """division mitosis|meiosis      a cell with its chromosomes divides"""
    X = lambda x, y, c, k=1: [_p([[x - 6 * k, y - 9 * k], [x + 6 * k, y + 9 * k]], c), _p([[x + 6 * k, y - 9 * k], [x - 6 * k, y + 9 * k]], c)]
    I = lambda x, y, c: [_p([[x, y - 8], [x, y + 8]], c)]
    art = [F._circ(0, 0, 42)] + X(-14, 0, 'red') + X(14, 0, 'blue') + [_a(50, 0, 84, 0)]
    if kind == 'mitosis':
        art += [F._circ(138, 0, 46)] + X(138, -16, 'red') + X(138, 16, 'blue') + _dash([[138, -44], [138, 44]], 'green') + [_a(192, -8, 222, -30), _a(192, 8, 222, 30)]
        for y in (-46, 46):
            art += [F._circ(264, y, 36)] + I(254, y, 'red') + I(274, y, 'blue')
        return _box(art)
    for y, c in ((-48, 'red'), (48, 'blue')):
        art += [F._circ(126, y, 34)] + X(126, y, c) + [_a(166, y - 6, 194, y - 20), _a(166, y + 6, 194, y + 20)]
        for s in (-1, 1):
            art += [F._circ(222, y + s * 24, 21)] + I(222, y + s * 24, c)
    return _box(art)


def clock(h='3', m='0'):
    """clock 3 30"""
    H, M = _num(h), _num(m)
    a, b = math.radians(30 * (H % 12) + M / 2 - 90), math.radians(6 * M - 90)
    return _box([F._circ(0, 0, 90)] + [_t(72 * math.cos(math.radians(30 * i - 90)), 72 * math.sin(math.radians(30 * i - 90)), F._fa(i), 'white', 18) for i in range(1, 13)] + [_p([[0, 0], [38 * math.cos(a), 38 * math.sin(a)]], 'yellow', 4), _p([[0, 0], [56 * math.cos(b), 56 * math.sin(b)]], 'blue', 2.8), F._circ(0, 0, 3, 'red')])
