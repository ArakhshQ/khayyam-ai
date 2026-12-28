"""Figures that move while the teacher talks (static/board_motion.js), and scenes that carry the numbers of an example on the picture.
Beside 'art' (what stands still) they give 'frames' (lines of a movement that returns to its beginning, 'period' in seconds; 'once' = it happens one time)
or 'move' (a group that travels dx, dy in 'dur' seconds).   ['g', drawing, x, ground, height, 'l'|'r'|'']: a drawing; x is its left or right edge, or its middle."""
import math

from . import figs as F
from .figs_more import _a, _dash, _num, _opts, _p, _t

GREEN, RED, BLUE, YEL = 'green', 'red', 'blue', 'yellow'


def _wrap(art, frames=(), move=(), pad=8, dx=0, dy=0, **kw):
    """Everything into one frame that starts at the corner and has room for the whole movement"""
    b = []

    def see(a, ox=0, oy=0):
        if a[0] == 't':
            w = len(a[3]) * a[5] * .27 + 4
            b.extend([(a[1] - w + ox, a[2] - a[5] * .62 + oy), (a[1] + w + ox, a[2] + a[5] * .62 + oy)])
        elif a[0] == 'o':
            b.extend([(a[1] - a[3] + ox, a[2] - a[3] + oy), (a[1] + a[3] + ox, a[2] + a[3] + oy)])
        elif a[0] == 'g':
            w = a[4] * .8
            x0 = a[2] - (w if a[5] == 'r' else 0 if a[5] == 'l' else w / 2)
            b.extend([(x0 + ox, a[3] - a[4] + oy), (x0 + w + ox, a[3] + oy)])
        else:
            b.extend((x + ox, y + oy) for x, y in a[1])
    for a in art:
        see(a)
    for f in frames:
        for a in f:
            see(a)
    for a in move:
        see(a)
        see(a, dx, dy)
    x0, y0 = min(p[0] for p in b) - pad, min(p[1] for p in b) - pad

    def to(a):
        if a[0] in 'to':
            return [a[0], round(a[1] - x0, 1), round(a[2] - y0, 1)] + a[3:]
        if a[0] == 'g':
            return [a[0], a[1], round(a[2] - x0, 1), round(a[3] - y0, 1), a[4], a[5]]
        return [a[0], [[round(x - x0, 1), round(y - y0, 1)] for x, y in a[1]]] + a[2:]
    r = dict(w=round(max(p[0] for p in b) - x0 + pad), h=round(max(p[1] for p in b) - y0 + pad), art=[to(a) for a in art], **kw)
    if frames:
        r['frames'] = [[to(a) for a in f] for f in frames]
    if move:
        r.update(move=[to(a) for a in move], dx=dx, dy=dy)
    return r


def _dot(x, y, r, c, n=10):
    return ['o', round(x, 1), round(y, 1), r, c]


def _top(w0, w1, y):
    return [_p([[w0, y], [w1, y]])] + [_p([[w0 + 8 + 16 * i, y], [w0 + 18 + 16 * i, y - 9]], 'white', 1.4) for i in range(int((w1 - w0) / 16))]


def _ground(x0, x1, y=0):
    return [_p([[x0, y], [x1, y]], 'orange')] + [_p([[x0 + 12 + 24 * i, y + 3], [x0 + 3 + 24 * i, y + 12]], 'orange', 1.3) for i in range(int((x1 - x0) / 24))]


# ———————————————————— scenes with numbers ————————————————————
def push(who='girl', *a):
    """push girl m:۵_kg a:۲_m/s² F:؟ [f:۳_N] [v:..]      she pushes an empty box to the right and really walks; the numbers stand on the box and at the arrows. Who: any person"""
    _, o = _opts(a)
    H, bw, bh, D = 132, 96, 84, 104
    move = [['g', who + '_push_right', 0, 0, H, 'r'], _p([[2, 0], [2, -bh], [2 + bw, -bh], [2 + bw, 0], [2, 0]], YEL), _p([[2, -bh], [18, -bh - 13], [18 + bw, -bh - 13], [2 + bw, -bh]], YEL), _p([[18 + bw, -bh - 13], [18 + bw, -13], [2 + bw, 0]], YEL)]
    if 'm' in o:
        move.append(_t(2 + bw / 2, -bh / 2, o['m'], BLUE, 22))
    x = bw + 24
    if 'F' in o:
        move += [_a(x, -46, x + 58, -46, RED, 3), _t(x + 30, -65, 'F = ' + o['F'], RED, 20)]
    y = -bh - 34
    for k, c in (('a', GREEN), ('v', YEL)):
        if k in o:
            move += [_a(24, y, 100, y, c), _t(62, y - 17, '%s = %s' % (k, o[k]), c, 20)]
            y -= 46
    if 'f' in o:
        move += [_a(70, 24, 8, 24, 'orange', 3), _t(108, 27, 'f = ' + o['f'], 'orange', 19)]
    r = _wrap(_ground(-104, x + 62 + D), move=move, dx=D, dur=4.5)
    return r


