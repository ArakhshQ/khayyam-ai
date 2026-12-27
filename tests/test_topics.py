"""The strict examiner of the written topics (topics/*.txt), whoever wrote them.   python -X utf8 tests/test_topics.py [file.txt] [-v]
Form, amount, arithmetic, Afghan words, questions that find their piece, answers that are understood, and the place of everything on the real board."""
import copy, glob, json, os, re, subprocess, sys
from fractions import Fraction
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, '.')
import lesson_bank as LB
from topics import calc, script

only = [a for a in sys.argv[1:] if a.endswith('.txt')]
files = only or sorted(glob.glob('topics/*.txt'))
bad = []
def no(where, why): bad.append((where, why))

IRAN = {'نیرو': 'قوه', 'جرم': 'کتله', 'اینرسی': 'انرشیا', 'لختی': 'انرشیا', 'دانش‌آموز': 'شاگرد', 'کلاس': 'صنف', 'خودرو': 'موتر', 'اتومبیل': 'موتر', 'اتوبوس': 'بس', 'دوچرخه': 'بایسکل', 'کامیون': 'لاری', 'هل': 'تیله', 'ترمز': 'برک',
        'آسانسور': 'لفت', 'شیمی': 'کیمیا', 'فیزیک': 'فزیک', 'درصد': 'فیصد', 'بیمارستان': 'شفاخانه', 'پزشک': 'داکتر', 'دانشگاه': 'پوهنتون', 'بچه‌ها': 'شاگردان', 'یخچال‌فریزر': 'یخچال', 'لیوان': 'گیلاس', 'اهم': 'اوم', 'آمپر': 'امپیر', 'ماهواره': 'قمر مصنوعی',
        'اسید': 'تیزاب', 'باز': None, 'پتانسیل': 'ولتاژ', 'هستند': 'اند', 'می‌باشد': 'است', 'بشه': 'شود', 'میشه': 'می‌شود', 'اگه': 'اگر', 'دیگه': 'دیگر', 'خیلی': 'بسیار', 'نمودار': 'گراف', 'رادیکال': 'جذر', 'بادکنک': 'پوقانه', 'سلول': 'حجره', 'گیاه': 'نبات', 'گیاهان': 'نباتات', 'دما': 'حرارت', 'دمای': 'حرارت', 'مولکول': 'مالیکول', 'اتم': 'اتوم', 'اکسیژن': 'اکسیجن', 'هیدروژن': 'هایدروجن', 'نیتروژن': 'نایتروجن', 'کربن': 'کاربن', 'باکتری': 'بکتریا', 'آنزیم': 'انزایم', 'پروتئین': 'پروتین', 'می‌باشند': 'اند', 'لامپ': 'چراغ', 'باتری': 'بطری', 'آهن‌ربا': 'مقناطیس'}


def arith(t):
    """'۲ × ۴ + ۳ = ۱۱' -> False when it is wrong; None when it is not plain arithmetic"""
    s = t.translate(str.maketrans('۰۱۲۳۴۵۶۷۸۹٫−×÷', '0123456789.-*/'))
    for a, b in (('\\times', '*'), ('\\cdot', '*'), ('\\div', '/'), ('\\ ', ''), ('²', '^2'), ('³', '^3'), ('\\approx', '~')):
        s = s.replace(a, b)
    for _ in range(4):
        s = re.sub(r'\\d?frac\{([^{}]*)\}\{([^{}]*)\}', r'((\1)/(\2))', s)
        s = re.sub(r'\\sqrt\{([^{}]*)\}', r'((\1)**.5)', s)
        s = re.sub(r'\^\{([^{}]*)\}', r'**(\1)', s)
    s = re.sub(r'\^(-?\d+)', r'**\1', s).replace(' ', '')
    parts, near = re.split(r'[=~]', s), '~' in s
    if len(parts) < 2 or not all(re.fullmatch(r'[\d.+\-*/()]+', p) for p in parts):
        good = [p for p in parts if re.fullmatch(r'[\d.+\-*/()]+', p)]                       # x = 5 - 8 = -3: the numbers in it must agree
        if len(good) < 2:
            return None
        parts = good
    try:
        v = [float(eval(p)) for p in parts]
    except Exception:
        return None
    return all(abs(x - v[0]) <= (.03 * max(1, abs(v[0])) if near else 1e-6 * max(1, abs(v[0]))) for x in v)


units, topics, owner = {}, {}, {}
for f in files:
    n = set(units)
    try:
        script.read(open(f, encoding='utf-8').read(), units, topics)
    except Exception as e:                                       # say which line it was
        lines = open(f, encoding='utf-8').read().splitlines()
        for i in range(1, len(lines) + 1):
            try:
                script.read('\n'.join(lines[:i]), {}, {})
            except Exception as e2:
                no('%s line %d' % (f, i), '%s: %s  <- %s' % (type(e2).__name__, e2, lines[i - 1][:110])); break
        continue
    for u in set(units) - n:
        owner[u] = f

