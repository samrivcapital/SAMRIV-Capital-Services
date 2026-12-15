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
  var S = { amc: '', cat: '', theme: '', scheme: '' }, out = $('#xrOut'), amcFilter = '', amcOpen = false, TOPN = 6;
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
  function shortName(n) { return String(n || '').replace(/\s+-\s+Regular.*$/i, '').replace(/\s+Fund$/, ''); }
  function shortAmc(n) { return n.replace(/ Mutual Fund$/, '').replace('Motilal Oswal', 'Motilal'); }

  /* ---------- data ---------- */
  function load(path) {
    if (cache[path]) return cache[path];
    cache[path] = fetch(BASE + path + '?v=' + encodeURIComponent((IDX && IDX.built) || Date.now())).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
    return cache[path];
  }
  // the month whose files we read for an AMC / category
  function amcMonth(id) { var a = IDX.amcs.filter(function (x) { return x.id === id; })[0]; return a && a.month; }

  /* ---------- picker: search, fund house cards, category chips, scheme cards ---------- */
  var PAL = ['#1E5E4E', '#2F5DA8', '#A27A3A', '#B4235A', '#7A5C9E', '#C77A1E', '#2F7F6E', '#4F6F9E', '#8E4A3A', '#3E6B2C'];
  function hue(t) { var h = 0; for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) % 997; return PAL[h % PAL.length]; }
  function initials(n) { var w = shortAmc(n).replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean); return (w.length > 1 ? w[0][0] + w[1][0] : w[0].slice(0, 2)).toUpperCase(); }
  function lcr(v) { return v >= 100000 ? '₹' + (v / 100000).toFixed(2) + ' L Cr' : '₹' + Math.round(v).toLocaleString('en-IN') + ' Cr'; }
  function amcById(id) { return IDX.amcs.filter(function (x) { return x.id === id; })[0]; }
  // Sectoral & Thematic is split into themes by scheme name (Banking, Manufacturing, MNC …)
  var TH = 'Sectoral & Thematic';
  var THEMES = [['Banking & Financial', /\b(bank|banking|financial|bfsi)\b/], ['Technology & Innovation', /technolog|\btech\b|teck|digital|innovat/], ['Healthcare & Pharma', /pharma|health/],
    ['Consumption', /consum|fmcg|rural/], ['Manufacturing & Defence', /manufactur|defence/], ['Infrastructure & Housing', /infra|housing|build india|\bpower\b|economic reform/],
    ['Transport & Auto', /transport|logistic|automotive/], ['PSU', /\bpsu\b/], ['Energy & Commodities', /energy|commodit|resources/], ['MNC', /\bmnc\b/],
    ['Services & Exports', /services|export/], ['ESG & Ethical', /\besg\b|ethical/], ['International', /international|\bus\b|japan|taiwan|asian|global|nasdaq|world|china/],
    ['Quant & Factor', /quant|momentum|factor|minimum variance|quality|low vol/], ['Business Cycle & Special Situations', /business cycle|rotation|special opportunit|conglomerate|opportunit|pioneer|\bipo\b|comma/]];
  var IXF = 'Index Funds';
  var IDXG = [['Debt index (SDL / G-Sec)', /\bsdl\b|g-sec|gilt|crisil/], ['Nifty 50 & Sensex', /nifty ?50 index|nifty 50 plan|\bsensex index|bse sensex\b(?! next)|elss tax saver nifty50|^sbi nifty index/],
    ['International', /\bus\b|nasdaq|s&p 500|hang seng|global|world|international|japan|china/], ['Factor & smart beta', /momentum|quality|value|alpha|low vol|equal weight|dividend|quant|enhanced|shariah/],
    ['Sector & theme', /bank|financ|\bit\b|niftyit|digital|tech|internet|pharma|health|auto|realty|metal|fmcg|consum|psu|defence|energy|infra|manufactur|commodit|chemical|railway|tourism|capital market|cpse|\bev\b|new age|innovation|mnc|housing|sector leaders|business groups/],
    ['Next 50 & Large-Midcap', /next ?50|nifty ?100\b|large ?midcap|large ?& ?mid|nifty ?200 index|sensex next|top 100/], ['Midcap', /mid ?cap/], ['Smallcap', /small ?cap|microcap/],
    ['Broad market', /500|total market|midsmall|multicap|flexicap|1000/]];
  var GROUPS = {}; GROUPS[TH] = { list: THEMES, other: 'Other themes', short: 'Thematic', label: 'Themes in Sectoral &amp; Thematic', word: 'Theme' };
  GROUPS[IXF] = { list: IDXG, other: 'Other index funds', short: 'Index', label: 'Types of index funds', word: 'Index type' };
  function themeOf(name, cat) { var g = GROUPS[cat || TH], n = String(name || '').toLowerCase(); for (var i = 0; i < g.list.length; i++) if (g.list[i][1].test(n)) return g.list[i][0]; return g.other; }
  function inTheme(s, cat) { return !GROUPS[cat] || !S.theme || themeOf(s.name, cat) === S.theme; }
  function catTitle(c) { return GROUPS[c] && S.theme ? GROUPS[c].short + ' · ' + S.theme : c; }
  function schemesIn(amc, cat) { var l = []; IDX.amcs.forEach(function (x) { if (amc && x.id !== amc) return; x.schemes.forEach(function (s) { if ((!cat || s.cat === cat) && inTheme(s, cat)) l.push({ amc: x, s: s }); }); }); return l; }
  function drawPicker() {
    // fund houses
    var f = amcFilter.toLowerCase();
    var amcs = IDX.amcs.filter(function (a) { return !f || a.name.toLowerCase().indexOf(f) > -1; })
      .map(function (a) { a._aum = a.schemes.reduce(function (t, s) { return t + (s.aum || 0); }, 0); return a; })
      .sort(function (p, q) { return q._aum - p._aum; });
    // tidy layout: the 8 largest fund houses as cards, the rest in an A–Z list behind "View all"
    var listMode = amcOpen || !!f, el = $('#xrAmcs');
    var card = function (a) { var on = S.amc === a.id;
      return '<button type="button" class="xr-amc' + (on ? ' on' : '') + '" data-amc="' + a.id + '"' + (on ? ' aria-pressed="true" title="Tap again to unselect"><i class="xr-x" aria-hidden="true">×</i>' : '>') +
        '<span class="mono" style="--c:' + hue(a.name) + '">' + initials(a.name) + '</span><b>' + esc(shortAmc(a.name)) + '</b><small>' + (a.month !== IDX.latest ? '<em class="xr-old">' + mon(a.month) + ' data</em> · ' : '') +
        '<span class="n">' + a.schemes.length + '</span> schemes<span class="aum"> · <span class="n">' + lcr(a._aum) + '</span></span></small></button>'; };
    var row = function (a) { var on = S.amc === a.id;
      return '<button type="button" class="xr-amcl' + (on ? ' on' : '') + '" data-amc="' + a.id + '"' + (on ? ' aria-pressed="true" title="Tap again to unselect"' : '') + '><span class="mono" style="--c:' + hue(a.name) + '">' + initials(a.name) + '</span><b>' + esc(shortAmc(a.name)) + '</b><i>' + (on ? '×' : a.schemes.length) + '</i></button>'; };
    var allBtn = '<button type="button" class="xr-amc all' + (!S.amc ? ' on' : '') + '" data-amc=""><span class="mono">ALL</span><b>All fund houses</b><small>' + IDX.amcs.length + ' AMCs · compare by category</small></button>';
    if (listMode) {
      var az = amcs.slice().sort(function (p, q) { return shortAmc(p.name).localeCompare(shortAmc(q.name)); });
      el.className = 'xr-amcs list';
      el.innerHTML = (f ? '' : '<button type="button" class="xr-amore top" data-amcmore="0">▴ Back to top fund houses</button>') +
        (amcs.length ? az.map(row).join('') : '<p class="xr-none">No fund house matches “' + esc(amcFilter) + '”.</p>');
    } else {
      var top = amcs.slice(0, TOPN), sel = amcs.filter(function (a) { return a.id === S.amc; })[0];
      if (sel && top.indexOf(sel) < 0) top = top.slice(0, TOPN - 1).concat([sel]);
      el.className = 'xr-amcs';
      var rest = IDX.amcs.length - top.length;
      el.innerHTML = allBtn + top.map(card).join('') +
        '<button type="button" class="xr-amc more" data-amcmore="1"><span class="mono">+' + rest + '</span><b>View all ' + IDX.amcs.length + '</b><small>A–Z list</small></button>';
    }
    // categories (counts for the chosen fund house)
    var cnt = {}; schemesIn(S.amc, '').forEach(function (x) { cnt[x.s.cat] = (cnt[x.s.cat] || 0) + 1; });
    var html = S.amc ? '<div class="xr-chips-row"><button type="button" class="xr-c' + (!S.cat ? ' on' : '') + '" data-cat="">All categories</button></div>' : '', grp = '';
    IDX.cats.slice().sort(function (p, q) { return (p.group === 'Equity' ? 0 : 1) - (q.group === 'Equity' ? 0 : 1); }).forEach(function (c) {
      if (c.group !== grp) { html += (grp ? '</div>' : '') + '<p class="xr-cg">' + c.group + '</p><div class="xr-chips-row">'; grp = c.group; }
      var n = cnt[c.name] || 0;
      html += '<button type="button" class="xr-c' + (S.cat === c.name ? ' on' : '') + (n ? '' : ' off') + '" data-cat="' + esc(c.name) + '"' + (n ? '' : ' disabled') + (S.cat === c.name ? ' aria-pressed="true" title="Tap again to unselect"' : '') + '>' + esc(c.name) + (S.cat === c.name ? '<i class="xr-cx">×</i>' : '<i>' + n + '</i>') + '</button>';
    });
    if (GROUPS[S.cat]) {   // theme / index-type chips
      var G = GROUPS[S.cat], tc = {}; IDX.amcs.forEach(function (x) { if (S.amc && x.id !== S.amc) return; x.schemes.forEach(function (s) { if (s.cat === S.cat) { var t = themeOf(s.name, S.cat); tc[t] = (tc[t] || 0) + 1; } }); });
      html += '</div><p class="xr-cg">' + G.label + '</p><div class="xr-chips-row xr-themes"><button type="button" class="xr-c' + (!S.theme ? ' on' : '') + '" data-th="">All</button>' +
        G.list.map(function (t) { return t[0]; }).concat([G.other]).filter(function (t) { return tc[t]; }).map(function (t) {
          return '<button type="button" class="xr-c' + (S.theme === t ? ' on' : '') + '" data-th="' + esc(t) + '"' + (S.theme === t ? ' aria-pressed="true"' : '') + '>' + esc(t) + (S.theme === t ? '<i class="xr-cx">×</i>' : '<i>' + tc[t] + '</i>') + '</button>'; }).join('');
    }
    $('#xrCats').innerHTML = html + '</div>';
    // schemes
    var list = (S.amc || S.cat) ? schemesIn(S.amc, S.cat).sort(function (p, q) { return (q.s.aum || 0) - (p.s.aum || 0); }) : [];
    var box = $('#xrSchemes'), popular = !S.amc && !S.cat;
    if (popular) list = schemesIn('', '').filter(function (x) { return x.s.cat !== 'Index Funds'; }).sort(function (p, q) { return (q.s.aum || 0) - (p.s.aum || 0); }).slice(0, 8);
    var sh = $('#xrSchH'); if (sh) sh.textContent = popular ? 'Most popular schemes · or pick a fund house / category above' : list.length + ' scheme' + (list.length === 1 ? '' : 's') + ' · tap one for its one-pager';
    var a0 = S.amc && amcById(S.amc);
    var p1 = $('#xrPick1'), p2 = $('#xrPick2');
    if (p1) { p1.textContent = a0 ? '✓ ' + shortAmc(a0.name) : ''; p1.closest('.xr-step').classList.toggle('done', !!a0); }
    if (p2) { p2.textContent = S.cat ? '✓ ' + catTitle(S.cat) : ''; p2.closest('.xr-step').classList.toggle('done', !!S.cat); }
    if (!list.length) box.innerHTML = '<p class="xr-none">Choose a fund house or a category to see its schemes.</p>';
    else box.innerHTML = list.map(function (x, i) { var v = x.amc.id + '|' + x.s.id;
      return '<button type="button" class="xr-sc' + (S.scheme === v ? ' on' : '') + (i >= 12 && S.scheme !== v ? ' more' : '') + '" data-sch="' + v + '"' + (S.scheme === v ? ' aria-pressed="true" title="Tap again to unselect">' + '<i class="xr-x" aria-hidden="true">×</i>' : '>') + '<span class="mono sm" style="--c:' + hue(x.amc.name) + '">' + initials(x.amc.name) + '</span><b>' + esc(x.s.name) + '</b><small>' + esc(GROUPS[x.s.cat] ? (x.s.cat === IXF ? 'Index · ' : '') + themeOf(x.s.name, x.s.cat) : x.s.cat) + ' · ' + (x.s.aum ? lcr(x.s.aum) : '') + '</small></button>'; }).join('') +
      (list.length > 12 ? '<button type="button" class="xr-showall" data-all>Show all ' + list.length + ' schemes</button>' : '');
    // breadcrumb
    var a = S.amc && amcById(S.amc), sc = S.scheme && schemesIn(S.scheme.split('|')[0], '').filter(function (x) { return x.s.id === S.scheme.split('|')[1]; })[0];
    var parts = [];
    parts.push('<span class="cr">' + (a ? esc(shortAmc(a.name)) : 'All fund houses') + (a ? '<button type="button" data-clear="amc" aria-label="Clear fund house">×</button>' : '') + '</span>');
    parts.push('<span class="cr">' + (S.cat ? esc(catTitle(S.cat)) : 'All categories') + (S.cat ? '<button type="button" data-clear="cat" aria-label="Clear category">×</button>' : '') + '</span>');
    if (sc) parts.push('<span class="cr on">' + esc(sc.s.name) + '<button type="button" data-clear="scheme" aria-label="Clear scheme">×</button></span>');
    var mode = sc ? 'Scheme one-pager, full holdings and changes' : a ? 'What ' + esc(shortAmc(a.name)) + ' bought and sold' : S.cat ? 'Inflow and outflow across fund houses' : 'Choose where to start';
    $('#xrCrumbs').innerHTML = '<div class="xr-crumb">' + parts.join('<i>›</i>') + '</div><p class="xr-mode">' + mode + ((S.amc || S.cat || S.scheme) ? ' <button type="button" class="xr-clearall" data-clear="all">Clear all ×</button>' : '') + '</p>';
    $('#xrAmcN').textContent = IDX.amcs.length + ' covered';
  }
  function setState(k, v, keep) {
    S[k] = v;
    if (k === 'amc') { if (S.cat && !schemesIn(v, S.cat).length) S.cat = ''; if (!keep) S.scheme = ''; }
    if (k === 'cat' && !keep) S.scheme = '';
    if (k === 'cat') S.theme = '';
    if (k === 'theme' && !keep) S.scheme = '';
    drawPicker(); render();
    if (k === 'scheme' && v) { var t = $('#xrOut'); if (t && t.scrollIntoView) setTimeout(function () { t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60); }
  }
  function bindPicker() {
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-amcmore],[data-amc],[data-cat],[data-th],[data-sch],[data-clear],[data-all],[data-pick]'); if (!b || !root.contains(b)) return;
      if (b.hasAttribute('data-amcmore')) { amcOpen = b.getAttribute('data-amcmore') === '1'; drawPicker(); return; }
      if (b.hasAttribute('data-all')) { $('#xrSchemes').classList.add('all'); b.remove(); return; }
      if (b.hasAttribute('data-clear')) { var k = b.getAttribute('data-clear');
        if (k === 'all') { S.amc = ''; S.cat = ''; S.theme = ''; S.scheme = ''; S.noAuto = false; drawPicker(); render(); return; }
        if (k === 'scheme') { S.noAuto = true; setState('scheme', ''); } else { S.noAuto = false; setState(k, ''); } return; }
      if (b.hasAttribute('data-pick')) { var v = b.getAttribute('data-pick').split('~'); S.amc = v[0]; S.cat = v[1]; S.scheme = v[2] || ''; S.theme = v[3] || ''; $('#xrSearch').value = ''; $('#xrSuggest').hidden = true; drawPicker(); render(); return; }
      if (b.hasAttribute('data-amc')) { var va = b.getAttribute('data-amc'); S.noAuto = false; setState('amc', S.amc === va ? '' : va); }
      else if (b.hasAttribute('data-th')) { var vt = b.getAttribute('data-th'); S.noAuto = false; setState('theme', S.theme === vt ? '' : vt); }
      else if (b.hasAttribute('data-cat')) { var vc = b.getAttribute('data-cat'); S.noAuto = false; setState('cat', S.cat === vc ? '' : vc); }
      else if (b.hasAttribute('data-sch')) { var x = b.getAttribute('data-sch'); S.amc = x.split('|')[0]; S.noAuto = S.scheme === x; setState('scheme', S.scheme === x ? '' : x, true); }
    });
    $('#xrAmcFilter').addEventListener('input', function () { amcFilter = this.value.trim(); drawPicker(); });
    var inp = $('#xrSearch'), sug = $('#xrSuggest');
    inp.addEventListener('input', function () {
      var q = this.value.trim().toLowerCase(); if (q.length < 2) { sug.hidden = true; return; }
      var words = q.split(/\s+/), hits = [];
      IDX.amcs.forEach(function (a) {
        if (words.every(function (w) { return a.name.toLowerCase().indexOf(w) > -1; })) hits.push({ t: 'Fund house', n: a.name, v: a.id + '~~', score: 0 });
        a.schemes.forEach(function (s) { var hay = (s.name + ' ' + s.cat).toLowerCase(); if (words.every(function (w) { return hay.indexOf(w) > -1; })) hits.push({ t: s.cat, n: s.name, v: a.id + '~' + s.cat + '~' + a.id + '|' + s.id, score: 1 + (s.name.toLowerCase().indexOf(words[0]) === 0 ? 0 : 1) }); });
      });
      IDX.cats.forEach(function (c) { if (words.every(function (w) { return c.name.toLowerCase().indexOf(w) > -1; })) hits.push({ t: 'Category', n: c.name + ' – all fund houses', v: '~' + c.name + '~', score: 0 }); });
      Object.keys(GROUPS).forEach(function (c) { GROUPS[c].list.forEach(function (t) { if (words.every(function (w) { return (t[0] + ' ' + c).toLowerCase().indexOf(w) > -1; })) hits.push({ t: GROUPS[c].word, n: t[0] + (c === IXF ? ' index funds' : ' funds') + ' – all fund houses', v: '~' + c + '~~' + t[0], score: 0 }); }); });
      hits.sort(function (p, q) { return p.score - q.score; });
      sug.innerHTML = hits.slice(0, 9).map(function (h) { return '<li><button type="button" data-pick="' + esc(h.v) + '"><b>' + esc(h.n) + '</b><small>' + esc(h.t) + '</small></button></li>'; }).join('') || '<li class="xr-none">No match. Try a fund house or category name.</li>';
      sug.hidden = false;
    });
    document.addEventListener('click', function (e) { if (!e.target.closest('.xr-search')) sug.hidden = true; });
  }
  function syncUrl() {
    var q = new URLSearchParams(); if (S.amc) q.set('amc', S.amc); if (S.cat) q.set('cat', S.cat); if (S.theme) q.set('theme', S.theme); if (S.scheme) q.set('scheme', S.scheme.split('|')[1]);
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

  /* ---------- small SVG charts (drawn as SVG so saved images stay sharp) ---------- */
  var CH = ['#1E5E4E', '#2F5DA8', '#A27A3A', '#B4235A', '#7A5C9E', '#C77A1E', '#2F7F6E', '#4F6F9E', '#B9B2A5'];
  function donut(parts, center, sub) {
    var tot = parts.reduce(function (t, p) { return t + Math.max(0, p[1]); }, 0) || 1, r = 52, C = 2 * Math.PI * r, off = 0;
    var arcs = parts.map(function (p, i) { var len = Math.max(0, p[1]) / tot * C, el = '<circle r="' + r + '" cx="70" cy="70" fill="none" stroke="' + (p[2] || CH[i % CH.length]) + '" stroke-width="22" stroke-dasharray="' + len.toFixed(2) + ' ' + (C - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 70 70)"/>'; off += len; return el; }).join('');
    var legend = parts.map(function (p, i) { return '<li><i style="background:' + (p[2] || CH[i % CH.length]) + '"></i><span>' + esc(p[0]) + '</span><b>' + p[1].toFixed(1) + '%</b></li>'; }).join('');
    return '<div class="xr-donut"><svg viewBox="0 0 140 140" width="150" height="150" aria-hidden="true"><circle r="52" cx="70" cy="70" fill="none" stroke="#EEE8DD" stroke-width="22"/>' + arcs +
      '<text x="70" y="68" text-anchor="middle" class="d1">' + esc(center) + '</text><text x="70" y="86" text-anchor="middle" class="d2">' + esc(sub || '') + '</text></svg><ul>' + legend + '</ul></div>';
  }
  function hbars(items, max, opts) {   // items: [label, now, before]
    opts = opts || {};
    return '<div class="xr-hb">' + items.map(function (it) {
      return '<div class="row"><span class="l">' + esc(it[0]) + '</span><span class="t"><i class="prev" style="width:' + Math.min(100, (it[2] || 0) / max * 100) + '%"></i><i class="now" style="width:' + Math.min(100, (it[1] || 0) / max * 100) + '%"></i></span><b>' + pc(it[1]) + '</b>' +
        (opts.change ? '<em class="' + ((it[1] - (it[2] || 0)) >= 0 ? 'pos' : 'neg') + '">' + ((it[1] - (it[2] || 0)) >= 0 ? '+' : '') + (it[1] - (it[2] || 0)).toFixed(2) + '</em>' : '') + '</div>'; }).join('') + '</div>';
  }
  function diverge(items) {   // items: [label, change in weight points]
    var max = Math.max.apply(null, items.map(function (x) { return Math.abs(x[1]); }).concat([0.01]));
    return '<div class="xr-dv">' + items.map(function (x) { var w = Math.abs(x[1]) / max * 50;
      return '<div class="row"><span class="l">' + esc(x[0]) + '</span><span class="t"><i class="' + (x[1] >= 0 ? 'up' : 'dn') + '" style="width:' + w + '%;' + (x[1] >= 0 ? 'left:50%' : 'right:50%') + '"></i></span><b class="' + (x[1] >= 0 ? 'pos' : 'neg') + '">' + (x[1] >= 0 ? '+' : '') + x[1].toFixed(2) + ' pts</b></div>'; }).join('') + '</div>';
  }
  // market cap (AMFI list): row[11] = 'L' / 'M' / 'S'; weights from field wi (3 = this month, 4 = last month)
  var CAPS = [['L', 'Large cap', '#1E5E4E'], ['M', 'Mid cap', '#2F5DA8'], ['S', 'Small cap', '#C77A1E']];
  function capSplit(rows, wi) {
    var t = { L: 0, M: 0, S: 0, O: 0 };
    rows.forEach(function (r) { var w = r[wi] || 0; if (!w) return; t[t[r[11]] != null && r[11] ? r[11] : 'O'] += w; });
    return t;
  }
  function capParts(t) {
    var all = t.L + t.M + t.S + t.O || 1;
    return CAPS.map(function (c) { return [c[1], t[c[0]] / all * 100, c[2]]; }).concat(t.O / all > 0.0005 ? [['Foreign / unlisted / other', t.O / all * 100, '#B9B2A5']] : [])
      .filter(function (p) { return p[1] >= 0.05; });
  }
  function capName(k) { return ({ L: 'Large', M: 'Mid', S: 'Small' })[k] || '–'; }
  // growth of ₹10,000: lines = [[label, colour, [[ 'YYYY-MM', value ], ...]], ...] – all start at the same month
  function growthChart(lines) {
    lines = lines.filter(function (l) { return l[2] && l[2].length > 1; });
    if (!lines.length) return '';
    var start = lines.reduce(function (m, l) { return l[2][0][0] > m ? l[2][0][0] : m; }, '0000-00');
    var five = (function () { var e = lines[0][2][lines[0][2].length - 1][0].split('-'); return (+e[0] - 5) + '-' + e[1]; })();
    if (five > start) start = five;
    var ser = lines.map(function (l) {
      var pts = l[2].filter(function (p) { return p[0] >= start && p[1] > 0; }); if (pts.length < 2) return null;
      var b = pts[0][1]; return [l[0], l[1], pts.map(function (p) { return [p[0], p[1] / b * 10000]; })];
    }).filter(Boolean);
    if (!ser.length || ser[0][2].length < 3) return '';
    var months = ser[0][2].map(function (p) { return p[0]; }), n = months.length;
    var vals = [].concat.apply([], ser.map(function (l) { return l[2].map(function (p) { return p[1]; }); }));
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), pad = (hi - lo) * 0.08 || 500; lo -= pad; hi += pad;
    var W = 640, H = 230, L = 52, R = 12, T = 12, B = 26;
    var X = function (m) { var i = months.indexOf(m); return L + (i < 0 ? 0 : i) / (n - 1) * (W - L - R); }, Y = function (v) { return T + (hi - v) / (hi - lo) * (H - T - B); };
    var grid = '', step = Math.pow(10, Math.floor(Math.log10((hi - lo) / 4))), gs = Math.ceil((hi - lo) / 4 / step) * step;
    for (var g = Math.ceil(lo / gs) * gs; g <= hi; g += gs) grid += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(g).toFixed(1) + '" y2="' + Y(g).toFixed(1) + '" class="gl"/><text x="' + (L - 6) + '" y="' + (Y(g) + 4).toFixed(1) + '" text-anchor="end">' + (g >= 1000 ? (g / 1000).toFixed(g % 1000 ? 1 : 0) + 'K' : Math.round(g)) + '</text>';
    var yrs = ''; months.forEach(function (m, i) { if ((m.slice(5) === '01' && i > n * 0.08) || i === 0) yrs += '<text x="' + X(m).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="' + (i === 0 ? 'start' : 'middle') + '">' + (i === 0 ? mon(m).slice(0, 3) + ' ' : '') + m.slice(0, 4) + '</text>'; });
    var paths = ser.map(function (l, k) { return '<path d="' + l[2].map(function (p, i) { return (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1); }).join('') + '" fill="none" stroke="' + l[1] + '" stroke-width="' + (k ? 1.8 : 2.6) + '"' + (k ? ' stroke-dasharray="' + (k === 1 ? '0' : '5 4') + '"' : '') + '/>'; }).join('');
    var leg = ser.map(function (l) { var e = l[2][l[2].length - 1][1]; return '<li><i style="background:' + l[1] + '"></i><span>' + esc(l[0]) + '</span><b>₹' + Math.round(e).toLocaleString('en-IN') + '</b></li>'; }).join('');
    return '<div class="xr-line"><svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">' + grid + yrs + paths + '</svg><ul>' + leg + '</ul>' +
      '<p class="xr-small">Growth of ₹10,000 invested in ' + mon(months[0]) + ' (month-end values, Regular plan, growth option).</p></div>';
  }
  function avg(arr) { arr = arr.filter(function (v) { return v != null && !isNaN(v); }); return arr.length ? arr.reduce(function (t, v) { return t + v; }, 0) / arr.length : null; }

  /* ---------- view: scheme ---------- */
  function viewScheme(s, peers, ex) {
    ex = ex || {}; var meta = ex.meta || {};
    var held = s.rows.filter(function (r) { return r[10] !== 'X'; }).sort(function (p, q) { return (q[3] || 0) - (p[3] || 0); });
    var sec = {}, sec0 = {}; s.rows.forEach(function (r) { sec[r[1]] = (sec[r[1]] || 0) + (r[3] || 0); sec0[r[1]] = (sec0[r[1]] || 0) + (r[4] || 0); });
    var secs = Object.keys(sec).map(function (k) { return [k, sec[k], sec0[k] || 0]; }).filter(function (z) { return z[1] > 0.001; }).sort(function (p, q) { return q[1] - p[1]; });
    var a = s.alloc, others = s.other || [];
    peers = (peers || []).filter(function (p) { return p.id !== s.id; });
    var perf = ['1m', '3m', '6m', '1y', '3y', '5y'].map(function (k) {
      var v = s.ret[k], c = s.catRet[k];
      return '<div><b class="' + (v == null ? '' : v >= (c == null ? -1e9 : c) ? 'pos' : 'neg') + '">' + (v == null ? '–' : sp(v)) + '</b><small>vs ' + (c == null ? '–' : sp(c)) + '</small><span>' + k.toUpperCase() + (k.slice(-1) === 'y' && k !== '1y' ? ' CAGR' : '') + '</span></div>';
    }).join('');
    var allocParts = [['Indian equity', a.equity || 0, '#1E5E4E'], ['Foreign equity', a.foreign || 0, '#2F7F6E'], ['Debt & money market', a.debt || 0, '#2F5DA8'], ['REITs, units & others', a.other || 0, '#7A5C9E'], ['Cash & net receivables', Math.max(0, a.cash || 0), '#B9B2A5']]
      .filter(function (p) { return p[1] >= 0.05; });
    var secTop = secs.slice(0, 7).map(function (z) { return [z[0], z[1]]; }), secRest = secs.slice(7).reduce(function (t, z) { return t + z[1]; }, 0);
    if (secRest > 0.05) secTop.push(['Other sectors', secRest, '#B9B2A5']);
    var eqTot = (a.equity || 0) + (a.foreign || 0);

    var mcap = capSplit(held, 3), mcapParts = capParts(mcap);
    var lines = [[shortName(s.name), '#1E5E4E', ex.nav && ex.nav.s]];
    if (ex.pnav && meta.pn) lines.push([(meta.b || 'Benchmark') + ' (via ' + shortName(meta.pn) + ')', '#2F5DA8', ex.pnav.s]);
    if (ex.catIdx) lines.push([s.cat + ' category average', '#C9A24D', ex.catIdx]);
    var chart = growthChart(lines);
    var who = '<p class="xr-mgr">' + (meta.m && meta.m.length ? '<span><b>Fund manager' + (meta.m.length > 1 ? 's' : '') + ':</b> ' + esc(meta.m.join(', ')) + '</span>' : '') +
      (meta.b ? '<span><b>Benchmark:</b> ' + esc(meta.b) + '</span>' : '') + '</p>';
    var one = (meta.m || meta.b ? who : '') + statRow([[s.nav ? '₹' + s.nav.toFixed(2) : '–', 'NAV (Regular)'], [cr(s.aum), 'AUM'], [s.stocks, 'Stocks'], [pc(s.top10, 1), 'Top 10 weight']]) +
      '<h3 class="xr-h">Performance <small>Regular plan, growth · vs category average · NAV as on ' + esc(s.navDate || '') + '</small></h3><div class="xr-perf">' + perf + '</div>' +
      (chart ? '<h3 class="xr-h">Performance chart <small>scheme vs ' + (ex.pnav && meta.pn ? 'benchmark and ' : '') + 'category average</small></h3>' + chart +
        (ex.pnav && meta.pn ? '<p class="xr-note">The benchmark line uses the NAV of ' + esc(meta.pn) + ', an index fund that tracks ' + esc(meta.b) + ' (official index values are not openly published). Its costs make it run slightly below the index itself.</p>' : '') : '') +
      '<div class="xr-cols"><section><h3 class="xr-h">Asset allocation</h3>' + donut(allocParts, pc(eqTot, 1), 'in equity') + '</section>' +
      '<section><h3 class="xr-h">Sector mix <small>share of the fund</small></h3>' + donut(secTop, secs.length + '', 'sectors') + '</section></div>' +
      '<div class="xr-cols"><section><h3 class="xr-h">Top holdings <small>' + held.length + ' stocks</small></h3><ol class="xr-hold">' + held.slice(0, 12).map(function (r) {
        return '<li><span>' + esc(r[0]) + '</span><b>' + pc(r[3]) + '</b></li>'; }).join('') + '</ol></section>' +
      '<section>' + (mcapParts.length && (mcap.L + mcap.M + mcap.S) > 0 ? '<h3 class="xr-h">Market cap split <small>share of equity · AMFI list</small></h3>' + donut(mcapParts, pc((mcap.L + mcap.M + mcap.S) / ((mcap.L + mcap.M + mcap.S + mcap.O) || 1) * 100, 0), 'listed India') : '') +
      '<h3 class="xr-h">Concentration</h3><div class="xr-conc"><p><span>Top 5</span><i style="--w:' + (s.top5 || 0) + '%"></i><b>' + pc(s.top5) + '</b></p><p><span>Top 10</span><i class="b" style="--w:' + (s.top10 || 0) + '%"></i><b>' + pc(s.top10) + '</b></p>' +
      '<em>' + ((s.top10 || 0) < 35 ? 'Well diversified' : (s.top10 || 0) < 55 ? 'Moderately concentrated' : 'Concentrated') + '</em></div>' +
      (a.deriv ? '<p class="xr-small">Derivatives: ' + pc(a.deriv, 1) + ' · Net equity ' + pc(eqTot + (a.deriv || 0), 1) + '</p>' : '') + '</section></div>';
    var p1 = poster('Scheme one-pager', esc(s.name), '<span class="xr-cat">' + esc(s.cat) + '</span> ' + esc(s.amcName), one, s.month, null);

    /* ---- full holdings & analysis ---- */
    var flows = s.rows.filter(function (r) { return r[9]; }), buys = flows.filter(function (r) { return r[9] > 0; }).sort(function (p, q) { return q[9] - p[9]; }), sells = flows.filter(function (r) { return r[9] < 0; }).sort(function (p, q) { return p[9] - q[9]; });
    var turn = s.aum ? flows.reduce(function (t, r) { return t + Math.abs(r[9]); }, 0) / 2 / s.aum * 100 : null;
    var cnt = { N: 0, X: 0 }; s.rows.forEach(function (r) { if (cnt[r[10]] != null) cnt[r[10]]++; });
    var pTop10 = avg(peers.map(function (p) { return p.top10; })), pStocks = avg(peers.map(function (p) { return p.stocks; })), pCash = avg(peers.map(function (p) { return p.alloc && p.alloc.cash; }));
    var ins = [];
    if (secs.length) ins.push('The top 3 sectors – ' + secs.slice(0, 3).map(function (z) { return z[0]; }).join(', ') + ' – make up <b>' + pc(secs.slice(0, 3).reduce(function (t, z) { return t + z[1]; }, 0), 1) + '</b> of the fund.');
    if (held.length) ins.push('Largest holding: <b>' + esc(held[0][0]) + '</b> at ' + pc(held[0][3]) + '. The top 10 stocks are ' + pc(s.top10, 1) + ' of the fund' + (pTop10 != null ? ' (category average in Fund X-Ray: ' + pc(pTop10, 1) + ')' : '') + '.');
    if (pStocks != null) ins.push('Holds <b>' + s.stocks + ' stocks</b> against an average of ' + Math.round(pStocks) + ' for other ' + esc(s.cat) + ' funds covered.');
    if (s.prevMonth && buys.length) ins.push('Bought the most of <b>' + esc(buys[0][0]) + '</b> (about ' + crs(buys[0][9]) + ', ' + (buys[0][10] === 'N' ? 'a fresh buy' : 'weight ' + pc(buys[0][4]) + ' → ' + pc(buys[0][3])) + ').');
    if (s.prevMonth && sells.length) ins.push('Sold the most of <b>' + esc(sells[0][0]) + '</b> (about ' + crs(-sells[0][9]) + (sells[0][10] === 'X' ? ', a complete exit' : ', weight ' + pc(sells[0][4]) + ' → ' + pc(sells[0][3])) + ').');
    if (s.prevMonth) ins.push(cnt.N + ' new stock' + (cnt.N === 1 ? '' : 's') + ' and ' + cnt.X + ' exit' + (cnt.X === 1 ? '' : 's') + ' this month' + (turn != null ? '; estimated monthly turnover about <b>' + pc(turn, 1) + '</b> of AUM' : '') + '.');
    if (mcap.L + mcap.M + mcap.S > 0) { var mt = mcap.L + mcap.M + mcap.S + mcap.O; ins.push('Market cap mix of the equity portfolio: large cap <b>' + pc(mcap.L / mt * 100, 1) + '</b>, mid cap <b>' + pc(mcap.M / mt * 100, 1) + '</b>, small cap <b>' + pc(mcap.S / mt * 100, 1) + '</b>' + (mcap.O / mt > 0.005 ? ', foreign / unlisted / other ' + pc(mcap.O / mt * 100, 1) : '') + '.'); }
    ins.push('Cash and net receivables: <b>' + pc(a.cash, 1) + '</b>' + (pCash != null ? ' (peer average ' + pc(pCash, 1) + ')' : '') + '.');
    var bigMoves = s.rows.filter(function (r) { return r[10] !== 'H' || Math.abs((r[3] || 0) - (r[4] || 0)) > 0.25; }).map(function (r) { return [r[0], (r[3] || 0) - (r[4] || 0)]; })
      .sort(function (p, q) { return Math.abs(q[1]) - Math.abs(p[1]); }).slice(0, 12).sort(function (p, q) { return q[1] - p[1]; });
    var maxW = held.length ? held[0][3] : 1;
    var full = '<h3 class="xr-h">Analysis <small>worked out from the disclosed portfolio</small></h3><ul class="xr-ins">' + ins.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>' +
      '<div class="xr-cols"><section><h3 class="xr-h">Top 15 holdings <small>this month vs last month (light bar)</small></h3>' + hbars(held.slice(0, 15).map(function (r) { return [r[0], r[3], r[4]]; }), maxW, { change: !!s.prevMonth }) + '</section>' +
      '<section><h3 class="xr-h">Sector weights <small>this month vs last month</small></h3>' + hbars(secs.slice(0, 15), secs.length ? secs[0][1] : 1, { change: !!s.prevMonth }) + '</section></div>' +
      (s.prevMonth && bigMoves.length ? '<h3 class="xr-h">Biggest weight changes <small>percentage points of the fund</small></h3><div class="xr-pad">' + diverge(bigMoves) + '</div>' : '') +
      '<h3 class="xr-h">Full equity holdings <small>' + held.length + ' stocks · ' + pc(eqTot, 1) + ' of the fund</small></h3>' +
      '<table class="xr-tbl xr-full"><thead><tr><th>#</th><th>Stock</th><th>Sector</th><th>Cap</th><th>Shares</th><th>Value</th><th>Weight</th><th>Change</th></tr></thead><tbody>' +
      held.map(function (r, i) { var dw = (r[3] || 0) - (r[4] || 0);
        return '<tr><td>' + (i + 1) + '</td><td>' + esc(r[0]) + (r[10] === 'N' ? ' <i class="xr-new">NEW</i>' : '') + '</td><td>' + esc(r[1]) + '</td><td>' + capName(r[11]) + '</td><td>' + qty(r[7]) + '</td><td>' + crs(r[5]) + '</td>' +
          '<td><span class="xr-wbar"><i style="width:' + Math.min(100, (r[3] || 0) / maxW * 100) + '%"></i></span>' + pc(r[3]) + '</td><td class="' + (dw > 0.005 ? 'pos' : dw < -0.005 ? 'neg' : '') + '">' + (s.prevMonth ? (dw > 0 ? '+' : '') + dw.toFixed(2) : '–') + '</td></tr>'; }).join('') + '</tbody></table>' +
      (others.length ? '<h3 class="xr-h">Debt, REITs, units and others <small>' + others.length + ' holdings</small></h3><table class="xr-tbl xr-full oth"><thead><tr><th>#</th><th>Instrument</th><th>Type / rating</th><th>Value</th><th>Weight</th></tr></thead><tbody>' +
        others.map(function (o, i) { return '<tr><td>' + (i + 1) + '</td><td>' + esc(o[0]) + '</td><td>' + esc(o[1] || { debt: 'Debt', other: 'REIT / units / other', deriv: 'Derivative', cash: 'Cash' }[o[2]] || '') + '</td><td>' + crs(o[4]) + '</td><td>' + pc(o[3]) + '</td></tr>'; }).join('') + '</tbody></table>' : '') +
      '<p class="xr-note">Cash, TREPS and net receivables make up the balance (' + pc(a.cash, 2) + '). Shares and values as disclosed by the AMC for ' + mon(s.month) + '.</p>';
    var p2 = poster('Full holdings & analysis', esc(s.name), '<span class="xr-cat">' + esc(s.cat) + '</span> ' + esc(s.amcName), full, s.month, s.prevMonth);

    /* ---- portfolio changes ---- */
    var order = { N: 0, X: 1, I: 2, D: 3, H: 4 }, lab = { N: 'New', X: 'Exit', I: 'Inc', D: 'Dec', H: 'Hold' };
    var rows = s.rows.slice().sort(function (p, q) { return order[p[10]] - order[q[10]] || Math.abs(q[9] || 0) - Math.abs(p[9] || 0) || (q[3] || 0) - (p[3] || 0); });
    var c2 = { N: 0, X: 0, I: 0, D: 0, H: 0 }; rows.forEach(function (r) { c2[r[10]]++; });
    var ev = statRow([[rows.length, 'Total'], [c2.N, 'Fresh buys', 'pos'], [c2.X, 'Exits', 'neg'], [c2.I, 'Increased', 'blu'], [c2.D, 'Decreased', 'org'], [c2.H, 'Held']]) +
      '<table class="xr-tbl xr-ev"><thead><tr><th>#</th><th>Stock</th><th>Sector</th><th>Status</th><th>Δ change</th><th>₹ traded</th><th>' + (s.prevMonth ? mon(s.prevMonth).slice(0, 3) : 'Before') + '</th><th>' + mon(s.month).slice(0, 3) + '</th></tr></thead><tbody>' +
      rows.map(function (r, i) {
        var dq = (r[7] || 0) - (r[8] || 0), dw = (r[3] || 0) - (r[4] || 0);
        return '<tr class="st-' + r[10] + '"><td>' + (i + 1) + '</td><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td><td class="st">' + lab[r[10]] + '</td>' +
          '<td>' + (r[10] === 'H' ? (dw ? sp(dw) : '–') : (dq > 0 ? '+' : '') + qty(dq) + ' (' + sp(dw) + ')') + '</td><td class="' + ((r[9] || 0) > 0 ? 'pos' : (r[9] || 0) < 0 ? 'neg' : '') + '">' + (r[9] ? crs(r[9]) : '–') + '</td><td>' + (r[8] ? qty(r[8]) + ' (' + pc(r[4], 1) + ')' : '–') + '</td><td>' + (r[7] ? qty(r[7]) + ' (' + pc(r[3], 1) + ')' : '–') + '</td></tr>';
      }).join('') + '</tbody></table>';
    var p3 = s.prevMonth ? poster('Portfolio changes', esc(s.name), 'What changed in the portfolio this month', ev, s.month, s.prevMonth) : '';
    return '<nav class="xr-jump"><a href="#xr-p1">One-pager</a><a href="#xr-p2">Full holdings & analysis</a>' + (p3 ? '<a href="#xr-p3">Portfolio changes</a>' : '') + '</nav>' +
      p1.replace('<article class="xr-poster"', '<article id="xr-p1" class="xr-poster"') + p2.replace('<article class="xr-poster"', '<article id="xr-p2" class="xr-poster"') + p3.replace('<article class="xr-poster"', '<article id="xr-p3" class="xr-poster"');
  }

  /* ---------- view: combined portfolio of several schemes (AMC, AMC + category, or category) ---------- */
  function viewCombined(title, sub, schemes, month, prev) {
    var st = {}, tot1 = 0, tot0 = 0;
    schemes.forEach(function (s) {
      s.rows.forEach(function (r) {
        var o = st[r[2]] || (st[r[2]] = { name: r[0], sector: r[1], cap: r[11] || '', mv1: 0, mv0: 0, q1: 0, q0: 0, flow: 0, n1: 0, n0: 0 });
        o.mv1 += r[5] || 0; o.mv0 += r[6] || 0; o.q1 += r[7] || 0; o.q0 += r[8] || 0; o.flow += r[9] || 0;
        if (r[7]) o.n1++; if (r[8]) o.n0++;
        tot1 += r[5] || 0; tot0 += r[6] || 0;
      });
    });
    var hasPrev = schemes.some(function (s) { return s.prevMonth; });
    var rows = Object.keys(st).map(function (k) { var o = st[k];
      o.w1 = tot1 ? o.mv1 / tot1 * 100 : 0; o.w0 = tot0 ? o.mv0 / tot0 * 100 : 0;
      o.s = !hasPrev ? 'H' : (o.mv0 < 0.005 && o.mv1 > 0) ? 'N' : (o.mv1 < 0.005 && o.mv0 > 0) ? 'X' : o.flow > 0.5 ? 'I' : o.flow < -0.5 ? 'D' : 'H';
      return o; });
    var order = { N: 0, X: 1, I: 2, D: 3, H: 4 }, lab = { N: 'New', X: 'Exit', I: 'Inc', D: 'Dec', H: 'Hold' };
    rows.sort(function (p, q) { return order[p.s] - order[q.s] || Math.abs(q.flow) - Math.abs(p.flow) || q.w1 - p.w1; });
    var c = { N: 0, X: 0, I: 0, D: 0, H: 0 }; rows.forEach(function (o) { c[o.s]++; });
    var held = rows.filter(function (o) { return o.s !== 'X'; });
    var eq1 = schemes.reduce(function (t, s) { return t + (s.aum || 0) * ((s.alloc.equity || 0) + (s.alloc.foreign || 0)) / 100; }, 0);
    var aum = schemes.reduce(function (t, s) { return t + (s.aum || 0); }, 0);
    var top = held.slice().sort(function (p, q) { return q.w1 - p.w1; });
    var MAX = 250, shown = rows.slice(0, MAX);
    // sector allocation and market cap split of the combined equity
    var sc = {}; rows.forEach(function (o) { var z = sc[o.sector] || (sc[o.sector] = [o.sector, 0, 0]); z[1] += o.w1; z[2] += o.w0; });
    var secAll = Object.keys(sc).map(function (k) { return sc[k]; }).filter(function (z) { return z[1] > 0.001; }).sort(function (p, q) { return q[1] - p[1]; });
    var cp1 = { L: 0, M: 0, S: 0, O: 0 }, cp0 = { L: 0, M: 0, S: 0, O: 0 };
    rows.forEach(function (o) { var k = cp1[o.cap] != null && o.cap ? o.cap : 'O'; cp1[k] += o.w1; cp0[k] += o.w0; });
    var capBars = CAPS.map(function (c) { return [c[1], cp1[c[0]], cp0[c[0]]]; }).concat(cp1.O > 0.05 ? [['Foreign / unlisted / other', cp1.O, cp0.O]] : []);
    var capBlock = (cp1.L + cp1.M + cp1.S) > 0 ? '<section><h3 class="xr-h">Market cap split <small>share of combined equity · AMFI list</small></h3>' + donut(capParts(cp1), pc(cp1.L, 0), 'large cap') +
      (hasPrev ? '<h4 class="xr-h4">This month vs last month</h4>' + hbars(capBars, 100, { change: true }) : '') + '</section>' : '';
    var secBlock = '<section><h3 class="xr-h">Sector allocation <small>' + secAll.length + ' sectors · share of combined equity' + (hasPrev ? ' · vs last month' : '') + '</small></h3>' +
      hbars(secAll.slice(0, 15), secAll.length ? secAll[0][1] : 1, { change: hasPrev }) +
      (secAll.length > 15 ? '<p class="xr-small">Other ' + (secAll.length - 15) + ' sectors: ' + pc(secAll.slice(15).reduce(function (t, z) { return t + z[1]; }, 0), 1) + '</p>' : '') + '</section>';
    var body = statRow([[rows.length, 'Total'], [c.N, 'Fresh buys', 'pos'], [c.X, 'Exits', 'neg'], [c.I, 'Increased', 'blu'], [c.D, 'Decreased', 'org'], [c.H, 'Held']]) +
      statRow([[cr(aum), 'Combined AUM'], [cr(tot1), 'Equity held'], [pc(aum ? eq1 / aum * 100 : 0, 1), 'In equity'], [pc(top.slice(0, 10).reduce(function (t, o) { return t + o.w1; }, 0), 1), 'Top 10 weight']]) +
      '<h3 class="xr-h">Top 15 stocks <small>share of combined equity · this month vs last month (light bar)</small></h3><div class="xr-pad">' +
        hbars(top.slice(0, 15).map(function (o) { return [o.name, o.w1, o.w0]; }), top.length ? top[0].w1 : 1, { change: hasPrev }) + '</div>' +
      '<div class="xr-cols">' + secBlock + capBlock + '</div>' +
      '<h3 class="xr-h">Full portfolio <small>' + held.length + ' stocks held' + (c.X ? ' · ' + c.X + ' exited' : '') + (rows.length > MAX ? ' · showing ' + MAX + ' of ' + rows.length : '') + '</small></h3>' +
      '<table class="xr-tbl xr-ev xr-comb"><thead><tr><th>#</th><th>Stock</th><th>Sector</th><th>Cap</th><th>Status</th><th>Δ change</th><th>₹ traded</th><th>' + (prev ? mon(prev).slice(0, 3) : 'Before') + '</th><th>' + mon(month).slice(0, 3) + '</th><th>Funds</th></tr></thead><tbody>' +
      shown.map(function (o, i) { var dq = o.q1 - o.q0, dw = o.w1 - o.w0;
        return '<tr class="st-' + o.s + '"><td>' + (i + 1) + '</td><td>' + esc(o.name) + '</td><td>' + esc(o.sector) + '</td><td>' + capName(o.cap) + '</td><td class="st">' + lab[o.s] + '</td>' +
          '<td>' + (o.s === 'H' ? (Math.abs(dw) > 0.005 ? sp(dw) : '–') : (dq > 0 ? '+' : '') + qty(dq) + ' (' + sp(dw) + ')') + '</td>' +
          '<td class="' + (o.flow > 0.05 ? 'pos' : o.flow < -0.05 ? 'neg' : '') + '">' + (Math.abs(o.flow) > 0.05 ? crs(o.flow) : '–') + '</td>' +
          '<td>' + (o.q0 ? qty(o.q0) + ' (' + pc(o.w0, 1) + ')' : '–') + '</td><td>' + (o.q1 ? qty(o.q1) + ' (' + pc(o.w1, 1) + ')' : '–') + '</td><td>' + (o.n1 || o.n0) + '/' + schemes.length + '</td></tr>'; }).join('') +
      '</tbody></table><p class="xr-note">Weights are each stock’s share of the combined equity holdings of these ' + schemes.length + ' scheme' + (schemes.length === 1 ? '' : 's') + '. “Funds” = how many of these schemes hold the stock.</p>';
    return poster('Portfolio evolution', title, sub, body, month, prev);
  }

  /* ---------- render ---------- */
  // fund manager, benchmark and NAV history for the scheme report (missing pieces are simply left out)
  function extras(s) {
    var meta = load('meta.json').catch(function () { return { schemes: {}, cats: {} }; });
    var none = function () { return {}; };
    return meta.then(function (M) {
      var m = (M.schemes || {})[String(s.code)] || {};
      return Promise.all([load('perf/' + s.amc + '.json').catch(none), m.p ? load('perf/_bench.json').catch(none) : Promise.resolve({})]).then(function (r) {
        var ci = (M.cats || {})[s.cat] || (M.cats || {})[s.cat.replace(/ \(.*\)$/, '')] || null;
        var a = r[0][String(s.code)], b = m.p ? r[1][String(m.p)] : null;
        return { meta: m, nav: a ? { s: a } : null, pnav: b ? { s: b } : null, catIdx: ci };
      });
    });
  }
  function busy(t) { out.innerHTML = '<p class="xr-wait">' + (t || 'Loading…') + '</p>'; }
  function render() {
    syncUrl();
    var a = S.amc, c = S.cat, sv = S.scheme;
    if (!a && !c) { out.innerHTML = '<div class="xr-empty"><h3>Choose a fund house or a category</h3><p>Pick a fund house to see what it bought and sold, or a category to see inflows and outflows across all fund houses. Then choose a scheme for its one-pager.</p></div>'; return; }
    busy();
    var job;
    if (sv) {
      var p = sv.split('|');
      job = load(amcMonth(p[0]) + '/amc/' + p[0] + '.json').then(function (d) {
        var s = d.schemes.filter(function (x) { return x.id === p[1]; })[0];
        if (!s) return '<p class="xr-wait">This scheme is not available this month.</p>';
        var cat = IDX.cats.filter(function (x) { return x.name === s.cat; })[0];
        return (cat ? load(s.month + '/cat/' + cat.slug + '.json').catch(function () { return { schemes: [] }; }) : Promise.resolve({ schemes: [] }))
          .then(function (cd) { return extras(s).then(function (ex) { return viewScheme(s, cd.schemes, ex); }); });
      });
    } else if (a) {
      job = load(amcMonth(a) + '/amc/' + a + '.json').then(function (d) {
        var list = d.schemes.filter(function (s) { return (!c || s.cat === c) && inTheme(s, c); });
        if (c && list.length === 1 && !S.noAuto) {   // one scheme in this fund house + category: open it straight away
          S.scheme = a + '|' + list[0].id; drawPicker(); syncUrl();
          var cat1 = IDX.cats.filter(function (x) { return x.name === c; })[0];
          return (cat1 ? load(list[0].month + '/cat/' + cat1.slug + '.json').catch(function () { return { schemes: [] }; }) : Promise.resolve({ schemes: [] }))
            .then(function (cd) { return extras(list[0]).then(function (ex) { return viewScheme(list[0], cd.schemes, ex); }); });
        }
        var label = c ? catTitle(c) : 'All equity & hybrid schemes';
        return '<nav class="xr-jump"><a href="#xr-a1">Fund house activity</a><a href="#xr-a2">Combined portfolio</a></nav>' +
          viewAmc(d.name, list, label, d.month, d.prevMonth).replace('<article class="xr-poster"', '<article id="xr-a1" class="xr-poster"') +
          viewCombined(esc(shortAmc(d.name)) + (c ? ' · ' + esc(catTitle(c)) : ''), 'Combined portfolio of ' + list.length + ' schemes', list, d.month, d.prevMonth).replace('<article class="xr-poster"', '<article id="xr-a2" class="xr-poster"');
      });
    } else {
      var cat = IDX.cats.filter(function (x) { return x.name === c; })[0];
      var months = uniq(IDX.amcs.filter(function (x) { return x.schemes.some(function (s) { return s.cat === c; }); }).map(function (x) { return x.month; })).sort();
      job = Promise.all(months.map(function (m) { return load(m + '/cat/' + cat.slug + '.json').catch(function () { return { schemes: [] }; }); })).then(function (ds) {
        var list = [].concat.apply([], ds.map(function (d) { return d.schemes; })).filter(function (s) { return inTheme(s, c); });
        var ct = catTitle(c);
        var m = months[months.length - 1], pm = list.length ? list[0].prevMonth : null;
        var older = uniq(list.filter(function (x) { return x.month !== m; }).map(function (x) { return shortAmc(x.amcName) + ' (' + mon(x.month) + ')'; }));
        var note = older.length ? '<p class="xr-mixed">Some fund houses have not published ' + mon(m) + ' yet, so their latest month is used: ' + esc(older.join(', ')) + '.</p>' : '';
        return note + '<nav class="xr-jump"><a href="#xr-c1">Inflow / outflow</a><a href="#xr-c2">Combined portfolio</a></nav>' +
          viewCat(ct, list, m, pm).replace('<article class="xr-poster"', '<article id="xr-c1" class="xr-poster"') +
          viewCombined(esc(ct) + ' funds', 'Combined portfolio of all ' + list.length + ' ' + esc(ct) + ' schemes covered', list, m, pm).replace('<article class="xr-poster"', '<article id="xr-c2" class="xr-poster"');
      });
    }
    job.then(function (html) { out.innerHTML = html + tools(); bindTools(); }).catch(function () { out.innerHTML = '<p class="xr-wait">The data could not be loaded. Please check your connection and try again.</p>'; });
  }

  /* ---------- save / share ---------- */
  function tools() {
    return '<div class="xr-tools"><button type="button" class="btn btn-gold" data-x="png">Download image</button><button type="button" class="btn btn-ghost" data-x="pdf">Download PDF</button>' +
      '<button type="button" class="btn btn-ghost" data-x="share">Share on WhatsApp</button><p class="xr-tmsg" role="status"></p></div>';
  }
  function fileBase() { var sc = S.scheme ? schemesIn(S.scheme.split('|')[0], '').filter(function (x) { return x.s.id === S.scheme.split('|')[1]; })[0] : null;
    var t = sc ? sc.s.name : (S.amc ? amcById(S.amc).name : '') + ' ' + (S.cat ? catTitle(S.cat) : '');
    return 'SAMRIV-Fund-XRay-' + t.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + (IDX.latest || ''); }
  function snap() {
    var H = window.htmlToImage; if (!H) return Promise.reject(new Error('lib'));
    var cards = [].slice.call(out.querySelectorAll('.xr-poster'));
    document.documentElement.classList.add('xr-exporting');   // desktop layout (1000px) even on a phone
    var go = function () { return cards.reduce(function (p, el) { return p.then(function (acc) {
      var info = layoutOf(el);
      return H.toCanvas(el, { pixelRatio: 2, backgroundColor: '#ffffff', width: el.offsetWidth, height: el.offsetHeight, style: { margin: '0', boxShadow: 'none' } }).then(function (cv) {
        var k = cv.width / el.offsetWidth; cv._atoms = info.atoms.map(function (a) { return [a[0] * k, a[1] * k]; });
        cv._head = info.head ? info.head.map(function (v) { return Math.round(v * k); }) : null;
        cv._tables = info.tables.map(function (t) { return t.map(function (v) { return Math.round(v * k); }); });
        cv._title = info.title; cv._kind = info.kind; acc.push(cv); return acc; }); }); }, Promise.resolve([])); };
    var imgs = [].concat.apply([], cards.map(function (c) { return [].slice.call(c.querySelectorAll('img')); }));
    var ready = Promise.all(imgs.map(function (im) { return (im.complete && im.naturalWidth) ? (im.decode ? im.decode().catch(function () {}) : 0) : new Promise(function (r) { im.onload = im.onerror = r; }); }));
    return ready.then(function () { return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); }); }).then(go)
      .finally(function () { document.documentElement.classList.remove('xr-exporting'); });
  }
  // what must never be split across two PDF pages (rows, paragraphs, charts, stat tiles…), in CSS px from the card top
  function layoutOf(el) {
    var top = el.getBoundingClientRect().top, atoms = [], t = [];
    var ATOM = /^(TR|LI|P|H1|H2|H3|H4|H5|SVG|IMG|CANVAS|FIGURE|svg|THEAD)$/;
    el.querySelectorAll('*').forEach(function (n) {
      if (n.closest('svg') && n.tagName.toLowerCase() !== 'svg') return;
      var r = n.getBoundingClientRect(); if (r.height < 2 || r.height > 900) return;
      var leaf = !n.firstElementChild || ATOM.test(n.tagName) || /(^| )(row|xr-stats|xr-split|xr-mgr|xr-donut|xr-conc|xr-perf|xr-cap|xr-twin|xr-vbars|xr-key|xr-ph|xr-title)( |$)/.test(n.className && n.className.baseVal === undefined ? n.className : '');
      if (leaf) atoms.push([r.top - top, r.bottom - top + (/^(H3|H4|THEAD)$/.test(n.tagName) || /xr-key/.test(n.className) ? 90 : 0)]);   // keep a heading with what follows it
    });
    el.querySelectorAll('table').forEach(function (tb) { var r = tb.getBoundingClientRect(), th = tb.querySelector('thead');
      if (th) { var h = th.getBoundingClientRect(); t.push([r.top - top, r.bottom - top, h.top - top, h.bottom - top]); } });
    var hd = el.querySelector('.xr-ph'), hr = hd ? hd.getBoundingClientRect() : null;
    var h2 = el.querySelector('.xr-title h2');
    return { atoms: atoms, tables: t, head: hr ? [hr.top - top, hr.bottom - top] : null, title: h2 ? h2.textContent.trim() : '', kind: el.getAttribute('data-kind') || '' };
  }
  // latest y at or before `want` that does not fall inside any atom (falls back to `want` if nothing sensible)
  function safeCut(atoms, from, want, min) {
    var c = want, moved = true, guard = 0;
    while (moved && guard++ < 400) { moved = false;
      for (var i = 0; i < atoms.length; i++) { var a = atoms[i]; if (a[0] < c - 0.5 && a[1] > c + 0.5 && a[0] > from + 1) { c = a[0] - 1; moved = true; } } }
    return c > min ? c : want;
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
  // A4 PDF: each card starts on a new page; long cards break only between rows/sections, table headings repeat,
  // short cards are shrunk a little to fit one page; small footer with page numbers on every page
  function pdfOf(cvs) {
    var J = window.jspdf && window.jspdf.jsPDF; if (!J) throw new Error('lib');
    var doc = new J({ unit: 'mm', format: 'a4', compress: true }), W = 210, H = 297, M = 10, TOP = 12, BOT = 14, first = false, labels = [''], starts = [];
    var pw = W - 2 * M, ph = H - TOP - BOT;
    var img = function (cv, y, h) { var c = document.createElement('canvas'); c.width = cv.width; c.height = h; c.getContext('2d').drawImage(cv, 0, y, cv.width, h, 0, 0, cv.width, h); return c.toDataURL('image/jpeg', 0.9); };
    cvs.forEach(function (cv) {
      var k = cv.width / pw, pageH = ph * k;          // canvas px per page
      if (!first) doc.addPage(); first = false; starts.push(doc.getNumberOfPages());
      if (cv.height <= pageH * 1.32) {                 // fits (or nearly fits) one page: shrink slightly
        var sc = Math.min(1, pageH / cv.height), w = pw * sc;
        doc.addImage(img(cv, 0, cv.height), 'JPEG', M + (pw - w) / 2, TOP, w, cv.height / k * sc); labels.push(''); return;
      }
      var y = 0, n = 0, hd = cv._head, hdH = hd ? hd[1] - hd[0] : 0;
      while (y < cv.height - 2) {
        if (n) doc.addPage();
        var room = pageH, at = TOP;
        if (n && hd) {                                    // SAMRIV logo strip on every continued page
          doc.addImage(img(cv, hd[0], hdH), 'JPEG', M, at, pw, hdH / k); at += hdH / k + 3; room -= hdH + 3 * k;
        }
        var tb = (cv._tables || []).filter(function (t) { return y > t[3] + 2 && y < t[1] - 4; })[0];
        if (n && tb) {                                    // continuing a table: repeat its column headings
          var hh = tb[3] - tb[2]; doc.addImage(img(cv, tb[2], hh), 'JPEG', M, at, pw, hh / k); at += hh / k; room -= hh;
        }
        var end = Math.min(cv.height, y + room);
        if (end < cv.height) end = safeCut(cv._atoms || [], y, end, y + room * 0.3);
        doc.addImage(img(cv, y, end - y), 'JPEG', M, at, pw, (end - y) / k);
        labels.push(n ? (cv._title + ' · ' + cv._kind + ' (continued)') : '');
        y = end; n++;
      }
    });
    cover(doc, cvs, starts, W, H, M, pw);
    if (window.samrivWatermark) window.samrivWatermark(doc);
    var N = doc.getNumberOfPages();
    for (var i = 1; i <= N; i++) {
      doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(140, 134, 124);
      if (labels[i - 1]) doc.text(labels[i - 1], M, 8);
      doc.setDrawColor(226, 220, 208); doc.setLineWidth(0.2); doc.line(M, H - 10, W - M, H - 10);
      doc.text('SAMRIV Capital Services · AMFI-registered Mutual Fund Distributor · ARN-327357 · samriv.in', M, H - 6);
      doc.text('Page ' + i + ' of ' + N, W - M, H - 6, { align: 'right' });
    }
    return doc;
  }


  // PDF cover: logo strip, report title, data month, contents with page numbers, how to read it
  function pdfText(t) { return String(t == null ? '' : t).replace(/₹/g, 'Rs ').replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/→/g, 'to').replace(/…/g, '...').replace(/[^\x20-\x7E\xA0-\xFF]/g, ''); }
  function cover(doc, cvs, starts, W, H, M, pw) {
    doc.setPage(1);
    var c0 = cvs[0], y = 14;
    if (c0 && c0._head) { var k = c0.width / pw, hh = c0._head[1] - c0._head[0], cc = document.createElement('canvas'); cc.width = c0.width; cc.height = hh;
      cc.getContext('2d').drawImage(c0, 0, c0._head[0], c0.width, hh, 0, 0, c0.width, hh); doc.addImage(cc.toDataURL('image/jpeg', 0.92), 'JPEG', M, y, pw, hh / k); y += hh / k + 18; }
    doc.setTextColor(162, 122, 58); doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.text('FUND X-RAY REPORT', M, y); y += 11;
    doc.setTextColor(28, 28, 28); doc.setFont('times', 'normal'); doc.setFontSize(28);
    doc.splitTextToSize(pdfText(c0 ? c0._title : 'Fund X-Ray'), pw).slice(0, 3).forEach(function (ln) { doc.text(ln, M, y); y += 11; });
    y += 2; doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(112, 108, 102);
    var made = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
    doc.text(pdfText('Portfolio data: ' + mon(IDX.latest) + ' disclosures   |   Prepared ' + made + '   |   samriv.in'), M, y); y += 14;
    doc.setDrawColor(226, 220, 208); doc.setLineWidth(0.3); doc.line(M, y, W - M, y); y += 10;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(162, 122, 58); doc.text('CONTENTS', M, y); y += 8;
    cvs.forEach(function (cv, i) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(28, 28, 28);
      var t = pdfText(cv._kind + (cv._title && i ? ' - ' + cv._title : '')), pg = 'Page ' + starts[i];
      t = doc.splitTextToSize(t, pw - 30)[0];
      doc.text(t, M, y); doc.setTextColor(112, 108, 102); doc.text(pg, W - M, y, { align: 'right' });
      doc.setDrawColor(236, 231, 222); doc.setLineDashPattern && doc.setLineDashPattern([0.6, 1.2], 0);
      doc.line(M + doc.getTextWidth(t) + 3, y - 1, W - M - doc.getTextWidth(pg) - 3, y - 1); doc.setLineDashPattern && doc.setLineDashPattern([], 0); y += 9;
    });
    y += 8; doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(162, 122, 58); doc.text('HOW TO READ THIS REPORT', M, y); y += 7;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(60, 58, 54);
    ['Holdings and weights are taken from the monthly portfolio each fund house publishes under SEBI rules.',
     'Buys and sells compare two month-ends: fresh buy = new stock, exit = stock fully sold, increased / decreased = quantity changed.',
     'Rupee values of buys and sells are SAMRIV estimates (change in quantity x month-end price); actual trade prices differ.',
     'Returns are for the Regular plan, growth option, from AMFI NAVs, compared with the category average.',
     'Market cap (large / mid / small) follows the AMFI list; sectors follow the fund house disclosure.'].forEach(function (b) {
      doc.splitTextToSize(b, pw - 6).forEach(function (ln, j) { if (!j) doc.text('-', M, y); doc.text(ln, M + 5, y); y += 5; }); y += 1.5;
    });
    y = Math.max(y + 8, H - 62);
    doc.setFillColor(246, 242, 235); doc.roundedRect(M, y, pw, 34, 3, 3, 'F');
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.2); doc.setTextColor(96, 92, 86);
    doc.text(doc.splitTextToSize('Important: this report is generated through SAMRIV\'s AI-assisted process from public portfolio disclosures and may contain errors; please check the AMC\'s official disclosure before acting on any number. It is for information and education only and is not investment advice or a recommendation to buy, sell or hold any security or scheme. Mutual fund investments are subject to market risks, read all scheme related documents carefully.', pw - 10), M + 5, y + 7);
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
  load('index.json').then(function (d) {
    IDX = d; cache = {}; cache['index.json'] = Promise.resolve(d);
    $('#xrMonth').textContent = mon(d.latest); $('#xrCount').textContent = d.amcs.length;
    var q = new URLSearchParams(location.search);
    if (q.get('amc') && amcById(q.get('amc'))) S.amc = q.get('amc');
    if (q.get('cat')) S.cat = q.get('cat');
    if (q.get('theme') && GROUPS[S.cat]) S.theme = q.get('theme');
    if (q.get('scheme')) { var hit = schemesIn(S.amc, '').filter(function (x) { return x.s.id === q.get('scheme'); })[0]; if (hit) { S.amc = hit.amc.id; S.scheme = hit.amc.id + '|' + hit.s.id; } }
    bindPicker(); drawPicker();
    render();
  }).catch(function () { out.innerHTML = '<p class="xr-wait">Fund X-Ray data is not available right now. Please try again later.</p>'; });
})();
