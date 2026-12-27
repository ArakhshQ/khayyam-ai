"""The prepared Newton topic (topics/newton.py, lesson_bank.py): is the right piece chosen, does a conversation hold together, are the pieces whole."""
import os, sys
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, '.'); sys.path.insert(0, 'tests')
import board_check as BC, lesson_bank as LB, topics.newton as N, newton_exam
fails = 0
def chk(n, ok, x=''):
    global fails; fails += 0 if ok else 1; print('ok  ' if ok else 'FAIL', n, '' if ok else x)
bank = LB.Bank(N)
r = newton_exam.run(show=False)
chk('exam: nothing answered wrongly, at least 70 of 82 at once', r['wrong'] == 0 and r['off_wrong'] == 0 and r['right'] >= 70, r)
other = [q.strip() for q in open('tests/newton_other.txt', encoding='utf-8') if q.strip() and not q.startswith('#')]
got = [(q, bank.answer(q, {})) for q in other]
chk('other subjects are never taught as Newton', not [q for q, a in got if a and a['kind'] != 'which'], [q for q, a in got if a and a['kind'] != 'which'])
chk('and rarely even asked about', len([1 for q, a in got if a]) <= 3, [q for q, a in got if a])
def talk(*qs):
    st, out = {}, []
    for q in qs:
        a = bank.answer(q, st); out.append((a and a['kind'], a and a['unit']))
    return out
t = talk('قانون دوم نیوتن چیست؟', 'پنج', 'شش نیوتن', 'مثال بده'); chk('wrong number: a hint, right number: praise', [x[0] for x in t] == ['teach', 'hint', 'right', 'teach'], t)
t = talk('قانون سوم نیوتن چیست؟', 'صفر', 'نمی‌دانم', 'نمی‌دانم'); chk('after three tries it is told', [x[0] for x in t] == ['teach', 'hint', 'hint', 'told'], t)
t = talk('اگر کتله ۵ کیلوگرام و قوه ۲۰ نیوتن باشد شتاب چند است؟', 'اگر کتله ۴ کیلوگرام باشد؟'); chk('new numbers go into the last calculation', t == [('solve', 'solve')] * 2, t)
t = talk('سلام', 'یک تمرین بده', 'تشکر'); chk('small talk and practice', [x[0] for x in t] == ['talk', 'practice', 'talk'], t)
for s, want in (('کتله بیست و پنج کیلوگرام و شتاب دو متر بر ثانیه مربع', {'m': 25, 'a': 2}), ('یک موتر ۱۲۰۰ کیلوگرامی با قوه سه هزار نیوتن', {'m': 1200, 'F': 3000}), ('قوه ۱۰ و کتله ۴', {'F': 10, 'm': 4}), ('دو نفر', {})):
    chk('numbers in «%s»' % s, LB.quantities(s) == want, LB.quantities(s))
bad = []
for uid, u in N.UNITS.items():
    beats = u['beats'] + ([u['check']['ask']] + u['check']['yes'] + u['check']['hint'] if u['check'] else [])
    ids = {'all'} | {o['id'] for b in beats for o in b['do'] if o.get('id')}
    for b in beats:
        if b['say'] and b['say'].count('|') > len(b['do']): bad.append((uid, 'more cues than drawings', b['say']))
        for o in b['do']:
            tg = o.get('target'); tg = tg if isinstance(tg, list) else [tg] if tg else []
            if [x for x in tg if x not in ids]: bad.append((uid, 'unknown target', o))
    for k in ('next', 'easier', 'example', 'why'):
        if u.get(k) and u[k] != 'practice' and u[k] not in N.UNITS: bad.append((uid, k, u[k]))
chk('every piece is whole: cues, targets and links', not bad, bad)
print('FAILS', fails)
