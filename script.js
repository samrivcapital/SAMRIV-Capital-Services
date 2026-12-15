/* =========================================================
   SAMRIV Capital Services — interactions
   ========================================================= */
(function () {
  'use strict';

  var WHATSAPP = '918690442078';
  var root = document.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var range = function (p, a, b) { return clamp((p - a) / (b - a), 0, 1); };
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  /* ---------- Theme ---------- */
  var toggle = $('#themeToggle');
  function setTheme(t, save) {
    root.setAttribute('data-theme', t);
    if (save) { try { localStorage.setItem('samriv-theme', t); } catch (e) {} }
  }
  toggle.addEventListener('click', function () {
    setTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', true);
  });
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var onSys = function (e) {
      var saved = null;
      try { saved = localStorage.getItem('samriv-theme'); } catch (err) {}
      if (!saved) setTheme(e.matches ? 'dark' : 'light', false);
    };
    if (mq.addEventListener) mq.addEventListener('change', onSys);
  }

  /* ---------- Year ---------- */
  var yr = $('#year'); if (yr) yr.textContent = new Date().getFullYear();

  /* ---------- Mobile menu ---------- */
  var burger = $('#burger'), menu = $('#mobileMenu');
  function setMenu(open) {
    burger.setAttribute('aria-expanded', String(open));
    menu.classList.toggle('open', open);
    menu.setAttribute('aria-hidden', String(!open));
    document.body.style.overflow = open ? 'hidden' : '';
    document.documentElement.classList.toggle('menu-open', open);   // solid top bar while the menu is open
    if (open) { nav.classList.remove('hidden'); menu.scrollTop = 0; }
  }
  burger.addEventListener('click', function () { setMenu(burger.getAttribute('aria-expanded') !== 'true'); });
  $$('a', menu).forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });


  /* ---------- Home: today's market strip (data/daily/latest.json, rebuilt every night) ---------- */
  var ms = document.getElementById('mstrip');
  if (ms) {
    fetch('data/daily/latest.json?v=' + new Date().toISOString().slice(0, 10)).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
      var ul = document.getElementById('msList'); ul.innerHTML = '';
      document.getElementById('msDate').textContent = new Date(d.date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) + ' · 1-day change';
      d.pulse.slice(0, 8).forEach(function (p) {
        var v = p['1d'], li = document.createElement('li'), b = document.createElement('b');
        li.appendChild(document.createTextNode(p.n));
        b.textContent = v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2) + '%';
        if (v) b.className = v > 0 ? 'pos' : 'neg';
        li.appendChild(b); ul.appendChild(li);
      });
      ms.hidden = false;
    }).catch(function () {});
  }


  /* ---------- Story & Values: five pillars rise with the scroll, then the roof settles ---------- */
  var pl = $('.pl');
  if (pl) {
    pl.classList.add('js');
    var plCols = $$('.bld-col', pl), plItems = $$('.pl-item', pl), plDots = $$('.pl-dots i', pl), plOn = -1, plTick = false;
    var plStill = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var plClamp = function (x) { return x < 0 ? 0 : x > 1 ? 1 : x; };
    var plUpdate = function () {
      plTick = false;
      var r = pl.getBoundingClientRect(), run = r.height - innerHeight;
      var p = run > 0 ? plClamp(-r.top / run) : 1;
      var STEP = 0.15, START = 0.03;                         // each pillar rises over 15% of the scroll
      plCols.forEach(function (c, i) { c.style.setProperty('--r', plStill ? 1 : plClamp((p - START - i * STEP) / (STEP * 0.85)).toFixed(3)); });
      pl.style.setProperty('--roof', plStill ? 1 : plClamp((p - (START + 5 * STEP)) / 0.12).toFixed(3));
      var on = Math.max(0, Math.min(4, Math.floor((p - START) / STEP)));
      if (on !== plOn) {
        plOn = on;
        plItems.forEach(function (x, i) { x.classList.toggle('is-on', i === on); });
        plDots.forEach(function (x, i) { x.classList.toggle('on', i <= on); });
        plCols.forEach(function (x, i) { x.classList.toggle('is-on', i === on); });
      }
    };
    var plReq = function () { if (!plTick) { plTick = true; requestAnimationFrame(plUpdate); } };
    window.addEventListener('scroll', plReq, { passive: true });
    window.addEventListener('resize', plReq);
    plUpdate();
  }


  /* ---------- Services explorer (home): tabs with keyboard support ---------- */
  var sx = $('.sx');
  if (sx) {
    var sxTabs = $$('.sx-tab', sx);
    var sxShow = function (t, focus) {
      sxTabs.forEach(function (x) {
        var on = x === t, panel = document.getElementById(x.getAttribute('aria-controls'));
        x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1;
        if (panel) { panel.hidden = !on; panel.classList.toggle('is-on', on); }
      });
      if (focus) t.focus();
      if (window.matchMedia('(max-width: 959px)').matches) {
        var bar = t.parentNode; bar.scrollTo({ left: t.offsetLeft - (bar.clientWidth - t.offsetWidth) / 2, behavior: 'smooth' });
      }
    };
    sxTabs.forEach(function (t, i) {
      t.addEventListener('click', function () { sxShow(t); });
      t.addEventListener('keydown', function (e) {
        var k = e.key, n = null;
        if (k === 'ArrowDown' || k === 'ArrowRight') n = sxTabs[(i + 1) % sxTabs.length];
        if (k === 'ArrowUp' || k === 'ArrowLeft') n = sxTabs[(i - 1 + sxTabs.length) % sxTabs.length];
        if (k === 'Home') n = sxTabs[0];
        if (k === 'End') n = sxTabs[sxTabs.length - 1];
        if (n) { e.preventDefault(); sxShow(n, true); }
      });
    });
  }


  /* ---------- Pause looping animations when they are off screen (smoother scrolling on phones) ---------- */
  if ('IntersectionObserver' in window) {
    var animIO = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target.classList.toggle('anim-off', !e.isIntersecting); }); }, { rootMargin: '80px 0px' });
    $$('.hero, .scroll-cue, .rpt-vis, .xr-scan').forEach(function (el) { animIO.observe(el); });
  }

  /* ---------- Home risk dial: sweep when it comes into view, follow the pointer ---------- */
  $$('.trio-card .rpt-vis').forEach(function (v) {
    var n = v.querySelector('.rpt-needle'), svgEl = v.querySelector('svg'); if (!n || !svgEl) return;
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { es.forEach(function (e) {
      if (e.isIntersecting && !v.classList.contains('track')) { v.classList.remove('go'); void v.offsetWidth; v.classList.add('go'); }
    }); }, { threshold: 0.6 }).observe(v);
    function aim(e) {
      var r = svgEl.getBoundingClientRect(), cx = r.left + r.width * 110 / 220, cy = r.top + r.height * 110 / 128;
      var a = Math.atan2(e.clientX - cx, cy - e.clientY) * 180 / Math.PI;
      v.classList.add('track'); v.classList.remove('go'); n.style.transform = 'rotate(' + Math.max(-72, Math.min(72, a)) + 'deg)';
    }
    v.addEventListener('pointermove', aim); v.addEventListener('pointerdown', aim);
    v.addEventListener('pointerleave', function () { n.style.transform = ''; v.classList.remove('track'); });
  });

  /* ---------- Home portfolio-review card: fills in when seen, score counts up, a highlight walks the funds ---------- */
  $$('.prt-live').forEach(function (v) {
    var rows = $$('.prt-row', v), sc = v.querySelector('.prt-score b'), st = v.querySelector('.prt-st'), timer = null, k = 0, user = false;
    function count() { var to = +sc.getAttribute('data-to'), t0 = null;
      (function step(t) { if (!t0) t0 = t; var f = Math.min(1, (t - t0) / 1800); sc.textContent = Math.round(to * (1 - Math.pow(1 - f, 3))); if (f < 1) requestAnimationFrame(step); else st.textContent = 'Review ready · tap a fund'; })(performance.now()); }
    function walk() { if (user) return; rows.forEach(function (r, i) { r.classList.toggle('hot', i === k); }); k = (k + 1) % rows.length; }
    function play() { v.classList.remove('go'); sc.textContent = '0'; st.textContent = 'Reviewing ' + rows.length + ' funds…'; void v.offsetWidth; v.classList.add('go'); count();
      clearInterval(timer); k = 0; timer = setInterval(walk, 1400); }
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { es.forEach(function (e) {
      if (e.isIntersecting) play(); else { clearInterval(timer); rows.forEach(function (r) { r.classList.remove('hot', 'tip'); }); }
    }); }, { threshold: 0.6 }).observe(v); else v.classList.add('go');
    rows.forEach(function (r) {
      function on(e) { if (e && e.type === 'click') { e.preventDefault(); e.stopPropagation(); } user = true; rows.forEach(function (x) { x.classList.toggle('hot', x === r); x.classList.toggle('tip', x === r); }); }
      r.addEventListener('pointerenter', on); r.addEventListener('click', on);
    });
    v.addEventListener('pointerleave', function () { user = false; rows.forEach(function (x) { x.classList.remove('tip'); }); });
  });

  /* ---------- Home live cards: compare bars, overlap circles, goal rings ---------- */
  function seen(el, cb) { if (!el) return; if (!('IntersectionObserver' in window)) return cb(); new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) cb(); }); }, { threshold: 0.5 }).observe(el); }
  function countUp(el, to, fmt, ms) { var t0 = null; (function step(t) { if (!t0) t0 = t; var f = Math.min(1, (t - t0) / (ms || 1400)); el.textContent = fmt(to * (1 - Math.pow(1 - f, 3))); if (f < 1) requestAnimationFrame(step); })(performance.now()); }
  (function () {
    var v = $('.cmp-vis'); if (!v) return;
    var rows = $$('.cmp-row', v), tabs = $$('.cmp-tabs span', v), per = 0, timer = null;
    function show(p) {
      per = p; tabs.forEach(function (t, i) { t.classList.toggle('on', i === p); });
      var vals = rows.map(function (r) { return +r.getAttribute('data-v').split(',')[p]; }), mx = Math.max.apply(null, vals);
      rows.forEach(function (r, i) { r.querySelector('i').style.setProperty('--w', (vals[i] / 26 * 100).toFixed(1) + '%'); r.querySelector('b').textContent = vals[i].toFixed(1) + '%'; r.classList.toggle('best', vals[i] === mx); });
    }
    tabs.forEach(function (t, i) { t.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); clearInterval(timer); show(i); }); });
    seen(v, function () { rows.forEach(function (r) { r.querySelector('i').style.setProperty('--w', '0%'); }); setTimeout(function () { show(0); }, 80); clearInterval(timer); timer = setInterval(function () { show((per + 1) % 3); }, 2600); });
  })();
  (function () {
    var v = $('.ovl-vis'); if (!v) return;
    var P = [[49.5, 34, 'Fund A', 'Fund B'], [56.4, 34, 'Large cap 1', 'Large cap 2'], [12.8, 9, 'Flexi cap', 'Small cap'], [94.2, 50, 'Index fund 1', 'Index fund 2']], k = 0;
    var a = $$('.ovl-a', v), b = $$('.ovl-b', v), n = $('.ovl-n', v), cs = $('.ovl-k', v), t1 = $('.ovl-t1', v), t2 = $('.ovl-t2', v);
    function show(i) {
      var p = P[i], d = 46 - p[0] * 0.36;   // more overlap = circles closer
      a.forEach(function (c) { c.style.transform = 'translateX(' + (-d + 25) + 'px)'; }); b.forEach(function (c) { c.style.transform = 'translateX(' + (d - 25) + 'px)'; });
      countUp(n, p[0], function (x) { return x.toFixed(1) + '%'; }, 1200); cs.textContent = p[1] + ' common stocks';
      n.style.color = p[0] >= 50 ? '#C9503C' : p[0] >= 20 ? '#C77A1E' : '#2E7D5B'; t1.textContent = p[2]; t2.textContent = p[3];
    }
    v.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); k = (k + 1) % P.length; show(k); });
    seen(v, function () { v.classList.remove('go'); void v.offsetWidth; setTimeout(function () { v.classList.add('go'); show(k); }, 60); });
  })();
  (function () {
    var v = $('.gl-vis'); if (!v) return;
    var rows = $$('.gl-row', v), sum = $('.gl-sum', v);
    rows.forEach(function (r) { r.addEventListener('mouseenter', function () { r.querySelector('.fg').style.strokeDasharray = '94.2 100'; }); r.addEventListener('mouseleave', function () { r.querySelector('.fg').style.strokeDasharray = (+r.getAttribute('data-p') * 0.942).toFixed(1) + ' 100'; }); });
    seen(v, function () {
      rows.forEach(function (r) { r.querySelector('.fg').style.strokeDasharray = '0 100'; });
      setTimeout(function () { rows.forEach(function (r) { r.querySelector('.fg').style.strokeDasharray = (+r.getAttribute('data-p') * 0.942).toFixed(1) + ' 100'; }); }, 80);
      countUp(sum, +sum.getAttribute('data-to'), function (x) { return '₹' + (Math.round(x / 100) * 100).toLocaleString('en-IN'); }, 1600);
    });
  })();

  /* ---------- Start your journey questionnaire (home page) ---------- */
  var jq = $('#journey');
  if (jq) {
    var steps = $$('.jq-q', jq), ans = {}, cur = 0;
    var HINT = { 'Within 3 years': 'For money needed within 3 years, steadier options such as debt or hybrid funds are usually considered.',
      'In 3 to 5 years': 'For 3 to 5 years, a balanced mix of equity and debt is usually considered.',
      'In 5 to 10 years': 'For 5 to 10 years, equity-oriented funds with some debt are usually considered.',
      'After 10 years': 'For 10 years or more, equity funds have historically had time to ride out market falls.' };
    function show(i) {
      cur = i;
      steps.forEach(function (s, k) { s.hidden = k !== i; });
      $('#jqDone').hidden = i < steps.length;
      $('#jqStep').hidden = i >= steps.length;
      $('#jqStep').textContent = 'Question ' + (i + 1) + ' of ' + steps.length;
      $('#jqBar').style.width = Math.min(100, i / steps.length * 100) + '%';
      $('#jqBack').hidden = i === 0 || i >= steps.length;
      $('#jqRestart').hidden = i < steps.length;
      if (steps[i] && steps[i].getAttribute('data-q') === 'amount') {
        var m = ans.mode || 'Monthly SIP';
        $$('[data-for="sip"]', jq).forEach(function (e) { e.hidden = m === 'One-time lumpsum'; });
        $$('[data-for="lump"]', jq).forEach(function (e) { e.hidden = m === 'Monthly SIP'; });
        amtState();
      }
      if (i >= steps.length) finish();
    }
    // amount step: cards or a typed amount; "Next" once every amount asked has an answer
    function needAmts() { return { sip: ans.mode !== 'One-time lumpsum', lump: ans.mode !== 'Monthly SIP' }; }
    function amtState() {
      var n = needAmts(), ready = (!n.sip || ans.sip) && (!n.lump || ans.lump);
      $('#jqNext').disabled = !ready;
      $('#jqNext').hidden = !(n.sip && n.lump);          // with one amount, picking it moves on by itself
      $$('[data-pick]', jq).forEach(function (e) { var k = e.getAttribute('data-pick'); e.textContent = ans[k] ? '✓ ' + ans[k] : ''; });
    }
    function inr(n) { return '₹' + Math.round(n).toLocaleString('en-IN'); }
    function setOwn(k) {
      var inp = $('[data-own="' + k + '"]', jq), v = +inp.value;
      if (!v || v < (k === 'sip' ? 100 : 1000)) { inp.focus(); inp.classList.add('bad'); return; }
      inp.classList.remove('bad');
      $$('[data-key="' + k + '"] button', jq).forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-checked', 'false'); });
      ans[k] = inr(v) + ' ' + inp.getAttribute('data-unit');
      afterAmount();
    }
    function afterAmount() {
      amtState();
      var n = needAmts();
      if (!(n.sip && n.lump) && ((n.sip && ans.sip) || (n.lump && ans.lump))) setTimeout(function () { show(cur + 1); }, 220);
    }
    $$('[data-own-go]', jq).forEach(function (b) { b.addEventListener('click', function () { setOwn(b.getAttribute('data-own-go')); }); });
    $$('[data-own]', jq).forEach(function (i) { i.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); setOwn(i.getAttribute('data-own')); } }); });
    $('#jqNext').addEventListener('click', function () { show(cur + 1); });
    function finish() {
      var rows = [['Goal', ans.goal], ['Invest by', ans.mode], ['Monthly SIP', ans.sip], ['One-time lumpsum', ans.lump], ['Money needed', ans.time]].filter(function (r) { return r[1]; });
      var ul = $('#jqSum'); ul.innerHTML = '';
      rows.forEach(function (r) { var li = document.createElement('li'); var a = document.createElement('span'); a.textContent = r[0]; var b = document.createElement('b'); b.textContent = r[1]; li.appendChild(a); li.appendChild(b); ul.appendChild(li); });
      $('#jqHint').textContent = (HINT[ans.time] || '') + ' We will help you choose funds that suit you.';
      var msg = 'Hi SAMRIV, I want to start investing.\n' + rows.map(function (r) { return r[0] + ': ' + r[1]; }).join('\n') + '\nPlease help me get started.';
      $('#jqWa').href = 'https://wa.me/918690442078?text=' + encodeURIComponent(msg);
    }
    $$('.jq-opts', jq).forEach(function (g) {
      g.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        $$('button', g).forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); });
        var q = g.closest('.jq-q').getAttribute('data-q'), key = g.getAttribute('data-key') || q;
        ans[key] = b.getAttribute('data-v');
        if (q === 'mode') { if (ans.mode === 'Monthly SIP') delete ans.lump; if (ans.mode === 'One-time lumpsum') delete ans.sip; }
        if (q === 'amount') { var own = $('[data-own="' + key + '"]', jq); if (own) own.value = ''; return afterAmount(); }
        setTimeout(function () { show(cur + 1); }, 180);
      });
      $$('button', g).forEach(function (x) { x.setAttribute('role', 'radio'); x.setAttribute('aria-checked', 'false'); });
    });
    $('#jqBack').addEventListener('click', function () { show(Math.max(0, cur - 1)); });
    $('#jqRestart').addEventListener('click', function () { ans = {}; $$('[data-own]', jq).forEach(function (i) { i.value = ''; }); $$('.jq-opts button', jq).forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-checked', 'false'); }); show(0); });
    show(0);
  }

  /* ---------- Tools / Knowledge menus (desktop): only one open at a time ---------- */
  var drops = $$('.nav-drop');
  drops.forEach(function (d) {
    var btn = $('.nav-drop-btn', d), closeT;
    d._set = function (open) {
      clearTimeout(closeT);
      if (open) drops.forEach(function (o) { if (o !== d && o._set) o._set(false); });   // opening one closes the others
      d.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open));
    };
    btn.addEventListener('click', function (e) { e.stopPropagation(); d._set(!d.classList.contains('open')); });
    // hover only for a real mouse; a tap on a touch screen (iPad, phone) uses the click above
    d.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') d._set(true); });
    d.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') { clearTimeout(closeT); closeT = setTimeout(function () { d._set(false); }, 160); } });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') { d._set(false); btn.focus(); } });
  });
  document.addEventListener('click', function (e) { drops.forEach(function (d) { if (!d.contains(e.target)) d._set(false); }); });
  window.addEventListener('scroll', function () { drops.forEach(function (d) { if (d.classList.contains('open')) d._set(false); }); }, { passive: true });

  /* ---------- Word split for statement ---------- */
  var words = [], wordGroups = [];
  $$('[data-words]').forEach(function (el) {
    function walk(node, wrapperClass) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType === 3) {
          var frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
            var s = document.createElement('span');
            s.className = 'w';
            s.textContent = part;
            frag.appendChild(s);
            words.push(s);
          });
          node.replaceChild(frag, child);
        } else if (child.nodeType === 1) {
          walk(child);
        }
      });
    }
    var start = words.length;
    walk(el);
    wordGroups.push({ el: el, list: words.slice(start) });
  });

  /* ---------- Industry updates (from updates.js) ---------- */
  var updList = $('#updatesList');
  if (updList && Array.isArray(window.SAMRIV_UPDATES)) {
    var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    window.SAMRIV_UPDATES.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).forEach(function (u) {
      var parts = String(u.date || '').split('-');
      var dateTxt = parts.length === 3 ? (+parts[2]) + ' ' + MONTHS[+parts[1] - 1] + ' ' + parts[0] : (u.date || '');
      var item = document.createElement('article');
      item.className = 'update reveal';
      var meta = document.createElement('div'); meta.className = 'u-meta';
      var d = document.createElement('time'); d.className = 'u-date'; d.dateTime = u.date || ''; d.textContent = dateTxt;
      var t = document.createElement('span'); t.className = 'u-tag'; t.textContent = u.tag || 'Update';
      meta.appendChild(d); meta.appendChild(t);
      var body = document.createElement('div'); body.className = 'u-body';
      var h = document.createElement('h4'); h.textContent = u.title || '';
      var p = document.createElement('p'); p.textContent = u.text || '';
      body.appendChild(h); body.appendChild(p);
      if (u.link) {
        var a = document.createElement('a'); a.className = 'link-arrow'; a.href = u.link; a.target = '_blank'; a.rel = 'noopener';
        a.textContent = 'Read source →';
        body.appendChild(a);
      }
      item.appendChild(meta); item.appendChild(body);
      updList.appendChild(item);
    });
  }

  /* ---------- Reveal on view ---------- */
  var revealEls = $$('.reveal');
  // small stagger for siblings in grids
  $$('.svc-grid, .step-list, .pillars, .story-copy, .learn-grid, .basics, .ways, .topics, .tax2, .tax-points, .rp-how, .contact-list, .office-cards').forEach(function (g) {
    Array.prototype.slice.call(g.children).forEach(function (c, i) { c.style.setProperty('--rd', (i % 3) * 0.08 + 's'); });
  });
  if ('IntersectionObserver' in window && !reduceMotion) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        // cards in a side-scrolling row appear together, so the ones off to the side are never blank
        var row = e.target.parentElement && e.target.parentElement.closest('.topics');
        var group = row ? Array.prototype.slice.call(row.querySelectorAll('.reveal')) : [e.target];
        group.forEach(function (el) { el.classList.add('in'); io.unobserve(el); });
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('in'); });
  }

  /* ---------- Active nav link ---------- */
  var navLinks = $$('.nav-links a').filter(function (a) { return (a.getAttribute('href') || '').charAt(0) === '#'; });
  if ('IntersectionObserver' in window) {
    var secIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          navLinks.forEach(function (a) { a.classList.toggle('active', a.getAttribute('href') === '#' + e.target.id); });
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    ['about', 'story', 'values', 'services', 'calculator', 'contact'].forEach(function (id) { var s = document.getElementById(id); if (s) secIO.observe(s); });
  }

  /* ---------- Knowledge centre: section nav ---------- */
  var kcNav = $('#kcNav');
  if (kcNav && 'IntersectionObserver' in window) {
    var kcLinks = $$('a', kcNav);
    var kcIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        kcLinks.forEach(function (a) {
          var on = a.getAttribute('href') === '#' + e.target.id;
          a.classList.toggle('active', on);
          if (on && a.parentNode.scrollWidth > a.parentNode.clientWidth) {
            var inner = a.parentNode;
            inner.scrollTo({ left: a.offsetLeft - inner.clientWidth / 2 + a.offsetWidth / 2, behavior: 'smooth' });
          }
        });
      });
    }, { rootMargin: '-40% 0px -55% 0px' });
    $$('.kc-sec').forEach(function (s) { kcIO.observe(s); });
  }

  /* ---------- Knowledge centre: fund explorer ---------- */
  var fxTabs = $$('.fx-tab');
  if (fxTabs.length) {
    var RISK = ['Low', 'Low to Moderate', 'Moderate', 'Moderately High', 'High', 'Very High'];
    var needle = $('#rgNeedle'), rgLabel = $('#rgLabel'), rgSegs = $$('.rg');
    var setFx = function (btn, focus) {
      fxTabs.forEach(function (t) {
        var on = t === btn;
        t.classList.toggle('active', on);
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        var panel = document.getElementById(t.getAttribute('aria-controls'));
        if (panel) panel.hidden = !on;
      });
      var L = clamp(+btn.getAttribute('data-level') || 0, 0, 5);
      if (needle) needle.style.transform = 'rotate(' + (L * 30 + 15 - 90) + 'deg)';
      if (rgLabel) rgLabel.textContent = RISK[L];
      rgSegs.forEach(function (s, i) { s.classList.toggle('on', i === L); });
      if (focus) btn.focus();
    };
    fxTabs.forEach(function (t, i) {
      t.addEventListener('click', function () { setFx(t); });
      t.addEventListener('keydown', function (e) {
        var d = (e.key === 'ArrowDown' || e.key === 'ArrowRight') ? 1 : (e.key === 'ArrowUp' || e.key === 'ArrowLeft') ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        setFx(fxTabs[(i + d + fxTabs.length) % fxTabs.length], true);
      });
    });
    setFx(fxTabs[0]);
  }

  /* ---------- Knowledge centre: glossary search ---------- */
  var glInput = $('#glSearch');
  if (glInput) {
    var glItems = $$('#gloss > div'), glEmpty = $('#glEmpty');
    glInput.addEventListener('input', function () {
      var q = glInput.value.trim().toLowerCase(), shown = 0;
      glItems.forEach(function (it) {
        var hit = !q || it.textContent.toLowerCase().indexOf(q) !== -1;
        it.hidden = !hit;
        if (hit) shown++;
      });
      if (glEmpty) glEmpty.hidden = shown !== 0;
    });
  }

  /* ---------- Scroll-driven scenes ---------- */
  // Where the browser supports CSS scroll-driven animations, the hero transition runs on the GPU
  // (styles.css, .sda) and stays in step with the finger; the script then only flips the button state.
  var sda = !reduceMotion && window.CSS && CSS.supports && CSS.supports('animation-timeline: scroll()');
  if (sda) document.documentElement.classList.add('sda');
  var nav = $('#nav');
  var bar = $('.progress span');
  var hero = $('.hero'), heroInner = $('#heroInner'), heroSecond = $('#heroSecond'), cue = $('.scroll-cue');
  var statement = $('.statement');
  var values = $('.values'), track = $('#valuesTrack');
  var path = $('.path'), pathMedia = $('#pathMedia'), pathImg = $('#pathMedia .scene'), layers = $$('#pathMedia .layer'), pathQuote = $('#pathQuote');
  var vh = window.innerHeight, lastY = window.scrollY, ticking = false, navRun = 0;
  // Geometry is measured once (and on resize / load), never inside the scroll frame, so scrolling
  // does not force the browser to recalculate the layout on every frame.
  var geo = { docH: 1, sec: new Map(), groups: [] };
  function absTop(el) { var t = 0; while (el) { t += el.offsetTop; el = el.offsetParent; } return t; }
  function measure() {
    vh = window.innerHeight;
    geo.docH = Math.max(1, document.documentElement.scrollHeight - vh);
    [values, path, hero].forEach(function (el) { if (el) geo.sec.set(el, { top: absTop(el), h: el.offsetHeight }); });
    geo.groups = wordGroups.map(function (g) { return { top: absTop(g.el), h: g.el.offsetHeight, n: -1 }; });
    geo.trackOverflow = track ? Math.max(0, track.scrollWidth - window.innerWidth) : 0;
  }

  function sizeValues() {
    vh = window.innerHeight;
    if (values && track) {
      var overflow = Math.max(0, track.scrollWidth - window.innerWidth);
      values.style.height = (vh + overflow + vh * 0.35) + 'px';
    }
    measure();
  }

  function sectionProgress(el) {
    var g = geo.sec.get(el); if (!g) return 0;
    var total = g.h - vh;
    return total > 0 ? clamp((window.scrollY - g.top) / total, 0, 1) : 0;
  }

  function update() {
    ticking = false;
    var y = window.scrollY;
    bar.style.transform = 'scaleX(' + Math.min(1, y / geo.docH) + ')';

    nav.classList.toggle('scrolled', y > 30);
    // calm hide/show: hide after a real scroll down (60px), show again only after a clear scroll up (90px)
    // or near the top, so the small bounce when a phone scroll stops does not bring the bar back
    var dy = y - lastY;
    if ((dy > 0) !== (navRun > 0)) navRun = 0;
    navRun += dy;
    if (menu.classList.contains('open') || y < vh * 0.6) nav.classList.remove('hidden');
    else if (navRun > 60) nav.classList.add('hidden');
    else if (navRun < -90) nav.classList.remove('hidden');
    lastY = y;

    // Values horizontal pin (values page)
    if (values && track) {
      var vp = sectionProgress(values);
      var vOverflow = geo.trackOverflow;
      track.style.transform = 'translate3d(' + (-vOverflow * range(vp, 0.05, 0.95)) + 'px,0,0)';
    }

    // Sunrise scene expands (values page)
    if (path && pathMedia) {
      if (reduceMotion) {
        pathMedia.style.clipPath = 'none'; pathImg.style.transform = 'none'; pathQuote.style.opacity = 1;
      } else {
        var pp = sectionProgress(path);
        var e = range(pp, 0, 0.55);
        var ease = 1 - Math.pow(1 - e, 3);
        var iy = 18 * (1 - ease), ix = 22 * (1 - ease), rad = 40 * (1 - ease);
        pathMedia.style.clipPath = 'inset(' + iy + '% ' + ix + '% round ' + rad + 'px)';
        pathImg.style.transform = 'scale(' + (1.15 - 0.15 * ease) + ')';
        var drift = range(pp, 0.55, 1);
        layers.forEach(function (l) {
          var d = +l.getAttribute('data-depth') || 0;
          l.style.transform = 'translateY(' + ((1 - ease) * d - drift * d * 0.25) + 'px)';
        });
        var q = range(pp, 0.45, 0.7);
        pathQuote.style.opacity = q;
        pathQuote.style.transform = 'translateY(' + ((1 - q) * 40) + 'px)';
      }
    }

    if (!hero) return;

    if (reduceMotion) {
      heroSecond.style.opacity = 1; heroSecond.classList.add('on');
      heroInner.style.opacity = 0;
      words.forEach(function (w) { w.classList.add('lit'); });
      return;
    }

    // Hero: logo shrinks & fades, tagline rises in
    var hp = sectionProgress(hero);
    var out = range(hp, 0.05, 0.42), inn = range(hp, 0.42, 0.72);
    if (!sda) {
      heroInner.style.transform = 'translateY(' + (-out * 60) + 'px) scale(' + (1 - out * 0.22) + ')';
      heroInner.style.opacity = 1 - out;
      heroSecond.style.opacity = inn;
      heroSecond.style.transform = 'translateY(' + ((1 - inn) * 50) + 'px) scale(' + (0.96 + inn * 0.04) + ')';
    }
    var cueO = 1 - range(hp, 0, 0.12);
    if (cueO !== cue._o) { cue.style.opacity = cueO; cue._o = cueO; }
    if ((inn > 0.5) !== heroSecond.classList.contains('on')) heroSecond.classList.toggle('on', inn > 0.5);

    // Statement words light up
    wordGroups.forEach(function (g, k) {
      var m = geo.groups[k]; if (!m) return;
      var top = m.top - y;
      var sp = clamp((vh * 0.85 - top) / (m.h + vh * 0.35), 0, 1);
      var n = Math.round(sp * g.list.length);
      if (n === m.n) return;                                   // only touch words that change
      var a = Math.min(n, m.n < 0 ? 0 : m.n), b = Math.max(n, m.n < 0 ? g.list.length : m.n);
      for (var i = a; i < b; i++) g.list[i].classList.toggle('lit', i < n);
      m.n = n;
    });
  }

  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
  window.addEventListener('scroll', onScroll, { passive: true });
  var rz; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { sizeValues(); onScroll(); }, 120); });
  if ('ResizeObserver' in window) { var ro, roT; ro = new ResizeObserver(function () { clearTimeout(roT); roT = setTimeout(function () { measure(); onScroll(); }, 200); }); ro.observe(document.body); }
  window.addEventListener('load', function () { sizeValues(); update(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { sizeValues(); update(); });
  sizeValues(); update();

  /* ---------- Service card spotlight ---------- */
  $$('.svc').forEach(function (c) {
    c.addEventListener('pointermove', function (e) {
      var r = c.getBoundingClientRect();
      c.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%');
      c.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%');
    });
  });

  /* ---------- Money formatting (lakhs / crores) ---------- */
  function trimNum(n) { return n.toFixed(2).replace(/\.?0+$/, ''); }
  function short(x) {
    x = Math.round(x);
    if (x >= 1e7) return '₹' + trimNum(x / 1e7) + ' Cr';
    if (x >= 1e5) return '₹' + trimNum(x / 1e5) + ' L';
    return '₹' + x.toLocaleString('en-IN');
  }
  function full(x) { return '₹' + Math.round(x).toLocaleString('en-IN'); }
  function inWords(x) {
    x = Math.round(x);
    if (x >= 1e7) return trimNum(x / 1e7) + ' crore';
    if (x >= 1e5) return trimNum(x / 1e5) + ' lakh';
    return x.toLocaleString('en-IN') + ' rupees';
  }

  /* ---------- Calculator ---------- */
  var mode = 'sip';
  var el = {
    sipAmt: $('#sipAmt'), lumpAmt: $('#lumpAmt'), goalAmt: $('#goalAmt'), yrs: $('#yrs'), rate: $('#rate'),
    sipAmtOut: $('#sipAmtOut'), lumpAmtOut: $('#lumpAmtOut'), goalAmtOut: $('#goalAmtOut'), yrsOut: $('#yrsOut'), rateOut: $('#rateOut'),
    resLabel: $('#resLabel'), resBig: $('#resBig'), resWords: $('#resWords'), resInv: $('#resInv'), resGain: $('#resGain'),
    rowInvLabel: $('#rowInvLabel'), barInv: $('#barInv'), cta: $('#calcCta')
  };
  var tabs = $$('.tab'), pill = $('.tab-pill');

  function fillRange(input) {
    var p = (input.value - input.min) / (input.max - input.min) * 100;
    input.style.setProperty('--p', p + '%');
  }

  function sipFV(P, ratePct, years) {
    var i = ratePct / 100 / 12, n = years * 12;
    return i === 0 ? P * n : P * ((Math.pow(1 + i, n) - 1) / i) * (1 + i);
  }

  function calc() {
    var yrs = +el.yrs.value, rate = +el.rate.value;
    el.yrsOut.textContent = yrs + (yrs === 1 ? ' year' : ' years');
    el.rateOut.textContent = rate + '%';
    el.sipAmtOut.textContent = short(+el.sipAmt.value);
    el.lumpAmtOut.textContent = short(+el.lumpAmt.value);
    el.goalAmtOut.textContent = short(+el.goalAmt.value);
    [el.sipAmt, el.lumpAmt, el.goalAmt, el.yrs, el.rate].forEach(fillRange);

    var invested, total, msg;
    if (mode === 'sip') {
      var P = +el.sipAmt.value;
      invested = P * yrs * 12;
      total = sipFV(P, rate, yrs);
      el.resLabel.textContent = 'Estimated value';
      el.rowInvLabel.textContent = 'Amount invested';
      el.resBig.textContent = short(total);
      el.resWords.textContent = full(total) + ' · about ' + inWords(total);
      msg = 'Hi SAMRIV, I want to plan a SIP of ' + short(P) + ' per month for ' + yrs + ' years.';
    } else if (mode === 'lump') {
      var L = +el.lumpAmt.value;
      invested = L;
      total = L * Math.pow(1 + rate / 100, yrs);
      el.resLabel.textContent = 'Estimated value';
      el.rowInvLabel.textContent = 'Amount invested';
      el.resBig.textContent = short(total);
      el.resWords.textContent = full(total) + ' · about ' + inWords(total);
      msg = 'Hi SAMRIV, I want to invest a lumpsum of ' + short(L) + ' for ' + yrs + ' years.';
    } else {
      var G = +el.goalAmt.value;
      var perRupee = sipFV(1, rate, yrs);
      var need = G / perRupee;
      invested = need * yrs * 12;
      total = G;
      el.resLabel.textContent = 'Monthly SIP needed';
      el.rowInvLabel.textContent = 'Total you invest';
      el.resBig.textContent = short(need);
      el.resWords.textContent = 'to reach ' + short(G) + ' in ' + yrs + (yrs === 1 ? ' year' : ' years');
      msg = 'Hi SAMRIV, I want to build ' + short(G) + ' in ' + yrs + ' years. Please help me plan it.';
    }
    var gain = Math.max(0, total - invested);
    el.resInv.textContent = short(invested);
    el.resGain.textContent = short(gain);
    el.barInv.style.width = clamp(invested / total * 100, 2, 100) + '%';
    el.cta.href = 'https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(msg);
  }

  function setMode(m) {
    mode = m;
    tabs.forEach(function (t, i) {
      var on = t.getAttribute('data-mode') === m;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', String(on));
      if (on) pill.style.transform = 'translateX(' + (i * 100) + '%)';
    });
    $$('.field[data-show]').forEach(function (f) { f.classList.toggle('hide', f.getAttribute('data-show') !== m); });
    calc();
  }
  if (el.sipAmt) {
    tabs.forEach(function (t) { t.addEventListener('click', function () { setMode(t.getAttribute('data-mode')); }); });
    [el.sipAmt, el.lumpAmt, el.goalAmt, el.yrs, el.rate].forEach(function (i) { i.addEventListener('input', calc); });
    setMode('sip');
  }

  /* ---------- Contact form -> WhatsApp ---------- */
  var form = $('#contactForm'), err = $('#formErr');
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    var d = new FormData(form);
    var name = (d.get('name') || '').trim();
    var phone = (d.get('phone') || '').replace(/[^\d+]/g, '');
    if (!name) { err.textContent = 'Please enter your name.'; return; }
    if (phone.replace(/\D/g, '').length < 10) { err.textContent = 'Please enter a valid 10-digit mobile number.'; return; }
    err.textContent = '';
    var text = 'Hi SAMRIV Capital Services,\n\nName: ' + name + '\nMobile: ' + phone + '\nCity: ' + d.get('city') +
      '\nInterested in: ' + d.get('interest') + (d.get('msg') ? '\nMessage: ' + String(d.get('msg')).trim() : '');
    var url = 'https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(text);
    if (window.samrivLead) window.samrivLead({ source: 'Call-back form', name: name, phone: phone, details: 'City: ' + d.get('city') + ', interested in: ' + d.get('interest') + (d.get('msg') ? ', message: ' + String(d.get('msg')).trim().slice(0, 300) : '') });
    var win = null;
    try { win = window.open(url, '_blank'); } catch (x) {}
    if (!win) {
      err.innerHTML = '';
      var a = document.createElement('a');
      a.href = url; a.target = '_blank'; a.rel = 'noopener';
      a.className = 'link-arrow';
      a.textContent = 'Tap here to open WhatsApp →';
      err.appendChild(a);
    }
  });
})();
