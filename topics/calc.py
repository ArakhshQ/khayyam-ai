"""Problems with numbers, worked out by code: the student says any numbers, the working is written step by step. No AI.
  solve('2x+3=11 را حل کن') -> (topic, beats) or None        exercise('eq') -> (beats, check) with new numbers every time"""
import math
import random
import re
from fractions import Fraction as Q

from .newton import num, words
from .newton_lessons import B, E, Split, T, Tick, Wig, glide, head


def _n(v):                                                         # −3, 2.5, 7/3
    v = Q(v)
    if v.denominator in (1, 2, 4, 5, 10, 20, 25, 50, 100):
        return ('-' if v < 0 else '') + num(abs(float(v)))
    return ('-' if v < 0 else '') + '\\frac{%s}{%s}' % (num(abs(v.numerator)), num(v.denominator))


def _w(v):
    v = Q(v)
    if v.denominator in (1, 2, 4, 5, 10, 20, 25, 50, 100):
        return words(float(v))
    return ('منفی ' if v < 0 else '') + '%s بر %s' % (words(abs(v.numerator)), words(v.denominator))


def _t(a, x='x'):                                                  # 1x -> x
    return x if a == 1 else '-' + x if a == -1 else _n(a) + x


def _plus(b):
    return (' + ' if b > 0 else ' - ') + _n(abs(b)) if b else ''


def linear(a, b, c, d=0):
    """a x + b = d x + c"""
    x = Q(c - b) / Q(a - d)
    out = [head('حل معادله', 'Solving an equation'),
           B('خوب، معادلهٔ ما |این است. می‌خواهیم x تنها بماند.', E('%s%s = %s' % (_t(a), _plus(b), (_t(d) + _plus(c)) if d else _n(c)), 'e0', size=38))]
    if d:
        a, d0 = a - d, d
        out.append(B('در هر دو طرف x داریم. پس از هر دو طرف |%s x را %s.' % (_w(abs(d0)), 'کم می‌کنیم' if d0 > 0 else 'جمع می‌کنیم'), E('%s%s = %s' % (_t(a), _plus(b), _n(c)), 'e1', size=34)))
    if b:
        out.append(B('حالا %s مزاحم است. %s را |%s هر دو طرف %s، تا ترازو برابر بماند.' % (_w(abs(b)), _w(abs(b)).capitalize(), 'از' if b > 0 else 'به', 'کم می‌کنیم' if b > 0 else 'جمع می‌کنیم'),
                     E('%s = %s %s %s = %s' % (_t(a), _n(c), '-' if b > 0 else '+', _n(abs(b)), _n(c - b)), 'e2', size=34)))
    if a != 1:
        out.append(B('پیش روی x، %s است. پس هر دو طرف را |تقسیم %s می‌کنیم.' % (_w(a), _w(a)), E('x = \\frac{%s}{%s}' % (_n(c - b), _n(a)), 'e3', size=34)))
    out.append(B('و جواب: x مساوی |%s است.' % _w(x), E('x = %s' % _n(x), 'ans', size=38, color='green'), Wig('ans')))
    a0 = a + d
    left = Q(a0) * x + b
    out.append(B('من همیشه امتحانش می‌کنم. به جای x، %s می‌گذاریم: |هر دو طرف %s می‌شود. پس درست است!' % (_w(x), _w(left)), Split(), T('امتحان: هر دو طرف %s ✓' % _n(left) if '\\' not in _n(left) else 'امتحان: هر دو طرف برابر', 'ok', color='yellow')))
    return glide([_bars(b_) for b_ in out], {'ایکس': 'x'})


def _bars(b):
    """one bar for every drawing, the rest right behind the last one"""
    for o in b['do']:                                               # the working is the lesson here: write it large
        if o['op'] == 'eq' and o.get('part') != 'left' and not o.get('big'):
            o.update(size=o.get('size', 34) * 1.15, big=1)
    miss = len(b['do']) - b['say'].count('|')
    if miss > 0 and '|' in b['say']:
        i = b['say'].index('|')
        b = dict(b, say=b['say'][:i] + '|' * miss + b['say'][i:])
    return b


