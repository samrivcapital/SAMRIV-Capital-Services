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
  function money(key, label, min, max, step, def, show) { return { key: key, label: label, min: min, max: max, step: step, def: def, unit: '₹', show: show }; }

  var CALCS = [
    { id: 'sip', group: 'grow', name: 'SIP', blurb: 'What a fixed monthly investment can grow to.',
      inputs: [money('p', 'Monthly SIP', 500, 500000, 500, 10000), R, Y, money('t', 'Your goal (optional)', 0, 100000000, 50000, 0)],
      run: function (v) {
        var rows = sipPath(v.p, v.rate, v.years), e = rows[rows.length - 1];
        return { target: v.t, big: e.val, bigLabel: 'Estimated value', rows: [['Amount invested', e.inv, 'inv'], ['Estimated gains', e.val - e.inv, 'gain']], series: rows,
          words: 'In ' + v.years + ' years, ' + short(v.p) + ' a month can grow to about ' + short(e.val) + '.' };
      } },
    { id: 'stepup', group: 'grow', name: 'Step-up SIP', blurb: 'Raise your SIP every year as your income grows.',
      inputs: [money('p', 'Starting monthly SIP', 500, 500000, 500, 10000), { key: 'step', label: 'Yearly step-up', min: 1, max: 50, step: 1, def: 10, unit: '%' }, R, Y, money('t', 'Your goal (optional)', 0, 100000000, 50000, 0)],
      run: function (v) {
        var rows = sipPath(v.p, v.rate, v.years, v.step), e = rows[rows.length - 1];
        var flat = sipFV(v.p, v.rate, v.years * 12);
        return { target: v.t, big: e.val, bigLabel: 'Estimated value', series: rows,
          rows: [['Amount invested', e.inv, 'inv'], ['Estimated gains', e.val - e.inv, 'gain'], ['Without step-up', flat], ['Extra from step-up', e.val - flat]],
          words: 'Raising your SIP by ' + v.step + '% a year adds about ' + short(e.val - flat) + ' compared with a flat SIP.' };
      } },
    { id: 'lumpsum', group: 'grow', name: 'Lumpsum', blurb: 'Grow a one-time investment.',
      inputs: [money('a', 'Investment amount', 10000, 100000000, 10000, 500000), R, Y, money('t', 'Your goal (optional)', 0, 100000000, 50000, 0)],
      run: function (v) {
        var rows = []; for (var y = 0; y <= v.years; y++) rows.push({ y: y, inv: v.a, val: lumpFV(v.a, v.rate, y) });
        var e = rows[rows.length - 1];
        return { target: v.t, big: e.val, bigLabel: 'Estimated value', rows: [['Amount invested', v.a, 'inv'], ['Estimated gains', e.val - v.a, 'gain'], ['Money multiplies', null, null, (e.val / v.a).toFixed(1) + '×']], series: rows,
          words: short(v.a) + ' invested once can grow to about ' + short(e.val) + ' in ' + v.years + ' years.' };
      } },
    { id: 'combo', group: 'grow', name: 'SIP + Lumpsum', blurb: 'Start with a lumpsum and keep a monthly SIP.',
      inputs: [money('a', 'Lumpsum today', 0, 50000000, 10000, 200000), money('p', 'Monthly SIP', 500, 500000, 500, 10000), R, Y, money('t', 'Your goal (optional)', 0, 100000000, 50000, 0)],
      run: function (v) {
        var i = v.rate / 1200, bal = v.a, inv = v.a, rows = [{ y: 0, inv: inv, val: bal }];
        for (var m = 1; m <= v.years * 12; m++) { bal = bal * (1 + i) + v.p * (1 + i); inv += v.p; if (m % 12 === 0) rows.push({ y: m / 12, inv: inv, val: bal }); }
        var e = rows[rows.length - 1];
        return { target: v.t, big: e.val, bigLabel: 'Estimated value', rows: [['Amount invested', e.inv, 'inv'], ['Estimated gains', e.val - e.inv, 'gain']], series: rows,
          words: 'A ' + short(v.a) + ' lumpsum plus ' + short(v.p) + ' a month can grow to about ' + short(e.val) + '.' };
      } },
    { id: 'goal', group: 'goals', name: 'Goal planner', blurb: 'How much to invest for a goal like education, a home or a wedding.',
      inputs: [money('g', 'Goal amount (today’s cost)', 100000, 100000000, 50000, 2500000), { key: 'years', label: 'Years to goal', min: 1, max: 40, step: 1, def: 12, unit: 'yr' },
        { key: 'inf', label: 'Inflation (p.a.)', min: 0, max: 12, step: 0.5, def: 6, unit: '%' }, R],
      run: function (v) {
        var fut = v.g * Math.pow(1 + v.inf / 100, v.years), sip = sipNeeded(fut, v.rate, v.years * 12), lump = fut / Math.pow(1 + v.rate / 100, v.years);
        var rows = sipPath(sip, v.rate, v.years);
        return { big: sip, bigLabel: 'Monthly SIP needed', rows: [['Goal cost after inflation', fut], ['Or a lumpsum today of', lump], ['You invest in total', rows[rows.length - 1].inv, 'inv'], ['Gains do the rest', fut - rows[rows.length - 1].inv, 'gain']], series: rows,
          words: 'Today’s ' + short(v.g) + ' will cost about ' + short(fut) + ' in ' + v.years + ' years at ' + v.inf + '% inflation.' };
      } },
    { id: 'retire', group: 'goals', name: 'Retirement', blurb: 'The corpus you need and the SIP that gets you there.',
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
    { id: 'child', group: 'goals', name: 'Child’s future', blurb: 'Plan for your child’s higher education or wedding.',
      inputs: [{ key: 'kind', label: 'Planning for', options: [['edu', 'Higher education'], ['wed', 'Wedding']], def: 'edu' },
        { key: 'age', label: 'Child’s age today', min: 0, max: 20, step: 1, def: 5, unit: 'age' }, { key: 'at', label: 'Needed at age', min: 15, max: 35, step: 1, def: 18, unit: 'age' },
        money('g', 'Cost today', 100000, 50000000, 50000, 2500000), { key: 'inf', label: 'Cost inflation (p.a.)', min: 0, max: 15, step: 0.5, def: 10, unit: '%' },
        money('have', 'Already saved for it', 0, 20000000, 10000, 0), R],
      check: function (v) { if (v.at <= v.age) return '“Needed at age” must be more than the child’s age today.'; },
      run: function (v) {
        var yrs = v.at - v.age, fut = v.g * Math.pow(1 + v.inf / 100, yrs), grown = lumpFV(v.have, v.rate, yrs);
        var sip = Math.max(0, sipNeeded(fut - grown, v.rate, yrs * 12)), rows = sipPath(sip, v.rate, yrs, 0, v.have), e = rows[rows.length - 1];
        rows.forEach(function (r) { r.y = v.age + r.y; });
        var what = v.kind === 'wed' ? 'wedding' : 'higher education';
        return { big: sip, bigLabel: 'Monthly SIP needed', series: rows, xAge: true, target: fut,
          rows: [['Cost at age ' + v.at, fut]].concat(v.have ? [['Your savings will grow to', grown]] : []).concat([['You invest in total', e.inv, 'inv'], ['Gains do the rest', Math.max(0, fut - e.inv), 'gain']]),
          words: sip ? 'Today’s ' + short(v.g) + ' for ' + what + ' will cost about ' + short(fut) + ' in ' + yrs + ' years.' : 'Your current savings are on track to cover the full cost.' };
      } },
    { id: 'emergency', group: 'goals', name: 'Emergency fund', blurb: 'Build a safety net for job loss, illness or urgent needs.',
      inputs: [money('exp', 'Monthly expenses incl. EMIs', 5000, 1000000, 1000, 50000), { key: 'm', label: 'Months to cover', min: 3, max: 12, step: 1, def: 6, unit: 'mo' },
        money('have', 'Already set aside', 0, 10000000, 5000, 50000), { key: 'build', label: 'Build it in', min: 1, max: 36, step: 1, def: 12, unit: 'mo' },
        { key: 'rate', label: 'Liquid fund return (p.a.)', min: 3, max: 9, step: 0.5, def: 6.5, unit: '%' }],
      run: function (v) {
        var target = v.exp * v.m, i = v.rate / 1200, gap = Math.max(0, target - v.have * Math.pow(1 + i, v.build));
        var sip = gap ? gap / (((Math.pow(1 + i, v.build) - 1) / i) * (1 + i)) : 0, bal = v.have, inv = v.have, rows = [{ y: 0, inv: inv, val: bal }];
        for (var k = 1; k <= v.build; k++) { bal = (bal + sip) * (1 + i); inv += sip; rows.push({ y: k, inv: inv, val: bal }); }
        return { big: target, bigLabel: 'Emergency fund to keep', series: rows, xUnit: 'm', target: target,
          rows: [['Monthly saving needed', sip], ['Already set aside', v.have, 'inv'], ['Still to build', Math.max(0, target - v.have)]],
          words: sip ? 'Save about ' + short(sip) + ' a month in a liquid fund for ' + v.build + ' months to cover ' + v.m + ' months of expenses.' : 'You already have enough set aside. Keep it in a liquid fund.' };
      } },
    { id: 'timegoal', group: 'goals', name: 'Time to goal', blurb: 'How many years your SIP takes to reach a target.',
      inputs: [money('t', 'Target amount', 100000, 500000000, 50000, 10000000), money('p', 'Monthly SIP', 500, 1000000, 500, 25000), money('have', 'Already invested', 0, 100000000, 10000, 0), R],
      run: function (v) {
        var i = v.rate / 1200, bal = v.have, inv = v.have, rows = [{ y: 0, inv: inv, val: bal }], m = 0;
        while (bal < v.t && m < 600) { bal = (bal + v.p) * (1 + i); inv += v.p; m++; if (m % 12 === 0) rows.push({ y: m / 12, inv: inv, val: bal }); }
        if (m % 12) rows.push({ y: Math.ceil(m / 12), inv: inv, val: bal });
        var reached = bal >= v.t, yrs = Math.floor(m / 12), mo = m % 12;
        return { big: null, bigText: reached ? (yrs ? yrs + ' yrs' : '') + (mo ? ' ' + mo + ' mo' : '') : '50+ yrs', bigLabel: 'Time to reach ' + short(v.t), series: rows, target: v.t,
          rows: [['You invest in total', inv, 'inv'], ['Gains', Math.max(0, bal - inv), 'gain'], ['Value at that time', bal]],
          words: reached ? 'Investing ' + short(v.p) + ' a month, you reach ' + short(v.t) + ' in about ' + (m / 12).toFixed(1) + ' years.' : 'At this SIP the goal takes more than 50 years. Try a higher SIP or a step-up SIP.', warn: !reached };
      } },
    { id: 'elss', group: 'tax', name: 'ELSS tax saving', blurb: 'Tax you save under Section 80C, and what the investment can grow to.',
      inputs: [money('a', 'Yearly investment in ELSS', 500, 150000, 500, 150000), { key: 'slab', label: 'Your income tax slab', options: [[5, '5%'], [20, '20%'], [30, '30%']], def: 30 },
        { key: 'rate', label: 'Expected return (p.a.)', min: 1, max: 20, step: 0.5, def: 12, unit: '%' }, { key: 'years', label: 'Invest every year for', min: 3, max: 30, step: 1, def: 10, unit: 'yr' }],
      run: function (v) {
        var save = v.a * v.slab / 100 * 1.04, rows = [{ y: 0, inv: 0, val: 0 }], bal = 0, inv = 0;
        for (var y = 1; y <= v.years; y++) { bal = (bal + v.a) * (1 + v.rate / 100); inv += v.a; rows.push({ y: y, inv: inv, val: bal }); }
        var e = rows[rows.length - 1];
        return { big: save, bigLabel: 'Tax saved every year', series: rows,
          rows: [['Tax saved over ' + v.years + ' years', save * v.years], ['Amount invested', e.inv, 'inv'], ['Estimated gains', e.val - e.inv, 'gain'], ['Estimated value', e.val]],
          words: 'Only in the old tax regime. Each instalment is locked in for 3 years. The ₹1.5 lakh limit under Section 80C is shared with PPF, EPF, insurance and others.' };
      } },
    { id: 'capgain', group: 'tax', name: 'Capital gains tax', blurb: 'Tax when you redeem mutual fund units, as per current income tax rules.',
      inputs: [{ key: 'kind', label: 'Type of fund', options: [['eq', 'Equity'], ['debt', 'Debt'], ['hy', 'Hybrid / FoF / gold fund'], ['etf', 'Gold / silver / intl ETF']], def: 'eq' },
        { key: 'when', label: 'When did you buy the debt fund units?', options: [['new', 'On or after 1 Apr 2023'], ['old', 'Before 1 Apr 2023']], def: 'new', show: function (v) { return v.kind === 'debt'; } },
        money('inv', 'Amount you invested', 1000, 100000000, 1000, 500000), money('cur', 'Value when you redeem', 1000, 200000000, 1000, 800000),
        { key: 'hold', label: 'Held for', min: 1, max: 120, step: 1, def: 18, unit: 'mo' },
        { key: 'slab', label: 'Your income tax slab', options: [[0, '0%'], [5, '5%'], [10, '10%'], [15, '15%'], [20, '20%'], [25, '25%'], [30, '30%']], def: 30,
          show: function (v) { return v.kind !== 'eq'; } },
        money('used', 'Equity LTCG already booked this year', 0, 125000, 5000, 0, function (v) { return v.kind === 'eq'; })],
      run: function (v) {
        var gain = v.cur - v.inv, kind, rate, taxable = Math.max(0, gain), note, rule;
        if (v.kind === 'eq') {
          rule = 'Equity-oriented fund (65% or more in Indian equity, incl. ELSS, index funds, equity ETFs and arbitrage funds)';
          if (v.hold > 12) { kind = 'Long-term (Sec 112A)'; rate = 12.5; taxable = Math.max(0, gain - Math.max(0, 125000 - v.used)); note = 'Held over 12 months: gains up to ₹1.25 lakh a year (all equity gains together) are tax-free, the rest is taxed at 12.5%. Units bought before 1 Feb 2018 get grandfathering on gains till that date.'; }
          else { kind = 'Short-term (Sec 111A)'; rate = 20; note = 'Held 12 months or less: taxed at 20%.'; }
        } else if (v.kind === 'debt') {
          rule = 'Debt fund (more than 65% in debt and money market)';
          if (v.when === 'new') { kind = 'Short-term, at slab (Sec 50AA)'; rate = v.slab; note = 'Debt fund units bought on or after 1 April 2023 are always treated as short-term and taxed at your slab rate, however long you hold them. No indexation.'; }
          else if (v.hold > 24) { kind = 'Long-term'; rate = 12.5; note = 'Bought before 1 April 2023 and held over 24 months: taxed at 12.5% without indexation.'; }
          else { kind = 'Short-term, at slab'; rate = v.slab; note = 'Held 24 months or less: taxed at your slab rate.'; }
        } else if (v.kind === 'hy') {
          rule = 'Hybrid fund with 35% to 65% equity, gold / silver fund of funds, international fund of funds';
          if (v.hold > 24) { kind = 'Long-term'; rate = 12.5; note = 'Held over 24 months: taxed at 12.5% without indexation. The ₹1.25 lakh exemption does not apply.'; }
          else { kind = 'Short-term, at slab'; rate = v.slab; note = 'Held 24 months or less: taxed at your slab rate.'; }
        } else {
          rule = 'Listed gold, silver or international ETF';
          if (v.hold > 12) { kind = 'Long-term'; rate = 12.5; note = 'Listed ETF held over 12 months: taxed at 12.5% without indexation. The ₹1.25 lakh exemption does not apply.'; }
          else { kind = 'Short-term, at slab'; rate = v.slab; note = 'Held 12 months or less: taxed at your slab rate.'; }
        }
        var tax = gain > 0 ? taxable * rate / 100 * 1.04 : 0;
        return { big: tax, bigLabel: 'Estimated tax (incl. 4% cess)', split: gain > 0 ? [['Amount invested', v.inv, 'inv'], ['Gain after tax', gain - tax, 'gain'], ['Tax', tax, 'warm']] : null,
          rows: [['Total gain', gain, gain >= 0 ? 'gain' : null], ['Type of gain', null, null, gain > 0 ? kind : 'Loss, no tax'], ['Taxable gain', gain > 0 ? taxable : 0], ['Tax rate', null, null, gain > 0 ? rate + '% + 4% cess' : '–'], ['In hand after tax', v.cur - tax]],
          words: gain > 0 ? note : 'There is no tax on a loss. A short-term loss can be set off against short- or long-term gains; a long-term loss only against long-term gains, and both can be carried forward for 8 years.',
          foot: 'Rule used: ' + rule + '. Surcharge (up to 15% on these gains for income above ₹50 lakh) is not included. The section 87A rebate does not apply to gains taxed at 20% or 12.5%. SIP instalments are each treated as a separate purchase (first in, first out). This is a guide only; please confirm with your tax advisor.' };
      } },
    { id: 'exitload', group: 'tax', name: 'Exit load', blurb: 'The charge for redeeming before the exit load period ends.',
      inputs: [{ key: 'mode', label: 'How did you invest?', options: [['lump', 'Lumpsum'], ['sip', 'SIP']], def: 'sip' },
        money('val', 'Value you want to redeem', 1000, 100000000, 1000, 300000, function (v) { return v.mode === 'lump'; }),
        { key: 'held', label: 'Held for', min: 0, max: 60, step: 1, def: 8, unit: 'mo', show: function (v) { return v.mode === 'lump'; } },
        money('p', 'Monthly SIP', 500, 1000000, 500, 10000, function (v) { return v.mode === 'sip'; }),
        { key: 'n', label: 'SIP running for', min: 1, max: 120, step: 1, def: 18, unit: 'mo', show: function (v) { return v.mode === 'sip'; } },
        { key: 'rate', label: 'Expected return (p.a.)', min: 0, max: 20, step: 0.5, def: 12, unit: '%', show: function (v) { return v.mode === 'sip'; } },
        { key: 'load', label: 'Exit load', min: 0.1, max: 3, step: 0.05, def: 1, unit: '%' },
        { key: 'per', label: 'Exit load applies if redeemed within', min: 1, max: 36, step: 1, def: 12, unit: 'mo' }],
      run: function (v) {
        var total, inLoad, wait, n = 0;
        if (v.mode === 'lump') { total = v.val; inLoad = v.held < v.per ? v.val : 0; wait = Math.max(0, v.per - v.held); n = inLoad ? 1 : 0; }
        else {
          var i = v.rate / 1200; total = 0; inLoad = 0;
          for (var k = 0; k < v.n; k++) {                    // k = months since this instalment was invested
            var val = v.p * Math.pow(1 + i, k); total += val;
            if (k < v.per) { inLoad += val; n++; }
          }
          wait = 0;
        }
        var load = inLoad * v.load / 100;
        var words = !load ? 'No exit load: everything has been invested for longer than ' + v.per + ' months.' :
          v.mode === 'lump' ? 'Wait about ' + wait + ' more month' + (wait === 1 ? '' : 's') + ' to redeem without exit load.' :
          n + ' of your ' + v.n + ' SIP instalments are less than ' + v.per + ' months old. Each instalment has its own exit load period, and units are redeemed oldest first. Redeeming only the older units avoids the load.';
        return { big: load, bigLabel: 'Exit load you pay', split: [['You receive', total - load, 'inv'], ['Exit load', load, 'warm']],
          rows: [['Value redeemed', total], ['Value still in exit load period', inLoad], ['Exit load', load, 'warm'], ['You receive (before tax)', total - load, 'inv']],
          words: words,
          foot: 'Exit load is a percentage of the redemption value, for units redeemed within the period in the scheme document. It is deducted from what you receive and is not a tax. Liquid funds use a small graded load for the first 6 days instead. Check your scheme’s current exit load in its factsheet.' };
      } },
    { id: 'emi', group: 'protect', name: 'Loan EMI', blurb: 'Your EMI for a home, car or personal loan, and the interest you pay.',
      inputs: [money('l', 'Loan amount', 50000, 100000000, 50000, 5000000), { key: 'rate', label: 'Interest rate (p.a.)', min: 5, max: 24, step: 0.05, def: 8.5, unit: '%' },
        { key: 'years', label: 'Loan tenure', min: 1, max: 30, step: 1, def: 20, unit: 'yr' }, money('pre', 'Extra payment every year (optional)', 0, 5000000, 10000, 0)],
      run: function (v) {
        var i = v.rate / 1200, n = v.years * 12, emi = i ? v.l * i * Math.pow(1 + i, n) / (Math.pow(1 + i, n) - 1) : v.l / n;
        var bal = v.l, paid = 0, prin = 0, rows = [{ y: 0, inv: 0, val: 0 }], m = 0;
        while (bal > 0.5 && m < n) {
          m++; var int = bal * i, p = Math.min(emi - int, bal); bal -= p; prin += p; paid += p + int;
          if (m % 12 === 0 && v.pre && bal > 0) { var x = Math.min(v.pre, bal); bal -= x; prin += x; paid += x; }
          if (m % 12 === 0 || bal <= 0.5) rows.push({ y: +(m / 12).toFixed(2), inv: prin, val: paid });
        }
        var base = emi * n, saved = base - paid;
        var out = { big: emi, bigLabel: 'Monthly EMI', series: rows, chartTitle: 'How you repay the loan', invName: 'Principal repaid', gainName: 'Interest paid', gainTone: 'warm', valName: 'Total paid',
          rows: [['Loan amount', v.l, 'inv'], ['Total interest', paid - v.l, 'warm'], ['Total you pay', paid]],
          words: 'You pay about ' + short(paid - v.l) + ' as interest, ' + (((paid - v.l) / v.l) * 100).toFixed(0) + '% of the loan.' };
        if (v.pre) { out.rows.push(['Interest saved by extra payments', saved, 'gain']); out.words = 'Paying ' + short(v.pre) + ' extra each year clears the loan in about ' + (m / 12).toFixed(1) + ' years instead of ' + v.years + ', saving ' + short(saved) + ' interest.'; }
        return out;
      } },
    { id: 'life', group: 'protect', name: 'Life cover', blurb: 'How much term insurance your family needs if you are not around.',
      inputs: [money('exp', 'Family’s monthly expenses', 5000, 1000000, 5000, 50000), { key: 'yrs', label: 'Support the family for', min: 5, max: 40, step: 1, def: 25, unit: 'yr' },
        money('loans', 'Loans outstanding', 0, 100000000, 50000, 2000000), money('goals', 'Future goals (education, wedding)', 0, 100000000, 100000, 3000000),
        money('have', 'Savings and investments', 0, 100000000, 50000, 1000000), money('cover', 'Life cover you already have', 0, 200000000, 500000, 5000000),
        { key: 'inf', label: 'Inflation (p.a.)', min: 0, max: 12, step: 0.5, def: 6, unit: '%' }, { key: 'rate', label: 'Return on the money (p.a.)', min: 3, max: 12, step: 0.5, def: 7, unit: '%' }],
      run: function (v) {
        var g = v.inf / 100, r = v.rate / 100, yearly = v.exp * 12, pv = 0;
        for (var y = 0; y < v.yrs; y++) pv += yearly * Math.pow(1 + g, y) / Math.pow(1 + r, y);
        var need = pv + v.loans + v.goals, gap = Math.max(0, need - v.have - v.cover);
        return { big: gap, bigLabel: gap > 0 ? 'More life cover needed' : 'Your cover looks enough', bigTone: gap > 0 ? 'neg' : null,
          split: [['Family expenses', pv, 'inv'], ['Loans', v.loans, 'warm'], ['Goals', v.goals, 'gain']].filter(function (x) { return x[1] > 0; }),
          rows: [['Total need', need], ['Already covered (savings + cover)', v.have + v.cover, 'gain'], ['Gap', gap, gap > 0 ? 'warm' : null]],
          words: (gap > 0 ? 'Consider about ' + short(Math.ceil(gap / 2500000) * 2500000) + ' more term cover. A pure term plan is the cheapest way to get it.' : 'Your savings and cover meet the estimated need. Review it when your income, loans or family change.') + ' This is an estimate, not insurance advice.' };
      } },
    { id: 'xirr', group: 'check', name: 'SIP returns (XIRR)', blurb: 'The yearly return your SIP has actually earned.',
      inputs: [money('p', 'Monthly SIP', 500, 1000000, 500, 10000), { key: 'n', label: 'SIP running for', min: 3, max: 360, step: 1, def: 60, unit: 'mo' }, money('cur', 'Current value', 1000, 500000000, 1000, 850000)],
      run: function (v) {
        var inv = v.p * v.n, lo = -0.99 / 12, hi = 0.1, f = function (i) { return (i ? v.p * ((Math.pow(1 + i, v.n) - 1) / i) * (1 + i) : v.p * v.n) - v.cur; };
        for (var k = 0; k < 200; k++) { var mid = (lo + hi) / 2; if (f(mid) > 0) hi = mid; else lo = mid; }
        var i = (lo + hi) / 2, xirr = (Math.pow(1 + i, 12) - 1) * 100, rows = [{ y: 0, inv: 0, val: 0 }], bal = 0, put = 0;
        for (var m = 1; m <= v.n; m++) { bal = (bal + v.p) * (1 + i); put += v.p; if (m % 12 === 0 || m === v.n) rows.push({ y: +(m / 12).toFixed(2), inv: put, val: bal }); }
        return { big: null, bigText: pct(xirr, 2), bigLabel: 'XIRR (yearly return)', bigTone: xirr < 0 ? 'neg' : null, series: rows,
          rows: [['Amount invested', inv, 'inv'], [v.cur >= inv ? 'Gain' : 'Loss', v.cur - inv, v.cur >= inv ? 'gain' : null], ['Absolute return', null, null, pct((v.cur / inv - 1) * 100)]],
          words: 'Assumes the same SIP amount on the same date every month. For the exact XIRR, use the dates in your account statement.' };
      } },
    { id: 'swp', group: 'income', name: 'SWP', blurb: 'A monthly income from your investments, and how long it lasts.',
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
    { id: 'stp', group: 'income', name: 'STP', blurb: 'Park a lumpsum in a liquid fund and move it into equity every month.',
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
    { id: 'delay', group: 'check', name: 'Cost of delay', blurb: 'What waiting before you start a SIP really costs.',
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
    { id: 'inflation', group: 'check', name: 'Inflation', blurb: 'What today’s expenses will cost in the future.',
      inputs: [money('c', 'Cost today', 1000, 100000000, 1000, 100000), { key: 'inf', label: 'Inflation (p.a.)', min: 1, max: 15, step: 0.5, def: 6, unit: '%' }, Y],
      run: function (v) {
        var rows = []; for (var y = 0; y <= v.years; y++) rows.push({ y: y, inv: v.c, val: v.c * Math.pow(1 + v.inf / 100, y) });
        var e = rows[rows.length - 1];
        return { big: e.val, bigLabel: 'Cost after ' + v.years + ' years', series: rows, invName: 'Cost today', gainName: 'Rise due to inflation', gainTone: 'warm',
          rows: [['Cost today', v.c, 'inv'], ['Rise due to inflation', e.val - v.c, 'warm'], ['Value of ₹1 lakh then, in today’s money', 1e5 / Math.pow(1 + v.inf / 100, v.years)]],
          words: 'At ' + v.inf + '% inflation, prices roughly double every ' + (72 / v.inf).toFixed(0) + ' years.' };
      } },
    { id: 'cagr', group: 'check', name: 'CAGR', blurb: 'The yearly growth rate between a start and an end value.',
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
  var list = $('#calcList'), form = $('#calcForm'), cur = null, vals = {}, showers = [];
  var GROUPS = [['grow', 'Grow wealth'], ['goals', 'Plan for goals'], ['income', 'Income & transfers'], ['tax', 'Tax & charges'], ['check', 'Check & compare'], ['protect', 'Loans & protection']];
  CALCS.sort(function (a, b) { return GROUPS.map(function (g) { return g[0]; }).indexOf(a.group) - GROUPS.map(function (g) { return g[0]; }).indexOf(b.group); });
  var pick = $('#calcPick'), og = null;
  var lastGroup = null;
  CALCS.forEach(function (c) {
    if (c.group !== lastGroup) { og = document.createElement('optgroup'); og.label = GROUPS.filter(function (g) { return g[0] === c.group; })[0][1]; pick.appendChild(og); }
    og.appendChild(Object.assign(document.createElement('option'), { value: c.id, textContent: c.name }));
    if (c.group !== lastGroup) { lastGroup = c.group; var gl = document.createElement('p'); gl.className = 'cl-group'; gl.textContent = GROUPS.filter(function (g) { return g[0] === c.group; })[0][1]; list.appendChild(gl); }
    var b = document.createElement('button'); b.type = 'button'; b.className = 'cl-item'; b.setAttribute('role', 'tab'); b.id = 'tab-' + c.id;
    b.innerHTML = '<b></b><span></span>'; b.querySelector('b').textContent = c.name; b.querySelector('span').textContent = c.blurb;
    b.addEventListener('click', function () { open(c.id, true); });
    list.appendChild(b);
  });

  function fit(n) { n.style.width = Math.max(3, n.value.length + 0.6) + 'ch'; }
  function fmtIn(inp, v) {
    if (inp.unit === '₹') return Math.round(v).toLocaleString('en-IN');
    return String(v);
  }
  function suffix(inp) { return inp.unit === '%' ? '%' : inp.unit === 'yr' ? 'yrs' : inp.unit === 'age' ? 'yrs' : inp.unit === 'mo' ? 'mo' : ''; }

  function open(id, fromClick) {
    var c = CALCS.filter(function (x) { return x.id === id; })[0] || CALCS[0];
    cur = c; vals[c.id] = vals[c.id] || {};
    Array.prototype.forEach.call(list.querySelectorAll('.cl-item'), function (b) { var on = b.id === 'tab-' + c.id; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
    pick.value = c.id;
    $('#calcTitle').textContent = c.name + ' calculator';
    $('#calcBlurb').textContent = c.blurb;
    form.innerHTML = ''; showers = [];
    c.inputs.forEach(function (inp) {
      var v = vals[c.id][inp.key] != null ? vals[c.id][inp.key] : inp.def; vals[c.id][inp.key] = v;
      var f = document.createElement('div'); f.className = 'field'; if (inp.show) { f.dataset.show = inp.key; showers.push([f, inp.show]); }
      if (inp.options) {
        f.classList.add('field-opts');
        var ol = document.createElement('p'); ol.className = 'opt-label'; ol.id = 'lbl-' + inp.key; ol.textContent = inp.label; f.appendChild(ol);
        var grp = document.createElement('div'); grp.className = 'opts'; grp.setAttribute('role', 'radiogroup'); grp.setAttribute('aria-labelledby', 'lbl-' + inp.key);
        inp.options.forEach(function (o) {
          var ob = document.createElement('button'); ob.type = 'button'; ob.className = 'opt' + (o[0] === v ? ' on' : ''); ob.textContent = o[1];
          ob.setAttribute('role', 'radio'); ob.setAttribute('aria-checked', String(o[0] === v)); ob.id = 'opt-' + inp.key + '-' + o[0];
          ob.addEventListener('click', function () {
            vals[c.id][inp.key] = o[0];
            Array.prototype.forEach.call(grp.children, function (x) { var on = x === ob; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); });
            calc();
          });
          grp.appendChild(ob);
        });
        f.appendChild(grp); form.appendChild(f); return;
      }
      var top = document.createElement('div'); top.className = 'field-top';
      var lab = document.createElement('label'); lab.htmlFor = 'in-' + inp.key; lab.textContent = inp.label;
      var box = document.createElement('span'); box.className = 'num-in';
      if (inp.unit === '₹') box.appendChild(Object.assign(document.createElement('i'), { textContent: '₹' }));
      var num = document.createElement('input'); num.type = 'text'; num.inputMode = 'decimal'; num.id = 'in-' + inp.key; num.value = fmtIn(inp, v); num.setAttribute('aria-label', inp.label);
      box.appendChild(num); fit(num); num.addEventListener('input', function () { fit(num); });
      if (suffix(inp)) box.appendChild(Object.assign(document.createElement('i'), { textContent: suffix(inp) }));
      top.appendChild(lab); top.appendChild(box);
      var rng = document.createElement('input'); rng.type = 'range'; rng.min = inp.min; rng.max = inp.max; rng.step = inp.step; rng.value = Math.min(inp.max, Math.max(inp.min, v));
      rng.setAttribute('aria-label', inp.label);
      rng.addEventListener('input', function () { vals[c.id][inp.key] = +rng.value; num.value = fmtIn(inp, +rng.value); fit(num); paint(rng); calc(); });
      num.addEventListener('change', function () {
        var n = parseFloat(num.value.replace(/[^\d.]/g, ''));
        if (!isFinite(n)) n = vals[c.id][inp.key];
        n = Math.min(inp.max * (inp.unit === '₹' ? 10 : 1), Math.max(inp.min, n));
        vals[c.id][inp.key] = n; num.value = fmtIn(inp, n); fit(num); rng.value = Math.min(inp.max, n); paint(rng); calc();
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
  pick.addEventListener('change', function () { open(pick.value, true); });
  function paint(r) { var p = (r.value - r.min) / (r.max - r.min) * 100; r.style.setProperty('--p', p + '%'); }

  function calc() {
    var v = vals[cur.id], err = cur.check && cur.check(v);
    showers.forEach(function (s) { s[0].hidden = !s[1](v); });
    $('#calcErr').textContent = err || '';
    $('#calcOut').classList.toggle('dim', !!err);
    if (err) return;
    var o = cur.run(v);
    $('#resLabel2').textContent = o.bigLabel;
    var big = $('#resBig2'); big.textContent = o.bigText || short(o.big); big.className = 'res-big' + (o.bigTone === 'neg' ? ' neg' : '');
    $('#resFull').textContent = o.big != null && Math.abs(o.big) >= 1e5 ? inr(o.big) : '';
    $('#calcFoot').textContent = o.foot || '';
    var w = $('#resWords2'); w.textContent = o.words; w.classList.toggle('warn', !!o.warn);
    var rows = $('#resRows2'); rows.innerHTML = '';
    o.rows.forEach(function (r) {
      var d = document.createElement('div');
      if (r[2]) { var dot = document.createElement('i'); dot.className = 'dot2 ' + r[2]; d.appendChild(dot); }
      d.appendChild(Object.assign(document.createElement('span'), { textContent: r[0] }));
      d.appendChild(Object.assign(document.createElement('b'), { textContent: r[3] || short(r[1]) }));
      rows.appendChild(d);
    });
    if (o.target > 0 && o.series) {
      var hitAt = null; for (var q = 0; q < o.series.length; q++) if (o.series[q].val >= o.target * 0.9995) { hitAt = o.series[q].y; break; }
      var gd = document.createElement('div'); gd.className = 'goal-row ' + (hitAt !== null ? 'ok' : 'short');
      gd.appendChild(Object.assign(document.createElement('span'), { textContent: hitAt !== null ? 'Goal of ' + short(o.target) + ' reached' : 'Short of your ' + short(o.target) + ' goal by' }));
      gd.appendChild(Object.assign(document.createElement('b'), { textContent: hitAt !== null ? (o.xAge ? 'at age ' + Math.ceil(hitAt) : o.xUnit === 'm' ? 'in month ' + hitAt : hitAt === 0 ? 'already' : 'in year ' + Math.ceil(hitAt)) : short(o.target - o.series[o.series.length - 1].val) }));
      rows.appendChild(gd);
    }
    $('#cxChartWrap').hidden = !o.series && !o.split;
    var msg = 'Hi SAMRIV, I used your ' + cur.name + ' calculator. ' + o.bigLabel + ': ' + (o.bigText || short(o.big)) + '. Please help me plan this.';
    $('#calcWa').href = 'https://wa.me/918690442078?text=' + encodeURIComponent(msg);
    if (o.series) chart(o); else if (o.split) splitBar(o); else last = null;
  }

  /* ---------- one stacked bar for results that are not over time (tax) ---------- */
  function splitBar(o) {
    last = null;
    var svg = $('#calcSvg'), tot = o.split.reduce(function (s, x) { return s + Math.max(0, x[1]); }, 0), W = $('#calcChart').clientWidth || 600, H = 56;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('height', H); svg.innerHTML = '';
    var x = 0;
    o.split.forEach(function (s, k) {
      var w = Math.max(0, s[1]) / tot * W; if (w <= 0) return;
      var gap = k < o.split.length - 1 ? 2 : 0;
      el('rect', { x: x, y: 8, width: Math.max(1, w - gap), height: 36, rx: 4, class: 'b-' + s[2] }, svg);
      x += w;
    });
    $('#calcTip').hidden = true;
    var lg = $('#calcLegend'); lg.innerHTML = '';
    o.split.forEach(function (s) { var sp = document.createElement('span'); sp.innerHTML = '<i class="sw ' + s[2] + '"></i>'; sp.appendChild(document.createTextNode(s[0] + ' ' + short(s[1]))); lg.appendChild(sp); });
    $('#cxChartTitle').textContent = 'Where your money goes';
    $('#calcTable').closest('details').hidden = true;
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
    var maxV = o.target > 0 ? o.target : 0; S.forEach(function (r, k) { maxV = Math.max(maxV, r.val, r.inv, o.compare ? o.compare.vals[k] : 0); });
    $('#cxChartTitle').textContent = o.chartTitle || 'Growth of your money'; $('#calcTable').closest('details').hidden = false;
    var top = niceMax(maxV * 1.04);
    var X = function (y) { return M.l + (x1 === x0 ? 0 : (y - x0) / (x1 - x0) * iw); }, Yp = function (v) { return M.t + ih - v / top * ih; };
    // grid + y axis
    for (var g = 0; g <= 4; g++) {
      var gv = top / 4 * g, gy = Yp(gv);
      el('line', { x1: M.l, x2: W - M.r, y1: gy, y2: gy, class: g ? 'grid' : 'base' }, svg);
      var t = el('text', { x: M.l - 8, y: gy + 4, 'text-anchor': 'end', class: 'tick' }, svg); t.textContent = axis(gv);
    }
    // x ticks
    var span = x1 - x0, stepX = o.xUnit === 'm' ? (span <= 12 ? 2 : span <= 24 ? 4 : 6) : span <= 6 ? 1 : span <= 12 ? 2 : span <= 25 ? 5 : 10;
    for (var xv = Math.ceil(x0 / stepX) * stepX; xv <= x1; xv += stepX) {
      var tx = el('text', { x: X(xv), y: H - 8, 'text-anchor': 'middle', class: 'tick' }, svg); tx.textContent = o.xAge ? xv : xv + (xv === 0 ? '' : o.xUnit === 'm' ? 'm' : 'y');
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
    // goal line
    if (o.target > 0) {
      var gy2 = Yp(o.target);
      el('line', { x1: M.l, x2: W - M.r, y1: gy2, y2: gy2, class: 'goal-line' }, svg);
      var gt = el('text', { x: M.l + 6, y: gy2 - 6, class: 'goal-txt' }, svg); gt.textContent = 'Goal ' + short(o.target);
    }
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
      tip.appendChild(Object.assign(document.createElement('b'), { textContent: o.xAge ? 'Age ' + r.y : r.y === 0 ? 'Start' : o.xUnit === 'm' ? 'Month ' + r.y : 'Year ' + r.y }));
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
    [o.xAge ? 'Age' : o.xUnit === 'm' ? 'Month' : 'Year', o.invName || 'Invested', o.gainName || 'Gains', o.valName || 'Total value'].concat(o.compare ? [o.compare.name] : S[0].bal != null ? ['Balance left'] : []).forEach(function (h) { th.appendChild(Object.assign(document.createElement('th'), { textContent: h })); });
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
