"""Pointing, going back and going on (board_talk.py): does the teacher answer at the right place, and does he find his way back into the lesson?"""
import copy, os, re, sys
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, '.')
import board_talk as BT, lesson_bank as LB, topics.newton as N, topics.newton_about as A
fails = 0
def chk(n, ok, x=''):
    global fails; fails += 0 if ok else 1; print('ok  ' if ok else 'FAIL', n, '' if ok else x)
bank, T = LB.Bank(N), BT.Talk(A)
LESSON = bank.answer('قانون دوم نیوتن چیست؟', {})['beats']
class Class:
    def __init__(self, shown): self.on, self.rest, self.st = copy.deepcopy(LESSON[:shown]), copy.deepcopy(LESSON[shown:]), {}
    def say(self, q, id=None, part=None, cut=True, heard=None):
        r = T.answer(q, self.st, {'beats': self.on, 'rest': self.rest, 'cut': cut, 'point': id and {'id': 'u1_' + id, 'part': part, 'ids': []}})
        if r: b = r['beats']; self.on += b[:heard]; self.rest = b[heard:] if heard else []
        return r
c = Class(10); r = c.say('این چیست؟', 'eq', 'F')
chk('circled F: explained at F', r['kind'] == 'here' and r['beats'][0]['focus'] == 'u1_eq~F' and 'قوه' in r['beats'][0]['say'], r)
chk('what is written stands beside it', any(o.get('near') == 'u1_eq~F' for o in r['beats'][0]['do']), r)
r2 = c.say('این چیست؟', 'eq', 'F', cut=False); chk('asked again: other words', r2['beats'][0]['say'] != r['beats'][0]['say'])
r3 = c.say('بله', cut=False); chk('yes: the lesson goes on', r3['kind'] == 'resume' and r3['beats'][0].get('resume'), r3)
chk('the sentence that was cut off comes again, pointing instead of drawing', r3['beats'][0]['say'] == LESSON[9]['say'] and {o['op'] for o in r3['beats'][0]['do']} <= {'hover'}, r3['beats'][0])
chk('and then everything that was not heard yet', [b['say'] for b in r3['beats'][1:]] == [b['say'] for b in LESSON[10:]])
c = Class(8); r = c.say('کمی پس برو'); a = r['beats'][0]['say']; r = c.say('کمی پس برو', cut=False); chk('back, and further back', r['kind'] == 'back' and r['beats'][0]['say'] != a, r)
chk('going back draws nothing twice', all(o['op'] == 'hover' for b in r['beats'] for o in b['do']))
c = Class(10); r = c.say('فورمول کجاست؟'); chk('where is ..: he goes there', r['kind'] == 'where' and r['beats'][0]['focus'] == 'u1_eq', r)
r = Class(9).say('نفهمیدم'); chk('not understood in the middle: simpler, right there', r['kind'] == 'here' and r['beats'][0]['focus'], r)
chk('a new question is not his business', Class(9).say('قانون سوم نیوتن چیست؟') is None and Class(22).say('پنج', cut=False) is None)
c = Class(9); c.say('قانون سوم نیوتن چیست؟'); chk('yes to another offer does not fall back into the old lesson', (c.rest.clear(), c.say('بله', cut=False))[1] is None)
chk('back to the lesson, also later', c.say('برگردیم به درس', cut=False)['kind'] == 'resume')
bad = []
for shown in range(2, len(LESSON) + 1):                          # every single thing of the lesson can be circled, at any moment
    ids = BT.drawn(LESSON[:shown])
    for i in ids:
        if ids[i][1]['op'] == 'head': continue
        for q in ('این چیست؟', 'چرا این‌طور است؟', 'این را ساده‌تر بگویید', 'یک مثال برای این بدهید'):
            r = Class(shown).say(q, i[3:])
            if not r or r['kind'] != 'here' or r['beats'][0].get('focus') != i: bad.append((shown, i, q))
chk('every thing of the lesson can be asked about', not {(i, q) for _s, i, q in bad if q == 'این چیست؟'}, sorted({(i, q) for _s, i, q in bad if q == 'این چیست؟'}))
chk('.. also why, simpler, example', not bad, sorted({(i, q) for _s, i, q in bad})[:9])
long = [(c, k, o['t']) for c, v in A.ABOUT.items() for k, bs in v.items() for b in bs for o in b['do'] if len(o.get('t') or '') > 32]
chk('what is written between things is short', not long, long)
cues = [(c, k) for c, v in A.ABOUT.items() for k, bs in v.items() for b in bs if b['say'].count('|') != len(b['do'])]
chk('every remark is written while its words are spoken', not cues, cues)
chk('every concept says what it is', all('what' in v for v in A.ABOUT.values()) and set(A.IDS.values()) | set(A.PART.values()) <= set(A.ABOUT), set(A.IDS.values()) - set(A.ABOUT))
raw = {'say': 'x', 'do': [{'op': 'note', 't': 'سلام'}, {'op': 'eq', 'm': '3 \\times 4 = 13'}, {'op': 'text', 't': 'a'}]}
o = BT.near_ops(raw, 'f1_', 'u1_eq', {'u1_eq'}); chk('live AI: notes beside the thing, wrong sums never', [x['op'] for x in o] == ['note'] and len(raw['do']) == 1, o)
print('FAILS', fails)