def quadratic(a, b, c):
    D = b * b - 4 * a * c
    out = [head('معادلهٔ درجه دوم', 'Quadratic equation'),
           B('معادله |این است.', E('%s%s%s = ۰' % (_t(a, 'x^2'), (' + ' if b > 0 else ' - ') + _t(abs(b)) if b else '', _plus(c)), 'e0', size=36)),
           B('اول سه عدد را جدا می‌کنیم: |a، b و c.', E('a = %s \\quad b = %s \\quad c = %s'.replace('\\quad', '\\ \\ ') % (_n(a), _n(b), _n(c)), 'abc', size=28, plain=True)),
           B('حالا دلتا را پیدا می‌کنیم. دلتا به ما می‌گوید چند جواب داریم. |این است فورمولش.', E('Δ = b^2 - 4ac', 'f', size=32, color='yellow', plain=True)),
           B('عددها را می‌گذاریم، و دلتا |%s می‌شود.' % words(D), E('Δ = %s - (%s) = %s' % (_n(b * b), _n(4 * a * c), _n(D)), 'd', size=32))]
    if D < 0:
        out.append(B('دلتا منفی است! جذر عدد منفی در عددهای حقیقی نیست، پس این معادله |جواب حقیقی ندارد.', Split(), T('Δ < ۰ ← جواب حقیقی ندارد', 'ans', color='red', size=27), Wig('ans')))
        return [_bars(x) for x in out]
    out.append(B('حالا فورمول اصلی: |', Split(), E('x = \\frac{-b \\pm \\sqrt{Δ}}{2a}', 'g', size=36, color='yellow', plain=True)))
    r = math.isqrt(D)
    if D == 0:
        x = Q(-b, 2 * a)
        out.append(B('دلتا صفر است، پس فقط یک جواب داریم: |%s.' % _w(x), E('x = %s' % _n(x), 'ans', size=36, color='green'), Wig('ans')))
    elif r * r == D:
        x1, x2 = Q(-b + r, 2 * a), Q(-b - r, 2 * a)
        out += [B('جذر دلتا |%s است.' % words(r), E('\\sqrt{%s} = %s' % (_n(D), _n(r)), 'r', size=30)),
                B('یک بار با جمع: |%s.' % _w(x1), E('x_1 = \\frac{%s + %s}{%s} = %s' % (_n(-b), _n(r), _n(2 * a), _n(x1)), 'x1', size=32, color='green')),
                B('و یک بار با منفی: |%s. پس دو جواب داریم!' % _w(x2), E('x_2 = \\frac{%s - %s}{%s} = %s' % (_n(-b), _n(r), _n(2 * a), _n(x2)), 'x2', size=32, color='green'))]
    else:
        x1, x2 = (-b + math.sqrt(D)) / (2 * a), (-b - math.sqrt(D)) / (2 * a)
        f = lambda v: ('-' if round(v, 2) < 0 else '') + num(abs(round(v, 2)))
        out.append(B('جذر دلتا عدد پوره نیست، پس جواب‌ها تقریبی اند: |%s، و |%s.' % (words(round(x1, 2)), words(round(x2, 2))), E('x_1 \\approx %s' % f(x1), 'x1', size=32, color='green'), E('x_2 \\approx %s' % f(x2), 'x2', size=32, color='green')))
    return [_bars(x) for x in out]


def percent(p, n):
    v = Q(p) * Q(n) / 100
    return [head('حساب فیصدی', 'Percent'), B('فیصد یعنی از هر صد. پس |%s فیصد را این‌طور می‌نویسیم.' % _w(p), E('\\frac{%s}{۱۰۰}' % _n(p), 'e1', size=38)),
            B('«فیصد یک عدد» یعنی |ضرب همان عدد.', E('\\frac{%s}{۱۰۰} \\times %s' % (_n(p), _n(n)), 'e2', size=36)),
            B('جواب |%s می‌شود.' % _w(v), E('= %s' % _n(v), 'ans', size=38, color='green'))]


