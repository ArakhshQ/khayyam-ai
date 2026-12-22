"""Charts as pictures (bar, line, pie), drawn on our own server with the Dari-capable text renderer. Free: no model draws them,
so the numbers are always exactly the ones given."""
import math

import pymupdf

import dari_text as D

COLORS = ['#1f7a63', '#d8a23a', '#3b6fb5', '#c4553d', '#7a5aa6', '#4f9d9a', '#9a8f2f', '#8a5a44', '#5d7087', '#b0588f']
INK, SOFT, GRID = '#1c2b26', '#5b6b65', '#e4e9e6'
W, H = 860, 640                      # small canvas, large letters: a chart is mostly read on a phone
_FA = str.maketrans('0123456789.', '۰۱۲۳۴۵۶۷۸۹٫')


def _fmt(v, fa):
    v = float(v)
    if abs(v) >= 1e15:
        t = '%.3g' % v
    else:
        t = '{:,.0f}'.format(v) if v == int(v) else '{:,.2f}'.format(v).rstrip('0').rstrip('.')
    return t.translate(_FA).replace(',', '٬') if fa else t


def _text(page, rect, text, size, color=INK, align='center', bold=False):
    text = str(text or '').strip()
    if not text:
        return
    align = D.css_align(align, D.is_rtl(text))
    css = D.BASE_CSS + 'body{font-family:vazir;font-size:%.1fpt;line-height:1.3;%sdirection:%s;text-align:%s;color:%s}' % (
        size, 'font-weight:bold;' if bold else '', 'rtl' if D.is_rtl(text) else 'ltr', align, color)
    page.insert_htmlbox(pymupdf.Rect(rect), '<p style="margin:0">%s</p>' % D.esc(text), css=css, archive=D._arch(), scale_low=0)


def _nice(lo, hi, n=5):
    if hi == lo:
        hi = lo + 1
    raw = (hi - lo) / n
    mag = 10 ** math.floor(math.log10(raw))
    step = next(m * mag for m in (1, 2, 2.5, 5, 10) if m * mag >= raw - 1e-12)
    a, b = math.floor(lo / step + 1e-9) * step, math.ceil(hi / step - 1e-9) * step
    return a, b, step


def clean(spec):
    """The model's arguments -> {type, title, labels, series:[{name, values}], unit} or raises ValueError."""
    kind = str(spec.get('type') or 'bar').lower()
    if kind not in ('bar', 'line', 'pie'):
        kind = 'bar'
    labels = [str(x)[:40] for x in (spec.get('labels') if isinstance(spec.get('labels'), list) else [])][:60]
    series = []
    for s in (spec.get('series') if isinstance(spec.get('series'), list) else [])[:6]:
        if not isinstance(s, dict) or not isinstance(s.get('values'), list):
            continue
        vals = []
        for v in s['values'][:len(labels)]:
            try:
                v = float(str(v).translate(str.maketrans('۰۱۲۳۴۵۶۷۸۹٫', '0123456789.')).replace(',', '').replace('٬', '')) if v is not None else None
            except ValueError:
                v = None
            vals.append(v if v is None or math.isfinite(v) else None)
        vals += [None] * (len(labels) - len(vals))
        if any(v is not None for v in vals):
            series.append({'name': str(s.get('name') or '')[:40], 'values': vals})
    if not labels or not series:
        raise ValueError('a chart needs labels and at least one series of numbers')
    if kind == 'pie':
        vals = series[0]['values']
        if any(v is not None and v < 0 for v in vals) or sum(v or 0 for v in vals) <= 0:
            raise ValueError('a pie chart needs positive numbers')
        if len(labels) > 10:
            raise ValueError('too many slices for a pie chart (10 at most): use a bar chart')
    return {'type': kind, 'title': str(spec.get('title') or '')[:120], 'labels': labels, 'series': series, 'unit': str(spec.get('unit') or '')[:24]}


def draw(spec):
    """-> (png bytes, mime)."""
    c = clean(spec)
    fa = D.is_rtl(' '.join([c['title']] + c['labels'] + [s['name'] for s in c['series']]))
    doc = pymupdf.open()
    try:
        page = doc.new_page(width=W, height=H)
        page.draw_rect(page.rect, color=None, fill=(1, 1, 1))
        _text(page, (24, 14, W - 24, 70), c['title'], 32, bold=True)
        (_pie if c['type'] == 'pie' else _axes)(page, c, fa)
        return page.get_pixmap(dpi=72, alpha=False).tobytes('png'), 'image/png'
    finally:
        doc.close()


