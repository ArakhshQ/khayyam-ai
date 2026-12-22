"""Exact arithmetic for the assistant (the "calculate" tool): expressions, statistics, simple equations. No model, no cost.

The expression comes from a model, so nothing is ever eval()-ed: it is parsed to a syntax tree and only numbers, + - * / // % **,
comparisons and the functions listed here are walked. Sizes are bounded so it cannot hang the server.
"""
import ast
import math
import operator
import re
import statistics
from fractions import Fraction

_DIGITS = str.maketrans('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩٫', '01234567890123456789.')
_OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Mod: operator.mod, ast.FloorDiv: operator.floordiv}


class CalcError(ValueError):
    pass


def _num(v):
    if isinstance(v, bool) or not isinstance(v, (int, float, Fraction)):
        raise CalcError('not a number')
    if isinstance(v, float) and (math.isnan(v) or math.isinf(v)):
        raise CalcError('result is not a finite number')
    if abs(v) > 10 ** 300:
        raise CalcError('number too large')
    return v


def _pow(a, b):
    if abs(b) > 1000:
        raise CalcError('power too large')
    if isinstance(b, Fraction) and b.denominator == 1:
        b = int(b)
    if isinstance(b, int) and not isinstance(a, float):
        if a == 0 and b < 0:
            raise CalcError('division by zero')
        if abs(b) * max(1, math.log10(max(1, abs(a.numerator), a.denominator)) if isinstance(a, Fraction) else math.log10(max(1, abs(a)))) > 400:
            raise CalcError('number too large')
        return Fraction(a) ** b
    r = float(a) ** float(b)
    if isinstance(r, complex):
        raise CalcError('root of a negative number')
    return r


def _root(x, n=2):
    x, n = Fraction(x) if not isinstance(x, float) else x, int(n)
    if n < 1:
        raise CalcError('bad root')
    if x < 0 and n % 2 == 0:
        raise CalcError('root of a negative number')
    if isinstance(x, Fraction):                       # exact when it is a perfect power
        s, a = (-1 if x < 0 else 1), abs(x)
        p, q = round(a.numerator ** (1 / n)), round(a.denominator ** (1 / n))
        if p ** n == a.numerator and q ** n == a.denominator:
            return Fraction(s * p, q)
    return math.copysign(abs(float(x)) ** (1 / n), float(x))


def _round(x, n=0):
    x, k = Fraction(repr(x)) if isinstance(x, float) else Fraction(x), Fraction(10) ** max(-15, min(15, int(n)))
    return Fraction(math.floor(abs(x) * k + Fraction(1, 2)) * (-1 if x < 0 else 1)) / k          # half goes up, as taught in school


def _fact(n):
    n = Fraction(n)
    if n.denominator != 1 or not 0 <= n <= 160:
        raise CalcError('factorial needs a whole number from 0 to 160')
    return math.factorial(int(n))


def _whole(*xs):
    out = [Fraction(x) for x in xs]
    if any(x.denominator != 1 or abs(x) > 10 ** 15 for x in out):
        raise CalcError('whole numbers needed')
    return [int(x) for x in out]


def _comb(n, k, perm=False):
    n, k = _whole(n, k)
    if not 0 <= k <= 1000 or not 0 <= n <= 5000:
        raise CalcError('out of range')
    return math.perm(n, k) if perm else math.comb(n, k)


def _f(fn):
    return lambda *a: fn(*[float(x) for x in a])


