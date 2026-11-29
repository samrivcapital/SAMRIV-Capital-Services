/* SAMRIV Capital Services – mutual fund calculators.
 * Each calculator: inputs (sliders) → compute() → headline, summary rows, yearly series for the chart.
 * Chart: "Amount invested" (blue) and the gain above it (green), on one scale, with a hover crosshair. */
(function () {
  'use strict';
  var $ = function (s, c) { return (c || document).querySelector(s); };

  /* ---------- money in lakhs and crores ---------- */
  function inr(n) { return '₹' + Math.round(n).toLocaleString('en-IN'); }
  function short(n) {
    var a = Math.abs(n), s = n < 0 ? '−' : '';
    if (a >= 1e7) return s + '₹' + (a / 1e7).toFixed(a >= 1e9 ? 0 : 2).replace(/\.00$/, '') + ' Cr';
    if (a >= 1e5) return s + '₹' + (a / 1e5).toFixed(2).replace(/\.00$/, '') + ' L';
    return s + '₹' + Math.round(a).toLocaleString('en-IN');
  }
  function axis(n) {
    var a = Math.abs(n);
    if (a >= 1e7) return '₹' + +(a / 1e7).toFixed(1) + ' Cr';
    if (a >= 1e5) return '₹' + +(a / 1e5).toFixed(1) + ' L';
    if (a >= 1e3) return '₹' + +(a / 1e3).toFixed(0) + 'K';
    return '₹' + Math.round(a);
  }
  function pct(n, d) { return (+n.toFixed(d == null ? 1 : d)) + '%'; }

  /* ---------- maths ---------- */
  // SIP paid at the start of each month, monthly compounding (common for Indian fund calculators)
  function sipFV(p, r, months) { var i = r / 1200; return i ? p * ((Math.pow(1 + i, months) - 1) / i) * (1 + i) : p * months; }
  function sipNeeded(target, r, months) { var f = sipFV(1, r, months); return f ? target / f : 0; }
  function lumpFV(a, r, years) { return a * Math.pow(1 + r / 100, years); }

  // yearly path of a monthly SIP (optionally stepping up each year, optional lumpsum at start)
  function sipPath(p, r, years, stepUp, lump) {
    var i = r / 1200, bal = lump || 0, inv = lump || 0, amt = p, rows = [{ y: 0, inv: inv, val: bal }];
    for (var m = 1; m <= years * 12; m++) {
      if (m > 1 && (m - 1) % 12 === 0 && stepUp) amt = amt * (1 + stepUp / 100);
      bal = (bal + amt) * (1 + i); inv += amt;
      if (m % 12 === 0) rows.push({ y: m / 12, inv: inv, val: bal });
    }
    return rows;
  }

  /* ---------- the calculators ---------- */
  var R = { key: 'rate', label: 'Expected return (p.a.)', min: 1, max: 30, step: 0.5, def: 12, unit: '%' };
  var Y = { key: 'years', label: 'Time period', min: 1, max: 40, step: 1, def: 15, unit: 'yr' };
  function money(key, label, min, max, step, def) { return { key: key, label: label, min: min, max: max, step: step, def: def, unit: '₹' }; }

  var CALCS = [
    { id: 'sip', name: 'SIP', blurb: 'What a fixed monthly investment can grow to.',
      inputs: [money('p', 'Monthly SIP', 500, 500000, 500, 10000), R, Y],
      run: function (v) {
        var rows = sipPath(v.p, v.rate, v.years), e = rows[rows.length - 1];
        return { big: e.val, bigLabel: 'Estimated value', rows: [['Amount invested', e.inv, 'inv'], ['Estimated gains', e.val - e.inv, 'gain']], series: rows,
          words: 'In ' + v.years + ' years, ' + short(v.p) + ' a month can grow to about ' + short(e.val) + '.' };
      } },
    { id: 'stepup', name: 'Step-up SIP', blurb: 'Raise your SIP every year as your income grows.',
      inputs: [money('p', 'Starting monthly SIP', 500, 500000, 500, 10000), { key: 'step', label: 'Yearly step-up', min: 1, max: 50, step: 1, def: 10, unit: '%' }, R, Y],
      run: function (v) {
        var rows = sipPath(v.p, v.rate, v.years, v.step), e = rows[rows.length - 1];
        var flat = sipFV(v.p, v.rate, v.years * 12);
        return { big: e.val, bigLabel: 'Estimated value', series: rows,
          rows: [['Amount invested', e.inv, 'inv'], ['Estimated gains', e.val - e.inv, 'gain'], ['Without step-up', flat], ['Extra from step-up', e.val - flat]],
          words: 'Raising your SIP by ' + v.step + '% a year adds about ' + short(e.val - flat) + ' compared with a flat SIP.' };
      } },
    { id: 'lumpsum', name: 'Lumpsum', blurb: 'Grow a one-time investment.',
      inputs: [money('a', 'Investment amount', 10000, 100000000, 10000, 500000), R, Y],
      run: function (v) {
        var rows = []; for (var y = 0; y <= v.years; y++) rows.push({ y: y, inv: v.a, val: lumpFV(v.a, v.rate, y) });
        var e = rows[rows.length - 1];
        return { big: e.val, bigLabel: 'Estimated value', rows: [['Amount invested', v.a, 'inv'], ['Estimated gains', e.val - v.a, 'gain'], ['Money multiplies', null, null, (e.val / v.a).toFixed(1) + '×']], series: rows,
          words: short(v.a) + ' invested once can grow to about ' + short(e.val) + ' in ' + v.years + ' years.' };
      } },
    { id: 'combo', name: 'SIP + Lumpsum', blurb: 'Start with a lumpsum and keep a monthly SIP.',
      inputs: [money('a', 'Lumpsum today', 0, 50000000, 10000, 200000), money('p', 'Monthly SIP', 500, 500000, 500, 10000), R, Y],
      run: function (v) {
        var i = v.rate / 1200, bal = v.a, inv = v.a, rows = [{ y: 0, inv: inv, val: bal }];
        for (var m = 1; m <= v.years * 12; m++) { bal = bal * (1 + i) + v.p * (1 + i); inv += v.p; if (m % 12 === 0) rows.push({ y: m / 12, inv: inv, val: bal }); }
        var e = rows[rows.length - 1];
        return { big: e.val, bigLabel: 'Estimated value', rows: [['Amount invested', e.inv, 'inv'], ['Estimated gains', e.val - e.inv, 'gain']], series: rows,
          words: 'A ' + short(v.a) + ' lumpsum plus ' + short(v.p) + ' a month can grow to about ' + short(e.val) + '.' };
      } },
    { id: 'goal', name: 'Goal planner', blurb: 'How much to invest for a goal like education, a home or a wedding.',
      inputs: [money('g', 'Goal amount (today’s cost)', 100000, 100000000, 50000, 2500000), { key: 'years', label: 'Years to goal', min: 1, max: 40, step: 1, def: 12, unit: 'yr' },
        { key: 'inf', label: 'Inflation (p.a.)', min: 0, max: 12, step: 0.5, def: 6, unit: '%' }, R],
      run: function (v) {
        var fut = v.g * Math.pow(1 + v.inf / 100, v.years), sip = sipNeeded(fut, v.rate, v.years * 12), lump = fut / Math.pow(1 + v.rate / 100, v.years);
        var rows = sipPath(sip, v.rate, v.years);
        return { big: sip, bigLabel: 'Monthly SIP needed', rows: [['Goal cost after inflation', fut], ['Or a lumpsum today of', lump], ['You invest in total', rows[rows.length - 1].inv, 'inv'], ['Gains do the rest', fut - rows[rows.length - 1].inv, 'gain']], series: rows,
          words: 'Today’s ' + short(v.g) + ' will cost about ' + short(fut) + ' in ' + v.years + ' years at ' + v.inf + '% inflation.' };
      } },
    { id: 'retire', name: 'Retirement', blurb: 'The corpus you need and the SIP that gets you there.',
      inputs: [{ key: 'age', label: 'Your age', min: 18, max: 60, step: 1, def: 32, unit: 'age' }, { key: 'ret', label: 'Retirement age', min: 40, max: 70, step: 1, def: 60, unit: 'age' },
        money('exp', 'Monthly expenses today', 10000, 1000000, 5000, 50000), { key: 'inf', label: 'Inflation (p.a.)', min: 0, max: 12, step: 0.5, def: 6, unit: '%' },
        { key: 'rate', label: 'Return before retirement', min: 1, max: 20, step: 0.5, def: 12, unit: '%' }, { key: 'post', label: 'Return after retirement', min: 1, max: 15, step: 0.5, def: 7, unit: '%' },
        { key: 'life', label: 'Plan till age', min: 70, max: 100, step: 1, def: 85, unit: 'age' }],
      check: function (v) { if (v.ret <= v.age) return 'Retirement age must be more than your age.'; if (v.life <= v.ret) return '“Plan till age” must be more than retirement age.'; },
      run: function (v) {
        var yrs = v.ret - v.age, months = (v.life - v.ret) * 12, e = v.exp * Math.pow(1 + v.inf / 100, yrs);
        var j = Math.pow((1 + v.post / 100) / (1 + v.inf / 100), 1 / 12) - 1;          // real monthly return
        var corpus = j ? e * (1 - Math.pow(1 + j, -months)) / j * (1 + j) : e * months;
        var sip = sipNeeded(corpus, v.rate, yrs * 12), rows = sipPath(sip, v.rate, yrs);
        rows.forEach(function (r) { r.y = v.age + r.y; });
        return { big: corpus, bigLabel: 'Retirement corpus needed', series: rows, xAge: true,
          rows: [['Monthly SIP needed', sip], ['Monthly expenses at ' + v.ret, e], ['You invest in total', rows[rows.length - 1].inv, 'inv'], ['Gains do the rest', corpus - rows[rows.length - 1].inv, 'gain']],
          words: 'Your ' + short(v.exp) + ' monthly expenses become about ' + short(e) + ' by age ' + v.ret + '. The corpus covers them till ' + v.life + ', rising with inflation.' };
      } },
    { id: 'swp', name: 'SWP', blurb: 'A monthly income from your investments, and how long it lasts.',
      inputs: [money('c', 'Investment amount', 100000, 200000000, 50000, 5000000), money('w', 'Monthly withdrawal', 1000, 2000000, 1000, 30000),
        { key: 'rate', label: 'Expected return (p.a.)', min: 1, max: 20, step: 0.5, def: 8, unit: '%' }, { key: 'years', label: 'Withdraw for', min: 1, max: 40, step: 1, def: 20, unit: 'yr' }],
      run: function (v) {
        var i = v.rate / 1200, bal = v.c, out = 0, lastMonth = null, rows = [{ y: 0, inv: v.c, val: v.c, bal: v.c }];
        for (var m = 1; m <= v.years * 12; m++) {
          bal = bal * (1 + i); var w = Math.min(v.w, Math.max(bal, 0)); bal -= w; out += w;
          if (bal <= 0 && lastMonth === null) lastMonth = m;
          if (m % 12 === 0) rows.push({ y: m / 12, inv: v.c, val: Math.max(bal, 0) + out, bal: Math.max(bal, 0) });
        }
        var e = rows[rows.length - 1];
        return { big: e.bal, bigLabel: 'Balance left after ' + v.years + ' years', series: rows, valName: 'Withdrawn + balance',
          rows: [['Amount invested', v.c, 'inv'], ['Total withdrawn', out], ['Gains earned', e.val - v.c, 'gain']],
          words: lastMonth ? 'At ' + short(v.w) + ' a month the money runs out after about ' + (lastMonth / 12).toFixed(1) + ' years.' : 'At ' + short(v.w) + ' a month the money lasts the full ' + v.years + ' years.',
          warn: !!lastMonth };
      } },
    { id: 'stp', name: 'STP', blurb: 'Park a lumpsum in a liquid fund and move it into equity every month.',
      inputs: [money('a', 'Amount in liquid / debt fund', 50000, 100000000, 10000, 1200000), money('t', 'Monthly transfer to equity', 1000, 5000000, 1000, 100000),
        { key: 'debt', label: 'Liquid / debt fund return', min: 1, max: 12, step: 0.5, def: 6.5, unit: '%' }, { key: 'rate', label: 'Equity fund return', min: 1, max: 20, step: 0.5, def: 12, unit: '%' },
        { key: 'years', label: 'Stay invested for', min: 1, max: 30, step: 1, def: 10, unit: 'yr' }],
      run: function (v) {
        var id = v.debt / 1200, ie = v.rate / 1200, L = v.a, E = 0, rows = [{ y: 0, inv: v.a, val: v.a }], done = null;
        for (var m = 1; m <= v.years * 12; m++) {
          var t = Math.min(v.t, L); L -= t; E += t; if (L <= 0 && done === null) done = m;
          L *= 1 + id; E *= 1 + ie;
          if (m % 12 === 0) rows.push({ y: m / 12, inv: v.a, val: L + E });
        }
        var e = rows[rows.length - 1];
        return { big: e.val, bigLabel: 'Estimated value', series: rows, rows: [['Amount invested', v.a, 'inv'], ['Estimated gains', e.val - v.a, 'gain']],
          words: done ? 'The full amount moves into equity in ' + done + ' months, then grows there.' : 'Some money is still in the liquid fund at the end.' };
      } },
    { id: 'delay', name: 'Cost of delay', blurb: 'What waiting before you start a SIP really costs.',
      inputs: [money('p', 'Monthly SIP', 500, 500000, 500, 10000), { key: 'd', label: 'Delay in starting', min: 1, max: 15, step: 1, def: 5, unit: 'yr' }, R,
        { key: 'years', label: 'Invest till (years from today)', min: 5, max: 40, step: 1, def: 25, unit: 'yr' }],
      check: function (v) { if (v.d >= v.years) return 'The delay must be shorter than the total period.'; },
      run: function (v) {
        var now = sipPath(v.p, v.rate, v.years), late = sipFV(v.p, v.rate, (v.years - v.d) * 12), e = now[now.length - 1];
        var i = v.rate / 1200, cmp = now.map(function (r) { var m = (r.y - v.d) * 12; return m > 0 ? sipFV(v.p, v.rate, m) : 0; });
        return { big: e.val - late, bigLabel: 'Cost of waiting ' + v.d + ' years', series: now, compare: { name: 'If you start after ' + v.d + ' years', vals: cmp }, bigTone: 'neg',
          rows: [['Start today', e.val, 'gain'], ['Start after ' + v.d + ' years', late], ['Amount invested (start today)', e.inv, 'inv']],
          words: 'Starting ' + v.d + ' years later leaves you about ' + short(e.val - late) + ' poorer at the end, even though you save only ' + short(v.p * 12 * v.d) + ' less.' };
      } },
    { id: 'inflation', name: 'Inflation', blurb: 'What today’s expenses will cost in the future.',
      inputs: [money('c', 'Cost today', 1000, 100000000, 1000, 100000), { key: 'inf', label: 'Inflation (p.a.)', min: 1, max: 15, step: 0.5, def: 6, unit: '%' }, Y],
      run: function (v) {
        var rows = []; for (var y = 0; y <= v.years; y++) rows.push({ y: y, inv: v.c, val: v.c * Math.pow(1 + v.inf / 100, y) });
        var e = rows[rows.length - 1];
        return { big: e.val, bigLabel: 'Cost after ' + v.years + ' years', series: rows, invName: 'Cost today', gainName: 'Rise due to inflation', gainTone: 'warm',
          rows: [['Cost today', v.c, 'inv'], ['Rise due to inflation', e.val - v.c, 'warm'], ['Value of ₹1 lakh then, in today’s money', 1e5 / Math.pow(1 + v.inf / 100, v.years)]],
          words: 'At ' + v.inf + '% inflation, prices roughly double every ' + (72 / v.inf).toFixed(0) + ' years.' };
      } },
    { id: 'cagr', name: 'CAGR', blurb: 'The yearly growth rate between a start and an end value.',
      inputs: [money('s', 'Starting value', 1000, 100000000, 1000, 100000), money('f', 'Ending value', 1000, 500000000, 1000, 250000), { key: 'years', label: 'Number of years', min: 1, max: 40, step: 1, def: 7, unit: 'yr' }],
      run: function (v) {
        var c = (Math.pow(v.f / v.s, 1 / v.years) - 1) * 100, rows = [];
        for (var y = 0; y <= v.years; y++) rows.push({ y: y, inv: v.s, val: v.s * Math.pow(1 + c / 100, y) });
        return { big: null, bigText: pct(c, 2), bigLabel: 'CAGR (yearly growth)', series: rows, bigTone: c < 0 ? 'neg' : null,
          rows: [['Starting value', v.s, 'inv'], [c >= 0 ? 'Total gain' : 'Total loss', v.f - v.s, c >= 0 ? 'gain' : null], ['Absolute return', null, null, pct((v.f / v.s - 1) * 100)]],
          words: 'Going from ' + short(v.s) + ' to ' + short(v.f) + ' in ' + v.years + ' years means growing ' + pct(c, 2) + ' a year on average.' };
      } }
  ];

  /* ---------- UI ---------- */
  var list = $('#calcList'), form = $('#calcForm'), cur = null, vals = {};
  CALCS.forEach(function (c) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'cl-item'; b.setAttribute('role', 'tab'); b.id = 'tab-' + c.id;
    b.innerHTML = '<b></b><span></span>'; b.querySelector('b').textContent = c.name; b.querySelector('span').textContent = c.blurb;
    b.addEventListener('click', function () { open(c.id, true); });
    list.appendChild(b);
  });

  function fmtIn(inp, v) {
    if (inp.unit === '₹') return Math.round(v).toLocaleString('en-IN');
    return String(v);
  }
  function suffix(inp) { return inp.unit === '%' ? '%' : inp.unit === 'yr' ? 'yrs' : inp.unit === 'age' ? 'yrs' : ''; }

  function open(id, fromClick) {
    var c = CALCS.filter(function (x) { return x.id === id; })[0] || CALCS[0];
    cur = c; vals[c.id] = vals[c.id] || {};
    Array.prototype.forEach.call(list.children, function (b) { var on = b.id === 'tab-' + c.id; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
    $('#calcTitle').textContent = c.name + ' calculator';
    $('#calcBlurb').textContent = c.blurb;
    form.innerHTML = '';
    c.inputs.forEach(function (inp) {
      var v = vals[c.id][inp.key] != null ? vals[c.id][inp.key] : inp.def; vals[c.id][inp.key] = v;
      var f = document.createElement('div'); f.className = 'field';
      var top = document.createElement('div'); top.className = 'field-top';
      var lab = document.createElement('label'); lab.htmlFor = 'in-' + inp.key; lab.textContent = inp.label;
      var box = document.createElement('span'); box.className = 'num-in';
      if (inp.unit === '₹') box.appendChild(Object.assign(document.createElement('i'), { textContent: '₹' }));
      var num = document.createElement('input'); num.type = 'text'; num.inputMode = 'decimal'; num.id = 'in-' + inp.key; num.value = fmtIn(inp, v); num.setAttribute('aria-label', inp.label);
      box.appendChild(num);
      if (suffix(inp)) box.appendChild(Object.assign(document.createElement('i'), { textContent: suffix(inp) }));
      top.appendChild(lab); top.appendChild(box);
      var rng = document.createElement('input'); rng.type = 'range'; rng.min = inp.min; rng.max = inp.max; rng.step = inp.step; rng.value = Math.min(inp.max, Math.max(inp.min, v));
      rng.setAttribute('aria-label', inp.label);
      rng.addEventListener('input', function () { vals[c.id][inp.key] = +rng.value; num.value = fmtIn(inp, +rng.value); paint(rng); calc(); });
      num.addEventListener('change', function () {
        var n = parseFloat(num.value.replace(/[^\d.]/g, ''));
        if (!isFinite(n)) n = vals[c.id][inp.key];
        n = Math.min(inp.max * (inp.unit === '₹' ? 10 : 1), Math.max(inp.min, n));
        vals[c.id][inp.key] = n; num.value = fmtIn(inp, n); rng.value = Math.min(inp.max, n); paint(rng); calc();
      });
      num.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); num.blur(); } });
      f.appendChild(top); f.appendChild(rng); form.appendChild(f); paint(rng);
    });
    calc();
    if (fromClick) {
      try { history.replaceState(null, '', '#' + c.id); } catch (e) {}
      if (innerWidth < 900) $('#calcMain').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
  function paint(r) { var p = (r.value - r.min) / (r.max - r.min) * 100; r.style.setProperty('--p', p + '%'); }

  function calc() {
    var v = vals[cur.id], err = cur.check && cur.check(v);
    $('#calcErr').textContent = err || '';
    $('#calcOut').classList.toggle('dim', !!err);
    if (err) return;
    var o = cur.run(v);
    $('#resLabel2').textContent = o.bigLabel;
    var big = $('#resBig2'); big.textContent = o.bigText || short(o.big); big.className = 'res-big' + (o.bigTone === 'neg' ? ' neg' : '');
    $('#resFull').textContent = o.big != null && Math.abs(o.big) >= 1e5 ? inr(o.big) : '';
    var w = $('#resWords2'); w.textContent = o.words; w.classList.toggle('warn', !!o.warn);
    var rows = $('#resRows2'); rows.innerHTML = '';
    o.rows.forEach(function (r) {
      var d = document.createElement('div');
      if (r[2]) { var dot = document.createElement('i'); dot.className = 'dot2 ' + r[2]; d.appendChild(dot); }
      d.appendChild(Object.assign(document.createElement('span'), { textContent: r[0] }));
      d.appendChild(Object.assign(document.createElement('b'), { textContent: r[3] || short(r[1]) }));
      rows.appendChild(d);
    });
    var msg = 'Hi SAMRIV, I used your ' + cur.name + ' calculator. ' + o.bigLabel + ': ' + (o.bigText || short(o.big)) + '. Please help me plan this.';
    $('#calcWa').href = 'https://wa.me/918690442078?text=' + encodeURIComponent(msg);
    chart(o);
  }

  /* ---------- chart: invested (blue) + gains above it (green) ---------- */
  var NS = 'http://www.w3.org/2000/svg';
  function el(n, a, p) { var e = document.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; }
  function niceMax(m) { if (m <= 0) return 1; var p = Math.pow(10, Math.floor(Math.log10(m))), f = m / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }
  var last = null;
  function chart(o) {
    last = o;
    var box = $('#calcChart'), svg = $('#calcSvg'), W = box.clientWidth || 600, H = innerWidth < 600 ? 240 : 300;
    var M = { l: innerWidth < 600 ? 52 : 64, r: 16, t: 14, b: 30 }, iw = W - M.l - M.r, ih = H - M.t - M.b;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('height', H); svg.innerHTML = '';
    var S = o.series, n = S.length, x0 = S[0].y, x1 = S[n - 1].y;
    var maxV = 0; S.forEach(function (r, k) { maxV = Math.max(maxV, r.val, r.inv, o.compare ? o.compare.vals[k] : 0); });
    var top = niceMax(maxV * 1.04);
    var X = function (y) { return M.l + (x1 === x0 ? 0 : (y - x0) / (x1 - x0) * iw); }, Yp = function (v) { return M.t + ih - v / top * ih; };
    // grid + y axis
    for (var g = 0; g <= 4; g++) {
      var gv = top / 4 * g, gy = Yp(gv);
      el('line', { x1: M.l, x2: W - M.r, y1: gy, y2: gy, class: g ? 'grid' : 'base' }, svg);
      var t = el('text', { x: M.l - 8, y: gy + 4, 'text-anchor': 'end', class: 'tick' }, svg); t.textContent = axis(gv);
    }
    // x ticks
    var span = x1 - x0, stepX = span <= 6 ? 1 : span <= 12 ? 2 : span <= 25 ? 5 : 10;
    for (var xv = Math.ceil(x0 / stepX) * stepX; xv <= x1; xv += stepX) {
      var tx = el('text', { x: X(xv), y: H - 8, 'text-anchor': 'middle', class: 'tick' }, svg); tx.textContent = o.xAge ? xv : xv + (xv === 0 ? '' : 'y');
    }
    var gainTone = o.gainTone === 'warm' ? 'warm' : 'gain';
    // areas
    var invPts = S.map(function (r) { return X(r.y) + ',' + Yp(r.inv); });
    var valPts = S.map(function (r) { return X(r.y) + ',' + Yp(Math.max(r.val, r.inv)); });
    el('polygon', { points: invPts.join(' ') + ' ' + X(x1) + ',' + Yp(0) + ' ' + X(x0) + ',' + Yp(0), class: 'a-inv' }, svg);
    el('polygon', { points: valPts.join(' ') + ' ' + invPts.slice().reverse().join(' '), class: 'a-' + gainTone }, svg);
    el('polyline', { points: invPts.join(' '), class: 'l-inv' }, svg);
    el('polyline', { points: S.map(function (r) { return X(r.y) + ',' + Yp(r.val); }).join(' '), class: 'l-' + gainTone }, svg);
    if (o.compare) el('polyline', { points: S.map(function (r, k) { return X(r.y) + ',' + Yp(o.compare.vals[k]); }).join(' '), class: 'l-cmp' }, svg);
    if (S[0].bal != null) el('polyline', { points: S.map(function (r) { return X(r.y) + ',' + Yp(r.bal); }).join(' '), class: 'l-cmp' }, svg);
    // end marker
    var e = S[n - 1];
    el('circle', { cx: X(e.y), cy: Yp(e.val), r: 4.5, class: 'm-' + gainTone }, svg);
    // legend
    var lg = $('#calcLegend'); lg.innerHTML = '';
    [[o.invName || 'Amount invested', 'inv'], [o.gainName || 'Gains', gainTone]].concat(o.compare ? [[o.compare.name, 'cmp']] : S[0].bal != null ? [['Balance left', 'cmp']] : []).forEach(function (l) {
      var s = document.createElement('span'); s.innerHTML = '<i class="sw ' + l[1] + '"></i>'; s.appendChild(document.createTextNode(l[0])); lg.appendChild(s);
    });
    // hover layer
    var cross = el('line', { x1: 0, x2: 0, y1: M.t, y2: M.t + ih, class: 'cross', visibility: 'hidden' }, svg);
    var dot = el('circle', { r: 5, class: 'm-' + gainTone + ' ring', visibility: 'hidden' }, svg);
    var hit = el('rect', { x: M.l, y: M.t, width: iw, height: ih, fill: 'transparent' }, svg);
    var tip = $('#calcTip');
    function show(cx) {
      var k = Math.round((cx - M.l) / iw * (n - 1)); k = Math.max(0, Math.min(n - 1, k));
      var r = S[k], px = X(r.y);
      cross.setAttribute('x1', px); cross.setAttribute('x2', px); cross.setAttribute('visibility', 'visible');
      dot.setAttribute('cx', px); dot.setAttribute('cy', Yp(r.val)); dot.setAttribute('visibility', 'visible');
      var gainV = r.val - r.inv;
      tip.innerHTML = '';
      tip.appendChild(Object.assign(document.createElement('b'), { textContent: o.xAge ? 'Age ' + r.y : r.y === 0 ? 'Start' : 'Year ' + r.y }));
      [[o.invName || 'Invested', r.inv, 'inv'], [o.gainName || 'Gains', gainV, gainTone], [o.valName || 'Total value', r.val, null]].concat(o.compare ? [[o.compare.name, o.compare.vals[k], 'cmp']] : r.bal != null ? [['Balance left', r.bal, 'cmp']] : [])
        .forEach(function (q) { var d = document.createElement('div'); d.innerHTML = q[2] ? '<i class="sw ' + q[2] + '"></i>' : '<i class="sw none"></i>'; d.appendChild(Object.assign(document.createElement('span'), { textContent: q[0] })); d.appendChild(Object.assign(document.createElement('em'), { textContent: short(q[1]) })); tip.appendChild(d); });
      tip.hidden = false;
      var bw = box.clientWidth, tw = tip.offsetWidth, left = px / W * bw + 14;
      if (left + tw > bw) left = px / W * bw - tw - 14;
      tip.style.left = Math.max(0, left) + 'px';
    }
    function hide() { cross.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); tip.hidden = true; }
    function pos(ev) { var rc = svg.getBoundingClientRect(), p = ev.touches ? ev.touches[0] : ev; return (p.clientX - rc.left) / rc.width * W; }
    var touchedAt = 0;
    hit.addEventListener('mousemove', function (ev) { if (Date.now() - touchedAt > 800) show(pos(ev)); });
    hit.addEventListener('mouseleave', function () { if (Date.now() - touchedAt > 800) hide(); });
    hit.addEventListener('touchstart', function (ev) { touchedAt = Date.now(); show(pos(ev)); }, { passive: true });
    hit.addEventListener('touchmove', function (ev) { touchedAt = Date.now(); show(pos(ev)); }, { passive: true });
    hideOnTapOutside = hide;
    // year-wise table
    var tb = $('#calcTable tbody'), th = $('#calcTable thead tr'); tb.innerHTML = '';
    th.innerHTML = '';
    [o.xAge ? 'Age' : 'Year', o.invName || 'Invested', o.gainName || 'Gains', o.valName || 'Total value'].concat(o.compare ? [o.compare.name] : S[0].bal != null ? ['Balance left'] : []).forEach(function (h) { th.appendChild(Object.assign(document.createElement('th'), { textContent: h })); });
    S.forEach(function (r, k) {
      if (!k) return;
      var tr = document.createElement('tr');
      [o.xAge ? r.y : r.y, short(r.inv), short(r.val - r.inv), short(r.val)].concat(o.compare ? [short(o.compare.vals[k])] : r.bal != null ? [short(r.bal)] : []).forEach(function (c) { tr.appendChild(Object.assign(document.createElement('td'), { textContent: c })); });
      tb.appendChild(tr);
    });
  }
  // on phones the tooltip stays after a tap; a tap anywhere outside the chart closes it
  var hideOnTapOutside = null;
  document.addEventListener('touchstart', function (ev) { if (hideOnTapOutside && !ev.target.closest('#calcSvg')) hideOnTapOutside(); }, { passive: true });
  var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (last) chart(last); }, 150); });

  var start = (location.hash || '').slice(1);
  open(CALCS.some(function (c) { return c.id === start; }) ? start : 'sip', false);
  window.addEventListener('hashchange', function () { var h = location.hash.slice(1); if (CALCS.some(function (c) { return c.id === h; }) && (!cur || cur.id !== h)) open(h, false); });
})();
