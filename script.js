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
  }
  burger.addEventListener('click', function () { setMenu(burger.getAttribute('aria-expanded') !== 'true'); });
  $$('a', menu).forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });

  /* ---------- Tools menu (desktop) ---------- */
  $$('.nav-drop').forEach(function (d) {
    var btn = $('.nav-drop-btn', d), closeT;
    function set(open) { d.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open)); }
    btn.addEventListener('click', function (e) { e.stopPropagation(); set(!d.classList.contains('open')); });
    d.addEventListener('mouseenter', function () { if (matchMedia('(hover: hover)').matches) { clearTimeout(closeT); set(true); } });
    d.addEventListener('mouseleave', function () { if (matchMedia('(hover: hover)').matches) closeT = setTimeout(function () { set(false); }, 180); });
    document.addEventListener('click', function (e) { if (!d.contains(e.target)) set(false); });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') { set(false); btn.focus(); } });
  });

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
  var nav = $('#nav');
  var bar = $('.progress span');
  var hero = $('.hero'), heroInner = $('#heroInner'), heroSecond = $('#heroSecond'), cue = $('.scroll-cue');
  var statement = $('.statement');
  var values = $('.values'), track = $('#valuesTrack');
  var path = $('.path'), pathMedia = $('#pathMedia'), pathImg = $('#pathMedia .scene'), layers = $$('#pathMedia .layer'), pathQuote = $('#pathQuote');
  var vh = window.innerHeight, lastY = window.scrollY, ticking = false;

  function sizeValues() {
    vh = window.innerHeight;
    if (!values || !track) return;
    var overflow = Math.max(0, track.scrollWidth - window.innerWidth);
    values.style.height = (vh + overflow + vh * 0.35) + 'px';
  }

  function sectionProgress(el) {
    var r = el.getBoundingClientRect();
    var total = el.offsetHeight - vh;
    return total > 0 ? clamp(-r.top / total, 0, 1) : 0;
  }

  function update() {
    ticking = false;
    var y = window.scrollY;
    var docH = document.documentElement.scrollHeight - vh;
    bar.style.transform = 'scaleX(' + (docH > 0 ? y / docH : 0) + ')';

    nav.classList.toggle('scrolled', y > 30);
    if (!menu.classList.contains('open')) nav.classList.toggle('hidden', y > vh * 1.2 && y > lastY + 4);
    if (y < lastY - 4) nav.classList.remove('hidden');
    lastY = y;

    // Values horizontal pin (values page)
    if (values && track) {
      var vp = sectionProgress(values);
      var vOverflow = Math.max(0, track.scrollWidth - window.innerWidth);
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
    var out = range(hp, 0.05, 0.42);
    heroInner.style.transform = 'translateY(' + (-out * 60) + 'px) scale(' + (1 - out * 0.22) + ')';
    heroInner.style.opacity = 1 - out;
    heroInner.style.filter = 'blur(' + (out * 8) + 'px)';
    cue.style.opacity = 1 - range(hp, 0, 0.12);
    var inn = range(hp, 0.42, 0.72);
    heroSecond.style.opacity = inn;
    heroSecond.style.transform = 'translateY(' + ((1 - inn) * 50) + 'px) scale(' + (0.96 + inn * 0.04) + ')';
    heroSecond.classList.toggle('on', inn > 0.5);

    // Statement words light up
    wordGroups.forEach(function (g) {
      var r = g.el.getBoundingClientRect();
      var sp = clamp((vh * 0.85 - r.top) / (r.height + vh * 0.35), 0, 1);
      var n = Math.round(sp * g.list.length);
      for (var i = 0; i < g.list.length; i++) g.list[i].classList.toggle('lit', i < n);
    });
  }

  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', function () { sizeValues(); onScroll(); });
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
