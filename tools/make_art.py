"""Builds the board's illustration library (static/board_art.js) from the drawings below.

Each illustration is drawn in a 100-wide box (height "h", default 100) as a list of parts, back to front:
  {"d": "M .. C .. Z"} or {"c": [cx, cy, r]}   the shape
  "f": "#rrggbb"     fill colour (none = an outline only)
  "t": "b"           body: outline + fill (default)
       "f"           fill only (shading, soft areas), no outline
       "d"           a detail line drawn in ink (no fill)
       "h"           a white highlight stroke
  "a": 0.5           opacity of the fill
  "w": 1.0           line width multiplier
  "k": "#rrggbb"     ink colour of the outline / line
  "n": "nucleus"     the part's English name, so the teacher can point at it and label it
  "at": [x, y]       where a name points for this part (default: its middle; give it for parts that wrap others)
A drawing may give "vb": [x, y, w, h], the part of its box it really uses, so a wide drawing fills a wide space.
The board draws every outline and detail line first, stroke by stroke like a hand, then colours the parts in, then adds highlights.

Run:  python tools/make_art.py      (rewrites the JSON block inside static/board_art.js)
"""
import json
import math
import os
import re

INK = '#2b3440'


def r1(v):
    return round(v, 1)


def P(pts, close=True):
    s = 'M %s %s ' % (r1(pts[0][0]), r1(pts[0][1])) + ' '.join('L %s %s' % (r1(x), r1(y)) for x, y in pts[1:])
    return s + (' Z' if close else '')


def ell(cx, cy, rx, ry, rot=0, a0=0, a1=360, n=40, close=True):
    pts = []
    rr = math.radians(rot)
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        x, y = rx * math.cos(a), ry * math.sin(a)
        pts.append((cx + x * math.cos(rr) - y * math.sin(rr), cy + x * math.sin(rr) + y * math.cos(rr)))
    if close and a1 - a0 >= 359:
        pts = pts[:-1]
    return P(pts, close)


def arc(cx, cy, r, a0, a1, n=16):
    return ell(cx, cy, r, r, 0, a0, a1, n, close=False)


def crescent(cx, cy, r, toward=45, depth=.35, span=80, n=24):
    """A shading crescent on the side of a round shape facing `toward` degrees (0 = right, 90 = down)."""
    out, inn = [], []
    for i in range(n + 1):
        t = -span + 2 * span * i / n
        a = math.radians(toward + t)
        out.append((cx + r * math.cos(a), cy + r * math.sin(a)))
        k = r * (1 - depth * math.cos(math.radians(t * 90 / span)))
        inn.append((cx + k * math.cos(a), cy + k * math.sin(a)))
    return P(out + inn[::-1])


def star(cx, cy, R, r, n=5, rot=-90):
    pts = []
    for i in range(2 * n):
        a = math.radians(rot + 180 * i / n)
        rr = R if i % 2 == 0 else r
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return P(pts)


def rrect(x, y, w, h, r):
    k = .55 * r
    return ('M %s %s L %s %s C %s %s %s %s %s %s L %s %s C %s %s %s %s %s %s L %s %s C %s %s %s %s %s %s L %s %s C %s %s %s %s %s %s Z' % tuple(map(r1, (
        x + r, y, x + w - r, y, x + w - r + k, y, x + w, y + r - k, x + w, y + r,
        x + w, y + h - r, x + w, y + h - r + k, x + w - r + k, y + h, x + w - r, y + h,
        x + r, y + h, x + r - k, y + h, x, y + h - r + k, x, y + h - r,
        x, y + r, x, y + r - k, x + r - k, y, x + r, y))))


def C(cx, cy, r):
    return {'c': [cx, cy, r]}


def part(shape, f=None, t='b', **kw):
    d = dict(shape) if isinstance(shape, dict) else {'d': shape}
    if f:
        d['f'] = f
    if t != 'b':
        d['t'] = t
    for k, v in kw.items():
        d[k] = v
    return d


def line(d, **kw):
    return part(d, None, 'd', **kw)


def hi(d, **kw):
    return part(d, None, 'h', **kw)


def soft(shape, f, a=None, **kw):
    if a is not None:
        kw['a'] = a
    return part(shape, f, 'f', **kw)


ART = {}


def art(name, fa, parts, h=100, aka=(), vb=None):
    ART[name] = {'fa': fa, 'h': h, 'aka': list(aka), 'p': parts}
    if vb:
        ART[name]['vb'] = list(vb)


# ───────────────────────── everyday things ─────────────────────────
art('ball', 'توپ', [
    part(C(50, 50, 36), '#e8553e', n='ball'),
    soft(crescent(50, 50, 36, 40, .32), '#b83a28'),
    hi(arc(50, 50, 27, 200, 250)), hi('M 33 30 L 35 29'),
], aka=['red ball'])

art('football', 'توپ فوتبال', [
    part(C(50, 50, 36), '#f6f7f9', n='ball'),
    part(star(50, 47, 12, 10, 5).replace('L', 'L'), '#2b3440'),
    soft(crescent(50, 50, 36, 40, .25), '#c9d1db', a=.8),
    line('M 50 35 L 50 16'), line('M 61 43 L 80 36'), line('M 57 57 L 68 76'), line('M 43 57 L 32 76'), line('M 39 43 L 20 36'),
    part(P([(44, 14.5), (56, 14.5), (58, 18), (42, 18)]), '#2b3440', t='f'),
    hi(arc(50, 50, 28, 205, 245)),
], aka=['soccer ball'])

art('apple', 'سیب', [
    part('M 50 30 C 36 20 12 26 13 52 C 14 76 32 94 48 88 C 50 87 52 87 54 88 C 70 94 88 76 87 52 C 86 26 64 20 50 30 Z', '#d9363e', n='apple'),
    soft(crescent(52, 58, 33, 35, .28, 70), '#a5242b', a=.85),
    part('M 50 30 C 50 22 52 15 56 9', None, 'd', w=1.4, k='#6b4423'),
    part('M 55 20 C 62 8 78 8 82 14 C 76 22 64 24 55 20 Z', '#5aa64a', n='leaf'),
    line('M 57 19 C 64 15 72 14 79 14', w=.6),
    hi('M 27 44 C 26 52 28 60 32 66'), hi('M 30 38 L 31 37'),
], aka=['red apple'])

art('pomegranate', 'انار', [
    part('M 50 22 C 26 22 10 40 12 60 C 14 80 32 92 50 92 C 68 92 86 80 88 60 C 90 40 74 22 50 22 Z', '#c3263a', n='pomegranate'),
    soft(crescent(50, 57, 37, 40, .26, 70), '#8f1a2b', a=.8),
    part('M 40 24 L 38 12 L 44 17 L 50 9 L 56 17 L 62 12 L 60 24 Z', '#a81f31', n='crown'),
    line('M 44 22 L 56 22'),
    hi('M 24 48 C 22 56 23 64 27 70'), hi('M 28 41 L 29 40'),
], aka=['anar'])

