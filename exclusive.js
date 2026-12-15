/* SAMRIV Exclusive (exclusive.html): unlock with name, mobile and email (saved to the SAMRIV Leads sheet),
   then 1) Stock -> funds, 2) Fund scorecard by category (7 pillars + evidence score), 3) illustrative allocations by goal and risk level.
   Data: data/exclusive/stocks.json, data/exclusive/stk/<ISIN>.json, data/exclusive/picks.json (built nightly). */
(function () {
  var $ = function (s, c) { return (c || document).querySelector(s); }, $$ = function (s, c) { return [].slice.call((c || document).querySelectorAll(s)); };
  var V = '?v=' + new Date().toISOString().slice(0, 10), KEY = 'samriv-exclusive';
  var esc = function (t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var mon = function (m) { var p = String(m || '').split('-'); return p.length >= 2 ? MON[+p[1] - 1] + ' ' + p[0] : ''; };
  var cr = function (v) { v = +v || 0; var a = Math.abs(v); return (v < 0 ? '−' : '') + '₹' + (a >= 100000 ? (a / 100000).toFixed(2) + ' L Cr' : a >= 100 ? Math.round(a).toLocaleString('en-IN') + ' Cr' : a.toFixed(a >= 10 ? 1 : 2) + ' Cr'); };
  var qty = function (q) { q = +q || 0; return q >= 1e7 ? (q / 1e7).toFixed(2) + ' Cr' : q >= 1e5 ? (q / 1e5).toFixed(2) + ' L' : Math.round(q).toLocaleString('en-IN'); };

  /* ---------- gate ---------- */
  var gate = $('#exGate'), app = $('#exApp');
  function unlocked() { try { return !!JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return false; } }
  function open() {
    gate.hidden = true; app.hidden = false; document.body.classList.add('ex-on');
    var u = null; try { u = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    $('#exWho').innerHTML = 'Welcome' + (u && u.name ? ', ' + esc(u.name.split(' ')[0]) : '') + ' · <button type="button" id="exOut">Not you?</button>';
    $('#exOut').addEventListener('click', function () { try { localStorage.removeItem(KEY); } catch (e) {} location.href = location.pathname; });
    start();
  }
  if (!unlocked()) document.body.classList.add('ex-locked');
  if (unlocked()) open();
  gate.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = new FormData(this), name = String(f.get('name') || '').trim(), phone = String(f.get('phone') || '').replace(/\D/g, '').slice(-10), email = String(f.get('email') || '').trim(), err = $('#exErr');
    if (name.length < 2) return (err.textContent = 'Please enter your name.');
    if (!/^[6-9]\d{9}$/.test(phone)) return (err.textContent = 'Please enter a valid 10-digit mobile number.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return (err.textContent = 'Please enter a valid email address.');
    if (!f.get('ok')) return (err.textContent = 'Please tick the box to agree to be contacted.');
    err.textContent = '';
    if (window.samrivLead) window.samrivLead({ source: 'SAMRIV Exclusive', name: name, phone: phone, email: email, details: 'Unlocked SAMRIV Exclusive (stock search, fund scorecard, sample allocations)' });
    try { localStorage.setItem(KEY, JSON.stringify({ name: name, at: Date.now() })); } catch (x) {}
    if (window.gtag) gtag('event', 'exclusive_unlock');
    document.body.classList.remove('ex-locked'); open(); window.scrollTo({ top: app.getBoundingClientRect().top + window.scrollY - 90, behavior: 'smooth' });
  });

  /* ---------- tabs ---------- */
  function tab(t) {
    $$('[data-ex-tab]').forEach(function (b) { var on = b.getAttribute('data-ex-tab') === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); var em = b.querySelector('.link-arrow em'); if (em) em.textContent = on ? 'Viewing' : 'Open'; });
    $$('[data-ex-pane]').forEach(function (p) { p.hidden = p.getAttribute('data-ex-pane') !== t; });
    try { history.replaceState(null, '', '#' + t); } catch (e) {}
  }
  $$('[data-ex-tab]').forEach(function (b) { b.addEventListener('click', function () { tab(b.getAttribute('data-ex-tab')); var p = $('[data-ex-pane="' + b.getAttribute('data-ex-tab') + '"]'); if (p) window.scrollTo({ top: p.getBoundingClientRect().top + window.scrollY - 90, behavior: 'smooth' }); }); });
  $$('[data-go]').forEach(function (a) { a.addEventListener('click', function (e) {
    e.preventDefault(); var k = a.getAttribute('data-go');
    if (!app.hidden) { tab(k); app.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    else { try { history.replaceState(null, '', '#' + k); } catch (x) {} gate.scrollIntoView({ behavior: 'smooth', block: 'start' }); var n = gate.querySelector('input'); if (n) setTimeout(function () { n.focus(); }, 500); }
  }); });

  var started = false;
  function start() {
    if (started) return; started = true;
    var h = location.hash.slice(1); tab(['stocks', 'picks', 'goals', 'models'].indexOf(h) > -1 ? h : 'stocks');
    window.addEventListener('hashchange', function () { var k = location.hash.slice(1); if (['stocks', 'picks', 'goals', 'models'].indexOf(k) > -1) { tab(k); app.scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
    initStocks(); initPicks();
  }

  /* ---------- 1) stock -> funds ---------- */
  var S = null, cur = null, flt = 'all', all = false;
  function initStocks() {
    fetch('data/exclusive/stocks.json' + V).then(function (r) { return r.json(); }).then(function (d) {
      S = d; $('#stMeta').textContent = d.stocks.length.toLocaleString('en-IN') + ' stocks · holdings of every scheme in Fund X-Ray as of ' + mon(d.month) + ', changes vs ' + mon(d.prev);
      var bought = d.stocks.slice().sort(function (a, b) { return b[6] - a[6]; }).slice(0, 8), sold = d.stocks.slice().sort(function (a, b) { return a[6] - b[6]; }).slice(0, 8);
      var li = function (x) { return '<li><button type="button" data-isin="' + x[0] + '"><b>' + esc(x[1]) + '</b><span class="' + (x[6] >= 0 ? 'pos' : 'neg') + '">' + (x[6] >= 0 ? '+' : '') + cr(x[6]) + '</span></button></li>'; };
      $('#stTop').innerHTML = '<div><h4>Most bought by funds in ' + mon(d.month) + '</h4><ol>' + bought.map(li).join('') + '</ol></div><div><h4>Most sold</h4><ol>' + sold.map(li).join('') + '</ol></div>';
      var q = new URLSearchParams(location.search).get('stock'); if (q) pick(q);
    });
    var inp = $('#stSearch'), sug = $('#stSug');
    inp.addEventListener('input', function () {
      var q = this.value.trim().toLowerCase(); if (q.length < 2 || !S) { sug.hidden = true; return; }
      var w = q.split(/\s+/), hits = S.stocks.filter(function (x) { var n = x[1].toLowerCase(); return w.every(function (t) { return n.indexOf(t) > -1; }); }).slice(0, 8);
      sug.innerHTML = hits.map(function (x) { return '<li><button type="button" data-isin="' + x[0] + '"><b>' + esc(x[1]) + '</b><small>' + esc(x[2]) + ' · held by ' + x[4] + ' schemes</small></button></li>'; }).join('') || '<li class="ex-none">No stock found. Try another spelling.</li>';
      sug.hidden = false;
    });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var b = sug.querySelector('[data-isin]'); if (b) { e.preventDefault(); pick(b.getAttribute('data-isin')); } } });
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-isin]'); if (b && app.contains(b)) { pick(b.getAttribute('data-isin')); return; }
      if (!e.target.closest('.ex-search')) sug.hidden = true;
    });
    $('#stOut').addEventListener('click', function (e) { var b = e.target.closest('[data-flt]'); if (b) { flt = b.getAttribute('data-flt'); all = false; draw(); } if (e.target.closest('[data-all]')) { all = true; draw(); }
      if (e.target.closest('[data-back]')) { cur = null; $('#stOut').innerHTML = ''; $('#stTop').hidden = false; $('#stSearch').value = ''; try { history.replaceState(null, '', location.pathname + '#stocks'); } catch (x) {} $('#stSearch').focus(); return; }
      var r = e.target.closest('[data-amc]'); if (r) { var k = r.getAttribute('data-amc'); openAmc[k] = !openAmc[k]; draw(); } });
    $('#stOut').addEventListener('keydown', function (e) { var r = e.target.closest('[data-amc]'); if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); var k = r.getAttribute('data-amc'); openAmc[k] = !openAmc[k]; draw(); var n = $('#stOut [data-amc="' + k.replace(/"/g, '\\"') + '"]'); if (n) n.focus(); } });
  }
  function pick(isin) {
    $('#stSug').hidden = true;
    var row = S && S.stocks.filter(function (x) { return x[0] === isin; })[0]; $('#stSearch').value = row ? row[1] : '';
    $('#stTop').hidden = true;
    var sh = 0; for (var i = 0; i < isin.length; i++) sh += isin.charCodeAt(i);
    $('#stOut').innerHTML = '<p class="ex-none">Loading…</p>'; $('#stOut').scrollIntoView({ behavior: 'smooth', block: 'start' });
    fetch('data/exclusive/stk/s' + ('0' + (sh % 64)).slice(-2) + '.json' + V).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (sd) {
      var d = sd[isin]; if (!d) throw 0;
      cur = d; flt = 'all'; all = false; openAmc = {}; draw();
      try { history.replaceState(null, '', '?stock=' + isin + '#stocks'); } catch (e) {}
      $('#stOut').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }).catch(function () { $('#stOut').innerHTML = '<p class="ex-none ex-err">This stock could not be loaded. Please check your connection and try again.</p>'; });
  }
  var ST = { N: ['New buy', 'pos'], I: ['Bought more', 'pos'], D: ['Sold some', 'neg'], X: ['Sold fully', 'neg'], H: ['No change', ''] };
  var openAmc = {};
  function amcTable(list, d) {
    var g = {};
    list.forEach(function (x) {
      var a = g[x[1]] || (g[x[1]] = { name: x[1], rows: [], hold: 0, flow: 0, n: 0, buy: 0, sell: 0 });
      a.rows.push(x); a.flow += x[6] || 0;
      if (x[7] !== 'X') { a.hold += x[4] || 0; a.n++; }
      if (x[7] === 'N' || x[7] === 'I') a.buy++; if (x[7] === 'D' || x[7] === 'X') a.sell++;
    });
    var A = Object.keys(g).map(function (k) { return g[k]; }).sort(function (p, q) { return q.hold - p.hold || Math.abs(q.flow) - Math.abs(p.flow); });
    var tot = A.reduce(function (t, a) { return t + a.hold; }, 0) || 1;
    var shown = all ? A : A.slice(0, 20);
    return '<div class="fl-scroll"><table class="fl-table st-table st-amc"><thead><tr><th>Fund house</th><th>Holding</th><th>Share of all MF holding</th><th>' + mon(d.month) + ' net change</th><th>Bought / sold</th></tr></thead><tbody>' +
      shown.map(function (a) {
        var on = !!openAmc[a.name];
        var head = '<tr class="st-amc-row' + (on ? ' on' : '') + '" data-amc="' + esc(a.name) + '" tabindex="0" role="button" aria-expanded="' + on + '"><th><i class="st-caret" aria-hidden="true">▸</i><b>' + esc(a.name) + '</b><small>' + a.n + ' scheme' + (a.n === 1 ? '' : 's') + ' hold it</small></th>' +
          '<td>' + (a.hold ? cr(a.hold) : '–') + '</td><td><span class="st-share"><i style="width:' + (a.hold / tot * 100).toFixed(1) + '%"></i></span>' + (a.hold / tot * 100).toFixed(1) + '%</td>' +
          '<td><span class="st-chg ' + (a.flow > 0.005 ? 'pos' : a.flow < -0.005 ? 'neg' : '') + '">' + (Math.abs(a.flow) < 0.005 ? 'No change' : (a.flow > 0 ? '+' : '') + cr(a.flow)) + '</span></td><td>' + a.buy + ' / ' + a.sell + '</td></tr>';
        if (!on) return head;
        return head + a.rows.map(function (x) { var st = ST[x[7]] || ['', ''];
          return '<tr class="st-sch"><th><b>' + esc(x[0]) + '</b><small>' + esc(x[2]) + ' · weight ' + (x[3] ? x[3].toFixed(2) + '%' : '–') + (x[5] ? ' · ' + qty(x[5]) + ' shares' : '') + '</small></th>' +
            '<td>' + (x[4] ? cr(x[4]) : '–') + '</td><td>' + (x[3] ? x[3].toFixed(2) + '% of scheme' : '–') + '</td>' +
            '<td colspan="2"><span class="st-chg ' + st[1] + '">' + st[0] + (x[6] ? ' ' + (x[6] > 0 ? '+' : '') + cr(x[6]) : '') + '</span></td></tr>'; }).join('');
      }).join('') + '</tbody></table></div>' + (!all && A.length > 20 ? '<button type="button" class="st-all" data-all="1">Show all ' + A.length + ' fund houses</button>' : '');
  }
  function draw() {
    var d = cur; if (!d) return;
    var f = d.funds, held = f.filter(function (x) { return x[7] !== 'X'; });
    var buy = f.filter(function (x) { return x[7] === 'N' || x[7] === 'I'; }), sell = f.filter(function (x) { return x[7] === 'D' || x[7] === 'X'; });
    var list = flt === 'buy' ? buy : flt === 'sell' ? sell : f;
    var capN = { L: 'Large cap', M: 'Mid cap', S: 'Small cap' }[d.cap] || '';
    $('#stOut').innerHTML = '<button type="button" class="st-back" data-back="1">← Most bought / sold by funds</button><div class="st-head"><div><p class="eyebrow">' + esc(d.sector) + (capN ? ' · ' + capN : '') + '</p><h3>' + esc(d.name) + '</h3></div>' +
      '<div class="st-kpis"><div><b>' + held.length + '</b><span>schemes hold it</span></div><div><b>' + cr(d.total) + '</b><span>held by these schemes</span></div>' +
      '<div><b class="' + (d.flow >= 0 ? 'pos' : 'neg') + '">' + (d.flow >= 0 ? '+' : '') + cr(d.flow) + '</b><span>net bought in ' + mon(d.month) + '</span></div>' +
      '<div><b>' + buy.length + ' / ' + sell.length + '</b><span>funds bought / sold</span></div></div></div>' +
      '<div class="st-flt"><button type="button" data-flt="all" class="' + (flt === 'all' ? 'on' : '') + '">All ' + f.length + '</button><button type="button" data-flt="buy" class="' + (flt === 'buy' ? 'on' : '') + '">Bought ' + buy.length + '</button><button type="button" data-flt="sell" class="' + (flt === 'sell' ? 'on' : '') + '">Sold ' + sell.length + '</button></div>' +
      amcTable(list, d) + '<p class="fl-note">Tap a fund house to see its schemes. Weight = share of the scheme’s portfolio. Bought / sold values are SAMRIV estimates: change in shares × month-end price. Source: monthly portfolio disclosures of the AMCs. This shows what funds did; it is not a view or recommendation on the stock or the funds.</p>';
  }

  /* ---------- 2) fund scorecard + 3) illustrative allocations (risk level, goal) ---------- */
  var P = null, pc = null;
  function initPicks() {
    fetch('data/exclusive/picks.json' + V).then(function (r) { return r.json(); }).then(function (d) {
      P = d; pc = d.cats[0].cat;
      $('#pkMeta').textContent = d.cats.reduce(function (s, c) { return s + c.n; }, 0) + ' schemes scored in ' + d.cats.length + ' categories · NAVs as of ' + (d.navAsOf || '') + ' · refreshed every night';
      drawPicks(); drawMixes('#mdList', d.models, 'sample allocation'); drawMixes('#glList', d.goals || [], 'goal-wise sample allocation'); drawBacktest();
    });
    $('#pkCats').addEventListener('click', function (e) { var b = e.target.closest('[data-cat]'); if (b) { pc = b.getAttribute('data-cat'); drawPicks(); } });
    $('#pkList').addEventListener('click', function (e) { var b = e.target.closest('[data-more]'); if (b) { var r = b.closest('.pk-card'); r.classList.toggle('open'); b.textContent = r.classList.contains('open') ? 'Hide details' : 'Why this score?'; } });
  }
  function bar(v) { return '<i class="pk-bar"><em style="width:' + Math.round((v == null ? 0.5 : v) * 100) + '%"></em></i>'; }
  function f2(v, s) { return v == null ? '–' : (+v).toFixed(s == null ? 1 : s); }
  function pc_(v, s) { return v == null ? '–' : (+v).toFixed(s == null ? 0 : s) + '%'; }
  function row(k, v) { return '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>'; }
  function drawPicks() {
    var chip = function (c) { var n = c.funds.filter(function (f) { return f.pass; }).length;
      return '<button type="button" class="' + (c.cat === pc ? 'on' : '') + '" data-cat="' + esc(c.cat) + '">' + esc(c.cat) + ' <i>' + n + '</i></button>'; };
    $('#pkCats').innerHTML = '<p class="pk-grp">Equity &amp; hybrid</p>' + P.cats.filter(function (c) { return !c.debt; }).map(chip).join('') +
      '<p class="pk-grp">Debt &amp; parking</p>' + P.cats.filter(function (c) { return c.debt; }).map(chip).join('');
    var c = P.cats.filter(function (x) { return x.cat === pc; })[0]; if (!c) return;
    var pills = c.pillars || P.pillars, np = pills.length;
    var pass = c.funds.filter(function (f) { return f.pass; }), rest = c.funds.filter(function (f) { return !f.pass; }).slice(0, 5);
    var card = function (f, i, top) {
      var lr = f.lr != null ? (f.lr * 100).toFixed(1) + '% a year (avg. rolling ' + (f.lrw || 5) + '-yr)' : '–';
      var det = row('Beat benchmark, rolling 3-yr / 5-yr', pc_(f.beat3b) + ' / ' + pc_(f.beat5b) + ' of periods') +
        row('Beat category, rolling 3-yr / 5-yr', pc_(f.beat3c) + ' / ' + pc_(f.beat5c)) +
        row('Beat category: calendar years / quarters', pc_(f.ybeat) + ' / ' + pc_(f.qbeat)) +
        row('Downside / upside capture (5 yrs)', f2(f.dnc, 0) + '% / ' + f2(f.upc, 0) + '%') +
        row('Max fall · average drawdown (5 yrs)', f2(f.mdd) + '% · ' + f2(f.avgdd) + '%') +
        row('Ulcer index · longest time under water', f2(f.ulcer) + ' · ' + (f.recov == null ? '–' : f.recov + ' months')) +
        row('Sortino · Information ratio', f2(f.sortino, 2) + ' · ' + f2(f.ir, 2)) +
        row('Positive alpha in rolling 3-yr windows', pc_(f.alphaok) + (f.botqp != null ? ' · bottom quarter ' + pc_(f.botqp) + ' of the time' : '')) +
        row('Long-term return', lr) +
        row('Returns 1 / 3 / 5 yr', f2(f.r1) + '% / ' + f2(f.r3) + '% / ' + f2(f.r5) + '%') +
        (c.debt ? '' :
          row('Active share vs benchmark', pc_(f.active)) +
          row('Stocks · Top-10 · Cash', (f.stocks || '–') + ' · ' + f2(f.top10) + '% · ' + f2(f.cash) + '%') +
          row('Turnover (est., yearly) · Net buying last month', pc_(f.turnover) + ' · ' + (f.flow == null ? '–' : (f.flow > 0 ? '+' : '') + f.flow.toFixed(2) + '% of equity')) +
          row('Market-cap drift · Biggest sector', pc_(f.drift, 1) + ' · ' + pc_(f.topsec, 1))) +
        row('Fund size' + (f.aumg != null ? ' · 12-month growth' : ''), (f.aum ? cr(f.aum) : '–') + (f.aumg != null ? ' · ' + (f.aumg > 0 ? '+' : '') + f.aumg + '%' : '')) +
        row('Fund managers', esc((f.mgrs || []).join(', ') || '–') + (f.tenure ? ' (' + f.tenure + ' yrs)' : '')) +
        row('Track record · Riskometer', f2(f.age) + ' yrs · ' + esc(f.risk || '–'));
      return '<article class="pk-card' + (top ? ' top' : '') + '"><div class="pk-h"><div><h4>' + esc(f.name) + '</h4><p>' + esc(f.amcName || '') + (f.aum ? ' · ' + cr(f.aum) : '') + (f.ter != null ? ' · Expense ratio ' + f.ter.toFixed(2) + '%' : '') + '</p></div>' +
        '<div class="pk-score"><b>' + f.score.toFixed(0) + '</b><small>/100</small><span>7-pillar</span><b class="ev">' + (f.ev != null ? f.ev.toFixed(0) : '–') + '</b><small>/100</small><span>Evidence</span></div></div>' +
        (top ? '<p class="pk-badge">✓ Clears all SAMRIV checks · strong on ' + f.strong + ' of ' + np + ' pillars, no weak pillar, top half on the evidence score</p>' :
          (f.avoid ? '<p class="pk-avoid">Lower 30% of its category on the evidence score · please review with SAMRIV</p>' : '') +
          (f.own && !f.avoid ? '<p class="pk-warn">Passes the 7-pillar rules but is in the lower half on the evidence score</p>' : '') +
          (f.weak.length ? '<p class="pk-warn">Weak on: ' + esc(f.weak.join(', ')) + '</p>' : '') + (f.flags.length ? '<p class="pk-warn">' + esc(f.flags.join(' · ')) + '</p>' : '')) +
        '<div class="pk-pills">' + pills.map(function (p) { return '<div><span>' + esc(p.label) + '</span>' + bar(f.p[p.key]) + '</div>'; }).join('') + '</div>' +
        '<button type="button" class="pk-more" data-more="1">Why this score?</button><dl class="pk-det">' + det + '</dl>' +
        '<p class="pk-act">' + (f.id ? '<a class="link-arrow" href="xray.html?amc=' + esc(f.amc) + '&scheme=' + esc(f.id) + '">Fund X-Ray <span aria-hidden="true">→</span></a>' : '') + '<a class="link-arrow" href="fund.html?code=' + f.code + '">Fund details <span aria-hidden="true">→</span></a></p></article>';
    };
    $('#pkList').innerHTML = '<p class="pk-sum">' + c.n + ' ' + esc(c.cat) + ' schemes scored. <b>' + pass.length + '</b> clear every check' + (pass.length ? '' : ': none this month, so the highest scores are shown with their weak spots') + '. Scores compare funds inside one category on past data only; they are not ratings or recommendations.</p>' +
      (pass.length ? pass.slice(0, 5).map(function (f, i) { return card(f, i, true); }).join('') : '') +
      (rest.length ? '<h4 class="pk-sub">' + (pass.length ? 'High scores that miss a check' : 'Highest scores (none clears every check)') + '</h4>' + rest.map(function (f, i) { return card(f, i + Math.min(pass.length, 5), false); }).join('') : '');
  }
  function drawMixes(sel, list, word) {
    var el = $(sel); if (!el) return;
    el.innerHTML = list.map(function (m) {
      var codes = m.picks.map(function (p) { return p.code; }).join(',');
      return '<article class="md-card"><p class="md-tag">Illustration · not a recommendation</p><h3>' + esc(m.name) + '</h3>' + (m.horizon ? '<p class="md-hz">' + esc(m.horizon) + '</p>' : '') + '<p class="md-note">' + esc(m.note) + '</p>' +
        '<div class="md-mix">' + m.picks.map(function (p, i) { return '<em class="c' + (i % 6 + 1) + '" style="width:' + p.w + '%" title="' + esc(p.cat) + ' ' + p.w + '%"></em>'; }).join('') + '</div>' +
        '<ol class="md-picks">' + m.picks.map(function (p, i) { return '<li><i class="cp-dot c' + (i % 6 + 1) + '"></i><span><b>' + esc(p.name) + '</b><small>' + esc(p.cat) + (p.pass ? ' · ✓ clears checks' : '') + '</small></span><strong>' + p.w + '%</strong></li>'; }).join('') + '</ol>' +
        (m.maxOverlap != null ? '<p class="md-ov">Highest overlap between any two equity funds: <b>' + m.maxOverlap + '%</b> · <a href="overlap.html?f=' + codes + '">check overlap</a></p>' : '') +
        '<p class="md-suit">Not tailored to you. Suitability is checked one-to-one, with your risk profile, before any investment.</p><a class="btn btn-gold" target="_blank" rel="noopener" href="https://wa.me/918690442078?text=' + encodeURIComponent('Hi SAMRIV, I would like to discuss the "' + m.name + '" ' + word + ' from SAMRIV Exclusive.') + '">Discuss with SAMRIV</a></article>';
    }).join('');
  }
  function drawBacktest() {
    var el = $('#pkBt'); if (!el || !P.backtest || !P.backtest.length) return;
    var avg = function (k, f) { var xs = P.backtest.map(function (b) { return b[k] && b[k][f]; }).filter(function (x) { return x != null; }); return xs.length ? xs.reduce(function (a, b) { return a + b; }, 0) / xs.length : null; };
    var cell = function (o) { return o ? '<td>' + o.hit + '%</td><td>' + (o.avoidHit == null ? '–' : o.avoidHit + '%') + '</td>' : '<td>–</td><td>–</td>'; };
    el.innerHTML = '<h4>Method check: how often the scores matched later results (hypothetical)</h4><p>We scored every equity fund as it looked on each date below, using only data available then, and checked the next 3 years against the category median. Two methods: SAMRIV’s 7-pillar weights (the NAV-based part) and the evidence score.</p>' +
      '<div class="fl-scroll"><table class="fl-table bt-t"><thead><tr><th rowspan="2">Scored on</th><th colspan="2">7-pillar score</th><th colspan="2">Evidence score</th></tr><tr><th>Top 30% beat category</th><th>Bottom 30% beat category</th><th>Top 30% beat category</th><th>Bottom 30% beat category</th></tr></thead><tbody>' +
      P.backtest.map(function (b) { return '<tr><th>' + mon(b.asof) + '</th>' + cell(b.own) + cell(b.ev) + '</tr>'; }).join('') +
      '<tr class="bt-avg"><th>Average</th><td>' + f2(avg('own', 'hit'), 0) + '%</td><td>' + f2(avg('own', 'avoidHit'), 0) + '%</td><td>' + f2(avg('ev', 'hit'), 0) + '%</td><td>' + f2(avg('ev', 'avoidHit'), 0) + '%</td></tr>' +
      '</tbody></table></div><p class="fl-note">50% = no better than a random fund in the same category. What we learnt: no score built on past returns and risk reliably shows which fund will do better next; lower cost was the factor most often linked with better results in the following years, and a low evidence score was a useful warning. That is why a fund must do well on both scores to clear the checks. Funds that closed or merged are not in the data, and today’s expense ratios are used for past dates. This is a hypothetical test of the method, not the return of any investment. Past performance may or may not be sustained in future.</p>';
  }
})();
