"""The notes of a class as a PDF: what was written on the board (and said, in written classes), made on our own server. No model, no cost."""
import json
import re

_SUP = str.maketrans('0123456789+-=()nxi', '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿˣⁱ')
_SUB = str.maketrans('0123456789+-=()', '₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎')
_CMD = {'times': '×', 'div': '÷', 'cdot': '·', 'pm': '±', 'le': '≤', 'leq': '≤', 'ge': '≥', 'geq': '≥', 'ne': '≠', 'neq': '≠', 'approx': '≈', 'pi': 'π',
        'to': '→', 'rightarrow': '→', 'infty': '∞', 'theta': 'θ', 'alpha': 'α', 'beta': 'β', 'Delta': 'Δ', 'degree': '°', 'circ': '°', 'left': '', 'right': '',
        'quad': ' ', 'text': '', 'mathrm': '', 'sum': '∑', 'int': '∫', 'angle': '∠'}


def plain_math(m):
    """The board's small LaTeX as a line of ordinary text: \\frac{3}{4} x^2 -> 3/4 x²"""
    t = str(m or '')
    for _ in range(6):
        n = re.sub(r'\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}', lambda k: '%s/%s' % tuple(x if re.fullmatch(r'\w+', x) else '(%s)' % x for x in k.groups()), t)
        n = re.sub(r'\\sqrt\s*\{([^{}]*)\}', lambda k: '√' + (k.group(1) if re.fullmatch(r'\w+', k.group(1)) else '(%s)' % k.group(1)), n)
        if n == t:
            break
        t = n
    t = re.sub(r'\\([A-Za-z]+)', lambda k: _CMD.get(k.group(1), k.group(1)), t)
    ok = lambda s, table: all(ord(c) in table for c in s)
    t = re.sub(r'\^\{([^{}]*)\}|\^(\w)', lambda k: (lambda s: s.translate(_SUP) if ok(s, _SUP) else '^(%s)' % s if len(s) > 1 else '^' + s)(k.group(1) or k.group(2) or ''), t)
    t = re.sub(r'_\{([^{}]*)\}|_(\w)', lambda k: (lambda s: s.translate(_SUB) if ok(s, _SUB) else '_' + s)(k.group(1) or k.group(2) or ''), t)
    return ' '.join(re.sub(r'[{}\\]', '', t).split())


def _load(v, default):
    try:
        return json.loads(v) if isinstance(v, str) else (v or default)
    except ValueError:
        return default


def build(cls):
    """A TutorClass -> the document spec for dari_text.build_pdf, or None when nothing has been taught yet."""
    beats, outline = _load(cls.beats, []), [str(x) for x in _load(cls.outline, []) if str(x).strip()]
    blocks, seen, n = [], set(), 0

    def add(kind, text, **kw):
        text = str(text or '').strip()
        key = re.sub(r'\W+', '', text)
        if not text or (key and key in seen):              # the same line is written again when the board is cleaned
            return 0
        seen.add(key)
        blocks.append(dict(type=kind, text=text, **kw))
        return 1

    if outline:
        blocks += [{'type': 'heading', 'level': 1, 'text': 'مسیر صنف'}, {'type': 'list', 'ordered': True, 'items': outline}]
    blocks.append({'type': 'heading', 'level': 1, 'text': 'یادداشت‌ها'})
    for b in beats:
        if not isinstance(b, dict):
            continue
        for op in b.get('do') or []:
            if not isinstance(op, dict):
                continue
            k = op.get('op')
            if k == 'text':
                n += add('heading', op.get('t'), level=2) if op.get('zone') == 'title' else add('paragraph', op.get('t'))
            elif k == 'math':
                n += add('paragraph', '**%s**' % plain_math(op.get('m')))
            elif k == 'mark' and op.get('style') == 'label':
                n += add('paragraph', '• ' + str(op.get('label') or '')) if op.get('label') else 0
            elif k == 'table' and isinstance(op.get('rows'), list) and op['rows']:
                rows = [[str(c) for c in r] for r in op['rows'] if isinstance(r, list)]
                if rows and str(rows) not in seen:
                    seen.add(str(rows)); n += 1
                    blocks.append({'type': 'table', 'headers': rows[0], 'rows': rows[1:]})
        n += add('paragraph', b.get('say'))
    if not n:
        return None
    if (cls.summary or '').strip():
        blocks += [{'type': 'heading', 'level': 1, 'text': 'خلاصه'}, {'type': 'paragraph', 'text': cls.summary.strip()}]
    if (cls.next_plan or '').strip():
        blocks += [{'type': 'heading', 'level': 1, 'text': 'درس بعدی'}, {'type': 'paragraph', 'text': cls.next_plan.strip()}]
    return {'title': cls.title or 'صنف', 'subtitle': 'یادداشت‌های صنف با استاد خیام', 'blocks': blocks[:400]}
