/* SAMRIV · Portfolio overlap checker (overlap.html)
   Pick 2–5 equity or hybrid funds. Holdings come from Fund X-Ray (data/xray/hold/<code>.json, the AMCs' monthly disclosures).
   Overlap of two funds = sum over common stocks of the smaller weight. */
(function () {
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var V = '?v=' + new Date().toISOString().slice(0, 10), MAX = 5;
  var IDX = null, LIST = [], picked = [], cache = {}, pair = null;
  var COLORS = ['c1', 'c2', 'c3', 'c4', 'c5'];
  var esc = function (t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var mon = function (m) { var p = String(m || '').split('-'); return p.length === 2 ? MON[+p[1] - 1] + ' ' + p[0] : m; };
  var level = function (p) { return p >= 50 ? ['High', 'hi', 'Holding both adds little diversification: much of the money sits in the same stocks.'] : p >= 20 ? ['Moderate', 'md', 'Some stocks are common; together they still spread the money reasonably.'] : ['Low', 'lo', 'Mostly different stocks: holding both adds diversification.']; };
  function amcName(id) { return id.split('-').map(function (w) { return w === 'icici' || w === 'sbi' || w === 'hdfc' || w === 'uti' || w === 'dsp' || w === 'lic' || w === 'nj' || w === 'iti' || w === 'jm' || w === 'pgim' || w === 'hsbc' ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1); }).join(' '); }
  function hold(code) { return cache[code] || (cache[code] = fetch('data/xray/hold/' + code + '.json' + V).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })); }

  var inp = $('#ovSearch'), sug = $('#ovSuggest'), chips = $('#ovChips'), out = $('#ovOut'), msg = $('#ovMsg');

  function drawChips() {
    chips.innerHTML = picked.map(function (c, i) {
      var f = IDX[c];
      return '<span class="ov-chip"><i class="cp-dot ' + COLORS[i] + '"></i><b>' + esc(f[1]) + '</b><small>' + esc(f[2]) + '</small>' +
        '<label class="ov-amt">₹<input type="number" inputmode="numeric" min="0" step="1000" placeholder="amount (optional)" data-amt="' + c + '" value="' + (amounts[c] || '') + '" aria-label="Amount invested in ' + esc(f[1]) + '"></label>' +
        '<button type="button" data-rm="' + c + '" aria-label="Remove ' + esc(f[1]) + '">×</button></span>';
    }).join('') + (picked.length < MAX ? '<p class="ov-hint">' + (picked.length ? 'Add ' + (picked.length < 2 ? 'at least one more fund' : 'up to ' + (MAX - picked.length) + ' more') : 'Search and add 2 to 5 funds') + '</p>' : '');
    inp.disabled = picked.length >= MAX; inp.placeholder = picked.length >= MAX ? 'Maximum 5 funds' : 'Search a fund, e.g. Parag Parikh Flexi Cap';
    try { history.replaceState(null, '', location.pathname + (picked.length ? '?f=' + picked.join(',') : '')); } catch (e) {}
  }
  var amounts = {};
  chips.addEventListener('click', function (e) { var b = e.target.closest('[data-rm]'); if (!b) return; var c = b.getAttribute('data-rm'); picked = picked.filter(function (x) { return x !== c; }); delete amounts[c]; pair = null; drawChips(); run(); });
  chips.addEventListener('change', function (e) { var a = e.target.closest('[data-amt]'); if (!a) return; amounts[a.getAttribute('data-amt')] = Math.max(0, +a.value || 0); run(); });

  function add(code) { if (picked.indexOf(code) < 0 && picked.length < MAX) { picked.push(code); pair = null; } inp.value = ''; sug.hidden = true; drawChips(); run(); inp.focus(); }
  inp.addEventListener('input', function () {
    var q = this.value.trim().toLowerCase(); if (q.length < 2) { sug.hidden = true; return; }
    var w = q.split(/\s+/), hits = LIST.filter(function (x) { return picked.indexOf(x.c) < 0 && w.every(function (t) { return x.hay.indexOf(t) > -1; }); }).slice(0, 8);
    sug.innerHTML = hits.map(function (x) { return '<li><button type="button" data-add="' + x.c + '"><b>' + esc(x.n) + '</b><small>' + esc(x.cat) + '</small></button></li>'; }).join('') ||
      '<li class="ov-none">No match. Fund X-Ray covers equity and hybrid schemes; try another name.</li>';
    sug.hidden = false;
  });
  inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var f = sug.querySelector('[data-add]'); if (f) { e.preventDefault(); add(f.getAttribute('data-add')); } } });
  sug.addEventListener('click', function (e) { var b = e.target.closest('[data-add]'); if (b) add(b.getAttribute('data-add')); });
  document.addEventListener('click', function (e) { if (!e.target.closest('.ov-search')) sug.hidden = true; });
  document.querySelectorAll('[data-preset]').forEach(function (b) { b.addEventListener('click', function () {
    var names = b.getAttribute('data-preset').split('|'), codes = [];
    names.forEach(function (n) { var hit = LIST.filter(function (x) { return x.n.toLowerCase() === n.toLowerCase(); })[0]; if (hit) codes.push(hit.c); });
    picked = codes.slice(0, MAX); amounts = {}; pair = null; drawChips(); run();
    out.scrollIntoView && setTimeout(function () { out.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 300);
  }); });

  function overlapOf(a, b) {
    var wb = {}, n = 0, ov = 0, common = [];
    b.h.forEach(function (r) { wb[r[0]] = r; });
    a.h.forEach(function (r) { var o = wb[r[0]]; if (o) { n++; ov += Math.min(r[2], o[2]); common.push([r[1], r[2], o[2]]); } });
    common.sort(function (x, y) { return Math.min(y[1], y[2]) - Math.min(x[1], x[2]); });
    return { pct: ov, n: n, common: common, onlyA: a.h.length - n, onlyB: b.h.length - n };
  }

  function run() {
    if (picked.length < 2) { out.innerHTML = picked.length ? '<p class="ov-empty">Add one more fund to see the overlap.</p>' : ''; msg.textContent = ''; return; }
    msg.textContent = 'Checking holdings…';
    Promise.all(picked.map(hold)).then(function (hs) {
      msg.textContent = '';
      var F = picked.map(function (c, i) { return { c: c, i: i, name: IDX[c][1], cat: IDX[c][2], h: hs[i], amt: amounts[c] || 0 }; }).filter(function (f) { return f.h && f.h.h && f.h.h.length; });
      if (F.length < 2) { out.innerHTML = '<p class="ov-empty">Holdings are not available for enough of these funds yet.</p>'; return; }
      var useAmt = F.every(function (f) { return f.amt > 0; }), tot = F.reduce(function (s, f) { return s + (useAmt ? f.amt : 1); }, 0);
      F.forEach(function (f) { f.wt = (useAmt ? f.amt : 1) / tot; });
      var M = {}, pairs = [], num = 0, den = 0;
      F.forEach(function (a, x) { F.forEach(function (b, y) { if (y <= x) return; var o = overlapOf(a.h, b.h); M[x + '-' + y] = M[y + '-' + x] = o; pairs.push({ x: x, y: y, o: o }); num += a.wt * b.wt * o.pct; den += a.wt * b.wt; }); });
      pairs.sort(function (p, q) { return q.o.pct - p.o.pct; });
      if (!pair || !M[pair[0] + '-' + pair[1]]) pair = [pairs[0].x, pairs[0].y];
      var score = den ? num / den : 0, L = level(score);
      // combined look-through
      var ex = {}; F.forEach(function (f) { f.h.h.forEach(function (r) { var e = ex[r[0]] || (ex[r[0]] = { n: r[1], w: 0, k: 0 }); e.w += f.wt * r[2]; e.k++; }); });
      var all = Object.keys(ex).map(function (k) { return ex[k]; }), multi = all.filter(function (e) { return e.k > 1; }).length;
      var top = all.sort(function (p, q) { return q.w - p.w; }).slice(0, 15), top10 = top.slice(0, 10).reduce(function (s, e) { return s + e.w; }, 0);
      var months = F.map(function (f) { return f.h.m; }).filter(function (m, i, a) { return m && a.indexOf(m) === i; }).sort().map(mon);

      var h = '<div class="ov-sum"><div class="ov-score ovs-' + L[1] + '"><b>' + score.toFixed(1) + '%</b><small>Overlap score</small><span class="ovl ovl-' + L[1] + '">' + L[0] + ' overlap</span></div>' +
        '<div class="ov-facts"><p>' + L[2] + '</p><ul><li><b>' + multi + '</b> stocks are held by more than one of these funds</li><li>Your 10 biggest stocks are <b>' + top10.toFixed(1) + '%</b> of the combined money</li><li>Most similar pair: <b>' + esc(F[pairs[0].x].name) + '</b> + <b>' + esc(F[pairs[0].y].name) + '</b> (' + pairs[0].o.pct.toFixed(1) + '%)</li></ul></div></div>';
      // matrix
      h += '<section class="fl-sec"><div class="fl-sec-head"><h3>Fund by fund</h3></div><p class="fl-note">Tap a box to see the stocks two funds share.</p><div class="fl-scroll"><table class="fl-table cp-ov"><thead><tr><th></th>' +
        F.map(function (f) { return '<th><i class="cp-dot ' + COLORS[f.i] + '"></i>' + esc(f.name) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        F.map(function (a, x) { return '<tr><th><i class="cp-dot ' + COLORS[a.i] + '"></i>' + esc(a.name) + '</th>' + F.map(function (b, y) {
          if (x === y) return '<td class="self">–</td>';
          var o = M[x + '-' + y], on = (pair[0] === x && pair[1] === y) || (pair[0] === y && pair[1] === x);
          return '<td><button type="button" class="ov' + (o.pct >= 30 ? ' dk' : '') + (on ? ' on' : '') + '" style="--a:' + (0.08 + Math.min(o.pct, 80) / 80 * 0.8).toFixed(2) + '" data-pair="' + Math.min(x, y) + '-' + Math.max(x, y) + '"><b>' + o.pct.toFixed(1) + '%</b><small>' + o.n + ' stocks</small></button></td>';
        }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
      var A = F[pair[0]], B = F[pair[1]], o = M[pair[0] + '-' + pair[1]], lv = level(o.pct);
      h += '<div class="cp-ovp"><div class="cp-ovp-head"><span class="ovl ovl-' + lv[1] + '">' + lv[0] + ' overlap</span><h4>' + esc(A.name) + ' <em>vs</em> ' + esc(B.name) + '</h4>' +
        '<p><b>' + o.pct.toFixed(1) + '%</b> overlap · <b>' + o.n + '</b> common stocks · ' + o.onlyA + ' only in the first · ' + o.onlyB + ' only in the second</p></div>' +
        (o.common.length ? '<div class="fl-scroll"><table class="fl-table cp-ovt"><thead><tr><th>Common stock</th><th><i class="cp-dot ' + COLORS[A.i] + '"></i>Weight</th><th><i class="cp-dot ' + COLORS[B.i] + '"></i>Weight</th></tr></thead><tbody>' +
          o.common.slice(0, 15).map(function (r) { return '<tr><th>' + esc(r[0]) + '</th><td>' + r[1].toFixed(2) + '%</td><td>' + r[2].toFixed(2) + '%</td></tr>'; }).join('') + '</tbody></table></div>' +
          (o.common.length > 15 ? '<p class="fl-note">Showing the 15 biggest of ' + o.common.length + ' common stocks.</p>' : '') : '<p class="fl-note">No stocks in common.</p>') + '</div></section>';
      // look-through
      var max = top.length ? top[0].w : 1;
      h += '<section class="fl-sec"><div class="fl-sec-head"><h3>Your biggest stocks, across all these funds</h3></div><p class="fl-note">' + (useAmt ? 'Weighted by the amounts you entered.' : 'Assuming an equal amount in each fund. Enter amounts above for your real mix.') + '</p>' +
        '<ol class="ov-top">' + top.map(function (e) { return '<li><span>' + esc(e.n) + '</span><i style="--w:' + (e.w / max * 100).toFixed(1) + '%"></i><b>' + e.w.toFixed(2) + '%</b><small>' + (e.k > 1 ? 'in ' + e.k + ' funds' : '1 fund') + '</small></li>'; }).join('') + '</ol></section>';
      h += '<p class="fl-note ov-src">Overlap = the share of the portfolio both funds hold in the same stocks (the smaller weight of each common stock, added up). Overlap score = the average of all pairs' + (useAmt ? ', weighted by your amounts' : '') + '. Equity holdings as disclosed by the fund houses for ' + months.join(' / ') + '; debt, cash and foreign holdings are not counted. Under 20% is low, 20–50% moderate, over 50% high.</p>' +
        '<div class="ov-actions"><a class="btn btn-gold" href="portfolio-review.html">Get a full portfolio review</a><a class="btn btn-ghost" target="_blank" rel="noopener" href="https://wa.me/918690442078?text=' + encodeURIComponent('Hi SAMRIV, I checked the overlap of my funds (' + F.map(function (f) { return f.name; }).join(', ') + '): ' + score.toFixed(1) + '% overlap. Can you help me simplify?') + '">Discuss on WhatsApp</a></div>';
      out.innerHTML = h;
      out.querySelectorAll('[data-pair]').forEach(function (b) { b.addEventListener('click', function () { pair = b.getAttribute('data-pair').split('-').map(Number); run(); }); });
      if (window.gtag) gtag('event', 'overlap_check', { funds: F.length });
    });
  }

  fetch('data/xray/hold/_index.json' + V).then(function (r) { return r.json(); }).then(function (d) {
    IDX = d;
    LIST = Object.keys(d).map(function (c) { return { c: c, n: d[c][1], cat: d[c][2] + ' · ' + amcName(d[c][0]), hay: (d[c][1] + ' ' + d[c][2] + ' ' + d[c][0]).toLowerCase() }; }).sort(function (a, b) { return a.n.localeCompare(b.n); });
    $('#ovCount').textContent = LIST.length;
    var q = new URLSearchParams(location.search).get('f');
    if (q) picked = q.split(',').filter(function (c) { return d[c]; }).slice(0, MAX);
    drawChips(); run();
  }).catch(function () { msg.textContent = 'Fund holdings could not be loaded. Please check your connection and try again.'; });
})();
