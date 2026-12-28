/* The board has no end on any side. It is made of sheets that stand beside, under and above one another (board_model.js says where); the sheet that is
   being written on is alive, the others are pictures of themselves. A camera looks at it: it never jumps, it slides, and only as far as it must, so
   that what was there a moment ago stays in sight. The student can move the camera (wheel, finger, scrollbars, arrow keys), look at anything
   written before, and circle it: the line fades after a second and the teacher knows what was meant ('point'). Load after board_chalk.js. */
(function (global) {
  'use strict';
  var KB = global.KB, P = KB.Board.prototype, W = 1000, GAP = 44, VIEW = 600, FXR = 130, ROW = KB.SHEET + 40, UP = KB.UPPER + 40, FREE_MS = 8000;
  var still = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function mk(tag, cls, up) { var e = document.createElement(tag); e.className = cls; if (up) up.appendChild(e); return e; }
  function now() { return performance.now(); }

  /* ───────── sheets ───────── */
  P.corner = function (k) { var p = this.model && this.model.sheets && this.model.sheets[k] || [0, 0]; return [p[0] * (W + GAP), p[1] >= 0 ? p[1] * ROW : p[1] * UP]; };
  P.chooseProfile = function () { this.nextProfile = { wide: true, H: 530, ts: .64, cw: 0, ch: 0 }; return !this.profile; };
  P.paintBg = function () {};
  P.stage = function () {
    if (this.far) return; var h = this.host, self = this; this.far = mk('div', 'kb-world', h); this.far.appendChild(this.wrap); this.old = {}; this.links = {}; this.sheet = 0; this.sheetH = 620; this.cam = { x: 0, y: 0, z: 1, vx: 0, vy: 0, vz: 0 }; this.aim = { x: null, y: 0, z: 1 }; this.freeAt = -1e9;
    this.over = mk('canvas', 'kb-over', h); this.bars = ['v', 'h'].map(function (d) { var b = mk('div', 'kb-bar kb-bar-' + d, h), t = mk('i', '', b); b.thumb = t; b.setAttribute('aria-hidden', 'true'); return b; });
    this.back = mk('button', 'kb-back', h); this.back.type = 'button'; this.back.textContent = 'برگشت به استاد'; this.back.hidden = true; this.back.onclick = function () { self.toTeacher(); };
    this.wire();
  };
  P.sizeCanvases = function () {
    this.stage(); var hb = this.hostBox(), pw = Math.max(Math.min(hb.w, hb.h * W / 530), Math.min(hb.h * W / VIEW, hb.w / .5)), u = this.u = pw / W, H = this.sheetH, self = this;
    this.vw = hb.w / u; this.vh = hb.h / u; this.phone = this.vw < W; this.pxW = Math.round(pw * this.dpr); this.S = this.pxW / W; this.pxH = Math.round(H * this.S);
    ['ink', 'anim'].forEach(function (n) { self.cv[n].width = self.pxW; self.cv[n].height = self.pxH; }); ['bg', 'stu'].forEach(function (n) { self.cv[n].width = self.cv[n].height = 1; });
    this.fxH = Math.min(H + 120, this.vh * 1.15 + 160); this.cv.fx.width = this.pxW + Math.round(FXR * this.S); this.cv.fx.height = Math.round(this.fxH * this.S);
    this.over.width = Math.round(hb.w * this.dpr); this.over.height = Math.round(hb.h * this.dpr); this.grains = {}; this.seat(); this.place(true);
  };
  function box(e, x, y, w, h, u) { var s = e.style; s.left = x * u + 'px'; s.top = y * u + 'px'; s.width = w * u + 'px'; s.height = h * u + 'px'; }
  P.seat = function () {                                                 // everything to its place in the world
    var self = this, u = this.u, c = this.corner(this.sheet), H = this.sheetH; box(this.wrap, c[0], c[1], W, H, u); ['ink', 'anim'].forEach(function (n) { box(self.cv[n], 0, 0, W, H, u); });
    Object.keys(this.old).forEach(function (k) { var o = self.old[k], q = self.corner(k); box(o.el, q[0], q[1], W, o.h, u); }); Object.keys(this.links).forEach(function (k) { var l = self.links[k]; box(l.el, l.x, l.y, l.w, l.h, u); });
  };
  // the sheet gets longer below: what is on it stays
  P.reach = function (y) {
    var H = Math.min(KB.SHEET, Math.max(620, Math.ceil((y + 60) / 530) * 530)); if (H <= this.sheetH) return; var S = this.S, old = document.createElement('canvas'), ink = this.cv.ink; old.width = ink.width; old.height = ink.height; if (ink.width && ink.height) old.getContext('2d').drawImage(ink, 0, 0);
    this.sheetH = H; this.pxH = Math.round(H * S); ink.height = this.pxH; this.cx.ink.setTransform(1, 0, 0, 1, 0, 0); this.cx.ink.drawImage(old, 0, 0); this.cv.anim.height = this.pxH; this.grains = {}; this.fxH = Math.min(H + 120, this.vh * 1.15 + 160); this.cv.fx.height = Math.round(this.fxH * S); this.seat(); this.place(true); this.drawAnims();
  };
  function bottom(b, sc) { return Math.max(b, sc.acts.reduce(function (m, a) { var q = a.el && a.el.bbox || a.anim && a.anim.bbox; return q ? Math.max(m, q[1] + q[3] + (a.type === 'anim' ? 60 : 0)) : m; }, 0)); }
  P.usedTo = function (k, i) { var m = this.model.scenes, b = 0; for (var s = 0; s <= i && s < m.length; s++) if (m[s].sheet === k) b = bottom(b, m[s]); return b; };
  // leave this sheet: it becomes a picture; go to another one, which comes alive again
  P.swap = function (k) {
    if (k === this.sheet) return; var a = this.old[this.sheet], self = this, was = this.sheet;
    if (!a) { var c = document.createElement('canvas'), x = c.getContext('2d'); c.width = this.pxW; c.height = this.pxH; if (this.anims.length || this.world.some(function (e) { return e.el.mo; })) this.drawAnims(); x.drawImage(this.cv.ink, 0, 0); x.drawImage(this.cv.anim, 0, 0); c.className = 'kb-page'; this.far.appendChild(c); a = this.old[was] = { el: c, h: this.sheetH };
      if (c.toBlob) c.toBlob(function (b) { if (!b || self.old[was] !== a) return; var i = new Image(); i.className = 'kb-page'; i.onload = function () { if (self.old[was] === a) { if (a.el.parentNode) a.el.parentNode.removeChild(a.el); a.el = i; self.far.insertBefore(i, self.wrap); self.seat(); } global.URL.revokeObjectURL(i.src); }; i.src = global.URL.createObjectURL(b); }); }
    this.sheet = k; var o = this.old[k]; if (o) { if (o.el.parentNode) o.el.parentNode.removeChild(o.el); delete this.old[k]; }
    this.sheetH = this.corner(k)[1] < 0 ? KB.UPPER : 620; this.fxTop = -60; this.hand = null; this.ptr = null; this.sizeCanvases();
  };
  var gotoScene = P.gotoScene;
  P.gotoScene = function (i, autoplay) {
    var m = this.model; if (!m || !m.scenes.length) return; i = KB.clamp(i, 0, m.scenes.length - 1); var sc = m.scenes[i], k = sc.sheet || 0, from = this.sheet, before = this.seen;
    if (k !== this.sheet) { if (this.model.scenes.length > 1 && before != null) this.swap(k); else { this.sheet = k; this.sizeCanvases(); } }
    this.reach(this.usedTo(k, i)); if (sc.part) this.reach(sc.part + 300);
    if (autoplay && from === k && before === i - 1 && this.sceneIdx === i - 1 && this.sceneEnded) {       // the next sentence on the same sheet: nothing has to be drawn again
      this.sceneIdx = i; this.st = 0; this.atEnd = false; this.waitingAsk = -1; this.pen = null; this.startScene(); this.emit('scene', i, sc); this.emit('say', sc.say, i); this.play();
    } else gotoScene.call(this, i, autoplay);
    this.seen = i; if (from !== k && sc.part != null && this.model.sheets[k]) this.joinSheets(from, k); this.frameScene(sc, i, !autoplay && before == null);
  };
  P.joinSheets = function (a, b) {                                       // a small chalk arrow over the gap: this grew out of that
    if (this.links[b]) return; var p = this.corner(a), q = this.corner(b), dx = Math.sign(q[0] - p[0]), dy = Math.sign(q[1] - p[1]), near = Math.abs(q[0] - p[0]) <= W + GAP + 1; if (!near) return; var x, y, pts;
    if (dx) { x = (dx < 0 ? q[0] + W : p[0] + W) - 22; y = Math.max(p[1], q[1]) + 74; pts = [[dx < 0 ? 86 : 2, 14], [dx < 0 ? 2 : 86, 20]]; } else { x = q[0] + W - 46; y = (dy > 0 ? q[1] : p[1]) - 62; pts = [[24, dy > 0 ? 2 : 86], [30, dy > 0 ? 86 : 2]]; }
    var s = KB.sway(pts[0], pts[1], b * 13 + 5), h = KB.arrowHead(pts[0][0], pts[0][1], pts[1][0], pts[1][1], b + 3, 11), d = [s].concat(h).map(function (l) { return 'M' + l.map(function (v) { return v[0].toFixed(1) + ' ' + v[1].toFixed(1); }).join('L'); }).join('');
    this.links[b] = this.svg('kb-link', d, x, y, 90, 90, '#ffb84d', 3.2); this.seat();
  };
  P.svg = function (cls, d, x, y, w, h, col, thick) {
    var N = 'http://www.w3.org/2000/svg'; if (!document.createElementNS) return { el: mk('div', cls, this.far), x: x, y: y, w: w, h: h }; var s = document.createElementNS(N, 'svg'), p = document.createElementNS(N, 'path'); s.setAttribute('class', cls); s.setAttribute('viewBox', '0 0 ' + w + ' ' + h); p.setAttribute('d', d); p.setAttribute('pathLength', '1'); p.setAttribute('stroke', col); p.setAttribute('stroke-width', thick); s.appendChild(p); this.far.appendChild(s); return { el: s, x: x, y: y, w: w, h: h };
  };

  /* ───────── the camera ───────── */
  P.place = function (hard) {
    var c = this.cam, u = this.u, s = this.corner(this.sheet), H = this.sheetH, top = this.fxTop == null ? -60 : this.fxTop, y0 = c.y - s[1], y1 = y0 + this.vh / c.z; if (c.x == null || this.aim.x == null) { c.x = this.aim.x = this.restX(0); }
    this.far.style.transform = 'translate(' + (-c.x * u * c.z).toFixed(2) + 'px,' + (-c.y * u * c.z).toFixed(2) + 'px) scale(' + c.z.toFixed(4) + ')';
    if (hard || y0 < top && top > -60 || y1 > top + this.fxH && top + this.fxH < H + 60) { this.fxTop = KB.clamp((y0 + y1) / 2 - this.fxH / 2, -60, Math.max(-60, H + 60 - this.fxH)); box(this.cv.fx, 0, this.fxTop, W + FXR, this.fxH, u); if (!hard && this.playing) this.drawFx(0); }
    this.showBars();
  };
  P.restX = function (x0) { return this.vw >= W ? x0 - (this.vw - W) / 2 : x0 + W - this.vw; };           // a narrow screen begins at the right, where the writing begins
  P.moveTo = function (x, y, z, now_) {
    var a = this.aim; if (x != null) a.x = x; if (y != null) a.y = y; if (z != null) a.z = z; if (now_ || still) { this.cam.x = a.x; this.cam.y = a.y; this.cam.z = a.z; this.cam.vx = this.cam.vy = this.cam.vz = 0; this.place(); return; }
    if (!this.camOn) { this.camOn = true; this.camAt = 0; requestAnimationFrame(this._glide || (this._glide = this.glide.bind(this))); }
  };
  P.glide = function (t) {                                               // like a spring that never swings over: sets off softly, arrives softly
    var c = this.cam, a = this.aim, dt = this.camAt ? Math.min(.05, (t - this.camAt) / 1000) : .016, w = 3.4, busy = false; this.camAt = t;
    [['x', 'vx', .4], ['y', 'vy', .4], ['z', 'vz', .0008]].forEach(function (q) { var d = a[q[0]] - c[q[0]], n = Math.max(1, Math.ceil(dt / .012)), h = dt / n; for (var i = 0; i < n; i++) { c[q[1]] += (w * w * (a[q[0]] - c[q[0]]) - 2 * w * c[q[1]]) * h; c[q[0]] += c[q[1]] * h; } if (Math.abs(d) > q[2] || Math.abs(c[q[1]]) > q[2] * 4) busy = true; });
    if (!busy) { c.x = a.x; c.y = a.y; c.z = a.z; c.vx = c.vy = c.vz = 0; this.camOn = false; } this.place(); if (busy) requestAnimationFrame(this._glide);
  };
  // slide only as far as needed to see this box (page units of sheet k)
  P.ensure = function (b, k, how) {
    how = how || {}; if (!b || !how.force && now() - this.freeAt < FREE_MS || this.looking) return; var o = this.corner(k == null ? this.sheet : k), x0 = o[0] + b[0], x1 = x0 + b[2], y0 = o[1] + b[1], y1 = y0 + b[3], vw = this.vw, vh = this.vh, x = this.aim.x, y = this.aim.y; this.away = false;
    if (this.aim.z !== 1 && !how.zoomed) { this.aim.z = 1; }
    if (vw >= W + 8) { if (x > o[0] - 4) x = o[0] - 4; if (x + vw < o[0] + W + 4) x = o[0] + W + 4 - vw; if (vw < W + 8 + 60) x = this.restX(o[0]); }                 // the whole width of the sheet is seen, whatever is left shows its neighbour
    else { var m = Math.min(60, vw * .1); if (b[2] > vw - 2 * m) { if (how.start) x = x1 + m - vw; } else { if (x1 + m > x + vw) x = x1 + (how.start ? m : vw * .3) - vw; if (x0 - m < x) x = x0 - (how.start ? m : vw * .3); } x = KB.clamp(x, o[0] - 12, o[0] + W + 12 - vw); }
    if (b[3] > vh * .92) { if (how.start) y = y0 - 24; } else if (how.middle) { if (y0 < y + vh * .2 || y1 > y + vh * .72) y = (y0 + y1) / 2 - vh * .45; } else { if (y1 > y + vh * .9) y = Math.min(y1 - vh * .74, y0 - 24); if (y0 < y + 10) y = y0 - (how.start ? 34 : Math.min(70, vh * .1)); }
    if (x !== this.aim.x || y !== this.aim.y || this.cam.z !== this.aim.z) this.moveTo(x, y, null, how.now);
  };
  function join(a, b) { if (!a) return b && b.slice(); if (!b) return a; var x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]); return [x, y, Math.max(a[0] + a[2], b[0] + b[2]) - x, Math.max(a[1] + a[3], b[1] + b[3]) - y]; }
  function boxOfAct(a) { return a.type === 'draw' ? a.el.bbox : a.type === 'anim' ? a.anim.bbox : a.type === 'hover' || a.type === 'point' ? a.box : null; }
  P.frameScene = function (sc, i, quick) {                               // before a sentence begins: everything it will draw comes into sight
    var b = null; sc.acts.forEach(function (a) { b = join(b, boxOfAct(a)); }); if (sc.focus) b = join(b, sc.focus); if (sc.part != null) b = join(b, [300, sc.part, 660, 60]); this.follows = false;
    if (sc.first || sc.focus) this.freeAt = -1e9; if (!b) return;
    if (this.vh * .92 < b[3] || this.phone && b[2] > this.vw - 60) { this.follows = true; b = sc.acts.length ? boxOfAct(sc.acts[0]) || b : b; }
    this.ensure(b, sc.sheet, { start: sc.part != null, middle: !!sc.focus, now: quick });
  };
  var beginAct = P.beginAct;
  P.beginAct = function (a, r) {
    if (a.type === 'zoom') { r.state = 1; this.zoomOn(a.box); return; } if (a.type === 'look') { r.state = 1; if (a.to === 'spot') this.spot(a.page, a.color); else this.lookAll(); return; }
    beginAct.call(this, a, r); if (this.follows) { var b = boxOfAct(a); if (b) this.ensure(b, null, { start: b[2] > this.vw * .8 }); }
  };
  var tick = P.tick;
  P.tick = function (t) { tick.call(this, t); if (this.playing && this.pen && (this.phone || this.follows)) { var p = this.pen, m = this.vw * .06; this.ensure([p[0] - m, p[1] - 14, 2 * m, 40]); } };
  P.home = function () { this.looking = false; if (this.ring) { if (this.ring.el.parentNode) this.ring.el.parentNode.removeChild(this.ring.el); this.ring = null; } if (this.aim && this.aim.z !== 1) { var s = this.saved || this.aim; this.moveTo(s.x, s.y, 1); } this.saved = null; };
  P.show = function (x0, y0, w, h, most) {                               // a part of the world fills the screen
    if (!this.saved) this.saved = { x: this.aim.x, y: this.aim.y }; var z = KB.clamp(Math.min(this.vw / w, this.vh / h), .16, most || 1), vw = this.vw / z, vh = this.vh / z; this.looking = true; this.moveTo(x0 + w / 2 - vw / 2, y0 + h / 2 - vh / 2, z);
  };
  P.zoomOn = function (b) { var o = this.corner(this.sheet); if (now() - this.freeAt < FREE_MS) return; this.show(o[0] + b[0] - 90, o[1] + b[1] - 70, b[2] + 180, b[3] + 140, 1.55); };
  P.sections = function () {                                             // the parts of the answer that is running
    var m = this.model.scenes, i, out = []; for (i = this.sceneIdx; i > 0 && !m[i].first; i--); for (; i <= this.sceneIdx; i++) { var s = m[i]; if (s.part != null || !out.length) out.push({ k: s.sheet, b: null }); if (out[out.length - 1].k === s.sheet) s.acts.forEach(function (a) { var o = out[out.length - 1]; o.b = join(o.b, boxOfAct(a)); }); } return out.filter(function (o) { return o.b; });
  };
  P.lookAll = function () { var self = this, b = null; this.sections().forEach(function (s) { var o = self.corner(s.k); b = join(b, [s.b[0] + o[0], s.b[1] + o[1], s.b[2], s.b[3]]); }); if (b) this.show(b[0] - 40, b[1] - 30, b[2] + 80, b[3] + 60); };
  P.spot = function (n, col) {
    var s = this.sections()[n - 1]; if (!s) return; if (!this.looking) this.lookAll(); if (this.ring && this.ring.el.parentNode) this.ring.el.parentNode.removeChild(this.ring.el);
    var o = this.corner(s.k), b = s.b, L = KB.loop([40, 40, b[2], b[3]], n * 7 + 2); this.ring = this.svg('kb-ring grow', 'M' + L.map(function (v) { return v[0].toFixed(1) + ' ' + v[1].toFixed(1); }).join('L'), o[0] + b[0] - 40, o[1] + b[1] - 40, b[2] + 80, b[3] + 80, col, 9); this.seatOne(this.ring);
  };
  P.seatOne = function (l) { box(l.el, l.x, l.y, l.w, l.h, this.u); };
  P.toTeacher = function () { this.freeAt = -1e9; this.away = false; this.back.hidden = true; var m = this.model, sc = m && m.scenes[this.sceneIdx]; if (sc) { if (this.aim.z !== 1) this.aim.z = 1; this.looking = false; this.frameScene(sc, this.sceneIdx); if (this.pen) this.ensure([this.pen[0] - 40, this.pen[1] - 20, 80, 50]); } };

  /* ───────── the student moves the board ───────── */
  P.bounds = function () {                                               // all that is written, and empty board around it on every side
    var self = this, x0 = 0, y0 = 0, x1 = W, y1 = 530, m = this.model; if (m && m.sheets) m.sheets.forEach(function (p, k) { if (+k !== self.sheet && !self.old[k]) return; var o = self.corner(k), h = self.old[k] ? self.old[k].h : self.sheetH; x0 = Math.min(x0, o[0]); y0 = Math.min(y0, o[1]); x1 = Math.max(x1, o[0] + W); y1 = Math.max(y1, o[1] + Math.min(h, h)); });
    var px = Math.max(360, this.vw * .4), py = Math.max(260, this.vh * .5); return [x0 - px, y0 - py, x1 + px, y1 + py];
  };
  P.pan = function (dx, dy) {
    var b = this.bounds(), c = this.cam, vw = this.vw / c.z, vh = this.vh / c.z; this.freeAt = now(); this.away = true; c.x = KB.clamp(c.x + dx, b[0], Math.max(b[0], b[2] - vw)); c.y = KB.clamp(c.y + dy, b[1], Math.max(b[1], b[3] - vh)); this.aim.x = c.x; this.aim.y = c.y; this.aim.z = c.z; c.vx = c.vy = 0; this.saved = null; this.place(); this.back.hidden = false;
  };
  P.showBars = function () {
    if (!this.bars || !this.bars[0].thumb.style) return; var b = this.bounds(), c = this.cam, R = [[c.y, this.vh / c.z, b[1], b[3], 'top', 'height'], [c.x, this.vw / c.z, b[0], b[2], 'left', 'width']]; this.bars.forEach(function (el, i) { var q = R[i], L = q[3] - q[2], s = KB.clamp(q[1] / L, .06, 1), p = KB.clamp((q[0] - q[2]) / Math.max(1, L - q[1]), 0, 1); el.thumb.style[q[4]] = p * (1 - s) * 100 + '%'; el.thumb.style[q[5]] = s * 100 + '%'; });
    if (!this.away) this.back.hidden = true;
  };
  P.toWorld = function (e) { var r = this.host.getBoundingClientRect(), c = this.cam; return [(e.clientX - r.left) / this.u / c.z + c.x, (e.clientY - r.top) / this.u / c.z + c.y]; };
  P.wire = function () {
    var self = this, h = this.host, line = null, touch = null, hold = 0; if (!h.addEventListener) return; h.tabIndex = 0;
    h.addEventListener('dragstart', function (e) { e.preventDefault(); });
    h.addEventListener('wheel', function (e) { e.preventDefault(); var k = (e.deltaMode === 1 ? 18 : 1) / self.u / self.cam.z, dx = e.deltaX, dy = e.deltaY; if (e.shiftKey && !dx) { dx = dy; dy = 0; } self.pan(dx * k, dy * k); }, { passive: false });
    h.addEventListener('keydown', function (e) { var d = { ArrowUp: [0, -90], ArrowDown: [0, 90], ArrowLeft: [-120, 0], ArrowRight: [120, 0], PageUp: [0, -480], PageDown: [0, 480] }[e.key]; if (d) { e.preventDefault(); self.pan(d[0], d[1]); } else if (e.key === 'Home') self.toTeacher(); });
    this.bars.forEach(function (b, i) {
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); e.stopPropagation(); var from = i ? e.clientX : e.clientY, r = b.getBoundingClientRect(), len = i ? r.width : r.height, B = self.bounds(), span = i ? B[2] - B[0] : B[3] - B[1], t = b.thumb.getBoundingClientRect(), on = i ? from >= t.left && from <= t.right : from >= t.top && from <= t.bottom;
        function go(px) { var d = px / len * span; self.pan(i ? d : 0, i ? 0 : d); } if (!on) go(from - (i ? (t.left + t.right) / 2 : (t.top + t.bottom) / 2)); b.setPointerCapture(e.pointerId); b.onpointermove = function (q) { var p = i ? q.clientX : q.clientY; go(p - from); from = p; }; b.onpointerup = b.onpointercancel = function () { b.onpointermove = null; }; });
    });
    // mouse: draw round something. Finger: slide the board; a tap or a long press points and draws
    h.addEventListener('pointerdown', function (e) {
      if (e.button > 0 || e.target && e.target.closest && e.target.closest('.kb-bar, .kb-back, .fc-chip')) return; if (h.setPointerCapture) try { h.setPointerCapture(e.pointerId); } catch (x) { void x; }
      if (e.pointerType === 'touch') { touch = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY }; hold = setTimeout(function () { if (touch && !touch.moved) { line = [self.toWorld(e)]; touch = null; self.drawStudent(line); } }, 330); return; }
      line = [self.toWorld(e)];
    });
    h.addEventListener('pointermove', function (e) {
      if (touch) { if (Math.hypot(e.clientX - touch.sx, e.clientY - touch.sy) > 9) touch.moved = true; if (touch.moved) { clearTimeout(hold); self.pan(-(e.clientX - touch.x) / self.u / self.cam.z, -(e.clientY - touch.y) / self.u / self.cam.z); } touch.x = e.clientX; touch.y = e.clientY; return; }
      if (line) { line.push(self.toWorld(e)); self.drawStudent(line); }
    });
    function up(e) { clearTimeout(hold); if (touch) { if (!touch.moved && e.type === 'pointerup') line = [self.toWorld(e)]; touch = null; } if (!line) return; var l = line; line = null; if (e.type === 'pointercancel') { self.drawStudent(null); return; } self.pointed(l); }
    h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up); h.addEventListener('contextmenu', function (e) { if (line) e.preventDefault(); });
  };
  // the student's own line: it stays while it is drawn and is gone a second and a half later
  P.drawStudent = function (L, age) {
    var c = this.over.getContext('2d'), k = this.u * this.dpr * this.cam.z, m = this.cam, q; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.over.width, this.over.height); if (!L) return; q = L.map(function (p) { return [(p[0] - m.x) * k, (p[1] - m.y) * k]; }); c.globalAlpha = age ? Math.max(0, 1 - Math.max(0, age - .45)) : 1; c.strokeStyle = '#ffe98a'; c.lineCap = c.lineJoin = 'round'; c.lineWidth = 4.2 * this.dpr; c.shadowColor = 'rgba(255,220,90,.7)'; c.shadowBlur = 9 * this.dpr;
    c.beginPath(); if (q.length < 3) c.arc(q[0][0], q[0][1], (16 + (age || 0) * 26) * this.dpr, 0, 7); else { c.moveTo(q[0][0], q[0][1]); for (var i = 1; i < q.length - 1; i++) c.quadraticCurveTo(q[i][0], q[i][1], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2); } c.stroke(); c.globalAlpha = 1; c.shadowBlur = 0;
  };
  P.pointed = function (L) {
    var self = this, t0 = now(), x = L.map(function (p) { return p[0]; }), y = L.map(function (p) { return p[1]; }), b = [Math.min.apply(null, x), Math.min.apply(null, y)], my = this.pn = (this.pn || 0) + 1; b.push(Math.max.apply(null, x) - b[0], Math.max.apply(null, y) - b[1]);
    if (b[2] < 14 && b[3] < 14) L = [L[0]]; (function fade() { if (self.pn !== my) return; var a = (now() - t0) / 1000; self.drawStudent(a < 1.45 ? L : null, a + .001); if (a < 1.45) requestAnimationFrame(fade); })(); this.emit('point', this.hit(b));
  };
  // what is inside the line? -> {id, part, text, op, art, sheet, box} or null. One sign of a formula and one label of a picture count too.
  P.hit = function (R) {
    var m = this.model, best = null, self = this, tap = R[2] < 14 && R[3] < 14, near = []; if (!m || !m.ids) return null; if (tap) R = [R[0] - 9, R[1] - 9, R[2] + 18, R[3] + 18];
    function over(b) { return Math.max(0, Math.min(R[0] + R[2], b[0] + b[2]) - Math.max(R[0], b[0])) * Math.max(0, Math.min(R[1] + R[3], b[1] + b[3]) - Math.max(R[1], b[1])); }
    function score(b) { var a = b[2] * b[3] || 1, r = R[2] * R[3] || 1, o = over(b); return tap ? o / r * (1 + 40000 / (40000 + a * 6)) : o / a * .55 + o / Math.max(a, r) * .75; }
    Object.keys(m.ids).forEach(function (id) {
      var e = m.ids[id]; if (!e || !e.bbox || e.gone || e.kind === 'mark' || e.kind === 'line') return; var o = self.corner(e.sheet || 0), sh = function (b) { return [b[0] + o[0], b[1] + o[1], b[2], b[3]]; }, B = sh(e.bbox), w = e.what || {}, all = score(B), c; if (all <= 0) return; near.push([all, id]);
      c = { id: id, part: null, text: w.t || w.m || w.art || '', en: w.en, op: w.op, art: w.art, sheet: e.sheet || 0, s: all * (w.op === 'head' ? .8 : 1) };
      (e.items || []).forEach(function (it) {
        function one(b, part) { var q = b && score(sh(b)); if (q && q * 1.04 > c.s) c = Object.assign({}, c, { part: part, s: q * 1.04 }); }
        if (it.mode === 'math') it.lay.ops.forEach(function (q) { if (q.k === 't' && q.s.trim() && !/^[()=]$/.test(q.s)) one(KB.partBox({ ids: m.ids }, id + '~' + q.s), q.s); }); else if (it.mode === 'text' && (w.op === 'fig' || w.op === 'arr' || w.op === 'note')) { var l = it.lines[0]; if (w.op === 'fig') one([l.x, l.y + it.size * .2, l.w, it.size], l.s); }
      });
      if (!best || c.s > best.s) best = c;
    });
    if (!best || best.s < .1) return null; best.ids = near.sort(function (a, b) { return b[0] - a[0]; }).slice(0, 5).map(function (q) { return q[1]; }); best.box = R; return best;
  };
})(window);