art('orange', 'مالته', [
    part(C(50, 54, 36), '#f39a2b', n='orange'),
    soft(crescent(50, 54, 36, 40, .28), '#cf7414'),
    part('M 50 19 C 49 14 50 10 53 7', None, 'd', w=1.3, k='#6b4423'),
    part('M 53 14 C 60 4 74 6 76 10 C 70 17 60 18 53 14 Z', '#5aa64a'),
    line('M 36 44 L 37 44', w=1.4, k='#cf7414'), line('M 44 38 L 45 38', w=1.4, k='#cf7414'), line('M 60 70 L 61 70', w=1.4, k='#cf7414'), line('M 66 52 L 67 52', w=1.4, k='#cf7414'),
    hi(arc(50, 54, 27, 205, 250)),
])

art('naan', 'نان', [
    part('M 8 50 C 8 30 30 22 50 22 C 70 22 92 30 92 50 C 92 70 70 78 50 78 C 30 78 8 70 8 50 Z', '#e3b46b', n='bread'),
    soft('M 14 52 C 16 66 34 73 50 73 C 66 73 84 66 86 52 C 80 62 66 68 50 68 C 34 68 20 62 14 52 Z', '#c98d3f'),
    line('M 24 40 C 36 37 64 37 76 40', k='#a8702f'), line('M 22 50 C 36 47 64 47 78 50', k='#a8702f'), line('M 24 60 C 36 57 64 57 76 60', k='#a8702f'),
    soft(C(32, 44, 1.4), '#fff3d6'), soft(C(46, 43, 1.4), '#fff3d6'), soft(C(60, 44, 1.4), '#fff3d6'), soft(C(38, 54, 1.4), '#fff3d6'),
    soft(C(54, 54, 1.4), '#fff3d6'), soft(C(68, 54, 1.4), '#fff3d6'), soft(C(44, 64, 1.4), '#fff3d6'), soft(C(60, 64, 1.4), '#fff3d6'),
], h=100, aka=['bread', 'nan'])

art('coin', 'سکه', [
    part(C(50, 50, 38), '#f2c14e', n='coin'),
    part(C(50, 50, 29), '#f7d57a'),
    soft(crescent(50, 50, 38, 45, .2), '#c99a22'),
    part(star(50, 50, 13, 5.5, 5), '#e0a92a', k='#a87d14', w=.8),
    hi(arc(50, 50, 33, 200, 245)),
], aka=['money', 'afghani'])

art('book', 'کتاب', [
    part('M 50 30 C 38 22 20 22 8 27 L 8 80 C 20 75 38 75 50 83 Z', '#f7f3e8', n='page'),
    part('M 50 30 C 62 22 80 22 92 27 L 92 80 C 80 75 62 75 50 83 Z', '#f7f3e8'),
    part('M 6 30 L 6 84 C 20 79 38 79 50 87 C 62 79 80 79 94 84 L 94 30 L 92 30 L 92 80 C 80 75 62 75 50 83 C 38 75 20 75 8 80 L 8 30 Z', '#3f7fbf', n='cover'),
    line('M 15 38 C 24 35 33 35 42 39', k='#8a96a3'), line('M 15 48 C 24 45 33 45 42 49', k='#8a96a3'), line('M 15 58 C 24 55 33 55 42 59', k='#8a96a3'),
    line('M 58 39 C 67 35 76 35 85 38', k='#8a96a3'), line('M 58 49 C 67 45 76 45 85 48', k='#8a96a3'), line('M 58 59 C 67 55 76 55 85 58', k='#8a96a3'),
])

art('pencil', 'پنسل', [
    part('M 22 86 L 26 68 L 70 24 L 82 36 L 38 80 Z', '#f6c945', n='pencil'),
    soft('M 26 68 L 70 24 L 74 28 L 30 72 Z', '#e0a92a'),
    part('M 70 24 L 76 18 C 79 15 83 15 86 18 L 88 20 C 91 23 91 27 88 30 L 82 36 Z', '#f08aa0', n='eraser'),
    part('M 22 86 L 26 68 L 38 80 Z', '#f3d9b1'),
    part('M 22 86 L 23.5 79 L 29 84.5 Z', INK),
    line('M 66 28 L 78 40', w=.8),
])

art('clock', 'ساعت', [
    part(C(50, 50, 40), '#e8553e', n='frame'),
    part(C(50, 50, 33), '#fdfcf8', n='face'),
    line('M 50 21 L 50 26'), line('M 50 74 L 50 79'), line('M 21 50 L 26 50'), line('M 74 50 L 79 50'),
    line('M 64.5 24.9 L 63 27.5', w=.7), line('M 75.1 35.5 L 72.5 37', w=.7), line('M 75.1 64.5 L 72.5 63', w=.7), line('M 64.5 75.1 L 63 72.5', w=.7),
    line('M 35.5 75.1 L 37 72.5', w=.7), line('M 24.9 64.5 L 27.5 63', w=.7), line('M 24.9 35.5 L 27.5 37', w=.7), line('M 35.5 24.9 L 37 27.5', w=.7),
    line('M 50 50 L 50 30', w=1.6, n='minute hand'), line('M 50 50 L 63 57', w=1.8, n='hour hand'),
    part(C(50, 50, 2.5), INK),
    hi(arc(50, 50, 36.5, 200, 245)),
])

art('car', 'موتر', [
    part('M 8 64 L 12 50 C 14 46 18 44 22 44 L 30 44 L 38 32 C 40 30 42 29 45 29 L 66 29 C 69 29 71 30 73 33 L 80 44 L 88 46 C 92 47 94 50 94 54 L 94 64 Z', '#3f87d6', n='body'),
    part('M 34 44 L 41 34 C 42 33 43 33 44 33 L 55 33 L 55 44 Z', '#cfe8fb', n='window'),
    part('M 59 33 L 67 33 C 68 33 69 33 70 34 L 76 44 L 59 44 Z', '#cfe8fb'),
    soft('M 8 60 L 94 60 L 94 64 L 8 64 Z', '#2c69ab'),
    part(C(28, 66, 10), '#2b3440', n='wheel'), part(C(28, 66, 4), '#c9d1db'),
    part(C(74, 66, 10), '#2b3440'), part(C(74, 66, 4), '#c9d1db'),
    part('M 88 50 L 93 50 L 93 54 L 89 54 Z', '#f6c945'),
    line('M 57 46 L 57 58', w=.7), hi('M 40 31 L 64 31'),
], aka=['automobile'])

