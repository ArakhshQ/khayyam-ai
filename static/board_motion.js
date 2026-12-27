/* Things that move while the teacher talks. A drawn thing is lifted off the board as a picture of itself and moved on the layer above the ink:
     {op:'motion', how:'go'|'swing'|'spin'|'shake'|'pulse', of:[ids], dx, dy, dur, amp, period}
   People who walk, run, push or pull take real steps. A figure (op fig) may bring moving parts: frames of lines (a pendulum, a wave, an orbit) or a
   group that travels (a girl pushing a box with its numbers). It runs while he talks, and stops by itself. Load after board_space.js. */
(function (global) {
  'use strict';
  var KB = global.KB, P = KB.Board.prototype, TAU = Math.PI * 2, STEP = /_(walk|run|push|pull|carry)_(?:left|right)$/;
  var still = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // everything but the moving things, once more on the ink
  P.repaintInk = function () {
    var self = this, c = this.cx.ink; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.pxW, this.pxH);
    this.world.forEach(function (e) { var ready = e.done; e.sts = null; e.rest = null; if (ready) self.finishEl(e); });
  };
  function part(el, moving) { return Object.assign({}, el, { live: null, mo: null, items: el.items.filter(function (i) { return !!i.mv === moving; }) }); }
  var drawEl = P.drawEl;
  P.drawEl = function (entry, t, instant) {
    var el = entry.el; if (instant) entry.done = true;
    if (instant && el.live && !el.mo) { var half = entry.sts; el.mo = Object.assign({ t0: this.mt || 0 }, el.live); this.animDirty = true; if (half) { this.repaintInk(); return null; } }
    if (!el.mo) return drawEl.call(this, entry, t, instant);
    if (el.mo.all) return null;                                          // the whole thing is on the way
    if (!entry.rest || !entry.sts) entry.rest = { el: part(el, false), sts: null }; entry.sts = entry.sts || []; return drawEl.call(this, entry.rest, t, instant);
  };

  // a picture of some items as they stand on the board -> {c: canvas, x, y: its corner in page units}
  function shot(b, el, items, box) {
    items.forEach(function (i) {                                         // a label may stand outside the frame of its arrow
      if (i.t === 'x' && KB.handStrokes) KB.handStrokes(i).s.forEach(function (s) { s.p.forEach(function (q) { var X = Math.min(box[0], q[0]), Y = Math.min(box[1], q[1]); box = [X, Y, Math.max(box[0] + box[2], q[0]) - X, Math.max(box[1] + box[3], q[1]) - Y]; }); });
    });
    var big = document.createElement('canvas'), S = b.S, pad = 26, x = Math.max(0, box[0] - pad), y = Math.max(0, box[1] - pad), w = Math.min(1000 - x, box[2] + pad * 2), hh = Math.min(530 - y, box[3] + pad * 2), out = document.createElement('canvas'), ink = b.cx.ink;
    big.width = b.pxW; big.height = b.pxH; b.cx.ink = big.getContext('2d');
    try { drawEl.call(b, { el: Object.assign({}, el, { live: null, mo: null, items: items.map(function (i) { return Object.assign({}, i, { _r: null }); }) }), sts: null }, 1e6, true); } finally { b.cx.ink = ink; }
    out.width = Math.max(1, Math.ceil(w * S)); out.height = Math.max(1, Math.ceil(hh * S)); out.getContext('2d').drawImage(big, -Math.round(x * S), -Math.round(y * S)); return { c: out, x: Math.round(x * S) / S, y: Math.round(y * S) / S, S: S };
  }
  function put(c, s, dx, dy) { c.drawImage(s.c, s.x + dx, s.y + dy, s.c.width / s.S, s.c.height / s.S); }
  function walker(i) { return i.t === 'g' && i.plan && STEP.test(i.plan.key); }
  // one of the eight pictures of a step, standing on the same ground at the same place
  function stepOf(b, el, it, k) {
    var id = Math.round(it.x) + '.' + k; el.steps = el.steps && el.steps.S === b.S ? el.steps : { S: b.S }; if (el.steps[id]) return el.steps[id];
    var base = KB.ART[it.plan.key], a = KB.ART[KB.artName(it.plan.key + '_g' + k)], s = it.w / base.vb[2], box = [it.x + (a.vb[0] - base.vb[0]) * s, it.y + it.h - a.vb[3] * s, a.vb[2] * s, a.vb[3] * s], plan = KB.artPlan(it.plan.key + '_g' + k, box, el.seed);
    return (el.steps[id] = shot(b, el, [{ t: 'g', plan: plan, x: plan.x, y: plan.y, w: plan.w, h: plan.h, t0: 0, d: 1 }], box));
  }
  function ease(p) { var r = .12; return p < r ? p * p / (2 * r * (1 - r)) : p > 1 - r ? 1 - (1 - p) * (1 - p) / (2 * r * (1 - r)) : (p - r / 2) / (1 - r); }      // sets off, goes evenly, stops
  function frame(b, c, el, m, t) {                                       // lines between two pictures of a movement
    var F = m.frames, N = F.length, u = m.once ? Math.min(1, t / m.period) * (N - 1) : (t / m.period % 1) * N, i = Math.floor(u) % N, f = u - Math.floor(u), A = F[i], B = F[m.once ? Math.min(N - 1, i + 1) : (i + 1) % N];
    c.lineCap = 'round'; c.lineJoin = 'round';
    A.forEach(function (q, j) {
      if (q[0] === 'o') { var z0 = B[j]; c.strokeStyle = b.pattern(c, KB.color(q[4])); c.lineWidth = 2.5; c.globalAlpha = .95; c.beginPath(); c.arc(m.ox + (q[1] + (z0[1] - q[1]) * f) * m.k, m.oy + (q[2] + (z0[2] - q[2]) * f) * m.k, q[3] * m.k, 0, TAU); c.stroke(); return; }
      var r = B[j], same = r && r[1].length === q[1].length && r[2] === q[2] && !m.jump, pts = q[1].map(function (p, n) { var z = same ? r[1][n] : p; return [m.ox + (p[0] + (z[0] - p[0]) * f) * m.k, m.oy + (p[1] + (z[1] - p[1]) * f) * m.k]; }), L = [pts], e = pts.length;
      if (q[0] === 'a' && Math.hypot(pts[e - 1][0] - pts[0][0], pts[e - 1][1] - pts[0][1]) > 7) L = L.concat(KB.arrowHead(pts[e - 2][0], pts[e - 2][1], pts[e - 1][0], pts[e - 1][1], 3 + j, 10));
      c.strokeStyle = b.pattern(c, KB.color(q[2])); c.lineWidth = q[3] || 2.7; c.globalAlpha = .95; L.forEach(function (l) { c.beginPath(); l.forEach(function (p, n) { if (n) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.stroke(); });
    }); c.globalAlpha = 1; return m.once ? t < m.period : true;
  }
  function moveEl(b, c, el) {
    var m = el.mo, t = Math.max(0, (b.mt || 0) - m.t0); if (m.frames) return frame(b, c, el, m, still ? 0 : t);
    var items = m.all ? el.items : el.items.filter(function (i) { return i.mv; }), box = el.box0 || el.bbox, go = m.how === 'go', legs = go ? items.filter(walker) : [], rest = legs.length ? items.filter(function (i) { return !walker(i); }) : items;
    if (!el.pic || el.pic.S !== b.S || el.pic.n !== rest.length) { el.pic = rest.length ? shot(b, el, rest, box) : { n: 0 }; el.pic.S = b.S; el.pic.n = rest.length; }
    var from = m.from || [0, 0], x = from[0], y = from[1];
    if (go) {
      var p = still ? 1 : Math.min(1, t / m.dur), q = ease(p), D = Math.hypot(m.dx, m.dy); x += m.dx * q; y += m.dy * q; m.at = [x, y];
      legs.forEach(function (it) { var right = /_right$/.test(it.plan.key), fw = (m.dx >= 0) === right ? 1 : -1, k = p >= 1 || p <= 0 ? null : (((Math.floor(D * q / (it.h * .62) * 8) * fw) % 8) + 8) % 8, s = k == null ? el['stand' + it.x] || (el['stand' + it.x] = shot(b, el, [it], [it.x, it.y, it.w, it.h])) : stepOf(b, el, it, k); if (s.S !== b.S) { el['stand' + it.x] = null; return; } put(c, s, x, y); });
      if (rest.length) { if (m.roll) { var w = m.roll; c.save(); c.translate(box[0] + box[2] / 2 + x, box[1] + box[3] / 2 + y); c.rotate((m.dx < 0 ? -1 : 1) * D * q / (box[2] / 2)); c.translate(-box[0] - box[2] / 2, -box[1] - box[3] / 2); put(c, el.pic, 0, 0); c.restore(); void w; } else put(c, el.pic, x, y); }
      return p < 1;
    }
    if (!rest.length) return false; if (still) { put(c, el.pic, x, y); return false; }
    var T = TAU * t / (m.period || 2), cx = box[0] + box[2] / 2, cy = box[1] + box[3] / 2, in1 = Math.min(1, t / .6); c.save();
    if (m.how === 'swing') { c.translate(cx + x, box[1] + y); c.rotate(Math.sin(T) * (m.amp || 14) * Math.PI / 180 * in1); c.translate(-cx, -box[1]); }
    else if (m.how === 'spin') { c.translate(cx + x, cy + y); c.rotate(T); c.translate(-cx, -cy); }
    else if (m.how === 'pulse') { var z = 1 + (Math.pow(Math.max(0, Math.sin(T)), 6) * .1 + Math.pow(Math.max(0, Math.sin(T - .9)), 6) * .05) * (m.amp || 1); c.translate(cx + x, cy + y); c.scale(z, z); c.translate(-cx, -cy); }
    else if (m.how === 'float') c.translate(x, y + Math.sin(T) * (m.amp || 7) * in1);
    else c.translate(x + Math.sin(T * 5) * (m.amp || 2.4) * in1, y + Math.cos(T * 7) * (m.amp || 2.4) * .5 * in1);
    put(c, el.pic, 0, 0); c.restore(); return true;
  }
  var drawAnims = P.drawAnims;
  P.drawAnims = function () {
    var now = performance.now(), dt = this.mLast ? Math.min(.06, (now - this.mLast) / 1000) : 0; this.mLast = now; this.mt = (this.mt || 0) + dt; if (this.playing) this.talkAt = now;
    var on = drawAnims.call(this), self = this, c = this.cx.anim, go = false;
    this.world.forEach(function (e) { if (e.el.mo) { try { go = moveEl(self, c, e.el) || go; } catch (x) { e.el.mo.how = 'off'; if (global.console) console.error(x); } } });
    if (go && now - (this.talkAt || 0) < 25000) { this.animDirty = true; return true; } return on;      // when nobody has spoken for a while it comes to rest: a phone must not run hot
  };
  var beginAct = P.beginAct;
  P.setOff = function (a, done) {
    var self = this, some = false; this.world.forEach(function (e) {
      if (a.of.indexOf(e.el.id) < 0) return; var el = e.el, old = el.mo; if (old && old.frames) return; some = true;
      el.mo = { how: a.how, all: true, dx: a.dx || 0, dy: a.dy || 0, dur: a.go || 3, amp: a.amp, period: a.period, roll: a.roll, from: old && old.at ? old.at.slice() : old && old.from, t0: done ? -1e6 : self.mt || 0 }; if (old && !old.all) el.pic = null; e.done = true;
    }); if (some) { this.animDirty = true; this.repaintInk(); }
  };
  P.beginAct = function (a, r) { if (a.type === 'motion') { r.state = 1; this.setOff(a); return; } beginAct.call(this, a, r); };
  var startScene = P.startScene; P.startScene = function () { this.animDirty = true; startScene.call(this); };
  // jumping ahead (a lesson that was cut off, the finished page): what moved has arrived
  var completeScene = P.completeScene;
  P.completeScene = function () { var r = completeScene.apply(this, arguments), self = this, m = this.model, k = this.sceneIdx, i0 = k; if (!m) return r; while (i0 > 0 && !m.scenes[i0].fresh) i0--; for (var i = i0; i <= k; i++) m.scenes[i].acts.forEach(function (a) { if (a.type === 'motion' && !a.seen) { a.seen = 1; self.setOff(a, true); } }); if (global.performance) this.drawAnims(); return r; };
})(window);
