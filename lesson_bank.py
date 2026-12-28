"""Prepared pieces of a topic, chosen by what the student says. No AI, no cost, an answer in a few milliseconds.

  Bank(topic).answer(what the student said, state) -> {'beats', 'kind', 'unit', 'score'}, or None when the topic does not cover it (then the live AI answers).

`state` is a dict that belongs to one class: what was explained last, which question is open, which numbers are in use. So «چرا؟», «نفهمیدم»,
«شش» or «اگر ده کیلو باشد؟» mean something. When two pieces fit almost equally well the student is asked which one is meant, never guessed.
"""
import copy
import math
import re

SURE, MAYBE, CLOSE, NEAR, COVER = .50, .33, .05, .6, .6                       # set on the topic's own phrases (each hidden in turn), not on the exam

_SAME = {}
for _to, _from in {
    'قوه': 'نیرو نیروی نیروها قوت زور قوای', 'کتله': 'جرم کتلۀ کتلهٔ ماس', 'شتاب': 'تعجیل', 'انرشیا': 'لختی ماند اینرسی عطالت انرسیا اینرشیا انرشیای لَختی',
    'موتر': 'خودرو اتومبیل', 'بس': 'اتوبوس سرویس', 'بایسکل': 'دوچرخه', 'اسپ': 'اسب', 'کراچی': 'گاری ارابه', 'لفت': 'لیفت آسانسور اسانسور', 'برک': 'ترمز بریک',
    'لاری': 'کامیون تریلر', 'راکت': 'موشک', 'سفینه': 'فضاپیما', 'تیله': 'هل فشار', 'مهتاب': 'ماه قمر', 'کشتی': 'قایق', 'خیز': 'پرش پریدن بپرم می‌پرم بپریم می‌پریم جست', 'تصادم': 'تصادف برخورد',
    'کش': 'جذب', 'مرمی': 'گلوله', 'تفنگ': 'اسلحه', 'اصطکاک': 'اصتکاک اسطکاک', 'خلا': 'خلأ خلاء', 'عکس‌العمل': 'واکنش', 'عمل': 'کنش', 'اول': 'یکم', 'خالص': 'برآیند محصله', 'فورمول': 'فرمول',
    'سخت': 'مشکل دشوار', 'کلان': 'بزرگ', 'خرد': 'کوچک', 'ثابت': 'یکنواخت', 'نزدیک': 'لنگ', 'فرق': 'تفاوت', 'آسان': 'ساده', 'زود': 'تیز سریع تند ناگهان ناگهانی', 'گیلاس': 'لیوان', 'دسترخوان': 'سفره رومیزی',
    'افتادن': 'سقوط', 'ایستادن': 'توقف متوقف ایستاد ایستاده', 'بالا': 'بالای', 'مثال': 'نمونه', 'خلاصه': 'مرور', 'لغزیدن': 'سر'}.items():
    for _w in _from.split():
        _SAME[_w] = _to
_STEM = [(re.compile(p), s) for p, s in (
    (r'^(نمی|می|ب|ن)?‌?(ی?افت)(م|د|ی|یم|ید|ند|اد|اده|ادن|ادند|ادیم)?$', 'افتادن'), (r'^(نمی|می|ب|ن)?‌?(ایست)(م|د|ی|یم|ید|ند|اد|اده|ادن|ادند)?$', 'ایستادن'),
    (r'^(نمی|می|ب|ن)?‌?(رو|رفت)(م|د|ی|یم|ید|ند|ه|ن)?$', 'رفتن'), (r'^(نمی|می|ب|ن)?‌?(کش)(م|د|ی|یم|ید|ند|یدن|یدیم|یده|انیدن)$', 'کش'),
    (r'^(نمی|می|ب|ن)?‌?(لغز)(م|د|ی|یم|ید|ند|یدن|یده)?$', 'لغزیدن'), (r'^(نمی|می|ب|ن)?‌?(زن|زد)(م|د|ی|یم|ید|ند|ن|ه)?$', 'زدن'),
    (r'^(نمی|می|ب|ن)?‌?(حرکت)(م|ش|ی)?$', 'حرکت'), (r'^(اند|است|استند|هستند|هست|میشه|می‌شود|شود|شد|شدم|شوم|می‌شوم|می‌شویم|شدن)$', 'است'))]