art('house', 'خانه', [
    soft('M 6 90 L 94 90 L 94 94 L 6 94 Z', '#c9b48a'),
    part('M 14 40 L 86 40 L 86 90 L 14 90 Z', '#e2c48f', n='wall'),
    part('M 10 33 L 90 33 L 90 41 L 10 41 Z', '#b08a55', n='roof'),
    line('M 18 41 L 18 33', w=.6), line('M 30 41 L 30 33', w=.6), line('M 42 41 L 42 33', w=.6), line('M 54 41 L 54 33', w=.6), line('M 66 41 L 66 33', w=.6), line('M 78 41 L 78 33', w=.6),
    part('M 42 90 L 42 64 C 42 58 58 58 58 64 L 58 90 Z', '#6e8fb3', n='door'),
    part('M 22 52 L 34 52 L 34 66 L 22 66 Z', '#cfe8fb', n='window'), line('M 28 52 L 28 66', w=.7),
    part('M 66 52 L 78 52 L 78 66 L 66 66 Z', '#cfe8fb'), line('M 72 52 L 72 66', w=.7),
    line('M 20 76 L 30 76', k='#b38f5a', w=.7), line('M 66 80 L 76 80', k='#b38f5a', w=.7), line('M 70 46 L 80 46', k='#b38f5a', w=.7),
], aka=['home', 'mud house'])

art('kite', 'گُدی‌پران', [
    part('M 50 6 L 80 40 L 50 84 L 20 40 Z', '#e8553e', n='kite'),
    soft('M 50 6 L 80 40 L 50 40 Z', '#f6c945'), soft('M 20 40 L 50 40 L 50 84 Z', '#3f87d6'),
    line('M 50 6 L 50 84', w=.8), line('M 20 40 L 80 40', w=.8),
    line('M 50 84 C 44 90 56 92 50 98', w=.8),
    part('M 46 90 L 54 90 L 50 95 Z', '#5aa64a', t='f'),
], h=100, aka=['gudiparan'])

art('teapot', 'چاینک', [
    part('M 26 46 C 26 34 74 34 74 46 L 76 70 C 76 82 24 82 24 70 Z', '#3f9fbf', n='pot'),
    part('M 74 52 C 84 50 90 42 94 34 L 96 36 C 92 48 86 58 75 62 Z', '#3f9fbf', n='spout'),
    part('M 25 50 C 12 50 10 70 25 68', None, 'd', w=1.6),
    part('M 36 38 C 38 30 62 30 64 38 Z', '#2f7f99', n='lid'), part(C(50, 29, 3.5), '#2f7f99'),
    soft('M 30 60 L 70 60 L 71 66 L 29 66 Z', '#f6c945'),
    soft(crescent(50, 58, 26, 20, .18, 60), '#2a6f86', a=.7),
    hi('M 32 46 C 31 54 31 60 32 66'),
], aka=['chainak', 'kettle'])

art('cup', 'گیلاس چای', [
    part('M 30 26 L 70 26 L 64 86 L 36 86 Z', '#eef6fb', n='glass'),
    part('M 32 40 L 68 40 L 64 84 L 36 84 Z', '#b4532a', n='tea'),
    soft('M 34 44 L 66 44 L 65 50 L 35 50 Z', '#d9773f'),
    hi('M 35 30 L 38 78'),
    line('M 42 18 C 38 12 46 10 42 4', k='#9aa5b1', w=.7), line('M 56 18 C 52 12 60 10 56 4', k='#9aa5b1', w=.7),
], aka=['tea', 'glass of tea'])

art('person', 'شاگرد', [
    part('M 30 94 L 32 70 L 68 70 L 70 94 Z', '#3d4f63', n='legs'),
    part('M 26 72 C 26 52 34 44 50 44 C 66 44 74 52 74 72 Z', '#3f87d6', n='body'),
    part('M 26 54 C 18 60 16 68 18 76 L 24 76 C 24 68 26 62 30 58 Z', '#3f87d6'),
    part('M 74 54 C 82 60 84 68 82 76 L 76 76 C 76 68 74 62 70 58 Z', '#3f87d6'),
    part(C(21, 78, 4), '#f0c09b'), part(C(79, 78, 4), '#f0c09b'),
    part(C(50, 26, 16), '#f0c09b', n='head'),
    part('M 34 24 C 34 10 46 8 52 9 C 62 9 68 16 66 26 C 62 20 54 18 46 19 C 40 20 36 22 34 24 Z', '#2b2b2b', n='hair'),
    part(C(44, 28, 1.6), INK, t='f'), part(C(56, 28, 1.6), INK, t='f'),
    line('M 45 34 C 48 37 52 37 55 34', w=.8),
    part('M 42 44 L 50 52 L 58 44 Z', '#f0c09b', t='f'),
], aka=['student', 'boy', 'child', 'man'])

art('scale', 'ترازو', [
    part('M 40 90 L 60 90 L 56 84 L 44 84 Z', '#8a6a4a', n='base'),
    part('M 48 84 L 52 84 L 52 22 L 48 22 Z', '#a0805a', n='stand'),
    part('M 12 24 L 88 24 L 88 28 L 12 28 Z', '#a0805a', n='beam'),
    part(C(50, 22, 4), '#f2c14e'),
    line('M 16 28 L 8 52', w=.7), line('M 16 28 L 26 52', w=.7), line('M 84 28 L 74 52', w=.7), line('M 84 28 L 94 52', w=.7),
    part('M 4 52 L 30 52 C 28 60 6 60 4 52 Z', '#c9d1db', n='left pan'),
    part('M 70 52 L 96 52 C 94 60 72 60 70 52 Z', '#c9d1db', n='right pan'),
], aka=['balance'])

art('magnet', 'آهن‌ربا', [
    part('M 18 14 L 18 54 C 18 86 82 86 82 54 L 82 14 L 60 14 L 60 54 C 60 64 40 64 40 54 L 40 14 Z', '#d9363e', n='magnet'),
    part('M 18 14 L 40 14 L 40 28 L 18 28 Z', '#d5dbe1', n='north pole'),
    part('M 60 14 L 82 14 L 82 28 L 60 28 Z', '#d5dbe1', n='south pole'),
    hi('M 22 34 C 22 50 24 62 30 70'),
])

art('bulb', 'گروپ', [
    soft(C(50, 38, 34), '#fff3b0', a=.7),
    part('M 50 8 C 28 8 18 26 24 42 C 28 54 38 58 38 70 L 62 70 C 62 58 72 54 76 42 C 82 26 72 8 50 8 Z', '#ffe680', n='glass'),
    line('M 43 70 L 43 52 C 43 46 47 44 50 50 C 53 44 57 46 57 52 L 57 70', w=.8, n='filament'),
    part('M 38 70 L 62 70 L 62 86 C 62 90 38 90 38 86 Z', '#aab4bf', n='base'),
    line('M 38 75 L 62 75', w=.7), line('M 38 80 L 62 80', w=.7),
    part('M 46 89 L 54 89 L 52 94 L 48 94 Z', INK, t='f'),
    hi('M 32 26 C 34 20 38 16 44 14'),
], aka=['light bulb', 'lamp'])

art('battery', 'بتری', [
    part('M 14 34 L 82 34 L 82 70 L 14 70 Z', '#2b3440', n='battery'),
    part('M 14 34 L 40 34 L 40 70 L 14 70 Z', '#f2a33a'),
    part('M 82 44 L 90 44 L 90 60 L 82 60 Z', '#aab4bf', n='positive terminal'),
    part('M 60 47 L 60 57 M 55 52 L 65 52', None, 'd', w=1.4, k='#f7f3e8'),
    part('M 22 52 L 32 52', None, 'd', w=1.4),
    hi('M 18 38 L 78 38'),
])

