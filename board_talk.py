"""What a student can say while the teacher stands at the board, apart from a new question (lesson_bank.py) - and what he then does WITH THE BOARD.
No AI, no cost. It works on whatever stands there, so it serves every lesson, not only the prepared ones that have an ABOUT list.

  the student ...                                       the teacher ...
  circles something and asks (what, why, easier ..)     goes there, hovers over it, writes the answer beside it (ABOUT list), or says once more the
                                                        sentence that drew it; then asks whether to go on
  «کمی پس برو», «چه گفتید؟», «دوباره»                     goes back to the last things he said and points at them while he repeats them; again = further back
  «قوه کجاست؟», «فورمول را نشان بده»                      goes to the place where it is written
  «نفهمیدم» in the middle of a lesson                   says the thing he was just at in a simpler way, right there
  «ادامه بده», «بله», «فهمیدم» after such a detour        repeats the sentence that was cut off, pointing at what is already drawn, and goes on
  «برگردیم به درس»                                       the same, also when another subject came in between

`now` = {'beats': what is on the board, 'point': {id, part, ids} or None, 'rest': beats never heard, 'cut': was he interrupted in the middle of a sentence}
state (one class): 'rest' the parked lesson, 'back' how far he went back, 'told' what was already said about a thing, 'ready' he asked «shall we go on?»
"""
import copy
import re

import lesson_bank as LB

_P = {k: re.compile(p) for k, p in {
    'back': r'(کمی|یک کم|لطفا|یکبار|یک بار)? ?(پس|عقب) (برو|بروید|بیا|بیایید|بگرد|رو)|^(برگرد|برگردید|به عقب|قبلی|قبلی را|پیشتر)( .{0,14})?$|(چه|چی) (گفتی|گفتید|می‌گفتید)|آخری را|(همین|این|آن) (را |قسمت |جمله ).{0,8}(دوباره|یک بار دیگر|تکرار)|نشنیدم|^(دوباره|باز|تکرار)( .{0,14})?$|^یک ?بار دیگر( .{0,12})?$',
    'lesson': r'(برگرد|برگردیم|پس برویم|برویم) (پس )?(به|سر|بر) ?(همان |سر )?درس|درس را ادامه|از همان‌? ?جا (ادامه|شروع)',
    'where': r'کجاست|کجا (است|نوشت|بود)|نشان (بده|بدهید|بتی|بتید)|کدامش بود',
    'go': r'^(خوب |بله |بلی |آره |ها )*(ادامه|پیش برو|برویم|بریم|بعدی)( .{0,18})?$|^(بله|بلی|آره|ها|آری|خوب|درست است|درست|فهمیدم|روشن شد|یاد گرفتم|نه|نخیر|نی|سوال ندارم|سوالی ندارم)( .{0,20})?$',
    'dont': r'نفهمیدم|نمی‌?فهمم|نمی‌?دانم|متوجه نشدم|گیج شدم|سخت (است|بود)|مشکل (است|بود)',
    'easy': r'ساده|آسان|نفهمیدم|نمی‌?فهمم|متوجه نشدم', 'why': r'چرا|دلیل|علت|از خاطر چه', 'example': r'مثال|نمونه|مثلا', 'unit': r'واحد|با چی اندازه',
    'what': r'چیست|چی است|این چی|یعنی|معنا|معنی|توضیح|بیشتر|چه است|درباره'}.items()}
_THIS = set('این آن همین همان را چرا چیست چی چه است یعنی این‌طور اینطور ساده آسان بگویید بگو بده بدهید یک مثال برای لطفا دوباره بیشتر توضیح معنا معنی کنید کن اینجا آنجا از به در هم دیگر شد واحد نفهمیدم نمی‌فهمم شما'.split())
_ASKED = ('روشن شد؟ ادامه بدهم؟', 'حالا چطور؟ برویم پیش؟', 'خوب شد؟ درس را ادامه بدهیم؟')
_BACK = ('خوب، کمی پس می‌رویم.', 'یک قدم دیگر هم پس برویم.', 'باز هم پیش‌تر.')
_KEEP = ('id', 'of', 'a', 'b', 'near', 'target', 'on')


