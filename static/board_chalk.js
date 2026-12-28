/* The teacher's chalk: a short stick in the colour that is being written, thicker for titles. Its tip is exactly where the line grows; between
   two strokes it is lifted, before the next word it is already on its way there, and while he only talks it rests in the air beside the last word.
   Also its sound: a tap when it touches, a dry scratch that follows how fast it really moves. Load after board_motion.js. */
(function (global) {
  'use strict';
  var KB = global.KB, P = KB.Board.prototype, TAU = Math.PI * 2;
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16) || 0; }); }
  function shade(h, k) { return 'rgb(' + rgb(h).map(function (v) { return Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)); }).join() + ')'; }
  // where the next thing that is not begun yet will start -> {p: point, in: seconds, el}
  function ahead(b) {
    var sc = b.model && b.model.scenes[b.sceneIdx], best = null; if (!sc || !b.run) return null;
    sc.acts.forEach(function (a, i) { if (!b.run[i] || b.run[i].state || (a.type !== 'draw' && a.type !== 'hover') || best && a.start >= best.t) return; best = { a: a, t: a.start }; });
    if (!best) return null; var a = best.a, p = null;
    if (a.type === 'hover') p = b.hoverAt(a, 0); else {
      var it = a.el.items.slice().sort(function (x, y) { return x.t0 - y.t0; })[0]; if (!it) return null;
      if (it.t === 's') p = it.pl.pts[0]; else if (it.t === 'x' && KB.handStrokes) { var h = KB.handStrokes(it); p = h && h.s[0] && h.s[0].p[0]; } else if (it.t === 'g') p = [it.x + it.w / 2, it.y + it.h * .2];
    }
    return p && { p: p, in: best.t - b.st, col: a.el && a.el.color, fat: !!(a.el && a.el.fat) };
  }
  P.drawMarker = function (c, dt) {
    var t = this.playing ? this.pen : null, h = this.hand, next = t ? null : this.playing ? ahead(this) : null, touch = false, i;
    if (t) {
      if (!h) h = this.hand = { x: t[0] + 60, y: t[1] + 40, up: 1, a: 0, rest: 0, press: 0, col: this.penCol, n: -1, dust: [], fat: 0 };
      var up = t.up || 0; touch = up < .25 && !t.hover;
      if (touch) { h.x = t[0]; h.y = t[1]; } else { var q = Math.min(1, dt * 26); h.x += (t[0] - h.x) * q; h.y += (t[1] - h.y) * q; }      // on the board the tip is exactly at the line
      h.up += ((t.hover ? .55 : up) - h.up) * Math.min(1, dt * (touch ? 38 : 20)); h.a = Math.min(1, h.a + dt * 7); h.rest = 0; h.col = this.penCol || h.col; h.fat += ((this.penFat ? 1 : 0) - h.fat) * Math.min(1, dt * 14);
      if (touch && (t.n !== h.n || h.lifted)) { h.n = t.n; h.hit = 1; for (i = 0; i < 4; i++) h.dust.push({ x: h.x, y: h.y, vx: (Math.random() - .5) * 46, vy: Math.random() * 34, r: .5 + Math.random() * .7, t: 0, life: .35 + Math.random() * .4 }); }
      if (touch && Math.random() < dt * 16) h.dust.push({ x: h.x, y: h.y, vx: (Math.random() - .5) * 14, vy: 18 + Math.random() * 26, r: .35 + Math.random() * .6, t: 0, life: .5 + Math.random() * .6 });
      h.lifted = !touch;
    } else if (h || next && next.in < .6) {
      if (!h) h = this.hand = { x: next.p[0] + 70, y: next.p[1] + 46, up: 1, a: 0, rest: 0, press: 0, col: next.col, n: -1, dust: [], fat: 0 };
      h.lifted = true; h.rest += dt; h.up += (1 - h.up) * Math.min(1, dt * 9);
      if (next && next.in < .75) {                                       // it is there when the word begins
        var w = Math.min(1, dt / Math.max(dt, next.in) * 1.7); h.x += (next.p[0] - h.x) * w; h.y += (next.p[1] - h.y) * w; h.a = Math.min(1, h.a + dt * 6); h.rest = 0; if (next.in < .3 && next.col) { h.col = next.col; h.fat = next.fat ? 1 : 0; }
      } else { if (h.rest < 1) { h.x += dt * 34 * (1 - h.rest); h.y += dt * 58 * (1 - h.rest); } if (h.rest > (this.playing ? 3 : .9)) h.a -= dt * 2.5; }      // he draws his hand back a little, not to cover what he wrote
      if (h.a <= 0) { this.hand = null; return false; }
    }
    if (!h) return false;
    h.press += ((touch ? 1 : 0) - h.press) * Math.min(1, dt * 30); h.hit = Math.max(0, (h.hit || 0) - dt * 7);
    var col = /^#[0-9a-f]{6}$/i.test(h.col || '') ? h.col : '#fffdf2', wide = 6.2 + h.fat * 3.4, long = 50 + h.fat * 9, lift = h.up * 15, bob = !touch && this.playing ? Math.sin((this.clock || 0) * 3.1) * 1.6 : 0, k = KB.clamp((this.phone ? 1.25 : 1), 1, 1.4);
    c.save();
    h.dust = h.dust.filter(function (d) { d.t += dt; if (d.t > d.life) return false; d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 60 * dt; c.globalAlpha = .55 * (1 - d.t / d.life); c.fillStyle = col; c.beginPath(); c.arc(d.x, d.y, d.r, 0, TAU); c.fill(); return true; });
    // its shadow: right under the tip when it touches, further away and softer when it is lifted
    c.globalAlpha = h.a * (.34 - h.up * .17); c.save(); c.translate(h.x + 1.5 + lift * .75, h.y + 2.5 + lift * .85); c.rotate(-.86 - h.up * .05); c.scale(k, k); c.fillStyle = '#04140e'; c.beginPath(); c.ellipse(1 + h.up * 2, long / 2 + 2, wide * (1 + h.up * .35), long / 2 + 2, 0, 0, TAU); c.fill(); c.restore();
    c.globalAlpha = h.a; c.translate(h.x + lift * .12, h.y - lift + bob * h.up + h.hit * .6); c.rotate(-.86 + h.press * .07 - h.up * .06); c.scale(k * (1 + h.up * .05), k * (1 + h.up * .05 - h.hit * .04));
    var g = c.createLinearGradient(-wide, 0, wide, 0); g.addColorStop(0, shade(col, -.36)); g.addColorStop(.3, shade(col, .3)); g.addColorStop(.55, col); g.addColorStop(1, shade(col, -.46));
    c.fillStyle = g; c.beginPath(); c.moveTo(-1.6 - h.fat * .8, .6); c.quadraticCurveTo(0, -.7, 1.8 + h.fat * .8, .2); c.lineTo(wide, 6.5 + h.fat * 2); c.lineTo(wide, long); c.lineTo(-wide, long); c.lineTo(-wide, 9 + h.fat * 2.5); c.closePath(); c.fill();
    c.fillStyle = shade(col, .5); c.beginPath(); c.moveTo(-1.6, .6); c.quadraticCurveTo(0, -.7, 1.8, .2); c.lineTo(wide * .92, 6.3 + h.fat * 2); c.quadraticCurveTo(0, 10.5 + h.fat * 2, -wide * .92, 8.6 + h.fat * 2); c.closePath(); c.fill();     // the worn end that writes
    c.fillStyle = shade(col, -.2); c.beginPath(); c.ellipse(0, long, wide, 2.6 + h.fat * .8, 0, 0, TAU); c.fill(); c.fillStyle = shade(col, .22); c.beginPath(); c.ellipse(0, long - .4, wide * .84, 1.9 + h.fat * .6, 0, 0, TAU); c.fill();
    var a0 = c.globalAlpha; c.fillStyle = '#000'; c.globalAlpha = a0 * .13; for (i = 0; i < 11; i++) { c.beginPath(); c.arc(Math.sin(i * 7.3) * wide * .8, 13 + (i * 37 % (long - 18)), .7 + (i % 3) * .35, 0, TAU); c.fill(); }
    c.restore(); return true;
  };

  /* ───── the sound, made in the browser ───── */
  function Sound() { this.on = true; this.ac = null; this.down = false; this.x = this.y = 0; this.sp = 0; this.n = -1; this.fat = false; }
  var S = KB.ChalkSound = Sound, Q = Sound.prototype; void S;
  Q.start = function () {                                                // must be called inside a tap or key press (browsers allow sound only then)
    var AC = global.AudioContext || global.webkitAudioContext; if (!AC) return; if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume(); return; }
    var ac = this.ac = new AC(), sr = ac.sampleRate, n = sr * 3, b = this.noise = ac.createBuffer(1, n, sr), d = b.getChannelData(0), g = 1, left = 0, i;
    // chalk does not slide, it sticks and slips: many tiny crumbs breaking, each with its own strength, over a soft hiss
    for (i = 0; i < n; i++) { if (--left < 0) { left = sr * (.0008 + Math.random() * .0032); g = Math.pow(Math.random(), 2.2); } var e = left / (sr * .004); d[i] = (Math.random() * 2 - 1) * (.16 + g * (.35 + .65 * Math.min(1, e))); }
    this.out = ac.createGain(); this.out.gain.value = 1; this.out.connect(ac.destination); var self = this;
    function band(type, f, q) { var s = ac.createBufferSource(), fl = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = b; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; v.gain.value = 0; s.connect(fl); fl.connect(v); v.connect(self.out); s.start(0, Math.random() * 2); return { f: fl, g: v }; }
    this.dry = band('bandpass', 3900, .7); this.mid = band('bandpass', 1500, .9); this.wood = band('bandpass', 420, 1.6); this.wipe = band('bandpass', 520, .6);      // the scratch, its body, and the board that sounds with it
  };
  function hit(s, type, f, q, vol, len) { var ac = s.ac, t = ac.currentTime, a = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); a.buffer = s.noise; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0004, t + len); a.connect(fl); fl.connect(g); g.connect(s.out); a.start(t, Math.random() * 2); a.stop(t + len + .02); }
  Q.tap = function (soft) { var k = (soft ? .5 : 1) * (.75 + Math.random() * .5) * (this.fat ? 1.25 : 1); hit(this, 'bandpass', 2300 + Math.random() * 900, 1.2, .20 * k, .018); hit(this, 'bandpass', 330 + Math.random() * 90, 3, .55 * k, .055); };
  Q.frame = function (pen, wiping, dt) {
    if (!this.ac || this.ac.state !== 'running') return; var t = this.ac.currentTime, on = this.on && dt > 0, touch = on && !!pen && !((pen.up || 0) > .25), v = 0;
    if (pen) { if (this.down && dt > 0) v = Math.hypot(pen[0] - this.x, pen[1] - this.y) / dt; this.x = pen[0]; this.y = pen[1]; } if (v > 6000) v = 0;
    var fresh = touch && (!this.down || pen.n !== this.n); if (fresh && t - (this.last || 0) > .05) { this.last = t; this.tap(this.down); } if (touch) this.n = pen.n; this.down = touch;
    this.sp += (Math.min(1, v / 650) - this.sp) * (v > this.sp * 650 ? .55 : .35); var s = touch ? Math.pow(this.sp, .7) : 0, jit = .72 + Math.random() * .5, low = this.fat ? .8 : 1;
    this.dry.g.gain.setTargetAtTime(.085 * s * jit, t, .008); this.dry.f.frequency.setTargetAtTime((3000 + 1900 * this.sp) * low, t, .02); this.mid.g.gain.setTargetAtTime(.05 * s * jit * (this.fat ? 1.4 : 1), t, .01); this.wood.g.gain.setTargetAtTime(.055 * s, t, .02);
    this.wipe.g.gain.setTargetAtTime(on && wiping ? .055 * (.55 + .45 * Math.abs(Math.sin(t * 9))) : 0, t, .03);
  };
  Q.quiet = function () { if (this.ac) { this.down = false; this.frame(null, false, 0); } };
})(window);