def pull(who='man', *a):
    """pull man m:۲۰_kg F:۵۰_N [a:..] [f:..]      the same with a rope; he walks backwards to the left"""
    _, o = _opts(a)
    H, D, L = 132, -100, 62
    move = [['g', who + '_pull_right', 0, 0, H, 'r'], _p([[0, -84], [L, -46]], 'white'), _p([[L, 0], [L, -76], [L + 92, -76], [L + 92, 0], [L, 0]], YEL)]
    if 'm' in o:
        move.append(_t(L + 46, -38, o['m'], BLUE, 22))
    if 'F' in o:
        move += [_a(L + 50, -98, L - 18, -98, RED, 3), _t(L + 22, -117, 'F = ' + o['F'], RED, 20)]
    if 'a' in o:
        move += [_a(L + 60, -146, L - 8, -146, GREEN), _t(L + 26, -164, 'a = ' + o['a'], GREEN, 20)]
    if 'f' in o:
        move += [_a(L + 30, 24, L + 92, 24, 'orange', 3), _t(L + 124, 27, 'f = ' + o['f'], 'orange', 19)]
    return _wrap(_ground(-204, L + 100), move=move, dx=D, dur=4.5)


LEFT = 'car red_car'.split()             # they look to the left; everything else to the right


WIDE = 'truck bus airplane'.split()


def ride(art='car', *a):
    """ride car v:۲۰_m/s m:۱۰۰۰_kg [F:..] [a:..] [f:..] [dir:left]      one drawing (car bus truck bicycle horse airplane boat ball rocket ..) that drives, with its numbers at arrows"""
    _, o = _opts(a)
    d = -1 if o.get('dir', 'left' if art in LEFT else 'right') == 'left' else 1
    name = art + ('_flip' if (art in LEFT) != (d < 0) else '')
    H, D, W = 84, 100 * d, 66
    move, y = [['g', name, 0, 0, H, '']], -H - 22
    for k, c in (('v', YEL), ('a', GREEN)):
        if k in o:
            move += [_a(-34 * d, y, 40 * d, y, c), _t(0, y - 17, '%s = %s' % (k, o[k]), c, 20)]
            y -= 46
    if 'F' in o:
        q = W + 14 + (12 if art in WIDE else 0)
        move += [_a(q * d, -36, (q + 52) * d, -36, RED, 3), _t((q + 8 + len('F = ' + o['F']) * 5.4) * d, -58, 'F = ' + o['F'], RED, 20)]
    if 'm' in o:
        move.append(_t(0, 26, 'm = ' + o['m'], BLUE, 20))
    if 'f' in o:
        move += [_a((-W - 14) * d, -14, (-W - 62) * d, -14, 'orange', 3), _t((-W - 40) * d, -33, 'f = ' + o['f'], 'orange', 19)]
    lo, hi = sorted((-90 * d, (90 + (60 if 'F' in o else 0)) * d + D))
    return _wrap(_ground(lo, hi), move=move, dx=D, dur=3.6)


# ———————————————————— movement in physics ————————————————————
def pendulum(*a):
    """pendulum [L:۱_m] [m:..] [deg:28]      swings"""
    _, o = _opts(a)
    A, L, N = math.radians(_num(o.get('deg', 26))), 165, 24
    art = _top(-60, 60, 0) + _dash([[0, 0], [0, L + 24]], 'white', w=1.3) + _dash([[(L + 22) * math.sin(-A + 2 * A * i / 16), (L + 22) * math.cos(-A + 2 * A * i / 16)] for i in range(17)], 'blue', w=1.4)
    if 'L' in o:
        art.append(_t(-74, 70, 'L = ' + o['L'], YEL, 20))
    if 'm' in o:
        art.append(_t(0, L + 46, 'm = ' + o['m'], RED, 20))
    fr = []
    for i in range(N):
        t = A * math.cos(2 * math.pi * i / N)
        x, y = L * math.sin(t), L * math.cos(t)
        fr.append([_p([[0, 0], [x, y]], YEL), _dot(x, y + 3, 15, RED, 18), _dot(x, y + 3, 8, RED, 12)])
    return _wrap(art, fr, period=2.6)


