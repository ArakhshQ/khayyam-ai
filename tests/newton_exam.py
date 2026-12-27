"""The exam of the Newton topic: tests/newton_questions.txt, each question asked at the start of a class.   python -X utf8 tests/newton_exam.py"""
import os, sys, time
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, '.')
import lesson_bank as LB
import topics.newton as N


def run(show=True):
    bank, n = LB.Bank(N), dict(right=0, asked=0, passed=0, wrong=0, off_ok=0, off_wrong=0, off_asked=0)
    slow, bad = 0, []
    for line in open('tests/newton_questions.txt', encoding='utf-8'):
        if line.startswith('#') or not line.strip():
            continue
        q, want = [x.strip() for x in line.split('|')]
        t = time.perf_counter()
        a = bank.answer(q, {})
        slow = max(slow, time.perf_counter() - t)
        got = a and (a['unit'] or a['kind'])
        if want == '-':
            k = 'off_ok' if a is None else 'off_asked' if a['kind'] == 'which' else 'off_wrong'
        elif a is None:
            k = 'passed'
        elif a['kind'] == 'which':
            k = 'asked' if set(got.split('/')) & set(want.split()) else 'wrong'
        else:
            k = 'right' if got in want.split() else 'wrong'
        n[k] += 1
        if k not in ('right', 'off_ok'):
            bad.append((k, q, want, got, a and a['score']))
    if show:
        for b in bad:
            print(*b, sep=' | ')
        print(n, 'slowest %.0f ms' % (slow * 1000))
    return n


if __name__ == '__main__':
    run()