art('thermometer', 'حرارت‌سنج', [
    part('M 42 14 C 42 6 58 6 58 14 L 58 66 C 66 70 70 78 68 84 C 66 94 34 94 32 84 C 30 78 34 70 42 66 Z', '#eef6fb', n='glass'),
    part('M 46 40 L 54 40 L 54 72 L 46 72 Z', '#e33d3d', t='f'),
    part(C(50, 81, 10), '#e33d3d', n='bulb'),
    line('M 60 20 L 66 20', w=.7), line('M 60 30 L 64 30', w=.7), line('M 60 40 L 66 40', w=.7), line('M 60 50 L 64 50', w=.7), line('M 60 60 L 66 60', w=.7),
    hi('M 45 16 L 45 60'),
])

art('rock', 'سنگ', [
    soft(ell(50, 84, 38, 5), '#000000', a=.12),
    part('M 14 76 C 10 62 18 46 30 40 C 40 30 58 28 70 36 C 84 42 92 58 86 72 C 82 82 70 86 50 86 C 32 86 18 84 14 76 Z', '#9aa5b1', n='rock'),
    soft('M 50 86 C 70 86 82 82 86 72 C 88 64 86 56 82 50 C 80 66 68 76 50 80 C 38 82 24 80 16 78 C 22 84 34 86 50 86 Z', '#77828e'),
    line('M 40 46 L 46 56 L 42 64', w=.7), line('M 64 44 L 60 52', w=.7),
    hi('M 28 50 C 32 44 38 40 44 38'),
], aka=['stone'])

art('feather', 'پَر', [
    part('M 50 8 C 74 22 80 52 64 80 C 60 86 56 88 52 90 C 44 74 38 50 50 8 Z', '#e9eef3', n='vane'),
    part('M 50 8 C 30 26 26 54 40 78 C 44 84 48 88 52 90 C 48 66 46 40 50 8 Z', '#d5dee8'),
    line('M 50 8 C 52 36 52 64 52 90 L 50 98', w=1.1, n='shaft'),
    line('M 51 30 L 64 22', w=.5), line('M 51 44 L 68 36', w=.5), line('M 51 58 L 68 52', w=.5), line('M 51 30 L 40 24', w=.5), line('M 51 46 L 36 40', w=.5), line('M 52 62 L 38 58', w=.5),
])

# ───────────────────────── space ─────────────────────────
art('earth', 'زمین', [
    part(C(50, 50, 40), '#3f87d6', n='ocean'),
    part('M 30 22 C 38 16 50 18 52 26 C 54 32 46 34 48 42 C 50 50 42 56 36 52 C 30 48 32 40 26 38 C 20 36 22 28 30 22 Z', '#5aa64a', n='land'),
    part('M 60 46 C 68 42 80 46 82 54 C 84 64 76 74 68 76 C 62 78 58 70 62 64 C 64 58 56 52 60 46 Z', '#5aa64a'),
    part('M 34 70 C 38 66 46 68 46 74 C 46 80 38 84 34 78 Z', '#5aa64a'),
    soft(crescent(50, 50, 40, 35, .3), '#1d3d6b', a=.45),
    hi('M 22 36 C 26 26 34 18 44 14'),
], aka=['globe', 'planet earth', 'world'])

art('moon', 'ماه', [
    part(C(50, 50, 36), '#d5dbe1', n='moon'),
    soft(crescent(50, 50, 36, 35, .3), '#9aa5b1', a=.8),
    part(C(38, 38, 7), '#b8c1cb', n='crater'), part(C(60, 60, 9), '#b8c1cb'), part(C(62, 34, 4), '#b8c1cb'), part(C(36, 64, 3.5), '#b8c1cb'),
    hi(arc(50, 50, 30, 200, 245)),
])

art('sun', 'آفتاب', [
    part(star(50, 50, 46, 34, 12, -90), '#f7a531', n='rays'),
    part(C(50, 50, 30), '#fcd34d', n='sun'),
    soft(crescent(50, 50, 30, 40, .22), '#f2b51f', a=.8),
    hi(arc(50, 50, 23, 205, 250)),
])

art('planet', 'سیاره', [
    part(ell(50, 52, 46, 12, -12, 180, 360, 30, False), None, 'd', w=1.0, n='ring'),
    part(C(50, 50, 28), '#e9b872', n='planet'),
    soft('M 24 42 C 40 40 60 40 76 42 L 77 46 C 60 44 40 44 23 46 Z', '#d29a4f'),
    soft('M 22.5 56 C 40 58 60 58 77.5 56 L 76.5 60 C 60 62 40 62 23.5 60 Z', '#d29a4f'),
    soft(crescent(50, 50, 28, 35, .28), '#a8743a', a=.6),
    part(ell(50, 52, 46, 12, -12, 0, 180, 30, False) + ' ' + ell(50, 52, 36, 8, -12, 180, 0, 30, False).replace('M', 'L', 1) + ' Z', '#c9a46a', n='rings'),
], aka=['saturn'])

art('rocket', 'راکت', [
    part('M 42 80 C 40 88 44 96 50 99 C 56 96 60 88 58 80 Z', '#f7a531', n='flame'),
    part('M 45 80 C 45 86 47 92 50 94 C 53 92 55 86 55 80 Z', '#fcd34d', t='f'),
    part('M 36 58 L 22 76 L 22 84 L 38 76 Z', '#e8553e', n='fin'), part('M 64 58 L 78 76 L 78 84 L 62 76 Z', '#e8553e'),
    part('M 50 4 C 66 18 66 50 62 80 L 38 80 C 34 50 34 18 50 4 Z', '#eef1f5', n='body'),
    part('M 50 4 C 56 9 60 16 62 24 L 38 24 C 40 16 44 9 50 4 Z', '#e8553e', n='nose'),
    part(C(50, 42, 7), '#7cc3ef', n='window'),
    soft('M 56 28 C 60 44 60 62 58 78 L 62 78 C 64 60 64 42 60 26 Z', '#c3cbd5'),
])

# ───────────────────────── nature ─────────────────────────
art('tree', 'درخت', [
    soft(ell(50, 93, 30, 4), '#000000', a=.1),
    part('M 44 94 C 46 82 46 70 45 58 L 55 58 C 54 70 54 82 56 94 Z', '#9a6a3f', n='trunk'),
    line('M 50 70 L 42 62', w=.8), line('M 51 76 L 58 68', w=.8),
    part('M 50 8 C 32 6 18 18 22 34 C 10 40 12 60 28 62 C 32 70 44 70 50 64 C 58 70 70 70 74 62 C 88 60 92 42 80 34 C 84 18 68 6 50 8 Z', '#5aa64a', n='leaves'),
    soft('M 28 36 C 26 44 30 50 38 50 C 34 46 32 40 28 36 Z', '#3d8b4a'), soft('M 66 26 C 72 30 74 38 70 44 C 74 36 72 30 66 26 Z', '#3d8b4a'),
    soft('M 40 58 C 48 62 58 62 64 56 C 58 64 46 64 40 58 Z', '#3d8b4a'),
    hi('M 34 22 C 38 16 44 14 50 14'),
])

