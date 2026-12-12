/* SAMRIV Capital Services – Fund X-Ray.
 * Reads data/xray (built monthly from AMC portfolio disclosures by scripts/build_xray.py) and shows:
 *  - Scheme: one-pager (returns vs category average, holdings, sectors, allocation, concentration) + portfolio changes
 *  - Fund house: what one AMC bought and sold (optionally one category), sector rotation
 *  - Category: stocks with the highest inflow and outflow across AMCs, sector inflow/outflow
 * Every view is a branded card that can be saved as an image or PDF, or shared. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var root = $('#xrApp'); if (!root) return;
  var BASE = 'data/xray/';
  var IDX = null, cache = {};
  var selAmc = $('#xrAmc'), selCat = $('#xrCat'), selSch = $('#xrScheme'), out = $('#xrOut');
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /* ---------- formatting ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function mon(k) { if (!k) return ''; var p = k.split('-'); return MON[+p[1] - 1] + ' ' + p[0]; }
  function cr(v, sign) { if (v == null) return '–'; var a = Math.abs(v), s = sign ? (v > 0 ? '+' : v < 0 ? '−' : '') : (v < 0 ? '−' : '');
    if (a >= 100000) return s + '₹' + (a / 100000).toFixed(2) + ' L Cr'; return s + '₹' + Math.round(a).toLocaleString('en-IN') + ' Cr'; }
  function crs(v) { if (v == null) return '–'; var a = Math.abs(v); return (v < 0 ? '−' : '') + '₹' + (a >= 100 ? Math.round(a).toLocaleString('en-IN') : a.toFixed(a >= 10 ? 0 : 1)) + ' Cr'; }
  function qty(q) { if (!q) return '–'; var a = Math.abs(q); return a >= 1e7 ? (q / 1e7).toFixed(1) + 'Cr' : a >= 1e5 ? (q / 1e5).toFixed(1) + 'L' : a >= 1e3 ? (q / 1e3).toFixed(0) + 'K' : String(Math.round(q)); }
  function pc(v, d) { return v == null ? '–' : v.toFixed(d == null ? 2 : d) + '%'; }
  function sp(v) { return v == null ? '–' : (v > 0 ? '+' : '') + v.toFixed(2) + '%'; }
  function shortCat(c) { return ({ 'Large & Mid Cap': 'L&M', 'ELSS (Tax Saver)': 'ELSS', 'Sectoral & Thematic': 'Thematic', 'Balanced Advantage': 'BAF',
    'Aggressive Hybrid': 'Agg. Hybrid', 'Multi Asset Allocation': 'Multi Asset', 'Conservative Hybrid': 'Cons. Hybrid', 'Equity Savings': 'Eq. Savings', 'Index Funds': 'Index' })[c] || c.replace(' Cap', ''); }
  function shortAmc(n) { return n.replace(/ Mutual Fund$/, '').replace('Motilal Oswal', 'Motilal'); }

  /* ---------- data ---------- */
  function load(path) {
    if (cache[path]) return cache[path];
    cache[path] = fetch(BASE + path + '?v=' + encodeURIComponent((IDX && IDX.built) || Date.now())).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
    return cache[path];
  }
  // the month whose files we read for an AMC / category
  function amcMonth(id) { var a = IDX.amcs.filter(function (x) { return x.id === id; })[0]; return a && a.month; }

  /* ---------- selectors ---------- */
  function fillAmc() {
    selAmc.innerHTML = '<option value="">All fund houses</option>' + IDX.amcs.map(function (a) { return '<option value="' + a.id + '">' + esc(a.name) + '</option>'; }).join('');
  }
  function fillCat() {
    var a = selAmc.value, cats = IDX.cats;
    if (a) { var have = {}; IDX.amcs.filter(function (x) { return x.id === a; })[0].schemes.forEach(function (s) { have[s.cat] = 1; }); cats = cats.filter(function (c) { return have[c.name]; }); }
    var keep = selCat.value;
    var html = '<option value="">' + (a ? 'All categories' : 'Choose a category') + '</option>', grp = '';
    cats.forEach(function (c) { if (c.group !== grp) { html += (grp ? '</optgroup>' : '') + '<optgroup label="' + c.group + '">'; grp = c.group; } html += '<option value="' + esc(c.name) + '">' + esc(c.name) + '</option>'; });
    selCat.innerHTML = html + (grp ? '</optgroup>' : '');
    if (keep && cats.some(function (c) { return c.name === keep; })) selCat.value = keep;
  }
  function fillScheme() {
    var a = selAmc.value, c = selCat.value, list = [];
    IDX.amcs.forEach(function (x) { if (a && x.id !== a) return; x.schemes.forEach(function (s) { if (!c || s.cat === c) list.push({ amc: x.id, s: s }); }); });
    var keep = selSch.value;
    selSch.innerHTML = '<option value="">' + (list.length ? 'All schemes (' + list.length + ')' : 'No schemes') + '</option>' +
      list.sort(function (p, q) { return p.s.name.localeCompare(q.s.name); }).map(function (x) { return '<option value="' + x.amc + '|' + x.s.id + '">' + esc(x.s.name) + '</option>'; }).join('');
    selSch.disabled = !list.length || (!a && !c);
    if (keep && list.some(function (x) { return x.amc + '|' + x.s.id === keep; })) selSch.value = keep;
  }
  function syncUrl() {
    var q = new URLSearchParams(); if (selAmc.value) q.set('amc', selAmc.value); if (selCat.value) q.set('cat', selCat.value); if (selSch.value) q.set('scheme', selSch.value.split('|')[1]);
    try { history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '')); } catch (e) {}
  }

  /* ---------- aggregation ---------- */
  // row: [name, sector, isin, pct1, pct0, mv1Cr, mv0Cr, q1, q0, flowCr, status]
  function aggregate(schemes) {
    var st = {}, sec = {}, tot1 = 0, tot0 = 0, bought = 0, sold = 0;
    schemes.forEach(function (s) {
      s.rows.forEach(function (r) {
        var k = r[2], o = st[k] || (st[k] = { name: r[0], sector: r[1], mv1: 0, mv0: 0, flow: 0, buyF: [], sellF: [], st: {}, amcs: {}, cats: {}, n: 0 });
        o.mv1 += r[5] || 0; o.mv0 += r[6] || 0; o.flow += r[9] || 0; o.st[r[10]] = (o.st[r[10]] || 0) + (r[9] || 0);
        if ((r[9] || 0) > 0) { o.buyF.push(s); bought += r[9]; } if ((r[9] || 0) < 0) { o.sellF.push(s); sold -= r[9]; }
        tot1 += r[5] || 0; tot0 += r[6] || 0;
        var z = sec[r[1]] || (sec[r[1]] = { name: r[1], mv1: 0, mv0: 0, flow: 0, stocks: {} });
        z.mv1 += r[5] || 0; z.mv0 += r[6] || 0; z.flow += r[9] || 0; if (r[9]) z.stocks[k] = 1;
      });
    });
    var stocks = Object.keys(st).map(function (k) { var o = st[k]; o.isin = k; return o; });
    var sectors = Object.keys(sec).map(function (k) { var z = sec[k]; z.w1 = tot1 ? z.mv1 / tot1 * 100 : 0; z.w0 = tot0 ? z.mv0 / tot0 * 100 : 0; z.dw = z.w1 - z.w0; z.n = Object.keys(z.stocks).length; return z; });
    return { stocks: stocks, sectors: sectors, tot1: tot1, tot0: tot0, bought: bought, sold: sold, traded: stocks.filter(function (o) { return o.flow; }).length };
  }
  function fundsLabel(list, total) { return list.length + '/' + total; }
  function uniq(arr) { var s = {}; return arr.filter(function (x) { return s[x] ? 0 : (s[x] = 1); }); }

  /* ---------- poster shell ---------- */
  function poster(kind, title, sub, body, month, prev) {
    return '<article class="xr-poster" data-kind="' + kind + '">' +
      '<header class="xr-ph"><img src="assets/logo-report.jpg" alt="SAMRIV Capital Services" class="xr-logo">' +
        '<div class="xr-ph-r"><span class="xr-kind">' + esc(kind) + '</span><span class="xr-per">' + (prev ? mon(prev) + ' → ' : '') + mon(month) + '</span></div></header>' +
      '<div class="xr-title"><h2>' + title + '</h2>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' + body +
      '<footer class="xr-pf"><p class="xr-ai"><b>Please note:</b> This data is generated through SAMRIV’s proprietary AI-assisted process from the AMCs’ monthly portfolio disclosures and may contain errors. To check, please refer to the AMC’s official portfolio disclosure.</p>' +
      '<p>Source: monthly portfolio disclosures of the respective AMCs (SEBI), as of ' + mon(month) + '. Buy/sell values are SAMRIV estimates from month-on-month changes in quantity × month-end price; actual traded prices differ, and splits, bonus issues or mergers may appear as changes. Shown for information and education only; not investment advice or a recommendation to buy, sell or hold any security or scheme. Mutual fund investments are subject to market risks, read all scheme related documents carefully.</p>' +
      '<p class="xr-brand">SAMRIV Capital Services · AMFI-registered Mutual Fund Distributor · ARN-327357 · samriv.in · +91 86904 42078</p></footer></article>';
  }
  function statRow(items) { return '<div class="xr-stats">' + items.map(function (x) { return '<div><b class="' + (x[2] || '') + '">' + x[0] + '</b><span>' + x[1] + '</span></div>'; }).join('') + '</div>'; }

  /* ---------- view: fund house ---------- */
  function viewAmc(amcName, schemes, catLabel, month, prev) {
    var A = aggregate(schemes), net = A.bought - A.sold, tot = schemes.length;
    var buys = A.stocks.filter(function (o) { return o.flow > 0.05; }).sort(function (p, q) { return q.flow - p.flow; });
    var sells = A.stocks.filter(function (o) { return o.flow < -0.05; }).sort(function (p, q) { return p.flow - q.flow; });
    var share = A.bought + A.sold ? Math.round(A.bought / (A.bought + A.sold) * 100) : 50;
    function list(arr, buy) {
      var max = arr.length ? Math.abs(arr[0].flow) : 1;
      return '<ol class="xr-rank">' + arr.slice(0, 10).map(function (o, i) {
        var fresh = buy ? o.mv0 < 0.01 : o.mv1 < 0.01, fs = buy ? o.buyF : o.sellF;
        return '<li class="' + (buy ? (fresh ? 'is-new' : 'is-inc') : (fresh ? 'is-exit' : 'is-dec')) + '"><span class="xr-n">' + ('0' + (i + 1)).slice(-2) + '</span>' +
          '<span class="xr-bar" style="--w:' + Math.max(8, Math.abs(o.flow) / max * 100) + '%"><b>' + esc(o.name) + '</b></span>' +
          '<span class="xr-v">' + crs(Math.abs(o.flow)) + '</span><span class="xr-f">' + fundsLabel(uniq(fs.map(function (s) { return s.id; })), tot) + '</span>' +
          '<span class="xr-c">' + esc(uniq(fs.map(function (s) { return shortCat(s.cat); })).join(', ')) + '</span></li>';
      }).join('') + '</ol>';
    }
    var up = A.sectors.filter(function (z) { return z.dw > 0.005; }).sort(function (p, q) { return q.dw - p.dw; }).slice(0, 10);
    var dn = A.sectors.filter(function (z) { return z.dw < -0.005; }).sort(function (p, q) { return p.dw - q.dw; }).slice(0, 10);
    function secList(arr, good) {
      var max = Math.max.apply(null, arr.map(function (z) { return Math.abs(z.dw); }).concat([0.01]));
      return '<table class="xr-sec"><thead><tr><th>Sector</th><th>Weight change</th><th>₹ traded</th><th>Now</th></tr></thead><tbody>' + arr.map(function (z) {
        return '<tr><td>' + esc(z.name) + '</td><td><i class="xr-sb ' + (good ? 'up' : 'dn') + '" style="--w:' + Math.max(4, Math.abs(z.dw) / max * 100) + '%"></i>' + (z.dw > 0 ? '+' : '') + z.dw.toFixed(2) + ' pts</td>' +
          '<td class="' + (z.flow >= 0 ? 'pos' : 'neg') + '">' + (z.flow ? crs(z.flow) : '–') + '</td><td>' + z.w1.toFixed(2) + '%</td></tr>'; }).join('') + '</tbody></table>';
    }
    var body = statRow([[cr(net, true), 'Net ' + (net >= 0 ? 'bought' : 'sold'), net >= 0 ? 'pos' : 'neg'], [A.traded, 'Stocks traded'], [cr(A.tot1), 'Equity held'], [tot, tot === 1 ? 'Scheme' : 'Schemes']]) +
      '<div class="xr-split"><span class="b" style="width:' + share + '%">Bought ' + crs(A.bought) + '</span><span class="s" style="width:' + (100 - share) + '%">' + crs(A.sold) + ' sold</span></div>' +
      '<div class="xr-cols"><section><h3 class="pos">Top buys <small>' + Math.min(10, buys.length) + ' of ' + buys.length + ' stocks</small></h3><p class="xr-key"><i class="k-new"></i>Fresh buy <i class="k-inc"></i>Increased</p>' + list(buys, true) + '</section>' +
      '<section><h3 class="neg">Top sells <small>' + Math.min(10, sells.length) + ' of ' + sells.length + ' stocks</small></h3><p class="xr-key"><i class="k-exit"></i>Exit <i class="k-dec"></i>Decreased</p>' + list(sells, false) + '</section></div>' +
      '<h3 class="xr-h">Sector rotation <small>change in each sector’s share of equity holdings</small></h3>' +
      '<div class="xr-cols"><section><h4 class="pos">Weight up</h4>' + secList(up, true) + '</section><section><h4 class="neg">Weight down</h4>' + secList(dn, false) + '</section></div>' +
      '<p class="xr-note">A sector can lose weight without being sold: when prices of other sectors rise or new money goes elsewhere, its share falls. “₹ traded” shows actual net buying or selling.</p>';
    return poster('Fund house activity', esc(shortAmc(amcName)), esc(catLabel) + ' · ' + tot + ' scheme' + (tot === 1 ? '' : 's'), body, month, prev);
  }

  /* ---------- view: category across AMCs ---------- */
  function viewCat(cat, schemes, month, prev) {
    var tot = schemes.length, rows = { I: {}, N: {}, D: {}, X: {} }, sum = { I: 0, N: 0, D: 0, X: 0 }, secIn = {}, secOut = {};
    schemes.forEach(function (s) {
      s.rows.forEach(function (r) {
        var t = r[10]; if (!rows[t]) return;
        var o = rows[t][r[2]] || (rows[t][r[2]] = { name: r[0], v: 0, f: [], amcs: [] });
        o.v += Math.abs(r[9] || 0); o.f.push(s.id); o.amcs.push(shortAmc(s.amcName)); sum[t] += Math.abs(r[9] || 0);
        var bag = (r[9] || 0) >= 0 ? secIn : secOut, z = bag[r[1]] || (bag[r[1]] = { v: 0, n: {} }); z.v += Math.abs(r[9] || 0); z.n[r[2]] = 1;
      });
    });
    function table(t, n) {
      var arr = Object.keys(rows[t]).map(function (k) { return rows[t][k]; }).sort(function (p, q) { return q.v - p.v; });
      return '<p class="xr-tag t-' + t + '"><b>' + { I: 'Increased', N: 'Fresh buys', D: 'Decreased', X: 'Complete exits' }[t] + '</b><span>' + arr.length + ' stocks — ' + crs(sum[t]) + '</span></p>' +
        '<table class="xr-tbl"><thead><tr><th>Stock</th><th>₹ value</th><th>Funds</th><th>Fund houses</th></tr></thead><tbody>' + arr.slice(0, n).map(function (o) {
          return '<tr><td>' + esc(o.name) + '</td><td class="v">' + crs(o.v) + '</td><td><span class="xr-fn">' + uniq(o.f).length + '/' + tot + '</span></td><td class="xr-fh">' + esc(uniq(o.amcs).join(', ')) + '</td></tr>'; }).join('') +
        '</tbody></table>' + (arr.length > n ? '<p class="xr-more">+ ' + (arr.length - n) + ' more stocks</p>' : '');
    }
    function bars(bag, cls) {
      var net = {}; Object.keys(secIn).forEach(function (k) { net[k] = (net[k] || 0) + secIn[k].v; }); Object.keys(secOut).forEach(function (k) { net[k] = (net[k] || 0) - secOut[k].v; });
      var arr = Object.keys(net).map(function (k) { return { name: k, v: net[k], n: Object.keys((bag[k] || { n: {} }).n).length }; })
        .filter(function (x) { return cls === 'in' ? x.v > 0 : x.v < 0; }).sort(function (p, q) { return Math.abs(q.v) - Math.abs(p.v); }).slice(0, 10);
      var max = arr.length ? Math.abs(arr[0].v) : 1;
      return '<div class="xr-vbars ' + cls + '">' + arr.map(function (x) { return '<div><em>' + crs(Math.abs(x.v)) + '</em><i style="height:' + Math.max(6, Math.abs(x.v) / max * 100) + '%"><b>' + x.n + '</b></i><span>' + esc(x.name) + '</span></div>'; }).join('') + '</div>';
    }
    var amcs = uniq(schemes.map(function (s) { return s.amcName; }));
    var bought = sum.I + sum.N, sold = sum.D + sum.X;
    var body = '<div class="xr-twin">' +
      '<section class="in"><h3>Stocks with highest ₹ inflow</h3>' + statRow([[crs(bought), 'Total bought', 'pos'], [Object.keys(rows.N).length + ' stocks', 'Fresh buys'], [Object.keys(rows.I).length + ' stocks', 'Increased']]) +
        table('I', 12) + table('N', 12) + '<h4 class="xr-h4">Net sector inflow <small>number in bar = stocks</small></h4>' + bars(secIn, 'in') + '</section>' +
      '<section class="out"><h3>Stocks with highest ₹ outflow</h3>' + statRow([[crs(sold), 'Total sold', 'neg'], [Object.keys(rows.X).length + ' stocks', 'Exits'], [Object.keys(rows.D).length + ' stocks', 'Decreased']]) +
        table('D', 12) + table('X', 12) + '<h4 class="xr-h4">Net sector outflow <small>number in bar = stocks</small></h4>' + bars(secOut, 'out') + '</section></div>';
    return poster('Inflow / outflow', esc(cat) + ' funds', tot + ' schemes from ' + amcs.length + ' fund house' + (amcs.length === 1 ? '' : 's') + ': ' + esc(amcs.map(shortAmc).join(', ')), body, month, prev);
  }

  /* ---------- view: scheme ---------- */
  function viewScheme(s) {
    var held = s.rows.filter(function (r) { return r[10] !== 'X'; }).sort(function (p, q) { return (q[3] || 0) - (p[3] || 0); });
    var sec = {}; held.forEach(function (r) { sec[r[1]] = (sec[r[1]] || 0) + (r[3] || 0); });
    var secs = Object.keys(sec).map(function (k) { return [k, sec[k]]; }).sort(function (p, q) { return q[1] - p[1]; });
    var maxS = secs.length ? secs[0][1] : 1, a = s.alloc;
    var perf = ['1m', '3m', '6m', '1y', '3y', '5y'].map(function (k) {
      var v = s.ret[k], c = s.catRet[k];
      return '<div><b class="' + (v == null ? '' : v >= (c == null ? -1e9 : c) ? 'pos' : 'neg') + '">' + (v == null ? '–' : sp(v)) + '</b><small>vs ' + (c == null ? '–' : sp(c)) + '</small><span>' + k.toUpperCase() + (k.slice(-1) === 'y' && k !== '1y' ? ' CAGR' : '') + '</span></div>';
    }).join('');
    var chips = [['Equity', a.equity, 'eq'], ['Foreign equity', a.foreign, 'fx'], ['Debt', a.debt, 'dt'], ['REITs / units / others', a.other, 'ot'], ['Derivatives', a.deriv, 'dv'], ['Cash & others', a.cash, 'cs']]
      .filter(function (c) { return Math.abs(c[1] || 0) >= 0.05; }).map(function (c) { return '<span class="xr-chip ' + c[2] + '">' + c[0] + ': ' + pc(c[1], 1) + '</span>'; }).join('');
    var one = statRow([[s.nav ? '₹' + s.nav.toFixed(2) : '–', 'NAV (Regular)'], [cr(s.aum), 'AUM'], [s.stocks, 'Stocks'], [pc(s.top10, 1), 'Top 10 weight']]) +
      '<h3 class="xr-h">Performance <small>Regular plan, growth · vs category average · NAV as on ' + esc(s.navDate || '') + '</small></h3><div class="xr-perf">' + perf + '</div>' +
      '<div class="xr-cols"><section><h3 class="xr-h">Top holdings <small>' + held.length + '</small></h3><ol class="xr-hold">' + held.slice(0, 12).map(function (r) {
        return '<li><span>' + esc(r[0]) + '</span><b>' + pc(r[3]) + '</b></li>'; }).join('') + '</ol></section>' +
      '<section><h3 class="xr-h">Top sectors <small>' + secs.length + '</small></h3><ul class="xr-secs">' + secs.slice(0, 12).map(function (z) {
        return '<li><span>' + esc(z[0]) + '</span><i style="--w:' + Math.max(4, z[1] / maxS * 100) + '%"></i><b>' + z[1].toFixed(1) + '%</b></li>'; }).join('') + '</ul></section></div>' +
      '<h3 class="xr-h">Asset allocation</h3><div class="xr-chips">' + chips + (a.deriv ? '<span class="xr-chip ne">Net equity: ' + pc((a.equity || 0) + (a.foreign || 0) + (a.deriv || 0), 1) + '</span>' : '') + '</div>' +
      '<h3 class="xr-h">Concentration</h3><div class="xr-conc"><p><span>Top 5</span><i style="--w:' + (s.top5 || 0) + '%"></i><b>' + pc(s.top5) + '</b></p><p><span>Top 10</span><i class="b" style="--w:' + (s.top10 || 0) + '%"></i><b>' + pc(s.top10) + '</b></p>' +
      '<em>' + ((s.top10 || 0) < 35 ? 'Well diversified' : (s.top10 || 0) < 55 ? 'Moderately concentrated' : 'Concentrated') + '</em></div>';
    var p1 = poster('Scheme one-pager', esc(s.name), '<span class="xr-cat">' + esc(s.cat) + '</span> ' + esc(s.amcName), one, s.month, null);

    var order = { N: 0, X: 1, I: 2, D: 3, H: 4 }, lab = { N: 'New', X: 'Exit', I: 'Inc', D: 'Dec', H: 'Hold' };
    var rows = s.rows.slice().sort(function (p, q) { return order[p[10]] - order[q[10]] || Math.abs(q[9] || 0) - Math.abs(p[9] || 0) || (q[3] || 0) - (p[3] || 0); });
    var cnt = { N: 0, X: 0, I: 0, D: 0, H: 0 }; rows.forEach(function (r) { cnt[r[10]]++; });
    var ev = statRow([[rows.length, 'Total'], [cnt.N, 'Fresh buys', 'pos'], [cnt.X, 'Exits', 'neg'], [cnt.I, 'Increased', 'blu'], [cnt.D, 'Decreased', 'org'], [cnt.H, 'Held']]) +
      '<table class="xr-tbl xr-ev"><thead><tr><th>#</th><th>Stock</th><th>Sector</th><th>Status</th><th>Δ change</th><th>' + (s.prevMonth ? mon(s.prevMonth).slice(0, 3) : 'Before') + '</th><th>' + mon(s.month).slice(0, 3) + '</th></tr></thead><tbody>' +
      rows.map(function (r, i) {
        var dq = (r[7] || 0) - (r[8] || 0), dw = (r[3] || 0) - (r[4] || 0);
        return '<tr class="st-' + r[10] + '"><td>' + (i + 1) + '</td><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td><td class="st">' + lab[r[10]] + '</td>' +
          '<td>' + (r[10] === 'H' ? (dw ? sp(dw) : '–') : (dq > 0 ? '+' : '') + qty(dq) + ' (' + sp(dw) + ')') + '</td><td>' + (r[8] ? qty(r[8]) + ' (' + pc(r[4], 1) + ')' : '–') + '</td><td>' + (r[7] ? qty(r[7]) + ' (' + pc(r[3], 1) + ')' : '–') + '</td></tr>';
      }).join('') + '</tbody></table>';
    var p2 = s.prevMonth ? poster('Portfolio changes', esc(s.name), 'What changed in the portfolio this month', ev, s.month, s.prevMonth) : '';
    return p1 + p2;
  }

  /* ---------- render ---------- */
  function busy(t) { out.innerHTML = '<p class="xr-wait">' + (t || 'Loading…') + '</p>'; }
  function render() {
    syncUrl();
    var a = selAmc.value, c = selCat.value, sv = selSch.value;
    if (!a && !c) { out.innerHTML = '<div class="xr-empty"><h3>Choose a fund house or a category</h3><p>Pick a fund house to see what it bought and sold, or a category to see inflows and outflows across all fund houses. Then choose a scheme for its one-pager.</p></div>'; return; }
    busy();
    var job;
    if (sv) {
      var p = sv.split('|');
      job = load(amcMonth(p[0]) + '/amc/' + p[0] + '.json').then(function (d) {
        var s = d.schemes.filter(function (x) { return x.id === p[1]; })[0];
        return s ? viewScheme(s) : '<p class="xr-wait">This scheme is not available this month.</p>';
      });
    } else if (a) {
      job = load(amcMonth(a) + '/amc/' + a + '.json').then(function (d) {
        var list = d.schemes.filter(function (s) { return !c || s.cat === c; });
        return viewAmc(d.name, list, c || 'All equity & hybrid schemes', d.month, d.prevMonth);
      });
    } else {
      var cat = IDX.cats.filter(function (x) { return x.name === c; })[0];
      var months = uniq(IDX.amcs.filter(function (x) { return x.schemes.some(function (s) { return s.cat === c; }); }).map(function (x) { return x.month; })).sort();
      job = Promise.all(months.map(function (m) { return load(m + '/cat/' + cat.slug + '.json').catch(function () { return { schemes: [] }; }); })).then(function (ds) {
        var list = [].concat.apply([], ds.map(function (d) { return d.schemes; }));
        var m = months[months.length - 1], pm = list.length ? list[0].prevMonth : null;
        return viewCat(c, list, m, pm);
      });
    }
    job.then(function (html) { out.innerHTML = html + tools(); bindTools(); }).catch(function () { out.innerHTML = '<p class="xr-wait">The data could not be loaded. Please check your connection and try again.</p>'; });
  }

  /* ---------- save / share ---------- */
  function tools() {
    return '<div class="xr-tools"><button type="button" class="btn btn-gold" data-x="png">Download image</button><button type="button" class="btn btn-ghost" data-x="pdf">Download PDF</button>' +
      '<button type="button" class="btn btn-ghost" data-x="share">Share on WhatsApp</button><p class="xr-tmsg" role="status"></p></div>';
  }
  function fileBase() { var t = (selSch.selectedOptions[0] && selSch.value ? selSch.selectedOptions[0].text : (selAmc.value ? selAmc.selectedOptions[0].text : '') + ' ' + (selCat.value || ''));
    return 'SAMRIV-Fund-XRay-' + t.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + (IDX.latest || ''); }
  function snap() {
    var H = window.htmlToImage; if (!H) return Promise.reject(new Error('lib'));
    var cards = [].slice.call(out.querySelectorAll('.xr-poster'));
    document.documentElement.classList.add('xr-exporting');   // desktop layout (1000px) even on a phone
    var go = function () { return cards.reduce(function (p, el) { return p.then(function (acc) {
      return H.toCanvas(el, { pixelRatio: 2, backgroundColor: '#ffffff', width: el.offsetWidth, height: el.offsetHeight, style: { margin: '0', boxShadow: 'none' } }).then(function (cv) { acc.push(cv); return acc; }); }); }, Promise.resolve([])); };
    return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); }).then(go)
      .finally(function () { document.documentElement.classList.remove('xr-exporting'); });
  }
  function say(t, bad) { var m = out.querySelector('.xr-tmsg'); if (m) { m.textContent = t; m.className = 'xr-tmsg' + (bad ? ' bad' : ''); } }
  function toBlob(cv) { return new Promise(function (res) { cv.toBlob(res, 'image/png'); }); }
  function joined(cvs) {
    if (cvs.length === 1) return cvs[0];
    var w = Math.max.apply(null, cvs.map(function (c) { return c.width; })), gap = 40, h = cvs.reduce(function (s, c) { return s + c.height; }, 0) + gap * (cvs.length - 1);
    var j = document.createElement('canvas'); j.width = w; j.height = h; var g = j.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    var y = 0; cvs.forEach(function (c) { g.drawImage(c, 0, y); y += c.height + gap; }); return j;
  }
  function download(blob, name) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
  function pdfOf(cvs) {
    var J = window.jspdf && window.jspdf.jsPDF; if (!J) throw new Error('lib');
    var doc = new J({ unit: 'mm', format: 'a4' }), W = 210, H = 297, M = 8, first = true;
    cvs.forEach(function (cv) {
      var pw = W - 2 * M, pxPerMm = cv.width / pw, sliceH = Math.floor((H - 2 * M) * pxPerMm), y = 0;
      while (y < cv.height) {
        var h = Math.min(sliceH, cv.height - y), part = document.createElement('canvas'); part.width = cv.width; part.height = h;
        part.getContext('2d').drawImage(cv, 0, y, cv.width, h, 0, 0, cv.width, h);
        if (!first) doc.addPage(); first = false;
        doc.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', M, M, pw, h / pxPerMm); y += h;
      }
    });
    return doc;
  }
  function bindTools() {
    out.querySelectorAll('[data-x]').forEach(function (b) {
      b.addEventListener('click', function () {
        var x = b.dataset.x; say('Preparing…');
        snap().then(function (cvs) {
          if (x === 'pdf') { pdfOf(cvs).save(fileBase() + '.pdf'); say('Your PDF is downloading.'); if (window.gtag) gtag('event', 'xray_pdf'); return; }
          return toBlob(joined(cvs)).then(function (blob) {
            var name = fileBase() + '.png';
            if (x === 'share') {
              var file = null; try { file = new File([blob], name, { type: 'image/png' }); } catch (e) {}
              if (file && navigator.canShare && navigator.canShare({ files: [file] })) { say('Choose WhatsApp and the chat to send it to.'); if (window.gtag) gtag('event', 'xray_share');
                return navigator.share({ files: [file] }).catch(function (e) { if (e && e.name !== 'AbortError') { download(blob, name); say('Sharing is not available here, so the image has downloaded. Attach it in WhatsApp.'); } else say(''); }); }
              download(blob, name); say('The image has downloaded. Open WhatsApp and attach it (📎 → Gallery or Document).'); return;
            }
            download(blob, name); say('Your image is downloading.'); if (window.gtag) gtag('event', 'xray_image');
          });
        }).catch(function () { say('Could not prepare the file. Please check your internet connection and try again.', true); });
      });
    });
  }

  /* ---------- start ---------- */
  selAmc.addEventListener('change', function () { fillCat(); fillScheme(); selSch.value = ''; render(); });
  selCat.addEventListener('change', function () { fillScheme(); selSch.value = ''; render(); });
  selSch.addEventListener('change', render);

  load('index.json').then(function (d) {
    IDX = d; cache = {}; cache['index.json'] = Promise.resolve(d);
    $('#xrMonth').textContent = mon(d.latest); $('#xrCount').textContent = d.amcs.length;
    fillAmc();
    var q = new URLSearchParams(location.search);
    if (q.get('amc')) selAmc.value = q.get('amc');
    fillCat(); if (q.get('cat')) selCat.value = q.get('cat');
    fillScheme(); if (q.get('scheme')) { var o = [].slice.call(selSch.options).filter(function (x) { return x.value.split('|')[1] === q.get('scheme'); })[0]; if (o) selSch.value = o.value; }
    render();
  }).catch(function () { out.innerHTML = '<p class="xr-wait">Fund X-Ray data is not available right now. Please try again later.</p>'; });
})();