for uid, u in units.items():
    w = '%s %s' % (os.path.basename(owner[uid]), uid)
    beats = u['beats'][1:]
    every = u['beats'] + ([u['check']['ask']] + u['check']['yes'] + u['check']['hint'] if u['check'] else [])
    ops = [o for b in every for o in b['do'] if o['op'] not in ('split', 'hover', 'head')]
    if len(beats) < 5: no(w, 'only %d sentences lines' % len(beats))
    if len(u['ask']) < 5: no(w, 'only %d ways of asking' % len(u['ask']))
    if len(ops) < 4: no(w, 'only %d drawings' % len(ops))
    ids = {o['id'] for b in every for o in b['do'] if o.get('id')}
    for b in every:
        say = b['say'].replace('|', '')
        if len(say.split()) > 46: no(w, 'too long to say in one breath: ' + say[:60])
        if re.search(r'[A-WYZa-wyz]{3,}|\d', say): no(w, 'spoken words must be Dari, numbers in words: ' + say[:70])
        for x in re.findall(r'[\w\u200c]+', say + ' ' + ' '.join(str(o.get('t', '')) for o in b['do'])):
            if IRAN.get(x): no(w, '«%s» -> «%s»' % (x, IRAN[x]))
        for o in b['do']:
            for k in ('of', 'near', 'a', 'b', 'target'):
                for t in (o[k] if isinstance(o.get(k), list) else [o.get(k)]) if o['op'] != 'fig' else []:
                    if isinstance(t, str) and t.split('~')[0] not in ids: no(w, 'unknown name: %s' % t)
            for t in (o.get('m'), o.get('t')):
                if t and arith(t) is False and o.get('color') != 'red': no(w, 'wrong arithmetic: ' + t)
            if o['op'] == 'note' and re.search(r'[\\^_{}]', o['t']): no(w, 'formula signs in ordinary writing, use {=:..}: ' + o['t'])
            if o['op'] == 'note' and len(o['t']) > 44: no(w, 'too long for the board: ' + o['t'])
    for k in ('next', 'easier', 'example', 'why'):
        if u[k] and u[k] != 'practice' and u[k] not in units: no(w, '%s=%s does not exist' % (k, u[k]))
    c = u['check']
    if c:
        for p in c['right'] + c['wrong']:
            try: re.compile(p)
            except re.error as e: no(w, 'pattern %s: %s' % (p, e))
        if not c['yes'] or not c['hint']: no(w, 'a question needs ! and ~')
        if 'number' not in c and not c['right']: no(w, 'a question needs + ')
per = {}
for u in units.values(): per[u['topic']] = per.get(u['topic'], 0) + 1
for t, n in per.items():
    if n < 7: no(t, 'only %d pieces' % n)
    if sum(1 for u in units.values() if u['topic'] == t and u['check']) < n * .6: no(t, 'too few questions for the student')

# —— does every known way of asking find its own piece when that very phrase is hidden? and all of them when it is not? ——
if units:
    class Topic: UNITS = units
    bank = LB.Bank(Topic); hard = tot = 0
    for i, (uid, _t) in enumerate(bank.entries):
        phrase = (units[uid]['ask'] + [units[uid]['name']])[[j for j, e in enumerate(bank.entries) if e[0] == uid].index(i)]
        top = bank.rank(phrase)[:2]
        if top[0][1] != uid and uid not in [x[1] for x in top if x[0] > top[0][0] - .05]: no(uid, 'asked «%s» but %s answers' % (phrase, top[0][1]))
        tot += 1; hard += uid not in [x[1] for x in bank.rank(phrase, hide=i)[:2]]
    print('ways of asking %d, understood without having been written down: %d%%' % (tot, 100 - 100 * hard // tot))

# —— the board ——
pages = {}
for uid, u in units.items():
    c = u['check']; pages[uid] = u['beats'] + ([c['ask']] + c['yes'] if c else [])
    if c: pages[uid + '+hint'] = u['beats'] + [c['ask']] + c['hint'] + c['yes']
if not only:
    for q in ('2x+3=11', '5x-2=2x+10', '3x+1=8', '-x=6', 'x^2-5x+6=0', 'x^2+2x+5=0', 'x^2-4x+4=0', '2x^2+3x-1=0', '15 فیصد 240', 'مثلث 3 و 4', 'وتر 13 و ضلع 5 مثلث', 'ولتاژ 12 ولت و مقاومت 4 اوم', 'جریان 2 امپیر و مقاومت 7 اوم'):
        r = calc.solve(q); pages['calc ' + q] = r[1] if r else no('calc', q) or []
        for b in pages['calc ' + q]:
            for o in b['do']:
                if o.get('m') and arith(o['m']) is False: no('calc ' + q, o['m'])
    for t in ('eq', 'elec'):
        for k in range(4): b, c = calc.exercise(t); pages['drill %s%d' % (t, k)] = b + [c['ask']] + c['hint'] + c['yes']
fit = {k: [LB.finish(x, '') for x in copy.deepcopy(v)] for k, v in pages.items()}
if '-v' in sys.argv: json.dump({k: v for k, v in fit.items() if '+' not in k}, open('static/_pages.json', 'w', encoding='utf-8'), ensure_ascii=False)
r = subprocess.run(['node', 'tests/board_fit.mjs'], input=json.dumps(fit), capture_output=True, encoding='utf-8')
print(r.stdout.strip()[-6000:].replace('FAILS', 'board problems'), r.stderr[-800:])
if r.returncode or not re.search(r'FAILS 0', r.stdout): no('board', 'see above')
for b in bad: print('FAIL', *b, sep=' | ')
print('topics', len(per), 'pieces', len(units), 'sentences', sum(len(u['beats']) for u in units.values()))
print('FAILS', len(bad))