art('apple_tree', 'درخت سیب', [
    soft(ell(50, 93, 30, 4), '#000000', a=.1),
    part('M 44 94 C 46 82 46 70 45 58 L 55 58 C 54 70 54 82 56 94 Z', '#9a6a3f', n='trunk'),
    part('M 50 8 C 32 6 18 18 22 34 C 10 40 12 60 28 62 C 32 70 44 70 50 64 C 58 70 70 70 74 62 C 88 60 92 42 80 34 C 84 18 68 6 50 8 Z', '#5aa64a', n='leaves'),
    soft('M 28 36 C 26 44 30 50 38 50 C 34 46 32 40 28 36 Z', '#3d8b4a'),
    part(C(34, 30, 4.5), '#d9363e', n='apple'), part(C(62, 22, 4.5), '#d9363e'), part(C(70, 46, 4.5), '#d9363e'), part(C(42, 52, 4.5), '#d9363e'), part(C(54, 38, 4.5), '#d9363e'),
    hi('M 34 22 C 38 16 44 14 50 14'),
])

art('leaf', 'برگ', [
    part('M 14 86 C 10 50 34 14 88 12 C 90 60 60 90 14 86 Z', '#5aa64a', n='leaf'),
    soft('M 14 86 C 50 80 80 54 88 12 C 90 60 60 90 14 86 Z', '#3d8b4a', a=.7),
    line('M 8 94 L 14 86 C 34 66 58 40 82 18', w=1.1, n='midrib'),
    line('M 30 68 L 28 52', w=.6), line('M 42 56 L 40 38', w=.6), line('M 56 42 L 56 28', w=.6),
    line('M 30 68 L 46 70', w=.6), line('M 42 56 L 60 58', w=.6), line('M 56 42 L 72 44', w=.6),
])

art('flower', 'گل', [
    part('M 49 54 C 47 68 51 80 49 96 L 52 96 C 54 80 50 68 52 54 Z', '#3d8b4a', n='stem'),
    part('M 50 82 C 38 82 28 74 26 64 C 38 64 46 70 50 82 Z', '#5aa64a', n='leaf'),
    part('M 51 74 C 62 74 72 66 74 56 C 62 56 54 62 51 74 Z', '#5aa64a'),
    part(ell(50, 22, 9, 13), '#f27aa0', n='petal'), part(ell(66, 30, 9, 13, 72), '#f27aa0'), part(ell(60, 48, 9, 13, 144), '#f27aa0'),
    part(ell(40, 48, 9, 13, 216), '#f27aa0'), part(ell(34, 30, 9, 13, 288), '#f27aa0'),
    part(C(50, 35, 9), '#f6c945', n='center'),
    soft(C(47, 33, 1.3), '#c98a1a'), soft(C(53, 36, 1.3), '#c98a1a'), soft(C(49, 39, 1.3), '#c98a1a'),
])

art('plant', 'نبات', [
    part('M 4 64 L 96 64 L 96 98 L 4 98 Z', '#a5774c', n='soil'),
    soft('M 4 64 L 96 64 L 96 68 L 4 68 Z', '#8a6038'),
    line('M 50 64 C 50 74 46 80 38 88 M 50 70 C 54 78 60 82 66 92 M 48 76 C 44 80 40 80 32 78 M 52 80 C 56 86 56 90 54 96', w=.9, k='#efe1c6', n='root'),
    part('M 49 64 C 48 50 51 36 49 22 L 52 22 C 54 36 51 50 52 64 Z', '#3d8b4a', n='stem'),
    part('M 50 50 C 38 50 26 44 22 34 C 36 32 46 38 50 50 Z', '#5aa64a', n='leaf'),
    part('M 51 40 C 62 40 74 34 78 24 C 64 22 54 28 51 40 Z', '#5aa64a'),
    line('M 50 50 C 42 46 34 40 26 35', w=.5), line('M 51 40 C 60 36 68 30 75 25', w=.5),
    part(ell(50, 10, 6, 8), '#f27aa0', n='flower'), part(ell(42, 16, 6, 8, -60), '#f27aa0'), part(ell(58, 16, 6, 8, 60), '#f27aa0'),
    part(C(50, 16, 4.5), '#f6c945'),
], aka=['plant parts'])

art('sprout', 'نهال', [
    part('M 6 70 C 30 60 70 60 94 70 L 94 96 L 6 96 Z', '#a5774c', n='soil'),
    part(ell(42, 82, 8, 5, -20), '#d9a45a', n='seed'),
    line('M 46 80 C 52 84 58 88 56 94', w=.7, k='#efe1c6', n='root'),
    part('M 49 66 C 48 56 50 48 49 40 L 52 40 C 53 48 51 56 52 66 Z', '#5aa64a', n='stem'),
    part('M 50 42 C 40 44 28 38 24 28 C 36 24 46 30 50 42 Z', '#7cc36a', n='leaf'),
    part('M 51 42 C 60 44 72 38 76 28 C 64 24 54 30 51 42 Z', '#7cc36a'),
], aka=['seedling', 'seed'])

art('cloud', 'ابر', [
    part('M 22 70 C 8 70 6 52 20 48 C 18 32 36 24 46 34 C 52 20 74 20 76 38 C 90 36 96 52 86 62 C 92 70 86 76 78 74 L 22 74 C 20 72 21 71 22 70 Z', '#f8fafc', n='cloud'),
    soft('M 14 64 C 18 72 30 74 40 72 L 78 72 C 86 72 90 68 88 62 C 82 68 70 66 60 68 C 46 70 30 70 14 64 Z', '#d5dee8'),
])

art('rain_cloud', 'ابر باران‌زا', [
    part('M 22 56 C 8 56 6 38 20 34 C 18 18 36 10 46 20 C 52 6 74 6 76 24 C 90 22 96 38 86 48 C 92 56 86 62 78 60 L 22 60 C 20 58 21 57 22 56 Z', '#b8c4d0', n='cloud'),
    soft('M 14 50 C 18 58 30 60 40 58 L 78 58 C 86 58 90 54 88 48 C 82 54 70 52 60 54 C 46 56 30 56 14 50 Z', '#8e9cab'),
    part('M 26 68 C 26 68 22 74 22 77 C 22 80 26 81 27 78 C 28 76 26 68 26 68 Z', '#3f87d6', n='rain'),
    part('M 46 72 C 46 72 42 78 42 81 C 42 84 46 85 47 82 C 48 80 46 72 46 72 Z', '#3f87d6'),
    part('M 66 68 C 66 68 62 74 62 77 C 62 80 66 81 67 78 C 68 76 66 68 66 68 Z', '#3f87d6'),
    part('M 36 84 C 36 84 32 90 32 93 C 32 96 36 97 37 94 C 38 92 36 84 36 84 Z', '#3f87d6'),
    part('M 56 86 C 56 86 52 92 52 95 C 52 98 56 99 57 96 C 58 94 56 86 56 86 Z', '#3f87d6'),
], aka=['rain'])