def drawn(beats):
    """{id: (number of its beat, its op)} of what is still there"""
    out = {}
    for i, b in enumerate(beats):
        for o in b.get('do') or []:
            if o.get('op') == 'erase':
                for t in ([o['target']] if isinstance(o.get('target'), str) else o.get('target') or []):
                    out = {} if t == 'all' else {k: v for k, v in out.items() if k != t}
            elif o.get('id') and o.get('op') not in ('hover', 'motion', 'look', 'spot', 'zoom'):
                out[o['id']] = (i, o)
    return out


def bare(i):
    return re.sub(r'^[a-z]+\d+_', '', str(i or ''))


def words_of(o):
    return ' '.join(str(o.get(k) or '') for k in ('t', 'en', 'm'))


class Talk:
    def __init__(self, about=None):
        self.about = about                                      # a module with ABOUT, NAMES, PART, IDS, WORDS

    # —— pieces ——
    def beat(self, say, do=(), **kw):
        return dict(say=say, do=list(do), **kw)

    def replay(self, beats, ids, first=None):
        """The same sentences once more. Nothing is drawn twice: the chalk goes over what each sentence once drew."""
        out = []
        for b in beats:
            if not b.get('say'):
                continue
            mine, seen = [], set()
            for o in b.get('do') or []:
                t = o.get('id') if o.get('id') in ids else o.get('of') if isinstance(o.get('of'), str) else o.get('near') if isinstance(o.get('near'), str) else None
                if t and bare_id(t) in ids and t not in seen:
                    seen.add(t)
                    mine.append(dict(op='hover', of=t, **({'cue': o['cue']} if isinstance(o.get('cue'), (int, float)) else {})))
            say = (first + ' ' + b['say']) if first and not out else b['say']
            shift = len(say) - len(b['say'])
            for h in mine:
                if 'cue' in h:
                    h['cue'] += shift
            out.append(self.beat(say, mine, **({'focus': mine[0]['of']} if mine else {})))
        return out

    def concept(self, pid, part, op, unit):
        a = self.about
        if not a or str(unit or '').split(':')[0] not in a.UNITS:
            return None
        t = str(part or '')
        if t in a.PART:
            return a.PART[t]
        own = bare(pid) if unit == 'l2' else ''
        if not part and own in a.IDS:
            return a.IDS[own]
        if not part and op.get('op') == 'eq':
            return 'calc' if re.search(r'\d', str(op.get('m'))) else 'eq'
        if re.search(r'[\d۰-۹].*kg', t):
            return 'm'
        text = t or words_of(op)
        hit = next((c for w, c in a.WORDS if w in text), None)
        if hit:
            return hit
        if own in a.IDS:
            return a.IDS[own]
        art = str(op.get('art') or '')
        return 'ground' if op.get('op') == 'ground' or str(pid).split('_')[-1].startswith('ground') else 'girl' if art.startswith('push') else {'crate': 'box', 'truck': 'truck'}.get(art)

    def here(self, st, pid, part, kind, ids, beats):
        """An answer that is written beside the thing itself."""
        op = ids[pid][1]
        at = pid + ('~' + part if part else '')
        st['h'] = n = st.get('h', 0) + 1
        c = self.concept(pid, part, op, beats[ids[pid][0]].get('u'))
        told = st.setdefault('told', {}).setdefault(at, [])
        pool = self.about.ABOUT.get(c) if c else None
        if pool:
            order = [kind] + [k for k in ('what', 'easy', 'example', 'why', 'unit') if k != kind]
            pick = next((k for k in order if k in pool and k not in told), None)
            if pick is None:
                told.clear()
                pick = kind if kind in pool else 'what'
            told.append(pick)
            pre, out = 'h%d_' % n, []
            for b in copy.deepcopy(pool[pick]):
                b = LB.finish(b, pre)
                for o in b['do']:
                    for k in _KEEP:
                        if o.get(k) == pre + '@':
                            o[k] = at
                b['do'].insert(0, dict(op='hover', of=at, cue=0))
                out.append(dict(b, focus=at))
            return out, pick == kind or kind == 'what'
        b = beats[ids[pid][0]]                                  # not in the list: the sentence that drew it says what it is
        if kind == 'what' and b.get('say') and 'replay' not in told:
            told.append('replay')
            return [dict(self.replay([b], ids, 'این را گفتم:')[0], focus=at)], True
        return None, False

    def ask_on(self, st):
        st['t'] = t = st.get('t', -1) + 1
        st['ready'] = True
        return self.beat(_ASKED[t % len(_ASKED)], ask=True) if st.get('rest') else self.beat('چیز دیگری را هم خط بکشید، یا بپرسید.', ask=True)

    def resume(self, st, now):
        rest, ids = st.pop('rest', None) or [], drawn(now['beats'])
        st.pop('ready', None)
        st['back'] = 0
        if not rest:
            return None
        out = [copy.deepcopy(b) for b in rest]
        if out and out[0].pop('again', None):
            out[0] = self.replay([out[0]], ids)[0] if self.replay([out[0]], ids) else out[0]
            out[0].pop('focus', None)
        home = st.get('home')
        out[0]['resume'] = home if home in ids else True
        return out

    # —— what was said ——
    def answer(self, q, st, now):
        """None: this is not for him, the question goes on to the prepared lessons or to the live AI."""
        n, beats, ids = LB.norm(q), now['beats'], drawn(now['beats'])
        fresh = now.get('rest') or []
        if fresh or now.get('cut'):                             # he was interrupted: keep what he had not said yet
            parked = [copy.deepcopy(b) for b in fresh]
            if now.get('cut') and beats and beats[-1].get('say'):
                parked.insert(0, dict(copy.deepcopy(beats[-1]), again=True))
            if not st.get('ready'):                            # (while he answers something in between, the lesson behind it stays parked)
                st['rest'] = parked
                st['home'] = next((i for i in reversed(list(ids)) if not i.startswith('h')), None)
                st['back'] = 0
        live, ready = bool(fresh or now.get('cut')), st.pop('ready', None)      # a detour that ended with «shall we go on?», or a lesson cut off just now
        pt = now.get('point') or {}
        pid = pt.get('id') if pt.get('id') in ids else next((i for i in pt.get('ids') or [] if i in ids), None)
        kind = next((k for k in ('why', 'example', 'unit', 'easy', 'what') if _P[k].search(n)), None)
        own = [t for t in n.split() if t not in _THIS]           # words of its own: more than «what is this?»
        if pid and (kind or not own) and len(own) <= 2:
            part = pt.get('part') if pid == pt.get('id') else None
            a, _ = self.here(st, pid, part, kind or 'what', ids, beats)
            if a:
                return self.done(a + [self.ask_on(st)], 'here', bare(pid))
        if pid:
            return None                                         # a real question about it: the live AI, told what was circled
        if _P['lesson'].search(n) and st.get('rest'):
            r = self.resume(st, now)
            return self.done([self.beat('خوب، برمی‌گردیم به درس.')] + r, 'resume')
        if _P['back'].search(n):
            said = [b for b in beats if b.get('say') and not b.get('ask') and not b.get('side')]
            if said:
                k = st['back'] = min(st.get('back', 0) + 1, (len(said) + 1) // 2)
                part = said[max(0, len(said) - 2 * k):][:2]
                return self.done(self.replay(part, ids, _BACK[min(k, 3) - 1]) + [self.ask_on(st)], 'back')
        if _P['where'].search(n):
            t = self.find(q, ids)
            if t:
                b = beats[ids[t][0]]
                return self.done([self.beat('اینجاست.', [dict(op='hover', of=t, cue=0), dict(op='mark', target=t, style='circle', color='orange')], focus=t)]
                                 + ([] if not b.get('say') else self.replay([b], ids)) + [self.ask_on(st)], 'where', bare(t))
        if st.get('rest') and (ready or live) and _P['go'].search(n):
            return self.done(self.resume(st, now), 'resume')
        if st.get('rest') and (ready or live) and _P['dont'].search(n) and len(n.split()) < 8:
            last = next((i for i in reversed(list(ids)) if not i.startswith('h') and self.concept(i, None, ids[i][1], beats[ids[i][0]].get('u'))), None)
            if last:
                a, ok = self.here(st, last, None, 'easy', ids, beats)
                if a:
                    a[0]['say'] = 'پروا ندارد. ' + a[0]['say']
                    for o in a[0]['do']:
                        if isinstance(o.get('cue'), (int, float)) and o['cue']:
                            o['cue'] += len('پروا ندارد. ')
                    return self.done(a + [self.ask_on(st)], 'here', bare(last))
        if re.match(r'^(این|آن) (چیست|چی است|یعنی چه|چه است)$', n) and beats:
            return self.done([self.beat('کدامش؟ روی تخته دورش خط بکشید، تا همان را بگویم.', ask=True)], 'which')
        return None

    def find(self, q, ids):
        """the newest thing on the board that has the words of the question in it"""
        want = {w for w in LB.tokens(q) if w not in LB._STOP and w not in ('کجاست', 'نشان', 'فورمول', 'رسم', 'نوشتن')}
        best = None
        for i, (k, o) in ids.items():
            if i.startswith('h') and re.match(r'h\d+_', i) or o.get('op') == 'head':
                continue
            has = set(LB.tokens(words_of(o)))
            s = len(want & has) * 3 + (2 if 'فورمول' in q and o.get('op') == 'eq' else 0)
            if s and (best is None or s >= best[0]):
                best = (s, i)
        return best and best[1]

    def what(self, now):
        """(id~part, its words, the sentence that drew it) of what was circled, for the live AI"""
        ids, pt = drawn(now['beats']), now.get('point') or {}
        pid = pt.get('id') if pt.get('id') in ids else None
        if not pid:
            return None
        part, (k, o) = pt.get('part'), ids[pid]
        return pid + ('~' + part if part else ''), ('"%s" in ' % part if part else '') + (words_of(o).strip() or 'the drawing "%s"' % (o.get('art') or o.get('op'))), now['beats'][k].get('say') or ''

    def again(self, st, now):
        """No AI to ask: at least say once more what he said when he drew it."""
        w, ids = self.what(now), drawn(now['beats'])
        b = w and now['beats'][ids[bare_id(w[0])][0]]
        if not b or not b.get('say'):
            return None
        return self.done([dict(self.replay([b], ids, 'این را گفتم:')[0], focus=w[0]), self.ask_on(st)], 'here')

    def done(self, beats, kind, unit=None):
        for b in beats:
            b.setdefault('do', [])
            if kind != 'resume':
                b['side'] = True                                # a detour: not part of the lesson that is told again
        return {'beats': beats, 'kind': kind, 'unit': unit, 'score': 1}


def bare_id(t):
    return str(t).split('~')[0]


def near_ops(raw, pre, at, ids):
    """Small notes the live AI writes beside a thing. They are taken out of raw['do'] and checked here; the rest goes the usual way."""
    import board_check as BC
    out, keep = [], []
    for o in raw.get('do') if isinstance(raw.get('do'), list) else []:
        k = o.get('op') if isinstance(o, dict) else None
        if k not in ('note', 'eq', 'hover'):
            keep.append(o)
            continue
        near = o.get('near') if o.get('near') in ids else at
        if not near or len(out) > 1:
            continue
        if k == 'hover':
            out.append(dict(op='hover', of=near))
        elif k == 'note' and isinstance(o.get('t'), str) and 0 < len(o['t'].strip()) <= 60:
            out.append(dict(op='note', id='%sn%d' % (pre, len(out)), t=re.sub(r'\s+', ' ', o['t']).strip(), near=near, size=20, color='yellow'))
        elif k == 'eq' and isinstance(o.get('m'), str) and 0 < len(o['m']) <= 90 and not BC.equation_problems({'say': '', 'do': [{'op': 'math', 'm': o['m']}]}):
            out.append(dict(op='eq', id='%sn%d' % (pre, len(out)), m=o['m'], near=near, size=25, color='white'))
    raw['do'] = keep
    return out