_STOP = {w: .12 for w in ('را از به در با که و یا این آن هم بر پس من ما شما او است یک چی چیست یعنی چه لطفا استاد برایم بگو بگویید بده کن کنید کنم توضیح بدهید درباره مورد '
                          'خود همه هر می‌کند می‌کنند می‌کنیم کنند کند بکند دارد دارند دارم وقتی اگر بعد باید تا برای آیا همین باشد مه مرا ره چیز خوب کردن بودن کرد کرده').split()}
_STOP.update({w: .12 for w in 'درس شرح معنی یاد لطفاً می‌خواهم نفهمیدم بنویس تعریف نشان'.split()})
_STOP.update({w: .35 for w in 'چرا چطور چگونه چند چقدر کدام کجا کجاست کی همیشه حتما بیشتر زیاد زیادتر کم کمتر بسیار جسم اجسام قانون نیوتن چیزی چیزها طرف'.split()})
_SUM = set('جمع منفی ضرب تقسیم ضربدر مساوی می‌شود میشود می‌شه نتیجه حاصل عدد'.split())
_AFFIX = re.compile(r'(‌?(های|هایی|هایم|ها|یی|ترین|تر|مان|تان|شان|ام|اش|ات))$')
_DIGIT = str.maketrans('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩٫', '01234567890123456789.')


def norm(s):
    s = str(s or '').translate(_DIGIT).lower().replace('ي', 'ی').replace('ك', 'ک').replace('ۀ', 'ه').replace('هٔ', 'ه').replace('أ', 'ا').replace('إ', 'ا')
    s = re.sub('[\u064b-\u0655\u0670\u0640]', '', s)
    s = re.sub(r'f\s*=\s*m\s*[x×*.]?\s*a\b', ' قوه کتله ضرب شتاب ', s)
    s = re.sub(r'\bاف\b', 'قوه', s) if re.search(r'\bاف (مساوی|برابر)', s) else s
    s = re.sub(r'عکس[ ‌]*العمل', 'عکس‌العمل', s)
    s = re.sub(r'(قانون) (نمبر|شماره) ', r'\1 ', s)
    s = re.sub(r'(قوانین|(هر )?(سه|چند) قانون|قانون‌? ?های)(?! (قوه|انرشیا))', 'قوانین', s)
    s = re.sub(r'(\S+) (برابر|چند)(?= (شود|کنیم|کنم|شد|کند|می‌?شود|بسازیم|کم|زیاد|قوه|کتله|شتاب))', r'چندبرابر', s)
    s = re.sub(r'هم[ ‌]جهت', 'هم‌جهت', s)
    s = re.sub(r'\b(ن?می|بی) (?=\S)', r'\1‌', s)
    s = re.sub(r'(\S) (ها|های|هایی|تر|ترین)\b', r'\1‌\2', s)
    s = re.sub(r"[^\w\u200c.=/ ]|_", ' ', s)
    return re.sub(r'\s+', ' ', s).strip(' .')


def tokens(s):
    out = []
    s = re.sub(r'قانون (اول|یکم|یک|1|دوم|دو|2|سوم|سه|3)(?= |$)', lambda m: 'قانون‌' + {'ا': '1', 'ی': '1', '1': '1', 'د': '2', '2': '2', 'س': '3', '3': '3'}[m.group(1)[0]], norm(s))
    for w in s.replace('=', ' ').split():
        w = w.strip('.‌')
        if re.match(r'قانون‌\d$', w) or w in ('قوانین', 'چندبرابر', 'هم‌جهت'):
            out.append(w)
            continue
        for form in (w, _AFFIX.sub('', w)):
            if form in _SAME:
                w = _SAME[form]
                break
        else:
            for p, stem in _STEM:
                if p.match(w):
                    w = stem
                    break
            else:
                t = _AFFIX.sub('', w)
                w = t if len(t) >= 3 and w not in _STOP else w
        if w:
            out.append(w)
    return out


def _grams(w):
    w = '^' + w.replace('‌', '') + '$'
    return {w[i:i + 2] for i in range(len(w) - 1)}


