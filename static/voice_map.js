/* When is each word spoken? Read from the sound itself: where the voice starts and ends, and the pauses at commas.
   KB.voiceMap(text, samples, rate) -> function (letter position) -> seconds.  Without samples: an even spread over `secs`. */
(function (global) {
  'use strict';
  var KB = global.KB = global.KB || {}, BREAK = /[،,.؟?!؛:]/;
  // how much time a letter takes, roughly: a sign that is not spoken takes none, a gap between words a little
  function weight(ch) { return /\s/.test(ch) ? .5 : /[‌ً-ْ]/.test(ch) || BREAK.test(ch) ? 0 : /[اآوی]/.test(ch) ? 1.25 : 1; }
  function spread(text, a, b, t0, t1) {                     // letters a..b spoken evenly from t0 to t1
    var sum = 0, at = [], i; for (i = a; i < b; i++) { at.push(sum); sum += weight(text[i]); }
    return at.map(function (x) { return t0 + (t1 - t0) * x / (sum || 1); });
  }
  KB.voiceMap = function (text, samples, rate, secs) {
    var n = text.length, start = 0, end = secs || 0, gaps = [];
    if (samples && samples.length && rate) {
      var hop = Math.round(rate * .01), lev = [], peak = 0;
      for (var i = 0; i + hop <= samples.length; i += hop) { var s = 0; for (var j = 0; j < hop; j++) s += samples[i + j] * samples[i + j]; s = Math.sqrt(s / hop); lev.push(s); if (s > peak) peak = s; }
      var loud = peak * .05, f = 0, l = lev.length - 1;
      while (f < l && lev[f] < loud) f++; while (l > f && lev[l] < loud) l--;
      if (l > f) { start = f * .01; end = (l + 1) * .01; }
      for (var k = f, q = 0; k <= l; k++) { if (lev[k] < loud) q++; else { if (q >= 9) gaps.push([(k - q) * .01, k * .01]); q = 0; } }
    }
    var cuts = []; for (var c = 0; c < n - 1; c++) if (BREAK.test(text[c]) && !BREAK.test(text[c + 1])) cuts.push(c + 1);
    var even = spread(text, 0, n, start, end), out = [], used = 0, from = 0, t = start;
    cuts.forEach(function (c) {                              // each comma: the pause nearest to where it is expected
      var best = null; for (var g = used; g < gaps.length; g++) { var d = Math.abs((gaps[g][0] + gaps[g][1]) / 2 - even[c]); if (d < .7 && (!best || d < best[0])) best = [d, g]; }
      if (!best || gaps[best[1]][0] <= t) return;
      out = out.concat(spread(text, from, c, t, gaps[best[1]][0])); from = c; t = gaps[best[1]][1]; used = best[1] + 1;
    });
    out = out.concat(spread(text, from, n, t, end));
    var at = function (i) { return i >= n ? end : out[Math.max(0, i | 0)]; }; at.start = start; at.end = end; at.pauses = cuts.length ? used : 0;
    return at;
  };
})(typeof window === 'undefined' ? globalThis : window);