def _pie(page, c, fa):
    vals = [v or 0 for v in c['series'][0]['values']]
    total, cx, cy, r, a = sum(vals), 262, 352, 236, -90.0
    for i, v in enumerate(vals):
        sweep = 360 * v / total
        if v <= 0:
            continue
        col, pts = D._rgb(COLORS[i % len(COLORS)]), [(cx, cy)]
        n = max(2, int(sweep / 2) + 1)
        pts += [(cx + r * math.cos(math.radians(a + sweep * k / n)), cy + r * math.sin(math.radians(a + sweep * k / n))) for k in range(n + 1)]
        page.draw_polyline(pts, color=(1, 1, 1), fill=col, width=3, closePath=True)
        if sweep >= 14:
            m = math.radians(a + sweep / 2)
            x, y = cx + r * .68 * math.cos(m), cy + r * .68 * math.sin(m)
            _text(page, (x - 60, y - 20, x + 60, y + 20), _fmt(round(100 * v / total, 1 if total and 100 * v / total < 10 else 0), fa) + ('٪' if fa else '%'), 24, '#ffffff', bold=True)
        a += sweep
    y = 352 - len(vals) * 26
    for i, (l, v) in enumerate(zip(c['labels'], vals)):
        page.draw_rect(pymupdf.Rect(520, y + 13, 544, y + 37), color=None, fill=D._rgb(COLORS[i % len(COLORS)]), radius=.2)
        _text(page, (554, y + 5, W - 14, y + 49), '%s: %s%s' % (l, _fmt(v, fa), (' ' + c['unit']) if c['unit'] else ''), 23, align='left')
        y += 52


def _axes(page, c, fa):
    vals = [v for s in c['series'] for v in s['values'] if v is not None]
    lo, hi = min(vals), max(vals)
    if c['type'] == 'bar' or lo > 0 and lo < .6 * hi:
        lo = min(0, lo)
    if c['type'] == 'bar':
        hi = max(0, hi)
    lo, hi, step = _nice(lo, hi)
    legend = len(c['series']) > 1 or bool(c['series'][0]['name'])
    x0, x1, y0, y1 = 104, W - 22, 158 if legend else 124, H - 84
    if legend:
        n = len(c['series']); wide = min(260, (W - 80) / n); x = (W - wide * n) / 2
        for i, s in enumerate(c['series']):
            page.draw_rect(pymupdf.Rect(x, 84, x + 20, 104), color=None, fill=D._rgb(COLORS[i % len(COLORS)]), radius=.2)
            _text(page, (x + 28, 76, x + wide - 6, 114), s['name'] or '—', 22, SOFT, 'left'); x += wide
    if c['unit']:
        _text(page, (6, y0 - 46, 150, y0 - 14), c['unit'], 20, SOFT, 'left')
    Y = lambda v: y1 - (v - lo) / (hi - lo) * (y1 - y0)
    v = lo
    while v <= hi + step * 1e-6:
        page.draw_line((x0, Y(v)), (x1, Y(v)), color=D._rgb(SOFT if abs(v) < step * 1e-6 else GRID), width=1.4)
        _text(page, (4, Y(v) - 17, x0 - 10, Y(v) + 17), _fmt(round(v, 10), fa), 21, SOFT, 'right')
        v += step
    n = len(c['labels']); slot = (x1 - x0) / n
    every = max(1, math.ceil(n / 16)) if n > 16 else 1
    size = 22 if n <= 6 else 17 if n <= 10 else 14
    for i, l in enumerate(c['labels']):
        if i % every == 0:
            _text(page, (x0 + i * slot - slot * (every - 1) / 2 + 2, y1 + 12, x0 + (i + 1) * slot + slot * (every - 1) / 2 - 2, H - 8), l, size)
    k = len(c['series'])
    for j, s in enumerate(c['series']):
        col = D._rgb(COLORS[j % len(COLORS)])
        if c['type'] == 'bar':
            w = slot * .72 / k
            for i, v in enumerate(s['values']):
                if v is None:
                    continue
                x = x0 + i * slot + slot * .14 + j * w
                a, b = sorted((Y(v), Y(0)))
                if b - a > .5:
                    page.draw_rect(pymupdf.Rect(x + 1, a, x + w - 1, b), color=None, fill=col)
                if n * k <= 14:
                    top = a - 30 if v >= 0 else b + 4
                    _text(page, (x - 24, top, x + w + 24, top + 28), _fmt(v, fa), 20 if n * k <= 8 else 15, INK)
        else:
            run = []
            for i, v in enumerate(s['values'] + [None]):
                if v is None:
                    if len(run) > 1:
                        page.draw_polyline(run, color=col, width=4, lineJoin=1)
                    run = []
                else:
                    run.append((x0 + (i + .5) * slot, Y(v)))
            for i, v in enumerate(s['values']):
                if v is not None and n <= 40:
                    page.draw_circle((x0 + (i + .5) * slot, Y(v)), 6, color=(1, 1, 1), fill=col, width=2)
                    if k == 1 and n <= 14:
                        _text(page, (x0 + i * slot - 20, Y(v) - 38, x0 + (i + 1) * slot + 20, Y(v) - 8), _fmt(v, fa), 20 if n <= 8 else 15)