# ───────── numbers a student says ─────────
_N = {w: i for i, w in enumerate('صفر یک دو سه چهار پنج شش هفت هشت نه ده یازده دوازده سیزده چهارده پانزده شانزده هفده هجده نزده'.split())}
_N.update({w: (i + 2) * 10 for i, w in enumerate('بیست سی چهل پنجاه شصت هفتاد هشتاد نود'.split())})
_N.update({'نوزده': 19, 'صد': 100, 'یکصد': 100, 'دوصد': 200, 'دویست': 200, 'سه‌صد': 300, 'سیصد': 300, 'سه‌صد': 300, 'چهارصد': 400, 'پنجصد': 500, 'پنج‌صد': 500, 'پانصد': 500,
           'ششصد': 600, 'شش‌صد': 600, 'هفتصد': 700, 'هفت‌صد': 700, 'هشتصد': 800, 'هشت‌صد': 800, 'نهصد': 900, 'نه‌صد': 900})


def digits(s):
    """«بیست و پنج نیوتن» -> «25 نیوتن»"""
    out, cur, ws = [], None, norm(s).split()
    i = 0
    while i < len(ws):
        w = re.sub(r'(مین|م)$', '', ws[i]) if ws[i] in ('یکم', 'دوم', 'سوم') and False else ws[i]
        if w in _N and not (w == 'نه' and (i == 0 or cur is None and not (i + 1 < len(ws) and re.match('کیلو|نیوتن|متر|ضرب', ws[i + 1])))):
            v = _N[w]
            cur = v if cur is None else cur + v
            if i + 2 < len(ws) and ws[i + 1] == 'و' and (ws[i + 2] in _N or ws[i + 2] == 'نیم'):
                if ws[i + 2] == 'نیم':
                    cur += .5
                    i += 2
                else:
                    i += 1
            elif i + 1 < len(ws) and ws[i + 1] == 'هزار':
                pass
            else:
                out.append('%g' % cur)
                cur = None
        elif w == 'هزار':
            out.append(str(int((cur or 1) * 1000)))
            cur = None
        elif w == 'نیم' and i + 1 < len(ws):
            out.append('0.5')
        else:
            if cur is not None:
                out.append('%g' % cur)
                cur = None
            out.append(w)
        i += 1
    if cur is not None:
        out.append('%g' % cur)
    return ' '.join(out)


_UNIT = {'m': r'(?:کیلو ?‌?گرام\w*|کیلو\w*|kg)', 'F': r'(?:نیوتن\w*|n)\b', 'a': r'(?:متر بر ثانیه(?: مربع| به توان 2)?|m/s2?)'}
_WORD = {'m': r'(?:کتله|جرم|\bm\b)', 'F': r'(?:قوه|نیرو\w*|\bf\b)', 'a': r'(?:شتاب\w*|تعجیل|\ba\b)'}


def quantities(s):
    """{'F':.., 'm':.., 'a':..} for what is really said: by its unit first, else by the name right before the number."""
    s, out, used = digits(s), {}, []
    num = r'(\d+(?:\.\d+)?)'
    for k in 'amF':
        for m in re.finditer(num + r' ?' + _UNIT[k], s):
            if k not in out and not (k == 'F' and re.search('n$', m.group(0)) and not re.search(r'\dn$| n$|نیوتن', m.group(0))):
                out[k] = float(m.group(1))
                used.append(m.span(1))
    for k in 'Fma':
        if k in out:
            continue
        for m in re.finditer(_WORD[k] + r'(?:\s*=\s*|\s+(?:آن |اش |جسم )?(?:مساوی |برابر )?(?:به |با |از )?)' + num, s):
            if all(m.end(1) <= a or m.start(1) >= b for a, b in used):
                out[k] = float(m.group(1))
                used.append(m.span(1))
                break
    return out