art('drop', 'قطرهٔ آب', [
    part('M 50 6 C 50 6 20 44 20 64 C 20 82 34 94 50 94 C 66 94 80 82 80 64 C 80 44 50 6 50 6 Z', '#4ea3e0', n='drop'),
    soft('M 50 94 C 66 94 80 82 80 64 C 80 56 76 48 72 40 C 74 58 66 78 50 86 C 42 90 32 88 26 84 C 32 90 40 94 50 94 Z', '#2f7fc1'),
    hi('M 34 62 C 34 72 38 78 46 82'),
], aka=['water drop', 'water'])

art('snowflake', 'برف‌دانه', [
    line('M 50 8 L 50 92 M 13.6 29 L 86.4 71 M 13.6 71 L 86.4 29', w=1.4, k='#3f87d6', n='snowflake'),
    line('M 42 16 L 50 24 L 58 16 M 42 84 L 50 76 L 58 84', w=1.1, k='#3f87d6'),
    line('M 18 40 L 25 33 L 17 26 M 82 60 L 75 67 L 83 74', w=1.1, k='#3f87d6'),
    line('M 18 60 L 25 67 L 17 74 M 82 40 L 75 33 L 83 26', w=1.1, k='#3f87d6'),
    part(C(50, 50, 5), '#cfe8fb'),
], aka=['snow', 'ice'])

art('ice_cube', 'یخ', [
    part('M 20 38 L 56 26 L 84 40 L 48 54 Z', '#e3f2fd', n='top'),
    part('M 20 38 L 48 54 L 48 88 L 20 72 Z', '#b9dcf5'),
    part('M 48 54 L 84 40 L 84 74 L 48 88 Z', '#94c7ec'),
    hi('M 26 44 L 26 62'), hi('M 30 38 L 52 31'),
], aka=['ice'])

art('flame', 'آتش', [
    part('M 50 6 C 60 24 80 34 78 60 C 76 82 62 94 50 94 C 36 94 22 82 22 62 C 22 46 32 40 36 26 C 42 36 44 42 46 46 C 48 30 46 20 50 6 Z', '#f2602e', n='flame'),
    part('M 50 40 C 56 52 66 58 64 72 C 62 84 56 90 50 90 C 42 90 36 84 36 74 C 36 64 42 60 44 52 C 46 58 48 60 50 62 C 50 54 48 48 50 40 Z', '#f7a531'),
    part('M 50 64 C 54 70 58 74 57 80 C 56 86 54 88 50 88 C 46 88 43 85 43 80 C 43 74 48 72 50 64 Z', '#fcd34d', t='f'),
], aka=['fire'])

art('mountain', 'کوه', [
    part('M 2 90 L 36 26 L 54 56 L 68 36 L 98 90 Z', '#8c7a68', n='mountain'),
    soft('M 36 26 L 54 56 L 46 90 L 70 90 L 54 56 L 68 36 L 98 90 L 78 90 Z', '#6e5e4f', a=.6),
    part('M 36 26 L 46 45 L 41 42 L 36 47 L 31 41 L 27 44 Z', '#ffffff', n='snow'),
    part('M 68 36 L 76 50 L 72 48 L 68 52 L 64 47 L 61 48 Z', '#ffffff'),
], aka=['mountains', 'hindu kush'])

art('volcano', 'آتشفشان', [
    part('M 2 92 L 34 36 L 66 36 L 98 92 Z', '#8a6a4a', n='volcano'),
    part('M 34 36 L 66 36 L 60 44 L 52 40 L 46 46 L 40 40 Z', '#e8553e', n='crater'),
    part('M 46 46 C 44 60 38 70 34 92 L 42 92 C 44 74 48 62 52 40 Z', '#f2602e', n='lava'),
    part('M 38 30 C 28 30 26 18 36 16 C 36 6 52 2 56 12 C 64 6 76 12 72 22 C 80 26 74 34 66 32 Z', '#9aa5b1', n='smoke'),
    soft('M 2 92 L 34 36 L 30 60 L 20 92 Z', '#a8845e', a=.7),
])

art('sea', 'دریا', [
    part('M 2 40 C 14 34 26 34 38 40 C 50 46 62 46 74 40 C 84 35 92 34 98 36 L 98 96 L 2 96 Z', '#3f87d6', n='water'),
    soft('M 2 58 C 14 52 26 52 38 58 C 50 64 62 64 74 58 C 84 53 92 52 98 54 L 98 96 L 2 96 Z', '#2c69ab'),
    line('M 8 74 C 18 70 26 70 34 74 M 52 82 C 62 78 70 78 78 82', w=.7, k='#cfe8fb'),
    hi('M 6 40 C 14 36 24 36 32 40'), hi('M 56 44 C 64 42 72 40 80 39'),
], aka=['ocean', 'waves', 'water'])

art('fish', 'ماهی', [
    part('M 14 50 C 26 26 60 24 74 44 L 92 28 L 90 50 L 92 72 L 74 56 C 60 76 26 74 14 50 Z', '#f39a2b', n='body'),
    part('M 40 32 C 46 22 58 22 62 30 Z', '#e07a1f', n='fin'),
    soft('M 14 50 C 26 70 58 74 72 58 C 56 66 30 64 14 50 Z', '#d0701c'),
    part(C(28, 46, 4), '#ffffff', n='eye'), part(C(28.5, 46.5, 2), INK, t='f'),
    line('M 44 38 C 48 46 48 54 44 62', w=.8), line('M 54 40 C 57 46 57 54 54 60', w=.6),
])

art('bird', 'پرنده', [
    part('M 22 48 C 22 34 36 26 48 32 C 60 36 72 44 86 40 C 80 56 66 70 46 70 C 32 70 22 62 22 48 Z', '#4ea3e0', n='body'),
    part(C(30, 40, 12), '#4ea3e0', n='head'),
    part('M 18 40 L 8 44 L 18 46 Z', '#f6a531', n='beak'),
    part('M 40 48 C 50 40 64 40 72 46 C 64 56 50 58 40 48 Z', '#2f7fc1', n='wing'),
    part(C(27, 37, 2.6), '#ffffff'), part(C(26.6, 37.2, 1.3), INK, t='f'),
    line('M 42 70 L 40 84 M 52 70 L 54 84 M 36 84 L 44 84 M 50 84 L 58 84', w=.8, k='#c57a1f', n='legs'),
])

art('butterfly', 'پروانه', [
    part('M 48 46 C 38 18 10 12 10 30 C 10 44 28 52 48 50 Z', '#f2602e', n='wing'),
    part('M 52 46 C 62 18 90 12 90 30 C 90 44 72 52 52 50 Z', '#f2602e'),
    part('M 48 52 C 30 54 18 66 22 78 C 28 88 44 76 48 58 Z', '#f7a531'),
    part('M 52 52 C 70 54 82 66 78 78 C 72 88 56 76 52 58 Z', '#f7a531'),
    part(C(24, 30, 5), '#2b3440', t='f'), part(C(76, 30, 5), '#2b3440', t='f'),
    part('M 47 36 C 47 30 53 30 53 36 L 53 76 C 53 82 47 82 47 76 Z', '#2b3440', n='body'),
    line('M 49 32 C 46 22 40 18 36 16 M 51 32 C 54 22 60 18 64 16', w=.8, n='antenna'),
])

