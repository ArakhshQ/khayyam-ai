/* Khayyam — choose how Khayyam talks with you (personality.py).
   Shown once after the account is verified (on the first page with a signed-in, verified user) and from the profile.
   KhyPersona.maybeAsk(me)  -> opens the picker if this user has not chosen yet
   KhyPersona.open({ onSaved }) -> opens it to change the choice */
(function (global) {
  'use strict';
  if (global.KhyPersona) return;
  var CSS = [
    '.kp-scrim{position:fixed;inset:0;z-index:9000;background:rgba(4,19,15,.55);display:flex;align-items:center;justify-content:center;padding:16px;backdrop-filter:blur(2px)}',
    '.kp-box{direction:rtl;text-align:right;background:#fbf7ec;color:#10261f;border-radius:18px;max-width:560px;width:100%;max-height:calc(100vh - 32px);overflow:auto;padding:22px 20px 18px;box-shadow:0 24px 60px -20px rgba(0,0,0,.5);font-family:Vazirmatn,system-ui,sans-serif}',
    '.kp-box h2{margin:0 0 6px;font-size:21px;line-height:1.35}',
    '.kp-sub{margin:0 0 14px;color:#44574f;font-size:14px;line-height:1.7}',
    '.kp-list{display:grid;gap:8px}',
    '.kp-opt{display:block;border:1.5px solid #e2d9c1;background:#fff;border-radius:12px;padding:11px 13px;cursor:pointer;text-align:right;font:inherit;color:inherit;width:100%}',
    '.kp-opt[aria-checked="true"]{border-color:#0f5c49;box-shadow:0 0 0 3px rgba(15,92,73,.14);background:#f4fbf7}',
    '.kp-opt b{font-size:16px}.kp-opt .kp-d{display:block;color:#44574f;font-size:13.5px;margin-top:2px;line-height:1.6}',
    '.kp-opt .kp-s{display:block;margin-top:7px;font-family:Amiri,Vazirmatn,serif;font-size:16px;line-height:1.6;color:#0f5c49;background:#f1ead8;border-radius:10px;padding:5px 10px}',
    '.kp-opt[aria-checked="false"] .kp-s{display:none}',
    '.kp-row{margin-top:14px}.kp-row label.kp-l{display:block;font-weight:600;font-size:14px;margin-bottom:6px}',
    '.kp-seg{display:flex;gap:6px}.kp-seg button{flex:1;border:1.5px solid #e2d9c1;background:#fff;border-radius:10px;padding:8px;font:inherit;font-size:14px;cursor:pointer;color:inherit}',
    '.kp-seg button[aria-pressed="true"]{border-color:#0f5c49;background:#f4fbf7;font-weight:600}',
    '.kp-note{width:100%;box-sizing:border-box;border:1.5px solid #e2d9c1;border-radius:10px;padding:9px 11px;font:inherit;font-size:14px;background:#fff;color:inherit}',
    '.kp-err{color:#c2574b;font-size:13.5px;min-height:1.2em;margin-top:8px}',
    '.kp-act{display:flex;gap:8px;margin-top:10px}.kp-go{flex:1;border:0;border-radius:12px;padding:12px;font:inherit;font-weight:700;font-size:16px;background:#0f5c49;color:#fff;cursor:pointer}',
    '.kp-go[disabled]{opacity:.6}.kp-later{border:1.5px solid #e2d9c1;background:transparent;border-radius:12px;padding:12px 16px;font:inherit;cursor:pointer;color:#44574f}'
  ].join('');

  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  function open(opts) {
    opts = opts || {};
    if (document.querySelector('.kp-scrim')) return;
    if (!document.getElementById('kp-css')) { var st = el('style'); st.id = 'kp-css'; st.textContent = CSS; document.head.appendChild(st); }
    var scrim = el('div', 'kp-scrim'), box = el('div', 'kp-box');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'kp-title');
    var h = el('h2', null, 'خیام چطور با شما صحبت کند؟'); h.id = 'kp-title';
    box.appendChild(h);
    box.appendChild(el('p', 'kp-sub', 'یک شخصیت انتخاب کنید. خیام در گفتگو و در صنف استاد همین‌طور با شما صحبت می‌کند. هر وقت خواستید از پروفایل تغییرش داده می‌توانید.'));
    var list = el('div', 'kp-list'); list.setAttribute('role', 'radiogroup'); box.appendChild(list);
    var addrRow = el('div', 'kp-row'); addrRow.appendChild(el('label', 'kp-l', 'شما را چطور خطاب کند؟'));
    var seg = el('div', 'kp-seg'); addrRow.appendChild(seg); box.appendChild(addrRow);
    var noteRow = el('div', 'kp-row'), nl = el('label', 'kp-l', 'یک چیز دیگر؟ (اختیاری)'), note = el('input', 'kp-note');
    nl.setAttribute('for', 'kp-note'); note.id = 'kp-note'; note.maxLength = 160; note.placeholder = 'مثلاً: مرا احمد صدا بزن، یا مثال‌های فوتبالی بزن';
    noteRow.appendChild(nl); noteRow.appendChild(note); box.appendChild(noteRow);
    var err = el('div', 'kp-err'); err.setAttribute('role', 'alert'); box.appendChild(err);
    var act = el('div', 'kp-act'), go = el('button', 'kp-go', opts.first ? 'شروع' : 'ذخیره'); go.type = 'button'; act.appendChild(go);
    var later = null;
    if (!opts.first) { later = el('button', 'kp-later', 'لغو'); later.type = 'button'; act.appendChild(later); }
    box.appendChild(act); scrim.appendChild(box); document.body.appendChild(scrim);

    var pick = 'teacher', addr = 'shoma', opts_ = [];
    function paint() {
      Array.prototype.forEach.call(list.children, function (b) { b.setAttribute('aria-checked', b.dataset.id === pick ? 'true' : 'false'); });
      Array.prototype.forEach.call(seg.children, function (b) { b.setAttribute('aria-pressed', b.dataset.a === addr ? 'true' : 'false'); });
    }
    [['shoma', 'شما (رسمی)'], ['to', 'تو (خودمانی)']].forEach(function (x) {
      var b = el('button', null, x[1]); b.type = 'button'; b.dataset.a = x[0]; b.addEventListener('click', function () { addr = x[0]; paint(); }); seg.appendChild(b);
    });
    function close() { if (scrim.parentNode) scrim.parentNode.removeChild(scrim); document.removeEventListener('keydown', onKey); }
    function onKey(e) { if (e.key === 'Escape' && !opts.first) close(); }
    document.addEventListener('keydown', onKey);
    if (later) later.addEventListener('click', close);

    fetch('/api/personality').then(function (r) { return r.json(); }).then(function (d) {
      opts_ = d.options || []; pick = d.personality || 'teacher'; addr = d.address || 'shoma'; note.value = d.note || '';
      opts_.forEach(function (o) {
        var b = el('button', 'kp-opt'); b.type = 'button'; b.dataset.id = o.id; b.setAttribute('role', 'radio');
        b.appendChild(el('b', null, o.name)); b.appendChild(el('span', 'kp-d', o.desc)); b.appendChild(el('span', 'kp-s', '«' + o.sample + '»'));
        b.addEventListener('click', function () { pick = o.id; paint(); });
        list.appendChild(b);
      });
      paint();
      var cur = list.querySelector('[aria-checked="true"]'); if (cur) cur.focus();
    }).catch(function () { err.textContent = 'ارتباط برقرار نشد. دوباره امتحان کنید.'; });

    go.addEventListener('click', function () {
      go.disabled = true; err.textContent = '';
      fetch('/api/personality', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ personality: pick, address: addr, note: note.value }) })
        .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
        .then(function (x) {
          go.disabled = false;
          if (!x.ok || !x.d.ok) { err.textContent = (x.d && x.d.error) || 'ذخیره نشد. دوباره امتحان کنید.'; return; }
          close(); if (opts.onSaved) opts.onSaved(x.d);
        }).catch(function () { go.disabled = false; err.textContent = 'ارتباط برقرار نشد. دوباره امتحان کنید.'; });
    });
  }

  function maybeAsk(me) {
    if (!me || !me.logged_in || !me.is_verified || me.personality) return;
    open({ first: true });
  }
  global.KhyPersona = { open: open, maybeAsk: maybeAsk };
})(window);
