"""Topics written as plain text (topics/*.txt) become prepared pieces for lesson_bank. The words are written once; drawing, pointing, place and checks are code.

  = eq | معادلهٔ درجه اول | math            a topic
  % x=مجهول, F=قوه                          signs of formulas and how they are called: the pen glides under them when they are named
  * what | معادله چیست | What is an equation? | easier=simple example=ex why=reason
  ? one way of asking | another
  A spoken sentence with a drawing {y:نوشته} at the word where it starts.
  > the question at the end        + right answers (regex, or #4 for a number)        - wrong answers
  ! what the teacher says when it is right        ~ the hint when it is not

Drawings: {y:text//English}  colours w y b g r p o   {y#id:..} a name   {p>id:..} with an arrow to it, {p>:..} to the last thing   {p<id:..} beside it
  {=:F = ma}  {=y#id:..}   {pic apple}  {pic apple#id 90}   {fig name args}   {tb:a; b / c; d}   {flow:a > b > c}
  {X} {X id} wrong   {O} right (box)   {~} wavy ring   {_} wavy line under   {|} a line down the board   {tie a b text}   {circle id}   {wipe id}
"""
import glob
import os
import re

from . import figs
from .newton_lessons import B, C, Cross, E, Frame, P, Split, T, Tick, Tie, Wig, Wipe, glide, head

_COL = dict(w='white', y='yellow', b='blue', g='green', r='red', p='pink', o='orange')


def _tokens(line):
    """-> the sentence with a bar before every drawing, and the drawings as they were written"""
    out, ops, i = '', [], 0
    while i < len(line):
        if line[i] == '{':
            d, j = 1, i + 1
            while d:
                d += {'{': 1, '}': -1}.get(line[j], 0)
                j += 1
            ops.append(line[i + 1:j - 1])
            out, i = out + '|', j
        else:
            out, i = out + line[i], i + 1
    return re.sub(r'(\|+) +', r' \1', out).strip(), ops


class Page:
    """What is on the board while a piece is written down."""
    def __init__(self):
        self.last, self.n, self.shown, self.cut = None, 0, 0, False

    def name(self, id):
        self.n += 1
        self.last = id or 'z%d' % self.n
        return self.last

    def op(self, s):
        """One drawing. May give two: the line down the board comes by itself before the first words beside a picture."""
        m = re.match(r'(=?)([wybgrpo]?)(?:#(\w+))?(?:([<>])([\w~]*))?:(.*)$', s, re.S)
        w = s.split()
        if m:
            eq, c, id, how, to, t = m.groups()
            kw = {}
            if how:
                kw[{'>': 'to', '<': 'by'}[how]] = to or self.last
            t, _, en = t.partition('//')
            kw['color'] = _COL[c or 'w']
            first = not how and self.shown and not self.cut
            if first:
                self.cut = True
            id = self.name(id)
            return ([Split()] if first else []) + [E(t, id, size=30 if how else 34, **kw) if eq else T(t, id, **dict(kw, **({'en': en} if en else {}), **({} if how else {'size': 25})))]
        k = w[0]
        if k == 'pic':
            art, _, id = w[1].partition('#')
            self.shown += 1
            return [P(self.name(id), art, None, w=int(int(w[2]) * 1.5) if len(w) > 2 else 170, part='right')]
        if k == 'fig':
            f, _, id = w[1].partition('#')
            self.shown += 1
            return [dict(op='fig', id=self.name(id), part='right', **getattr(figs, f)(*[x.replace('_', ' ') for x in w[2:]]))]
        if s.startswith('tb'):
            rows = [[c.strip() for c in r.split(';')] for r in s.split(':', 1)[1].split(' / ')]
            self.shown += 1
            wide = [max(70, min(230, 26 + 10 * max(len(r[i]) for r in rows))) for i in range(len(rows[0]))]
            return [dict(op='grid', id=self.name(re.match(r'tb#?(\w*)', s).group(1)), part='right', cols=wide, rows=rows)]
        if s.startswith('flow'):
            self.shown += 1
            return [dict(op='flow', id=self.name(re.match(r'flow#?(\w*)', s).group(1)), part='right', items=[x.strip() for x in s.split(':', 1)[1].split('>')])]
        if k == '|':
            self.cut = True
            return [Split()]
        if k == 'tie':
            return [Tie(w[1], w[2], ' '.join(w[3:]) or None)]
        if k == 'wipe':
            return [Wipe(*w[1:])]
        t = w[1] if len(w) > 1 else self.last
        return [{'X': Cross, 'O': Frame, '~': Wig, 'circle': C}[k](t) if k != '_' else Wig(t, under=True)]

    def beat(self, line, **kw):
        say, raw = _tokens(line)
        parts, out, ops = say.split('|'), '', []
        for i, p in enumerate(parts):
            out += p
            if i < len(raw):
                got = self.op(raw[i])
                out += '|' * len(got)
                ops += got
        return B(out, *ops, **kw)


