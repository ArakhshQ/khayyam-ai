"""Every figure of tools/writers/figs.txt and every drawing (things, people in every pose, turned ones) must build and find its place on the board.   python -X utf8 tests/test_figs.py [-v]"""
import json, os, re, subprocess, sys
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, '.')
from topics import figs, script

bad, pages = [], {}
lines = [l.split(' | ')[0].strip() for l in open('tools/writers/figs.txt', encoding='utf-8') if ' | ' in l]
for i, s in enumerate(lines):
    try:
        o = script.Page().op('fig ' + s)[0]
        if len(json.dumps(o, ensure_ascii=False)) > 90000: bad.append((s, 'too heavy', len(json.dumps(o))))
        for a in o['art'] + o.get('move', []) + [q for f in o.get('frames', []) for q in f]:
            for x, y in ([a[1:3]] if a[0] in 'to' else [a[2:4]] if a[0] == 'g' else a[1]):
                if not (-1 <= x <= o['w'] + 1 and -1 <= y <= o['h'] + 22): bad.append((s, 'outside its frame', a)); break
        t = [a for a in o['art'] + o.get('move', []) if a[0] == 't']                          # words must not lie on each other
        for j, a in enumerate(t):
            for b in t[:j]:
                if abs(a[2] - b[2]) < 11 and abs(a[1] - b[1]) < (len(a[3]) * a[5] + len(b[3]) * b[5]) * .17: bad.append((s, 'words on each other', a[3], b[3]))
        pages['fig %02d %s' % (i, s)] = [dict(say='', page=True, do=[o])]
    except Exception as e:
        bad.append((s, type(e).__name__, e))
for s in ('plot -1,1,-1,1 __import__("os")', 'plot 0,1,0,1 x**99999', 'draw plot', '_p 1', 'math', 'nothing', 'solid cube q:1', 'mol xyz'):       # files may come from others: this must be refused
    try: script.Page().op('fig ' + s); bad.append((s, 'was not refused'))
    except (ValueError, TypeError, KeyError): pass
have = {n for n in dir(figs) if callable(getattr(figs, n)) and getattr(getattr(figs, n), '__module__', '').startswith('topics.figs') and n[0] != '_' and n != 'draw'}
used = {re.split('[ #]', l)[0] for l in lines}
if have - used: bad.append(('not in figs.txt', sorted(have - used)))

names = re.findall(r"^  T\('(\w+)'", open('static/board_things.js', encoding='utf-8').read(), re.M)
people = open('static/board_people.js', encoding='utf-8').read()
who = re.findall(r'(\w+): \{ dress', people); side = re.findall(r'(\w+): \{ t:', people); front = re.findall(r'(\w+): \[\[', people.split('var FRONT')[1].split('\n')[0])
arts = names + [n + '_flip' for n in names[::9]] + [n + '_turn%d' % (25 + i * 30) for i, n in enumerate(names[::14])]
arts += ['%s_%s_%s' % (w, p, v) for i, p in enumerate(side) for w, v in ((who[i % 8], 'right'), (who[(i + 3) % 8], 'left'))] + ['%s_%s_%s' % (who[(i + j) % 8], p, v) for i, p in enumerate(front) for j, v in enumerate(('front', 'back'))]
if len(names) != len(set(names)): bad.append(('two things with one name', [n for n in names if names.count(n) > 1]))
for a in arts: pages['pic ' + a] = [dict(say='', page=True, do=[script.Page().op('pic ' + a)[0]])]
# things that are set in motion: they must find room, and the pen must still find the numbers on them
def beats(*lines):
    p = script.Page(); return [dict(say='', page=not i, do=[o for x in l for o in p.op(x)]) for i, l in enumerate(lines)]
for k, l in dict(go=(['pic girl_walk_right#g'], ['b>g:۵ kg'], ['go g left 120'], ['go g right 60'], ['p>g:باز هم']), both=(['pic girl_push_right#g', 'pic crate#b'], ['go g+b left 60']), swing=(['pic lamp#l'], ['swing l 12 2']), spin=(['pic wheel#w'], ['spin w']),
                 rest=(['pic heart_organ#h'], ['pulse h'], ['pic boat#b'], ['float b', 'shake h']), numbers=(['fig push#p girl m:۵_kg a:۲_m/s² F:؟'], ['circle p~۵ kg'], ['=:F = 5 \\times 2'])).items():
    pages['move ' + k] = beats(*l)
if '-v' in sys.argv: json.dump(pages, open('static/_pages.json', 'w', encoding='utf-8'), ensure_ascii=False)
r = subprocess.run(['node', 'tests/board_fit.mjs'], input=json.dumps(pages), capture_output=True, encoding='utf-8')
print(r.stdout.strip()[-3000:].replace('FAILS', 'board problems'), r.stderr[-600:])
if not re.search(r'FAILS 0', r.stdout): bad.append(('board', 'see above'))
for b in bad: print('FAIL', *b, sep=' | ')
print('figures %d, things %d, people %d ways x %d persons' % (len(lines), len(names), len(side) * 2 + len(front) * 2, len(who))); print('FAILS', len(bad))
