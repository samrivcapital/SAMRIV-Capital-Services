/* =========================================================
   SAMRIV — Risk profile questionnaire
   ---------------------------------------------------------
   Each question has options with points (1 = most cautious,
   5 = most risk-taking). "dim" says whether a question
   measures risk CAPACITY (can you afford risk?) or risk
   TOLERANCE (are you comfortable with risk?).
   ========================================================= */
(function () {
  'use strict';

  var WHATSAPP = '918690442078';
  var ACCOUNT = 'https://www.fundzbazar.com/customisedlinkregistration/7C7723/2364252A74252A742523642521713D2A74252D6721266B7C';

  var STEPS = [
    { title: 'About you', sub: 'Your life stage and financial safety net.', qs: [
      { id: 'age', dim: 'cap', q: 'What is your age?', opts: [['Under 30', 5], ['30 to 40', 4], ['41 to 50', 3], ['51 to 60', 2], ['Above 60', 1]] },
      { id: 'dep', dim: 'cap', q: 'How many people depend on your income?', opts: [['None', 5], ['1', 4], ['2 to 3', 3], ['4 or more', 2]] },
      { id: 'inc', dim: 'cap', q: 'How would you describe your income?', opts: [['Stable and growing', 5], ['Stable', 4], ['Varies month to month (business / profession)', 3], ['Uncertain', 2], ['No regular income / retired', 1]] },
      { id: 'emg', dim: 'cap', q: 'How many months of expenses do you have as an emergency fund?', opts: [['More than 6 months', 5], ['3 to 6 months', 4], ['Less than 3 months', 2], ['No emergency fund', 1]] },
      { id: 'emi', dim: 'cap', q: 'What share of your monthly income goes to loan EMIs?', opts: [['No loans', 5], ['Less than 20%', 4], ['20% to 40%', 3], ['More than 40%', 1]] }
    ]},
    { title: 'Your goal', sub: 'What this money is for, and when you will need it.', qs: [
      { id: 'hor', dim: 'cap', q: 'When will you need most of this money?', opts: [['Within 1 year', 1], ['1 to 3 years', 2], ['3 to 5 years', 3], ['5 to 10 years', 4], ['More than 10 years', 5]] },
      { id: 'por', dim: 'cap', q: 'What part of your total savings are you planning to invest?', opts: [['Less than 25%', 5], ['25% to 50%', 4], ['50% to 75%', 2], ['More than 75%', 1]] },
      { id: 'obj', dim: 'tol', q: 'What is your main objective?', opts: [['Protect my capital', 1], ['Earn a regular income', 2], ['Balance growth and stability', 3], ['Grow wealth over the long term', 4], ['Maximise growth, even with big swings', 5]] }
    ]},
    { title: 'Your experience', sub: 'What you have invested in before.', qs: [
      { id: 'exp', dim: 'tol', q: 'Which best describes your investing experience?', opts: [['Only FDs, PPF or savings', 1], ['Some mutual funds or ULIPs', 2], ['Mutual fund SIPs for a few years', 3], ['Mutual funds and direct shares', 4], ['Many years, including through market crashes', 5]] },
      { id: 'kno', dim: 'tol', q: 'How well do you understand how mutual funds work?', opts: [['Not at all', 1], ['The basics', 3], ['Quite well', 4], ['Very well', 5]] }
    ]},
    { title: 'Your comfort with risk', sub: 'How you would feel, and act, when markets move.', qs: [
      { id: 'fall', dim: 'tol', q: 'Your investment of ₹10 L falls to ₹8 L in a month. What would you do?', opts: [['Sell everything to stop further loss', 1], ['Sell some of it', 2], ['Hold and wait for recovery', 3], ['Invest a little more', 4], ['Invest a lot more at lower prices', 5]] },
      { id: 'port', dim: 'tol', range: true, q: 'You invest ₹10 L for one year. Which range of possible outcomes would you choose?', opts: [['Portfolio A', 1, 9.8, 10.8], ['Portfolio B', 2, 9.2, 11.5], ['Portfolio C', 3, 8.5, 12.3], ['Portfolio D', 4, 7.5, 13.5], ['Portfolio E', 5, 6.5, 15]] },
      { id: 'stmt', dim: 'tol', q: '“I am comfortable with short-term losses for the chance of higher long-term returns.”', opts: [['Strongly disagree', 1], ['Disagree', 2], ['Not sure', 3], ['Agree', 4], ['Strongly agree', 5]] }
    ]}
  ];

  var PROFILES = [
    { name: 'Conservative', color: '#5E9E5A',
      desc: 'You value safety of capital over high returns. Your plan should focus on stability, with only a small part in equity.',
      mix: [15, 75, 10],
      cats: ['Liquid & overnight funds', 'Short duration debt funds', 'Banking & PSU debt funds', 'Conservative hybrid funds'] },
    { name: 'Moderately Conservative', color: '#9DBF5A',
      desc: 'You want steady growth with limited ups and downs. Debt forms the core, with a measured share of equity for growth.',
      mix: [30, 60, 10],
      cats: ['Short duration & corporate bond funds', 'Conservative hybrid funds', 'Equity savings funds', 'Large cap index funds (small share)'] },
    { name: 'Moderate', color: '#E3C24F',
      desc: 'You seek a balance of growth and stability, and can handle some short-term swings for better long-term returns.',
      mix: [50, 40, 10],
      cats: ['Balanced advantage funds', 'Multi-asset allocation funds', 'Large cap & index funds', 'Short duration debt funds'] },
    { name: 'Moderately Aggressive', color: '#E59A45',
      desc: 'You focus on long-term wealth creation and are comfortable with market ups and downs along the way.',
      mix: [65, 25, 10],
      cats: ['Flexi cap funds', 'Large & mid cap funds', 'Aggressive hybrid funds', 'ELSS (tax saving) funds'] },
    { name: 'Aggressive', color: '#C9503C',
      desc: 'You aim for maximum long-term growth and can stay invested through sharp falls. Equity forms the large majority of your plan.',
      mix: [80, 15, 5],
      cats: ['Flexi cap funds', 'Mid cap funds', 'Small cap funds (limited share)', 'ELSS & index funds'] }
  ];
  var MIX_LABELS = ['Equity', 'Debt', 'Gold'];
  var MIX_COLORS = ['var(--gold)', 'var(--rp-debt)', 'var(--rp-goldmetal)'];

  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var form = $('#rpForm');
  if (!form) return;

  /* ---------- Build the questions ---------- */
  var total = 0;
  STEPS.forEach(function (st, si) {
    var step = document.createElement('div');
    step.className = 'rp-step';
    step.id = 'rpStep' + si;
    step.hidden = si !== 0;
    var head = document.createElement('div');
    head.className = 'rp-step-head';
    head.innerHTML = '<h2></h2><p></p>';
    head.querySelector('h2').textContent = st.title;
    head.querySelector('p').textContent = st.sub;
    step.appendChild(head);

    st.qs.forEach(function (q) {
      total++;
      var fs = document.createElement('fieldset');
      fs.className = 'rp-q' + (q.range ? ' is-range' : '');
      fs.id = 'q-' + q.id;
      var lg = document.createElement('legend');
      var n = document.createElement('span'); n.className = 'rp-qn'; n.textContent = 'Q' + total;
      lg.appendChild(n);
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

  /* ---------- Navigation ---------- */
  var cur = 0;
  var back = $('#rpBack'), next = $('#rpNext'), stepLbl = $('#rpStepLbl'), bars = $$('.rp-prog i');
  var wizard = $('#rpWizard'), result = $('#rpResult');

  function answered(q) { return !!form.querySelector('input[name="' + q.id + '"]:checked'); }

  function show(i) {
    cur = i;
    $$('.rp-step', form).forEach(function (s, k) { s.hidden = k !== i; });
    back.hidden = i === 0;
    next.textContent = i === STEPS.length - 1 ? 'See my risk profile' : 'Next';
    stepLbl.textContent = 'Step ' + (i + 1) + ' of ' + STEPS.length + ' · ' + STEPS[i].title;
    bars.forEach(function (b, k) { b.classList.toggle('on', k <= i); });
  }

  function scrollToCard() {
    var top = wizard.getBoundingClientRect().top + window.scrollY - 90;
    window.scrollTo({ top: top, behavior: 'smooth' });
  }

  form.addEventListener('change', function (e) {
    var fs = e.target.closest('.rp-q');
    if (fs) fs.classList.remove('bad');
    var done = 0;
    STEPS.forEach(function (st) { st.qs.forEach(function (q) { if (answered(q)) done++; }); });
    $('#rpCount').textContent = done + ' of ' + total + ' answered';
  });

  next.addEventListener('click', function () {
    var missing = STEPS[cur].qs.filter(function (q) { return !answered(q); });
    STEPS[cur].qs.forEach(function (q) { $('#q-' + q.id).classList.toggle('bad', !answered(q)); });
    if (missing.length) {
      var first = $('#q-' + missing[0].id);
      first.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (cur < STEPS.length - 1) { show(cur + 1); scrollToCard(); }
    else { finish(); }
  });
  back.addEventListener('click', function () { if (cur > 0) { show(cur - 1); scrollToCard(); } });

  /* ---------- Scoring ---------- */
  function band(pct) { return pct < 20 ? 0 : pct < 40 ? 1 : pct < 60 ? 2 : pct < 80 ? 3 : 4; }

  function score() {
    var s = { cap: [0, 0, 0], tol: [0, 0, 0] }; // [got, min, max]
    STEPS.forEach(function (st) {
      st.qs.forEach(function (q) {
        var pts = q.opts.map(function (o) { return o[1]; });
        var pick = form.querySelector('input[name="' + q.id + '"]:checked');
        var d = s[q.dim];
        d[0] += pts[+pick.value];
        d[1] += Math.min.apply(null, pts);
        d[2] += Math.max.apply(null, pts);
      });
    });
    var pct = function (d) { return Math.round((d[0] - d[1]) / (d[2] - d[1]) * 100); };
    var cap = pct(s.cap), tol = pct(s.tol);
    return { cap: cap, tol: tol, capBand: band(cap), tolBand: band(tol) };
  }

  /* ---------- Result ---------- */
  var lastMsg = '';
  function finish() {
    var r = score();
    var idx = Math.min(r.capBand, r.tolBand);
    var P = PROFILES[idx];

    $('#rpName').textContent = P.name;
    $('#rpDesc').textContent = P.desc;
    $('#rpNeedle').style.transform = 'rotate(' + (idx * 36 + 18 - 90) + 'deg)';
    $$('.rpg').forEach(function (g, i) { g.classList.toggle('on', i === idx); });

    $('#rpCapV').textContent = r.cap + '%';
    $('#rpTolV').textContent = r.tol + '%';
    $('#rpCapB').textContent = PROFILES[r.capBand].name;
    $('#rpTolB').textContent = PROFILES[r.tolBand].name;
    $('#rpCapBar').style.setProperty('--v', r.cap + '%');
    $('#rpTolBar').style.setProperty('--v', r.tol + '%');

    var note = $('#rpNote');
    if (r.capBand !== r.tolBand) {
      var lower = r.capBand < r.tolBand ? 'risk capacity' : 'risk tolerance';
      note.textContent = 'Your ' + lower + ' is lower, so your profile follows it. Investing beyond what your finances or comfort allow often leads to stopping at the wrong time.';
      note.hidden = false;
    } else { note.hidden = true; }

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

    lastMsg = 'Hi SAMRIV, I completed the risk profile on your website.\n\nMy risk profile: ' + P.name +
      '\nRisk capacity: ' + r.cap + '% (' + PROFILES[r.capBand].name + ')' +
      '\nRisk tolerance: ' + r.tol + '% (' + PROFILES[r.tolBand].name + ')' +
      '\n\nPlease help me plan my investments.';
    updateShare();

    wizard.hidden = true;
    result.hidden = false;
    result.classList.remove('play'); void result.offsetWidth; result.classList.add('play');
    var top = result.getBoundingClientRect().top + window.scrollY - 90;
    window.scrollTo({ top: top, behavior: 'smooth' });
  }

  var nameIn = $('#rpNameIn'), share = $('#rpShare');
  function updateShare() {
    var nm = (nameIn.value || '').trim();
    var msg = nm ? lastMsg.replace('Hi SAMRIV,', 'Hi SAMRIV, this is ' + nm + '.') : lastMsg;
    share.href = 'https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(msg);
  }
  nameIn.addEventListener('input', updateShare);
  $('#rpAccount').href = ACCOUNT;

  $('#rpRetake').addEventListener('click', function () {
    form.reset();
    $$('.rp-q', form).forEach(function (f) { f.classList.remove('bad'); });
    $('#rpCount').textContent = '0 of ' + total + ' answered';
    result.hidden = true;
    wizard.hidden = false;
    show(0);
    scrollToCard();
  });

  $('#rpCount').textContent = '0 of ' + total + ' answered';
  show(0);
})();
