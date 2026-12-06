/* SAMRIV Capital Services – Fund lookup (fund.html) and Compare funds (compare.html).
 * Regular plans, Growth option only. Data: data/funds.json (refreshed every night from AMFI)
 * and data/nav/<code>.json (month-end NAV history). */
(function () {
  'use strict';
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var PAGE = document.body.getAttribute('data-page');
  var V = '?v=' + new Date().toISOString().slice(0, 10);          // refresh the data at least daily
  var IDX = null, BY = {}, CATS = {}, COL = {};
  var PER = [['1m', '1 month'], ['3m', '3 months'], ['6m', '6 months'], ['1y', '1 year'], ['3y', '3 years'], ['5y', '5 years'], ['10y', '10 years']];
  var COLORS = ['c1', 'c2', 'c3', 'c4'];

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
  function growthChart(box, list) {
    // list: [{name, cls, pts:[[ym, value]]}] – all series start at ₹10,000 on the same month
    var svg = box.querySelector('svg'), tip = box.querySelector('.fl-tip'), W = box.clientWidth || 640, H = innerWidth < 600 ? 230 : 290;
    var M = { l: 58, r: 14, t: 12, b: 28 }, iw = W - M.l - M.r, ih = H - M.t - M.b;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('height', H); svg.innerHTML = '';
    var months = list[0].pts.map(function (p) { return p[0]; }), n = months.length;
    var lo = Infinity, hi = -Infinity; list.forEach(function (s) { s.pts.forEach(function (p) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }); });
    var sc = nice(Math.min(lo, 10000), hi);
    var X = function (i) { return M.l + (n > 1 ? i / (n - 1) * iw : 0); }, Y = function (v) { return M.t + ih - (v - sc.lo) / (sc.hi - sc.lo) * ih; };
    for (var g = sc.lo; g <= sc.hi + 1; g += sc.step) {
      sv('line', { x1: M.l, x2: W - M.r, y1: Y(g), y2: Y(g), class: g === sc.lo ? 'base' : 'grid' }, svg);
      sv('text', { x: M.l - 8, y: Y(g) + 4, 'text-anchor': 'end', class: 'tick' }, svg).textContent = short(g).replace('.00', '');
    }
    var every = Math.max(1, Math.round(n / (innerWidth < 600 ? 4 : 6)));
    for (var i = 0; i < n; i += every) sv('text', { x: X(i), y: H - 8, 'text-anchor': 'middle', class: 'tick' }, svg).textContent = mon(months[i]);
    sv('line', { x1: M.l, x2: W - M.r, y1: Y(10000), y2: Y(10000), class: 'ref' }, svg);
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
  function comparePage() {
    var picked = [], range = '5';
    loadIndex().then(function () {
      $('#cpAsOf').textContent = 'NAVs as of ' + dateTxt(IDX.asOf) + ' · Regular plans · updated every night from AMFI';
      searchBox($('#cpSearch'), $('#cpList'), function (f) { if (picked.indexOf(f.code) < 0 && picked.length < 4) { picked.push(f.code); sync(true); } });
      var q = (new URLSearchParams(location.search).get('f') || '').split(',').map(Number).filter(function (c) { return BY[c]; });
      picked = q.slice(0, 4); sync(false);
    }, function () { fail($('#cpOut')); });

    function sync(push) {
      if (push) try { history.replaceState(null, '', picked.length ? '?f=' + picked.join(',') : location.pathname); } catch (e) {}
      var chips = $('#cpChips'); chips.innerHTML = '';
      picked.forEach(function (code, i) {
        var f = BY[code], c = el('span', 'cp-chip'); c.appendChild(el('i', 'sw ' + COLORS[i])); c.appendChild(el('span', '', f.name));
        var x = el('button', '', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Remove ' + f.name); x.addEventListener('click', function () { picked.splice(i, 1); sync(true); });
        c.appendChild(x); chips.appendChild(c);
      });
      $('#cpSearch').disabled = picked.length >= 4;
      $('#cpSearch').placeholder = picked.length >= 4 ? 'Up to 4 funds. Remove one to add another.' : picked.length ? 'Add another fund to compare' : 'Search a fund, e.g. “parag flexi”';
      $('#cpOut').hidden = picked.length < 1;
      $('#cpHint').hidden = picked.length >= 2;
      if (!picked.length) return;
      Promise.all(picked.map(loadSeries)).then(render);
    }
    function render(series) {
      var funds = picked.map(function (c) { return BY[c]; });
      // chart from the latest common start month
      var common = series.reduce(function (m, s) { return s.length && s[0][0] > m ? s[0][0] : m; }, '0000-00');
      var last = series.reduce(function (m, s) { return s.length && s[s.length - 1][0] < m ? s[s.length - 1][0] : m; }, '9999-99');
      Array.prototype.forEach.call(document.querySelectorAll('#cpRange button'), function (b) {
        var r = b.getAttribute('data-r'); b.classList.toggle('on', r === range);
        b.onclick = function () { range = r; render(series); };
      });
      var start = startFor(range, last, common), list = [];
      series.forEach(function (s, i) {
        var pts = rebase(s.filter(function (p) { return p[0] <= last; }), start);
        list.push({ name: funds[i].name, cls: COLORS[i], pts: pts });
      });
      var ok = list.every(function (s) { return s.pts.length === list[0].pts.length && s.pts.length > 1; });
      $('#cpChartWrap').hidden = !ok;
      if (ok) {
        growthChart($('#cpChart'), list);
        $('#cpChartTxt').textContent = 'Value of ₹10,000 invested in ' + mon(list[0].pts[0][0]) + ', using month-end NAVs.' + (common > start ? '' : '');
        var lg = $('#cpLegend'); lg.innerHTML = '';
        list.forEach(function (s) { var x = el('span'); x.appendChild(el('i', 'sw ' + s.cls)); x.appendChild(document.createTextNode(s.name + ' · ' + short(s.pts[s.pts.length - 1][1]))); lg.appendChild(x); });
      }
      // table
      var t = $('#cpTable'); t.innerHTML = '';
      var head = el('tr'); head.appendChild(el('th', '', ''));
      funds.forEach(function (f, i) { var th = el('th'); var a = el('a', '', f.name); a.href = 'fund.html?code=' + f.code; th.appendChild(el('i', 'sw ' + COLORS[i])); th.appendChild(a); head.appendChild(th); });
      var thead = el('thead'); thead.appendChild(head); t.appendChild(thead);
      var tb = el('tbody'); t.appendChild(tb);
      function row(label, vals, opt) {
        opt = opt || {};
        var tr = el('tr', opt.cls); tr.appendChild(el('th', '', label));
        var nums = vals.map(function (v) { return typeof v === 'object' && v ? v.n : v; });
        var best = opt.best ? Math.max.apply(null, nums.filter(function (v) { return v != null && isFinite(v); })) : null;
        vals.forEach(function (v) {
          var n = typeof v === 'object' && v ? v.n : v, txt = typeof v === 'object' && v ? v.t : opt.fmt ? opt.fmt(v) : v;
          var td = el('td', opt.color && n != null ? (n >= 0 ? 'pos' : 'neg') : '', txt == null ? '–' : txt);
          if (opt.best && n != null && n === best && funds.length > 1) { td.classList.add('best'); td.title = 'Best in this row'; }
          tr.appendChild(td);
        });
        tb.appendChild(tr);
      }
      function sec(label) { var tr = el('tr', 'sec'); var th = el('th', '', label); th.colSpan = funds.length + 1; tr.appendChild(th); tb.appendChild(tr); }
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
      sec('Risk');
      row('Biggest fall from a high', series.map(function (s) { var d = drawdown(s); return d ? { n: d.fall, t: pct(d.fall) + ' (' + mon(d.to) + ')' } : null; }), { best: true, color: true });
      var years = {}; series.forEach(function (s) { calendarYears(s).forEach(function (x) { years[x.y] = 1; }); });
      var ys = Object.keys(years).sort().slice(-5).reverse();
      if (ys.length) {
        sec('Calendar year returns');
        ys.forEach(function (y) { row(y, series.map(function (s) { var x = calendarYears(s).filter(function (z) { return z.y === y; })[0]; return x ? x.r : null; }), { fmt: function (v) { return pct(v, true); }, best: true, color: true }); });
      }
      $('#cpWa').href = waLink('Hi SAMRIV, I compared ' + funds.map(function (f) { return f.name; }).join(', ') + ' on your website. Can you help me choose?');
    }
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (picked.length) Promise.all(picked.map(loadSeries)).then(render); }, 200); });
  }

  if (PAGE === 'fund') fundPage();
  if (PAGE === 'compare') comparePage();
})();
