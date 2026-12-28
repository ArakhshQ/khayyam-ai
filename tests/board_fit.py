"""Every prepared piece, the calculator and the exercises on the real page model: nothing without a place, nothing over something else."""
import copy, json, os, subprocess, sys
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, '.')
import lesson_bank as LB, topics.newton as N


def pages():
    out = {}
    for uid, u in N.UNITS.items():
        c = u['check']
        out[uid] = u['beats'] + ([c['ask']] + c['yes'] if c else [])
        if c:
            out[uid + '+hint'] = u['beats'] + [c['ask']] + c['hint'] + c['yes']
    for i, p in enumerate([dict(F=None, m=1200, a=2.5), dict(F=20, m=None, a=4), dict(F=3000, m=25, a=None), dict(F=7, m=3, a=None)]):
        out['solve%d' % i] = N.solve(p)
    for i in range(12):
        b, c = N.exercises()
        out['practice%d' % i] = b + [c['ask']] + c['hint'] + c['yes']
    return {k: [LB.finish(x, '') for x in copy.deepcopy(v)] for k, v in out.items()}


if __name__ == '__main__':
    from concurrent.futures import ThreadPoolExecutor
    P = pages()
    run = lambda n: subprocess.run(['node', 'tests/board_fit.mjs'] + sys.argv[1:], input=json.dumps(dict(list(P.items())[n::4])), capture_output=True, encoding='utf-8')
    with ThreadPoolExecutor(4) as pool:                        # four at a time
        R = list(pool.map(run, range(4)))
    fails = 0
    for r in R:
        lines = r.stdout.strip().split('\n')
        fails += int(lines[-1].split()[-1]) if lines[-1].startswith('FAILS') else 1
        print('\n'.join(lines[:-1]), r.stderr[-900:])
    print('FAILS', fails)