def triangle(a=None, b=None, c=None):
    from . import figs
    f = lambda v: num(round(v, 2))
    want = 'c' if c is None else 'a'
    if want == 'a' and a is not None:
        a, b = None, a
    if want == 'a' and c <= b:
        return None
    s = a * a + b * b if want == 'c' else c * c - b * b
    v = math.sqrt(s)
    ap = '=' if abs(round(v, 2) - v) < 1e-9 else '\\approx'
    out = [head('قضیهٔ فیثاغورث', 'Pythagoras'),
           B('اول رسمش می‌کنیم. این |مثلث قایم‌الزاویه است.', dict(op='fig', id='t', part='right', **figs.tri(f(a) if a else 'a', f(b), f(c) if c else 'c'))),
           B('قضیهٔ فیثاغورث |این است: مربع وتر، مساوی جمع مربع دو ضلع دیگر.', Split(), E('a^2 + b^2 = c^2', 'f', size=34, color='yellow', plain=True))]
    if want == 'c':
        out.append(B('وتر را می‌خواهیم. عددها را |می‌گذاریم.', E('c^2 = %s + %s = %s' % (f(a * a), f(b * b), f(s)), 'p', size=32)))
    else:
        out.append(B('وتر را داریم و یک ضلع را می‌خواهیم، پس |منفی می‌کنیم.', E('a^2 = %s - %s = %s' % (f(c * c), f(b * b), f(s)), 'p', size=32, plain=True)))
    out.append(B('حالا |جذر می‌گیریم: %s%s.' % ('تقریباً ' if ap != '=' else '', words(round(v, 2))), E('%s = \\sqrt{%s} %s %s' % (want, f(s), ap, f(v)), 'ans', size=34, color='green'), Wig('ans')))
    return [_bars(x) for x in out]


def ohm(V=None, I=None, R=None):
    want = 'V' if V is None else 'I' if I is None else 'R'
    try:
        V, I, R = (Q(I) * Q(R), I, R) if want == 'V' else (V, Q(V) / Q(R), R) if want == 'I' else (V, I, Q(V) / Q(I))
    except ZeroDivisionError:
        return None
    from . import figs
    val, name, unit = dict(V=V, I=I, R=R), dict(V='ولتاژ', I='جریان', R='مقاومت'), dict(V='ولت', I='امپیر', R='اوم')
    k = [x for x in 'VRI' if x != want]
    shape = dict(V='V = I \\times R', I='I = \\frac{V}{R}', R='R = \\frac{V}{I}')[want]
    put = dict(V='V = %s \\times %s', I='I = \\frac{%s}{%s}', R='R = \\frac{%s}{%s}')[want] % tuple(_n(val[x]) for x in dict(V='IR', I='VR', R='VI')[want])
    return glide([_bars(b) for b in [head('قانون اوم', "Ohm's law"), B('اول |سرکت را رسم می‌کنیم.', dict(op='fig', id='c', part='right', **figs.circuit('one'))),
                 B('می‌دانیم |%s %s %s است، |و %s %s %s.' % (name[k[0]], _w(val[k[0]]), unit[k[0]], name[k[1]], _w(val[k[1]]), unit[k[1]]), T('%s = %s %s' % (name[k[0]], num(float(val[k[0]])), unit[k[0]]), 'k0', color='red', part='left'), T('%s = %s %s' % (name[k[1]], num(float(val[k[1]])), unit[k[1]]), 'k1', color='blue', part='left')),
                 B('%s را می‌خواهیم، پس قانون اوم را |این‌طور می‌نویسیم.' % name[want], E(shape, 'f', size=36, color='yellow', part='left')),
                 B('عددها را |به جایش می‌گذاریم.', E(put, 'p', size=34, part='left')), B('و جواب: |%s %s.' % (_w(val[want]), unit[want]), E('%s = %s' % (want, _n(val[want])), 'ans', size=36, color='green', part='left'), Wig('ans'))]],
                 dict(V='ولتاژ', I='جریان', R='مقاومت'))


# ───────── what the student said ─────────
_NUM = r'(-?\d+(?:\.\d+)?)'


def _poly(s):
    """'2x^2-3x+1' -> [c, b, a] or None"""
    out, i = [Q(0), Q(0), Q(0)], 0
    for m in re.finditer(r'([+-]?)(\d+(?:\.\d+)?)?\*?(x(?:\^?(2))?)?', s):
        if m.end() == m.start():
            continue
        if m.start() != i or (m.group(2) is None and not m.group(3)) or (i and not m.group(1)):
            return None
        i = m.end()
        k = 0 if not m.group(3) else 2 if m.group(4) else 1
        out[k] += (-1 if m.group(1) == '-' else 1) * Q(m.group(2) or 1)
    return out if i == len(s) and i else None


