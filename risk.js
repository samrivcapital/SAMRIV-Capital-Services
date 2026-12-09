/* =========================================================
   SAMRIV — Risk profile questionnaire
   ---------------------------------------------------------
   Points: 1 = most cautious ... 5 = most risk-taking.
   dim:  'cap' = risk capacity (can your finances take risk?)
         'att' = risk attitude (how you feel and act)
         'kno' = knowledge & experience
   flag: optional key used to build personalised action points.
   ========================================================= */
(function () {
  'use strict';

  var WHATSAPP = '918690442078';
  var ACCOUNT = 'https://www.fundzbazar.com/customisedlinkregistration/7C7723/2364252A74252A742523642521713D2A74252D6721266B7C';
  var STORE = 'samriv-risk-v2';

  var STEPS = [
    { title: 'About you', sub: 'Your life stage, family and work.', qs: [
      { id: 'age', dim: 'cap', q: 'What is your age?', opts: [['Under 30', 5], ['30 to 40', 4], ['41 to 50', 3], ['51 to 60', 2], ['Above 60', 1]] },
      { id: 'dep', dim: 'cap', q: 'How many people depend on your income?', opts: [['None', 5], ['1', 4], ['2 to 3', 3], ['4 or more', 2]] },
      { id: 'occ', dim: 'cap', q: 'What is your occupation?', opts: [['Salaried – government / PSU', 5], ['Salaried – private sector', 4], ['Professional (CA, doctor, lawyer…)', 4], ['Business owner', 3], ['Retired', 1], ['Student / homemaker', 2]] },
      { id: 'inc', dim: 'cap', q: 'How stable is your income?', opts: [['Very stable', 5], ['Mostly stable', 4], ['Varies month to month', 3], ['Uncertain', 2], ['No regular income', 1]] },
      { id: 'grow', dim: 'cap', q: 'How do you expect your income to change over the next 5 years?', opts: [['Grow significantly', 5], ['Grow moderately', 4], ['Stay about the same', 3], ['Likely to fall (e.g. retirement)', 1]] }
    ]},
    { title: 'Your finances', sub: 'Your savings, loans and safety net.', qs: [
      { id: 'sav', dim: 'cap', q: 'How much of your monthly income are you able to save?', opts: [['More than 30%', 5], ['20% to 30%', 4], ['10% to 20%', 3], ['Less than 10%', 2], ['Nothing at the moment', 1]] },
      { id: 'emg', dim: 'cap', flag: 'emg', q: 'How many months of expenses do you have as an emergency fund?', opts: [['More than 6 months', 5], ['3 to 6 months', 4], ['Less than 3 months', 2], ['No emergency fund', 1]] },
      { id: 'emi', dim: 'cap', flag: 'emi', q: 'What share of your monthly income goes to loan EMIs?', opts: [['No loans', 5], ['Less than 20%', 4], ['20% to 40%', 3], ['More than 40%', 1]] },
      { id: 'hi', dim: 'cap', flag: 'hi', q: 'Do you and your family have health insurance?', opts: [['Yes, adequate cover', 5], ['Yes, only through my employer', 3], ['Yes, but the cover is small', 3], ['No health insurance', 1]] },
      { id: 'life', dim: 'cap', flag: 'life', q: 'Do you have term life insurance to protect your dependents?', opts: [['Yes, adequate cover', 5], ['Yes, but probably not enough', 3], ['No term insurance', 1], ['Not needed – no dependents', 4]] }
    ]},
    { title: 'Your goal', sub: 'What this money is for and when you will need it.', qs: [
      { id: 'obj', dim: 'att', q: 'What is the main objective of this investment?', opts: [['Protect my capital', 1], ['Earn a regular income', 2], ['Balance growth and stability', 3], ['Grow wealth over the long term', 4], ['Maximise growth, even with big swings', 5]] },
      { id: 'hor', dim: 'cap', flag: 'hor', q: 'When will you need most of this money?', opts: [['Within 1 year', 1], ['1 to 3 years', 2], ['3 to 5 years', 3], ['5 to 10 years', 4], ['More than 10 years', 5]] },
      { id: 'por', dim: 'cap', q: 'What part of your total savings are you planning to invest?', opts: [['Less than 25%', 5], ['25% to 50%', 4], ['50% to 75%', 2], ['More than 75%', 1]] },
      { id: 'early', dim: 'cap', flag: 'early', q: 'How likely is it that you will need to withdraw this money early?', opts: [['Very likely', 1], ['Possible', 2], ['Unlikely', 4], ['Not at all', 5]] },
      { id: 'ret', dim: 'att', flag: 'ret', q: 'What yearly return do you expect over the long term?', opts: [['6% to 8%', 2], ['8% to 10%', 3], ['10% to 12%', 4], ['12% to 15%', 5], ['More than 15% every year', 3]] }
    ]},
    { title: 'Knowledge & experience', sub: 'What you know and what you have invested in before.', qs: [
      { id: 'exp', dim: 'kno', q: 'How long have you been investing in market-linked products (mutual funds, shares)?', opts: [['Never', 1], ['Less than 2 years', 2], ['2 to 5 years', 3], ['5 to 10 years', 4], ['More than 10 years', 5]] },
      { id: 'und', dim: 'kno', flag: 'und', q: 'How well do you understand how mutual funds work?', opts: [['Not at all', 1], ['The basics', 3], ['Quite well', 4], ['Very well', 5]] },
      { id: 'quiz', dim: 'kno', flag: 'quiz', q: 'Quick check: which of these usually carries the highest risk?', opts: [['Liquid fund', 1], ['Short duration debt fund', 1], ['Large cap fund', 2], ['Small cap fund', 5], ['Not sure', 1]] },
      { id: 'eq', dim: 'kno', q: 'Roughly how much of your current investments is in equity (shares or equity funds)?', opts: [['None', 1], ['Less than 25%', 2], ['25% to 50%', 3], ['50% to 75%', 4], ['More than 75%', 5]] }
    ]},
    { title: 'Your behaviour', sub: 'How you would feel, and act, when markets move.', qs: [
      { id: 'fall', dim: 'att', flag: 'fall', q: 'Your investment of ₹10 L falls to ₹8 L in a month. What would you do?', opts: [['Sell everything to stop further loss', 1], ['Sell some of it', 2], ['Hold and wait for recovery', 3], ['Invest a little more', 4], ['Invest a lot more at lower prices', 5]] },
      { id: 'port', dim: 'att', range: true, q: 'You invest ₹10 L for one year. Which range of possible outcomes would you choose?', opts: [['Portfolio A', 1, 9.8, 10.8], ['Portfolio B', 2, 9.2, 11.5], ['Portfolio C', 3, 8.5, 12.3], ['Portfolio D', 4, 7.5, 13.5], ['Portfolio E', 5, 6.5, 15]] },
      { id: 'guar', dim: 'att', q: 'For ₹1 L invested for 5 years, which would you prefer?', opts: [['A guaranteed ₹1.4 L', 1], ['Likely ₹1.55 L, worst case ₹1.3 L', 2], ['Likely ₹1.75 L, worst case ₹1.15 L', 4], ['Likely ₹2 L, worst case ₹0.9 L', 5]] },
      { id: 'past', dim: 'att', q: 'In the March 2020 market crash, what did you do?', opts: [['Sold my investments', 1], ['Stopped my SIPs', 2], ['Held on and did nothing', 3], ['Continued or added more', 5], ['I was not investing then', 3]] },
      { id: 'feel', dim: 'att', q: 'When your portfolio is down 15%, how do you feel?', opts: [['I lose sleep over it', 1], ['Worried, I check it often', 2], ['Uneasy, but I stay calm', 3], ['Fine, it is part of investing', 4], ['I see it as a chance to buy more', 5]] },
      { id: 'stmt', dim: 'att', q: '“I am comfortable with short-term losses for the chance of higher long-term returns.”', opts: [['Strongly disagree', 1], ['Disagree', 2], ['Not sure', 3], ['Agree', 4], ['Strongly agree', 5]] }
    ]}
  ];

  var PROFILES = [
    { name: 'Conservative', mix: [15, 75, 10], swing: 'Small dips are possible in a bad market year.',
      desc: 'You value safety of capital over high returns. Your plan should focus on stability, with only a small part in equity.',
      cats: ['Liquid & overnight funds', 'Short duration debt funds', 'Banking & PSU debt funds', 'Conservative hybrid funds'] },
    { name: 'Moderately Conservative', mix: [30, 60, 10], swing: 'Mild falls are possible in a bad market year.',
      desc: 'You want steady growth with limited ups and downs. Debt forms the core, with a measured share of equity for growth.',
      cats: ['Short duration & corporate bond funds', 'Conservative hybrid funds', 'Equity savings funds', 'Large cap index funds (small share)'] },
    { name: 'Moderate', mix: [50, 40, 10], swing: 'Noticeable falls are possible in a bad market year.',
      desc: 'You seek a balance of growth and stability, and can handle some short-term swings for better long-term returns.',
      cats: ['Balanced advantage funds', 'Multi-asset allocation funds', 'Large cap & index funds', 'Short duration debt funds'] },
    { name: 'Moderately Aggressive', mix: [65, 25, 10], swing: 'Sharp falls are possible in a bad market year.',
      desc: 'You focus on long-term wealth creation and are comfortable with market ups and downs along the way.',
      cats: ['Flexi cap funds', 'Large & mid cap funds', 'Aggressive hybrid funds', 'ELSS (tax saving) funds'] },
    { name: 'Aggressive', mix: [80, 15, 5], swing: 'Very sharp falls are possible in a bad market year.',
      desc: 'You aim for maximum long-term growth and can stay invested through sharp falls. Equity forms the large majority of your plan.',
      cats: ['Flexi cap funds', 'Mid cap funds', 'Small cap funds (limited share)', 'ELSS & index funds'] }
  ];
  var MIX_LABELS = ['Equity', 'Debt', 'Gold'];
  var MIX_COLORS = ['var(--gold)', 'var(--rp-debt)', 'var(--rp-goldmetal)'];

  /* Personalised action points: [flag, test(optionIndex), level, title, text] */
  var ACTIONS = [
    ['emg', function (i) { return i >= 2; }, 'high', 'Build your emergency fund first', 'Keep 6 months of expenses in a liquid fund or savings before investing for growth.'],
    ['hi', function (i) { return i === 3; }, 'high', 'Get health insurance', 'One hospital bill can force you to break your investments. A family floater policy protects your plan.'],
    ['hi', function (i) { return i === 1 || i === 2; }, 'mid', 'Review your health cover', 'Employer cover ends when you change jobs, and small covers run out fast. Consider a personal policy or top-up.'],
    ['life', function (i) { return i === 2; }, 'high', 'Protect your family with term insurance', 'If others depend on your income, a term plan should come before long-term investing.'],
    ['life', function (i) { return i === 1; }, 'mid', 'Check your life cover', 'A common thumb rule is cover of 10 to 15 times your yearly income.'],
    ['emi', function (i) { return i === 3; }, 'high', 'High EMIs limit your risk capacity', 'Consider prepaying high-interest loans, such as credit cards or personal loans, before taking more market risk.'],
    ['hor', function (i) { return i <= 1; }, 'high', 'Short time horizon', 'Money needed within 3 years is best kept in debt or liquid funds, not equity.'],
    ['early', function (i) { return i <= 1; }, 'mid', 'You may need this money early', 'Keep part of it in liquid or short-term debt funds so you are not forced to sell equity in a falling market.'],
    ['ret', function (i) { return i === 4; }, 'mid', 'Keep return expectations realistic', 'Equity returns are uneven and no fund earns a high return every year. Plan with conservative assumptions.'],
    ['quiz', function (i) { return i !== 3; }, 'info', 'Know your fund types', 'Small cap funds usually carry the highest risk of these. Our Knowledge Centre explains each fund type simply.'],
    ['und', function (i) { return i <= 1; }, 'info', 'Learn the basics with us', 'We will explain every fund before you invest. You can also start with our Knowledge Centre.'],
    ['fall', function (i) { return i <= 1; }, 'mid', 'Market falls are normal', 'Selling in a fall locks in the loss. SIPs and the right asset mix help you stay invested.']
  ];

  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var form = $('#rpForm');
  if (!form) return;

  var ALLQ = [];
  STEPS.forEach(function (st) { st.qs.forEach(function (q) { ALLQ.push(q); }); });
  var total = ALLQ.length;

  /* ---------- Progress bar segments ---------- */
  var prog = $('#rpProg');
  STEPS.forEach(function () { prog.appendChild(document.createElement('i')); });
  var bars = $$('i', prog);

  /* ---------- Build the questions ---------- */
  var n = 0;
  STEPS.forEach(function (st, si) {
    var step = document.createElement('div');
    step.className = 'rp-step';
    step.id = 'rpStep' + si;
    step.hidden = si !== 0;
    var head = document.createElement('div');
    head.className = 'rp-step-head';
    head.innerHTML = '<h2></h2><p></p>';
    head.querySelector('h2').textContent = st.title;
    head.querySelector('p').textContent = st.sub + ' ' + st.qs.length + ' questions.';
    step.appendChild(head);

    st.qs.forEach(function (q) {
      n++;
      var fs = document.createElement('fieldset');
      fs.className = 'rp-q' + (q.range ? ' is-range' : '');
      fs.id = 'q-' + q.id;
      var lg = document.createElement('legend');
      var num = document.createElement('span'); num.className = 'rp-qn'; num.textContent = 'Q' + n;
      lg.appendChild(num);
      lg.appendChild(document.createTextNode(q.q));
      fs.appendChild(lg);
      var grid = document.createElement('div');
      grid.className = 'rp-opts';
      q.opts.forEach(function (o, oi) {
        var lab = document.createElement('label');
        lab.className = 'rp-opt';
        var inp = document.createElement('input');
        inp.type = 'radio'; inp.name = q.id; inp.value = String(oi); inp.id = q.id + '-' + oi;
        var box = document.createElement('span');
        box.className = 'rp-box';
        var t = document.createElement('b'); t.textContent = o[0];
        box.appendChild(t);
        if (q.range) {
          var lo = o[2], hi = o[3], MIN = 6, MAX = 15.5;
          var bar = document.createElement('span'); bar.className = 'rp-range';
          var fill = document.createElement('i');
          fill.style.left = ((lo - MIN) / (MAX - MIN) * 100) + '%';
          fill.style.width = ((hi - lo) / (MAX - MIN) * 100) + '%';
          var mid = document.createElement('em');
          mid.style.left = ((10 - MIN) / (MAX - MIN) * 100) + '%';
          bar.appendChild(fill); bar.appendChild(mid);
          var cap = document.createElement('small');
          cap.textContent = '₹' + lo + ' L to ₹' + hi + ' L';
          box.appendChild(bar); box.appendChild(cap);
        }
        lab.appendChild(inp); lab.appendChild(box);
        grid.appendChild(lab);
      });
      fs.appendChild(grid);
      var er = document.createElement('p'); er.className = 'rp-err'; er.textContent = 'Please choose an answer.';
      fs.appendChild(er);
      step.appendChild(fs);
    });
    form.insertBefore(step, $('.rp-actions', form));
  });

  /* ---------- Helpers ---------- */
  function pickOf(q) { var c = form.querySelector('input[name="' + q.id + '"]:checked'); return c ? +c.value : -1; }
  function answeredCount() { return ALLQ.filter(function (q) { return pickOf(q) >= 0; }).length; }

  function save(step) {
    try {
      var a = {};
      ALLQ.forEach(function (q) { var p = pickOf(q); if (p >= 0) a[q.id] = p; });
      localStorage.setItem(STORE, JSON.stringify({ a: a, s: step }));
    } catch (e) {}
  }
  function load() {
    try { return JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { return null; }
  }
  function clearSaved() { try { localStorage.removeItem(STORE); } catch (e) {} }

  /* ---------- Navigation ---------- */
  var cur = 0;
  var back = $('#rpBack'), next = $('#rpNext'), stepLbl = $('#rpStepLbl'), count = $('#rpCount');
  var wizard = $('#rpWizard'), result = $('#rpResult');

  function updateCount() {
    var d = answeredCount();
    count.textContent = d + ' of ' + total + ' answered';
  }

  function show(i) {
    cur = i;
    $$('.rp-step', form).forEach(function (s, k) { s.hidden = k !== i; });
    back.hidden = i === 0;
    next.textContent = i === STEPS.length - 1 ? 'See my risk profile' : 'Next: ' + STEPS[i + 1].title;
    stepLbl.textContent = 'Step ' + (i + 1) + ' of ' + STEPS.length + ' · ' + STEPS[i].title;
    bars.forEach(function (b, k) { b.classList.toggle('on', k <= i); });
  }

  function scrollTo(el) {
    var top = el.getBoundingClientRect().top + window.scrollY - 90;
    window.scrollTo({ top: top, behavior: 'smooth' });
  }

  form.addEventListener('change', function (e) {
    var fs = e.target.closest('.rp-q');
    if (fs) fs.classList.remove('bad');
    updateCount();
    save(cur);
  });

  next.addEventListener('click', function () {
    var missing = STEPS[cur].qs.filter(function (q) { return pickOf(q) < 0; });
    STEPS[cur].qs.forEach(function (q) { $('#q-' + q.id).classList.toggle('bad', pickOf(q) < 0); });
    if (missing.length) {
      $('#q-' + missing[0].id).scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (cur < STEPS.length - 1) { show(cur + 1); save(cur); scrollTo(wizard); }
    else { finish(); }
  });
  back.addEventListener('click', function () { if (cur > 0) { show(cur - 1); save(cur); scrollTo(wizard); } });

  /* ---------- Scoring ---------- */
  function band(pct) { return pct < 20 ? 0 : pct < 40 ? 1 : pct < 60 ? 2 : pct < 80 ? 3 : 4; }

  function score() {
    var s = { cap: [0, 0, 0], att: [0, 0, 0], kno: [0, 0, 0] };
    ALLQ.forEach(function (q) {
      var pts = q.opts.map(function (o) { return o[1]; });
      var d = s[q.dim];
      d[0] += pts[pickOf(q)];
      d[1] += Math.min.apply(null, pts);
      d[2] += Math.max.apply(null, pts);
    });
    var pct = function (d) { return Math.round((d[0] - d[1]) / (d[2] - d[1]) * 100); };
    var cap = pct(s.cap), att = pct(s.att), kno = pct(s.kno);
    var will = Math.round(att * 0.7 + kno * 0.3);
    return { cap: cap, att: att, kno: kno, will: will, capBand: band(cap), willBand: band(will) };
  }

  function horizonCap() {
    var h = pickOf(ALLQ.filter(function (q) { return q.id === 'hor'; })[0]);
    return h <= 0 ? 0 : h === 1 ? 1 : 4; // within 1 yr -> Conservative; 1-3 yrs -> max Mod. Conservative
  }

  /* ---------- Result ---------- */
  var lastMsg = '';
  function setMeter(id, v, label) {
    $('#' + id + 'V').textContent = v + '%';
    $('#' + id + 'Bar').style.setProperty('--v', v + '%');
    if (label !== undefined) $('#' + id + 'B').textContent = label;
  }

  function finish() {
    var r = score();
    var idx = Math.min(r.capBand, r.willBand);
    var hc = horizonCap();
    var horizonLimited = hc < idx;
    idx = Math.min(idx, hc);
    var P = PROFILES[idx];

    $('#rpName').textContent = P.name;
    $('#rpDesc').textContent = P.desc;
    $('#rpSwing').textContent = P.swing;
    $('#rpNeedle').style.transform = 'rotate(' + (idx * 36 + 18 - 90) + 'deg)';
    $$('.rpg').forEach(function (g, i) { g.classList.toggle('on', i === idx); });

    setMeter('rpCap', r.cap, PROFILES[r.capBand].name);
    setMeter('rpAtt', r.att);
    setMeter('rpKno', r.kno);
    $('#rpWillV').textContent = r.will + '%';
    $('#rpWillB').textContent = PROFILES[r.willBand].name;

    var notes = [];
    if (r.capBand !== r.willBand) {
      notes.push(r.capBand < r.willBand
        ? 'Your finances can take less risk than you are willing to take, so your profile follows your risk capacity.'
        : 'You are less comfortable with risk than your finances allow, so your profile follows your willingness. A plan you can stick with beats a plan you abandon.');
    }
    if (horizonLimited) notes.push('Because you need this money within 3 years, your profile is capped to protect it from market falls.');
    var note = $('#rpNote');
    note.textContent = notes.join(' ');
    note.hidden = !notes.length;

    // donut
    var C = 2 * Math.PI * 54, off = 0, html = '';
    P.mix.forEach(function (v, i) {
      var len = v / 100 * C;
      html += '<circle cx="70" cy="70" r="54" fill="none" stroke="' + MIX_COLORS[i] + '" stroke-width="18" stroke-dasharray="' + (len - 2).toFixed(2) + ' ' + (C - len + 2).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 70 70)"/>';
      off += len;
    });
    $('#rpDonut').innerHTML = html;
    $('#rpEq').textContent = P.mix[0] + '%';
    var lg = $('#rpLegend'); lg.innerHTML = '';
    P.mix.forEach(function (v, i) {
      var li = document.createElement('li');
      var dot = document.createElement('i'); dot.style.background = MIX_COLORS[i];
      li.appendChild(dot);
      li.appendChild(document.createTextNode(MIX_LABELS[i]));
      var b = document.createElement('b'); b.textContent = v + '%';
      li.appendChild(b);
      lg.appendChild(li);
    });
    var cats = $('#rpCats'); cats.innerHTML = '';
    P.cats.forEach(function (c) { var li = document.createElement('li'); li.textContent = c; cats.appendChild(li); });

    // action points
    var acts = [];
    ACTIONS.forEach(function (a) {
      var q = ALLQ.filter(function (x) { return x.flag === a[0]; })[0];
      if (q && a[1](pickOf(q))) acts.push(a);
    });
    var order = { high: 0, mid: 1, info: 2 };
    acts.sort(function (a, b) { return order[a[2]] - order[b[2]]; });
    var list = $('#rpActs'); list.innerHTML = '';
    if (!acts.length) {
      var ok = document.createElement('li'); ok.className = 'lvl-ok';
      ok.innerHTML = '<b></b><p></p>';
      ok.querySelector('b').textContent = 'Your foundation looks strong';
      ok.querySelector('p').textContent = 'You have a safety net, protection and a suitable time horizon. You are ready to invest as per your profile.';
      list.appendChild(ok);
    }
    acts.forEach(function (a) {
      var li = document.createElement('li'); li.className = 'lvl-' + a[2];
      var tag = document.createElement('span'); tag.className = 'rp-act-tag';
      tag.textContent = a[2] === 'high' ? 'Do this first' : a[2] === 'mid' ? 'Worth reviewing' : 'Good to know';
      var b = document.createElement('b'); b.textContent = a[3];
      var p = document.createElement('p'); p.textContent = a[4];
      li.appendChild(tag); li.appendChild(b); li.appendChild(p);
      list.appendChild(li);
    });

    // answer summary
    var sum = $('#rpSummary'); sum.innerHTML = '';
    var k = 0;
    STEPS.forEach(function (st) {
      var h = document.createElement('h4'); h.textContent = st.title; sum.appendChild(h);
      var dl = document.createElement('dl');
      st.qs.forEach(function (q) {
        k++;
        var row = document.createElement('div');
        var dt = document.createElement('dt'); dt.textContent = 'Q' + k + '. ' + q.q;
        var dd = document.createElement('dd'); dd.textContent = q.opts[pickOf(q)][0];
        row.appendChild(dt); row.appendChild(dd); dl.appendChild(row);
      });
      sum.appendChild(dl);
    });

    // everything the PDF report needs (risk-report.js)
    window.SAMRIV_RISK = {
      profile: P.name, desc: P.desc, swing: P.swing, index: idx, mix: P.mix, cats: P.cats,
      cap: r.cap, att: r.att, kno: r.kno, will: r.will, capBand: PROFILES[r.capBand].name, willBand: PROFILES[r.willBand].name,
      note: notes.join(' '),
      acts: acts.map(function (a) { return { level: a[2], title: a[3], text: a[4] }; }),
      firstActs: acts.filter(function (a) { return a[2] === 'high'; }).map(function (a) { return a[3]; }),
      answers: STEPS.map(function (st) { return { title: st.title, items: st.qs.map(function (q) { return { q: q.q, a: q.opts[pickOf(q)][0] }; }) }; })
    };
    var qn = 0; window.SAMRIV_RISK.answers.forEach(function (s) { s.items.forEach(function (it) { qn++; it.q = 'Q' + qn + '. ' + it.q; }); });

    var firstActs = acts.filter(function (a) { return a[2] === 'high'; }).map(function (a) { return '• ' + a[3]; });
    lastMsg = 'Hi SAMRIV, I completed the risk profile on your website.\n\nMy risk profile: ' + P.name +
      '\nRisk capacity: ' + r.cap + '%' +
      '\nRisk attitude: ' + r.att + '%' +
      '\nKnowledge & experience: ' + r.kno + '%' +
      (firstActs.length ? '\n\nAction points:\n' + firstActs.join('\n') : '') +
      '\n\nPlease help me plan my investments.';
    updateShare();

    save(cur);
    wizard.hidden = true;
    result.hidden = false;
    result.classList.remove('play'); void result.offsetWidth; result.classList.add('play');
    scrollTo(result);
  }

  var nameIn = $('#rpNameIn'), share = $('#rpShare');
  function updateShare() {
    var nm = (nameIn.value || '').trim();
    var msg = nm ? lastMsg.replace('Hi SAMRIV,', 'Hi SAMRIV, this is ' + nm + '.') : lastMsg;
    share.href = 'https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(msg);
  }
  nameIn.addEventListener('input', updateShare);
  $('#rpAccount').href = ACCOUNT;

  function restart() {
    form.reset();
    clearSaved();
    $$('.rp-q', form).forEach(function (f) { f.classList.remove('bad'); });
    updateCount();
    result.hidden = true;
    wizard.hidden = false;
    $('#rpResume').hidden = true;
    show(0);
  }
  $('#rpRetake').addEventListener('click', function () { restart(); scrollTo(wizard); });
  $('#rpStartOver').addEventListener('click', function () { restart(); });

  /* ---------- Restore saved progress ---------- */
  var saved = load();
  if (saved && saved.a && Object.keys(saved.a).length) {
    Object.keys(saved.a).forEach(function (id) {
      var el = document.getElementById(id + '-' + saved.a[id]);
      if (el) el.checked = true;
    });
    $('#rpResume').hidden = false;
    show(Math.max(0, Math.min(STEPS.length - 1, saved.s || 0)));
  } else {
    show(0);
  }
  updateCount();
})();
