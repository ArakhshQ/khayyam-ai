/* Coloured pencil, drawn the way a person sketches: lines first, nothing filled in. The shapes come from board_pics.js; here they become
   separate strokes of a hand. Writing, lines and drawings share one grain. Needs board_pics.js and board.js; free class only. */
(function (global) {
  'use strict';
  var KB = global.KB, TAU = Math.PI * 2, CREAM = [246, 243, 230];
  function rgb(c) { var m = /rgba?\(([^)]+)\)/.exec(c); if (m) return m[1].split(',').slice(0, 3).map(Number); return [1, 3, 5].map(function (i) { return parseInt(c.length === 4 ? c[(i + 1) / 2] + c[(i + 1) / 2] : c.substr(i, 2), 16); }); }
  function hex(c) { return '#' + c.map(function (v) { v = Math.round(KB.clamp(v, 0, 255) / 12) * 12; return ('0' + Math.min(255, v).toString(16)).slice(-2); }).join(''); }
  function mix(a, b, t) { return a.map(function (v, i) { return v + (b[i] - v) * t; }); }
  function lum(c) { return (c[0] * .3 + c[1] * .59 + c[2] * .11) / 255; }
  function pencil(c) { var m = Math.max(c[0], c[1], c[2], 1); return m < 178 ? mix(c.map(function (v) { return v * 178 / m; }), [150, 165, 165], .14) : c; }      // a dark pencil must still be seen on a green board
  function base(f) { var c = typeof f === 'string' ? [f] : f.c, m = c.map(rgb); return m[Math.floor((m.length - 1) / 2 + .5)] || m[0]; }
  function inside(polys, x, y) { var on = false; polys.forEach(function (p) { for (var i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) on = !on; }); return on; }
  /* How a hand draws it. The outline is many separate strokes: each begins at a corner, presses, lifts, runs a little too far, and the long ones
     are gone over once more, not quite in the same place. The whole thing is slightly out of true. Only the side away from the light is shaded,
     with short strokes that start at the edge and thin out inwards; the light side stays empty board. */
  function sketch(plan) {
    var out = [], rnd = KB.rng(KB.hash(plan.key) + 11), big = KB.clamp(plan.w / 150, .6, 1.35), len = 0, z = Math.max(plan.w, plan.h);
    var n1 = KB.noise(plan.key.length * 77 + 5), n2 = KB.noise(plan.key.length * 131 + 9), am = z * .014;
    var warp = function (q) { return [q[0] + n1(q[1] / z * 2.2 + 3) * am + n2(q[0] / z * 3 + 1) * am * .5, q[1] + n2(q[0] / z * 2.2 + 7) * am + n1(q[1] / z * 3 + 5) * am * .5]; };
    // one stroke of the pencil; press: how hard. It is thin where it starts, full in the middle, and runs out at the end
    function stroke(pts, col, w, press, raw) {
      var pl = KB.poly(KB.resample(raw ? pts : pts.map(warp), 5)), L = pl.len, i; if (L < 2) return;
      var nz = KB.noise((rnd() * 1e6) | 0), nx = KB.noise((rnd() * 1e6) | 0), P = pl.pts, sway = Math.min(1.6, L * .018) * big, last = null;
      for (i = 0; i < P.length; i++) {
        var u = pl.cum[i] / L, a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, o = nx(pl.cum[i] / 45) * sway, q = [P[i][0] - (b[1] - a[1]) / d * o, P[i][1] + (b[0] - a[0]) / d * o];
        if (last) { len += Math.hypot(q[0] - last[0], q[1] - last[1]); var f = Math.min(1, .35 + u * 5, .22 + (1 - u) * 3.2) * (.8 + .35 * nz(pl.cum[i] / 22)); out.push({ p: [last, q], c: col, w: Math.max(.55, w * f), a: KB.clamp(press * (.75 + .4 * f), .2, 1), at: len }); }
        last = q;
      }
    }
    // an outline falls apart at its corners into the strokes a hand would make
    function pieces(poly, shut) {
      var pts = KB.resample(shut ? poly.concat([poly[0]]) : poly, 3), n = pts.length, cuts = [0], i, k = 3;
      for (i = k; i < n - k; i++) { var a = Math.atan2(pts[i][1] - pts[i - k][1], pts[i][0] - pts[i - k][0]), b = Math.atan2(pts[i + k][1] - pts[i][1], pts[i + k][0] - pts[i][0]), t = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))); if (t > .62 && i - cuts[cuts.length - 1] > 4) { cuts.push(i); i += 2; } }
      cuts.push(n - 1); var r = [];
      for (i = 0; i + 1 < cuts.length; i++) { var c0 = cuts[i], c1 = cuts[i + 1], room = Math.round((70 + rnd() * 60) * big / 3); while (c1 - c0 > room * 1.5) { r.push(pts.slice(c0, c0 + room + 3)); c0 += room - 1; } r.push(pts.slice(c0, c1 + 1)); }
      return r.filter(function (p) { return p.length > 1; });
    }
    function far(p, e) { var a = p[0], b = p[1], y = p[p.length - 2], x = p[p.length - 1], d0 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d1 = Math.hypot(x[0] - y[0], x[1] - y[1]) || 1; return [[a[0] - (b[0] - a[0]) / d0 * e * rnd(), a[1] - (b[1] - a[1]) / d0 * e * rnd()]].concat(p, [[x[0] + (x[0] - y[0]) / d1 * e * rnd(), x[1] + (x[1] - y[1]) / d1 * e * rnd()]]); }
    function contour(polys, col, w, shut) {
      polys.forEach(function (poly) {
        if (poly.length < 2) return; var ps = pieces(poly, shut), L = 0; ps.forEach(function (p) { L += p.length * 3; });
        ps.forEach(function (p) {
          stroke(far(p, L > 60 ? 5 * big : 1.5), col, w, .95);
          if (p.length * 3 > 26 && L > 70 && rnd() < .8) { var s0 = Math.floor(p.length * rnd() * .3), s1 = Math.ceil(p.length * (.7 + rnd() * .3)), dx = (rnd() - .5) * 3.6 * big, dy = (rnd() - .5) * 3.6 * big; stroke(far(p.slice(s0, s1), 6 * big).map(function (q) { return [q[0] + dx, q[1] + dy]; }), col, w * .6, .5); }
        });
      });
    }
    // shade from the edge that looks away from the light (which comes from the upper left)
    function shadeIn(P, col) {
      var bb = P.bbox, S = Math.min(bb[2], bb[3]); if (S < 11) return;
      P.polys.forEach(function (poly) {
        var pts = KB.resample(poly.concat([poly[0]]), 1.5), area = 0, i; for (i = 0; i + 1 < pts.length; i++) area += pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1];
        var gap = KB.clamp(S / 26, 2.5, 4.2), run = 0, dir = [-.77 + (rnd() - .5) * .12, -.64], reach = S * .34;
        for (i = 1; i + 1 < pts.length; i++) {
          var tx = pts[i + 1][0] - pts[i - 1][0], ty = pts[i + 1][1] - pts[i - 1][1], d = Math.hypot(tx, ty) || 1, sg = area > 0 ? 1 : -1, face = (ty / d * sg) * .72 + (-tx / d * sg) * .69;       // how far this edge is turned from the light
          run += 1.5 * Math.max(.25, Math.abs(tx / d * dir[1] - ty / d * dir[0])); if (face < .22 || run < gap * (.75 + rnd() * .5)) continue; run = 0;
          var l = reach * (.35 + .75 * face) * (.55 + rnd() * .6), a = pts[i], q = [], bow = l * .07 * (rnd() + .4), k;
          for (k = 0; k <= 4; k++) { var u = k / 4, x = a[0] + dir[0] * (l * u + 1) - dir[1] * Math.sin(u * Math.PI) * bow, y = a[1] + dir[1] * (l * u + 1) + dir[0] * Math.sin(u * Math.PI) * bow; if (k && !inside(P.polys, x, y)) break; q.push([x, y]); }
          if (q.length > 1) { stroke(q, col, 1.7 * big, .5 + .25 * face); if (face > .72 && q.length > 3 && rnd() < .55) stroke([[a[0] - 1, a[1] - 1], [a[0] + dir[0] * l * .3 + 3, a[1] + dir[1] * l * .42]], col, 1.5 * big, .5); }
        }
      });
    }
    // small dark or coloured patches: one line to and fro without lifting the pencil
    function scribble(polys, col, gap, ang, press, w) {
      var c = Math.cos(ang), s = Math.sin(ang), lo = 1e9, hi = -1e9, path = [], flip = false;
      polys.forEach(function (p) { p.forEach(function (q) { var o = -q[0] * s + q[1] * c; lo = Math.min(lo, o); hi = Math.max(hi, o); }); });
      for (var o = lo + gap * .4; o < hi; o += gap * (.7 + rnd() * .6)) {
        var ts = []; polys.forEach(function (p) { for (var i = 0; i < p.length; i++) { var a = p[i], b = p[(i + 1) % p.length], da = -a[0] * s + a[1] * c - o, db = -b[0] * s + b[1] * c - o; if ((da < 0) !== (db < 0)) { var u = da / (da - db); ts.push((a[0] + (b[0] - a[0]) * u) * c + (a[1] + (b[1] - a[1]) * u) * s); } } });
        if (ts.length < 2) continue; var t0 = Math.min.apply(null, ts) + rnd() * 1.6, t1 = Math.max.apply(null, ts) - rnd() * 1.6, A = [t0 * c - o * s, t0 * s + o * c], B = [t1 * c - o * s, t1 * s + o * c]; if (flip) path.push(B, A); else path.push(A, B); flip = !flip;
      }
      if (path.length > 1) stroke(path, col, w || 1.5 * big, press);
    }
    plan.parts.forEach(function (P) {
      var small = Math.min(P.bbox[2], P.bbox[3]) < 11, col = P.fill ? pencil(base(P.fill)) : CREAM, clear = P.fill && /^rgba/.test(typeof P.fill === 'string' ? P.fill : P.fill.c[0]);
      if (P.t === 'm') { out.push({ mask: P.polys.map(function (p) { return p.map(warp); }), at: len }); return; }                    // hides what is behind, its line is drawn on its own
      if (P.t === 'b') {
        if (!clear) out.push({ mask: P.polys.map(function (p) { return p.map(warp); }), at: len });            // what is in front hides what is behind
        var line = hex(mix(col, CREAM, .3)); contour(P.polys, line, (small ? 1.8 : 2.7) * big, true);
        if (small && P.bbox[2] * P.bbox[3] > 30) scribble(P.polys, hex(col), 3, -.7, .6); else if (!clear && !P.n) shadeIn(P, hex(col));
      } else if (P.t === 'f') {
        if (P.alpha < 1) { if (P.bbox[3] < P.bbox[2] * .25 && P.alpha < .5) scribble(P.polys, '#6f9c8a', 4, .03, .5, 1.6); return; }      // the shadow on the ground; shine and tints are left out
        if (small && P.bbox[2] < 7 * big) { var o = [P.bbox[0] + P.bbox[2] / 2, P.bbox[1] + P.bbox[3] / 2]; stroke([[o[0] - 1.2, o[1] - 1], [o[0] + 1.2, o[1] + 1], [o[0] - .8, o[1] + 1.2], [o[0] + 1.4, o[1] - .8]], hex(lum(col) < .75 ? mix(col, CREAM, .5) : col), 2.6 * big, 1); return; }
        scribble(P.polys, hex(col), 3.2, -.8, .85);
      } else if (P.t === 'd') { var k = rgb(P.ink); P.lines.forEach(function (l) { stroke(l.pts, hex(lum(k) < .45 ? mix(pencil(k), CREAM, .3) : k), Math.max(1.3, P.w * .55), .8); }); }
    });
    plan.sk = out; plan.skLen = len || 1; return plan;
  }
  var artPlan = KB.artPlan, drawArt = KB.drawArt;
  KB.artPlan = function (name, box, seed, flip) { var p = artPlan(name, box, seed, flip); return p && p.parts ? sketch(p) : p; };
  // the strokes from number `from` up to progress p -> {i: how many are done, pen}
  KB.drawSketch = function (ctx, plan, from, p, pat) {
    var upto = p * plan.skLen, i = from, s = null; ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (; i < plan.sk.length && (p >= 1 || plan.sk[i].at <= upto); i++) {
      s = plan.sk[i];
      if (s.mask) { ctx.globalCompositeOperation = 'destination-out'; ctx.globalAlpha = 1; ctx.fillStyle = '#000'; ctx.beginPath(); s.mask.forEach(function (m) { m.forEach(function (q, k) { if (k) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }); ctx.closePath(); }); ctx.fill('evenodd'); ctx.globalCompositeOperation = 'source-over'; continue; }
      ctx.globalCompositeOperation = s.rub ? 'destination-out' : 'source-over'; ctx.globalAlpha = s.a; ctx.lineWidth = s.w; ctx.strokeStyle = s.rub || !pat ? s.c : pat(ctx, s.c);
      ctx.beginPath(); ctx.moveTo(s.p[0][0], s.p[0][1]); for (var k = 1; k < s.p.length; k++) ctx.lineTo(s.p[k][0], s.p[k][1]); ctx.stroke();
    }
    ctx.restore(); return { i: i, pen: s && s.p ? s.p[s.p.length - 1] : null };
  };
  var tiles = {};
  KB.drawArt = function (ctx, plan, p, pat) {
    if (!plan.sk) return drawArt(ctx, plan, p, pat);
    KB.drawSketch(ctx, plan, 0, p, pat || function (c, col) { var t = tiles[col] || (tiles[col] = KB.makeGrain(col)); return c.createPattern(t, 'repeat'); }); return null;
  };

  /* the grain: the pencil catches the high spots of the board and jumps over the low ones */
  var tooth = null;
  KB.makeGrain = function (col, fine) {
    var N = 160, c = document.createElement('canvas'); c.width = c.height = N; var x = c.getContext('2d'), im = x.createImageData(N, N), d = im.data, q = rgb(col), i;
    if (!tooth) {
      var r = KB.rng(4711), a = new Float32Array(N * N), b = new Float32Array(N * N); for (i = 0; i < a.length; i++) a[i] = r();
      for (var y = 0; y < N; y++) for (var X = 0; X < N; X++) { var s = 0; for (var v = -1; v < 2; v++) for (var u = -1; u < 2; u++) s += a[((y + v + N) % N) * N + (X + u + N) % N]; b[y * N + X] = s / 9 * .72 + a[y * N + X] * .28; }
      tooth = b;
    }
    for (i = 0; i < N * N; i++) { var h = tooth[i], al = fine ? (h > .4 ? 1 : h > .3 ? .86 : .5) : h > .43 ? 1 : h > .33 ? .78 : .36; d[i * 4] = q[0]; d[i * 4 + 1] = q[1]; d[i * 4 + 2] = q[2]; d[i * 4 + 3] = 255 * al; }
    x.putImageData(im, 0, 0); return c;
  };

  /* the pencil in the hand, in the colour it writes with */
  if (KB.Board) KB.Board.prototype.drawMarker = function (c, dt) {
    var t = this.playing ? this.pen : null, h = this.hand;
    if (t) {
      if (!h) h = this.hand = { x: t[0] + 90, y: t[1] + 90, up: 1, a: 0, rest: 0, col: this.penCol };
      var dx = t[0] - h.x, dy = t[1] - h.y, far = Math.hypot(dx, dy), q = far < 26 ? 1 : Math.min(1, dt * 13);
      h.x += dx * q; h.y += dy * q; h.up += (Math.max(t.up || 0, KB.clamp((far - 20) / 90, 0, 1)) - h.up) * Math.min(1, dt * 22); h.a = Math.min(1, h.a + dt * 6); h.rest = 0; h.col = this.penCol || h.col;
    } else if (h) { h.rest += dt; h.up += (1 - h.up) * Math.min(1, dt * 8); if (h.rest > .7) h.a -= dt * 3; if (h.a <= 0) { this.hand = null; return false; } }
    if (!h) return false;
    var up = h.up * 13, col = h.col || '#f6f3e6';
    c.save(); c.globalAlpha = h.a; c.save(); c.translate(h.x + 6 + up, h.y + 6 + up); c.rotate(-.75); c.scale(.7, .7); c.fillStyle = 'rgba(0,0,0,.2)'; c.beginPath(); c.ellipse(0, 60, 7, 58, 0, 0, TAU); c.fill(); c.restore();
    c.translate(h.x, h.y - up); c.rotate(-.65); c.scale(.7, .7);
    c.fillStyle = col; c.beginPath(); c.moveTo(0, 0); c.lineTo(3, 9); c.lineTo(-3, 9); c.closePath(); c.fill();
    c.fillStyle = '#e8c08a'; c.beginPath(); c.moveTo(-3, 9); c.lineTo(3, 9); c.lineTo(7, 24); c.quadraticCurveTo(3.500, 21, 0, 24); c.quadraticCurveTo(-3.500, 21, -7, 24); c.closePath(); c.fill();
    [[-7, 4.4, .72], [-2.600, 5.2, 1], [2.600, 4.4, .84]].forEach(function (s) { c.fillStyle = col; c.globalAlpha = h.a; c.fillRect(s[0], 23, s[1], 92); c.fillStyle = 'rgba(0,0,0,' + (1 - s[2]) + ')'; c.fillRect(s[0], 23, s[1], 92); });
    c.fillStyle = '#cfd6da'; c.fillRect(-7, 115, 14, 9); c.fillStyle = '#ef9aa8'; c.beginPath(); c.moveTo(-7, 124); c.lineTo(7, 124); c.lineTo(6, 134); c.quadraticCurveTo(0, 138, -6, 134); c.closePath(); c.fill(); c.restore(); return true;
  };
})(window);