_FUNCS = {
    'sqrt': _root, 'cbrt': lambda x: _root(x, 3), 'root': _root, 'abs': abs, 'factorial': _fact,
    'round': lambda x, n=0: _round(x, n),
    'floor': math.floor, 'ceil': math.ceil,
    'sin': _f(lambda d: math.sin(math.radians(d))), 'cos': _f(lambda d: math.cos(math.radians(d))), 'tan': _f(lambda d: math.tan(math.radians(d))),
    'asin': _f(lambda v: math.degrees(math.asin(v))), 'acos': _f(lambda v: math.degrees(math.acos(v))), 'atan': _f(lambda v: math.degrees(math.atan(v))),
    'ln': _f(math.log), 'log': _f(lambda x, b=10.0: math.log10(x) if b == 10 else math.log(x, b)), 'log2': _f(math.log2), 'exp': _f(math.exp),
    'gcd': lambda *a: math.gcd(*_whole(*a)), 'lcm': lambda *a: math.lcm(*_whole(*a)),
    'comb': _comb, 'perm': lambda n, k: _comb(n, k, True),
    'min': lambda *a: min(a), 'max': lambda *a: max(a), 'sum': lambda *a: sum(a), 'mean': lambda *a: sum(a) / Fraction(len(a)) if not any(isinstance(x, float) for x in a) else statistics.fmean(map(float, a)),
    'median': lambda *a: statistics.median(a), 'stdev': lambda *a: statistics.stdev(map(float, a)), 'pstdev': lambda *a: statistics.pstdev(map(float, a)),
}
_CONST = {'pi': math.pi, 'e': math.e}


def _eval(n, depth=0):
    if depth > 60:
        raise CalcError('too deep')
    if isinstance(n, ast.Expression):
        return _eval(n.body, depth + 1)
    if isinstance(n, ast.Constant):
        if isinstance(n.value, bool) or not isinstance(n.value, (int, float)):
            raise CalcError('only numbers')
        return _num(n.value if isinstance(n.value, int) else Fraction(repr(n.value)))
    if isinstance(n, ast.Name):
        if n.id.lower() in _CONST:
            return _CONST[n.id.lower()]
        raise CalcError('unknown name: ' + n.id[:20])
    if isinstance(n, ast.UnaryOp) and isinstance(n.op, (ast.USub, ast.UAdd)):
        v = _eval(n.operand, depth + 1)
        return -v if isinstance(n.op, ast.USub) else v
    if isinstance(n, ast.BinOp):
        a, b = _eval(n.left, depth + 1), _eval(n.right, depth + 1)
        if isinstance(n.op, ast.Pow):
            return _num(_pow(a, b))
        if isinstance(n.op, (ast.Div, ast.Mod, ast.FloorDiv)) and b == 0:
            raise CalcError('division by zero')
        if isinstance(n.op, ast.Div):
            return _num(a / b if isinstance(a, float) or isinstance(b, float) else Fraction(a) / Fraction(b))
        if type(n.op) in _OPS:
            return _num(_OPS[type(n.op)](a, b))
    if isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and not n.keywords and n.func.id.lower() in _FUNCS:
        args = []
        for x in n.args[:500]:
            args += [_eval(y, depth + 1) for y in x.elts[:500]] if isinstance(x, (ast.List, ast.Tuple)) else [_eval(x, depth + 1)]
        if not args:
            raise CalcError('no numbers given')
        try:
            return _num(_FUNCS[n.func.id.lower()](*args))
        except CalcError:
            raise
        except (ValueError, TypeError, OverflowError, ZeroDivisionError, statistics.StatisticsError) as exc:
            raise CalcError(str(exc)[:80] or 'not possible') from exc
    raise CalcError('not a calculation')


def _clean(s):
    t = str(s or '').translate(_DIGITS).strip()
    for a, b in (('×', '*'), ('·', '*'), ('÷', '/'), ('−', '-'), ('–', '-'), ('^', '**'), ('٬', ''), ('،', ','), ('²', '**2'), ('³', '**3'), ('π', 'pi'),
                 ('\u200e', ''), ('\u200f', ''), ('\u2066', ''), ('\u2069', '')):
        t = t.replace(a, b)
    t = re.sub(r'√\s*(\d+(?:\.\d+)?)', r'sqrt(\1)', t).replace('√', 'sqrt')
    if not re.search(r'[A-Za-z]\s*\(', t):                       # 1,250,000 -> 1250000 (not inside a function's arguments)
        t = re.sub(r'(?<=\d),(?=\d{3}(?!\d))', '', t)
    t = re.sub(r'(\d+(?:\.\d+)?)\s*%\s*(?:of|از)\s*', r'(\1/100)*', t, flags=re.I)
    t = re.sub(r'(\d+(?:\.\d+)?)\s*%(?!\s*[\d(A-Za-z])', r'(\1/100)', t)      # 15% -> 0.15; "17 % 5" stays a remainder
    return t


