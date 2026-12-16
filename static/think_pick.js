/* How deeply Khayyam thinks: a small menu in the page header (class page and chat).
   The real control stays the hidden <select class="think-pick"> (the pages read and save its value); this draws a button in the
   site's style and a menu with a line about each level, and sets the select when one is picked. */
(function () {
  'use strict';
  var LEVELS = {
    '': { name: 'عادی', note: 'سریع، برای بیشتر پرسش‌ها', bars: 1 },
    medium: { name: 'عمیق', note: 'برای پرسش‌های سخت‌تر، کمی دیرتر', bars: 2 },
    high: { name: 'خیلی عمیق', note: 'دقیق‌ترین جواب، دیرتر و پرمصرف‌تر', bars: 3 }
  };
  function bars(n) {
    var s = '<svg class="tp-bars" viewBox="0 0 16 16" aria-hidden="true">';
    for (var i = 0; i < 3; i++) s += '<rect x="' + (2 + i * 4.6) + '" y="' + (10 - i * 3.2) + '" width="3" height="' + (4 + i * 3.2) + '" rx="1.2"' + (i < n ? ' class="on"' : '') + '/>';
    return s + '</svg>';
  }
  function attach(sel) {
    if (!sel || sel.dataset.tp) return;
    sel.dataset.tp = '1';
    var wrap = document.createElement('div'); wrap.className = 'tp';
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'tp-btn'; btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
    btn.title = sel.title || 'عمق فکر خیام';
    var menu = document.createElement('div'); menu.className = 'tp-menu'; menu.setAttribute('role', 'listbox'); menu.hidden = true;
    menu.innerHTML = '<div class="tp-head">فکر خیام</div>' + Object.keys(LEVELS).map(function (v) {
      var L = LEVELS[v];
      return '<button type="button" class="tp-opt" role="option" data-v="' + v + '">' + bars(L.bars) +
        '<span class="tp-txt"><b>' + L.name + '</b><small>' + L.note + '</small></span><svg class="tp-ok" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg></button>';
    }).join('');
    sel.parentNode.insertBefore(wrap, sel);
    wrap.appendChild(sel); wrap.appendChild(btn); wrap.appendChild(menu);
    sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true');

    function show() {
      var L = LEVELS[sel.value] || LEVELS[''];
      btn.innerHTML = bars(L.bars) + '<span class="tp-lab"><span class="tp-pre">فکر: </span>' + L.name + '</span><svg class="tp-chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>';
      btn.setAttribute('aria-label', 'عمق فکر خیام: ' + L.name);
      btn.dataset.level = sel.value || 'normal';
      menu.querySelectorAll('.tp-opt').forEach(function (o) { o.setAttribute('aria-selected', o.dataset.v === sel.value ? 'true' : 'false'); });
    }
    function open(on) {
      menu.hidden = !on; btn.setAttribute('aria-expanded', on ? 'true' : 'false'); wrap.classList.toggle('open', on);
      if (!on) return;
      menu.style.left = '0px';
      var r = menu.getBoundingClientRect(), w = document.documentElement.clientWidth, shift = 0;   // keep the menu on the screen
      if (r.right > w - 8) shift = (w - 8) - r.right;
      if (r.left + shift < 8) shift = 8 - r.left;
      menu.style.left = shift + 'px';
      var cur = menu.querySelector('[aria-selected="true"]') || menu.querySelector('.tp-opt');
      if (cur) cur.focus();
    }
    btn.addEventListener('click', function (e) { e.stopPropagation(); open(menu.hidden); });
    menu.addEventListener('click', function (e) {
      var o = e.target.closest('.tp-opt'); if (!o) return;
      e.stopPropagation();
      if (sel.value !== o.dataset.v) { sel.value = o.dataset.v; sel.dispatchEvent(new Event('change', { bubbles: true })); }
      open(false); btn.focus();
    });
    menu.addEventListener('keydown', function (e) {
      var opts = Array.prototype.slice.call(menu.querySelectorAll('.tp-opt')), i = opts.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); opts[(i + 1) % opts.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); opts[(i + opts.length - 1) % opts.length].focus(); }
      else if (e.key === 'Escape') { open(false); btn.focus(); }
    });
    document.addEventListener('click', function (e) { if (!wrap.contains(e.target)) open(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { open(false); btn.focus(); } });
    sel.addEventListener('change', show);
    show();
    sel._tpShow = show;          // the page sets a saved value on load: call it after
  }
  function init() { document.querySelectorAll('select.think-pick').forEach(attach); }
  window.KhyThinkPick = { init: init, refresh: function () { document.querySelectorAll('select.think-pick').forEach(function (s) { if (s._tpShow) s._tpShow(); }); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