def solve(q):
    from lesson_bank import digits
    raw = str(q).translate(str.maketrans('۰۱۲۳۴۵۶۷۸۹٫−×', '0123456789.-*')).replace('²', '^2').lower()
    raw = re.sub(r'\bایکس\b', 'x', raw)
    m = re.search(r'[0-9x+\-*^. ]*x[0-9x+\-*^. ]*=[0-9x+\-*^. ]+', raw)
    if m:
        l, r = [_poly(re.sub(r'\s+', '', p).strip('.')) for p in m.group(0).split('=')]
        if not l or not r or any(abs(v) > 10 ** 6 for v in l + r):
            return None
        if l[2] or r[2]:
            p = [a - b for a, b in zip(l, r)]
            return ('quad', quadratic(*[int(v) for v in p[::-1]])) if p[2] and all(v.denominator == 1 for v in p) else None
        if l[1] == r[1]:
            return None
        if not l[1]:
            l, r = r, l
        return 'eq', linear(l[1], l[0], r[0], r[1])
    s = digits(re.sub(r'(?<=\d)-(?=\d)', ' ', raw))
    m = re.search(_NUM + r' ?(?:فیصد|درصد|فی صد|%) ?(?:از |عدد )*' + _NUM, s) or re.search(_NUM + r' ?% ?(?:از )?' + _NUM, raw)
    if m:
        return 'percent', percent(Q(m.group(1)), Q(m.group(2)))
    got = {}
    for k, u, w in (('V', r'(?:ولت|v\b)', 'ولتاژ'), ('I', r'(?:امپیر|آمپر|امپر)', 'جریان'), ('R', r'(?:اوم|اهم)', 'مقاومت')):
        m = re.search(_NUM + ' ?' + u, s) or re.search(w + r' (?:آن )?' + _NUM, s)
        if m:
            got[k] = Q(m.group(1))
    if len(got) == 2 and all(v > 0 for v in got.values()):
        b = ohm(**got)
        return ('elec', b) if b else None
    if re.search('وتر|مثلث|فیثاغورث', s):
        n = [float(x) for x in re.findall(_NUM, re.sub(r'\b[23] (?=ضلع|زاویه|طرف)', '', s))]
        h = re.search(r'وتر (?:آن |مساوی |برابر )*' + _NUM, s)
        if len(n) == 2 and all(0 < v < 1e5 for v in n):
            b = triangle(b=[v for v in n if v != float(h.group(1))][0], c=float(h.group(1))) if h and n[0] != n[1] else triangle(*n)
            return ('pyth', b) if b else None
    return None


def exercise(topic):
    """New numbers every time. The number the student must find comes with it."""
    r = random.choice
    yes = lambda v: [B('آفرین، |درست است! جواب %s است.' % _w(v), Tick('q'))]
    if topic == 'eq':
        a, x, b = r([2, 3, 4, 5, 6]), r([-3, -2, 2, 3, 4, 5, 6, 7]), r([-7, -5, -3, 2, 4, 5, 8])
        return [head('تمرین', 'Your turn')], dict(ask=B('این |معادله را شما حل کنید. x چند است؟', E('%s%s = %s' % (_t(a), _plus(b), _n(a * x + b)), 'q', size=42, color='orange'), ask=True), number=x, right=[], wrong=[], params=None, yes=yes(x),
                                                  hint=[B('اول کوشش کنید |%s را از پیش x دور کنید. هر کاری در یک طرف می‌کنید، در طرف دیگر هم بکنید.' % words(abs(b)), T('اول: %s را دور کن' % _n(abs(b)), color='yellow'))])
    if topic == 'elec':
        I, R = r([2, 3, 4, 5]), r([2, 3, 5, 6, 10])
        return [head('تمرین', 'Your turn')], dict(ask=B('ولتاژ %s ولت است و مقاومت |%s اوم. جریان چند امپیر است؟' % (words(I * R), words(R)), E('V = %s \\ \\ R = %s \\ \\ I = ?' % (num(I * R), num(R)), 'q', size=36, color='orange'), ask=True), number=I, right=[], wrong=[], params=None, yes=yes(I),
                                                  hint=[B('قانون اوم را |به یاد بیاورید: جریان، ولتاژ تقسیم مقاومت است.', E('I = \\frac{V}{R}', color='yellow', size=32))])
    return None
