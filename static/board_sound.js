/* The sound of the board, made in the browser (no files): the felt tip or chalk on the surface follows how fast the pen really moves,
   a small tap when it touches down, and a soft brush while wiping. Quiet on purpose: the teacher's voice comes first. */
(function (global) {
  'use strict';
  var KB = global.KB; if (!KB) return;
  var KINDS = { marker: { f: 2100, q: 1.1, vol: .030, squeak: .010, tap: .05 }, chalk: { f: 3600, q: .8, vol: .055, squeak: .003, tap: .12 } };
  function Sound(kind) { this.k = KINDS[kind] || KINDS.marker; this.on = true; this.ac = null; this.down = false; this.x = this.y = 0; this.sp = 0; }
  var P = Sound.prototype;
  // must be called inside a tap or key press (browsers allow sound only then)
  P.start = function () {
    var AC = global.AudioContext || global.webkitAudioContext; if (!AC) return;
    if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume(); return; }
    var ac = this.ac = new AC(), n = ac.sampleRate * 2, b = this.noise = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), grain = 1;
    for (var i = 0; i < n; i++) { if (i % 90 === 0) grain = .45 + Math.random() * .75; d[i] = (Math.random() * 2 - 1) * grain; }       // uneven, like a rough surface
    function chain(type, f, q) { var s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(ac.destination); s.start(0, Math.random()); return { f: fl, g: g }; }
    this.pen = chain('bandpass', this.k.f, this.k.q); this.wipe = chain('bandpass', 520, .6);
    var o = ac.createOscillator(), og = ac.createGain(); o.type = 'triangle'; o.frequency.value = 2700; og.gain.value = 0; o.connect(og); og.connect(ac.destination); o.start(); this.sq = { o: o, g: og };
  };
  P.tap = function () {
    var ac = this.ac, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime;
    s.buffer = this.noise; f.type = 'lowpass'; f.frequency.value = 1500; g.gain.setValueAtTime(this.k.tap, t); g.gain.exponentialRampToValueAtTime(.0005, t + .035);
    s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t, Math.random()); s.stop(t + .05);
  };
  // once per frame: where the pen is, whether it touches, whether the board is being wiped
  P.frame = function (pen, wiping, dt) {
    if (!this.ac || this.ac.state !== 'running') return;
    var t = this.ac.currentTime, on = this.on && dt > 0, touch = on && !!pen && !((pen.up || 0) > .25), v = 0;
    if (pen) { if (this.down && dt > 0) v = Math.hypot(pen[0] - this.x, pen[1] - this.y) / dt; this.x = pen[0]; this.y = pen[1]; }
    if (v > 6000) v = 0;                                                      // a jump to another place is not a stroke
    this.sp += (Math.min(1, v / 700) - this.sp) * .4;
    if (touch && !this.down) this.tap();
    this.down = touch;
    var s = touch ? this.sp : 0;
    this.pen.g.gain.setTargetAtTime(this.k.vol * Math.sqrt(s), t, .012); this.pen.f.frequency.setTargetAtTime(this.k.f * (.75 + .5 * s), t, .03);
    this.sq.g.gain.setTargetAtTime(s > .82 ? this.k.squeak * (s - .82) * 5 : 0, t, .02); this.sq.o.frequency.setTargetAtTime(2300 + 900 * s, t, .05);
    var w = on && wiping ? .055 * (.55 + .45 * Math.abs(Math.sin(t * 9))) : 0; this.wipe.g.gain.setTargetAtTime(w, t, .03);
  };
  P.quiet = function () { if (this.ac) { this.down = false; this.frame(null, false, 0); } };
  KB.Sound = Sound;
})(window);
