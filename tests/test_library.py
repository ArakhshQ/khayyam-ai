"""Newton and the written topics behind one door (lesson_bank.Library): the right subject answers, a class can change its subject, numbers are worked out."""
import os, sys, time
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, '.')
import lesson_bank as LB, topics.newton as N
from topics import script, calc
fails = 0
def chk(n, ok, x=''):
    global fails; fails += 0 if ok else 1; print('ok  ' if ok else 'FAIL', n, '' if ok else x)
lib = LB.Library(N, script.Scripts())
def talk(*qs):
    st, out = {}, []
    for q in qs:
        a = lib.answer(q, st); out.append((a and a['kind'], a and a['unit']))
    return out
t = talk('قانون دوم نیوتن چیست؟', 'پنج', 'ده نیوتن', 'معادله چیست؟', '۴', 'چرا؟', 'قانون اوم چیست؟', 'سه', 'قانون سوم نیوتن چیست؟'); print(t)
chk('three subjects in one class', [x[1] for x in t if x[0] == 'teach'] == ['l2', 'eq_what', 'eq_both', 'elec_ohm', 'l3'], t)
t = talk('سلام', 'معادله را ساده بگو', '۵', 'نمی‌دانم', '۶', 'بله'); print(t); chk('a class about equations', [x[0] for x in t] == ['talk', 'teach', 'hint', 'hint', 'right', 'teach'], t)
t = talk('2x+3=11 را حل کن', 'یک تمرین بده', '۹۹', 'بعدی'); print(t); chk('a sum, then practice of the same kind', t[0] == ('solve', 'solve:eq') and [x[0] for x in t[1:3]] == ['practice', 'hint'], t)
t = talk('اگر x + 10 = 4 چند می‌شود', 'x^2 - 5x + 6 = 0', '۱۵ فیصد ۲۴۰ چند است', 'ولتاژ ۱۲ ولت و مقاومت ۴ اوم جریان چند است', 'در مثلث دو ضلع ۳ و ۴ است وتر چند است', 'یک موتر ۱۲۰۰ کیلوگرامی با قوه سه هزار نیوتن شتابش چند است'); print(t)
chk('six kinds of sums', all(x[0] == 'solve' for x in t), t)
t = talk('علامه منفی در معادله', 'منفی شش'); chk('a negative number is heard', t[1][0] == 'right', t)
t = talk('پایتخت فرانسه کجاست', 'شعر حافظ را بخوان', 'امروز هوا چطور است'); chk('what nobody prepared stays unanswered', not any(x[0] in ('teach', 'solve') for x in t), t)
import random, re
def val(s): return float(s.translate(str.maketrans('۰۱۲۳۴۵۶۷۸۹٫', '0123456789.')))
random.seed(3); bad = []
for _ in range(400):                                               # every step of 400 random equations must hold for the found x
    a, b, c, d = [random.randint(-9, 9) for _ in range(4)]
    if a == d or not a: continue
    from fractions import Fraction as Q
    x = Q(c - b, a - d)
    for bt in calc.linear(a, b, c, d):
        for o in bt['do']:
            m = o.get('m')
            if m and 'frac' not in m and 'x' in m:
                for u, v in [m.split('=')[:2]]:
                    f = lambda s: eval(re.sub(r'(\d)x', r'\1*x', s.translate(str.maketrans('۰۱۲۳۴۵۶۷۸۹٫', '0123456789.'))), {'x': float(x)})
                    if abs(f(u) - f(v)) > .02: bad.append((a, b, c, d, m))
chk('400 random equations, every line true', not bad, bad[:4])
t0 = time.perf_counter(); [talk(q) for q in ('معادله چیست', 'قانون اوم چیست', 'توپ چرا می‌ایستد')]; ms = (time.perf_counter() - t0) / 3 * 1000
print('one answer %.0f ms' % ms); chk('fast', ms < 400, ms)
print('FAILS', fails)
