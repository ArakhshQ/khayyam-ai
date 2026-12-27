/* People from one skeleton: who_pose_view, e.g. girl_push, boy_sit_left, doctor_point_right, woman_wave_front, man_stand_back.
   A pose is a handful of angles (0 = down, 90 = forward, 180 = up); clothes are laid around the bones. Made when first asked for. Needs board_art.js. */
(function (global) {
  'use strict';
  var KB = global.KB, K = '#10241d', D = Math.PI / 180;
  var WHO = {
    girl: { dress: '#3f9f94', legs: '#2c4a66', scarf: '#f0edf6', k: .88, f: 1 }, student: { dress: '#59636e', legs: '#38434d', scarf: '#ffffff', k: .92, f: 1, bag: 1 }, woman: { dress: '#9a62a8', legs: '#4d3a5e', scarf: '#e8b4c8', k: 1, f: 1 },
    doctor: { dress: '#eef4f6', legs: '#3f6a84', scarf: '#5fb3c4', k: 1, f: 1, coat: 1 }, teacher: { dress: '#4a7bb0', legs: '#2f4058', scarf: '#f3d98a', k: 1, f: 1 },
    boy: { dress: '#5b9bd0', legs: '#8fb4cf', hair: '#5a4334', k: .88 }, man: { dress: '#b89a6a', legs: '#a88c60', hair: '#4b3a2e', cap: '#c9ad82', beard: 1, k: 1 }, farmer: { dress: '#8a9a62', legs: '#a5a07c', hair: '#4b3a2e', cap: '#e6dcc4', beard: 1, k: 1 }
  };
  // t: lean of the back, n: head, l: legs [thigh, shin], a: arms [upper, lower]; the first of a pair is the near one. has: what is in the hands
  var SIDE = {
    stand: { t: 0, l: [[3, 0], [-4, -3]], a: [[6, 16], [-6, 6]] }, walk: { t: 4, l: [[24, 8], [-20, -40]], a: [[-24, -4], [24, 42]] }, run: { t: 15, l: [[62, -12], [-28, -88]], a: [[-52, 34], [42, 125]] },
    push: { t: 28, l: [[32, -4], [-32, -46]], a: [[84, 88], [74, 90]] }, pull: { t: -24, l: [[36, 22], [10, -16]], a: [[72, 86], [64, 88]] }, sit: { t: 0, l: [[87, 2], [80, -4]], a: [[28, 78], [22, 70]], on: 'stool' },
    sit_ground: { t: -8, l: [[128, 32], [118, 24]], a: [[58, 76], [48, 80]] }, squat: { t: 24, l: [[108, -24], [98, -30]], a: [[62, 60], [50, 74]] }, bend: { t: 76, l: [[6, -3], [-6, -8]], a: [[8, 2], [-6, 4]] },
    lift: { t: 42, l: [[72, -26], [58, -32]], a: [[14, 40], [6, 40]], has: 'box' }, carry: { t: -7, l: [[16, 6], [-14, -26]], a: [[34, 88], [28, 88]], has: 'box' }, kick: { t: -12, l: [[64, 50], [-6, -10]], a: [[-52, -20], [52, 72]] },
    throw: { t: -8, l: [[30, 14], [-22, -32]], a: [[200, 236], [72, 82]], has: 'ball' }, jump: { t: 6, l: [[52, -48], [24, -66]], a: [[152, 166], [138, 158]], air: 14 }, climb: { t: 8, l: [[84, 0], [2, -4]], a: [[158, 168], [118, 152]] },
    lie: { t: -88, l: [[90, 90], [100, 78]], a: [[84, 92], [96, 84]] }, reach: { t: 3, l: [[3, 0], [-6, -8]], a: [[166, 174], [8, 18]], n: -14 }, point: { t: 0, l: [[4, 0], [-5, -4]], a: [[88, 90], [-6, 8]] }, write: { t: 3, l: [[4, 0], [-5, -4]], a: [[92, 142], [-4, 10]], has: 'pen' },
    read: { t: 2, n: 14, l: [[4, 0], [-4, -3]], a: [[30, 104], [24, 100]], has: 'book' }, kneel: { t: 4, l: [[82, 0], [2, -88]], a: [[24, 62], [18, 60]] }, swim: { t: 84, l: [[-82, -96], [-78, -66]], a: [[104, 94], [60, 74]], n: -40 },
    fall: { t: -48, l: [[86, 62], [54, 30]], a: [[132, 152], [-118, -140]], air: 8 }, drink: { t: -4, n: -8, l: [[3, 0], [-4, -3]], a: [[48, 148], [-4, 10]], has: 'cup' }, look_up: { t: -5, n: -30, l: [[5, 0], [-6, -4]], a: [[4, 14], [-8, 4]] },
    ride: { t: 20, l: [[78, 8], [40, -34]], a: [[62, 72], [56, 70]] }, dig: { t: 40, l: [[26, -4], [-22, -36]], a: [[34, 44], [62, 40]], has: 'stick' }
  };
  // from the front or the back: arms [upper, lower] left and right in the picture, 0 = down, 90 = out to the side, 180 = up
  var FRONT = { stand: [[12, 4], [12, 4]], wave: [[12, 4], [118, 172]], arms_up: [[160, 172], [160, 172]], arms_out: [[90, 90], [90, 90]], show: [[12, 4], [82, 96]], think: [[34, -62], [30, 158]], hold: [[24, -50], [24, -50], 'book'], ask: [[12, 4], [168, 178]], pull_down: [[172, 178], [172, 178]], sit: [[24, -34], [24, -34]], heart: [[14, 4], [38, -92]] };
  function n1(v) { return Math.round(v * 10) / 10; }
  function path(p) { return p.map(function (q, i) { return (i ? 'L ' : 'M ') + n1(q[0]) + ' ' + n1(q[1]); }).join(' ') + ' Z'; }
  function open(p) { return path(p).slice(0, -2); }
  // a soft closed line through a few points
  function soft(p) { var n = p.length, o = 'M ' + n1(p[0][0]) + ' ' + n1(p[0][1]); for (var i = 0; i < n; i++) { var a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], d = p[(i + 2) % n], t = .17; o += ' C ' + [b[0] + (c[0] - a[0]) * t, b[1] + (c[1] - a[1]) * t, c[0] - (d[0] - b[0]) * t, c[1] - (d[1] - b[1]) * t, c[0], c[1]].map(n1).join(' '); } return o + ' Z'; }
  // a sleeve or a trouser leg in one piece: over a, b (the joint) and c
  function sleeve(a, b, c, ra, rb, rc, fill) {
    function nor(p, q) { var d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [-(q[1] - p[1]) / d, (q[0] - p[0]) / d]; } var u = nor(a, b), v = nor(b, c), m = [u[0] + v[0], u[1] + v[1]], l = Math.hypot(m[0], m[1]) || 1, k = Math.min(1.5, 2 / l) / l; m = [m[0] * k, m[1] * k];
    function at(p, w, r) { return [p[0] + w[0] * r, p[1] + w[1] * r]; } return { d: soft([at(a, [u[1], -u[0]], -ra * .8), at(a, u, ra), at(b, m, rb), at(c, v, rc), at(c, v, -rc), at(b, m, -rb), at(a, u, -ra)]), f: fill, k: K, w: .8 };
  }
  function go(p, a, l) { return [p[0] + Math.sin(a * D) * l, p[1] + Math.cos(a * D) * l]; }
  function ring(c, r, m) { var o = []; for (var i = 0; i < (m || 14); i++) o.push([c[0] + Math.cos(i / (m || 14) * 6.2832) * r, c[1] + Math.sin(i / (m || 14) * 6.2832) * r]); return o; }
  function hull(P) { P = P.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }); function half(q) { var h = []; q.forEach(function (p) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 0) h.pop(); h.push(p); }); h.pop(); return h; } return half(P).concat(half(P.slice().reverse())); }
  function limb(a, b, ra, rb, fill) { return { d: path(hull(ring(a, ra).concat(ring(b, rb)))), f: fill, k: K, w: .7 }; }
  function s(p, w, k) { return { d: open(p), t: 'd', k: k || K, w: w || .5 }; }
  function dark(c, m) { return '#' + [1, 3, 5].map(function (i) { return ('0' + Math.round(parseInt(c.substr(i, 2), 16) * (m || .72)).toString(16)).slice(-2); }).join(''); }
  function oval(c, rx, ry, tilt) { var o = []; for (var i = 0; i < 22; i++) { var u = Math.cos(i / 22 * 6.2832) * rx, v = Math.sin(i / 22 * 6.2832) * ry, a = (tilt || 0) * D; o.push([c[0] + u * Math.cos(a) - v * Math.sin(a), c[1] + u * Math.sin(a) + v * Math.cos(a)]); } return o; }
  var SKIN = '#eebf9d';
  // the head in its own small space (up = -y), turned by `a` degrees and put at c
  function head(w, c, a, view, r) {
    var o = [], q = r / 13; function m(x, y) { x *= q; y *= q; var t = a * D; return [c[0] + x * Math.cos(t) - y * Math.sin(t), c[1] + x * Math.sin(t) + y * Math.cos(t)]; } function pl(L) { return L.map(function (p) { return m(p[0], p[1]); }); }
    var side = view === 'side', back = view === 'back';
    if (w.f) {
      o.push({ d: soft(pl(side ? [[-6, 20], [-12, 14], [-14.5, 4], [-13, -7], [-6, -14.5], [3, -15.5], [9, -11.5], [10, -5], [6, -2], [6, 8], [9, 13], [4, 22]] : [[-13, 22], [-14, 10], [-14.5, -2], [-10, -12], [0, -16], [10, -12], [14.5, -2], [14, 10], [13, 22], [0, 26]])), f: w.scarf, k: K, w: .8 });
      if (back) o.push(s(pl([[-8, -6], [-9, 6], [-6, 18]]), .4), s(pl([[7, -7], [9, 5], [6, 19]]), .4), s(pl([[0, -2], [-1, 10], [1, 22]]), .4));
    } else {
      if (back) o.push({ d: path(pl(oval([0, 0], 11.5, 13.5))), f: w.hair, k: K, w: .8 }); else o.push(limb(m(-1, 8), m(-2, 17), 5, 5, SKIN));
    }
    if (!back) {
      if (side) o.push({ d: soft(pl([[4, -9.5], [9, -7], [10.2, -2], [12.8, 2.2], [10.4, 4], [10.6, 7], [8.6, 11.4], [3, 12.6], [-1.6, 9], [-2.6, 0], [-.6, -7]])), f: SKIN, k: K, w: .7, n: 1 }, s(pl([[4.6, -4], [6.6, -5.2], [8.8, -4.6]]), .7), { d: path(ring(m(7, -.4), 1.25 * q, 8)), f: '#22160f', t: 'f' }, s(pl([[5.6, 6.6], [7.4, 8], [9.8, 7.3]]), .9, '#e07a66'));
      else o.push({ d: path(pl(oval([0, 1.5], 9.6, 12))), f: SKIN, k: K, w: .7, n: 1 }, s(pl([[-6.6, -3], [-4.2, -5.2], [-1.8, -4.8]]), .7), s(pl([[1.8, -4.8], [4.2, -5.2], [6.6, -3]]), .7), { d: path(ring(m(-3.8, -.3), 1.35 * q, 8)), f: '#22160f', t: 'f' }, { d: path(ring(m(3.8, -.3), 1.35 * q, 8)), f: '#22160f', t: 'f' }, s(pl([[.2, 1], [1, 3.8], [-.6, 4.2]]), .45), s(pl([[-4, 5.8], [-1.8, 8.3], [1.8, 8.3], [4, 5.8]]), 1, '#e07a66'));
      if (!w.f) {
        o.push({ d: soft(pl(side ? [[7, -8], [2, -4], [1, 2], [-3, 4], [-4, 9], [-9, 8], [-12, 0], [-11, -8], [-5, -14], [4, -14]] : [[-10, 0], [-11, -7], [-6, -14], [0, -15], [6, -14], [11, -7], [10, 0], [8, -6], [2, -8], [-6, -7]])), f: w.hair, k: K, w: .7 });
        if (w.beard) o.push({ d: soft(pl(side ? [[-1, 5], [4, 7], [9, 8.6], [8, 14], [3, 16], [-1, 12]] : [[-9, 4], [-5, 8.6], [0, 9.8], [5, 8.6], [9, 4], [7, 13], [0, 17], [-7, 13]])), f: w.hair, k: K, w: .6 });
      }
    }
    if (w.cap) o.push({ d: soft(pl(side ? [[-13, -6], [-12, -12], [-7, -17], [4, -17.5], [9, -13], [9, -8], [-2, -8]] : [[-12.5, -6], [-12, -13], [-6, -18], [6, -18], [12, -13], [12.5, -6], [0, -8.5]])), f: w.cap, k: K, w: .8 }, s(pl(side ? [[-12.6, -8.6], [-2, -11], [9, -10.6]] : [[-12.4, -8.6], [0, -11.4], [12.4, -8.6]]), .6));
    return o;
  }
  function thing(k, p, a) {
    if (k === 'box') return [{ d: path([[p[0] - 3, p[1] - 23], [p[0] + 29, p[1] - 23], [p[0] + 29, p[1] + 5], [p[0] - 3, p[1] + 5]]), f: '#c98d4c', k: K, w: .8 }, { d: path([[p[0] - 3, p[1] - 23], [p[0] + 4, p[1] - 30], [p[0] + 36, p[1] - 30], [p[0] + 29, p[1] - 23]]), f: '#e6b679', k: K, w: .7 }, { d: path([[p[0] + 29, p[1] - 23], [p[0] + 36, p[1] - 30], [p[0] + 36, p[1] - 2], [p[0] + 29, p[1] + 5]]), f: '#9c6630', k: K, w: .7 }, s([[p[0] - 3, p[1] - 9], [p[0] + 29, p[1] - 9]], .5)];
    if (k === 'ball') return [{ d: path(ring([p[0] - 5, p[1] - 5], 7.5, 20)), f: '#d9483b', k: K, w: .8 }];
    if (k === 'book') return [{ d: path([[p[0] - 7, p[1] - 4], [p[0] + 9, p[1] - 14], [p[0] + 13, p[1] - 9], [p[0] - 3, p[1] + 2]]), f: '#d9483b', k: K, w: .7 }, { d: path([[p[0] - 5, p[1] - 6], [p[0] + 9, p[1] - 15.5], [p[0] + 11, p[1] - 12], [p[0] - 3, p[1] - 2]]), f: '#fbf6e4', k: K, w: .5 }];
    if (k === 'cup') return [{ d: path([[p[0] - 1, p[1] - 9], [p[0] + 8, p[1] - 7], [p[0] + 6, p[1] + 4], [p[0] - 1, p[1] + 3]]), f: '#9fd3e6', k: K, w: .7 }];
    if (k === 'pen') return [s([[p[0] - 3, p[1] + 5], [p[0] + 7, p[1] - 9]], 1.3, '#f2c94c')];
    if (k === 'stick') return [s([[p[0] - 24, p[1] - 28], [p[0] + 20, p[1] + 26]], 1.8, '#c98d4c'), { d: path([[p[0] + 16, p[1] + 20], [p[0] + 26, p[1] + 26], [p[0] + 29, p[1] + 40], [p[0] + 15, p[1] + 34]]), f: '#aeb8c0', k: K, w: .7 }];
    return [];
  }
  // the line of the back, over the shoulders and down the front; at the waist it runs into the skirt
  function back(t, hip, up) { var x = Math.cos(t * D), y = Math.sin(t * D); function at(d, r) { var q = go(hip, 180 - t, d); return [q[0] + x * r, q[1] + y * r]; } return s([at(6, -11.6), at(20, -12), at(34, -11.4), at(44, -8.6), at(51, -3), at(52, 3), at(45, 8.6), at(33, 11.8), at(18, 11.8), at(8, 11.6)], .9); }
  function shoe(f, a) { var t = (a > 40 || a < -60) ? a - 80 : 0, c = Math.cos(-t * D * .9), z = Math.sin(-t * D * .9); return { d: path([[-4, -4], [4, -4], [11, 1], [11, 4], [-5, 4]].map(function (q) { return [f[0] + q[0] * c - q[1] * z, f[1] + q[0] * z + q[1] * c]; })), f: '#4a3a34', k: K, w: .7 }; }
  function side(w, p) {
    var hip = [0, 0], up = go(hip, 180 - p.t, 45), neck = go(up, 180 - p.t, 5), hd = go(neck, 180 - p.t * .55 - (p.n || 0), 14), o = [], sh = go(hip, 180 - p.t, 41), dk = dark(w.dress);
    var L = p.l.map(function (l) { var k = go(hip, l[0], 33), f = go(k, l[1], 32); return { k: k, f: f, a: l[1] }; }), A = p.a.map(function (a) { var e = go(sh, a[0], 21), q = go(e, a[1], 21); return { e: e, h: q }; });
    function arm(i) { var a = A[i], c = i ? dk : w.dress; return [{ d: soft(ring(a.h, 4, 8)), f: SKIN, k: K, w: .6, n: 1 }, sleeve(sh, a.e, a.h, 6.4, 5.6, 4.4, c)]; }
    function leg(i) { var l = L[i], c = i ? dark(w.legs, .8) : w.legs; return [sleeve(hip, l.k, l.f, 8.8, 7, 5, c), shoe([l.f[0], l.f[1] + 2], l.a)]; }
    if (p.on === 'stool') o.push({ d: path([[-14, 9], [15, 9], [15, 14], [-14, 14]]), f: '#c98d4c', k: K, w: .8 }, { d: path([[-11, 14], [-7, 14], [-8, 34.5], [-12, 34.5]]), f: '#9c6630', k: K, w: .6 }, { d: path([[8, 14], [12, 14], [13, 34.5], [9, 34.5]]), f: '#9c6630', k: K, w: .6 });
    o = o.concat(arm(1), leg(1), leg(0));
    var to = w.f ? .42 : -.35, H = ring(hip, 12).concat(ring(go(hip, 180 - p.t, 14), 10)); L.forEach(function (l) { var q = to > 0 ? [l.k[0] + (l.f[0] - l.k[0]) * to, l.k[1] + (l.f[1] - l.k[1]) * to] : [l.k[0] * (1 + to), l.k[1] * (1 + to)]; H = H.concat(ring(l.k, to > 0 ? 9.5 : 0), ring(q, 9)); });
    if (to < 0) H = ring(hip, 12).concat(ring(go(hip, 180 - p.t, 14), 10), ring([L[0].k[0] * .62, L[0].k[1] * .62], 10), ring([L[1].k[0] * .62, L[1].k[1] * .62], 10));
    o.push({ d: path(hull(H)), f: w.dress, k: K, w: .9 }, { d: path(hull(ring(hip, 11.5).concat(ring(up, 9.5), ring(go(hip, 180 - p.t, 28), 12)))), t: 'm' }, back(p.t, hip, up));
    var m = [(L[0].k[0] + L[1].k[0]) / 2, (L[0].k[1] + L[1].k[1]) / 2]; o.push(s([[2, 4], [m[0] * .5 + 1, m[1] * .5], [m[0] + 2, m[1]]], .5, dk), s([go(hip, 180 - p.t + 14, 6), [m[0] * .45 - 5, m[1] * .45 + 2]], .45, dk));
    if (w.bag) { var b = go(hip, 180 - p.t, 24); o.push({ d: path(oval([b[0] - 13 * Math.cos(p.t * D), b[1] - 13 * Math.sin(p.t * D)], 7, 13, p.t)), f: '#d98a3c', k: K, w: .8 }); }
    if (w.coat) o.push(s([go(up, 90, 6), go(hip, 90, 11), [m[0] * .8 + 9, m[1] * .8]], .6));
    o = o.concat(head(w, hd, p.t * .55 + (p.n || 0) * 1, 'side', 13 / Math.sqrt(w.k))); if (p.has) o = o.concat(thing(p.has, A[0].h)); return { o: o.concat(arm(0)), air: p.air };
  }
  function front(w, p, name, back) {
    var o = [], sit = name === 'sit', y0 = sit ? 26 : 65, dk = dark(w.dress), hd = [0, -64];
    if (sit) o.push(limb([-24, 18], [14, 24], 8, 6, w.legs), limb([24, 18], [-14, 24], 8, 6, w.legs)); else [-8, 8].forEach(function (x) { o.push(limb([x, 0], [x * 1.05, y0 - 4], 7.5, 5, w.legs), { d: path([[x - 6, y0 - 4], [x + 6, y0 - 4], [x + 7, y0 + 3], [x - 7, y0 + 3]]), f: '#4a3a34', k: K, w: .7 }); });
    var h = sit ? 14 : w.f ? 47 : 22, wd = sit ? 21 : w.f ? 22 : 17; o.push({ d: path([[-14, -42], [-5, -46], [5, -46], [14, -42], [13, -18], [wd - 3, h * .5], [wd, h], [wd * .4, h + 3], [-wd * .4, h + 3], [-wd, h], [-wd + 3, h * .5], [-13, -18]]), f: w.dress, k: K, w: .9 }, s([[-7, -4], [-9, h - 4]], .5, dk), s([[6, -8], [9, h - 5]], .5, dk));
    if (w.coat && !back) o.push(s([[0, -44], [0, h + 2]], .7), s([[-9, -44], [0, -24], [9, -44]], .7)); if (!w.f && !back) o.push(s([[0, -44], [0, -20]], .6)); if (w.bag) o.push(s([[-9, -42], [-10, -16]], 1, '#d98a3c'), s([[9, -42], [10, -16]], 1, '#d98a3c'));
    if (w.bag && back) o.push({ d: path([[-11, -36], [11, -36], [12, -8], [-12, -8]]), f: '#d98a3c', k: K, w: .8 });
    o = o.concat(head(w, hd, 0, back ? 'back' : 'front', 13 / Math.sqrt(w.k)));
    [-1, 1].forEach(function (d, i) { var a = p[i], q = [13 * d, -38], e = go(q, a[0] * d, 21), g = go(e, a[1] * d, 21); o.push({ d: soft(ring(g, 4, 8)), f: SKIN, k: K, w: .6, n: 1 }, sleeve(q, e, g, 6.6, 5.8, 4.6, w.dress)); });
    if (p[2]) o = o.concat([{ d: path([[-13, -26], [0, -23], [13, -26], [13, -8], [0, -5], [-13, -8]]), f: '#d9483b', k: K, w: .8 }, s([[0, -23], [0, -5]], .6)]);
    return { o: o };
  }
  // one eighth of a step: the leg that comes forward is bent, the other one pushes
  function gait(p, pose, k) {
    var f = k / 8 * 2 * Math.PI, A = { run: 46, push: 30, pull: 24, carry: 20 }[pose] || 25, B = pose === 'run' ? 84 : 44, leg = function (q) { var t = A * Math.sin(q); return [t + (pose === 'run' ? 12 : 2), t - 6 - B * Math.max(0, Math.cos(q))]; }, r = Object.assign({}, p, { l: [leg(f), leg(f + Math.PI)] }), s = Math.sin(f);
    if (pose === 'walk') r.a = [[-22 * s, 12 - 20 * s], [22 * s, 12 + 20 * s]]; if (pose === 'run') r.a = [[-48 * s, 82 - 44 * s], [48 * s, 82 + 44 * s]]; return r;
  }
  function build(who, pose, view, step) {
    var w = WHO[who], F = view === 'front' || view === 'back', g = F ? front(w, FRONT[pose], pose, view === 'back')  : side(w, step == null ? SIDE[pose] : gait(SIDE[pose], pose, step)), x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    g.o.forEach(function (p) { var m = p.d.match(/-?[\d.]+/g); for (var i = 0; i < m.length; i += 2) { x0 = Math.min(x0, +m[i]); x1 = Math.max(x1, +m[i]); y0 = Math.min(y0, +m[i + 1]); y1 = Math.max(y1, +m[i + 1]); } });
    y1 += g.air || 0; var cx = (x0 + x1) / 2; g.o.unshift({ d: path(oval([cx, y1 + 1.5], (x1 - x0) * .42, 2.6)), f: '#06130e', t: 'f', a: .38 });
    return { h: y1 - y0, vb: [x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 6], p: g.o, person: w.k };
  }
  // the left-looking ones are the same drawing mirrored: x -> -x in every path
  function mirror(a) { return { h: a.h, person: a.person, vb: [-a.vb[0] - a.vb[2], a.vb[1], a.vb[2], a.vb[3]], p: a.p.map(function (p) { var i = 0; return Object.assign({}, p, { d: p.d.replace(/-?[\d.]+/g, function (v) { return i++ % 2 ? v : String(-v); }) }); }) }; }
  var RE = new RegExp('^(' + Object.keys(WHO).join('|') + ')_([a-z_]+?)(?:_(left|right|front|back))?(?:_g([0-7]))?$'), old = KB.artName;
  KB.artName = function (n) {
    var k = old(n); if (k || typeof n !== 'string') return k; var m = RE.exec(n.trim().toLowerCase()); if (!m) return null; k = m[0];
    var v = m[3] || (SIDE[m[2]] ? 'right' : 'front'), F = v === 'front' || v === 'back'; if (!(F ? FRONT : SIDE)[m[2]]) return null;
    var a = build(m[1], m[2], F ? v : 'side', m[4] == null || F ? null : +m[4]); KB.ART[k] = v === 'left' ? mirror(a) : a; KB.artAlias(k); return k;
  };
  // w is the width of a person standing: everybody keeps the same height, whatever the arms are doing
  KB.picWidth = function (name, w) { var a = KB.ART[KB.artName(name)]; return a && a.person ? w / 62 * a.vb[2] * a.person : w; };
  KB.PEOPLE = { who: Object.keys(WHO), side: Object.keys(SIDE), front: Object.keys(FRONT) };
})(window);