# ───────────────────────── biology ─────────────────────────
art('animal_cell', 'حجرهٔ حیوانی', [
    part('M 50 8 C 74 8 92 24 92 48 C 92 74 76 92 50 92 C 26 92 8 76 8 52 C 8 28 24 8 50 8 Z', '#fbd9cf', n='cell membrane', w=1.3),
    soft('M 50 12 C 72 12 88 26 88 48 C 88 72 74 88 50 88 C 28 88 12 74 12 52 C 12 30 26 12 50 12 Z', '#fde9e2', n='cytoplasm'),
    line('M 30 38 C 26 46 26 58 32 66 M 34 34 C 30 44 30 58 36 68 M 70 36 C 74 44 74 56 70 64', w=.7, k='#b07cc7', n='endoplasmic reticulum'),
    part(C(50, 50, 15), '#a77bd6', n='nucleus'),
    part(C(53, 47, 5), '#6f4aa3', n='nucleolus'),
    part(ell(26, 28, 9, 5, -30), '#f39a2b', n='mitochondrion'), line('M 20 30 L 23 26 L 26 31 L 29 26 L 32 29', w=.6),
    part(ell(72, 74, 9, 5, 25), '#f39a2b'), line('M 66 72 L 69 76 L 72 71 L 75 77 L 78 73', w=.6),
    part('M 64 20 C 72 18 80 22 82 28 M 66 25 C 72 24 77 26 79 31 M 68 30 C 72 29 75 31 76 34', None, 'd', w=1.1, k='#3f87d6', n='golgi apparatus'),
    part(ell(30, 76, 6, 5), '#cfe8fb', n='vacuole'),
    part(C(40, 26, 1.6), '#2b3440', t='f', n='ribosome'), part(C(62, 66, 1.6), '#2b3440', t='f'), part(C(20, 58, 1.6), '#2b3440', t='f'),
    part(C(78, 50, 1.6), '#2b3440', t='f'), part(C(46, 80, 1.6), '#2b3440', t='f'), part(C(56, 30, 1.6), '#2b3440', t='f'),
], aka=['cell', 'human cell', 'animal cell'])

art('plant_cell', 'حجرهٔ نباتی', [
    part(rrect(6, 10, 88, 80, 10), '#9fd36b', n='cell wall', w=1.3),
    part(rrect(11, 15, 78, 70, 7), '#eaf6dc', n='cell membrane'),
    part(rrect(30, 26, 44, 46, 12), '#cfe8fb', n='vacuole'),
    part(C(22, 66, 9), '#a77bd6', n='nucleus'), part(C(24, 64, 3), '#6f4aa3', n='nucleolus'),
    part(ell(22, 28, 7, 4.5, -20), '#4c9b3c', n='chloroplast'), line('M 18 28 L 26 28 M 19 26 L 25 30', w=.5, k='#2f6b25'),
    part(ell(82, 40, 7, 4.5, 70), '#4c9b3c'), line('M 82 36 L 82 44', w=.5, k='#2f6b25'),
    part(ell(80, 70, 7, 4.5, 20), '#4c9b3c'), line('M 76 69 L 84 71', w=.5, k='#2f6b25'),
    part(ell(46, 79, 7, 4.5, 0), '#4c9b3c'), line('M 42 79 L 50 79', w=.5, k='#2f6b25'),
    part(ell(62, 18.5, 6, 3.5, 0), '#f39a2b', n='mitochondrion'),
    hi('M 14 22 C 16 18 20 16 24 15'),
], aka=['plant cell'])

art('heart_icon', 'قلب', [
    part('M 50 88 C 10 60 6 30 26 20 C 38 14 48 22 50 32 C 52 22 62 14 74 20 C 94 30 90 60 50 88 Z', '#e33d5a', n='heart'),
    soft('M 50 88 C 70 72 86 56 88 40 C 84 58 70 72 50 80 Z', '#b8243f'),
    hi('M 22 34 C 22 28 26 24 30 23'),
], aka=['love'])

# ───────────────────────── chemistry and physics ─────────────────────────
art('flask', 'فلاسک', [
    part('M 40 8 L 60 8 L 60 12 L 58 12 L 58 36 L 84 82 C 88 90 84 94 76 94 L 24 94 C 16 94 12 90 16 82 L 42 36 L 42 12 L 40 12 Z', '#eef6fb', n='flask'),
    part('M 30 62 L 70 62 L 84 84 C 86 90 82 92 76 92 L 24 92 C 18 92 14 90 16 84 Z', '#5ec27a', n='liquid'),
    soft('M 30 62 L 70 62 L 72 66 L 28 66 Z', '#8ad6a0'),
    part(C(44, 78, 3), '#c8f0d3'), part(C(56, 72, 2.2), '#c8f0d3'), part(C(50, 84, 2), '#c8f0d3'),
    hi('M 46 16 L 46 36 L 26 72'),
], aka=['erlenmeyer flask', 'chemistry'])

art('beaker', 'بیکر', [
    part('M 22 14 L 78 14 L 76 18 L 76 88 C 76 92 74 94 70 94 L 30 94 C 26 94 24 92 24 88 L 24 18 L 22 14 Z', '#eef6fb', n='beaker'),
    part('M 25 54 L 75 54 L 75 88 C 75 91 73 93 70 93 L 30 93 C 27 93 25 91 25 88 Z', '#4ea3e0', n='liquid'),
    soft('M 25 54 L 75 54 L 75 58 L 25 58 Z', '#86c2ec'),
    line('M 66 30 L 74 30 M 69 40 L 74 40 M 66 50 L 74 50 M 69 60 L 74 60 M 66 70 L 74 70', w=.6),
    hi('M 30 22 L 30 86'),
])

art('test_tube', 'لوله آزمایش', [
    part('M 40 6 L 60 6 L 60 80 C 60 94 40 94 40 80 Z', '#eef6fb', n='tube'),
    part('M 41 50 L 59 50 L 59 80 C 59 92 41 92 41 80 Z', '#e8553e', n='liquid'),
    soft('M 41 50 L 59 50 L 59 54 L 41 54 Z', '#f28b6e'),
    part('M 36 4 L 64 4 L 64 8 L 36 8 Z', '#aab4bf'),
    hi('M 45 12 L 45 82'),
])

art('atom', 'اتم', [
    part(ell(50, 50, 44, 15, 0), None, 'd', w=.9, k='#3f87d6', n='orbit'),
    part(ell(50, 50, 44, 15, 60), None, 'd', w=.9, k='#3f87d6'),
    part(ell(50, 50, 44, 15, -60), None, 'd', w=.9, k='#3f87d6'),
    part(C(46, 47, 6), '#e8553e', n='proton'), part(C(54, 47, 6), '#9aa5b1', n='neutron'), part(C(50, 54, 6), '#e8553e'), part(C(50, 44, 5.5), '#9aa5b1'),
    part(C(94, 50, 4), '#4ea3e0', n='electron'), part(C(28, 88, 4), '#4ea3e0'), part(C(28, 12, 4), '#4ea3e0'),
])

