/* Khayyam shared front-end helpers. Loaded in <head> of every page.
 *  - adds the CSRF token to every same-origin write request (fetch)
 *  - escapeHtml(): use for ANY user/AI text placed inside innerHTML
 *  - renderMarkdown(): markdown -> sanitized HTML for AI replies
 */
(function () {
  if (window.__khayyamMain) return;
  window.__khayyamMain = true;

  function csrfToken() {
    var m = document.querySelector('meta[name="csrf-token"]');
    return m ? m.getAttribute('content') : '';
  }

  var nativeFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    init = init || {};
    var method = String(init.method || (input && input.method) || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
      var url = typeof input === 'string' ? input : ((input && input.url) || '');
      var sameOrigin = (url.charAt(0) === '/' && url.charAt(1) !== '/') || url.indexOf(location.origin) === 0;
      if (sameOrigin) {
        var headers = new Headers(init.headers || (input && input.headers) || {});
        if (!headers.has('X-CSRFToken')) headers.set('X-CSRFToken', csrfToken());
        init.headers = headers;
      }
    }
    return nativeFetch(input, init);
  };

  window.escapeHtml = function (value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  /* ───── formulas in their real order ─────
     In a right-to-left Dari line, maths, chemistry and English terms are reordered by the browser: «(5x + 6) - (2x + 1)» showed
     as «(6 + 5x) - (1 + 2x)», «-3» as «3-», «5x - 2x = 3x» backwards. MathDir finds those runs and keeps each one left to right
     (a <span dir="ltr"> chip on the page; separate left-to-right pieces on the board's canvas). */
  var MD_CH = /[٫٬٪½¼¾⅓⅔A-Za-z0-9۰-۹٠-٩+\-−×÷*\/=<>≤≥≠≈^√±%°·.,()\[\]{}|!'_:⁰-₟²³¹←-⇿Ͱ-Ͽ∞′″ ]/;
  var MD_STRONG = /[½¼¾⅓⅔A-Za-z0-9+\-−×÷*\/=<>≤≥≠≈^√±⁰-₟²³¹←-⇿Ͱ-Ͽ∞]/;
  var MD_FORMULA = /[٫٪½¼¾⅓⅔0-9۰-۹+\-−×÷*\/=<>≤≥≠≈^√±⁰-₟²³¹←-⇿Ͱ-Ͽ∞]/;
  function mdRuns(s) {
    s = String(s == null ? '' : s);
    var out = [], i = 0, n = s.length, buf = '';
    while (i < n) {
      if (!MD_CH.test(s[i])) { buf += s[i]; i++; continue; }
      var j = i; while (j < n && MD_CH.test(s[j])) j++;
      var run = s.slice(i, j), lead = run.match(/^[\s.,:!']*/)[0], tail = run.match(/[\s.,:!']*$/)[0];
      var core = run.slice(lead.length, run.length - tail.length);
      // a lone bracket or punctuation, or plain Dari-digit numbers, need nothing
      if (core && MD_STRONG.test(core)) {
        buf += lead; if (buf) out.push({ t: buf, math: false }); buf = '';
        out.push({ t: core, math: true, formula: MD_FORMULA.test(core) && !/^[0-9۰-۹.,:%\/\-]*$/.test(core) });      // a plain number, date or time in a sentence is not a formula chip
        buf = tail;
      } else buf += run;
      i = j;
    }
    if (buf) out.push({ t: buf, math: false });
    return mdJoin(out);
  }
  /* A formula with a gap or a Dari word in it is still ONE formula: «c = ؟», «۳ + ؟ = ۷», «F = کتله × a», «v = فاصله / زمان».
     The invisible left-to-right marks around a Dari word keep the signs beside it in their place. */
  var MD_OPS = '=+\\-−×÷*\\/<>≤≥≠≈→', MD_END = new RegExp('[' + MD_OPS + ']\\s*$'), MD_START = new RegExp('^\\s*[' + MD_OPS + ']');
  function mdJoin(rs) {
    var out = [];
    for (var i = 0; i < rs.length; i++) {
      var r = rs[i], L = out[out.length - 1], m;
      if (L && L.math && !r.math && MD_END.test(L.t)) {
        m = r.t.match(/^\s*[؟?…]+/) || (/[A-Za-z]/.test(L.t) && r.t.match(/^\s*[ء-غف-ي٠-٩پچژکگی‌]+/));
        if (m) {
          L.t += /[؟?…]/.test(m[0]) ? m[0] : m[0].replace(/\S+/, '\u200e$&\u200e'); L.formula = true;
          var rest = r.t.slice(m[0].length), nx = rs[i + 1];
          if (!rest.trim() && nx && nx.math && MD_START.test(nx.t)) { L.t += rest + nx.t; i++; }
          else if (rest) out.push({ t: rest, math: false });
          // the joined formula may end with a sign again: look at what follows it
          continue;
        }
      }
      if (L && !L.math && r.math && MD_START.test(r.t) && (m = L.t.match(/(^|\s)([؟?…]\s*)$/))) {
        L.t = L.t.slice(0, L.t.length - m[2].length); if (!L.t) out.pop();
        out.push({ t: m[2] + r.t, math: true, formula: true }); continue;
      }
      out.push({ t: r.t, math: r.math, formula: r.formula });
      if (r.formula === undefined) delete out[out.length - 1].formula;
    }
    out = mdFlow(out);
    // «؟» counts as a right-to-left letter for the browser and would turn round what follows it: keep it in its place too
    out.forEach(function (o) { if (o.math) o.t = o.t.replace(/؟/g, '\u200e؟\u200e'); });
    return out;
  }
  /* A sign between Dari words belongs to the right-to-left line, not to the number after it: «قوهٔ خالص = ۰», «قوه × ۲ ← شتاب × ۲».
     Left together, «= ۰» would be read as «۰ =». A minus that touches its number («-۳») stays with it. */
  var MD_DARI = /[ء-غف-يٰ-ۓٔ‌]/, MD_HEAD = /^([=≈≠<>≤≥×÷*\/→←⇒⇐]|[+\-−](?=\s))(\s*)([\s\S]*)$/, MD_TAIL = /^([\s\S]*?)(\s*)([=≈≠<>≤≥×÷*\/→←⇒⇐+\-−])$/;
  function mdFlow(rs) {
    var out = [], all = rs.map(function (r) { return r.t; }).join('');
    if (!MD_DARI.test(all)) return rs;
    function text(t) { if (!t) return; var L = out[out.length - 1]; if (L && !L.math) L.t += t; else out.push({ t: t, math: false }); }
    function math(t) { if (!t) return; if (MD_STRONG.test(t)) out.push({ t: t, math: true, formula: MD_FORMULA.test(t) && !/^[0-9۰-۹.,:%\/\-]*$/.test(t) }); else text(t); }
    rs.forEach(function (r, k) {
      if (!r.math) { text(r.t); return; }
      var prev = k > 0 && !rs[k - 1].math && MD_DARI.test(rs[k - 1].t.trim().slice(-1)), next = rs[k + 1] && !rs[k + 1].math && MD_DARI.test(rs[k + 1].t.trim().charAt(0));
      var parts = r.t.split(/(\s*←\s*)/);      // «←» only makes sense in a right-to-left line
      if (parts.length === 1 && !(prev && MD_HEAD.test(r.t)) && !(next && MD_TAIL.test(r.t))) { out.push(r); return; }
      parts.forEach(function (t, i) {
        var m, end = null;
        if (i % 2) { m = t.match(/^(\s*)(←)(\s*)$/); text(m[1]); math(m[2]); text(m[3]); return; }
        if (i === 0 && prev && (m = t.match(MD_HEAD))) { math(m[1]); text(m[2]); t = m[3]; }
        if (i === parts.length - 1 && next && (m = t.match(MD_TAIL))) { end = m; t = m[1]; }
        math(t); if (end) { text(end[2]); math(end[3]); }
      });
    });
    return out;
  }
  window.MathDir = {
    runs: mdRuns,
    has: function (s) { return mdRuns(s).some(function (r) { return r.math; }); },
    // put text into an element: Dari as text, each formula as a left-to-right chip (never innerHTML: safe for any text)
    fill: function (el, s) {
      el.textContent = '';
      mdRuns(s).forEach(function (r) {
        if (!r.math) { el.appendChild(document.createTextNode(r.t)); return; }
        var sp = document.createElement('span'); sp.dir = 'ltr'; sp.className = r.formula ? 'mx' : 'mxw'; sp.textContent = r.t; el.appendChild(sp);
      });
      return el;
    },
    // the same for every text node under an element (markdown that is already sanitized); code is left alone
    wrapIn: function (root) {
      var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), nodes = [], t;
      while ((t = w.nextNode())) {
        var p = t.parentNode;
        if (p && p.closest && p.closest('code, pre, .mx, .mxw, .tex, a, script, style')) continue;
        if (MD_STRONG.test(t.nodeValue)) nodes.push(t);
      }
      nodes.forEach(function (node) {
        var runs = mdRuns(node.nodeValue); if (!runs.some(function (r) { return r.math; })) return;
        var frag = document.createDocumentFragment();
        runs.forEach(function (r) {
          if (!r.math) { frag.appendChild(document.createTextNode(r.t)); return; }
          var sp = document.createElement('span'); sp.dir = 'ltr'; sp.className = r.formula ? 'mx' : 'mxw'; sp.textContent = r.t; frag.appendChild(sp);
        });
        node.parentNode.replaceChild(frag, node);
      });
      return root;
    }
  };

  /* ───── typeset formulas ($$ ... $$, \\[ ... \\], \\( ... \\), $ ... $) ─────
     The library (KaTeX, on our own server) is fetched only when a formula appears for the first time; until it is there the formula
     shows as its source, then it is drawn in place. */
  var texWait = false;
  function texHtml(src, block) {
    if (window.katex) {
      try { return window.katex.renderToString(src, { displayMode: block, throwOnError: false, trust: false, strict: 'ignore', maxExpand: 200, maxSize: 20 }); } catch (e) {}
    } else if (!texWait) {
      texWait = true;
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/static/vendor/katex/katex.min.css?v=16'; document.head.appendChild(l);
      var sc = document.createElement('script'); sc.src = '/static/vendor/katex/katex.min.js?v=16';
      sc.onload = function () {
        document.querySelectorAll('.tex:not(.done)').forEach(function (el) {
          el.innerHTML = texHtml(el.getAttribute('data-tex'), el.classList.contains('tex-b')); el.classList.add('done');
        });
      };
      sc.onerror = function () { texWait = false; };
      document.head.appendChild(sc);
    }
    return '<code>' + window.escapeHtml(src) + '</code>';
  }
  var TEX = /(```[\s\S]*?(?:```|$)|`[^`\n]+`)|\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$(?![\s\d][^$\n]*?\s\$)([^\s$](?:[^$\n]{0,160}?[^\s$\\])?)\$(?!\d)/g;
  // a formula's place in the text while markdown is worked out: private characters, which no other step touches
  function tok(i) { return '\uE000' + String.fromCharCode(0xE100 + i) + '\uE001'; }
  function cutTex(text, keep) {
    return text.replace(TEX, function (m, code, a, b, c, d) {
      if (code) return m;
      if (d != null && !/[\\^_=+*\/{}<>-]|^[A-Za-z]$/.test(d)) return m;              // "$5 and $6" is money, not maths
      var src = (a || b || c || d || '').trim(); if (!src || keep.length > 1500) return m;
      keep.push({ s: src, b: a != null || b != null });
      return a != null || b != null ? '\n\n' + tok(keep.length - 1) + '\n\n' : tok(keep.length - 1);
    });
  }
  function putTex(html, keep) {              // only in text, never inside an attribute (a link's address)
    var box = document.createElement('div'); box.innerHTML = html;
    var RE = /\uE000([\uE100-\uEFFF])\uE001/, at = function (c) { return keep[c.charCodeAt(0) - 0xE100]; };
    var back = function (v) { return v.replace(/\uE000([\uE100-\uEFFF])\uE001/g, function (m, c) { return at(c) ? at(c).s : ''; }); };
    box.querySelectorAll('[href],[src],[title],[alt]').forEach(function (el) {
      ['href', 'src', 'title', 'alt'].forEach(function (k) { var v = el.getAttribute(k); if (v && RE.test(v)) el.setAttribute(k, back(v)); });
    });
    var w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT, null), nodes = [], t;
    while ((t = w.nextNode())) if (RE.test(t.nodeValue)) nodes.push(t);
    nodes.forEach(function (node) {
      var frag = document.createDocumentFragment();
      node.nodeValue.split(/(\uE000[\uE100-\uEFFF]\uE001)/).forEach(function (part) {
        var m = RE.exec(part), k = m && at(m[1]);
        if (!k) { if (part) frag.appendChild(document.createTextNode(part)); return; }
        var el = document.createElement('span'); el.dir = 'ltr'; el.className = 'tex' + (k.b ? ' tex-b' : '') + (window.katex ? ' done' : '');
        el.setAttribute('data-tex', k.s); el.innerHTML = texHtml(k.s, k.b); frag.appendChild(el);
      });
      node.parentNode.replaceChild(frag, node);
    });
    return box.innerHTML;
  }

  var hookInstalled = false;
  window.renderMarkdown = function (text) {
    var keep = [];
    text = String(text == null ? '' : text);
    if (!window.marked || !window.DOMPurify) return window.escapeHtml(text).replace(/\n/g, '<br>');
    if (text.indexOf('$') >= 0 || text.indexOf('\\(') >= 0 || text.indexOf('\\[') >= 0) text = cutTex(text.replace(/[\uE000-\uEFFF]/g, ''), keep);
    var html = markdownHtml(text);
    return keep.length ? putTex(html, keep) : html;
  };
  function markdownHtml(text) {
    if (!hookInstalled) {
      hookInstalled = true;
      DOMPurify.addHook('afterSanitizeAttributes', function (node) {
        if (node.tagName === 'A') {
          node.setAttribute('target', '_blank');
          node.setAttribute('rel', 'noopener noreferrer nofollow');
        }
      });
    }
    var clean = DOMPurify.sanitize(marked.parse(text), { USE_PROFILES: { html: true } });
    if (!/[\u0600-\u06FF]/.test(text)) return clean;                // no Dari: nothing to reorder
    try { var box = document.createElement('div'); box.innerHTML = clean; window.MathDir.wrapIn(box); return box.innerHTML; } catch (e) { return clean; }
  }
})();

/* The installable app and pages without a connection (static/sw.js). Registered after the page has settled, so it never slows the first view. */
if ('serviceWorker' in navigator && window.isSecureContext) window.addEventListener('load', function () {
  setTimeout(function () { navigator.serviceWorker.register('/sw.js').catch(function () {}); }, 1500);
});