# ───────── small talk of a class ─────────
_ASKS = re.compile(r'چرا|چیست|چطور|چگونه|یعنی چ|چی|کدام|چند|چقدر|توضیح|فرق|اگر|؟')
_SAY = {k: re.compile(p) for k, p in {
    'greet': r'^(سلام|درود|صبح بخیر|روز بخیر|چطور هستید|چطور استی)( .{0,24})?$',
    'thanks': r'^(خیلی |بسیار |زیاد )?(تشکر|ممنون|سپاس|زنده باشید|مرسی)( .{0,24})?$',
    'dont': r'^(من |مه |هیچ |هنوز )*(نمی‌?فهمم|نفهمیدم|نمی‌?دانم|نمیدانم|نمیفهمم|متوجه نشدم|یاد نگرفتم|یاد ندارم|گیج شدم)|(ساده|آسان)‌?(تر)? (بگو|توضیح)|^(ساده|آسان)‌?تر\b|سخت بود|مشکل بود',
    'again': r'^(یک بار |یکبار )?(دیگر |دوباره|تکرار|باز )(.{0,18})$|^از سر\b',
    'example': r'^(یک |لطفا |می‌شود )*(مثال|نمونه)( دیگر| بده| بدهید| بزن| بگو| بگویید| بیاور)*$|^مثلا$',
    'why': r'^(خوب |اما |ولی |پس )*چرا( این‌?طور| اینطور| این طور)?( است| شد| می‌شود)?$|^(دلیلش|علتش) چیست$',
    'next': r'^(خوب |بله |بلی )*(بعدی|ادامه|برویم|بریم|پیش برو|درس بعدی|ادامه بده|ادامه بدهید|برویم بعدی)( .{0,16})?$',
    'nothing': r'^(نه|نخیر|نی|خیر)( .{0,30})?$|سوال ندارم|سوالی ندارم|^فهمیدم|^یاد گرفتم|^درست است$|^خوب$',
    'yes': r'^(بله|بلی|آره|ها|آری|دارم|سوال دارم)( .{0,12})?$',
    'practice': r'(تمرین|سوال|سؤال|امتحان|آزمون)( دیگر)? ?(بده|بدهید|بپرس|بپرسید|بگیر|بگیرید|می‌خواهم|کن|طرح)|^(یک |چند )?(تمرین|سوال)( دیگر| بعدی)?$|از من .*(بپرس|سوال)'}.items()}


_OFFER = ('سؤال دیگری دارید، یا برویم به %s؟', 'اگر چیزی سخت بود، همین حالا بگویید. اگر نه، برویم به %s؟', 'تا اینجا خوب بود؟ می‌خواهید %s را هم ببینیم؟')
_MORE = ('سؤال دیگری دارید؟', 'هر چه در دل دارید بپرسید، من همین‌جا هستم.', 'کجایش هنوز سخت است؟ بگویید، از راه دیگر می‌گویم.')


