// Formulas inside Dari lines keep their left-to-right order (static/main.js, MathDir). Run: node tests/test_direction.mjs
import fs from 'node:fs'; import vm from 'node:vm';
const w = { document: { querySelector: () => null, addEventListener() {}, documentElement: {} }, addEventListener() {}, fetch() {}, Headers, location: {}, navigator: {}, console, setTimeout }; w.window = w; vm.createContext(w);
try { vm.runInContext(fs.readFileSync(new URL('../static/main.js', import.meta.url), 'utf8'), w); } catch (e) { if (!w.MathDir) throw e; }
let fails = 0; const L = '\u200e';
// input -> the pieces; a piece in [brackets] is kept left to right
for (let [s, want] of [
  ['c = ؟', '[c = ؟]'], ['وتر: c = ؟', 'وتر: |[c = ؟]'], ['۳ + ؟ = ۷', '[۳ + ؟ = ۷]'], ['؟ + ۳ = ۷', '[؟ + ۳ = ۷]'], ['x + ? = ?', '[x + ? = ?]'],
  ['F = کتله × a', `[F = ${L}کتله${L} × a]`], ['v = فاصله / زمان', `[v = ${L}فاصله${L} / ${L}زمان${L}]`], ['sin 30° = ½', '[sin 30° = ½]'],
  ['نیرو = کتله × شتاب', 'نیرو |[=]| کتله |[×]| شتاب'], ['اگر x = 5 باشد، y چند است؟', 'اگر |[x = 5]| باشد، |[y]| چند است؟'],
  ['x = 5؟', '[x = 5]|؟'], ['a² + b² = c²', '[a² + b² = c²]'], ['(x + 2)(x - 3) = 0', '[(x + 2)(x - 3) = 0]'], ['2H₂ + O₂ → 2H₂O', '[2H₂ + O₂ → 2H₂O]'],
  ['سرعت v = d / t است', 'سرعت |[v = d / t]| است'], ['I am a student یعنی من شاگرد هستم', '[I am a student]| یعنی من شاگرد هستم'], ['x = -3', '[x = -3]'], ['زاویه ۹۰° است', 'زاویه ۹۰° است'], ['سلام؟', 'سلام؟'], ['a = ۲٫۵', '[a = ۲٫۵]'], ['۲۵٪ از ۸۰ = ۲۰', '۲۵٪ از |[۸۰ = ۲۰]'], 
  ['قوهٔ خالص = ۰', 'قوهٔ خالص |[=]| ۰'], ['قوهٔ خالص = ۰ ؟', 'قوهٔ خالص |[=]| ۰ ؟'], ['قوه × ۲ ← شتاب × ۲', 'قوه |[×]| ۲ |[←]| شتاب |[×]| ۲'], ['۱۰ ← ۲۰ در ۵ ثانیه', '۱۰ |[←]| ۲۰ در ۵ ثانیه'],
  ['سیب خرد ≈ ۱ N', 'سیب خرد |[≈]| |[۱ N]'], ['قوه = ؟', 'قوه |[=]| ؟'], ['۲ × شتاب', '۲ |[×]| شتاب'], ['مجموع = ۱۰ + ۵ = ۱۵', 'مجموع |[=]| |[۱۰ + ۵ = ۱۵]'], ['عدد -۳ است', 'عدد |[-۳]| است'], ['شتاب = 4 m/s²', 'شتاب |[=]| |[4 m/s²]'], ['', '']]) {
  want = want.replace(/\[[^\]]*\]/g, m => m.replace(/؟/g, L + '؟' + L));
  const got = w.MathDir.runs(s).map(r => r.math ? '[' + r.t + ']' : r.t).join('|'), ok = got === want; if (!ok) fails++;
  console.log(ok ? 'ok  ' : 'FAIL', s, ok ? '' : ' got ' + got + '  want ' + want);
}
console.log('FAILS', fails); process.exit(fails ? 1 : 0);