def spring(*a):
    """spring [m:۲_kg] [k:..] [x:..]      a weight on a spring goes up and down"""
    _, o = _opts(a)
    N, fr = 20, []
    for i in range(N):
        y = 118 + 30 * math.cos(2 * math.pi * i / N)
        z = [[0, 0], [0, 10]] + [[(14 if j % 2 else -14), 10 + (y - 20) * (j + .5) / 12] for j in range(12)] + [[0, y - 10], [0, y]]
        fr.append([_p(z, 'blue'), _p([[-27, y], [27, y], [27, y + 40], [-27, y + 40], [-27, y]], RED), _p([[-27, y + 13], [27, y + 13]], RED, 1.4)])
    art = _top(-50, 50, 0) + _dash([[-70, 138], [70, 138]], 'white', w=1.3)
    if 'm' in o:
        art.append(_t(86, 160, 'm = ' + o['m'], RED, 20))
    if 'k' in o:
        art.append(_t(72, 60, 'k = ' + o['k'], 'blue', 20))
    if 'x' in o:
        art += [_a(-52, 138, -52, 184, GREEN), _t(-82, 162, 'x = ' + o['x'], GREEN, 20)]
    return _wrap(art, fr, period=2.2)


def runwave(kind='water', n='2'):
    """runwave water|sound      a running wave; one small ball shows that the matter only goes up and down (sound: to and fro)"""
    N, k = 24, 2 * math.pi * _num(n) / 340
    fr = []
    for i in range(N):
        f = 2 * math.pi * i / N
        if kind == 'sound':
            fr.append([_p([[x + 13 * math.sin(k * x - f), 30], [x + 13 * math.sin(k * x - f), 100]], RED if j == 12 else 'blue') for j, x in enumerate(range(0, 341, 11))])
        else:
            y = lambda x: 70 - 38 * math.sin(k * x - f)
            fr.append([_p([[x, y(x)] for x in range(0, 341, 10)], 'blue'), _dot(170, y(170) - 9, 8, RED, 12)])
    art = [_a(120, 142, 220, 142, YEL), _t(170, 158, 'انرژی می‌رود', YEL, 18)]
    return _wrap(art + ([] if kind == 'sound' else _dash([[170, 20], [170, 120]], 'white', w=1.2)), fr, period=2.6)


def goround(sun='آفتاب', planet='زمین', e='0', *a):
    """goround آفتاب زمین 0.4 [arrows:1]      a planet goes around, near the sun faster (Kepler); e = how long the ellipse is. Also for the moon, a satellite, a stone on a rope"""
    _, o = _opts(a)
    A, e, N, fr = 135, min(.7, _num(e)), 30, []
    b = A * math.sqrt(1 - e * e)
    for i in range(N):
        M = 2 * math.pi * i / N
        E = M
        for _ in range(9):
            E = M + e * math.sin(E)
        x, y = A * (math.cos(E) - e), -b * math.sin(E)
        p = [_dot(x, y, 10, 'blue', 14)]
        if o.get('arrows'):
            r, vx, vy = math.hypot(x, y), -A * math.sin(E), -b * math.cos(E)
            s = 46 * math.sqrt(2 * A / r - 1) / (math.hypot(vx, vy) or 1)
            p += [_a(x - 14 * x / r, y - 14 * y / r, x - 56 * x / r, y - 56 * y / r, RED), _a(x, y, x + vx * s, y + vy * s, GREEN)]
        fr.append(p)
    return _wrap([F._circ(-A * e, 0, A, 'white', 0, 360, b), F._circ(0, 0, 18, YEL), F._circ(0, 0, 12, YEL), _t(0, 34, sun, YEL, 18), _t(-A * e, -b - 20, planet, 'blue', 18)], fr, period=7)