class Bank:
    def __init__(self, topic):
        self.t, self.units = topic, topic.UNITS
        self.entries = []                                       # (unit, tokens) for every known way of asking
        for u in self.units.values():
            for p in u['ask'] + [u['name']]:
                self.entries.append((u['id'], tokens(p)))
        docs = {}
        for uid, ts in self.entries:
            for w in set(ts):
                docs.setdefault(w, set()).add(uid)
        n = len(self.units)
        self.weight = {w: _STOP.get(w, .45 + math.log(n / len(us)) / math.log(n)) for w, us in docs.items()}
        self.spoken = {w for u in self.units.values() for b in u['beats'] for w in tokens(b['say'].replace('|', ''))}
        self.other = {x for w in getattr(topic, 'OTHER', ()) for x in tokens(w)}
        # every phrase and every piece as a bundle of words and neighbouring words
        self.vecs = [self.vec(ts) for _u, ts in self.entries]
        self.sums = {}
        for (u, _t), v in zip(self.entries, self.vecs):
            c = self.sums.setdefault(u, {})
            for k, x in v.items():
                c[k] = c.get(k, 0) + x
        self.vocab = [(w, _grams(w)) for w in docs if len(w) > 3 and w not in _STOP]

    # —— which piece ——
    def w(self, t):
        if t in self.other and t not in self.weight:
            return 4
        return self.weight.get(t) or _STOP.get(t) or (.9 if t in self.spoken else 1.5)      # a word the topic never uses speaks against it

    def vec(self, ts):
        v = {t: self.w(t) for t in set(ts)}
        c = [t for t in ts if self.w(t) > .13]
        for a, b in zip(c, c[1:]):
            v[a + ' ' + b] = .55 * math.sqrt(self.w(a) * self.w(b))
        n = math.sqrt(sum(x * x for x in v.values())) or 1
        return {k: x / n for k, x in v.items()}

    def read(self, q):
        out = []
        for t in tokens(q):
            if t not in self.weight and t not in _STOP and t not in self.spoken and t not in self.other and len(t) > 3:
                g = _grams(t)                                   # misheard or misspelled: the nearest word of the topic, if it is really near
                best = max(((2 * len(g & h) / (len(g) + len(h)), w) for w, h in self.vocab), default=(0, ''))
                if best[0] >= .72:
                    t = best[1]
            out.append(t)
        return out

    def rank(self, q, hide=None):
        v, best = self.vec(self.read(q)), {}
        text = norm(q)
        law = next((n for n, p in ((1, r'قانون (اول|یکم|1\b|یک\b)'), (2, r'قانون (دوم|2\b|دو\b)'), (3, r'قانون (سوم|3\b|سه\b)')) if re.search(p, text)), 0)
        for i, (uid, e) in enumerate(zip((u for u, _t in self.entries), self.vecs)):
            if i != hide:
                best[uid] = max(best.get(uid, 0), sum(x * e.get(k, 0) for k, x in v.items()))
        for uid in best:                                        # the nearest phrase, and how well the piece as a whole fits
            c = self.sums[uid]
            if hide is not None and self.entries[hide][0] == uid:
                c = {k: x - self.vecs[hide].get(k, 0) for k, x in c.items()}
            n = math.sqrt(sum(x * x for x in c.values())) or 1
            best[uid] = NEAR * best[uid] + (1 - NEAR) * min(1, 1.6 * sum(x * c.get(k, 0) for k, x in v.items()) / n)
            known = sum(x for k, x in v.items() if ' ' not in k and c.get(k, 0) > 1e-9) / (sum(x for k, x in v.items() if ' ' not in k) or 1)
            best[uid] *= 1 - COVER + COVER * known               # words of the student this piece has never heard speak against it
            if law and self.units[uid]['law'] and self.units[uid]['law'] != law:
                best[uid] *= .5
        return sorted(((s, u) for u, s in best.items()), reverse=True)

    # —— building the answer ——
    def make(self, st, beats, kind, unit=None, score=1.0, keep=False, extra=()):
        """keep: these beats go on with the drawing that is already there, so they use its names."""
        if not keep:
            st['n'] = st.get('n', 0) + 1
            st['pre'] = 'u%d_' % st['n']
        out = []
        for b in copy.deepcopy(list(beats) + list(extra)):
            out.append(dict(finish(b, st['pre']), u=unit))      # u: the piece it belongs to
        return {'beats': out, 'kind': kind, 'unit': unit, 'score': round(score, 2)}

    def offer(self, st, unit):
        nxt = unit and unit.get('next')
        st['offer'] = nxt
        name = 'یک تمرین' if nxt == 'practice' else self.units[nxt]['name'] if nxt else ''
        st['turn'] = k = st.get('turn', -1) + 1                          # not the same words every time
        say = _OFFER[k % len(_OFFER)] % name if name else _MORE[k % len(_MORE)]
        return {'say': say, 'do': [], 'ask': True}

    def teach(self, st, uid, score=1.0, lead=None):
        if uid == 'practice':
            return self.practice(st)
        u, was = self.units[uid], self.units.get(st.get('unit'))
        side = self.side(st, uid, was)
        st.update(unit=uid, tries=0, options=None, offer=None, check=u['check'], params=u.get('params'), solved=False)
        beats = list(u['beats'])
        if lead:
            beats.insert(1, {'say': lead, 'do': []})
        beats.append(u['check']['ask'] if u['check'] else self.offer(st, u))
        st.setdefault('seen', []).append(uid)
        out = self.make(st, beats, 'teach', uid, score)
        if out['beats'][0].get('page') is True:
            out['beats'][0]['page'] = side
        return out

    def side(self, st, uid, was):
        """Where on the endless board does it go? Below: the next step of the same thing · right: easier or earlier · up: the larger picture · 'new', left: something else"""
        if not st.get('n'):
            return True
        u = self.units[uid]
        if was and uid == was.get('easier'):
            return 'right'
        if was and uid == was.get('why'):
            return 'up'
        kin = lambda x: x.get('topic') or x['law'] or x['id']
        return True if was and kin(u) == kin(was) or not was and st.get('unit') == 'practice' else 'new'

    def practice(self, st):
        cur = (self.units.get(st.get('unit')) or {}).get('topic') or st.get('topic')
        st['topic'] = cur
        beats, check = self.t.exercises(cur, st.get('seen', ())) if hasattr(self.t, 'TOPICS') else self.t.exercises()
        st.update(unit='practice', tries=0, options=None, offer=None, check=check, params=check['params'], solved=False)
        return self.make(st, beats + [check['ask']], 'practice', 'practice')

    def checked(self, st, q):
        """The student answers the open question. None: it was not an answer."""
        c, n = st['check'], digits(q)
        both = norm(q) + ' ' + n
        unit = self.units.get(st.get('unit'))
        hit = lambda ps: any(re.search(p, x) for p in ps for x in (norm(q), n))
        if 'number' in c:
            got = re.findall(r'(?<![\d)])-?\d+(?:\.\d+)?', re.sub('منفی ', '-', n) if c['number'] < 0 or '-' in q or 'منفی' in n else n)
            ok = bool(got) and abs(float(got[-1]) - c['number']) < .02
            bad = bool(got) and not ok
        else:
            ok, bad = hit(c['right']), hit(c['wrong'])
        if not ok and not bad and not _SAY['dont'].search(both) and not (_SAY['nothing'].search(norm(q)) or _SAY['yes'].search(norm(q))):
            return None
        if ok:
            st['check'] = None
            nxt = unit or {'next': 'practice'}
            return self.make(st, c['yes'], 'right', st.get('unit'), keep=True, extra=[self.offer(st, nxt)])
        st['tries'] = st.get('tries', 0) + 1
        if st['tries'] >= 3:                                    # two hints were not enough: tell it kindly
            st['check'] = None
            say = [dict(b, say=re.sub(r'^(آفرین|درست است|درست|دقیقاً)[!،]? ?', '', b['say'])) for b in c['yes']]
            say[0]['say'] = 'پروا ندارد، با هم ببینیم. ' + say[0]['say']
            if 'number' in c and c.get('params'):
                return self.make(st, self.t.solve(c['params']), 'told', st.get('unit'), extra=[self.offer(st, unit or {'next': 'practice'})])
            return self.make(st, say, 'told', st.get('unit'), keep=True, extra=[self.offer(st, unit)])
        return self.make(st, c['hint'], 'hint', st.get('unit'), keep=True)

    def answer(self, q, st):
        n, words = norm(q), norm(q).split()
        unit = self.units.get(st.get('unit'))
        if not words:
            return None
        # 1. the student was asked which of two things is meant
        if st.get('options'):
            a, b = st['options']
            pick = a if re.search(r'^(اول|یک|1)', n) else b if re.search(r'^(دوم|دو|2)', n) else None
            if not pick:
                r = dict((u, s) for s, u in self.rank(q))
                if max(r.get(a, 0), r.get(b, 0)) >= .3 and abs(r.get(a, 0) - r.get(b, 0)) > .02:
                    pick = a if r.get(a, 0) > r.get(b, 0) else b
            st['options'] = None
            if pick:
                return self.teach(st, pick)
        # 2. an answer to the open question
        asks = bool(_ASKS.search(n)) or '؟' in q or '?' in q
        if st.get('check') and len(words) <= 12 and (not asks or len(words) <= 3 and not re.search('چرا|چطور|چیست', n)):
            r = self.checked(st, q)
            if r:
                return r
        # 3. a calculation, or new numbers for the last one
        got = quantities(q) if hasattr(self.t, 'solve') else {}
        if hasattr(self.t, 'calc'):
            r = self.t.calc(q)
            if r:
                st.update(unit=None, topic=r[0], check=None, tries=0, options=None, solved=False, offer='practice')
                return self.make(st, r[1], 'solve', 'solve:' + r[0], extra=[self.offer(st, {'next': 'practice'})])
        if len(got) == 2 and (asks or re.search(r'حساب|پیدا|حل|چن', n)):
            r = self.t.solve(got)
            if r:
                st.update(unit='l2_example', params=got, check=None, tries=0, options=None, solved=True)
                return self.make(st, r, 'solve', 'solve', extra=[self.offer(st, self.units['l2_example'])])
        if len(got) == 1 and st.get('params') and (re.search(r'اگر|حالا|باشد', n)) and len(words) <= 12:
            p = dict(st['params'])
            p.update(got)
            if len(p) == 3:                                     # what was the result before is worked out again
                p = {k: v for k, v in p.items() if k in got or k in st['params']}
                first = [k for k in st['params'] if k not in got]
                p = {**got, first[0]: st['params'][first[0]]}
            r = self.t.solve(p)
            if r:
                st.update(unit='l2_example', params=p, check=None, tries=0, solved=True)
                return self.make(st, r, 'solve', 'solve', extra=[self.offer(st, self.units['l2_example'])])
        # 4. the small words of a class
        said = next((k for k, p in _SAY.items() if p.search(n)), None)
        if said == 'greet':
            return self.make(st, [{'say': getattr(self.t, 'HELLO', 'سلام! خوش آمدید. امروز قانون‌های نیوتن را با هم کار می‌کنیم. از کدام شروع کنیم؟'), 'do': [], 'ask': True}], 'talk')
        if said == 'thanks':
            return self.make(st, [{'say': 'خواهش می‌کنم! هر وقت سؤال داشتید، بپرسید.', 'do': []}], 'talk', keep=bool(st.get('pre')))
        if said == 'practice':
            return self.practice(st)
        if unit or st.get('unit') == 'practice':
            if said == 'dont':
                seen = st.get('seen') or []
                other = next((x for x in ((unit or {}).get('easier'), (unit or {}).get('example'), (unit or {}).get('why'), 'l2_easy') if x and x not in seen[-3:]), None)
                return self.teach(st, other or st['unit'], lead='پروا ندارد. از راه دیگری نشان می‌دهم.')
            if said == 'again':
                if st.get('solved'):
                    return self.make(st, self.t.solve(st['params']), 'solve', 'solve', extra=[self.offer(st, self.units['l2_example'])])
                return self.teach(st, st['unit'])
            if said == 'example':
                return self.teach(st, (unit or {}).get('example') or (unit or {}).get('next') or 'practice')
            if said == 'why' and unit and unit['why']:
                return self.teach(st, unit['why'])
            if said == 'next' or (said == 'nothing' and st.get('offer')):
                return self.teach(st, st.get('offer') or (unit or {}).get('next') or 'practice')
            if said == 'yes' and st.get('offer'):
                if re.search('سوال|دارم', n):
                    return self.make(st, [{'say': 'بفرمایید، می‌شنوم.', 'do': [], 'ask': True}], 'talk', keep=True)
                return self.teach(st, st['offer'])
            if said == 'nothing':
                return self.make(st, [{'say': 'خوب است. هر وقت خواستید، بپرسید.', 'do': []}], 'talk', keep=True)
        # 5. a question about the topic
        if self.foreign(q):
            return None
        r = self.rank(q)
        if r and r[0][0] < SURE and len({t for t in self.read(q) if t not in _STOP}) <= 1:      # «هوا چطور است؟»: one loose word is no question about the topic
            return None
        if len(r) > 1 and r[0][0] >= MAYBE and self.units[r[0][1]]['easier'] == r[1][1]:      # a piece and its own simple version: no need to ask
            return self.teach(st, r[0][1], r[0][0])
        if not r or r[0][0] < MAYBE:
            return None
        st['top'] = r[0][0]
        if r[0][0] >= SURE and (len(r) < 2 or r[0][0] - r[1][0] >= CLOSE or r[0][0] > .93):
            return self.teach(st, r[0][1], r[0][0])
        if len(r) > 1 and r[1][0] >= MAYBE and r[0][0] - r[1][0] < CLOSE:
            return self.which(st, r)
        if r[0][0] >= SURE:
            return self.teach(st, r[0][1], r[0][0])
        return self.which(st, r) if len(r) > 1 else None

    def foreign(self, q):
        """Plain sums, somebody else's law («قانون دوم مندل»), or one known word beside an unknown one («دیوار چین»)."""
        ws = digits(q).split()
        if ws and all(re.match(r'[\d.x=/+*-]+$', w) or w in _STOP or w in _SUM or w == 'چندبرابر' for w in ws) and re.search(r'\d', ' '.join(ws)) and any(w in _SUM or re.search(r'[x=/+*]', w) for w in ws):
            return True
        ts = self.read(q)
        new = [t for t in ts if t not in self.weight and t not in _STOP and t not in self.spoken and not re.match(r'[\d.]+$', t)]
        for a, b in zip(ts, ts[1:]):
            if re.match(r'قانون‌\d$|قانون$', a) and b in new:
                return True
        return bool(new) and len({t for t in ts if t not in _STOP and t not in new and not re.match('قانون‌', t)}) <= 1 and not any(re.match('قانون‌', t) for t in ts)

    def which(self, st, r):
        a, b = r[0][1], r[1][1]
        st['options'] = [a, b]
        return self.make(st, [{'say': 'می‌خواهم درست بفهمم. منظورتان %s است، یا %s؟' % (self.units[a]['name'], self.units[b]['name']), 'do': [], 'ask': True}],
                         'which', '%s/%s' % (a, b), r[0][0], keep=bool(st.get('pre')))

    def unsure(self, q, st):
        """There is no live AI to hand the question to: say so plainly."""
        return self.make(st, [{'say': 'این سؤال بیرون از درس امروز ما است. دربارهٔ قانون‌های نیوتن هر چه می‌خواهید، بپرسید.', 'do': [], 'ask': True}], 'outside', keep=bool(st.get('pre')))


