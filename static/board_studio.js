/* The words for drawing on the big green board of the free class. Coordinates are page units: 1000 wide, 530 for one part of a lesson, counted
   from where that part begins (board_space.js moves them to their place on the sheet). Needs board_core, board_art, board_model and board.js; other pages do not load this file. */
(function (global) {
  'use strict';
  var KB = global.KB, W = 1000, TAU = Math.PI * 2, INK = '#fffdf2', SOFT = '#d6efe4';
  KB.STUDIO = true; KB.WEIGHT = 400;
  var CO = { white: INK, black: INK, yellow: '#ffe14d', pink: '#ffa3d1', red: '#ff9186', blue: '#86d6ff', green: '#a0f58f', orange: '#ffb84d', purple: '#dcb8ff' };
  Object.keys(CO).forEach(function (k) { KB.COLORS[k] = CO[k]; });
  KB.FAM.body = KB.FAM.display = 'KHand, Vazirmatn, system-ui, sans-serif';

  /* ───────── words for drawing (added to the ones of board_model.js) ───────── */
  var X = KB.EXT = {};
  function rtl(s) { return KB.RTL_RE.test(s); }
  function n(v, d) { v = +v; return isFinite(v) ? v : d; }
  // one written line: x is its right edge in Dari and its left edge in English, or its middle with mid
  function line(h, el, s, x, y, size, color, mid, weight) {
    weight = weight || KB.WEIGHT; var r = rtl(s), left; if (r) size *= 1.14; var w = h.measure(s, size, 'body', weight);
    if (w > W - 40) { size *= (W - 40) / w; w = W - 40; }
    left = KB.clamp(mid ? x - w / 2 : r ? x - w : x, 14, W - 14 - w);
    var d = Math.max(.35, s.replace(/\s/g, '').length / 14), lh = size * 1.6;
    el.items.push({ t: 'x', mode: 'text', lines: [{ s: s, x: left, y: y, w: w, rtl: r }], size: size, lh: lh, fam: 'body', weight: weight, color: color, t0: el.dur, d: d });
    el.dur += d + .05; h.growBox(el, [left, y + size * .1, w, size * 1.35]);
    return [left, y, w, lh];
  }
  /* Titles. The subject: in the middle of the top in a hand-drawn bubble, Dari first, then its English name. The title of a further part on the
     same sheet: at the right, orange, two quick lines under it. Both with the thick chalk. */
  X.head = function (a, h) {
    var y0 = (h.space && h.space.y0) || 0, el = h.mkEl(a, 'text', 't'), sub = y0 > 0, fs = sub ? 25 : 29, es = sub ? 17 : 19, wf = h.measure(a.t, fs * 1.14, 'body', 800), we = a.en ? h.measure(a.en, es, 'body', 401) : 0, all = wf + (we ? we + 24 : 0), k = Math.min(1, 860 / all);
    if (a.tint) h.tint = a.tint; else if (!sub) h.tint = null; el.fat = true; fs *= k; es *= k; wf *= k; we *= k; all = wf + (we ? we + 24 : 0); var x1 = sub ? 966 : 500 + all / 2, y = y0 + (sub ? 2 : 14);
    line(h, el, a.t, x1, y - 5, fs, sub ? KB.COLORS.orange : KB.COLORS.yellow, false, 800);
    if (we) line(h, el, a.en, x1 - all, y + (fs - es) * .75 - 3, es, sub ? SOFT : INK, false, 401);
    el.solid = true;
    if (sub) { h.strokesOf(el, [KB.sway([x1 + 4, y + 41], [x1 - all - 8, y + 43], el.seed), KB.sway([x1 - 14, y + 47], [x1 - all * .62, y + 48], el.seed + 3)], { color: KB.COLORS.orange, w: 2.4, speed: 1300 }); return { el: el }; }
    var x = 500 - all / 2 - 20, w = all + 40, hh = 46, r = 22, d = 'M ' + (x + w - r) + ' ' + y + ' L ' + (x + r) + ' ' + (y - 1) + ' C ' + (x - 6) + ' ' + y + ' ' + (x - 6) + ' ' + (y + hh) + ' ' + (x + r) + ' ' + (y + hh) + ' L ' + (x + w - r) + ' ' + (y + hh + 2) + ' C ' + (x + w + 6) + ' ' + (y + hh) + ' ' + (x + w + 6) + ' ' + y + ' ' + (x + w - r - 8) + ' ' + (y - 2);
    h.strokesOf(el, KB.parsePath(d, 5).map(function (p) { return KB.wobble(p, el.seed, 1.6, 7); }), { color: KB.COLORS.orange, w: 2.8, speed: 1500 });
    return { el: el };
  };
  X.pic = function (a, h) {                                             // x: left edge, y: the ground it stands on, w: width
    var name = KB.artName(a.art), v = name && (KB.ART[name].vb || [0, 0, 100, KB.ART[name].h || 100]); if (!v) return null;
    var w = KB.picWidth ? KB.picWidth(a.art, n(a.w, 120)) : n(a.w, 120), hh = w * v[3] / v[2], el = h.mkEl(a, 'art', 'g'), plan = KB.artPlan(name, [n(a.x, 100), n(a.y, 400) - hh, w, hh], el.seed, !!a.flip);
    var d = KB.clamp(plan.dur * .42, 1, 2.3);
    el.items.push({ t: 'g', plan: plan, x: plan.x, y: plan.y, w: plan.w, h: plan.h, t0: 0, d: d }); el.dur = d; el.bbox = [plan.x, plan.y, plan.w, plan.h]; return { el: el };
  };
  function anim(a, h, kind, box, A) {
    var name = KB.artName(a.art), an = { id: h.newId(a, 'a'), kind: 'anim', anim: kind, f: { s: 1, ox: 0, oy: 0 }, box: box, a: A, dur: n(a.dur, 2.2), loop: false, color: INK, seed: 5, art: name, iconStrokes: [], size: n(a.w, 120), bbox: box };
    h.ids[an.id] = an; h.created.push(an.id); return { anim: an };
  }
  function high(a) { var v = KB.ART[KB.artName(a.art)]; v = v.vb || [0, 0, 100, v.h || 100]; return n(a.w, 120) * v[3] / v[2]; }
  X.slide = function (a, h) {                                           // a thing that moves along the ground from x to to; its place is where it stops
    var w = n(a.w, 120), hh = high(a), y = n(a.y, 400) - hh / 2, y2 = a.y2 == null ? y : a.y2 - hh / 2;
    return anim(a, h, 'move', [a.to, y2 - hh / 2, w, hh], { from: [a.x + w / 2, y], to: [a.to + w / 2, y2], spin: a.spin || 0 });
  };
  X.drop = function (a, h) {
    var w = n(a.w, 80), hh = high(a);
    return anim(a, h, a.soft ? 'move' : 'fall', [a.x, a.y - hh, w, hh], a.soft ? { from: [a.x + w / 2, a.y0 - hh / 2], to: [a.x + w / 2, a.y - hh / 2] } : { x: a.x + w / 2, from_y: a.y0 - hh / 2, to_y: a.y - hh / 2 });
  };
  // an arrow that belongs to a thing: it starts at its edge (or ends there, into), so it can never be somewhere else
  X.arr = function (a, h) {
    var el = h.mkEl(a, 'arrow', 'f'), D = { right: [1, 0], left: [-1, 0], up: [0, -1], down: [0, 1] }, p1, p2, d, w = n(a.w, 3.6), t = a.of && h.ids[a.of] && h.ids[a.of].bbox;
    if (a.of && !t) return null;
    if (t) {
      var side = a.side || 'right', s = D[side], len = n(a.len, 80), g = n(a.gap, 6), off = n(a.off, 0), e = [t[0] + t[2] / 2 + s[0] * (t[2] / 2 + g) + (s[0] ? 0 : off), t[1] + t[3] / 2 + s[1] * (t[3] / 2 + g) + (s[0] ? off : 0)], o = [e[0] + s[0] * len, e[1] + s[1] * len];
      p1 = a.into ? o : e; p2 = a.into ? e : o;
    } else { p1 = [a.x1, a.y1]; p2 = [a.x2, a.y2]; }
    var dx = p2[0] - p1[0], dy = p2[1] - p1[1], L = Math.hypot(dx, dy) || 1, bow = n(a.bow, 0), m = [(p1[0] + p2[0]) / 2 - dy / L * bow, (p1[1] + p2[1]) / 2 + dx / L * bow];
    var pts = bow ? KB.parsePath('M ' + p1.join(' ') + ' Q ' + m.join(' ') + ' ' + p2.join(' '), 5)[0] : [p1, p2], q = pts[Math.max(0, pts.length - 4)];
    if (!bow) q = p1;
    h.strokesOf(el, bow ? [KB.wobble(pts, el.seed, .8, 6)] : [KB.sway(p1, p2, el.seed)], { color: el.color, w: w, speed: 620 });
    h.strokesOf(el, KB.arrowHead(q[0], q[1], p2[0], p2[1], el.seed + 9, 12 + w * 1.5), { color: el.color, w: w, speed: 620 });
    if (a.t) {
      var fs = n(a.size, 19), vert = Math.abs(dy) > Math.abs(dx), at = a.at || (vert ? 'right' : 'up'), tw = Math.max(h.measure(a.t, fs, 'body', KB.WEIGHT), a.en ? h.measure(a.en, fs * .72, 'body', 400) : 0), two = a.en ? fs * 1.05 : 0;
      var lx = m[0], ly = at === 'down' ? m[1] + 10 : at === 'up' ? m[1] - fs * 1.55 - 8 - two : m[1] - fs * .8 - two / 2;
      if (at === 'right') lx = m[0] + 16 + tw / 2; if (at === 'left') lx = m[0] - 16 - tw / 2;
      line(h, el, a.t, lx, ly, fs, el.color, true); if (a.en) line(h, el, a.en, lx, ly + fs * 1.25, fs * .72, SOFT, true, 400);
    }
    return { el: el };
  };
  X.ink = function (a, h) { var el = h.mkEl(a, 'path', 'f'); h.strokesOf(el, KB.parsePath(String(a.d), 5).map(function (p, i) { return KB.wobble(p.map(function (q) { return [q[0], q[1] + n(a.oy, 0)]; }), el.seed + i, .8, 7); }), { color: el.color, w: n(a.w, 2.8), speed: n(a.speed, 700) }); return { el: el }; };
  X.ground = function (a, h) {                                          // the floor: a line with short strokes under it
    var el = h.mkEl(Object.assign({ color: a.color || 'white' }, a), 'line', 'f'), y = n(a.y, 420), L = [KB.line(a.x, y, a.to, y, el.seed, 2)], T = [];
    for (var x = a.x + 14; x < a.to; x += 26) T.push([[x + Math.sin(x) * 3, y + 3], [x - 10 + Math.cos(x * 3) * 2, y + 12 + Math.sin(x * 7) * 3]]);
    h.strokesOf(el, L, { w: 2.8, speed: 1500 }); T.forEach(function (p) { h.addStroke(el, p, { w: 1.6, speed: 900, color: '#7fae9b' }); }); el.dur *= .75; el.items.forEach(function (i) { i.t0 *= .75; i.d *= .75; }); return { el: el };
  };
  X.grid = function (a, h) {                                            // a table; the first column is at the right
    var el = Object.assign(h.mkEl(a, 'table', 'tb'), { solid: true }), rh = n(a.rh, 38), fs = n(a.size, 18), cw = a.cols, tw = cw.reduce(function (p, c) { return p + c; }, 0), x1 = n(a.x, 960), y = n(a.y, 100), R = a.rows, th = rh * R.length, col = ['yellow', 'white', 'blue', 'green'], seg = [], x = x1, i;
    for (i = 0; i <= R.length; i++) seg.push(KB.line(x1, y + i * rh, x1 - tw, y + i * rh, el.seed + i, .7));
    seg.push(KB.line(x1, y, x1, y + th, 3, .7)); cw.forEach(function (c, k) { x -= c; seg.push(KB.line(x, y, x, y + th, 4 + k, .7)); });
    h.strokesOf(el, seg, { color: '#8fb9a8', w: 2.2, speed: 1700 });
    R.forEach(function (r, ri) { var cx = x1; r.forEach(function (s, ci) { var z = fs, w0 = h.measure(s, z, 'body', KB.WEIGHT); if (w0 > cw[ci] - 16) z *= (cw[ci] - 16) / w0; line(h, el, s, cx - cw[ci] / 2, y + ri * rh + (rh - z * 1.6) / 2, z, ri === 0 ? KB.COLORS.yellow : KB.COLORS[(a.colors || col)[ci] || 'white'], true); cx -= cw[ci]; }); });
    return { el: el };
  };
  X.look = function () { return { act: { type: 'look', to: 'all', natural: 1.1 } }; };
  X.spot = function (a) { return { act: { type: 'look', to: 'spot', page: n(a.n, 1), color: KB.color(a.color || 'orange'), natural: .9 } }; };

  var P = KB.Board.prototype;                                          // the board itself, its sheets and its camera: board_view.js

  /* ───────── the eraser: half circles from side to side, the way an arm wipes ───────── */
  function wiper(bb, tall) {
    var x0 = bb[0], x1 = bb[0] + bb[2], y0 = bb[1], y1 = bb[1] + bb[3], cx = (x0 + x1) / 2, rx = Math.max(20, bb[2] / 2 - tall * .25), bulge = Math.min(tall * 1.1, Math.max(14, bb[2] * .22)), step = tall * .62, rows = Math.max(1, Math.ceil((bb[3] + bulge * .6) / step)), pts = [];
    for (var j = 0; j < rows; j++) for (var i = 0; i <= 22; i++) {
      var th = Math.PI * i / 22, dir = j % 2 ? -1 : 1; pts.push([cx + dir * Math.cos(th) * rx, Math.min(y1 + tall * .1, y0 - bulge * .35 + j * step + tall * .3 + Math.sin(th) * bulge)]);
    }
    return KB.poly(pts);
  }
  function rub(ink, S, path, from, to, wide) {
    if (to <= from) return; ink.save(); ink.setTransform(S, 0, 0, S, 0, 0); ink.globalCompositeOperation = 'destination-out'; ink.lineWidth = wide; ink.lineCap = ink.lineJoin = 'round'; ink.beginPath();
    var p = KB.pointAt(path, from); ink.moveTo(p[0], p[1]); for (var d = from + 6; d < to; d += 6) { p = KB.pointAt(path, d); ink.lineTo(p[0], p[1]); } p = KB.pointAt(path, to); ink.lineTo(p[0], p[1]); ink.stroke(); ink.restore();
  }
  function block(c, path, at, k) {
    var i, p = KB.pointAt(path, at), a = KB.pointAt(path, Math.max(0, at - 14)), tilt = KB.clamp((p[1] - a[1]) / 14, -1, 1) * (p[0] < a[0] ? -1 : 1) * .5;
    c.save(); c.lineCap = 'round';                                      // the chalk it carries along, already fading
    for (i = 1; i < 9; i++) { var u = KB.pointAt(path, Math.max(0, at - i * 20)), v = KB.pointAt(path, Math.max(0, at - (i - 1) * 20)); c.strokeStyle = 'rgba(236,246,240,' + (.085 * (1 - i / 9)) + ')'; c.lineWidth = 52 * k; c.beginPath(); c.moveTo(u[0], u[1]); c.lineTo(v[0], v[1]); c.stroke(); }
    c.translate(p[0], p[1]); c.rotate(tilt); c.scale(k, k);
    c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(6, 22, 58, 16, 0, 0, TAU); c.fill();
    var g = c.createLinearGradient(0, 2, 0, 24); g.addColorStop(0, '#5d6a72'); g.addColorStop(1, '#20282d'); c.fillStyle = g; c.beginPath(); c.moveTo(-54, 0); c.lineTo(54, 0); c.lineTo(52, 22); c.quadraticCurveTo(0, 27, -52, 22); c.closePath(); c.fill();   // felt
    c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 1; for (i = -44; i < 50; i += 9) { c.beginPath(); c.moveTo(i, 3); c.lineTo(i, 22); c.stroke(); }
    g = c.createLinearGradient(0, -26, 0, 2); g.addColorStop(0, '#f6cf94'); g.addColorStop(.5, '#d39a52'); g.addColorStop(1, '#8d5a26'); c.fillStyle = g; c.beginPath(); c.moveTo(-46, -24); c.quadraticCurveTo(0, -31, 46, -24); c.quadraticCurveTo(57, -20, 56, 2); c.lineTo(-56, 2); c.quadraticCurveTo(-57, -20, -46, -24); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-42, -20); c.quadraticCurveTo(0, -26, 42, -20); c.stroke(); c.restore();
  }
  P.drawEraser = function (c, bb, q) {
    var e = this.wipe; if (!e || e.bb !== bb) e = this.wipe = { bb: bb, path: wiper(bb, 62), at: 0 };
    var to = q * e.path.len; rub(this.cx.ink, this.S, e.path, e.at, to, 78); rub(this.cx.anim, this.S, e.path, e.at, to, 78); e.at = to; block(c, e.path, to, .85);
  };
})(window);
