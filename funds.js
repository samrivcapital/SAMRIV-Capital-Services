/* SAMRIV Capital Services – Fund lookup (fund.html) and Compare funds (compare.html).
 * Regular plans, Growth option only. Data: data/funds.json (refreshed every night from AMFI)
 * and data/nav/<code>.json (month-end NAV history). */
(function () {
  'use strict';
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var PAGE = document.body.getAttribute('data-page');
  var V = '?v=' + new Date().toISOString().slice(0, 10);          // refresh the data at least daily
  var IDX = null, BY = {}, CATS = {}, COL = {};
  // costs and risk ratios (3 years of monthly returns, measured against the category average)
  var RATIOS = [
    { k: 'ter', name: 'Expense ratio (TER)', low: true, fmt: function (v) { return v == null ? '–' : v.toFixed(2) + '%'; }, help: 'Yearly cost of the Regular plan, already taken out of the NAV. Lower is better.' },
    { k: 'sd', name: 'Volatility (std. deviation)', low: true, fmt: function (v) { return v == null ? '–' : v.toFixed(1) + '%'; }, help: 'How much returns swing up and down in a year. Lower means a smoother ride.' },
    { k: 'sharpe', name: 'Sharpe ratio', fmt: function (v) { return v == null ? '–' : v.toFixed(2); }, help: 'Extra return earned for each unit of risk taken. Higher is better.' },
    { k: 'sortino', name: 'Sortino ratio', fmt: function (v) { return v == null ? '–' : v.toFixed(2); }, help: 'Like Sharpe, but counts only the falls. Higher is better.' },
    { k: 'beta', name: 'Beta', none: true, fmt: function (v) { return v == null ? '–' : v.toFixed(2); }, help: 'How much the fund moves when its category moves. 1 = same; below 1 = moves less.' },
    { k: 'alpha', name: 'Alpha (yearly)', color: true, fmt: function (v) { return v == null ? '–' : (v > 0 ? '+' : '') + v.toFixed(2) + '%'; }, help: 'Return above what its risk level would suggest, against the category average. Higher is better.' },
    { k: 'mdd', name: 'Worst fall (3 years)', color: true, fmt: function (v) { return v == null ? '–' : v.toFixed(1) + '%'; }, help: 'The biggest drop from a high, using month-end NAVs. Smaller fall is better.' },
    { k: 'upc', name: 'Up-market capture', fmt: function (v) { return v == null ? '–' : v + '%'; }, help: 'Share of the category’s gains the fund captured in rising months. Higher is better.' },
    { k: 'dnc', name: 'Down-market capture', low: true, fmt: function (v) { return v == null ? '–' : v + '%'; }, help: 'Share of the category’s losses the fund suffered in falling months. Lower is better.' }
  ];
  var CATX = {};
  function catRatio(cat, k) {
    var key = cat + '|' + k; if (key in CATX) return CATX[key];
    var v = IDX.list.filter(function (f) { return f.cat === cat && f.x[k] != null; }).map(function (f) { return f.x[k]; });
    return (CATX[key] = v.length >= 3 ? v.reduce(function (a, b) { return a + b; }, 0) / v.length : null);
  }
  var PER = [['1m', '1 month'], ['3m', '3 months'], ['6m', '6 months'], ['1y', '1 year'], ['3y', '3 years'], ['5y', '5 years'], ['10y', '10 years']];
  var COLORS = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8'];

  /* ---------- formatting ---------- */
  function inr(n, d) { return '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: d == null ? 0 : d, minimumFractionDigits: d || 0 }); }
  function short(n) { var a = Math.abs(n); if (a >= 1e7) return '₹' + (n / 1e7).toFixed(2) + ' Cr'; if (a >= 1e5) return '₹' + (n / 1e5).toFixed(2) + ' L'; return inr(n); }
  function pct(v, sign) { return v == null || !isFinite(v) ? '–' : (sign && v > 0 ? '+' : '') + v.toFixed(2) + '%'; }
  function dateTxt(iso) { var d = new Date(iso + 'T00:00:00'); return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function mon(ym) { var p = ym.split('-'); return new Date(+p[0], +p[1] - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  /* ---------- data ---------- */
  function loadIndex() {
    if (IDX) return Promise.resolve(IDX);
    return fetch('data/funds.json' + V).then(function (r) { if (!r.ok) throw new Error('data'); return r.json(); }).then(function (j) {
      j.cols.forEach(function (c, i) { COL[c] = i; });
      CATS = j.categories;
      IDX = j;
      j.list = j.funds.map(function (a) {
        var f = { code: a[COL.code], name: a[COL.name], amc: a[COL.amc], cat: a[COL.cat], nav: a[COL.nav], date: a[COL.date], r: {}, rank: {} };
        PER.forEach(function (p) { f.r[p[0]] = a[COL[p[0]]]; });
        ['1y', '3y', '5y'].forEach(function (k) { f.rank[k] = a[COL['rank' + k]]; });
        f.x = {}; ['1d', '1w', 'ter', 'sd', 'sharpe', 'sortino', 'beta', 'alpha', 'mdd', 'upc', 'dnc'].forEach(function (k) { f.x[k] = COL[k] == null ? null : a[COL[k]]; });
        f.key = (f.name + ' ' + f.amc + ' ' + f.cat).toLowerCase().replace(/[^a-z0-9& ]+/g, ' ');
        BY[f.code] = f;
        return f;
      });
      return j;
    });
  }
  var seriesCache = {};
  function loadSeries(code) {
    if (seriesCache[code]) return seriesCache[code];
    seriesCache[code] = fetch('data/nav/' + code + '.json' + V).then(function (r) { return r.ok ? r.json() : { s: [] }; }).then(function (j) {
      var f = BY[code], s = (j.s || []).slice();
      if (f && (!s.length || s[s.length - 1][0] < f.date.slice(0, 7))) s.push([f.date.slice(0, 7), f.nav, true]);   // add the latest NAV as the last point
      return s;
    });
    return seriesCache[code];
  }
  function search(q, limit) {
    var words = q.toLowerCase().replace(/[^a-z0-9& ]+/g, ' ').split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    var out = IDX.list.filter(function (f) { return words.every(function (w) { return f.key.indexOf(w) >= 0; }); });
    out.sort(function (a, b) { return (b.name.toLowerCase().indexOf(words[0]) === 0) - (a.name.toLowerCase().indexOf(words[0]) === 0) || a.name.length - b.name.length; });
    return out.slice(0, limit || 8);
  }

  /* ---------- analytics on month-end NAVs ---------- */
  function calendarYears(s) {
    var byYear = {}; s.forEach(function (p) { byYear[p[0].slice(0, 4)] = p; });            // last point of each year
    var years = Object.keys(byYear).sort(), out = [];
    for (var i = 1; i < years.length; i++) {
      var prev = byYear[years[i - 1]], cur = byYear[years[i]];
      if (prev[0].slice(5) !== '12') continue;                                               // need a full year
      var r = (cur[1] / prev[1] - 1) * 100; if (r > -80 && r < 300) out.push({ y: years[i], r: r, partial: cur[0].slice(5) !== '12' || cur[2] });
    }
    return out;
  }
  function drawdown(s) {
    var peak = s[0] ? s[0][1] : 0, peakAt = s[0] ? s[0][0] : '', worst = 0, w = null;
    s.forEach(function (p) { if (p[1] > peak) { peak = p[1]; peakAt = p[0]; } var dd = (p[1] / peak - 1) * 100; if (dd < worst) { worst = dd; w = { from: peakAt, to: p[0], peak: peak } } });
    if (!w) return null;
    var rec = null, after = false;
    s.forEach(function (p) { if (p[0] === w.to) after = true; else if (after && rec === null && p[1] >= w.peak) rec = p[0]; });
    return { fall: worst, from: w.from, to: w.to, back: rec };
  }
  function monthsBetween(a, b) { var x = a.split('-'), y = b.split('-'); return (+y[0] - +x[0]) * 12 + (+y[1] - +x[1]); }
  function sip(s, years, amt) {
    amt = amt || 10000;
    var n = years * 12; if (s.length < n + 1) return null;
    var pts = s.slice(-(n + 1)), units = 0, flows = [];
    for (var i = 0; i < n; i++) { units += amt / pts[i][1]; flows.push([i, -amt]); }
    var value = units * pts[n][1]; flows.push([n, value]);
    var lo = -0.9, hi = 1;                                                                    // monthly IRR by bisection
    function npv(r) { return flows.reduce(function (t, f) { return t + f[1] / Math.pow(1 + r / 12, f[0]); }, 0); }
    for (var k = 0; k < 200; k++) { var mid = (lo + hi) / 2; if (npv(mid) > 0) lo = mid; else hi = mid; }
    var annual = (Math.pow(1 + (lo + hi) / 2 / 12, 12) - 1) * 100;
    return { invested: amt * n, value: value, xirr: annual };
  }

  /* ---------- chart: growth of ₹10,000 ---------- */
  var NS = 'http://www.w3.org/2000/svg';
  function sv(n, a, p) { var e = document.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; }
  function nice(lo, hi) { var span = hi - lo, step = Math.pow(10, Math.floor(Math.log10(span / 4))); [1, 2, 2.5, 5, 10].some(function (m) { if (span / (step * m) <= 5) { step *= m; return true; } }); return { lo: Math.floor(lo / step) * step, hi: Math.ceil(hi / step) * step, step: step }; }
  function growthChart(box, list, opts) {
    opts = opts || {};
    // list: [{name, cls, pts:[[ym, value]]}] – all series start at ₹10,000 on the same month
    var svg = box.querySelector('svg'), tip = box.querySelector('.fl-tip'), W = box.clientWidth || 640, H = innerWidth < 600 ? 230 : 290;
    var M = { l: 58, r: 14, t: 12, b: 28 }, iw = W - M.l - M.r, ih = H - M.t - M.b;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('height', H); svg.innerHTML = '';
    var months = list[0].pts.map(function (p) { return p[0]; }), n = months.length;
    var lo = Infinity, hi = -Infinity; list.forEach(function (s) { s.pts.forEach(function (p) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }); });
    var sc = nice(opts.noRef ? Math.max(0, lo) : Math.min(lo, 10000), hi);
    var X = function (i) { return M.l + (n > 1 ? i / (n - 1) * iw : 0); }, Y = function (v) { return M.t + ih - (v - sc.lo) / (sc.hi - sc.lo) * ih; };
    for (var g = sc.lo; g <= sc.hi + 1; g += sc.step) {
      sv('line', { x1: M.l, x2: W - M.r, y1: Y(g), y2: Y(g), class: g === sc.lo ? 'base' : 'grid' }, svg);
      sv('text', { x: M.l - 8, y: Y(g) + 4, 'text-anchor': 'end', class: 'tick' }, svg).textContent = short(g).replace('.00', '');
    }
    var every = Math.max(1, Math.round(n / (innerWidth < 600 ? 4 : 6)));
    for (var i = 0; i < n; i += every) sv('text', { x: X(i), y: H - 8, 'text-anchor': 'middle', class: 'tick' }, svg).textContent = mon(months[i]);
    if (!opts.noRef) sv('line', { x1: M.l, x2: W - M.r, y1: Y(10000), y2: Y(10000), class: 'ref' }, svg);
    list.forEach(function (s) {
      sv('polyline', { points: s.pts.map(function (p, i) { return X(i) + ',' + Y(p[1]); }).join(' '), class: 'ln ' + s.cls }, svg);
      var e = s.pts[n - 1]; sv('circle', { cx: X(n - 1), cy: Y(e[1]), r: 4.5, class: 'dot ' + s.cls }, svg);
    });
    var cross = sv('line', { y1: M.t, y2: M.t + ih, class: 'cross', visibility: 'hidden' }, svg);
    var hit = sv('rect', { x: M.l, y: M.t, width: iw, height: ih, fill: 'transparent' }, svg), touched = 0;
    function show(cx) {
      var i = Math.max(0, Math.min(n - 1, Math.round((cx - M.l) / iw * (n - 1))));
      cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('visibility', 'visible');
      tip.innerHTML = ''; tip.appendChild(el('b', '', mon(months[i])));
      list.slice().sort(function (a, b) { return b.pts[i][1] - a.pts[i][1]; }).forEach(function (s) {
        var d = el('div'); d.appendChild(el('i', 'sw ' + s.cls)); d.appendChild(el('span', '', s.label || s.name)); d.appendChild(el('em', '', short(s.pts[i][1]))); tip.appendChild(d);
      });
      tip.hidden = false;
      var bw = box.clientWidth, left = X(i) / W * bw + 12; if (left + tip.offsetWidth > bw) left = X(i) / W * bw - tip.offsetWidth - 12;
      tip.style.left = Math.max(0, left) + 'px';
    }
    function hide() { cross.setAttribute('visibility', 'hidden'); tip.hidden = true; }
    function pos(ev) { var rc = svg.getBoundingClientRect(), p = ev.touches ? ev.touches[0] : ev; return (p.clientX - rc.left) / rc.width * W; }
    hit.addEventListener('mousemove', function (ev) { if (Date.now() - touched > 800) show(pos(ev)); });
    hit.addEventListener('mouseleave', function () { if (Date.now() - touched > 800) hide(); });
    hit.addEventListener('touchstart', function (ev) { touched = Date.now(); show(pos(ev)); }, { passive: true });
    hit.addEventListener('touchmove', function (ev) { touched = Date.now(); show(pos(ev)); }, { passive: true });
  }
  function rebase(s, startYm) {
    var i = 0; while (i < s.length && s[i][0] < startYm) i++;
    var base = s[i] ? s[i][1] : 1;
    return s.slice(i).map(function (p) { return [p[0], 10000 * p[1] / base]; });
  }
  function startFor(range, lastYm, firstYm) {
    if (range === 'max') return firstYm;
    var y = +lastYm.slice(0, 4) - +range, m = lastYm.slice(5);
    var s = y + '-' + m; return s < firstYm ? firstYm : s;
  }

  /* ---------- search box (combobox) ---------- */
  function searchBox(input, list, onPick) {
    var active = -1, items = [];
    function close() { list.hidden = true; input.setAttribute('aria-expanded', 'false'); active = -1; }
    function render() {
      items = search(input.value, 8); list.innerHTML = '';
      if (!input.value.trim()) return close();
      if (!items.length) { var li = el('li', 'none', 'No Regular-plan fund found. Try a shorter name, e.g. “parag flexi”.'); list.appendChild(li); }
      items.forEach(function (f, i) {
        var li = el('li'); li.id = input.id + '-o' + i; li.setAttribute('role', 'option');
        li.appendChild(el('b', '', f.name)); li.appendChild(el('span', '', f.amc + ' · ' + f.cat));
        li.addEventListener('mousedown', function (e) { e.preventDefault(); pick(f); });
        list.appendChild(li);
      });
      list.hidden = false; input.setAttribute('aria-expanded', 'true');
    }
    function pick(f) { close(); input.value = ''; onPick(f); }
    function move(d) { if (!items.length) return; active = (active + d + items.length) % items.length; Array.prototype.forEach.call(list.children, function (c, i) { c.classList.toggle('on', i === active); }); input.setAttribute('aria-activedescendant', input.id + '-o' + active); }
    input.addEventListener('input', render);
    input.addEventListener('focus', function () { if (input.value) render(); });
    input.addEventListener('blur', function () { setTimeout(close, 120); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); move(1); } else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
      else if (e.key === 'Enter') { e.preventDefault(); if (items[active >= 0 ? active : 0]) pick(items[active >= 0 ? active : 0]); } else if (e.key === 'Escape') close();
    });
  }
  function quartile(rk) { if (!rk) return null; return Math.min(4, Math.ceil(rk[0] / rk[1] * 4)); }
  function rankTxt(rk) { return rk ? rk[0] + ' of ' + rk[1] : '–'; }
  function waLink(text) { return 'https://wa.me/918690442078?text=' + encodeURIComponent(text); }
  function fail(box) { box.innerHTML = '<p class="fl-empty">Fund data could not be loaded just now. Please refresh the page in a minute.</p>'; }

  /* ================================================= FUND LOOKUP ================================================= */
  function fundPage() {
    var main = $('#flMain'), range = '5';
    loadIndex().then(function () {
      $('#flAsOf').textContent = 'NAVs as of ' + dateTxt(IDX.asOf) + ' · ' + IDX.list.length.toLocaleString('en-IN') + ' Regular-plan funds · updated every night from AMFI';
      searchBox($('#flSearch'), $('#flList'), function (f) { open(f.code, true); });
      var picks = $('#flPicks');
      ['parag parikh flexi', 'hdfc balanced advantage', 'nippon india small cap', 'icici prudential large cap', 'sbi contra', 'hdfc liquid'].forEach(function (q) {
        var f = search(q, 1)[0]; if (!f) return;
        var b = el('button', 'chip', f.name.replace(/ Fund$/i, '')); b.type = 'button'; b.addEventListener('click', function () { open(f.code, true); }); picks.appendChild(b);
      });
      var code = +(new URLSearchParams(location.search).get('code') || 0);
      if (BY[code]) open(code, false);
    }, function () { fail(main); });

    function open(code, push) {
      var f = BY[code]; if (!f) return;
      if (push) try { history.pushState(null, '', '?code=' + code); } catch (e) {}
      document.title = f.name + ' | Fund lookup | SAMRIV Capital Services';
      $('#flIntro').hidden = true; main.hidden = false;
      var c = CATS[f.cat] || { avg: {}, ranked: false };
      $('#fName').textContent = f.name;
      $('#fMeta').textContent = f.amc + ' · ' + f.cat + ' · Regular plan · Growth';
      $('#fNav').textContent = inr(f.nav, 2);
      $('#fNavDate').textContent = 'NAV on ' + dateTxt(f.date);
      $('#fCompare').href = 'compare.html?f=' + code;
      $('#fWa').href = waLink('Hi SAMRIV, I looked up ' + f.name + ' on your website. Can you help me understand if it suits me?');
      // tiles
      var tiles = $('#fTiles'); tiles.innerHTML = '';
      [['1y', '1 year'], ['3y', '3 years · yearly'], ['5y', '5 years · yearly']].forEach(function (p) {
        var t = el('div', 'fl-tile'); t.appendChild(el('small', '', p[1]));
        var v = f.r[p[0]]; var b = el('b', v == null ? '' : v >= 0 ? 'pos' : 'neg', pct(v)); t.appendChild(b);
        var avg = c.avg[p[0]]; t.appendChild(el('span', '', avg == null ? 'Category: –' : 'Category avg ' + pct(avg)));
        tiles.appendChild(t);
      });
      // returns table
      var tb = $('#fReturns tbody'); tb.innerHTML = '';
      PER.forEach(function (p) {
        var v = f.r[p[0]]; if (v == null && c.avg[p[0]] == null) return;
        var tr = el('tr'); tr.appendChild(el('th', '', p[1]));
        tr.appendChild(el('td', v == null ? '' : v >= 0 ? 'pos' : 'neg', pct(v)));
        tr.appendChild(el('td', '', pct(c.avg[p[0]])));
        var td = el('td'); var rk = f.rank[p[0]];
        if (rk) { var q = quartile(rk); td.appendChild(el('span', 'qchip q' + q, 'Q' + q)); td.appendChild(document.createTextNode(' ' + rankTxt(rk))); } else td.textContent = ['1y', '3y', '5y'].indexOf(p[0]) < 0 ? '' : c.ranked ? '–' : 'Not ranked';
        tr.appendChild(td); tb.appendChild(tr);
      });
      var rt = $('#fRatios tbody');
      if (rt) {
        rt.innerHTML = '';
        RATIOS.forEach(function (m) {
          var v = f.x[m.k], av = catRatio(f.cat, m.k);
          if (v == null && av == null) return;
          var tr = el('tr'); var th = el('th', '', m.name); th.appendChild(el('span', 'fl-help', m.help)); tr.appendChild(th);
          var better = v == null || av == null || m.none ? '' : (m.low ? v <= av : v >= av) ? 'pos' : 'neg';
          tr.appendChild(el('td', better, m.fmt(v))); tr.appendChild(el('td', '', m.fmt(av == null ? null : m.k === 'upc' || m.k === 'dnc' ? Math.round(av) : av)));
          rt.appendChild(tr);
        });
        $('#fRatiosWrap').hidden = !rt.children.length;
      }
      $('#fRankNote').textContent = c.ranked ? 'Rank compares Regular-plan funds in the same category. Q1 = top 25%.' : 'Funds in “' + f.cat + '” follow different themes or indices, so they are not ranked against each other.';
      // history-based sections
      $('#fChart').classList.add('loading');
      loadSeries(code).then(function (s) {
        $('#fChart').classList.remove('loading');
        if (s.length < 3) { $('#fHist').hidden = true; return; }
        $('#fHist').hidden = false;
        drawGrowth(f, s);
        // calendar years
        var cy = calendarYears(s).slice(-8), cyBox = $('#fYears'); cyBox.innerHTML = '';
        var mx = Math.max.apply(null, cy.map(function (x) { return Math.abs(x.r); }).concat([1]));
        cy.forEach(function (x) {
          var row = el('div', 'yr'); row.appendChild(el('span', 'yl', x.y + (x.partial ? ' (so far)' : '')));
          var bar = el('div', 'yb'); var fill = el('i', x.r >= 0 ? 'pos' : 'neg'); fill.style.width = Math.abs(x.r) / mx * 50 + '%'; fill.style[x.r >= 0 ? 'left' : 'right'] = '50%'; bar.appendChild(fill);
          row.appendChild(bar); row.appendChild(el('b', x.r >= 0 ? 'pos' : 'neg', pct(x.r, true))); cyBox.appendChild(row);
        });
        $('#fYearsWrap').hidden = !cy.length;
        // SIP
        var st = $('#fSip tbody'); st.innerHTML = '';
        [1, 3, 5, 10].forEach(function (y) {
          var r = sip(s, y); if (!r) return;
          var tr = el('tr'); tr.appendChild(el('th', '', y + (y === 1 ? ' year' : ' years')));
          tr.appendChild(el('td', '', short(r.invested))); tr.appendChild(el('td', '', short(r.value))); tr.appendChild(el('td', r.xirr >= 0 ? 'pos' : 'neg', pct(r.xirr)));
          st.appendChild(tr);
        });
        $('#fSipWrap').hidden = !st.children.length;
        // worst fall
        var dd = drawdown(s), box = $('#fFall');
        if (dd && dd.fall < -1) {
          box.innerHTML = '';
          box.appendChild(el('b', 'neg', pct(dd.fall)));
          box.appendChild(el('p', '', 'Biggest fall from a high, between ' + mon(dd.from) + ' and ' + mon(dd.to) + '. ' + (dd.back ? 'It got back above that high by ' + mon(dd.back) + ', ' + monthsBetween(dd.to, dd.back) + ' months after the low.' : 'It has not yet got back to that high.')));
          $('#fFallWrap').hidden = false;
        } else $('#fFallWrap').hidden = true;
        $('#fSince').textContent = 'History from ' + mon(s[0][0]) + ', using month-end NAVs.';
      });
      window.scrollTo({ top: $('#flTop').offsetTop - 80, behavior: push ? 'smooth' : 'auto' });
    }
    function drawGrowth(f, s) {
      var last = s[s.length - 1][0], first = s[0][0];
      Array.prototype.forEach.call(document.querySelectorAll('#fRange button'), function (b) {
        var r = b.getAttribute('data-r'); b.disabled = r !== 'max' && startFor(r, last, first) === first && monthsBetween(first, last) < +r * 12;
        b.classList.toggle('on', r === range);
        b.onclick = function () { range = r; drawGrowth(f, s); };
      });
      var pts = rebase(s, startFor(range, last, first));
      growthChart($('#fChart'), [{ name: f.name, label: 'Value of ₹10,000', cls: 'c1', pts: pts }]);
      var e = pts[pts.length - 1][1];
      $('#fGrowthTxt').textContent = '₹10,000 invested in ' + mon(pts[0][0]) + ' would be about ' + short(e) + ' now.';
    }
    window.addEventListener('popstate', function () { var code = +(new URLSearchParams(location.search).get('code') || 0); if (BY[code]) open(code, false); else { main.hidden = true; $('#flIntro').hidden = false; } });
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { var code = +(new URLSearchParams(location.search).get('code') || 0); if (BY[code] && !main.hidden) loadSeries(code).then(function (s) { if (s.length > 2) drawGrowth(BY[code], s); }); }, 200); });
  }

  /* ================================================= COMPARE ================================================= */
  var MAXF = 8;
  function comparePage() {
    var picked = [], range = '5', cats = [], crange = '5', sortKey = '3y', sortDir = -1, sel = [];
    var tabs = ['funds', 'cats', 'within'];
    function tab(name, push) {
      tabs.forEach(function (t) { var on = t === name; $('#tab-' + t).setAttribute('aria-selected', String(on)); $('#tab-' + t).tabIndex = on ? 0 : -1; $('#pan-' + t).hidden = !on; });
      if (push) setParam('tab', name === 'funds' ? '' : name);
      if (name === 'within') screener();
      if (name === 'cats') renderCats();
    }
    tabs.forEach(function (t, i) {
      var b = $('#tab-' + t);
      b.addEventListener('click', function () { tab(t, true); });
      b.addEventListener('keydown', function (e) { var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; var n = tabs[(i + d + 3) % 3]; tab(n, true); $('#tab-' + n).focus(); });
    });
    loadIndex().then(function () {
      $('#cpAsOf').textContent = 'NAVs as of ' + dateTxt(IDX.asOf) + ' · ' + IDX.list.length.toLocaleString('en-IN') + ' Regular-plan funds · updated every night from AMFI';
      var qs = new URLSearchParams(location.search);
      searchBox($('#cpSearch'), $('#cpList'), function (f) { if (picked.indexOf(f.code) < 0 && picked.length < MAXF) { picked.push(f.code); sync(true); } });
      picked = (qs.get('f') || '').split(',').map(Number).filter(function (c) { return BY[c]; }).slice(0, MAXF);
      cats = (qs.get('c') || '').split('|').filter(function (c) { return CATS[c]; }).slice(0, MAXF);
      buildCatPicker(); buildScreener(qs.get('cat'));
      sync(false);
      tab(tabs.indexOf(qs.get('tab')) >= 0 ? qs.get('tab') : 'funds', false);
    }, function () { fail($('#cpOut')); });

    function setParam(k, v) {
      var qs = new URLSearchParams(location.search); if (v) qs.set(k, v); else qs.delete(k);
      try { history.replaceState(null, '', location.pathname + (qs.toString() ? '?' + qs.toString().replace(/%2C/g, ',').replace(/%7C/g, '|') : '')); } catch (e) {}
    }

    /* ----- Funds tab ----- */
    function sync(push) {
      if (push) setParam('f', picked.join(','));
      var chips = $('#cpChips'); chips.innerHTML = '';
      picked.forEach(function (code, i) {
        var f = BY[code], c = el('span', 'cp-chip'); c.appendChild(el('i', 'sw ' + COLORS[i])); c.appendChild(el('span', '', f.name));
        var x = el('button', '', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Remove ' + f.name); x.addEventListener('click', function () { picked.splice(i, 1); sync(true); });
        c.appendChild(x); chips.appendChild(c);
      });
      $('#cpSearch').disabled = picked.length >= MAXF;
      $('#cpSearch').placeholder = picked.length >= MAXF ? 'Up to 8 funds. Remove one to add another.' : picked.length ? 'Add another fund to compare' : 'Search a fund, e.g. “parag flexi”';
      $('#cpOut').hidden = picked.length < 1;
      $('#cpHint').hidden = picked.length >= 2;
      var ex = $('#cpExamples');
      if (ex) {
        ex.hidden = picked.length > 0;
        if (!picked.length && !ex.children.length) {
          ex.appendChild(el('p', 'fl-label', 'Try an example'));
          [['Popular flexi cap funds', ['parag parikh flexi', 'hdfc flexi cap', 'kotak flexi cap']],
           ['Small cap funds', ['nippon india small cap', 'sbi small cap', 'axis small cap']],
           ['Large cap fund vs Nifty 50 index fund', ['erstwhile bluechip', 'uti nifty 50 index']]].forEach(function (e) {
            var codes = e[1].map(function (q) { var r = search(q, 1)[0]; return r && r.code; }).filter(Boolean);
            if (codes.length < 2) return;
            var bt = el('button', 'chip', e[0]); bt.type = 'button';
            bt.addEventListener('click', function () { picked = codes.slice(0, MAXF); sync(true); });
            ex.appendChild(bt);
          });
        }
      }
      if (!picked.length) return;
      Promise.all(picked.map(loadSeries)).then(render);
    }
    // ---------- portfolio overlap (equity holdings from Fund X-Ray, data/xray/hold/<code>.json) ----------
    var holdCache = {}, ovPair = null;
    function loadHold(code) {
      if (!holdCache[code]) holdCache[code] = fetch('data/xray/hold/' + code + '.json' + V).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
      return holdCache[code];
    }
    function shortName(n) {
      n = n.replace(/\s*-\s*(regular|direct).*$/i, '').replace(/\s+fund$/i, '');
      if (n === n.toUpperCase()) n = n.split(' ').map(function (w) { return w.length <= 3 || /^(HDFC|ICICI|HSBC|ELSS|NIFTY|BSE)$/.test(w) ? w : w.charAt(0) + w.slice(1).toLowerCase(); }).join(' ');
      return n;
    }
    function overlapOf(a, b) {
      var wb = {}, n = 0, ov = 0, common = [];
      b.h.forEach(function (r) { wb[r[0]] = r; });
      a.h.forEach(function (r) { var o = wb[r[0]]; if (o) { n++; ov += Math.min(r[2], o[2]); common.push([r[1], r[2], o[2]]); } });
      common.sort(function (x, y) { return Math.min(y[1], y[2]) - Math.min(x[1], x[2]); });
      return { pct: ov, n: n, common: common, onlyA: a.h.length - n, onlyB: b.h.length - n };
    }
    function ovLevel(p) { return p >= 50 ? ['High', 'hi', 'Holding both adds little diversification: much of your money would sit in the same stocks.'] : p >= 20 ? ['Moderate', 'md', 'Some stocks are common; together they still spread your money reasonably.'] : ['Low', 'lo', 'Mostly different stocks: holding both adds diversification.']; }
    function overlapSection(funds) {
      var wrap = $('#cpOvWrap');
      if (funds.length < 2) { wrap.hidden = true; return; }
      Promise.all(funds.map(function (f) { return loadHold(f.code); })).then(function (hs) {
        var have = [], miss = [];
        funds.forEach(function (f, i) { if (hs[i] && hs[i].h.length) have.push({ f: f, h: hs[i], i: i }); else miss.push(f); });
        wrap.hidden = false;
        var grid = $('#cpOvGrid'), pair = $('#cpOvPair'), note = $('#cpOvNote');
        grid.innerHTML = ''; pair.innerHTML = '';
        var months = []; have.forEach(function (x) { if (months.indexOf(x.h.m) < 0) months.push(x.h.m); });
        note.textContent = (have.length ? 'Overlap = the share of the portfolio both funds hold in the same stocks (the smaller weight of each common stock, added up). Based on equity holdings disclosed by the AMCs for ' + months.sort().map(mon).join(' / ') + '; debt, cash and foreign holdings are not counted. ' : '') +
          (miss.length ? 'Holdings not available for: ' + miss.map(function (f) { return shortName(f.name); }).join(', ') + ' (Fund X-Ray covers equity and hybrid schemes of most fund houses).' : '');
        if (have.length < 2) { grid.parentNode.hidden = true; pair.innerHTML = '<p class="fl-note">Add at least two equity or hybrid funds with disclosed holdings to see their overlap.</p>'; return; }
        grid.parentNode.hidden = false;
        var M = {}, best = null;
        have.forEach(function (a, i) { have.forEach(function (b, j) { if (j > i) { var o = overlapOf(a.h, b.h); M[i + '-' + j] = M[j + '-' + i] = o; if (!best || o.pct > best.o.pct) best = { i: i, j: j, o: o }; } }); });
        if (!ovPair || !M[ovPair[0] + '-' + ovPair[1]] || ovPair[0] >= have.length || ovPair[1] >= have.length) ovPair = [best.i, best.j];
        var head = el('thead'), hr = el('tr'); hr.appendChild(el('th', '', ''));
        have.forEach(function (x) { var th = el('th'); th.innerHTML = '<i class="cp-dot ' + COLORS[x.i] + '"></i>' + shortName(x.f.name).replace(/&/g, '&amp;').replace(/</g, '&lt;'); hr.appendChild(th); });
        head.appendChild(hr); grid.appendChild(head);
        var body = el('tbody');
        have.forEach(function (a, i) {
          var tr = el('tr'), th = el('th'); th.innerHTML = '<i class="cp-dot ' + COLORS[a.i] + '"></i>' + shortName(a.f.name).replace(/&/g, '&amp;').replace(/</g, '&lt;'); tr.appendChild(th);
          have.forEach(function (b, j) {
            var td = el('td');
            if (i === j) { td.className = 'self'; td.textContent = '–'; }
            else {
              var o = M[i + '-' + j], lv = ovLevel(o.pct), bt = el('button', 'ov ov-' + lv[1] + (o.pct >= 30 ? ' dk' : '') + ((ovPair[0] === i && ovPair[1] === j) || (ovPair[0] === j && ovPair[1] === i) ? ' on' : ''));
              bt.type = 'button'; bt.style.setProperty('--a', (0.08 + Math.min(o.pct, 80) / 80 * 0.8).toFixed(2));
              bt.innerHTML = '<b>' + o.pct.toFixed(1) + '%</b><small>' + o.n + ' stock' + (o.n === 1 ? '' : 's') + '</small>';
              bt.setAttribute('aria-label', shortName(a.f.name) + ' and ' + shortName(b.f.name) + ': ' + o.pct.toFixed(1) + '% overlap, ' + o.n + ' common stocks');
              bt.addEventListener('click', function () { ovPair = [Math.min(i, j), Math.max(i, j)]; overlapSection(funds); });
              td.appendChild(bt);
            }
            tr.appendChild(td);
          });
          body.appendChild(tr);
        });
        grid.appendChild(body);
        var A = have[ovPair[0]], B = have[ovPair[1]], o = M[ovPair[0] + '-' + ovPair[1]], lv = ovLevel(o.pct);
        var esc2 = function (t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'); };
        var h = '<div class="cp-ovp-head"><span class="ovl ovl-' + lv[1] + '">' + lv[0] + ' overlap</span><h4>' + esc2(shortName(A.f.name)) + ' <em>vs</em> ' + esc2(shortName(B.f.name)) + '</h4>' +
          '<p><b>' + o.pct.toFixed(1) + '%</b> of the portfolio overlaps · <b>' + o.n + '</b> common stocks · ' + o.onlyA + ' only in ' + esc2(shortName(A.f.name)) + ' · ' + o.onlyB + ' only in ' + esc2(shortName(B.f.name)) + '</p><p class="fl-note">' + lv[2] + '</p></div>';
        if (o.common.length) {
          var top = o.common.slice(0, 20);
          h += '<div class="fl-scroll"><table class="fl-table cp-ovt"><thead><tr><th>Common stock</th><th><i class="cp-dot ' + COLORS[A.i] + '"></i>Weight</th><th><i class="cp-dot ' + COLORS[B.i] + '"></i>Weight</th></tr></thead><tbody>' +
            top.map(function (r) { return '<tr><th>' + esc2(r[0]) + '</th><td>' + r[1].toFixed(2) + '%</td><td>' + r[2].toFixed(2) + '%</td></tr>'; }).join('') + '</tbody></table></div>' +
            (o.common.length > 20 ? '<p class="fl-note">Showing the 20 biggest of ' + o.common.length + ' common stocks.</p>' : '');
        }
        h += '<p class="fl-note"><a href="xray.html?scheme=' + encodeURIComponent(A.h.id) + '">' + esc2(shortName(A.f.name)) + ' full portfolio →</a> &nbsp; <a href="xray.html?scheme=' + encodeURIComponent(B.h.id) + '">' + esc2(shortName(B.f.name)) + ' full portfolio →</a></p>';
        pair.innerHTML = h;
      });
    }
    function render(series) {
      var funds = picked.map(function (c) { return BY[c]; });
      overlapSection(funds);
      var common = series.reduce(function (m, s) { return s.length && s[0][0] > m ? s[0][0] : m; }, '0000-00');
      var last = series.reduce(function (m, s) { return s.length && s[s.length - 1][0] < m ? s[s.length - 1][0] : m; }, '9999-99');
      segs('#cpRange', range, function (r) { range = r; render(series); });
      var start = startFor(range, last, common), list = [];
      series.forEach(function (s, i) { list.push({ name: funds[i].name, cls: COLORS[i], pts: rebase(s.filter(function (p) { return p[0] <= last; }), start) }); });
      var ok = list.every(function (s) { return s.pts.length === list[0].pts.length && s.pts.length > 1; });
      $('#cpChartWrap').hidden = !ok;
      if (ok) {
        growthChart($('#cpChart'), list);
        $('#cpChartTxt').textContent = 'Value of ₹10,000 invested in ' + mon(list[0].pts[0][0]) + ', using month-end NAVs.' + (common > '2013-01' && range === 'max' ? ' Starts when the youngest fund began.' : '');
        legend('#cpLegend', list);
      }
      var t = $('#cpTable'); t.innerHTML = '';
      var tb = tableHead(t, funds.map(function (f, i) { return { name: f.name, href: 'fund.html?code=' + f.code, cls: COLORS[i] }; }));
      var row = rowMaker(tb, funds.length), sec = secMaker(tb, funds.length);
      sec('About the fund');
      row('Category', funds.map(function (f) { return f.cat; }));
      row('Fund house', funds.map(function (f) { return f.amc; }));
      row('NAV', funds.map(function (f) { return inr(f.nav, 2) + ' · ' + dateTxt(f.date); }));
      sec('Returns (over 1 year: yearly average)');
      PER.forEach(function (p) { if (funds.some(function (f) { return f.r[p[0]] != null; })) row(p[1], funds.map(function (f) { return f.r[p[0]]; }), { fmt: pct, best: true, color: true }); });
      sec('Rank in its category');
      ['1y', '3y', '5y'].forEach(function (k) { row(k.replace('y', ' year' + (k === '1y' ? '' : 's')), funds.map(function (f) { var rk = f.rank[k]; return rk ? 'Q' + quartile(rk) + ' · ' + rankTxt(rk) : (CATS[f.cat] && CATS[f.cat].ranked ? '–' : 'Not ranked'); })); });
      sec('Monthly SIP of ₹10,000 (yearly return, XIRR)');
      [3, 5, 10].forEach(function (y) { row(y + ' years', series.map(function (s) { var r = sip(s, y); return r ? { n: r.xirr, t: pct(r.xirr) + ' · ' + short(r.value) } : null; }), { best: true, color: true }); });
      sec('Costs and risk ratios (3 years, against the category average)');
      RATIOS.forEach(function (m) {
        if (!funds.some(function (f) { return f.x[m.k] != null; })) return;
        row(m.name, funds.map(function (f) { var v = f.x[m.k]; return v == null ? null : { n: v, t: m.fmt(v) }; }), { best: !m.none, low: m.low, help: m.help });
      });
      sec('Risk over the full history');
      row('Biggest fall from a high', series.map(function (s) { var d = drawdown(s); return d ? { n: d.fall, t: pct(d.fall) + ' (' + mon(d.to) + ')' } : null; }), { best: true, color: true });
      var years = {}; series.forEach(function (s) { calendarYears(s).forEach(function (x) { years[x.y] = 1; }); });
      var ys = Object.keys(years).sort().slice(-5).reverse();
      if (ys.length) { sec('Calendar year returns'); ys.forEach(function (y) { row(y, series.map(function (s) { var x = calendarYears(s).filter(function (z) { return z.y === y; })[0]; return x ? x.r : null; }), { fmt: function (v) { return pct(v, true); }, best: true, color: true }); }); }
      $('#cpWa').href = waLink('Hi SAMRIV, I compared ' + funds.map(function (f) { return f.name; }).join(', ') + ' on your website. Can you help me choose?');
    }

    /* ----- shared table / chart bits ----- */
    function segs(sel, cur, on) { Array.prototype.forEach.call(document.querySelectorAll(sel + ' button'), function (b) { var r = b.getAttribute('data-r'); b.classList.toggle('on', r === cur); b.onclick = function () { on(r); }; }); }
    function legend(sel, list) { var lg = $(sel); lg.innerHTML = ''; list.forEach(function (s) { var x = el('span'); x.appendChild(el('i', 'sw ' + s.cls)); x.appendChild(document.createTextNode(s.name + ' · ' + short(s.pts[s.pts.length - 1][1]))); lg.appendChild(x); }); }
    function tableHead(t, cols) {
      var head = el('tr'); head.appendChild(el('th', '', ''));
      cols.forEach(function (c) { var th = el('th'); th.appendChild(el('i', 'sw ' + c.cls)); var a = el(c.href ? 'a' : 'span', '', c.name); if (c.href) a.href = c.href; th.appendChild(a); head.appendChild(th); });
      var thead = el('thead'); thead.appendChild(head); t.appendChild(thead); var tb = el('tbody'); t.appendChild(tb); return tb;
    }
    function secMaker(tb, n) { return function (label) { var tr = el('tr', 'sec'); var th = el('th', '', label); th.colSpan = n + 1; tr.appendChild(th); tb.appendChild(tr); }; }
    function rowMaker(tb, n) {
      return function (label, vals, opt) {
        opt = opt || {};
        var tr = el('tr'), lab = el('th', '', label); if (opt.help) { lab.appendChild(el('span', 'fl-help', opt.help)); } tr.appendChild(lab);
        var nums = vals.map(function (v) { return typeof v === 'object' && v ? v.n : v; });
        var ok = nums.filter(function (v) { return v != null && isFinite(v); }), best = opt.best && ok.length ? (opt.low ? Math.min : Math.max).apply(null, ok) : null;
        vals.forEach(function (v) {
          var num = typeof v === 'object' && v ? v.n : v, txt = typeof v === 'object' && v ? v.t : opt.fmt ? opt.fmt(v) : v;
          var td = el('td', opt.color && num != null ? (num >= 0 ? 'pos' : 'neg') : '', txt == null ? '–' : txt);
          if (opt.best && num != null && num === best && n > 1) { td.classList.add('best'); td.title = 'Best in this row'; }
          tr.appendChild(td);
        });
        tb.appendChild(tr);
      };
    }

    /* ----- Categories tab ----- */
    var GORDER = ['Equity', 'Hybrid', 'Debt', 'Solution Oriented', 'Index & Passive', 'Fund of Funds', 'Other'];
    function buildCatPicker() {
      var box = $('#ccPick'); box.innerHTML = '';
      GORDER.forEach(function (g) {
        var names = Object.keys(CATS).filter(function (k) { return CATS[k].group === g; }).sort(); if (!names.length) return;
        var wrap = el('div', 'cc-group'); wrap.appendChild(el('p', 'cc-g', g));
        var row = el('div', 'cc-row');
        names.forEach(function (n) {
          var b = el('button', 'chip', n + ' · ' + CATS[n].n); b.type = 'button'; b.setAttribute('aria-pressed', String(cats.indexOf(n) >= 0));
          b.addEventListener('click', function () {
            var i = cats.indexOf(n);
            if (i >= 0) cats.splice(i, 1); else if (cats.length < MAXF) cats.push(n); else return;
            b.setAttribute('aria-pressed', String(cats.indexOf(n) >= 0)); setParam('c', cats.join('|')); renderCats();
          });
          row.appendChild(b);
        });
        wrap.appendChild(row); box.appendChild(wrap);
      });
      if (!cats.length) cats = ['Large Cap', 'Mid Cap', 'Small Cap', 'Flexi Cap'].filter(function (c) { return CATS[c]; });
      Array.prototype.forEach.call(box.querySelectorAll('.chip'), function (b) { var n = b.textContent.replace(/ · \d+$/, ''); b.setAttribute('aria-pressed', String(cats.indexOf(n) >= 0)); });
    }
    function renderCats() {
      $('#ccOut').hidden = !cats.length; if (!cats.length) return;
      var lists = cats.map(function (c) { return (CATS[c].idx || []).map(function (p) { return [p[0], p[1]]; }); });
      var common = lists.reduce(function (m, s) { return s.length && s[0][0] > m ? s[0][0] : m; }, '0000-00');
      var last = lists.reduce(function (m, s) { return s.length && s[s.length - 1][0] < m ? s[s.length - 1][0] : m; }, '9999-99');
      segs('#ccRange', crange, function (r) { crange = r; renderCats(); });
      var start = startFor(crange, last, common);
      var list = lists.map(function (s, i) { return { name: cats[i], cls: COLORS[i], pts: rebase(s.filter(function (p) { return p[0] <= last; }), start) }; });
      var ok = list.length && list.every(function (s) { return s.pts.length === list[0].pts.length && s.pts.length > 1; });
      $('#ccChartWrap').hidden = !ok;
      if (ok) { growthChart($('#ccChart'), list); $('#ccChartTxt').textContent = 'Average of the funds in each category, from ' + mon(list[0].pts[0][0]) + ', using month-end NAVs.'; legend('#ccLegend', list); }
      var t = $('#ccTable'); t.innerHTML = '';
      var tb = tableHead(t, cats.map(function (c, i) { return { name: c, href: 'compare.html?tab=within&cat=' + encodeURIComponent(c), cls: COLORS[i] }; }));
      var row = rowMaker(tb, cats.length), sec = secMaker(tb, cats.length);
      sec('About');
      row('Type', cats.map(function (c) { return CATS[c].group; }));
      row('Regular-plan funds', cats.map(function (c) { return String(CATS[c].n); }));
      sec('Average return (over 1 year: yearly average)');
      PER.forEach(function (p) { if (cats.some(function (c) { return CATS[c].avg[p[0]] != null; })) row(p[1], cats.map(function (c) { return CATS[c].avg[p[0]]; }), { fmt: pct, best: true, color: true }); });
      sec('Spread between funds (3 years, yearly)');
      function members(c) { return IDX.list.filter(function (f) { return f.cat === c && f.r['3y'] != null; }).sort(function (a, b) { return b.r['3y'] - a.r['3y']; }); }
      row('Best fund', cats.map(function (c) { var m = members(c); return m.length ? { n: m[0].r['3y'], t: pct(m[0].r['3y']) + ' · ' + m[0].name } : null; }));
      row('Weakest fund', cats.map(function (c) { var m = members(c); return m.length ? { n: m[m.length - 1].r['3y'], t: pct(m[m.length - 1].r['3y']) + ' · ' + m[m.length - 1].name } : null; }));
      sec('Category average, by calendar year');
      var ys = {}; lists.forEach(function (s) { calendarYears(s).forEach(function (x) { ys[x.y] = 1; }); });
      Object.keys(ys).sort().slice(-5).reverse().forEach(function (y) { row(y, lists.map(function (s) { var x = calendarYears(s).filter(function (z) { return z.y === y; })[0]; return x ? x.r : null; }), { fmt: function (v) { return pct(v, true); }, best: true, color: true }); });
      row('Biggest fall', lists.map(function (s) { var d = drawdown(s); return d ? { n: d.fall, t: pct(d.fall) + ' (' + mon(d.to) + ')' } : null; }), { best: true, color: true });
    }

    /* ----- Funds in a category (screener) ----- */
    function buildScreener(initial) {
      var s = $('#scCat'); s.innerHTML = '';
      GORDER.forEach(function (g) {
        var names = Object.keys(CATS).filter(function (k) { return CATS[k].group === g; }).sort(); if (!names.length) return;
        var og = document.createElement('optgroup'); og.label = g;
        names.forEach(function (n) { og.appendChild(Object.assign(document.createElement('option'), { value: n, textContent: n + ' (' + CATS[n].n + ')' })); });
        s.appendChild(og);
      });
      s.value = CATS[initial] ? initial : 'Flexi Cap';
      s.addEventListener('change', function () { sel = []; setParam('cat', s.value); screener(); });
      $('#scFind').addEventListener('input', screener);
      $('#scOld').addEventListener('change', screener);
      $('#scClear').addEventListener('click', function () { sel = []; screener(); });
      $('#scCompare').addEventListener('click', function () { picked = sel.slice(0, MAXF); sel = []; sync(true); tab('funds', true); window.scrollTo({ top: 0, behavior: 'smooth' }); });
    }
    function screener() {
      if (!IDX) return;
      var cat = $('#scCat').value, q = $('#scFind').value.toLowerCase().trim(), old = $('#scOld').checked, c = CATS[cat];
      var rows = IDX.list.filter(function (f) { return f.cat === cat && (!old || f.r['5y'] != null) && (!q || f.key.indexOf(q) >= 0); });
      rows.sort(function (a, b) {
        var val = function (f) { return sortKey === 'name' ? f.name : sortKey in f.r ? f.r[sortKey] : f.x[sortKey]; };
        var x = val(a), y = val(b);
        if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1;
        return sortKey === 'name' ? x.localeCompare(y) * -sortDir : (x - y) * sortDir;
      });
      $('#scInfo').textContent = rows.length + ' Regular-plan funds in ' + cat + (c.ranked ? '. Q1 = top 25% of the category.' : '. Funds here follow different themes or indices, so they are not ranked.') + ' Tick up to 8 to compare.';
      var t = $('#scTable'); t.innerHTML = '';
      var cols = [['name', 'Fund'], ['1y', '1Y'], ['3y', '3Y'], ['5y', '5Y'], ['10y', '10Y'], ['ter', 'Expense'], ['sharpe', 'Sharpe'], ['sd', 'Volatility']];
      var tr = el('tr'); tr.appendChild(el('th', 'sc-tick', ''));
      cols.forEach(function (col) {
        var th = el('th'); var b = el('button', 'sc-sort', col[1] + (sortKey === col[0] ? (sortDir < 0 ? ' ↓' : ' ↑') : '')); b.type = 'button';
        th.setAttribute('aria-sort', sortKey === col[0] ? (sortDir < 0 ? 'descending' : 'ascending') : 'none');
        b.addEventListener('click', function () { if (sortKey === col[0]) sortDir = -sortDir; else { sortKey = col[0]; sortDir = col[0] === 'name' || col[0] === 'ter' || col[0] === 'sd' ? 1 : -1; } screener(); });
        th.appendChild(b); tr.appendChild(th);
      });
      if (c.ranked) tr.appendChild(el('th', '', 'Rank 3Y'));
      var thead = el('thead'); thead.appendChild(tr); t.appendChild(thead);
      var tb = el('tbody'); t.appendChild(tb);
      var avg = el('tr', 'sc-avg'); avg.appendChild(el('td', '', '')); avg.appendChild(el('th', '', 'Category average'));
      ['1y', '3y', '5y', '10y'].forEach(function (k) { avg.appendChild(el('td', '', pct(c.avg[k]))); });
      [['ter', 2, '%'], ['sharpe', 2, ''], ['sd', 1, '%']].forEach(function (k) { var v = catRatio(cat, k[0]); avg.appendChild(el('td', '', v == null ? '–' : v.toFixed(k[1]) + k[2])); });
      if (c.ranked) avg.appendChild(el('td', '', ''));
      tb.appendChild(avg);
      rows.forEach(function (f) {
        var r = el('tr'); var td = el('td', 'sc-tick'); var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = sel.indexOf(f.code) >= 0; cb.setAttribute('aria-label', 'Select ' + f.name);
        cb.disabled = !cb.checked && sel.length >= MAXF;
        cb.addEventListener('change', function () { var i = sel.indexOf(f.code); if (cb.checked && i < 0) sel.push(f.code); if (!cb.checked && i >= 0) sel.splice(i, 1); screener(); });
        td.appendChild(cb); r.appendChild(td);
        var th = el('th'); var a = el('a', '', f.name); a.href = 'fund.html?code=' + f.code; th.appendChild(a); th.appendChild(el('span', 'sc-amc', f.amc)); r.appendChild(th);
        ['1y', '3y', '5y', '10y'].forEach(function (k) { var v = f.r[k]; var cl = v == null ? '' : c.avg[k] != null && v >= c.avg[k] ? 'pos' : 'neg'; r.appendChild(el('td', cl, pct(v))); });
        [['ter', 2, '%', true], ['sharpe', 2, '', false], ['sd', 1, '%', true]].forEach(function (k) {
          var v = f.x[k[0]], av = catRatio(cat, k[0]); var cl = v == null || av == null ? '' : (k[3] ? v <= av : v >= av) ? 'pos' : 'neg';
          r.appendChild(el('td', cl, v == null ? '–' : v.toFixed(k[1]) + k[2]));
        });
        if (c.ranked) { var rk = f.rank['3y'], q2 = quartile(rk), tdq = el('td'); if (rk) { tdq.appendChild(el('span', 'qchip q' + q2, 'Q' + q2)); tdq.appendChild(document.createTextNode(' ' + rankTxt(rk))); } else tdq.textContent = '–'; r.appendChild(tdq); }
        tb.appendChild(r);
      });
      $('#scGo').hidden = !sel.length;
      $('#scCount').textContent = sel.length + ' selected';
    }
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (!$('#pan-funds').hidden && picked.length) Promise.all(picked.map(loadSeries)).then(render); if (!$('#pan-cats').hidden) renderCats(); }, 200); });
  }


  /* ================================================= SIP BACKTEST ================================================= */
  function backtestPage() {
    var fund = null, s = null;
    loadIndex().then(function () {
      $('#btAsOf').textContent = 'NAVs as of ' + dateTxt(IDX.asOf) + ' · Regular plans · month-end NAVs from AMFI';
      searchBox($('#btSearch'), $('#btList'), function (f) { pick(f.code); });
      var code = +(new URLSearchParams(location.search).get('code') || 0);
      pick(BY[code] ? code : (search('parag parikh flexi', 1)[0] || IDX.list[0]).code);
    }, function () { fail($('#btOut')); });
    ['#btAmt', '#btStep', '#btStart'].forEach(function (id) { $(id).addEventListener('change', run); $(id).addEventListener('input', function () { if (id !== '#btStart') run(); }); });
    function pick(code) {
      fund = BY[code];
      try { history.replaceState(null, '', '?code=' + code); } catch (e) {}
      $('#btFund').textContent = fund.name; $('#btFundMeta').textContent = fund.amc + ' · ' + fund.cat + ' · Regular plan · Growth';
      loadSeries(code).then(function (ser) {
        s = ser;
        var sel = $('#btStart'), old = sel.value; sel.innerHTML = '';
        for (var i = 0; i < s.length - 12; i++) sel.appendChild(Object.assign(document.createElement('option'), { value: s[i][0], textContent: mon(s[i][0]) }));
        var want = old && s.some(function (p) { return p[0] === old; }) ? old : (s.length > 61 ? s[s.length - 61][0] : (s[0] || [''])[0]);
        sel.value = want; $('#btShort').hidden = s.length > 13; run();
      });
    }
    function simulate(series, startYm, amt, step) {
      var i0 = series.findIndex(function (p) { return p[0] >= startYm; }); if (i0 < 0) return null;
      var units = 0, inv = 0, flows = [], pts = [], worst = { gap: 0 }, a = amt;
      for (var k = i0; k < series.length; k++) {
        var m = k - i0; if (m && m % 12 === 0) a = a * (1 + step / 100);
        if (k < series.length - 1 || series.length - i0 === 1) { units += a / series[k][1]; inv += a; flows.push([m, -a]); }
        var val = units * series[k][1]; pts.push([series[k][0], val, inv]);
        var gap = inv ? (val - inv) / inv : 0; if (gap < worst.gap) worst = { gap: gap, at: series[k][0], val: val, inv: inv };
      }
      var last = pts[pts.length - 1]; flows.push([series.length - 1 - i0, last[1]]);
      var lo = -0.95, hi = 1.5;
      function npv(r) { return flows.reduce(function (t, f) { return t + f[1] / Math.pow(1 + r / 12, f[0]); }, 0); }
      for (var j = 0; j < 200; j++) { var mid = (lo + hi) / 2; if (npv(mid) > 0) lo = mid; else hi = mid; }
      return { pts: pts, invested: last[2], value: last[1], xirr: (Math.pow(1 + (lo + hi) / 2 / 12, 12) - 1) * 100, worst: worst };
    }
    function run() {
      if (!s || s.length < 13) { $('#btOut').hidden = true; return; }
      var amt = Math.max(500, +$('#btAmt').value || 10000), step = Math.max(0, Math.min(50, +$('#btStep').value || 0)), start = $('#btStart').value;
      var r = simulate(s, start, amt, step); if (!r) return;
      $('#btOut').hidden = false;
      var cat = CATS[fund.cat], cidx = cat && cat.idx ? cat.idx.filter(function (p) { return p[0] <= s[s.length - 1][0]; }) : [];
      if (cidx.length && cidx[cidx.length - 1][0] < s[s.length - 1][0]) cidx.push([s[s.length - 1][0], cidx[cidx.length - 1][1] * (s[s.length - 1][1] / s[s.length - 2][1])]);
      var rc = cidx.length && cidx[0][0] <= start ? simulate(cidx, start, amt, step) : null;
      var tiles = $('#btTiles'); tiles.innerHTML = '';
      [['You invested', short(r.invested), ''], ['Value now', short(r.value), r.value >= r.invested ? 'pos' : 'neg'], ['Yearly return (XIRR)', pct(r.xirr), r.xirr >= 0 ? 'pos' : 'neg']].forEach(function (t) {
        var d = el('div', 'fl-tile'); d.appendChild(el('small', '', t[0])); d.appendChild(el('b', t[2], t[1])); tiles.appendChild(d);
      });
      $('#btCat').textContent = rc ? 'The same SIP in the ' + fund.cat + ' category average would be about ' + short(rc.value) + ' (' + pct(rc.xirr) + ' a year).' : '';
      var list = [{ name: 'Value of your SIP', cls: 'c1', pts: r.pts.map(function (p) { return [p[0], p[1]]; }) }];
      if (rc && rc.pts.length === r.pts.length) list.push({ name: 'Category average SIP', cls: 'c2', pts: rc.pts.map(function (p) { return [p[0], p[1]]; }) });
      list.push({ name: 'Amount invested', cls: 'inv', pts: r.pts.map(function (p) { return [p[0], p[2]]; }) });
      growthChart($('#btChart'), list, { noRef: true });
      var lg = $('#btLegend'); lg.innerHTML = ''; list.forEach(function (x) { var sp = el('span'); sp.appendChild(el('i', 'sw ' + x.cls)); sp.appendChild(document.createTextNode(x.name)); lg.appendChild(sp); });
      var w = r.worst, hard = $('#btHard');
      hard.innerHTML = '';
      if (w.gap < -0.005) {
        hard.appendChild(el('b', 'neg', pct(w.gap * 100)));
        hard.appendChild(el('p', '', 'In ' + mon(w.at) + ', ' + short(w.inv) + ' invested was worth ' + short(w.val) + '. This is the moment many investors stop their SIP. Staying invested took it to ' + short(r.value) + ' today.'));
      } else hard.appendChild(el('p', '', 'The value of this SIP never fell below the money invested over this period.'));
      $('#btWa').href = waLink('Hi SAMRIV, I backtested a ₹' + amt.toLocaleString('en-IN') + ' monthly SIP in ' + fund.name + ' from ' + mon(start) + '. Can you help me start a SIP?');
    }
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(run, 200); });
  }

  if (PAGE === 'fund') fundPage();
  if (PAGE === 'backtest') backtestPage();
  if (PAGE === 'compare') comparePage();
})();