class Library:
    """Several banks behind one door. The class stays with the bank it is in, unless another one knows the question clearly better."""
    def __init__(self, *topics):
        self.banks = [Bank(t) for t in topics]

    def answer(self, q, st):
        cur = st.get('lib', len(self.banks) - 1)
        old, best = copy.deepcopy(st), None
        for i in [cur] + [i for i in range(len(self.banks)) if i != cur]:
            s = copy.deepcopy(old) if i == cur else {k: v for k, v in old.items() if k in ('n', 'pre', 'turn')}
            s.pop('top', None)
            a = self.banks[i].answer(q, s)
            if not a:
                continue
            if i == cur and not s.get('top') and a['kind'] != 'which':      # an answer, a small word, a calculation: it belongs to this class
                best = (9, a, s, i)
                break
            v = a['score'] + (.04 if i == cur else 0) - (.3 if a['kind'] == 'which' else 0) + (5 if a['kind'] == 'solve' else 0)
            if a['kind'] not in ('talk', 'practice') and (best is None or v > best[0]):
                best = (v, a, s, i)
        if not best:
            return None
        st.clear()
        st.update(best[2], lib=best[3])
        return best[1]

    def unsure(self, q, st):
        return self.banks[0].make(st, [{'say': 'این سؤال را هنوز آماده ندارم. دربارهٔ ریاضی، فزیک، کیمیا یا بیولوژی چیز دیگری بپرسید.', 'do': [], 'ask': True}], 'outside', keep=bool(st.get('pre')))


def finish(b, pre):
    """Cues out of the sentence, and names that are different in every answer."""
    parts = b['say'].split('|')
    b['say'], cues, n = ''.join(parts), [], 0
    for p in parts[:-1]:
        n += len(p)
        cues.append(n)
    for op, c in zip([o for o in b['do'] if 'cue' not in o], cues):
        op['cue'] = c
    for op in b['do']:
        for k in ('id', 'of', 'a', 'b', 'near', 'on'):
            if isinstance(op.get(k), str) and op[k]:
                op[k] = pre + op[k]
            elif isinstance(op.get(k), list):
                op[k] = [pre + t for t in op[k]]
        if op.get('target') and op['target'] != 'all':
            op['target'] = [pre + t for t in op['target']] if isinstance(op['target'], list) else pre + op['target']
    return b