def throw(deg='45', *a):
    """throw 45 [v:۲۰_m/s]      a ball flies its path again and again; blue: speed forward (always the same), red: speed up and down"""
    _, o = _opts(a)
    t = math.radians(_num(deg))
    W = 320
    H = W * math.tan(t) / 4
    if H > 170:
        W, H = W * 170 / H, 170
    y = lambda x: -4 * H * x * (W - x) / W ** 2
    fr = []
    for i in range(26):
        q = min(1, i / 22)
        x, vy = W * q, -math.tan(t) * (1 - 2 * q) * 40
        fr.append([_dot(x, y(x), 9, 'orange', 12), _a(x, y(x), x + 44, y(x), 'blue'), _a(x, y(x), x, y(x) + (vy if abs(vy) > 5 else 5), RED)])
    art = [_p([[-20, 0], [W + 54, 0]])] + _dash([[W * i / 40, y(W * i / 40)] for i in range(41)], YEL, w=1.6) + [F._circ(0, 0, 36, GREEN, -_num(deg), 0), _t(58, -13, F._fa(_num(deg)) + '°', GREEN, 18)]
    if 'v' in o:
        art.append(_t(20, -H - 24, 'v = ' + o['v'], 'blue', 20))
    return _wrap(art, fr, period=3.6)


def fall(*a):
    """fall [g:۹٫۸] [m:..]      a stone falls faster and faster: marks after equal times, the speed arrow grows"""
    _, o = _opts(a)
    fr = []
    for i in range(22):
        q = min(1, i / 17)
        y = 200 * q * q
        fr.append([_dot(0, y, 11, 'orange', 14), _a(0, y + 12, 0, y + 14 + 52 * q, RED, 3)])
    art = [_p([[-60, 212], [90, 212]])]
    for i in range(1, 5):
        y = 200 * (i / 4) ** 2
        art += [_p([[-34, y], [-22, y]], 'blue'), _t(-62, y, F._fa(i) + ' s', 'blue', 16)]
    if 'g' in o:
        art.append(_t(84, 70, 'g = ' + o['g'], GREEN, 20))
    if 'm' in o:
        art.append(_t(84, 110, 'm = ' + o['m'], 'white', 20))
    return _wrap(art, fr, period=2.8, jump=0)


def slide(deg='30', *a):
    """slide 30 [m:۴_kg] [W:۴۰_N] [f:..]      a box slides down a slope, its forces go with it"""
    t, (_, o) = math.radians(_num(deg)), _opts(a)
    W = min(280, 180 / math.tan(t))
    H = W * math.tan(t)
    c, s = math.cos(t), math.sin(t)
    at = lambda u, v: [W - 62 * c - u * c - v * s, -H + 62 * s + u * s - v * c]           # u down the slope, v away from it
    m = at(0, 22)
    move = [_p([at(-27, 2), at(27, 2), at(27, 40), at(-27, 40), at(-27, 2)], YEL), _a(*at(0, 40), *at(0, 92), 'blue'), _t(*at(0, 108), 'N', 'blue', 19), _a(*m, m[0], m[1] + 78, RED), _t(m[0] + 20, m[1] + 82, o.get('W', 'W'), RED, 19), _a(*at(-28, 20), *at(-76, 20), 'pink'), _t(*at(-86, 36), o.get('f', 'f'), 'pink', 19)]
    if 'm' in o:
        move.append(_t(*at(0, 21), o['m'], 'white', 16))
    D = max(40, W / c - 150)
    return _wrap([_p([[0, 0], [W, 0], [W, -H], [0, 0]]), F._circ(0, 0, 40, GREEN, -_num(deg), 0), _t(58, -12 - 4 * math.tan(t), F._fa(_num(deg)) + '°', GREEN, 18)], move=move, dx=-D * c, dy=D * s, dur=3.4)