art('water_molecule', 'مالیکول آب', [
    part('M 38 50 L 22 70 M 62 50 L 78 70', None, 'd', w=2.2, n='bond'),
    part(C(50, 42, 20), '#e8553e', n='oxygen'),
    part(C(20, 72, 12), '#f3f5f8', n='hydrogen'), part(C(80, 72, 12), '#f3f5f8'),
    hi(arc(50, 42, 14, 200, 250)), hi(arc(20, 72, 8, 200, 250)), hi(arc(80, 72, 8, 200, 250)),
], aka=['h2o', 'molecule'])

art('spring', 'فنر', [
    part('M 50 4 L 50 14 C 76 16 76 24 50 24 C 24 24 24 32 50 34 C 76 36 76 44 50 44 C 24 44 24 52 50 54 C 76 56 76 64 50 64 C 24 64 24 72 50 74 L 50 82', None, 'd', w=1.4, k='#6e7c8a', n='spring'),
    part('M 38 82 L 62 82 L 62 96 L 38 96 Z', '#9aa5b1', n='weight'),
])

art('cube', 'مکعب', [
    part('M 20 34 L 58 22 L 84 36 L 46 48 Z', '#9fc9f1', n='top'),
    part('M 20 34 L 46 48 L 46 88 L 20 74 Z', '#4f95dc', n='front'),
    part('M 46 48 L 84 36 L 84 76 L 46 88 Z', '#3477bf', n='side'),
])

art('cylinder', 'استوانه', [
    part('M 22 24 L 22 78 C 22 92 78 92 78 78 L 78 24 Z', '#4f95dc', n='side'),
    soft('M 62 28 L 62 88 C 70 86 78 83 78 78 L 78 24 Z', '#3477bf'),
    part(ell(50, 24, 28, 9), '#9fc9f1', n='top'),
])

art('cone', 'مخروط', [
    part('M 50 8 L 82 78 C 82 92 18 92 18 78 Z', '#f2a33a', n='side'),
    soft('M 50 8 L 82 78 C 82 84 74 88 66 89 Z', '#d17f14'),
    part(ell(50, 78, 32, 9, 0, 0, 180, 30, False), None, 'd', w=.9, n='base'),
    part(ell(50, 78, 32, 9, 0, 180, 360, 30, False), None, 'd', w=.6, k='#b07a3a'),
])

art('pyramid', 'هرم', [
    part('M 50 10 L 14 78 L 56 90 Z', '#f6c945', n='face'),
    part('M 50 10 L 56 90 L 88 70 Z', '#d9a72a'),
    part('M 14 78 L 50 66 L 88 70', None, 'd', w=.6, k='#b8902a'),
    part('M 50 10 L 50 66', None, 'd', w=.6, k='#b8902a'),
])

art('sphere', 'کُره', [
    part(C(50, 50, 38), '#4f95dc', n='sphere'),
    soft(crescent(50, 50, 38, 40, .35), '#2c69ab', a=.9),
    part(ell(50, 50, 38, 10, 0, 0, 180, 30, False), None, 'd', w=.6, k='#2c69ab'),
    hi(arc(50, 50, 30, 200, 248)), hi('M 34 32 L 35 31'),
], aka=['ball shape'])

art('arrow_force', 'تیر نیرو', [
    part('M 10 44 L 64 44 L 64 30 L 92 50 L 64 70 L 64 56 L 10 56 Z', '#e8553e', n='arrow'),
], aka=['force arrow'])


# ───────────────────────── where names point, and the frame each drawing really uses ─────────────────────────
AT = {('animal_cell', 'cell membrane'): [91, 46], ('animal_cell', 'cytoplasm'): [22, 42], ('plant_cell', 'cell wall'): [7.5, 50],
      ('plant_cell', 'cell membrane'): [12.5, 42], ('tree', 'leaves'): [28, 28], ('apple_tree', 'leaves'): [26, 44], ('earth', 'ocean'): [72, 28],
      ('plant', 'soil'): [84, 84], ('sprout', 'soil'): [82, 86], ('car', 'body'): [88, 56], ('house', 'wall'): [80, 74], ('book', 'page'): [26, 52],
      ('clock', 'face'): [64, 70], ('clock', 'frame'): [89, 50], ('flask', 'flask'): [50, 24], ('beaker', 'beaker'): [50, 32], ('thermometer', 'glass'): [50, 30],
      ('bulb', 'glass'): [50, 24], ('magnet', 'magnet'): [22, 62], ('planet', 'planet'): [50, 34], ('planet', 'rings'): [88, 50], ('sun', 'rays'): [50, 7],
      ('atom', 'orbit'): [7, 50], ('mountain', 'mountain'): [82, 82], ('volcano', 'volcano'): [80, 86], ('leaf', 'leaf'): [40, 58], ('teapot', 'pot'): [36, 70]}
for (k, n), at in AT.items():
    hit = [pp for pp in ART[k]['p'] if pp.get('n') == n]
    assert hit, (k, n)
    hit[0]['at'] = at
VB = {'sea': [0, 30, 100, 68], 'mountain': [0, 22, 100, 72], 'naan': [6, 20, 88, 60], 'car': [4, 26, 92, 52], 'house': [4, 30, 92, 66],
      'battery': [10, 30, 84, 44], 'book': [4, 20, 92, 70], 'cloud': [4, 18, 94, 60], 'fish': [10, 20, 84, 60], 'bird': [6, 24, 82, 64],
      'teapot': [8, 24, 90, 62], 'arrow_force': [8, 28, 86, 44], 'spring': [26, 2, 48, 96], 'test_tube': [30, 2, 40, 94], 'thermometer': [26, 4, 48, 90],
      'feather': [22, 4, 60, 96], 'person': [12, 6, 76, 90], 'kite': [16, 4, 68, 96], 'rocket': [18, 2, 64, 98], 'pencil': [18, 12, 74, 78],
      'magnet': [14, 10, 72, 74], 'scale': [2, 14, 96, 80], 'leaf': [6, 10, 86, 86], 'water_molecule': [6, 20, 88, 66], 'planet': [2, 20, 96, 64]}
for k, vb in VB.items():
    ART[k]['vb'] = vb


# ───────────────────────── write the file ─────────────────────────
def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    target = os.path.join(root, 'static', 'board_art.js')
    with open(target, encoding='utf-8') as f:
        src = f.read()
    blob = json.dumps(ART, ensure_ascii=False, separators=(',', ':'))
    new = re.sub(r'/\*ART-JSON\*/.*?/\*END-ART\*/', lambda m: '/*ART-JSON*/' + blob + '/*END-ART*/', src, flags=re.S)
    with open(target, 'w', encoding='utf-8') as f:
        f.write(new)
    print(len(ART), 'illustrations,', len(blob), 'bytes')


if __name__ == '__main__':
    main()