def show(v):
    """A number the way it should be read: exact when short, else 12 significant digits."""
    if isinstance(v, Fraction):
        if v.denominator == 1:
            v = int(v)
        else:
            d = v.denominator
            for p in (2, 5):
                while d % p == 0:
                    d //= p
            if d == 1 and v.denominator <= 10 ** 12:                 # a short decimal: write it exactly
                import decimal
                with decimal.localcontext() as ctx:
                    ctx.prec = 60
                    s = format(decimal.Decimal(v.numerator) / decimal.Decimal(v.denominator), 'f')
                if len(s) <= 40:
                    return s
            return '%.12g' % float(v)
    if isinstance(v, int):
        return str(v) if abs(v) < 10 ** 40 else '%.12e' % v
    r = round(v, 12)
    return str(int(r)) if r == int(r) and abs(r) < 1e15 else '%.12g' % v


def calculate(expression):
    """-> {'result': '...', 'fraction': '7/3' (when useful)} or raises CalcError."""
    t = _clean(expression)
    if not t or len(t) > 1500:
        raise CalcError('empty or too long')
    try:
        tree = ast.parse(t, mode='eval')
    except (SyntaxError, ValueError, RecursionError, MemoryError) as exc:
        raise CalcError('not a calculation I can read') from exc
    v = _eval(tree)
    out = {'result': show(v)}
    if isinstance(v, Fraction) and v.denominator != 1 and v.denominator <= 10000:
        out['fraction'] = '%d/%d' % (v.numerator, v.denominator)
    return out


def solve(equations):
    """Up to 3 equations as text ('2x+3=11', 'x+y=5') -> {'solutions': [...]}. Polynomials up to degree 4 in one unknown, or a linear system."""
    import sympy
    import quiz_check
    eqs = [e for e in re.split(r'[;\n]|,(?=[^()]*=)', str(equations or '')) if e.strip()][:3]
    if not eqs:
        raise CalcError('no equation')
    exprs = []
    for e in eqs:
        parts = _clean(e).replace('**', '^').split('=')
        sides = [quiz_check.to_expr(p) for p in parts]
        if len(parts) != 2 or any(s is None for s in sides):
            raise CalcError('not an equation I can read')
        exprs.append(sympy.expand(sympy.nsimplify(sides[0].doit() - sides[1].doit(), rational=True)))
    syms = sorted(set().union(*[x.free_symbols for x in exprs]), key=str)
    if not syms:
        raise CalcError('no unknown')
    if len(exprs) == 1 and len(syms) == 1:
        try:
            poly = sympy.Poly(sympy.numer(sympy.together(exprs[0])), syms[0])
        except sympy.PolynomialError as exc:
            raise CalcError('only polynomial equations') from exc
        if not 1 <= poly.degree() <= 4:
            raise CalcError('only degree 1 to 4')
        den = sympy.denom(sympy.together(exprs[0]))
        out = []
        for r, m in (sympy.roots(poly) if poly.degree() <= 2 else {sympy.nsimplify(k) if k.is_rational else k: v for k, v in sympy.roots(poly, quintics=False).items()}).items():
            if den.has(syms[0]) and den.subs(syms[0], r) == 0:
                continue
            c = complex(r.evalf())
            exact = str(r).replace('**', '^')
            if abs(c.imag) > 1e-9:
                item = {'%s' % syms[0]: exact if len(exact) < 40 else '%.6g %s %.6gi' % (c.real, '+' if c.imag > 0 else '-', abs(c.imag)), 'complex': True}
            else:
                item = {'%s' % syms[0]: exact if len(exact) < 40 else show(c.real)}
                if not r.is_integer:
                    item['approx'] = show(c.real)
            out.append(item)
        real = [x for x in out if not x.get('complex')]
        return {'solutions': real or out, 'note': '' if real else 'no real solution (complex ones listed)'}
    try:
        sol = sympy.linsolve(exprs, *syms)
    except Exception as exc:
        raise CalcError('only linear systems') from exc
    sols = [dict((str(s), str(v)) for s, v in zip(syms, t)) for t in sol]
    return {'solutions': sols, 'note': '' if sols else 'no solution'}