def lift(kind='fixed', *a):
    """lift fixed|movable [m:..] [F:..]      a pulley at work: the hand pulls, the load rises"""
    _, o = _opts(a)
    fr, r, N = [], 26, 24
    for i in range(N):
        h = 34 * (1 - math.cos(2 * math.pi * i / N))
        if kind == 'fixed':
            y, T = 150 - h, h / r
            fr.append([_p([[-r, 0], [-r, y]], 'orange'), _p([[-r - 24, y], [-r + 24, y], [-r + 24, y + 38], [-r - 24, y + 38], [-r - 24, y]], RED), _a(r, 0, r, 70 + h, 'orange'), _p([[r * math.cos(T + q), r * math.sin(T + q)] for q in (0, math.pi)], YEL, 1.6)])
        else:
            y, T = 128 - h, h / r
            fr.append([_p([[-r, -52], [-r, y]], 'orange'), F._circ(0, y, r, YEL), _a(r, y, r, y - 60 - h, 'orange'), _p([[0, y], [0, y + 40]]), _p([[-24, y + 40], [24, y + 40], [24, y + 74], [-24, y + 74], [-24, y + 40]], RED), _p([[r * math.cos(T + q), y + r * math.sin(T + q)] for q in (0, math.pi)], YEL, 1.6)])
    art = _top(-70, 80, -52)
    if kind == 'fixed':
        art += [_p([[0, -52], [0, 0]]), F._circ(0, 0, r, YEL)]
    if 'm' in o:
        art.append(_t(-96, 120, 'm = ' + o['m'], RED, 19))
    if 'F' in o:
        art.append(_t(92, 40, 'F = ' + o['F'], 'orange', 19))
    return _wrap(art, fr, period=4.2)


def gears(a='12', b='8'):
    """gears 12 8      two wheels with teeth turn against each other; numbers of teeth"""
    a, b, N = int(_num(a)), int(_num(b)), 6
    k = 150 / (a + b)
    R, r, h = a * k, b * k, 7

    def wheel(x, R, n, f, c):
        p = []
        for i in range(n):
            q = 2 * math.pi * i / n + f
            p += [[x + (R + s * h) * math.cos(q + d * 2 * math.pi / n), (R + s * h) * math.sin(q + d * 2 * math.pi / n)] for d, s in ((-.27, -1), (-.17, 1), (.17, 1), (.27, -1))]
        return _p(p + [p[0]], c)
    fr = [[wheel(0, R, a, 2 * math.pi * i / N / a, YEL), wheel(R + r, r, b, math.pi - math.pi / b - 2 * math.pi * i / N / b, 'blue')] for i in range(N)]
    return _wrap([F._circ(0, 0, 5), F._circ(R + r, 0, 5), _t(0, 26, F._fa(a), YEL, 20), _t(R + r, 26, F._fa(b), 'blue', 20)], fr, period=.9)


# ———————————————————— electricity, matter, mathematics ————————————————————
def current(kind='one'):
    """current one|series|parallel|open      the circuit with its electrons on the way (from − through the wire to +)"""
    base = F.circuit(kind)
    if kind == 'open':
        return base
    w, loops = 300, [[[20, 170], [280, 170], [280, 20], [20, 20], [20, 80]]]
    if kind == 'parallel':
        loops = [[[20, 170], [180, 170], [180, 20], [20, 20]], [[20, 170], [280, 170], [280, 20], [20, 20]]]

    def at(P, d):
        for p, q in zip(P, P[1:]):
            n = math.hypot(q[0] - p[0], q[1] - p[1])
            if d <= n:
                return [p[0] + (q[0] - p[0]) * d / n, p[1] + (q[1] - p[1]) * d / n]
            d -= n
        return P[-1]
    fr, N = [], 8
    for i in range(N):
        f = []
        for P in loops:
            L = sum(math.hypot(q[0] - p[0], q[1] - p[1]) for p, q in zip(P, P[1:]))
            n = int(L / 48)
            f += [_dot(*at(P, (j + i / N) * L / n), 5, 'blue', 8) for j in range(n)]
        fr.append(f)
    art = [x for x in base['art'] if x[:1] != ['a']]
    return dict(w=w + 4, h=base['h'], art=art, frames=fr, period=1.1, jump=0)


