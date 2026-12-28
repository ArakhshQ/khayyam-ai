/* Handwriting without a font. Every letter is a movement of the pen, written down as a few points; a word is one line that runs from letter to
   letter, and the dots come after the word, as a person does it. Smooth solid ink of one width, like a tablet pen.
   Units: 1/100 of the text size. Dari: x grows to the LEFT (the way it is written), English: to the right; y grows upwards, 0 is the line one
   writes on; "|" is a sharp turn, "/" lifts the pen. Needs board.js and board_studio.js; free class only. */
(function (global) {
  'use strict';
  var KB = global.KB;
  function P(s) {
    var out = [];
    s.split('/').forEach(function (st) { var cur = null; st.trim().split('|').forEach(function (r) { var q = r.trim().split(/\s+/).map(function (v) { return v.split(',').map(Number); }), l = cur && cur[cur.length - 1], e = l && l[l.length - 1]; if (e && e[0] === q[0][0] && e[1] === q[0][1]) cur.push(q); else out.push(cur = [q]); }); });
    return out;
  }
  var BOAT = '24,-3 44,-4 60,1 65,17', BOWL = '14,-20 28,-26 42,-14 44,8';
  /* forms: s alone, i at the beginning, m in the middle, f at the end. w: how far to the left the next letter begins */
  var L = {
    alef: { s: ['3,66 4,34 3,1', 14], f: ['0,0 5,1 8,16 9,64', 16] },
    beh: { s: ['2,20 4,5 ' + BOAT, 74], i: ['3,24 3,9 8,1 20,0', 20], m: ['0,0 5,3 9,20 | 9,20 10,7 15,1 24,0', 24], f: ['0,0 5,3 8,16 | 8,16 11,3 30,-4 50,-4 66,1 71,17', 80] },
    noon: { s: ['2,15 3,-4 ' + BOWL, 54], f: ['0,0 6,4 9,8 11,-6 21,-22 35,-27 49,-14 51,9', 60] },
    yeh: { s: ['7,13 13,21 23,16 19,5 8,-6 6,-20 22,-30 44,-25 55,-4', 63], f: ['0,0 8,2 13,-4 5,-12 7,-25 26,-31 47,-23 56,-3', 64] },
    jeem: { s: ['33,18 25,25 14,22 2,21 | 2,21 20,12 31,-6 26,-27 10,-34 -5,-27', 44], i: ['28,17 20,26 11,18 1,3 | 1,3 16,0 34,0', 34], m: ['0,0 9,3 22,19 30,22 | 30,22 20,12 10,3 | 10,3 24,0 38,0', 38], f: ['0,0 9,4 22,19 31,21 | 31,21 13,13 | 13,13 29,2 36,-14 28,-31 12,-36 -2,-29', 48] },
    dal: { s: ['15,30 7,18 3,5 8,0 26,1', 36], f: ['0,0 6,2 12,27 | 12,27 9,12 13,1 32,1', 42] },
    reh: { s: ['3,14 5,1 13,-12 29,-19', 32], f: ['0,0 6,2 10,-3 18,-14 34,-20', 38] },
    seen: { s: ['1,17 2,3 7,1 11,14 | 11,14 12,3 17,1 22,14 | 22,14 23,-3 31,-19 46,-25 60,-13 62,8', 72], i: ['1,18 2,3 7,1 11,14 | 11,14 12,3 17,1 22,14 | 22,14 23,3 29,0 38,0', 38], m: ['0,0 5,2 8,15 | 8,15 9,3 14,1 18,14 | 18,14 19,3 24,1 29,14 | 29,14 30,3 36,0 44,0', 44], f: ['0,0 5,2 8,15 | 8,15 9,3 14,1 18,14 | 18,14 19,3 24,1 29,14 | 29,14 30,-3 38,-20 53,-26 67,-14 69,8', 78] },
    sad: { s: ['31,3 24,14 12,18 2,10 8,1 26,0 34,2 37,14 | 37,14 38,-3 46,-20 60,-25 74,-13 76,8', 86], i: ['31,3 24,14 12,18 2,10 8,1 26,0 34,1 37,14 | 37,14 38,3 44,0 53,0', 53], m: ['0,0 12,0 34,3 40,11 32,18 20,13 12,1 | 12,1 30,0 42,1 45,14 | 45,14 46,3 52,0 60,0', 60], f: ['0,0 12,0 34,3 40,11 32,18 20,13 12,1 | 12,1 30,0 42,1 45,14 | 45,14 46,-3 54,-20 68,-25 82,-13 84,8', 94] },
    tah: { s: ['34,3 26,15 13,18 2,9 9,0 30,-1 52,3 / 22,62 24,32 25,3', 62], i: ['34,3 26,15 13,18 2,9 9,0 30,0 46,0 / 22,62 24,32 25,3', 46], m: ['0,0 12,0 36,4 40,12 31,18 20,12 13,1 | 13,1 32,0 52,0 / 26,62 27,32 28,3', 52], f: ['0,0 12,0 36,4 40,12 31,18 20,12 13,1 | 13,1 34,-1 56,3 / 26,62 27,32 28,3', 66] },
    ain: { s: ['4,20 12,27 20,22 13,13 5,10 | 5,10 21,3 28,-12 20,-29 4,-32 -5,-25', 40], i: ['4,20 13,27 21,21 14,11 2,3 | 2,3 16,0 34,0', 34], m: ['0,0 7,2 20,15 14,20 6,15 18,3 26,0 34,0', 34], f: ['0,0 7,2 20,15 14,20 6,15 20,4 29,-12 22,-29 6,-32 -3,-25', 42] },
    feh: { s: ['5,11 14,10 18,18 10,26 3,18 5,5 20,-3 44,-4 62,1 68,16', 78], i: ['5,11 14,11 17,19 10,26 3,18 5,5 15,0 34,0', 34], m: ['0,0 9,1 19,9 19,20 11,24 6,15 13,3 23,0 34,0', 34], f: ['0,0 10,1 20,10 18,21 11,25 5,17 10,4 26,-3 50,-4 67,1 73,16', 82] },
    qaf: { s: ['5,11 14,10 18,18 10,26 3,18 3,2 12,-18 30,-25 46,-13 48,8', 58], f: ['0,0 10,1 20,10 18,21 11,25 5,17 6,0 15,-18 32,-25 47,-13 49,8', 59] },
    kaf: { s: ['2,61 15,54 28,44 | 28,44 24,24 20,6 30,-2 52,-4 70,1 75,16', 84], i: ['2,61 15,54 28,44 | 28,44 24,24 20,6 26,0 40,0', 40], m: ['0,0 10,1 18,14 25,42 | 25,42 23,22 22,6 28,0 42,0 / -2,58 10,52 25,42', 42], f: ['0,0 10,1 18,14 25,42 | 25,42 23,22 22,6 32,-2 54,-4 72,1 77,16 / -2,58 10,52 25,42', 86] },
    lam: { s: ['4,66 4,34 4,4 10,-18 24,-25 38,-14 41,6', 52], i: ['4,66 3,34 4,6 10,0 22,0', 22], m: ['0,0 6,2 11,30 11,64 | 11,64 11,32 12,6 18,0 30,0', 30], f: ['0,0 6,2 11,30 11,64 | 11,64 11,32 12,0 18,-19 31,-25 45,-14 48,6', 58] },
    meem: { s: ['18,2 12,13 3,11 2,1 10,-2 18,1 24,-10 25,-36', 36], i: ['18,2 12,13 3,11 2,1 10,-3 19,0 32,0', 32], m: ['0,0 9,0 18,-8 12,-15 6,-7 13,0 28,0', 28], f: ['0,0 8,2 16,9 10,15 5,7 11,-1 20,-3 25,-14 26,-38', 36] },
    heh: { s: ['9,25 2,12 7,1 17,1 21,12 14,23 6,26', 30], i: ['17,30 6,20 3,6 13,0 23,8 17,18 9,11 17,1 36,0', 36], m: ['0,0 8,2 15,17 22,15 15,1 12,-13 20,-16 21,-3 34,0', 34], f: ['0,0 8,1 13,20 | 13,20 21,16 22,5 14,-1 9,5 13,14', 32] },
    waw: { s: ['5,9 14,8 18,16 10,24 3,17 4,3 14,-11 32,-18', 33], f: ['0,0 10,1 20,9 18,20 11,24 5,16 7,2 17,-11 35,-18', 36] },
    hamza: { s: ['14,17 6,20 4,12 13,9 | 13,9 1,3', 20] }
  };
  // letter: [shape, dots, dots above (a) or below (b)]
  var A = { 'ا': ['alef'], 'آ': ['alef', 'madda'], 'أ': ['alef', 'hm'], 'إ': ['alef'], 'ب': ['beh', 1, 'b'], 'پ': ['beh', 3, 'b'], 'ت': ['beh', 2, 'a'], 'ث': ['beh', 3, 'a'], 'ن': ['noon', 1, 'a'], 'ی': ['yeh'], 'ي': ['yeh'], 'ئ': ['yeh', 'hm'], 'ج': ['jeem', 1, 'b'], 'چ': ['jeem', 3, 'b'], 'ح': ['jeem'], 'خ': ['jeem', 1, 'a'],
    'د': ['dal'], 'ذ': ['dal', 1, 'a'], 'ر': ['reh'], 'ز': ['reh', 1, 'a'], 'ژ': ['reh', 3, 'a'], 'س': ['seen'], 'ش': ['seen', 3, 'a'], 'ص': ['sad'], 'ض': ['sad', 1, 'a'], 'ط': ['tah'], 'ظ': ['tah', 1, 'a'], 'ع': ['ain'], 'غ': ['ain', 1, 'a'], 'ف': ['feh', 1, 'a'], 'ق': ['qaf', 2, 'a'], 'ک': ['kaf'], 'ك': ['kaf'], 'گ': ['kaf', 'bar'], 'ل': ['lam'], 'م': ['meem'], 'ه': ['heh'], 'ۀ': ['heh', 'hm'], 'ة': ['heh', 2, 'a'], 'و': ['waw'], 'ؤ': ['waw', 'hm'], 'ء': ['hamza'] };
  var STOP = 'اآأإدذرزژوؤء';                                            // these never join to the next letter
  // where the dots sit: [x, height] per shape and form
  var D = { beh: { s: [33, 24, -20], i: [5, 38, -17], m: [10, 36, -17], f: [38, 24, -21] }, noon: { s: [23, 14], i: [5, 38], m: [10, 36], f: [30, 12] }, yeh: { i: [6, 0, -17], m: [11, 0, -17] }, jeem: { s: [16, 42, -12], i: [15, 42, -17], m: [22, 40, -17], f: [22, 40, -14] }, dal: { s: [9, 46], f: [12, 44] }, reh: { s: [5, 32], f: [9, 24] },
    seen: { s: [12, 36], i: [12, 37], m: [20, 36], f: [19, 36] }, sad: { s: [18, 36], i: [18, 36], m: [27, 36], f: [27, 36] }, tah: { s: [38, 34], i: [38, 34], m: [41, 34], f: [41, 34] }, ain: { s: [12, 44], i: [13, 44], m: [13, 38], f: [13, 38] }, feh: { s: [8, 44], i: [8, 44], m: [13, 42], f: [13, 42] }, qaf: { s: [8, 44], f: [13, 42] }, heh: { s: [10, 42], f: [16, 38] } };
  // English and digits: x to the right. [points, width]
  var E = {
    a: ['24,24 14,30 4,20 5,5 14,0 23,10 25,27 | 25,27 24,8 29,0', 32], b: ['5,64 4,32 5,2 | 5,2 6,20 16,28 26,18 21,2 11,-1 5,5', 32], c: ['24,24 14,30 4,18 7,3 17,-1 26,6', 29], d: ['24,22 14,29 4,18 7,2 17,0 25,14 26,64 | 26,64 26,20 30,0', 34], e: ['5,14 16,16 25,22 17,30 6,22 5,6 15,-1 27,6', 31], f: ['26,58 18,64 12,52 12,20 11,-1 / 3,30 22,31', 25], g: ['24,24 14,30 4,20 8,4 18,3 25,18 25,27 | 25,27 25,0 20,-19 5,-17', 32],
    h: ['5,64 5,32 4,0 | 4,0 8,20 18,29 25,20 25,0', 31], i: ['5,28 5,10 8,0 / 5,42 6,44', 13], j: ['11,28 11,0 5,-18 -3,-15 / 11,42 12,44', 17], k: ['5,64 5,30 4,0 / 23,28 6,12 | 6,12 24,0', 28], l: ['5,64 5,20 9,0', 14], m: ['4,28 5,14 4,0 | 4,0 9,22 17,29 21,18 20,0 | 20,0 25,22 34,29 38,18 39,0', 45], n: ['4,28 5,14 4,0 | 4,0 9,20 18,29 25,19 25,0', 31], o: ['16,30 5,22 5,5 16,-1 26,9 24,24 14,30', 31], p: ['5,28 5,0 4,-22 | 4,-22 6,16 16,30 26,20 20,2 6,3', 31], q: ['24,24 14,30 4,18 8,2 18,2 25,18 | 25,28 25,-10 29,-22', 33],
    r: ['4,28 5,12 4,0 | 4,0 8,20 16,29 23,26', 25], s: ['22,25 13,30 6,23 14,15 22,8 14,-1 3,4', 27], t: ['11,48 10,14 14,0 23,3 / 2,30 21,31', 25], u: ['4,28 4,8 12,-1 22,9 25,28 | 25,28 24,8 29,0', 32], v: ['3,28 8,12 13,0 | 13,0 20,16 25,29', 28], w: ['3,28 8,10 12,0 | 12,0 19,22 | 19,22 24,8 28,0 | 28,0 35,16 38,29', 42], x: ['3,28 14,14 25,0 / 25,29 13,13 3,0', 28], y: ['4,28 8,12 15,4 | 25,29 18,6 10,-14 1,-20', 29], z: ['4,27 24,28 | 24,28 4,1 | 4,1 26,1', 30],
    A: ['2,0 12,32 21,62 | 21,62 30,32 40,0 / 9,22 34,23', 44], B: ['6,62 6,30 5,0 / 5,61 24,62 32,50 22,35 8,33 | 8,33 28,30 37,16 26,1 5,0', 41], C: ['36,52 24,63 8,50 4,26 14,3 28,-1 39,9', 43], D: ['6,62 6,30 5,0 / 4,61 26,58 40,34 30,6 5,0', 46], E: ['32,61 6,61 | 6,61 6,30 5,1 | 5,1 34,1 / 6,32 27,33', 37], F: ['35,62 20,60 6,61 | 6,61 7,30 5,-1 / 7,33 28,34', 36], G: ['37,52 24,63 8,50 4,26 14,3 30,1 38,22 | 38,22 25,23', 44], H: ['6,62 5,0 / 36,62 36,0 / 6,32 36,33', 43], I: ['14,61 13,1 / 4,61 25,62 / 3,1 24,0', 28], J: ['24,62 24,14 14,-1 3,9', 31], K: ['6,62 5,0 / 34,61 8,28 | 8,28 36,0', 39], L: ['6,62 5,2 | 5,2 32,1', 35], M: ['4,0 8,61 | 8,61 24,18 | 24,18 42,62 | 42,62 45,0', 50], N: ['5,0 7,61 | 7,61 34,2 | 34,2 36,63', 42], O: ['24,63 7,50 4,24 16,1 34,4 43,30 36,56 20,63', 48],
    P: ['6,62 6,30 5,0 / 5,61 26,62 34,48 24,32 7,30', 38], Q: ['24,63 7,50 4,24 16,1 34,4 43,30 36,56 20,63 / 28,14 44,-4', 49], R: ['6,62 6,30 5,0 / 5,61 26,62 33,48 22,33 7,31 | 7,31 22,18 36,0', 40], S: ['33,54 20,63 8,51 18,35 33,22 26,3 12,-1 3,9', 38], T: ['2,60 38,62 / 20,61 19,0', 40], U: ['6,62 5,18 18,-1 34,14 36,62', 42], V: ['2,62 12,28 20,0 | 20,0 30,32 39,63', 42], W: ['3,62 14,1 | 14,1 26,44 | 26,44 36,1 | 36,1 50,63', 54], X: ['4,62 34,0 / 35,62 3,0', 39], Y: ['3,62 19,32 | 36,63 19,32 17,0', 39], Z: ['4,60 35,62 | 35,62 4,1 | 4,1 37,1', 41],
    0: ['17,60 5,46 5,16 16,0 29,14 29,46 16,60', 34], 1: ['5,48 15,60 | 15,60 15,0', 24], 2: ['5,46 15,60 28,48 18,24 4,1 | 4,1 32,1', 36], 3: ['5,52 17,60 28,48 14,33 | 14,33 30,24 24,3 4,4', 35], 4: ['22,60 4,20 | 4,20 33,21 / 24,38 23,0', 37], 5: ['28,60 9,59 | 9,59 7,35 | 7,35 24,37 30,18 18,0 4,6', 35], 6: ['26,58 11,42 5,16 16,0 28,12 20,28 6,18', 34], 7: ['4,58 30,60 | 30,60 12,0', 34], 8: ['26,50 15,60 7,48 26,18 16,0 5,12 26,48', 33], 9: ['27,46 15,59 5,46 14,32 27,46 | 27,46 23,0', 33],
    '۰': ['11,24 7,18 13,14 17,20 11,24', 24], '۱': ['6,56 13,46 14,2', 22], '۲': ['5,56 11,2 / 6,54 13,40 27,46 28,58', 33], '۳': ['4,56 10,2 / 5,54 11,42 17,46 19,57 | 19,57 23,43 32,46 33,58', 38], '۴': ['29,54 17,58 11,46 27,40 / 5,56 11,28 13,2', 34], '۵': ['17,56 6,30 5,10 15,8 | 17,56 29,30 30,10 21,6 16,16', 36], '۶': ['26,56 9,54 8,40 27,38 | 27,38 14,20 7,2', 33], '۷': ['4,58 14,30 18,2 | 18,2 24,34 33,58', 37], '۸': ['4,2 14,34 18,56 | 18,56 24,26 33,2', 37], '۹': ['27,40 14,36 7,48 17,58 26,48 | 26,48 28,24 30,2', 34],
    '∫': ['30,66 22,70 17,56 14,4 8,-10 0,-6', 32], '±': ['4,34 30,35 / 17,48 17,21 / 5,8 29,9', 35], '&': ['34,0 12,34 11,54 20,62 27,52 22,40 8,24 6,8 16,-1 28,6 36,24', 40], '✓': ['4,24 13,4 | 13,4 36,48', 40], 'π': ['3,26 30,29 / 11,27 9,10 5,0 / 23,28 22,8 28,0', 33], 'θ': ['17,60 7,44 7,14 17,0 27,14 27,44 17,60 / 7,31 27,31', 34], 'λ': ['5,60 14,52 28,0 / 17,34 4,0', 32], 'α': ['30,28 18,4 8,0 4,14 12,28 20,22 32,0', 35], 'β': ['5,-18 6,40 15,60 25,48 13,33 | 13,33 28,22 22,1 7,4', 32], 'μ': ['5,28 4,-18 / 5,10 14,0 24,10 25,28 | 25,28 25,6 30,0', 33], 'ρ': ['4,-18 7,18 17,30 27,16 18,0 7,6', 31], 'ω': ['8,28 4,8 12,0 18,14 24,0 33,10 28,28', 37], 'Ω': ['3,1 14,2 6,24 10,50 24,60 38,50 42,24 34,2 45,1', 48], 'σ': ['32,29 14,28 5,14 14,0 25,12 16,28', 35], 'φ': ['16,30 5,14 17,0 30,14 17,29 / 18,48 16,-18', 34], 'δ': ['26,56 12,54 24,30 26,10 15,0 5,12 14,30 23,28', 31], 'γ': ['3,28 12,20 15,-16 | 15,-16 12,-4 27,29', 30], '∠': ['30,44 4,2 | 4,2 34,2', 38], '⇌': ['5,33 57,34 | 57,34 43,49 / 57,17 5,16 | 5,16 19,1', 63], '′': ['8,62 5,48', 12], '⁺': ['3,54 17,55 / 10,62 10,46', 20], '⁻': ['3,54 17,55', 20], '∴': ['5,8 6,10 / 25,8 26,10 / 15,26 16,28', 32], '∈': ['28,42 8,38 4,24 9,10 29,6 / 5,24 26,25', 33], '∪': ['5,46 6,12 18,0 30,12 31,46', 36], '∩': ['5,0 6,34 18,46 30,34 31,0', 36], '{': ['18,66 10,58 11,38 4,29 11,20 10,0 18,-8', 22], '}': ['4,66 12,58 11,38 18,29 11,20 12,0 4,-8', 22], '"': ['6,62 5,50 / 14,62 13,50', 19], '\'': ['6,62 5,50', 12], ';': ['8,28 9,29 / 8,4 4,-8', 14],
    '+': ['4,24 30,25 / 17,38 17,11', 35], '-': ['5,24 28,25', 33], '=': ['4,31 30,32 / 4,18 30,19', 35], '×': ['6,36 26,13 / 27,36 6,13', 33], '÷': ['4,24 30,25 / 17,38 18,39 / 17,10 18,11', 35], '/': ['3,-6 24,64', 27], '<': ['28,42 5,25 | 5,25 28,8', 33], '>': ['5,42 28,25 | 28,25 5,8', 33], '≈': ['4,31 12,37 21,30 30,35 / 4,18 12,24 21,17 30,22', 35], '≤': ['28,46 5,30 | 5,30 28,15 / 5,6 28,6', 33], '≥': ['5,46 28,30 | 28,30 5,15 / 5,6 28,6', 33], '≠': ['4,31 30,32 / 4,18 30,19 / 24,44 10,6', 35],
    '∮': ['30,66 22,70 17,56 14,4 8,-10 0,-6 / 16,45 29,31 16,16 2,30 16,45', 42], 'ε': ['26,29 14,35 6,27 15,19 | 15,19 4,10 14,0 27,6', 31], '∂': ['10,52 20,60 29,44 26,12 15,0 6,12 14,28 28,20', 34], 'η': ['5,30 9,26 9,2 | 9,18 20,33 26,22 24,-16', 32], 'τ': ['4,30 28,32 / 16,31 14,6 22,1', 30], 'Φ': ['22,66 21,-4 / 22,50 6,42 6,18 22,10 38,18 38,42 22,50', 44], '∝': ['38,36 24,14 12,12 6,24 13,36 24,34 38,12', 42], '⊥': ['20,46 20,3 / 3,3 38,4', 40], '↑': ['14,0 14,58 / 4,44 14,60 | 14,60 25,44', 30], '↓': ['14,60 14,2 / 4,16 14,0 | 14,0 25,16', 30], 'κ': ['7,32 6,1 / 26,33 8,16 | 8,16 28,0', 32], 'χ': ['5,32 27,-14 / 27,33 5,-14', 32], 'ψ': ['5,34 8,12 20,6 32,12 34,34 / 21,50 18,-16', 40],
    '→': ['3,24 50,25 / 38,36 51,25 | 51,25 38,13', 56], '←': ['53,24 5,25 / 18,36 4,25 | 4,25 18,13', 56], '↔': ['8,24 50,25 / 38,36 51,25 | 51,25 38,13 / 18,36 5,25 | 5,25 18,13', 56], '(': ['16,66 5,36 15,-8', 20], ')': ['4,66 15,36 5,-8', 20], '[': ['16,66 6,66 | 6,66 6,-6 | 6,-6 16,-6', 20], ']': ['4,66 14,66 | 14,66 14,-6 | 14,-6 4,-6', 20], '.': ['5,1 6,3', 12], ',': ['8,4 4,-8', 13], '٫': ['11,8 4,-8', 15], '٬': ['8,60 4,50', 13], ':': ['6,3 7,5 / 6,26 7,28', 14], '!': ['7,62 6,18 / 6,1 7,3', 14], '?': ['4,50 14,62 27,50 16,32 15,16 / 15,1 16,3', 31], "'": ['6,64 4,50', 11], '°': ['9,62 4,55 9,49 14,55 9,62', 18], '|': ['6,66 6,-8', 12], '%': ['28,62 4,0 / 8,60 4,52 10,47 13,55 8,60 / 25,14 20,7 26,1 30,9 25,14', 34], '٪': ['28,60 6,2 / 8,54 9,56 / 24,8 25,10', 34], '*': ['5,34 21,20 / 21,34 5,20 / 13,38 13,16', 27], '^': ['5,44 14,58 | 14,58 23,44', 28], '_': ['2,-4 30,-4', 32], '²': ['3,68 9,76 16,68 3,52 | 3,52 18,52', 20], '³': ['3,72 10,77 15,70 9,65 | 9,65 16,59 10,51 3,54', 20], '√': ['2,22 8,26 14,0 | 14,0 26,66', 28], 'Σ': ['30,60 5,60 | 5,60 20,31 | 20,31 4,1 | 4,1 32,1', 36], 'Δ': ['18,60 3,1 | 3,1 34,1 | 34,1 18,60', 38], '∞': ['20,24 8,36 4,22 14,14 28,34 38,24 28,14 20,24', 42]
  };
  // punctuation inside a Dari line, x to the left
  var F = { '؟': ['4,50 14,62 26,50 15,32 14,16 / 14,1 15,3', 30], '،': ['11,0 7,1 6,7 2,14', 16], '؛': ['11,14 7,15 6,21 2,28 / 8,0 9,2', 16], '(': ['16,66 5,36 15,-8', 20], ')': ['4,66 15,36 5,-8', 20], '«': ['14,30 4,18 | 4,18 14,6 / 24,30 14,18 | 14,18 24,6', 28], '»': ['4,30 14,18 | 14,18 4,6 / 14,30 24,18 | 24,18 14,6', 28], '–': ['4,22 28,22', 32], '…': ['4,1 5,3 / 13,1 14,3 / 22,1 23,3', 28], '•': ['8,20 9,22', 18] };
  // small numbers: below as in H₂O (0-9), above as in m³ (۰-۹)
  '0123456789'.split('').forEach(function (c, i) { [['₀₁₂₃₄₅₆₇₈₉'[i], c, -13], ['⁰¹²³⁴⁵⁶⁷⁸⁹'[i], '۰۱۲۳۴۵۶۷۸۹'[i], 38]].forEach(function (q) { var g = E[q[1]]; if (g) E[q[0]] = [g[0].replace(/(-?[\d.]+),(-?[\d.]+)/g, function (_, x, y) { return Math.round(x * 5.4) / 10 + ',' + (Math.round(y * 5.4) / 10 + q[2]); }), g[1] * .54 + 3]; }); });
  var GAP = 27, memo = {};
  function got(key, s) { return memo[key] || (memo[key] = P(s)); }

  // one Dari word -> {w, strokes: [[runs]], dots: [...]} in units
  function word(s) {
    var cs = [], i, x = 0, out = [], cur = null, dots = [], ends = [], from = 0;
    s = s.replace(/[\u064b-\u0652]/g, '');
    for (i = 0; i < s.length; i++) { if (s[i] === '\u0654') { if (cs.length) cs[cs.length - 1].hm = true; } else if (s[i] === '\u200c') { if (cs.length) cs[cs.length - 1].cut = true; } else if (A[s[i]] || F[s[i]]) cs.push({ c: s[i] }); }
    cs.forEach(function (g, k) {
      if (!A[g.c]) { cur = null; got(g.c + 'f', F[g.c][0]).forEach(function (st) { out.push(move(st, x)); }); x += F[g.c][1]; return; }
      var a = A[g.c], pv = cs[k - 1], nx = cs[k + 1], jr = pv && A[pv.c] && !pv.cut && STOP.indexOf(pv.c) < 0 && g.c !== 'ء', jl = nx && A[nx.c] && !g.cut && STOP.indexOf(g.c) < 0 && nx.c !== 'ء', form = jr ? (jl ? 'm' : 'f') : jl ? 'i' : 's', sh = a[0];
      if (sh === 'noon' && jl || sh === 'yeh' && jl) sh = 'beh'; if (sh === 'qaf' && jl) sh = 'feh';
      var d = L[sh][form] || L[sh].s, st = got(sh + form, d[0]);
      if (!jr && k && pv && !(pv.cut)) x += 5; else if (pv && pv.cut) x += 9;
      var first = move(st[0], x);
      if (jr && cur) { var last = cur[cur.length - 1]; cur[cur.length - 1] = last.concat(first[0].slice(1)); for (var q = 1; q < first.length; q++) cur.push(first[q]); } else { cur = first; out.push(cur); }
      for (var e = 1; e < st.length; e++) dots.push(move(st[e], x));
      var base = a[0] === 'yeh' && jl ? D.yeh[form] : (D[a[0]] || {})[form] || [L[sh][form] ? 9 : 9, 40];
      if (a[0] === 'yeh' && jl && a[1] !== 'hm') dots.push(dot(2, x + base[0], base[2]));
      if (typeof a[1] === 'number') dots.push(dot(a[1], x + base[0], a[2] === 'a' ? base[1] : base[2], a[2] === 'b'));
      if (a[1] === 'bar') dots.push(move(got('bar' + form, form === 's' || form === 'i' ? '3,74 16,67 29,57' : '-1,71 11,65 26,55')[0], x));
      if (a[1] === 'madda') dots.push(move(got('md', '-6,76 0,81 6,76 13,80')[0], x)); if (a[1] === 'hm' || g.hm) dots.push(move(got('hm', '12,44 6,47 4,41 11,39 | 11,39 1,34')[0], x + (sh === 'alef' ? -4 : 5)).map(function (r) { return sh === 'alef' ? r.map(function (p) { return [p[0], p[1] + 36]; }) : r; }));
      x += d[1]; if (!jl) { cur = null; ends.push([from, x]); from = x; }
    });
    var all = out.concat(dots); if (ends.length) all = all.map(function (st) { return st.map(function (r) { return r.map(function (p) { var e = ends.filter(function (q) { return p[0] <= q[1] + 1; })[0] || ends[ends.length - 1], len = e[1] - e[0]; return [p[0], p[1] + Math.min(17, len * .13) * KB.clamp((e[1] - 26 - p[0]) / Math.max(30, len - 26), 0, 1)]; }); }); });
    return { w: x, strokes: all };
  }
  function dot(n, x, y, low) { return n === 1 ? [[[x - 1.5, y + 1.5], [x + 1, y - 1.5]]] : n === 2 ? [[[x - 8, y + 2], [x, y + .5], [x + 8, y - 2]]] : low ? [[[x - 8, y + 4], [x, y - 7]], [[x, y - 7], [x + 8, y + 3]]] : [[[x - 8, y - 3], [x, y + 7]], [[x, y + 7], [x + 8, y - 4]]]; }
  function move(st, x) { return st.map(function (r) { return r.map(function (p) { return [p[0] + x, p[1]]; }); }); }
  function latin(s) { var x = 0, out = []; for (var i = 0; i < s.length; i++) { var c = s[i], g = E[c]; if (c === ' ' || c === '\u00a0') { x += GAP * .85; continue; } if (!g) { if (c === '−' || c === '–') g = E['-']; else if (c === '؟') g = E['?']; else if (c === '·') g = E['.']; else if (c.trim() && c !== '\u200c') { (KB.handMissing = KB.handMissing || {})[c] = s; continue; } else continue; c = c === '؟' ? '?' : '-'; } got('e' + c, g[0]).forEach(function (st) { out.push(move(st, x)); }); x += g[1] + 2; } return { w: x, strokes: out }; }
  // a whole line; pieces of maths and English keep their own left-to-right order (MathDir). -> {w, strokes} with x from the left, all in units
  function lay(s, rtl) {
    if (!rtl) return latin(s);
    var x = 0, parts = [], runs = (global.MathDir ? global.MathDir.runs(s) : [{ t: s }]);
    runs = runs.reduce(function (all, r) { var m = r.math && /^(\)*)(.*?)([(.:!]*)$/.exec(r.t.trim()); if (m && (m[1] || m[3])) { if (m[1]) all.push({ t: m[1] }); all.push({ t: m[2], math: true }); if (m[3]) all.push({ t: (m[3][0] === '(' ? ' ' : '') + m[3] }); } else all.push(r); return all; }, []);
    // a Dari word or an arrow inside a piece of maths belongs to the line, not to the formula: «x = قیمت یک کتاب», «+۸ ← −۸»
    runs = runs.reduce(function (all, r, i) {
      if (!r.math) { all.push(r); return all; }
      r.t.replace(/[\u200e\u200f]/g, '').split(/(\s*[←→]\s*|\s*[\u0621-\u065f\u066e-\u06ef\u06fa-\u06ff][\u0621-\u065f\u066e-\u06ef\u06fa-\u06ff\u200c ]*)/).forEach(function (t, k, P) {
        if (!t) return; if (k % 2) { all.push({ t: t }); return; }
        var more = k + 1 < P.length || i + 1 < runs.length, m = /^(.*?[=≈<>])\s*$/.exec(t), nx = P[k + 1] || (runs[i + 1] || {}).t || ''; if (m && m[1].trim().length > 1 && /^\s*[؟?]/.test(nx) && !/^\s*[؟?]\s*[\u0621-\u064a\u067e-\u06cc]/.test(P.slice(k + 1).join('') + runs.slice(i + 1).map(function (q) { return q.t; }).join(''))) { all.push({ t: m[1].trim() + ' ?', math: true }); if (P[k + 1]) P[k + 1] = nx.replace(/^\s*[؟?]/, ''); else runs[i + 1] = { t: nx.replace(/^\s*[؟?]/, ''), math: runs[i + 1].math }; return; }
        var u = /^\s*[\u0621-\u064a\u067e-\u06cc]/.test(nx) && /^(.*?)(\s*[=≈]\s*)([−-]?[0-9۰-۹٫.]+|[؟?])\s*$/.exec(t); if (u && u[1].trim() && !/[=≈]/.test(u[1])) { all.push({ t: u[1].trim(), math: true }, { t: u[2] }, { t: u[3], math: true }); return; }      // «۲ m³ = ۲۰۰ لیتر»: the unit stays beside its number
        m = more && /^(.*?)(\s*[=≈<>×]\s*)$/.exec(t); if (m) { if (m[1].trim()) all.push({ t: m[1].trim(), math: true }); all.push({ t: m[2] }); return; }
        m = k + all.length && /^(\s*[=≈<>×]\s*)(.*)$/.exec(t); if (m) { all.push({ t: m[1] }); t = m[2]; } if (t.trim()) all.push({ t: t.trim(), math: true });
      }); return all;
    }, []);
    runs.forEach(function (r) {
      r.t.split(/( )/).reduce(function (all, t) { if (r.math) { if (!all.length) all.push(r.t.replace(/[\u200e\u200f]/g, '')); } else if (t) all.push(t); return all; }, []).forEach(function (t) {
        if (t === ' ') { x += GAP; return; }
        if (r.math) { var m = latin(t); parts.push({ x: x, w: m.w, st: m.strokes, ltr: true }); x += m.w; return; }
        t.replace(/[\u200e\u200f]/g, '').split(/([0-9۰-۹⁰¹²³⁴-⁹⁺⁻₀-₉٫.,:!+=×÷<>≈←→↔%٪\/A-Za-z-]+)/).reduce(function (o, q) { var m = /^(.*[^.:!])([.:!]+)$/.exec(q || ''); if (m && !A[q[0]]) o.push(m[1], m[2]); else o.push(q); return o; }, []).forEach(function (q) { if (!q) return; if (A[q[0]] || F[q[0]] || q[0] === '\u200c') { var g = word(q); parts.push({ x: x, w: g.w, st: g.strokes, word: q.replace(/[\u064b-\u0655]/g, '') }); x += g.w; } else { var n = latin(q); parts.push({ x: x, w: n.w, st: n.strokes, ltr: true }); x += n.w; } });
      });
    });
    var out = []; parts.forEach(function (p) { p.st.forEach(function (st) { var o = out[out.push(st.map(function (r) { return r.map(function (q) { return [p.ltr ? x - p.x - p.w + q[0] : x - p.x - q[0], q[1]]; }); })) - 1]; o.word = p.word; }); }); return { w: x, strokes: out };
  }
  var RT = 1.0, LT = .86, widths = {};
  KB.handWidth = function (s, size) { s = String(s); var r = KB.RTL_RE.test(s), k = (r ? 1 : 0) + s; if (widths[k] == null) widths[k] = lay(s, r).w; return widths[k] * size * (r ? RT : LT) / 100; };

  function curve(p) {                                                    // a soft line through the points
    if (p.length < 3) return p; var o = [p[0]];
    for (var i = 0; i + 1 < p.length; i++) { var a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)], n = Math.max(3, Math.min(9, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 2.4))); for (var k = 1; k <= n; k++) { var t = k / n, t2 = t * t, t3 = t2 * t; o.push([0, 1].map(function (m) { return .5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t2 + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t3); })); } }
    return o;
  }
  // text -> strokes on the board. Every time a little different: letters wander, the line rises and falls, nothing is written twice the same
  function ink(s, rtl, x, base, size, seed, out) {
    var l = lay(s, rtl), k = size * (rtl ? RT : LT) / 100, r = KB.rng(seed), up = KB.noise(seed + 1), lean = (rtl ? .05 : .24) + (r() - .5) * .03, j = rtl ? .9 : .8;
    l.strokes.forEach(function (st) {
      var tilt = (r() - .5) * .03, big = 1 + (r() - .5) * .05, c = st[0][0], pts = [];
      st.forEach(function (run) { var q = run.map(function (p, i) { var e = i === 0 || i === run.length - 1 ? .5 : 1, X = c[0] + (p[0] - c[0]) * big + (r() - .5) * 2 * j * e, Y = (p[1] + (p[0] - c[0]) * tilt) * big + (r() - .5) * 2 * j * e; return [x + (X + Y * lean) * k, base - (Y + up(X / 190) * 3.5) * k]; }); if (pts.length) q[0] = pts[pts.length - 1]; curve(q).forEach(function (p, i) { if (i || !pts.length) pts.push(p); }); });
      if (pts.length === 1) pts.push([pts[0][0] + .6, pts[0][1] + .6]); pts.rtl = rtl; pts.size = size; pts.word = st.word; out.push(pts);
    });
  }
  function strokesOf(it) {
    if (it._h) return it._h; var S = [], seed = KB.hash((it.lines ? it.lines[0].s : 'm') + Math.round(it.size) + Math.round(it.lines ? it.lines[0].y : it.x)), w = Math.max(2.3, it.size * (it.weight >= 800 ? .082 : .064));
    if (it.mode === 'text') it.lines.forEach(function (l, i) { if (l.s) ink(l.s, l.rtl, l.x, l.y + it.lh * .66, it.size, seed + i * 7, S); });
    else it.lay.ops.forEach(function (o, i) { if (o.k === 't') { var s0 = S.length; ink(o.s, false, it.x + o.x, it.y + o.y, o.size, seed + i * 7, S); if (it.tint && it.tint[o.s]) for (; s0 < S.length; s0++) S[s0].col = it.tint[o.s]; } else { var q = o.pts.map(function (p) { return [it.x + p[0], it.y + p[1]]; }); q.rule = true; q.size = it.size; S.push(q); } });
    if (it.words) S.forEach(function (p) { var w = p.word && p.word.replace(/[؟?!.،:«»()]/g, ''), c = w && KB.own(it.words, w) && it.words[w]; if (c) p.col = KB.color(c); });
    if (it.rot && it.rot[0]) { var rc = Math.cos(it.rot[0]), rs = Math.sin(it.rot[0]), rx = it.rot[1], ry = it.rot[2]; S = S.map(function (p) { var o = p.map(function (q) { return [rx + (q[0] - rx) * rc - (q[1] - ry) * rs, ry + (q[0] - rx) * rs + (q[1] - ry) * rc]; }); o.rtl = p.rtl; o.size = p.size; o.rule = p.rule; o.col = p.col; return o; }); }
    var at = 0, last = null, H = [];
    S.forEach(function (p) { if (last) at += Math.min(it.size * .5, Math.hypot(p[0][0] - last[0], p[0][1] - last[1]) * .35); var from = at; for (var i = 1; i < p.length; i++) at += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); H.push({ p: p, from: from, to: at }); last = p[p.length - 1]; });
    return (it._h = { s: H, len: at || 1, w: w });
  }
  /* The brush: broad where the hand draws across (Dari) or pulls down (English), fine where it turns or goes up; it comes down softly and leaves
     in a thin tip. -> points a pixel or two apart, each with its width */
  function brush(q, heavy) {
    var p = q.p, z = p.size || 34, pl = KB.poly(p), L = pl.len, n = Math.max(3, Math.ceil(L / 1.4)), pts = [], w = [], i, k, a, b, y = z > 36 ? 36 * Math.pow(z / 36, .6) : z, top = y * (heavy ? .112 : p.rtl ? .1 : .088), low = y * (heavy ? .05 : .036), nz = KB.noise((p[0][0] * 7 + p[0][1] * 13) | 0);
    for (i = 0; i <= n; i++) pts.push(KB.pointAt(pl, L * i / n));
    for (i = 0; i <= n; i++) {
      a = pts[Math.max(0, i - 1)]; b = pts[Math.min(n, i + 1)]; var t = Math.atan2(b[1] - a[1], b[0] - a[0]), f = p.rule ? .45 : p.rtl ? Math.pow(Math.abs(Math.sin(t + 1.08)), 1.3) : .5 + .5 * Math.sin(t + .25);
      w.push((low + (top - low) * f) * (1 + .1 * nz(L * i / n / z * 2)));
    }
    var m = Math.max(1, Math.round(z * .09 / (L / n))), out = [];
    for (i = 0; i <= n; i++) {
      var s = 0, c = 0; for (k = Math.max(0, i - m); k <= Math.min(n, i + m); k++) { s += w[k]; c++; }
      var d = L * i / n, e = L - d, tip = L < z * .3 ? 1 : Math.min(1, .62 + d / z * 3.2) * Math.min(1, .2 + Math.sqrt(e / (z * .34)) * .8);
      out.push(L < z * .3 ? top * (1.12 - .5 * d / L) : Math.max(.9, s / c * tip));
    }
    return { pts: pts, w: out, len: L, step: L / n };
  }
  KB.handStrokes = strokesOf;
  var B = KB.Board.prototype;
  // the ink appears exactly where the pen is
  B.revealSprite = function (ctx, it, st, p) {
    var h = strokesOf(it), L = p * h.len, S = this.S, pen = null; ctx.save(); this.setLogical(ctx); ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = it.color; ctx.globalAlpha = 1; ctx.lineWidth = h.w;
    if (!st.h) st.h = { i: 0, d: 0 };
    while (st.h.i < h.s.length) {
      var q = h.s[st.h.i]; if (q.from > L && p < 1) { var a = st.h.i ? h.s[st.h.i - 1].p : q.p, u = a[a.length - 1], v = q.p[0], f0 = st.h.i ? h.s[st.h.i - 1].to : 0, f = KB.clamp((L - f0) / Math.max(.01, q.from - f0), 0, 1); pen = [u[0] + (v[0] - u[0]) * f, u[1] + (v[1] - u[1]) * f]; pen.up = Math.sin(f * Math.PI) * .7; pen.col = q.p.col || it.color; break; }
      var pl = q.b || (q.b = brush(q, it.weight >= 800)), to = p >= 1 ? pl.len : Math.min(pl.len, L - q.from), end = Math.min(pl.pts.length - 1, Math.floor(to / pl.step + 1e-6));
      for (var i = Math.max(1, st.h.d); i <= end; i++) { ctx.strokeStyle = q.p.col || it.color; ctx.lineWidth = pl.w[i]; ctx.beginPath(); ctx.moveTo(pl.pts[i - 1][0], pl.pts[i - 1][1]); ctx.lineTo(pl.pts[i][0], pl.pts[i][1]); ctx.stroke(); }
      st.h.d = Math.max(1, end + 1); var at_ = pl.pts[Math.max(0, end)]; pen = [at_[0], at_[1]]; pen.n = st.h.i; pen.col = q.p.col || it.color;
      if (to < pl.len) break; st.h.i++; st.h.d = 0;
    }
    ctx.restore(); return p < 1 ? pen : null;
  };
  B.raster = function () { return null; }; B.trace = function () { return null; };
  B.pattern = function (ctx, hex) { return hex; };                       // solid ink, no grain
})(window);