def _answer(s):
    return s[1:] if s.startswith('#') else None


def read(text, units, topics):
    top, u, page, names, order = None, None, None, {}, []

    def close():
        if not u:
            return
        big = page.shown == 0                                    # no picture: the words may be larger
        for o in [o for b in u['beats'] + ([u['ask_']] if u.get('ask_') else []) for o in b['do']]:
            if o['op'] in ('note', 'eq') and not o.get('near'):
                o['size'] = o['size'] * (1.22 if big else 1.06)
            elif big and o['op'] in ('note', 'eq'):
                o['size'] = o.get('size', 23) * 1.12
        beats = glide(u['beats'], names)
        c = None
        if u.get('ask_'):
            c = dict(ask=u['ask_'], yes=u['yes'], hint=u['hint'], right=u['right'], wrong=u['wrong'])
            if u.get('number') is not None:
                c['number'] = u['number']
        units[u['id']] = dict(id=u['id'], name=u['name'], ask=u['q'], beats=beats, check=c, next=None, easier=None, example=None, why=None, law=0, topic=top, link=u['link'])
        order.append(u['id'])

    def chain():
        for i, k in enumerate(order):
            x = units[k]
            x['next'] = order[i + 1] if i + 1 < len(order) else 'practice'
            for a, b in x.pop('link').items():
                x[a] = b if b in units else '%s_%s' % (top, b)

    for ln in text.splitlines():
        ln = ln.strip()
        if not ln or ln.startswith('//') or ln.startswith('```'):
            continue
        k, rest = ln[0], ln[1:].strip()
        if k == '=':
            close()
            chain()
            u, names, order = None, {}, []
            top, name, subject = [x.strip() for x in rest.split('|')]
            topics[top] = dict(name=name, subject=subject)
        elif k == '%':
            names = dict(x.strip().split('=') for x in rest.split(','))
        elif k == '*':
            close()
            f = [x.strip() for x in rest.split('|')]
            page = Page()
            u = dict(id='%s_%s' % (top, f[0]), name=f[1], q=[], beats=[head(f[1], f[2])], link=dict(x.split('=') for x in (f[3].split() if len(f) > 3 else [])), right=[], wrong=[], yes=[], hint=[])
        elif k == '?':
            u['q'] += [x.strip() for x in rest.split('|')]
        elif k == '>':
            if '{' not in rest:
                rest += ' {o#q:؟}'
            if not page.shown and not page.cut:                 # a page of words only: the question gets the free half
                rest = rest.replace('{', '{|}{', 1)
            u['ask_'] = page.beat(rest.replace('{o:', '{o#q:').replace('{=o:', '{=o#q:'), ask=True)
        elif k == '+':
            if rest.startswith('#'):
                u['number'] = float(rest[1:])
            else:
                u['right'].append(rest)
        elif k == '-':
            u['wrong'].append(rest)
        elif k == '!':
            b = page.beat(rest)
            if not b['do']:
                w = b['say'].split(' ')
                b = B(' '.join([w[0], '|' + w[1]] + w[2:]) if len(w) > 1 else '|' + w[0], Tick('q'))
            u['yes'].append(b)
        elif k == '~':
            u['hint'].append(page.beat(rest))
        else:
            u['beats'].append(page.beat(ln))
    close()
    chain()


class Scripts:
    """All written topics together, as one topic for lesson_bank.Bank."""
    HELLO = 'سلام! خوش آمدید. ریاضی، فزیک، کیمیا یا بیولوژی، هر چه می‌خواهید بپرسید. از کدام شروع کنیم؟'

    def __init__(self, where=os.path.dirname(os.path.abspath(__file__))):
        self.UNITS, self.TOPICS = {}, {}
        for f in sorted(glob.glob(os.path.join(where, '*.txt'))):
            with open(f, encoding='utf-8') as h:
                read(h.read(), self.UNITS, self.TOPICS)

    def calc(self, q):
        from . import calc
        return calc.solve(q)

    def exercises(self, topic=None, seen=()):
        """New numbers when the topic can be calculated, otherwise a question of one of its pieces."""
        import random
        from . import calc
        r = calc.exercise(topic)
        if r:
            return r
        c = [u for u in self.UNITS.values() if u['check'] and (not topic or u['topic'] == topic)]
        u = random.choice([x for x in c if x['id'] not in list(seen)[-3:]] or c)
        ask = dict(u['check']['ask'])
        return [head('تمرین', 'Your turn')], dict(u['check'], ask=ask, params=None, hint=[dict(b, do=[o for o in b['do'] if o['op'] in ('note', 'eq') and not o.get('near')]) for b in u['check']['hint']])