def motion(kind='all'):
    """motion solid|liquid|gas|all      particles that really move: tremble, slide past each other, fly"""
    tri = lambda u: abs((u % 1) * 2 - 1)
    ks, N = ('solid', 'liquid', 'gas') if kind == 'all' else (kind,), 30
    art, fr = [], [[] for _ in range(N)]
    for j, k in enumerate(ks):
        X = j * 140
        art += [_p([[X, 0], [X, 120], [X + 118, 120], [X + 118, 0]]), _t(X + 59, 138, dict(solid='جامد', liquid='مایع', gas='گاز')[k], dict(solid='blue', liquid=GREEN, gas='orange')[k], 19)]
        for i in range(N):
            u = i / N
            s = lambda n, q: math.sin(2 * math.pi * (n * u + q))
            if k == 'solid':
                fr[i] += [_dot(X + 17 + 21 * c + 1.8 * s(5, c * .3 + r * .2), 107 - 22 * r + 1.8 * s(4, c * .2 + r * .4), 9, 'blue', 9) for r in range(4) for c in range(5)]
            elif k == 'liquid':
                fr[i] += [_dot(X + 22 + 24.5 * c + 9 * s(1, c * .31 + r * .5), 104 - 25 * r + 6 * s(1, c * .23 + r * .37 + .25), 9, GREEN, 9) for r in range(3) for c in range(4)]
            else:
                fr[i] += [_dot(X + 11 + 96 * tri(a * u + p), 10 + 100 * tri(b * u + q), 7, 'orange', 9) for a, p, b, q in ((2, .1, 1, .3), (1, .5, 3, .1), (3, .8, 2, .6), (1, .2, 2, .9), (2, .7, 3, .45))]
    return _wrap(art, fr, period=5)


def turn(kind='cube', rx='22'):
    """turn cube|box|cylinder|cone|prism3|prism6|pyramid3|pyramid4      a solid turns, one sees all its sides"""
    from .figs_more import solid
    N, fr = 30, []
    sym = {'cube': 90, 'pyramid4': 90, 'prism3': 120, 'pyramid3': 120, 'prism6': 60, 'box': 180}.get(kind, 0)
    if not sym:                                                  # a cylinder looks the same from all sides: it is tipped instead
        got = [solid(kind, 'rx:%f' % (20 + 34 * math.sin(2 * math.pi * i / N)), 'ry:0') for i in range(N)]
    else:
        got = [solid(kind, 'rx:' + rx, 'ry:%f' % (8 + sym * i / N)) for i in range(N)]
    W, H = max(g['w'] for g in got), max(g['h'] for g in got)
    for g in got:
        fr.append([[a[0], [[round(x + (W - g['w']) / 2, 1), round(y + (H - g['h']) / 2, 1)] for x, y in a[1]][::1 if len(a[1]) < 12 else 3] + ([[round(a[1][-1][0] + (W - g['w']) / 2, 1), round(a[1][-1][1] + (H - g['h']) / 2, 1)]] if len(a[1]) >= 12 else [])] + a[2:] for a in g['art'] if a[0] == 'p' and (len(a) < 4 or a[3] != 1.1)])
    return dict(w=W, h=H, art=[], frames=fr, period=5 if sym != 180 else 9, jump=1)


def unitrun():
    """unitrun      the unit circle turns; sin and cos grow and shrink with it"""
    R, N, fr = 105, 36, []
    for i in range(N):
        t = 2 * math.pi * i / N
        x, y = R * math.cos(t), -R * math.sin(t)
        fr.append([_p([[0, 0], [x, y]], YEL), _p([[x, y], [x, 0]], RED, 3.4), _p([[0, 0], [x, 0]], 'blue', 3.4), _dot(x, y, 5, 'orange', 8)])
    return _wrap([F._circ(0, 0, R), _a(-122, 0, 126, 0), _a(0, 122, 0, -126), _t(104, -112, 'sin', RED, 19), _t(104, 112, 'cos', 'blue', 19)], fr, period=8)


def tangent(rng, f, lohi):
    """tangent -3,3,-2,8 x*x -2,2      the tangent slides along the curve: one sees the slope change"""
    p = F.plot(rng, f)
    x0, x1, y0, y1 = map(float, rng.split(','))
    X, Y = lambda x: (x - x0) / (x1 - x0) * 340, lambda y: 270 - (y - y0) / (y1 - y0) * 270
    g, (lo, hi), fr = F._func(f), map(float, lohi.split(',')), []
    for i in range(24):
        x = (lo + hi) / 2 + (hi - lo) / 2 * math.sin(2 * math.pi * i / 24)
        m = (g(x + 1e-4) - g(x - 1e-4)) / 2e-4
        dx, dy = X(x + 1) - X(x), Y(g(x) + m) - Y(g(x))
        k = 62 / math.hypot(dx, dy)
        fr.append([_p([[X(x) - dx * k, Y(g(x)) - dy * k], [X(x) + dx * k, Y(g(x)) + dy * k]], 'pink', 3), _dot(X(x), Y(g(x)), 5, 'orange', 8)])
    return _wrap(p['art'], fr, period=6)
