// Does every prepared piece fit on the green board? Builds the real page model of every piece without a browser and looks for things that
// did not find a place, stand outside the page, or lie over something else.   python tests/board_fit.py   runs this file.
import fs from 'node:fs'; import vm from 'node:vm';
const root = new URL('../static/', import.meta.url), any = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'length' ? 0 : any(), apply: () => any(), set: () => true });
const w = { document: any(), performance, console, setTimeout, clearTimeout, requestAnimationFrame() {}, devicePixelRatio: 1, addEventListener() {}, navigator: {}, matchMedia: () => ({ matches: false, addEventListener() {} }) }; w.window = w; const cx = vm.createContext(w);
for (const f of ['main', 'board_core', 'board_math', 'board_art', 'board_model', 'board', 'board_pics', 'board_people', 'board_things', 'board_studio', 'board_sketch', 'board_hand', 'board_space', 'board_motion', 'board_chalk', 'board_view']) { try { vm.runInContext(fs.readFileSync(new URL(f + '.js', root), 'utf8'), cx, { filename: f }); } catch (e) { if (f !== 'main') throw e; } }
let aim = new Set(); const KB = w.KB, U = JSON.parse(fs.readFileSync(0, 'utf8')), only = process.argv[2]; let fails = 0, words = 0, slow = 0;
const drawn = KB.onDrawn; let bad = [], uid = '', on = new Set();
KB.onDrawn = (h, r) => {
  const before = h.space ? { ...h.space.by } : {}; drawn(h, r); const el = r.el || r.anim, mine = new Set(h.space.by[el.id]); if (el.kind === 'mark') return;
  if (el.kind === 'text') words++;
  const pic = k => k.kind === 'art' || k.kind === 'anim' || k.kind === 'path' && k.solid; if (pic(el)) for (const id in before) { const o = h.ids[id]; if (!o || !pic(o) || o.gone) continue; const [a, b] = [el.bbox, o.bbox], u = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]), v = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]); if (u > 8 && v > 8 && u * v > .08 * Math.min(a[2] * a[3], b[2] * b[3]) && !on.has(el.id) && !on.has(id)) bad.push([uid, el.id, 'the drawing ' + id, Math.round(100 * u * v / Math.min(a[2] * a[3], b[2] * b[3])) + '%']); }
  for (const id in before) { const o = h.ids[id]; if (!o || o.kind === 'mark') continue; const line = o.kind === 'line' || el.kind === 'line'; const n = before[id].filter(c => mine.has(c)).length, t = k => k.kind === 'text' || k.kind === 'math' || k.kind === 'table'; if (aim.has(id)) continue; if ((t(el) && n > (line ? 14 : 1) || t(o) && n > 2) && !bad.some(b => b[1] === el.id && b[2] === id)) bad.push([uid, el.id, id, n]); }
};
for (uid of Object.keys(U)) {
  if (only && uid !== only) continue; bad = []; on = new Set(U[uid].flatMap(b => b.do.filter(o => o.on).map(o => o.id))); aim = new Set(U[uid].flatMap(b => b.do.flatMap(o => [o.near, o.a, o.b].filter(x => String(x).includes('~')).map(x => x.split('~')[0])))); const t0 = performance.now(), scenes = U[uid].map(b => ({ ...b, clear: false })), m = KB.buildModel({ v: 1, title: '', scenes }, { wide: true, H: 530, ts: .64, cw: 0, ch: 0 }), ms = performance.now() - t0; slow = Math.max(slow, ms);
  const why = [...bad.map(b => b.slice(1).join(' over ')), ...m.warnings.filter(x => !/^contained k/.test(x))]; if (why.length) { fails++; console.log('FAIL', uid, why.join(' | ')); }
}
if (KB.moved) console.log('moved to a free place:', KB.moved.join(', ')); if (KB.handMissing) for (const [c, s] of Object.entries(KB.handMissing)) { fails++; console.log('FAIL', 'the hand cannot write', JSON.stringify(c), 'in', s); }
console.log('pieces', Object.keys(U).length, 'words placed', words, 'slowest', Math.round(slow), 'ms'); console.log('FAILS', fails);
