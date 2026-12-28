/* The board knows where it is empty. Every drawn thing leaves its real strokes in a map of the page; from it the teacher's hand decides where the
   next words fit (beside the thing they are about, sometimes a little slanted), which way an arrow can go without crossing anything, and where a
   line can divide the page. Nothing is ever written over something else, and when a part of the board is full he goes on just below it. Page units as in board_studio.js. Load after board_hand.js. */
(function (global) {
  'use strict';
  var KB = global.KB, X = KB.EXT, W = 1000, H = 2120, SEC = 530, C = 5, NX = W / C, NY = H / C, SOFT = '#d6efe4', memo = {}, memoN = 0;
  function n(v, d) { v = +v; return isFinite(v) ? v : d; }
  function space(h) { return h.space || (h.space = { by: {}, last: null, split: null, count: 0, y0: 0, cap: H }); }
  KB.SHEET = H; KB.UPPER = 1120;                                         // how high a sheet may become; the ones above the first row
  // the sheet as far as it is used; a new part of the lesson begins at y0 and has the board to itself from there
  KB.pageEnd = function (h) { var m = -1, s = h.space, id, i; if (!s) return 0; for (id in s.by) for (i = 0; i < s.by[id].length; i++) if (s.by[id][i] > m) m = s.by[id][i]; return m < 0 ? 0 : (Math.floor(m / NX) + 1) * C; };
  KB.newSection = function (h, y, cap) { var s = space(h); s.y0 = Math.round(y / C) * C; s.cap = cap || H; s.split = s.last = s.focus = null; s.hold = null; s.now = undefined; return s.y0; };
  // the teacher goes back to a thing: what he writes now belongs beside it. -> its box
  KB.focusOn = function (h, t) { var s = space(h), b = t && boxOf(h, t); if (b) { if (!s.focus) s.hold = [s.last, s.now, s.split]; s.focus = b.slice(); return s.focus; } if (s.focus) { s.last = s.hold[0]; s.now = s.hold[1]; s.split = s.hold[2]; s.focus = null; } return null; };

  /* ───── the map ───── */
  function dotAt(m, x, y) { var i = Math.floor(x / C), j = Math.floor(y / C); if (i >= 0 && j >= 0 && i < NX && j < NY) m.push(j * NX + i); }
  function along(m, p) { for (var i = 1; i < p.length; i++) { var a = p[i - 1], b = p[i], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (var q = 0; q <= k; q++) dotAt(m, a[0] + (b[0] - a[0]) * q / k, a[1] + (b[1] - a[1]) * q / k); } }
  function fill(m, b) { for (var y = b[1] + 2; y < b[1] + b[3]; y += C) for (var x = b[0] + 2; x < b[0] + b[2]; x += C) dotAt(m, x, y); }
  function shifted(m, dx, dy) { var o = []; m.forEach(function (k) { dotAt(o, (k % NX + .5) * C + dx, (Math.floor(k / NX) + .5) * C + dy); }); return o; }
  // a written line is one solid thing: no arrow may slip through between its letters
  function block(m, it) {
    var b = it.mode === 'text' ? [it.lines[0].x, it.lines[0].y + it.size * .3, it.lines[0].w, it.size * .85] : [it.x, it.y - it.lay.asc, it.boxW, it.boxH], r = it.rot || [0, 0, 0], c = Math.cos(r[0]), s = Math.sin(r[0]);
    for (var v = 0; v <= b[3]; v += 4) for (var u = 0; u <= b[2]; u += 4) { var x = b[0] + u - r[1], y = b[1] + v - r[2]; dotAt(m, r[1] + x * c - y * s, r[2] + x * s + y * c); }
  }
  function cellsOf(r) {
    var m = [], el = r.el, a = r.anim;
    if (a) { if (a.bbox) fill(m, a.bbox); return m; }
    if (!el) return m;
    if (el.solid && el.bbox) fill(m, el.kind === 'text' ? [el.bbox[0] - 14, el.bbox[1] - 12, el.bbox[2] + 28, el.bbox[3] + 22] : el.bbox);
    el.items.forEach(function (it) { if (it.t === 's') along(m, it.pl.pts); else if (it.t === 'x') { KB.handStrokes(it).s.forEach(function (s) { along(m, s.p); }); block(m, it); } else if (it.t === 'g') fill(m, [it.x, it.y, it.w, it.h]); });
    return m;
  }
  KB.onDrawn = function (h, r) { var s = space(h), id = (r.el || r.anim).id; s.by[id] = cellsOf(r); s.count++; if (r.el && (r.el.kind === 'line' || r.el.kind === 'mark')) (s.thin = s.thin || []).push(id); };
  KB.onErased = function (h, ids) { if (ids === 'all') h.space = null; else if (h.space) ids.forEach(function (id) { delete h.space.by[id]; }); };
  function grid(s, pad, skip) {                                          // 1 = taken, with a margin of pad cells around everything
    var ck = pad + (skip ? '!' + skip.join() : '') + '#' + sign(s), old = s.grids || (s.grids = {}); if (old[ck]) return old[ck];
    if (s.gridN > 24) { s.grids = old = {}; s.gridN = 0; } s.gridN = (s.gridN || 0) + 1;
    var g = new Uint8Array(NX * NY), id, i, x, y, k; for (id in s.by) if (!skip || skip.indexOf(id) < 0) for (i = 0; i < s.by[id].length; i++) g[s.by[id][i]] = 1;
    if (!pad) return (old[ck] = g); var r = new Uint8Array(NX * NY), o = new Uint8Array(NX * NY), t0 = 1e9, t1 = -1; for (id in s.by) for (i = 0; i < s.by[id].length; i++) { k = (s.by[id][i] / NX) | 0; if (k < t0) t0 = k; if (k > t1) t1 = k; }
    for (y = t0; y <= t1; y++) for (x = 0; x < NX; x++) if (g[y * NX + x]) for (k = Math.max(0, x - pad); k <= Math.min(NX - 1, x + pad); k++) r[y * NX + k] = 1;
    for (y = t0; y <= t1; y++) for (x = 0; x < NX; x++) if (r[y * NX + x]) for (k = Math.max(0, y - pad); k <= Math.min(NY - 1, y + pad); k++) o[k * NX + x] = 1;
    return (old[ck] = o);
  }
  function sign(s) { var q = 7, id, i, l; for (id in s.by) { l = s.by[id]; q = (q * 31 + l.length) | 0; for (i = 0; i < l.length; i += 9) q = (q * 33 + l[i]) | 0; } return q; }
  function free(g, cx, cy, w, h, ang) {
    var c = Math.cos(ang), s = Math.sin(ang), nx = Math.max(2, Math.ceil(w / 8)), ny = Math.max(2, Math.ceil(h / 8));
    for (var i = 0; i <= nx; i++) for (var j = 0; j <= ny; j++) { var u = (i / nx - .5) * w, v = (j / ny - .5) * h, x = cx + u * c - v * s, y = cy + u * s + v * c; if (x < 12 || y < 8 || x > W - 12 || y > H - 8 || g[Math.floor(y / C) * NX + Math.floor(x / C)]) return false; }
    return true;
  }
  function region(s, a) {
    var y0 = s.y0, y1 = Math.min(s.cap, y0 + SEC), f = s.focus || (a.near && (a.near[1] + a.near[3] < y0 || a.near[1] > y1) ? a.near : null); if (f) return [0, Math.max(0, f[1] - 230), W, Math.min(s.cap, f[1] + f[3] + 250)];      // beside something further up
    var r = [0, y0, W, y1], p = a.part, q = s.split; var t = q && a.near; if (t && t[0] != null && q.x) p = t[0] + t[2] / 2 > q.x ? 'right' : 'left'; else if (t && q && q.y) p = t[1] + t[3] / 2 > q.y ? 'bottom' : 'top'; else if (!p && q) p = s.now;
    if (p === 'right') r = [q && q.x ? q.x : 500, y0, W, y1]; else if (p === 'left') r = [0, y0, q && q.x ? q.x : 500, y1]; else if (p === 'top') r = [0, y0, W, q && q.y ? q.y : y0 + 270]; else if (p === 'bottom') r = [0, q && q.y ? q.y : y0 + 270, W, y1];
    return r;
  }
  function boxOf(h, t) { if (Array.isArray(t)) return t; if (t && String(t).indexOf('~') > 0) return KB.partBox(h, t); var q = t && h.ids[t]; return q && q.bbox; }
  // "eq~F": one sign of a formula; "note~word": one word of a written line
  KB.partBox = function (h, t) {
    var k = t.indexOf('~'), el = h.ids[t.slice(0, k)], s = t.slice(k + 1), b = null; if (!el) return null;
    (el.items || []).some(function (it) {
      if (it.mode === 'math') it.lay.ops.some(function (o) { if (o.k === 't' && o.s === s) b = [it.x + o.x, it.y + o.y - o.size * .6, KB.handWidth(o.s, o.size), o.size * .64]; return b; });
      else if (it.mode === 'text') { var l = it.lines[0], i = l.s.indexOf(s); if (i >= 0) { var p = KB.handWidth(l.s.slice(0, i), it.size), w = KB.handWidth(s, it.size); b = [l.rtl ? l.x + l.w - p - w : l.x + p, l.y + it.size * .3, w, it.size * .85]; } }
      if (b && it.rot && it.rot[0]) { var c = Math.cos(it.rot[0]), n0 = Math.sin(it.rot[0]), x = b[0] + b[2] / 2 - it.rot[1], y = b[1] + b[3] / 2 - it.rot[2]; b = [it.rot[1] + x * c - y * n0 - b[2] / 2, it.rot[2] + x * n0 + y * c - b[3] / 2, b[2], b[3]]; }
      if (b && it.mv && el.live && el.live.how === 'go') b = [b[0] + el.live.dx, b[1] + el.live.dy, b[2], b[3]];      // it has travelled: point where it is now
      if (b && el.box0) b = [b[0] + el.bbox[0] - el.box0[0], b[1] + el.bbox[1] - el.box0[1], b[2], b[3]];
      return b;
    });
    return b || el.bbox;
  };
  // the best free place for something w x hh: {x, y (its middle), ang} or null
  function find(h, a, w, hh, seed) {
    var s = space(h), key = [JSON.stringify(a), Math.round(w), Math.round(hh), sign(s), s.split && (s.split.x || s.split.y), s.now, s.y0, s.focus, s.last && s.last.map(Math.round), boxOf(h, a.near)].join('~'); if (memo[key] !== undefined) return memo[key];
    var t = boxOf(h, a.near), R = region(s, { part: a.part, near: t }), y00 = R[1], r = KB.rng(seed), want = a.x != null && a.y != null ? [n(a.x, 0), n(a.y, 0)] : null, best = null, L = s.last, tilts, D = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[a.side];
    if (a.tilt != null) tilts = [n(a.tilt, 0)]; else if (want) tilts = [0]; else { var k = (r() < .5 ? -1 : 1) * (t ? 5 + r() * 7 : 1.5 + r() * 2.5); tilts = t ? [k, 0, -k] : [k * .5, 0]; }
    // full? then the board is moved up a little and he goes on just below, instead of starting somewhere new
    var floor = R[3], more = a.opt || a.part === 'top' ? [0] : [0, 130, 270, 400];
    for (var gi = 0; gi < more.length && !best; gi++) for (var pad = 2; pad >= 1 && !best; pad--) {
      R[3] = Math.min(s.cap, floor + more[gi]); if (gi && R[3] <= floor + more[gi - 1]) break; var g = grid(s, pad), low = 1e9;
      tilts.forEach(function (deg, ti) {
        var ang = deg * Math.PI / 180, ew = Math.abs(w * Math.cos(ang)) + Math.abs(hh * Math.sin(ang)), eh = Math.abs(w * Math.sin(ang)) + Math.abs(hh * Math.cos(ang));
        for (var y = R[1] + eh / 2 + 8; y <= R[3] - eh / 2 - 6; y += 9) for (var x = R[0] + ew / 2 + 14; x <= R[2] - ew / 2 - 12; x += 11) {
          var c = ti * 5;
          if (want) c += Math.hypot(x - want[0], y - want[1]);
          else if (t) {
            var dx = Math.max(t[0] - x - ew / 2, x - ew / 2 - t[0] - t[2], 0), dy = Math.max(t[1] - y - eh / 2, y - eh / 2 - t[1] - t[3], 0), gap = Math.hypot(dx, dy), ideal = a.link ? 46 : 14;
            c += Math.abs(gap - ideal) * 1.6 + (gap < ideal * .5 ? 60 : 0); var vx = x - t[0] - t[2] / 2, vy = y - t[1] - t[3] / 2, vl = Math.hypot(vx, vy) || 1; c += vl * .12; if (D) c += (1 - (vx * D[0] + vy * D[1]) / vl) * 90;
          } else if (a.art) { c += Math.abs(y - (R[1] + R[3]) / 2 - 70) * .7 + Math.abs(x - (R[0] + R[2]) / 2) * .4;
          } else {                                                       // the next thought: under the last one, or a new place further up; from right to left
var ly = L ? y - eh / 2 - (L[1] + L[3]) : -99; c += (R[2] - x - ew / 2) * .3 + (y - y00 < 66 ? 70 : 0); c += ly > -4 ? ly * .5 + Math.abs((x + ew / 2) - (L[0] + L[2])) * .15 : (L ? 130 : 0) + (y - y00) * .5;
          }
          if (c >= low) continue; c += r() * 9; if (c >= low || !free(g, x, y, w, hh, ang)) continue; low = c; best = { x: x, y: y, ang: ang };
        }
      });
      if (want && best && pad === 2) { var g1 = grid(s, 1); if (free(g1, want[0], want[1], w, hh, tilts[0] * Math.PI / 180)) best = { x: want[0], y: want[1], ang: tilts[0] * Math.PI / 180 }; }
    }
    if (memoN++ > 3000) { memo = {}; memoN = 0; } return (memo[key] = best);
  }
  function turned(w, h, p) { var c = Math.abs(Math.cos(p.ang)), s = Math.abs(Math.sin(p.ang)), ew = w * c + h * s, eh = w * s + h * c; return [p.x - ew / 2, p.y - eh / 2, ew, eh]; }

  /* ───── words ───── */
  function wrap(h, t, size, max) {
    var out = []; String(t).split('\n').forEach(function (l) { var cur = ''; l.split(' ').forEach(function (w) { var q = cur ? cur + ' ' + w : w; if (cur && h.measure(q, size, 'body') > max) { out.push(cur); cur = w; } else cur = q; }); out.push(cur); });
    if (out.length > 1) { var l = out.length, b = out[l - 1], a = out[l - 2].split(' '); while (a.length > 2 && h.measure(b, size, 'body') < h.measure(a.slice(0, -1).join(' '), size, 'body') * .55) { b = a.pop() + ' ' + b; } out[l - 2] = a.join(' '); out[l - 1] = b; }
    return out;
  }
  X.note = function (a, h) {
    var el = h.mkEl(a, 'text', 't'), s = space(h), base = n(a.size, 23), pos = null, L, w, hh, size, en, ew;
    for (var k = 0; k < 4 && !pos; k++) {                                // first at full size; if there is really no room, narrower and smaller
      size = base * [1, 1, .88, .78][k]; var dari = KB.RTL_RE.test(a.t), z = dari ? size * 1.14 : size, max = n(a.w, a.near ? 230 : 400) * [1, .62, .7, .55][k];
      L = wrap(h, a.t, z, max); en = a.en ? size * .8 : 0; ew = en ? h.measure(a.en, en, 'body') : 0; w = Math.max.apply(null, L.map(function (l) { return h.measure(l, z, 'body'); })); 
      var beside = en && L.length === 1; w = beside ? w + ew + 14 : Math.max(w, ew); var lh = z * 1.4; hh = L.length * lh + (en && !beside ? en * 1.35 : 0); var q = Object.assign({}, a); if (a.x != null && !a.mid) q.x = dari ? a.x - w / 2 : +a.x + w / 2; if (a.y != null) q.y = +a.y + hh / 2; var room = size >= 26 && !a.near ? 22 : 0; pos = find(h, q, w + room, hh + room, el.seed);
    }
    if (!pos && a.opt) return null;                                      // a remark for an empty place: without one it is left out
    if (!pos) { h.warn('no room for "' + String(a.t).slice(0, 30) + '"'); return null; }
    var rot = [pos.ang, pos.x, pos.y], x0 = pos.x - w / 2, y0 = pos.y - hh / 2;
    function put(t, x, y, sz, color) { var tw = h.measure(t, sz, 'body'), d = Math.max(.3, t.replace(/\s/g, '').length / 15); el.items.push({ t: 'x', mode: 'text', lines: [{ s: t, x: x, y: y, w: tw, rtl: KB.RTL_RE.test(t) }], size: sz, lh: sz * 1.6, fam: 'body', weight: a.bold ? 800 : 400, color: color, words: a.plain ? null : h.tint, t0: el.dur, d: d, rot: rot }); el.dur += d + .05; }
    L.forEach(function (l, i) { var tw = h.measure(l, z, 'body'); put(l, dari ? x0 + w - tw : x0, y0 + i * lh - z * .1, z, el.color); });
    if (en) { if (beside) put(a.en, dari ? x0 : x0 + w - ew, y0 + z * .16, en, SOFT); else put(a.en, dari ? x0 + w - ew : x0, y0 + L.length * lh - en * .1, en, SOFT); }
    el.bbox = turned(w, hh, pos); if (!a.near) s.last = el.bbox; joined(a, h, el); return { el: el };
  };
  var TINT = { F: KB.COLORS.red, m: KB.COLORS.blue, a: KB.COLORS.green, W: KB.COLORS.red };      // every quantity keeps its colour, wherever it is written
  function signs(t) { var o = {}, k; for (k in t || {}) if (/^[A-Za-zΔλθρΩ]+$/.test(k)) o[k] = KB.color(t[k]); return o; }
  X.eq = function (a, h) {
    var el = h.mkEl(a, 'math', 'm'), s = space(h), base = n(a.size, 32), pos, L, w, hh, z;
    for (var k = 0; k < 3 && !pos; k++) { z = base * [1, .85, .72][k]; L = KB.mathLayout(String(a.m), z, 'fa', function (t, q) { return h.measure(t, q, 'math'); }); w = L.w; hh = L.asc + L.desc; var q = Object.assign({}, a); if (a.y != null) q.y = +a.y + hh / 2; var room = z >= 30 && !a.near ? 22 : 5; pos = find(h, q, w + room, hh + room, el.seed); }
    if (!pos) { h.warn('no room for ' + a.m); return null; }
    el.items.push({ t: 'x', mode: 'math', lay: L, x: pos.x - w / 2, y: pos.y - hh / 2 + L.asc, size: z, color: el.color, tint: a.plain ? null : Object.assign({}, TINT, signs(h.tint)), t0: 0, d: .6 + w / 230, boxW: w, boxH: hh, rot: [pos.ang, pos.x, pos.y] });
    el.dur = .6 + w / 230; el.bbox = turned(w, hh, pos); if (!a.near) s.last = el.bbox; joined(a, h, el); return { el: el };
  };
  var pic = X.pic;
  KB.picWidth = KB.picWidth || function (a, w) { return w; };
  /* Two drawings never stand on top of each other, unless the lesson says that one is on or in the other (on: 'table'). A drawing whose place is
     taken moves to the nearest free one at the same height. */
  function beside(h, a, w, hh) {
    var s = space(h), on = [].concat(a.on || []), y1 = +a.y, x = +a.x, B = []; Object.keys(s.by).forEach(function (id) { var e = h.ids[id]; if (e && e.bbox && on.indexOf(id) < 0 && (e.kind === 'art' || e.kind === 'anim' || e.kind === 'path' && e.solid)) B.push(e.bbox); });
    function hits(x) { return B.some(function (b) { var u = Math.min(x + w, b[0] + b[2]) - Math.max(x, b[0]), v = Math.min(y1, b[1] + b[3]) - Math.max(y1 - hh, b[1]); return u > 7 && v > 7 && u * v > .05 * Math.min(w * hh, b[2] * b[3]); }); }
    if (on.indexOf('*') >= 0 || !hits(x)) return a; for (var d = 10; d < 700; d += 10) { if (x - d > 14 && !hits(x - d)) return Object.assign({}, a, { x: x - d }); if (x + d + w < W - 14 && !hits(x + d)) return Object.assign({}, a, { x: x + d }); }
    return null;
  }
  X.pic = function (a, h) {                                              // with a place of its own, or wherever there is room
    if (a.x != null) { var v0 = KB.ART[KB.artName(a.art)], w0 = KB.picWidth(a.art, n(a.w, 120)), vb = v0 && (v0.vb || [0, 0, 100, v0.h || 100]), q0 = vb && beside(h, a, w0, w0 * vb[3] / vb[2]); if (q0 && q0 !== a) (KB.moved = KB.moved || []).push(a.id + ' ' + a.art + ' ' + Math.round(q0.x - a.x)); if (!vb || q0) return pic(q0 || a, h); a = Object.assign({}, a, { x: null, y: null }); } var v = KB.ART[KB.artName(a.art)]; if (!v) { h.warn('there is no drawing named ' + a.art); return null; } v = v.vb || [0, 0, 100, v.h || 100]; var w = KB.picWidth(a.art, n(a.w, 90)), hh = w * v[3] / v[2], p = null, sd = KB.hash(a.art + (a.id || ''));
    [1, .82, .66, .52].some(function (k) { p = !a.near && middle(h, a, w * k, hh * k) || find(h, Object.assign({ tilt: 0 }, a), w * k, hh * k, sd); if (p) { w *= k; hh *= k; a = Object.assign({}, a, { w: n(a.w, 90) * k }); } return p; });      // smaller when it is getting crowded
    if (!p) { h.warn('no room for the drawing ' + a.art); return null; } var r = pic(Object.assign({}, a, { x: p.x - w / 2, y: p.y + hh / 2 }), h); if (r && a.link) joined(a, h, r.el); return r;
  };
  // words that belong to a thing are written first; then the hand draws the small arrow from the words to the thing
  function joined(a, h, el) {
    var t = a.link && boxOf(h, a.near); if (!t) return; var s = space(h), g = grid(s, 0, [a.near].concat(s.thin || [])), rt = route(g, el.bbox, t, el.seed); 
    stroke(h, el, rt, a.link === 'line' ? null : 1, a.lc ? KB.color(a.lc) : el.color, 2.4, a.wavy);
  }

  /* ───── arrows that find their way ───── */
  function ports(b, gap) { var x = b[0], y = b[1], w = b[2], h = b[3], o = []; [.2, .5, .8].forEach(function (f) { var c = f === .5 ? 0 : 6; o.push([x + w * f, y - gap, c], [x + w * f, y + h + gap, c], [x - gap, y + h * f, c], [x + w + gap, y + h * f, c]); }); return o; }
  function bend(p, q, k, e) { var dx = q[0] - p[0], dy = q[1] - p[1], m = [(p[0] + q[0]) / 2 - dy * k, (p[1] + q[1]) / 2 + dx * k], o = []; for (var i = 0; i <= 24; i++) { var t = i / 24, u = 1 - t; o.push([u * u * p[0] + 2 * u * t * m[0] + t * t * q[0], u * u * p[1] + 2 * u * t * m[1] + t * t * q[1]]); } return o; }
  function route(g, A, B, seed) {
    var P = ports(A, 7), Q = ports(B, 8), best = null, low = 1e9, r = KB.rng(seed), K = [.12, -.12, .24, -.24, .42, -.42, .65, -.65, 0];
    function inside(b, x, y, m) { return x > b[0] - m && x < b[0] + b[2] + m && y > b[1] - m && y < b[1] + b[3] + m; }
    P.forEach(function (p) { Q.forEach(function (q) { var d = Math.hypot(p[0] - q[0], p[1] - q[1]), b0 = d + p[2] + q[2]; if (b0 >= low) return; K.forEach(function (k) {
      var c = b0 + d * Math.abs(k) * .5 + (k ? 0 : 7) + r() * 5 + (d < 16 ? 70 : 0); if (c >= low) return; var o = bend(p, q, k), i;
      for (i = 0; i < o.length && c < low; i++) { var x = o[i][0], y = o[i][1]; if (x < 6 || y < 6 || x > W - 6 || y > H - 6) c += 400; else { if (g[Math.floor(y / C) * NX + Math.floor(x / C)]) c += 90; if (inside(A, x, y, 2) || inside(B, x, y, 2)) c += 90; } }
      if (c < low) { low = c; best = o; }
    }); }); });
    if (best) { var hits = best.filter(function (p) { return p[0] < 6 || p[1] < 6 || p[0] > W - 6 || p[1] > H - 6 || g[Math.floor(p[1] / C) * NX + Math.floor(p[0] / C)]; }).length; if (hits) { best = around(g, A, B, best) || best; best.long = true; } }
    return best;
  }
  // no straight bow is free: look for a way around everything, cell by cell, then draw it as one soft line
  function around(g0, A, B, old) {
    var g = new Uint8Array(NX * NY), i, x, y, u, v, N = NX * NY; for (i = 0; i < N; i++) if (g0[i]) { x = i % NX; y = (i / NX) | 0; for (v = -2; v < 3; v++) for (u = -2; u < 3; u++) if (x + u >= 0 && x + u < NX && y + v >= 0 && y + v < NY) g[(y + v) * NX + x + u] = Math.max(g[(y + v) * NX + x + u], u || v ? 1 : 2); }
    var cost = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), Q = [], b = B, goal = {}, end = -1;
    function into(bx, x, y, m) { x = x * C + 2; y = y * C + 2; return x > bx[0] - m && x < bx[0] + bx[2] + m && y > bx[1] - m && y < bx[1] + bx[3] + m; }
    for (y = 1; y < NY - 1; y++) for (x = 1; x < NX - 1; x++) { i = y * NX + x; if (g[i] < 2 && into(A, x, y, 9) && !into(A, x, y, 4)) { cost[i] = 0; Q.push(i); } if (g[i] < 2 && into(B, x, y, 10) && !into(B, x, y, 5)) goal[i] = 1; }
    var buckets = [Q], k; for (k = 0; k < buckets.length && end < 0; k++) { Q = buckets[k] || []; for (var qi = 0; qi < Q.length; qi++) { i = Q[qi]; if (Math.floor(cost[i]) !== k) continue; if (goal[i]) { end = i; break; } x = i % NX; y = (i / NX) | 0; for (v = -1; v < 2; v++) for (u = -1; u < 2; u++) { if (!u && !v || x + u < 1 || y + v < 1 || x + u >= NX - 1 || y + v >= NY - 1) continue; var j = (y + v) * NX + x + u; if (g[j] > 1 || into(A, x + u, y + v, 3) || into(B, x + u, y + v, 3)) continue; var c = cost[i] + (u && v ? 1.41 : 1) * (g[j] ? 5 : 1); if (c < cost[j]) { cost[j] = c; from[j] = i; var bk = Math.floor(c); (buckets[bk] || (buckets[bk] = [])).push(j); } } } }
    if (end < 0) return null; var P = []; for (i = end; i >= 0; i = from[i]) P.unshift([(i % NX) * C + 2.5, ((i / NX) | 0) * C + 2.5]); if (P.length < 4) return null;
    P = KB.resample(P, 6); for (k = 0; k < 14; k++) P = P.map(function (p, i) { if (!i || i === P.length - 1) return p; var q = [(P[i - 1][0] + p[0] * 2 + P[i + 1][0]) / 4, (P[i - 1][1] + p[1] * 2 + P[i + 1][1]) / 4]; return g0[Math.floor(q[1] / C) * NX + Math.floor(q[0] / C)] ? p : q; });
    return P;
  }
  function stroke(h, el, pts, head, color, w, wavy) {
    if (!pts) return;
    if (wavy && !pts.long) { var R = KB.resample(pts, 2.5), N = R.length, turns = Math.max(2, Math.round(N * 2.5 / 26)); if (N > 24) pts = R.map(function (p, i) { var u = R[Math.max(0, i - 2)], v = R[Math.min(N - 1, i + 2)], l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1, m = Math.sin(i / N * turns * Math.PI * 2) * 4.2 * Math.min(1, i / 8, (N - 1 - i) / 9); return [p[0] - (v[1] - u[1]) / l * m, p[1] + (v[0] - u[0]) / l * m]; }); } var e = pts[pts.length - 1], q = pts[Math.max(0, pts.length - 5)], keep = el.bbox && el.bbox.slice(); h.strokesOf(el, [KB.wobble(pts, el.seed, 2.1, 7)], { color: color, w: w, speed: 520 });
    if (head) h.strokesOf(el, KB.arrowHead(q[0], q[1], e[0], e[1], el.seed + 9, 8 + w * 1.7), { color: color, w: w, speed: 520 }); if (keep) el.bbox = keep;
  }
  // the word of an arrow sits right beside it, wherever along it there is room
  function tag(h, el, a, rt, side) {
    var s = space(h), z = n(a.size, 19) * (KB.RTL_RE.test(a.t) ? 1.14 : 1), ez = z * .74, tw = h.measure(a.t, z, 'body'), ew = a.en ? h.measure(a.en, ez, 'body') : 0, w = Math.max(tw, ew), hh = z * 1.25 + (a.en ? ez * 1.25 : 0), pos = null;
    s.by['~'] = cellsOf({ el: el });
    [.5, .35, .65, .22, .78, .95].some(function (f) { var m = rt[Math.round((rt.length - 1) * f)], p = find(h, { near: [m[0] - 1, m[1] - 1, 2, 2], side: side, tilt: side ? 0 : null }, w, hh, el.seed), b = p && turned(w, hh, p); if (b && Math.hypot(Math.max(b[0] - m[0], m[0] - b[0] - b[2], 0), Math.max(b[1] - m[1], m[1] - b[1] - b[3], 0)) < 32) pos = p; return pos; }); delete s.by['~'];
    if (!pos) { h.warn('no room for the word at an arrow: ' + a.t); return; }
    [[a.t, z, tw, 0, el.color], a.en && [a.en, ez, ew, z * 1.2, SOFT]].forEach(function (q) { if (!q) return; var d = q[0].length / 15 + .2; el.items.push({ t: 'x', mode: 'text', lines: [{ s: q[0], x: pos.x - q[2] / 2, y: pos.y - hh / 2 + q[3] - q[1] * .1, w: q[2], rtl: KB.RTL_RE.test(q[0]) }], size: q[1], lh: q[1] * 1.6, fam: 'body', weight: 400, color: q[4], t0: el.dur, d: d, rot: [pos.ang, pos.x, pos.y] }); el.dur += d; });
  }
  var arr = X.arr;
  X.arr = function (a, h) {
    var r = arr(Object.assign({}, a, { t: null, en: null }), h); if (!r || !a.t) return r; var it = r.el.items.filter(function (i) { return i.t === 's'; })[0]; if (!it) return r;
    var P = it.pl.pts, up = Math.abs(P[P.length - 1][1] - P[0][1]) > Math.abs(P[P.length - 1][0] - P[0][0]); tag(h, r.el, a, P, a.at || (up ? 'right' : 'up')); return r;
  };
  X.tie = function (a, h) {
    var p = boxOf(h, a.a), q = boxOf(h, a.b); if (!p || !q) return null; var el = h.mkEl(Object.assign({ color: 'orange' }, a), 'arrow', 'f'), rt = route(grid(space(h), 0, [a.a, a.b].concat(space(h).thin || [])), p, q, el.seed); stroke(h, el, rt, !a.plain, el.color, n(a.w, 2.8), a.wavy);
    if (a.t && rt) tag(h, el, a, rt);
    return { el: el };
  };

  /* ───── lines that order the page, and playful ones ───── */
  X.split = function (a, h) {                                            // a line down (or across) the board: this part is done, we go on in the other one
    var s = space(h), g = grid(s, 1), low = 1e9, at = null, across = a.dir === 'across', N = across ? SEC / C : NX, M = across ? NX : (s.y0 + SEC) / C, i0 = across ? s.y0 / C : 0, from = across ? n(a.from, 20) : s.y0 + n(a.from, 66), i, j;
    for (i = i0 + Math.floor(N * .28); i < i0 + N * .74; i++) { var c = Math.abs((i - i0) / N - n(a.at, 50) / 100) * 60; for (j = Math.floor(from / C); j < M - 2; j++) if (g[across ? i * NX + j : j * NX + i]) c += 9; if (c < low) { low = c; at = i * C + 2; } }
    var el = h.mkEl(Object.assign({ color: 'white' }, a), 'line', 'f'), pts = [], nz = KB.noise(el.seed), end = across ? W - 20 : Math.min(s.cap, s.y0 + SEC) - 24, runs = [[]];
    for (i = from; i <= end; i += 6) { var v = at + nz(i / 90) * 4, hit = g[across ? Math.floor(v / C) * NX + Math.floor(i / C) : Math.floor(i / C) * NX + Math.floor(v / C)]; if (hit) { if (runs[runs.length - 1].length) runs.push([]); } else runs[runs.length - 1].push(across ? [W - i, v] : [v, i]); }
    h.strokesOf(el, runs.filter(function (q) { return q.length > 2; }), { color: '#a9cdbd', w: 2.4, speed: 900 }); s.split = across ? { y: at } : { x: at }; s.now = across ? 'bottom' : 'left'; s.last = null; return { el: el };
  };
  X.wiggle = function (a, h) {                                           // a wavy line around a thing, or under it: this is the one we talk about
    var b = boxOf(h, a.of); if (!b) return null; var el = h.mkEl(Object.assign({ color: 'orange' }, a), 'mark', 'k'), o = [], i, z = 4;
    if (a.under) { var y = b[1] + b[3] + 5, k = Math.max(4, Math.round(b[2] / 9)); for (i = 0; i <= k * 4; i++) o.push([b[0] + b[2] - b[2] * i / (k * 4), y + Math.sin(i / 4 * Math.PI * 2) * 2.8]); }
    else {                                                               // the soft shape first, then the waves along it, all of one size
      var rx = b[2] / 2 + 11, ry = b[3] / 2 + 9, cx = b[0] + b[2] / 2, cy = b[1] + b[3] / 2, S = [], pw = b[3] > 60 ? .24 : .5; for (i = 0; i <= 160; i++) { var t = -1.9 - i / 160 * Math.PI * 2 * 1.01, ct = Math.cos(t), st = Math.sin(t); S.push([cx + Math.sign(ct) * Math.pow(Math.abs(ct), pw) * rx, cy + Math.sign(st) * Math.pow(Math.abs(st), pw) * ry]); }
      S = KB.resample(S, 2.5); var waves = Math.round(S.length * 2.5 / 24); for (i = 0; i < S.length; i++) { var u = S[Math.max(0, i - 3)], v = S[Math.min(S.length - 1, i + 3)], l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1, m = Math.sin(i / S.length * waves * Math.PI * 2) * 2.7; o.push([S[i][0] - (v[1] - u[1]) / l * m, S[i][1] + (v[0] - u[0]) / l * m]); }
    }
    o = o.map(function (p) { return [KB.clamp(p[0], 7, W - 7), KB.clamp(p[1], 7, H - 7)]; }); h.strokesOf(el, [o], { color: el.color, w: 2.6, speed: 620 }); return { el: el, noBox: true };
  };
  X.brace = function (a, h) {                                            // } these belong together
    var B = [].concat(a.of).map(function (t) { return boxOf(h, t); }).filter(Boolean); if (!B.length) return null; var y0 = Math.min.apply(null, B.map(function (b) { return b[1]; })), y1 = Math.max.apply(null, B.map(function (b) { return b[1] + b[3]; })), left = a.side !== 'right', x = left ? Math.min.apply(null, B.map(function (b) { return b[0]; })) - 9 : Math.max.apply(null, B.map(function (b) { return b[0] + b[2]; })) + 9, k = left ? -1 : 1, m = (y0 + y1) / 2, el = h.mkEl(Object.assign({ color: 'yellow' }, a), 'path', 'f');
    h.strokesOf(el, KB.parsePath('M ' + x + ' ' + y0 + ' C ' + (x + k * 15) + ' ' + y0 + ' ' + (x + k * 2) + ' ' + m + ' ' + (x + k * 17) + ' ' + m + ' C ' + (x + k * 2) + ' ' + m + ' ' + (x + k * 15) + ' ' + y1 + ' ' + x + ' ' + y1, 5), { w: 2.8, speed: 520 }); return { el: el };
  };
  X.cross = function (a, h) {                                            // this idea was wrong: a small x in front of it
    var b = boxOf(h, a.of); if (!b) return null; var el = h.mkEl(Object.assign({ color: 'red' }, a), 'mark', 'k'), x = b[0] - 17, y = b[1] + b[3] / 2, r = 8; if (x < 14) x = b[0] + b[2] + 15;
    h.strokesOf(el, [KB.wobble([[x - r, y - r], [x + r, y + r]], el.seed, .6, 5), KB.wobble([[x + r, y - r - 1], [x - r, y + r]], el.seed + 3, .6, 5)], { color: el.color, w: 3.2, speed: 200 }); return { el: el, noBox: true };
  };
  X.frame = function (a, h) {                                            // this one is right: a box drawn around it in one go
    var b = boxOf(h, a.of); if (!b) return null; var el = h.mkEl(Object.assign({ color: 'green' }, a), 'mark', 'k'), p = 8; h.strokesOf(el, [KB.frameLine([b[0] - p, b[1] - p, b[2] + 2 * p, b[3] + 2 * p], el.seed)], { color: el.color, w: 2.8, speed: 480 }); return { el: el, noBox: true };
  };
  /* ───── drawings made of numbers (topics/figs.py), chains of words, tables that find their own place ───── */
  function words(h, el, t, x, y, size, color) {                          // x, y: the middle
    var z = KB.RTL_RE.test(t) ? size * 1.14 : size, w = h.measure(t, z, 'body'), d = Math.max(.12, t.length / 16); el.items.push({ t: 'x', mode: 'text', lines: [{ s: t, x: x - w / 2, y: y - z * .8, w: w, rtl: KB.RTL_RE.test(t) }], size: z, lh: z * 1.6, fam: 'body', weight: 400, color: color, t0: el.dur, d: d }); el.dur += d + .03; return w;
  }
  function middle(h, a, w, hh) {                                         // a drawing likes the middle of its half of the board
    var s = space(h); if (s.focus || a.near) return null; var g = grid(s, 1), r = region(s, a), cx = (Math.max(r[0], 0) + r[2]) / 2, i, d = [0, 25, -25, 50, -50, 80, -80, 110, 140]; for (i = 0; i < d.length; i++) for (var j = 0; j < 7; j++) { var x = cx + [0, 30, -30, 60, -60, 90, -90][j], y = s.y0 + 248 + d[i]; if (y - hh / 2 > s.y0 + 60 && x - w / 2 > r[0] + 14 && x + w / 2 < r[2] - 14 && free(g, x, y, w + 16, hh + 12, 0)) return { x: x, y: y, ang: 0 }; } return null;
  }
  function room(h, a, w, hh, seed, what) { var p = a.x == null && middle(h, a, w, hh) || a.x != null ? a.x == null ? middle(h, a, w, hh) : { x: a.x + w / 2, y: a.y + hh / 2 } : find(h, Object.assign({}, a, { tilt: 0 }), w + 14, hh + 10, seed) || find(h, { tilt: 0 }, w + 8, hh + 6, seed); if (!p) h.warn('no room for ' + what); return p; }
  X.fig = function (a, h) {
    var el = h.mkEl(a, 'path', 'f'), k = 1, p = null, live = (a.move || []).length || a.frames; [1.35, 1.15, 1, .85, .7].some(function (q, i) { k = q; if (i < 2 && (a.w * q > 455 || a.h * q > 400)) return false; if (i < 2) { var mid = middle(h, a, a.w * q, a.h * q); return (p = mid); } p = room(i < 4 ? { warn: function () {}, ids: h.ids, space: space(h), measure: h.measure } : h, a, a.w * q, a.h * q, el.seed, 'the figure'); return p; }); if (!p) return null;
    var ox = p.x - a.w * k / 2, oy = p.y - a.h * k / 2; a.art.concat(a.move || [], a.frames ? a.frames[0] : []).forEach(function (q, i) {
      var was = el.items.length; part1(q, i); if (i >= a.art.length) for (; was < el.items.length; was++) el.items[was].mv = true;
    });
    function part1(q, i) {
      if (q[0] === 'o') { var cp = []; for (var ci = 0; ci <= 10; ci++) cp.push([q[1] + q[3] * Math.cos(ci * .6283), q[2] + q[3] * Math.sin(ci * .6283)]); q = ['p', cp, q[4]]; }
      if (q[0] === 'g') { var nm = KB.artName(q[1]), v = nm && (KB.ART[nm].vb || [0, 0, 100, KB.ART[nm].h || 100]); if (!nm) { h.warn('there is no drawing named ' + q[1]); return; } var gh = q[4] * k, gw = gh * v[2] / v[3], pl = KB.artPlan(nm, [ox + q[2] * k - (q[5] === 'r' ? gw : q[5] === 'l' ? 0 : gw / 2), oy + q[3] * k - gh, gw, gh], el.seed + i), gd = KB.clamp(pl.dur * .36, .6, 1.7); el.items.push({ t: 'g', plan: pl, x: pl.x, y: pl.y, w: pl.w, h: pl.h, t0: el.dur, d: gd }); el.dur += gd; return; }
      if (q[0] === 't') { words(h, el, q[3], ox + q[1] * k, oy + q[2] * k, q[5] * (k < 1 ? .92 : Math.min(1.15, k)), KB.color(q[4])); return; }
      var pts = q[1].map(function (c) { return [ox + c[0] * k, oy + c[1] * k]; }), o = { color: KB.color(q[2]), w: q[3] || 2.5, speed: q[3] < 1.6 ? 2400 : 900 }, n0 = pts.length; h.strokesOf(el, [n0 > 5 ? KB.wobble(pts, el.seed + i, .5, 8) : q[0] === 'a' && n0 === 2 && !/^(white|black|#)/.test(q[2] || '#') ? KB.sway(pts[0], pts[1], el.seed + i) : pts], o);
      if (q[0] === 'a') h.strokesOf(el, KB.arrowHead(pts[n0 - 2][0], pts[n0 - 2][1], pts[n0 - 1][0], pts[n0 - 1][1], el.seed + i, 11), o);
    }
    var f = Math.min(1, 6 / el.dur); if (f < 1) { el.items.forEach(function (i) { i.t0 *= f; i.d *= f; }); el.dur *= f; } el.solid = true; el.bbox = [ox, oy, a.w * k, a.h * k];
    if (live) el.live = a.frames ? { frames: a.frames, period: a.period || 3, once: a.once, jump: a.jump, k: k, ox: ox, oy: oy } : { how: 'go', dx: (a.dx || 0) * k, dy: (a.dy || 0) * k, dur: a.dur || 4 };
    return { el: el };
  };
  X.flow = function (a, h) {                                             // one thing leads to the next: from right to left, or down when it is too wide
    var el = h.mkEl(a, 'path', 'f'), z = 21, C2 = ['yellow', 'blue', 'green', 'pink', 'orange'], ws = a.items.map(function (t) { return h.measure(t, z * 1.14, 'body'); }), sum = ws.reduce(function (p, c) { return p + c; }, 0) + 54 * (ws.length - 1), down = sum > 440, w = down ? Math.max.apply(null, ws) : sum, hh = down ? ws.length * 32 + (ws.length - 1) * 26 : 34, p = room(h, a, w, hh, el.seed, 'the chain');
    if (!p) return null; var x = p.x + w / 2, y = p.y - hh / 2 + 16; a.items.forEach(function (t, i) {
      var col = KB.color(C2[i % 5]); words(h, el, t, down ? p.x : x - ws[i] / 2, y, z, col); if (i === ws.length - 1) return;
      var q = down ? [[p.x, y + 17], [p.x, y + 40]] : [[x - ws[i] - 10, y], [x - ws[i] - 44, y]]; h.strokesOf(el, [q], { color: '#ffffff', w: 2.3, speed: 500 }); h.strokesOf(el, KB.arrowHead(q[0][0], q[0][1], q[1][0], q[1][1], el.seed + i, 10), { color: '#ffffff', w: 2.3, speed: 500 }); if (down) y += 58; else x -= ws[i] + 54;
    }); el.solid = true; el.bbox = [p.x - w / 2, p.y - hh / 2, w, hh]; return { el: el };
  };
  var grd = X.grid;
  X.grid = function (a, h) { if (a.x != null) return grd(a, h); var w = a.cols.reduce(function (p, c) { return p + c; }, 0), k = Math.min(1, 440 / w), cols = a.cols.map(function (c) { return c * k; }), rh = n(a.rh, 36); w *= k; var p = room(h, a, w, rh * a.rows.length, 5, 'the table'); return p ? grd(Object.assign({}, a, { cols: cols, rh: rh, x: p.x + w / 2, y: p.y - rh * a.rows.length / 2 }), h) : null; };
  X.tick = function (a, h) {                                             // right! the check mark goes where there is room beside the words
    var b = boxOf(h, a.of), g, el, p = null, q0; if (!b) return null; g = grid(space(h), 0, [a.of]); el = h.mkEl(Object.assign({ color: 'green' }, a), 'mark', 'k'); var y = b[1] + b[3] / 2;
    [[b[0] - 34, y], [b[0] + b[2] + 34, y], [b[0] + b[2] / 2, b[1] + b[3] + 28], [b[0] + b[2] / 2, b[1] - 28], [b[0] - 60, y], [b[0] + b[2] + 60, y]].some(function (q) { return free(g, q[0], q[1], 44, 40, 0) && (p = q); }); if (!p) { q0 = find(h, { near: a.of, tilt: 0 }, 42, 38, el.seed); p = q0 && [q0.x, q0.y] || [b[0] - 30, y]; }
    h.strokesOf(el, [KB.wobble([[p[0] - 19, p[1] + 1], [p[0] - 6, p[1] + 16], [p[0] + 20, p[1] - 18]], el.seed, .5, 4)], { color: el.color, w: 4.6 }); return { el: el, noBox: true };
  };
  /* a thing that is there sets itself in motion (board_motion.js). Its new place must be empty: otherwise it goes less far. */
  X.motion = function (a, h) {
    var of = (a.of || []).filter(function (t) { if (!h.ids[t] || !h.ids[t].bbox) { h.warn('nothing to move: ' + t); return false; } return h.ids[t].items; }), b, dx = n(a.dx, 0), dy = n(a.dy, 0), s = space(h); if (!of.length) return null;
    of.forEach(function (t) { var q = h.ids[t].bbox; b = b ? [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[0] + q[2]), Math.max(b[3], q[1] + q[3])] : [q[0], q[1], q[0] + q[2], q[1] + q[3]]; });
    if (a.how === 'go') {
      var g = grid(s, 0, of.concat(s.thin || [])), k = [1, .85, .7, .55, .4, .28, .18].filter(function (f) { for (var e = .25; e <= 1; e += .25) if (!free(g, (b[0] + b[2]) / 2 + dx * f * e, (b[1] + b[3]) / 2 + dy * f * e, b[2] - b[0] - 6, b[3] - b[1] - 6, 0)) return false; return true; })[0]; if (!k) { h.warn('no room to move ' + of.join('+') + ' ' + b.map(Math.round) + ' beside ' + Object.keys(s.by).filter(function (id) { return of.indexOf(id) < 0 && h.ids[id].kind !== 'line' && h.ids[id].bbox && h.ids[id].bbox[0] < b[2] && h.ids[id].bbox[0] + h.ids[id].bbox[2] > b[0] && h.ids[id].bbox[1] < b[3] && h.ids[id].bbox[1] + h.ids[id].bbox[3] > b[1]; })); return null; } dx *= k; dy *= k;
      of.forEach(function (t) { var e = h.ids[t], q = e.bbox; e.box0 = e.box0 || q.slice(); e.bbox = [q[0] + dx, q[1] + dy, q[2], q[3]]; s.by[t] = shifted(s.by[t] || [], dx, dy); });
    }
    var el = h.ids[of[0]], key = el.items[0] && el.items[0].plan && el.items[0].plan.key, d = Math.hypot(dx, dy), go = n(a.dur, KB.clamp(d / 55, 1.6, 5)); return { act: { type: 'motion', how: a.how, of: of, dx: dx, dy: dy, go: go, amp: a.amp, period: a.period, roll: /^(ball|football|ball_basket|wheel|orange|apple)$/.test(key || '') && !dy, natural: a.how === 'go' ? Math.min(go, 2.4) : .5 } };
  };
  X.zoom = function (a, h) { var b = boxOf(h, a.of); return b ? { act: { type: 'zoom', box: b.slice(), natural: .9 } } : null; };
  /* the pen glides over a thing while it is spoken about, without writing: under the words, once around a drawing */
  X.hover = function (a, h) { var b = boxOf(h, a.of); if (!b) h.warn('nothing to point at: ' + a.of); if (h.sheet && b && h.ids[String(a.of).split('~')[0]].sheet !== h.sheet()) return null; return b ? { act: { type: 'hover', box: b.slice(), flat: b[3] < 46 || b[2] > b[3] * 2.4, natural: n(a.dur, 1.1) } } : null; };
  KB.Board.prototype.hoverAt = function (a, p) {
    var b = a.box, e = p < .5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p), o; if (a.flat) { var w = Math.max(b[2], 16); o = [b[0] + b[2] / 2 + w * (.42 - .84 * e), b[1] + b[3] + 3 + Math.sin(p * Math.PI * 3) * 1.8]; }
    else { var t = -.9 - e * Math.PI * 1.7; o = [b[0] + b[2] / 2 + Math.cos(t) * b[2] * .36, b[1] + b[3] / 2 + Math.sin(t) * b[3] * .33]; }
    o.up = .3; o.hover = true; return o;
  };
  KB.pageMap = function (h) { return space(h); };
  /* ───── a hand has no ruler: lines sway a little, circles are never round and never close exactly. (Axes and plots stay exact: they use KB.line.) ───── */
  KB.sway = function (p, q, seed) {
    var r = KB.rng(seed * 7 + 3), L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ux = (q[0] - p[0]) / L, uy = (q[1] - p[1]) / L, a = (r() < .5 ? -1 : 1) * Math.min(7, L * (.018 + r() * .03)), b = (r() - .5) * Math.min(5, L * .035), k = Math.max(3, Math.round(L / 6)), o = [], i;
    for (i = 0; i <= k; i++) { var t = i / k, m = a * Math.sin(t * Math.PI) + b * Math.sin(t * Math.PI * 2); o.push([p[0] + ux * L * t - uy * m, p[1] + uy * L * t + ux * m]); }
    return KB.wobble(o, seed, Math.min(1.5, L / 50), 6);
  };
  KB.loop = function (b, seed) {
    var r = KB.rng(seed * 5 + 1), nz = KB.noise(seed + 7), cx = b[0] + b[2] / 2, cy = b[1] + b[3] / 2, rx = b[2] / 2 + 13 + Math.min(14, b[2] * .05), ry = b[3] / 2 + 10 + Math.min(10, b[3] * .08), a0 = -2.2 + (r() - .5) * .7, lean = (r() - .5) * .16, turn = Math.PI * 2 * (1.05 + r() * .07), k = Math.max(26, Math.round((rx + ry) / 4)), o = [], i;
    for (i = 0; i <= k; i++) { var u = i / k, t = a0 - turn * u, g = 1 - .05 + u * .1 + nz(u * 3.2) * .055, x = Math.cos(t) * rx * g, y = Math.sin(t) * ry * g; o.push([KB.clamp(cx + x * Math.cos(lean) - y * Math.sin(lean), 8 + u * 2, W - 8 - u * 2), Math.max(8 + u * 2, cy + x * Math.sin(lean) + y * Math.cos(lean))]); }
    return o;
  };
  KB.frameLine = function (b, seed) {                                    // a box in one go: soft corners, the end runs past the beginning
    var r = KB.rng(seed + 11), j = function (v) { return (r() - .5) * v; }, x0 = b[0], y0 = b[1], x1 = b[0] + b[2], y1 = b[1] + b[3], P = [[x1 + j(4), y0 + j(4)], [x0 + j(5), y0 + j(6)], [x0 + j(5), y1 + j(5)], [x1 + j(5), y1 + j(6)], [x1 + 2 + j(4), y0 - 6 + j(3)]], o = [];
    P.forEach(function (p, i) { if (!i) return; var s = KB.sway(P[i - 1], p, seed + i); o = o.concat(i > 1 ? s.slice(1) : s); }); for (var k = 0; k < 2; k++) o = o.map(function (p, i) { return !i || i === o.length - 1 ? p : [(o[i - 1][0] + 2 * p[0] + o[i + 1][0]) / 4, (o[i - 1][1] + 2 * p[1] + o[i + 1][1]) / 4]; }); return o;
  };
  // the places a lesson gives count from where its part begins
  Object.keys(X).forEach(function (k) {
    var f = X[k]; X[k] = function (a, h) { var y = space(h).y0; if (y && k !== 'head') { a = Object.assign({}, a); ['y', 'y0', 'y1', 'y2'].forEach(function (q) { if (typeof a[q] === 'number') a[q] += y; }); a.oy = y; } var r = f(a, h); if (r && r.el) r.el.what = { op: k, t: a.t, en: a.en, m: a.m, art: a.art }; return r; };
  });
})(window);
