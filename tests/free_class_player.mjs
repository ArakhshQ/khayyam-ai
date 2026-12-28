// The free class player (static/free_class.js) with the real board code against a running preview, without a browser:
//   FREE_CLASS=on python tests/serve.py     then     node tests/free_class_player.mjs
// The screen is a stand-in and every voice is a clock of a chosen length: this checks timing and interruptions, not the look.
import fs from 'node:fs'; import vm from 'node:vm';
const base = 'http://localhost:' + (process.env.PORT || 8765), root = new URL('../static/', import.meta.url);
let fails = 0; const chk = (n, ok, x) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', n, ok ? '' : JSON.stringify(x)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const jar = {}; const cook = r => { for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split(/=(.*)/s); jar[k] = v; } return r; };
let csrf = '';
const go = async (u, o = {}) => cook(await fetch(base + u, { redirect: 'manual', ...o, headers: { ...(o.headers || {}), Cookie: Object.entries(jar).map(e => e.join('=')).join('; '), 'X-CSRFToken': csrf, Referer: base + '/' } }));
const token = h => (h.match(/csrf-token" content="([^"]+)/) || [])[1] || '';
csrf = token(await (await go('/login')).text());
await go('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'a@t.t', password: 'password1' }) });
const html = await (await go('/free')).text(); csrf = token(html);
const cfg = JSON.parse(html.match(/window\.FREE = (\{.*?\});/)[1]); cfg.voice = true;

const ctx2d = () => new Proxy({ canvas: { width: 1200, height: 600 } }, { get: (t, k) => k in t ? t[k] : k === 'measureText' ? s => ({ width: String(s).length * 12, actualBoundingBoxAscent: 20, actualBoundingBoxDescent: 6 }) : /create.*Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) : k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === 'createPattern' ? () => ({ setTransform() {} }) : () => {}, set: (t, k, v) => (t[k] = v, true) });
const el = () => { const c = ctx2d(); return { style: {}, className: '', classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, dataset: {}, attrs: {}, value: '', textContent: '', hidden: false, clientWidth: 1200, clientHeight: 600, offsetWidth: 1200, offsetHeight: 600, width: 1200, height: 600, children: [], insertBefore() {}, appendChild(x) { this.children.push(x); x.parentNode = this; return x; }, removeChild() {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute() {}, addEventListener() {}, removeEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1200, height: 600, right: 1200, bottom: 600 }), getContext: () => (c.canvas = c.canvas || {}, c), querySelector: () => null, querySelectorAll: () => [] }; };
const els = {}, log = [], t0 = Date.now(), at = () => (Date.now() - t0) / 1000;
let secsOf = () => 2.4;
class Audio_ { constructor() { this.paused = true; } set src(v) { this._s = v; clearTimeout(this.t); this.duration = v.startsWith('voice:') ? secsOf(+v.slice(6)) : .01; if (v.startsWith('voice:')) setTimeout(() => this.onloadedmetadata && this.onloadedmetadata(), 5); } get src() { return this._s; }
  play() { this.paused = false; if (this._s.startsWith('voice:')) { const i = +this._s.slice(6); log.push(['start', i, at()]); this.t = setTimeout(() => { log.push(['end', i, at()]); this.onended && this.onended(); }, this.duration * 1000); } return Promise.resolve(); }
  pause() { clearTimeout(this.t); this.paused = true; } addEventListener() {} }
const w = { FREE: cfg, getComputedStyle: () => ({ getPropertyValue: () => "" }), console, performance, AbortController, TextDecoder, setTimeout, clearTimeout, setInterval, clearInterval, Promise, Audio: Audio_, devicePixelRatio: 1, innerWidth: 1200, innerHeight: 800, navigator: {}, location: { search: '' }, Image: function () { return el(); }, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), requestAnimationFrame: f => setTimeout(() => f(performance.now()), 16), cancelAnimationFrame: clearTimeout,
  URL: { createObjectURL: b => b.u }, document: { createElement: el, createTextNode: t => ({ textContent: t }), getElementById: id => els[id] ||= el(), addEventListener() {}, body: el(), documentElement: el(), querySelector: () => null, querySelectorAll: () => [] },
  fetch: (u, o = {}) => u.startsWith('/api/free/voice/') ? sleep(300).then(() => ({ ok: true, blob: async () => ({ u: 'voice:' + u.split('/').pop() }) })) : go(u, o) };
w.window = w.self = w.globalThis = w; vm.createContext(w);
els.model = el(); els.model.value = cfg.model;
for (const f of ['board_core', 'board_math', 'board_art', 'board_model', 'board', 'board_pics', 'board_people', 'board_things', 'board_studio', 'board_sketch', 'board_hand', 'board_space', 'board_motion', 'board_chalk', 'board_view', 'voice_map', 'free_class']) vm.runInContext(fs.readFileSync(new URL(f + '.js', root), 'utf8'), w, { filename: f + '.js' });
const ask = q => { els.q.value = q; els.form.onsubmit({ preventDefault() {} }); };
els.q ||= el(); els.form ||= el();

ask('قضیهٔ فیثاغورث چیست؟');
const draws = {}, watch = setInterval(() => { const b = w.__board; if (!b || !b.model || !b.run) return; const i = b.sceneIdx; b.run.forEach((r, k) => { const d = draws[i + '.' + k] ||= {}; if (r.state >= 1 && !d.a) d.a = at(); if (r.state === 2 && !d.b) d.b = at(); }); }, 15);
for (let i = 0; i < 400 && log.filter(x => x[0] === 'end').length < 6; i++) await sleep(100);
const S = i => (log.find(x => x[0] === 'start' && x[1] === i) || [])[2], E = i => (log.find(x => x[0] === 'end' && x[1] === i) || [])[2];
chk('all six sentences spoken, in order', log.filter(x => x[0] === 'start').map(x => x[1]).join() === '0,1,2,3,4,5', log);
chk('never two voices at once', [1, 2, 3, 4, 5].every(i => S(i) >= E(i - 1)), log);
const lateStart = [], lateEnd = [], gaps = [1, 2, 3, 4, 5].map(i => S(i) - E(i - 1));
for (const [k, d] of Object.entries(draws)) { const i = +k.split('.')[0]; lateStart.push(d.a - S(i)); lateEnd.push(d.b - E(i)); }
chk('every drawing starts while its sentence is spoken', lateStart.every((x, n) => x >= -.05 && x < 2.4), lateStart);
chk('no drawing runs more than 1 s behind the voice', Math.max(...lateEnd) < 1, lateEnd);
console.log('     first voice after', S(0).toFixed(2), 's (stand-in brain) | pause between sentences', gaps.map(x => x.toFixed(2)).join(' '), '| drawing ends relative to voice', lateEnd.map(x => x.toFixed(2)).join(' '));

await sleep(1500); log.length = 0; const before = w.__board.lesson.scenes.length; secsOf = () => 3;
ask('یک مثال دیگر'); while (!log.some(x => x[0] === 'start' && x[1] === before + 1)) await sleep(20);
await sleep(700); const cut = at(); ask('نفهمیدم، چرا؟'); await sleep(60);
chk('interrupting: the voice stops at once', !log.some(x => x[0] === 'end' && x[2] > cut), log);
while (!log.some(x => x[0] === 'start' && x[2] > cut)) await sleep(20);
const nx = log.find(x => x[0] === 'start' && x[2] > cut);
chk('the new answer continues right after what was heard', nx[1] === before + 2 && w.__board.lesson.scenes.length === before + 3, [nx, before, w.__board.lesson.scenes.length]);
els.stop.onclick(); clearInterval(watch); await sleep(400); const n = log.length; await sleep(1500); chk('stop: silence', log.length === n, log);
console.log('FAILS', fails); process.exit(fails ? 1 : 0);
