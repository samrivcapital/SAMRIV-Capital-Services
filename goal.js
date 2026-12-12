/* SAMRIV Capital Services – Goal planner.
 * Several goals in one plan: future cost (with inflation), monthly SIP needed (optional yearly step-up) or one-time amount today,
 * a retirement goal worked out from monthly expenses, fund categories usually considered for each time horizon,
 * and a branded PDF (jsPDF) that can be downloaded or sent to SAMRIV (share sheet on phones + emailed copy via the backend).
 * Goals are remembered in this browser only (localStorage). */
(function () {
  'use strict';
  var WA = '918690442078';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var list = $('#gpGoals'); if (!list) return;

  /* ---------------- goal types ---------------- */
  var TYPES = {
    education: { label: "Child's education", inf: 10, cost: 2500000, years: 12 },
    marriage:  { label: "Child's marriage", inf: 7, cost: 2000000, years: 18 },
    house:     { label: 'Home down payment', inf: 7, cost: 2000000, years: 6 },
    car:       { label: 'New car', inf: 5, cost: 1000000, years: 4 },
    retire:    { label: 'Retirement', inf: 6, monthly: 50000, age: 35, retireAt: 60, till: 85 },
    travel:    { label: 'Dream vacation', inf: 6, cost: 400000, years: 3 },
    emergency: { label: 'Emergency fund', inf: 6, cost: 300000, years: 1 },
    wealth:    { label: 'Wealth creation', inf: 6, cost: 10000000, years: 20 },
    other:     { label: 'My goal', inf: 6, cost: 500000, years: 5 }
  };
  var POST_RET = 7;   // assumed return after retirement (%)

  function autoReturn(n) { return n <= 3 ? 7 : n <= 5 ? 9 : n <= 7 ? 10 : 12; }
  function cats(n) {
    return n <= 3 ? 'Liquid, money market and short duration debt funds'
      : n <= 5 ? 'Conservative hybrid, equity savings and balanced advantage funds'
      : n <= 7 ? 'Balanced advantage, aggressive hybrid and large cap funds'
      : 'Flexi cap, large & mid cap, index and multi asset funds';
  }
  function horizon(n) { return n <= 3 ? 'Short term' : n <= 5 ? 'Medium term' : n <= 7 ? 'Medium-long term' : 'Long term'; }

  /* ---------------- money formatting (lakhs / crores) ---------------- */
  function inr(n) { return Math.round(n).toLocaleString('en-IN'); }
  function short(n, rs) {
    var p = rs ? 'Rs ' : '₹'; n = Math.max(0, n || 0);
    if (n >= 1e7) return p + (n / 1e7).toFixed(n >= 1e9 ? 0 : 2).replace(/\.00$/, '') + ' Cr';
    if (n >= 1e5) return p + (n / 1e5).toFixed(2).replace(/\.00$/, '') + ' L';
    return p + inr(n);
  }

  /* ---------------- maths ---------------- */
  // SIP paid at the start of each month, raised by `step`% every year, growing at `r`% a year: value after n years per Rs 1 of first SIP
  function sipFactor(n, r, step) {
    var i = Math.pow(1 + r / 100, 1 / 12) - 1, yearFV = i ? ((Math.pow(1 + i, 12) - 1) / i) * (1 + i) : 12, f = 0;
    for (var y = 0; y < n; y++) f += Math.pow(1 + step / 100, y) * yearFV * Math.pow(1 + r / 100, n - y - 1);
    return f;
  }
  function calc(g, step) {
    var t = TYPES[g.type] || TYPES.other, r, n, future, corpusNote = '';
    if (g.type === 'retire') {
      n = Math.max(1, (g.retireAt || 60) - (g.age || 35));
      var yearsIn = Math.max(1, (g.till || 85) - (g.retireAt || 60));
      var exp = (g.monthly || 0) * 12 * Math.pow(1 + g.inf / 100, n), pv = 0;
      for (var k = 0; k < yearsIn; k++) pv += exp * Math.pow((1 + g.inf / 100) / (1 + POST_RET / 100), k);
      future = pv;
      corpusNote = 'Covers expenses of ' + short(g.monthly) + ' a month in today\'s money (' + short(exp / 12) + ' a month at age ' + g.retireAt + '), rising with inflation, from age ' + g.retireAt + ' to ' + g.till + ', with the corpus assumed to earn ' + POST_RET + '% a year after retirement.';
    } else {
      n = Math.max(1, Math.min(40, g.years || 1));
      future = (g.cost || 0) * Math.pow(1 + g.inf / 100, n);
    }
    r = g.ret != null ? g.ret : autoReturn(n);
    var savedFV = (g.saved || 0) * Math.pow(1 + r / 100, n), gap = Math.max(0, future - savedFV);
    var sip = gap / sipFactor(n, r, step), lump = gap / Math.pow(1 + r / 100, n);
    return { n: n, r: r, future: future, savedFV: savedFV, gap: gap, sip: sip, lump: lump, year: new Date().getFullYear() + n, cats: cats(n), horizon: horizon(n), note: corpusNote, label: t.label };
  }

  /* ---------------- state ---------------- */
  var KEY = 'samriv-goals-v1', state;
  function blank(type) {
    var t = TYPES[type] || TYPES.other, g = { id: Math.random().toString(36).slice(2, 8), type: type, title: t.label, inf: t.inf, saved: 0, ret: null };
    if (type === 'retire') { g.monthly = t.monthly; g.age = t.age; g.retireAt = t.retireAt; g.till = t.till; } else { g.cost = t.cost; g.years = t.years; }
    return g;
  }
  try { state = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
  if (!state || !state.goals || !state.goals.length) state = { step: 10, goals: [blank('education'), blank('retire')] };
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  /* ---------------- rendering ---------------- */
  function field(label, key, val, o) {
    o = o || {};
    return '<label class="gp-f' + (o.wide ? ' gp-wide' : '') + '"><span>' + label + '</span><div class="gp-in' + (o.pre ? ' has-pre' : '') + (o.suf ? ' has-suf' : '') + '">' +
      (o.pre ? '<i>' + o.pre + '</i>' : '') + '<input type="text" inputmode="' + (o.dec ? 'decimal' : 'numeric') + '" data-k="' + key + '" value="' + (val == null ? '' : (o.money ? inr(val) : val)) + '"' + (o.ph ? ' placeholder="' + o.ph + '"' : '') + '>' +
      (o.suf ? '<b>' + o.suf + '</b>' : '') + '</div>' + (o.hint ? '<small data-h="' + key + '"></small>' : '') + '</label>';
  }
  function cardHTML(g, idx) {
    var f = g.type === 'retire'
      ? field('Monthly expenses today', 'monthly', g.monthly, { pre: '₹', money: true, hint: 1 }) + field('Your age now', 'age', g.age, { suf: 'yrs' }) +
        field('Retire at age', 'retireAt', g.retireAt, { suf: 'yrs' }) + field('Plan till age', 'till', g.till, { suf: 'yrs' })
      : field('Cost in today\'s money', 'cost', g.cost, { pre: '₹', money: true, hint: 1 }) + field('Needed in', 'years', g.years, { suf: 'years' });
    return '<article class="gp-card" data-id="' + g.id + '">' +
      '<div class="gp-card-top"><span class="gp-num">' + (idx + 1) + '</span><input class="gp-title" data-k="title" value="' + esc(g.title) + '" aria-label="Goal name" maxlength="40">' +
      '<button type="button" class="gp-del" data-del aria-label="Remove this goal">×</button></div>' +
      '<div class="gp-fields">' + f + field('Already saved for this', 'saved', g.saved, { pre: '₹', money: true, hint: 1 }) + '</div>' +
      '<details class="gp-adv"><summary>Assumptions</summary><div class="gp-fields">' +
        field('Inflation for this goal', 'inf', g.inf, { suf: '% a year', dec: 1 }) +
        field('Expected return', 'ret', g.ret, { suf: '% a year', dec: 1, ph: 'auto' }) +
      '</div><p class="gp-small" data-auto></p></details>' +
      '<div class="gp-res" data-res></div></article>';
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function words(n) { return n >= 1e5 ? short(n) : ''; }

  function renderAll() {
    list.innerHTML = state.goals.map(cardHTML).join('');
    $('#gpStep').value = String(state.step);
    update();
  }

  function update() {
    var step = Number(state.step) || 0, tot = 0, lump = 0, fut = 0, rows = [];
    state.goals.forEach(function (g) {
      var card = $('.gp-card[data-id="' + g.id + '"]', list); if (!card) return;
      var c = calc(g, step); tot += c.sip; lump += c.lump; fut += c.future; rows.push({ g: g, c: c });
      ['cost', 'monthly', 'saved'].forEach(function (k) { var h = $('[data-h="' + k + '"]', card); if (h) h.textContent = words(g[k] || 0); });
      $('[data-auto]', card).textContent = g.ret == null ? 'Expected return is set automatically from the time to your goal: ' + c.r + '% a year for ' + c.n + ' years (' + c.horizon.toLowerCase() + '). Type a number to change it.' : 'You have set your own expected return. Clear the box to go back to automatic.';
      $('[data-res]', card).innerHTML =
        '<div class="gp-res-main"><span>Monthly SIP needed</span><strong>' + (c.gap ? '₹' + inr(c.sip) : '₹0') + '</strong><em>' + (c.gap ? (step ? 'rising ' + step + '% every year' : 'same amount every month') : 'your savings already cover this goal') + '</em></div>' +
        '<div class="gp-res-grid">' +
          '<p><span>' + (g.type === 'retire' ? 'Retirement corpus needed' : 'Cost in ' + c.year) + '</span><b>' + short(c.future) + '</b></p>' +
          '<p><span>Or one-time today</span><b>' + short(c.lump) + '</b></p>' +
          '<p><span>Time to goal</span><b>' + c.n + ' yrs · ' + c.year + '</b></p>' +
          '<p><span>Assumed return</span><b>' + c.r + '% a year</b></p>' +
        '</div>' + (c.note ? '<p class="gp-small">' + esc(c.note) + '</p>' : '') +
        '<p class="gp-cats"><span>Fund categories usually considered</span>' + esc(c.cats) + '</p>';
    });
    $('#gpTotal').textContent = '₹' + inr(tot);
    $('#gpTotalWords').textContent = tot >= 1e5 ? short(tot) + ' a month' : (state.goals.length ? 'a month for ' + state.goals.length + ' goal' + (state.goals.length > 1 ? 's' : '') : '');
    $('#gpLump').textContent = short(lump);
    $('#gpFuture').textContent = short(fut);
    $('#gpCount').textContent = state.goals.length;
    // split bar + timeline
    var colors = ['#A27A3A', '#4F6F9E', '#5E9E5A', '#C9503C', '#D6BA6E', '#7A5C9E', '#3E8E8E', '#B0784A', '#6E6860'];
    $('#gpSplit').innerHTML = rows.map(function (x, i) { var w = tot ? x.c.sip / tot * 100 : 0; return w > 0 ? '<i style="width:' + w + '%;background:' + colors[i % 9] + '" title="' + esc(x.g.title) + '"></i>' : ''; }).join('');
    $('#gpLegend').innerHTML = rows.map(function (x, i) { return '<li><i style="background:' + colors[i % 9] + '"></i>' + esc(x.g.title) + '<b>₹' + inr(x.c.sip) + '</b></li>'; }).join('');
    $('#gpTimeline').innerHTML = rows.slice().sort(function (a, b) { return a.c.year - b.c.year; }).map(function (x) {
      return '<li><span class="gp-yr">' + x.c.year + '</span><span class="gp-tl-t">' + esc(x.g.title) + '</span><b>' + short(x.c.future) + '</b></li>'; }).join('');
    $('#gpEmpty').hidden = state.goals.length > 0;
    $('#gpBarTotal').textContent = '₹' + inr(tot); $('#gpBarN').textContent = state.goals.length + ' goal' + (state.goals.length === 1 ? '' : 's');
    window.SAMRIV_GOAL = { step: step, total: tot, lump: lump, future: fut, rows: rows.map(function (x) { return { g: x.g, c: x.c }; }) };
    save();
  }

  /* ---------------- events ---------------- */
  list.addEventListener('input', function (e) {
    var el = e.target, card = el.closest('.gp-card'); if (!card || !el.dataset.k) return;
    var g = state.goals.filter(function (x) { return x.id === card.dataset.id; })[0]; if (!g) return;
    var k = el.dataset.k;
    if (k === 'title') { g.title = el.value.slice(0, 40); update(); return; }
    var raw = el.value.replace(/[^0-9.]/g, '');
    if (['cost', 'monthly', 'saved'].indexOf(k) > -1) {
      var v = Math.min(1e11, Number(raw.split('.')[0]) || 0); g[k] = v;
      var pos = el.value.length - el.selectionStart; el.value = v ? inr(v) : ''; try { el.setSelectionRange(el.value.length - pos, el.value.length - pos); } catch (er) {}
    } else if (k === 'ret') { g.ret = raw === '' ? null : Math.min(30, Number(raw) || 0); }
    else if (k === 'inf') { g.inf = Math.min(20, Number(raw) || 0); }
    else { g[k] = Number(raw) || 0; }
    update();
  });
  list.addEventListener('change', function (e) {   // keep ages and years sensible once the person leaves the box
    var el = e.target, card = el.closest('.gp-card'); if (!card) return;
    var g = state.goals.filter(function (x) { return x.id === card.dataset.id; })[0]; if (!g) return;
    if (g.type === 'retire') {
      g.age = Math.min(80, Math.max(18, g.age || 35)); g.retireAt = Math.min(85, Math.max(g.age + 1, g.retireAt || 60)); g.till = Math.min(100, Math.max(g.retireAt + 1, g.till || 85));
    } else g.years = Math.min(40, Math.max(1, Math.round(g.years || 1)));
    ['age', 'retireAt', 'till', 'years'].forEach(function (k) { var i = $('[data-k="' + k + '"]', card); if (i) i.value = g[k]; });
    update();
  });
  list.addEventListener('click', function (e) {
    var b = e.target.closest('[data-del]'); if (!b) return;
    var id = b.closest('.gp-card').dataset.id; state.goals = state.goals.filter(function (x) { return x.id !== id; }); renderAll();
  });
  document.querySelectorAll('[data-add]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (state.goals.length >= 9) { say('You can plan up to 9 goals at a time.', true); return; }
      var g = blank(b.dataset.add); state.goals.push(g); renderAll();
      var card = $('.gp-card[data-id="' + g.id + '"]', list); if (card) { card.scrollIntoView({ behavior: 'smooth', block: 'center' }); card.classList.add('gp-flash'); }
    });
  });
  $('#gpStep').addEventListener('change', function () { state.step = Number(this.value) || 0; update(); });
  $('#gpReset').addEventListener('click', function () { state = { step: 10, goals: [blank('education'), blank('retire')] }; renderAll(); });

  /* ================= PDF report ================= */
  var GOLD = [162, 122, 58], INK = [21, 21, 21], BAND = [22, 21, 19], MUTED = [110, 104, 96], LINE = [226, 218, 204], SOFT = [246, 240, 230], BODY = [62, 58, 52];
  var PCOL = [[162, 122, 58], [79, 111, 158], [94, 158, 90], [201, 80, 60], [214, 186, 110], [122, 92, 158], [62, 142, 142], [176, 120, 74], [110, 104, 96]];
  var LOGO = null;
  try { var img = new Image(); img.onload = function () { var cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight; cv.getContext('2d').drawImage(img, 0, 0); try { LOGO = cv.toDataURL('image/jpeg', .9); } catch (e) {} }; img.src = 'assets/logo-report.jpg'; } catch (e) {}

  function clean(s) { return String(s == null ? '' : s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/₹/g, 'Rs ').replace(/[^\x09\x0A\x0D\x20-\x7E]/g, ''); }
  function refNo() { var d = new Date(); return 'GP-' + d.getFullYear().toString().slice(2) + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '-' + Math.random().toString(36).slice(2, 6).toUpperCase(); }
  function who() { return { name: ($('#gpName').value || '').trim().replace(/\s+/g, ' ').slice(0, 80), phone: ($('#gpPhone').value || '').replace(/\D/g, '').slice(-10), email: ($('#gpEmail').value || '').trim().slice(0, 120) }; }

  function build(ref) {
    var P = window.SAMRIV_GOAL; if (!P || !P.rows.length || !window.jspdf) return null;
    var doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' }), W = 210, H = 297, M = 16, y = 0, c = who();
    var dateTxt = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
    function fill(a) { doc.setFillColor(a[0], a[1], a[2]); } function draw(a) { doc.setDrawColor(a[0], a[1], a[2]); } function col(a) { doc.setTextColor(a[0], a[1], a[2]); }
    function font(style, size, color) { doc.setFont(style === 'serif' ? 'times' : 'helvetica', style === 'serif' ? 'bold' : style); doc.setFontSize(size); col(color || INK); }
    function txt(s, x, yy, o) { doc.text(clean(s), x, yy, o || {}); }
    function wrap(s, x, yy, w, lh) { var lines = doc.splitTextToSize(clean(s), w); doc.text(lines, x, yy); return yy + lines.length * lh; }
    function pageTop() { fill(BAND); doc.rect(0, 0, W, 13, 'F'); font('normal', 9, [255, 255, 255]); doc.setFont('times', 'normal'); doc.setCharSpace(1.6); txt('SAMRIV', M, 8.4); doc.setCharSpace(0);
      font('normal', 7.6, [205, 196, 182]); txt('Goal Plan Report  |  ' + (c.name || 'Investor') + '  |  ' + ref, W - M, 8.4, { align: 'right' }); fill(GOLD); doc.rect(0, 13, W, .7, 'F'); }
    function need(h) { if (y + h > H - 24) { doc.addPage(); pageTop(); y = 24; } }
    function head(t) { need(16); y += 3; font('bold', 10.5, GOLD); doc.setCharSpace(.6); txt(t.toUpperCase(), M, y); doc.setCharSpace(0); y += 2.4; draw(GOLD); doc.setLineWidth(.45); doc.line(M, y, M + 24, y); y += 6.5; }

    // header band
    fill(BAND); doc.rect(0, 0, W, 42, 'F');
    if (LOGO) doc.addImage(LOGO, 'JPEG', M - 2, 7, 82, 28); else { font('normal', 24, [255, 255, 255]); doc.setFont('times', 'normal'); doc.setCharSpace(3); txt('SAMRIV', M, 22); doc.setCharSpace(0); font('normal', 8, GOLD); txt('CAPITAL SERVICES', M, 29); }
    font('bold', 12.5, [255, 255, 255]); txt('Goal Plan Report', W - M, 17, { align: 'right' });
    font('normal', 8, [205, 196, 182]); txt('Founded by Chartered Accountants', W - M, 23, { align: 'right' }); txt('AMFI-registered Mutual Fund Distributor  |  ARN-327357', W - M, 28, { align: 'right' });
    fill(GOLD); doc.rect(0, 42, W, .9, 'F'); y = 52;

    // client panel
    fill([255, 255, 255]); draw(LINE); doc.setLineWidth(.3); doc.roundedRect(M, y, W - 2 * M, 27, 2.5, 2.5, 'FD');
    [['Prepared for', c.name || 'Investor'], ['Mobile', c.phone ? '+91 ' + c.phone.slice(0, 5) + ' ' + c.phone.slice(5) : '-'], ['Email', c.email || '-'], ['Date', dateTxt], ['Report no.', ref], ['Prepared by', 'SAMRIV Capital Services']].forEach(function (k, i) {
      var cx = M + 6 + (i % 3) * ((W - 2 * M - 12) / 3), cy = y + 8 + Math.floor(i / 3) * 11;
      font('normal', 6.8, MUTED); doc.setCharSpace(.4); txt(k[0].toUpperCase(), cx, cy); doc.setCharSpace(0);
      font(i === 0 ? 'bold' : 'normal', i === 0 ? 10.5 : 9, INK); doc.text(doc.splitTextToSize(clean(k[1]), (W - 2 * M - 12) / 3 - 4)[0], cx, cy + 4.6);
    });
    y += 34;

    // summary box
    fill(SOFT); doc.roundedRect(M, y, W - 2 * M, 40, 3, 3, 'F');
    font('bold', 7.4, GOLD); doc.setCharSpace(.6); txt('YOUR MONTHLY SIP FOR ALL GOALS', M + 7, y + 10); doc.setCharSpace(0);
    font('serif', 24, INK); txt('Rs ' + inr(P.total), M + 7, y + 21);
    font('normal', 8.6, BODY); txt(P.step ? 'Starting amount, raised by ' + P.step + '% every year (step-up SIP).' : 'Same amount every month.', M + 7, y + 27.5);
    font('normal', 8.2, MUTED); txt('Each goal has its own SIP, so you can start them one by one.', M + 7, y + 32.5);
    [['Goals planned', String(P.rows.length)], ['Total future cost', short(P.future, 1)], ['Or one-time today', short(P.lump, 1)]].forEach(function (k, i) {
      var cy = y + 10 + i * 10; font('normal', 6.8, MUTED); doc.setCharSpace(.4); txt(k[0].toUpperCase(), W - M - 7, cy, { align: 'right' }); doc.setCharSpace(0); font('bold', 10, INK); txt(k[1], W - M - 7, cy + 4.6, { align: 'right' });
    });
    y += 46;

    // split bar
    var x = M; P.rows.forEach(function (r, i) { var w = P.total ? (W - 2 * M) * r.c.sip / P.total : 0; if (w > 0) { fill(PCOL[i % 9]); doc.rect(x, y, w, 6, 'F'); x += w; } });
    if (!P.total) { fill(LINE); doc.rect(M, y, W - 2 * M, 6, 'F'); }
    y += 11;
    P.rows.forEach(function (r, i) { var lx = M + (i % 3) * 60, ly = y + Math.floor(i / 3) * 5.5; fill(PCOL[i % 9]); doc.rect(lx, ly - 2.7, 3, 3, 'F'); font('normal', 8, INK); txt(doc.splitTextToSize(clean(r.g.title), 34)[0] + '  Rs ' + inr(r.c.sip), lx + 4.6, ly); });
    y += Math.ceil(P.rows.length / 3) * 5.5 + 3;

    // table
    head('Your goals at a glance');
    var cols = [['Goal', M, 'left'], ['Year', 68, 'left'], ['Cost today', 124, 'right'], ['Cost then', 148, 'right'], ['Saved', 168, 'right'], ['SIP / month', W - M, 'right']];
    fill(BAND); doc.rect(M - 1, y - 4.4, W - 2 * M + 2, 7, 'F'); font('bold', 7.6, [255, 255, 255]); cols.forEach(function (k) { txt(k[0], k[1], y, { align: k[2] }); }); y += 7;
    P.rows.forEach(function (r, i) {
      need(8); if (i % 2 === 0) { fill([250, 247, 241]); doc.rect(M - 1, y - 4.4, W - 2 * M + 2, 7, 'F'); }
      var today = r.g.type === 'retire' ? short(r.g.monthly, 1) + '/mo' : short(r.g.cost, 1);
      font('bold', 8.4, INK); txt(doc.splitTextToSize(clean(r.g.title), 50)[0], M, y);
      font('normal', 8.4, BODY); txt(r.c.year + ' (' + r.c.n + ' yrs)', 68, y); txt(today, 124, y, { align: 'right' }); txt(short(r.c.future, 1), 148, y, { align: 'right' }); txt(short(r.g.saved, 1), 168, y, { align: 'right' });
      font('bold', 8.6, INK); txt('Rs ' + inr(r.c.sip), W - M, y, { align: 'right' }); y += 7;
    });
    draw(LINE); doc.setLineWidth(.3); doc.line(M - 1, y - 3.6, W - M + 1, y - 3.6);
    font('bold', 8.8, INK); txt('Total', M, y + 1); txt('Rs ' + inr(P.total), W - M, y + 1, { align: 'right' }); y += 8;

    // details per goal
    head('Goal by goal');
    P.rows.forEach(function (r, i) {
      var lines = [
        (r.g.type === 'retire' ? 'Retirement corpus needed at age ' + r.g.retireAt + ': ' : 'Cost in ' + r.c.year + ': ') + short(r.c.future, 1) + '   |   Already saved: ' + short(r.g.saved, 1) + ' (grows to about ' + short(r.c.savedFV, 1) + ')',
        'Monthly SIP needed: Rs ' + inr(r.c.sip) + (P.step ? ' (rising ' + P.step + '% a year)' : '') + '   |   Or one-time today: ' + short(r.c.lump, 1),
        'Assumptions: inflation ' + r.g.inf + '% a year, expected return ' + r.c.r + '% a year, ' + r.c.n + ' years (' + r.c.horizon.toLowerCase() + ').'
      ];
      if (r.c.note) lines.push(r.c.note);
      lines.push('Fund categories usually considered: ' + r.c.cats + '.');
      font('normal', 8.3, BODY); var wrapped = []; lines.forEach(function (l) { wrapped = wrapped.concat(doc.splitTextToSize(clean(l), W - 2 * M - 8)); });
      need(10 + wrapped.length * 4.1);
      fill(PCOL[i % 9]); doc.rect(M, y - 3.6, 1.1, 7 + wrapped.length * 4.1, 'F');
      font('bold', 10, INK); txt(r.g.title, M + 5, y); font('normal', 7.8, MUTED); txt(r.c.year, W - M, y, { align: 'right' });
      font('normal', 8.3, BODY); doc.text(wrapped, M + 5, y + 5); y += 9 + wrapped.length * 4.1;
    });

    // how to read
    head('How this plan works');
    ['Costs grow with inflation every year until the goal. Your existing savings for a goal are assumed to grow at the same expected return.',
     'SIPs are assumed to be invested at the start of every month' + (P.step ? ' and raised by ' + P.step + '% once a year.' : '.'),
     'Expected returns are assumptions based on the time to each goal (about 7% up to 3 years, 9% up to 5 years, 10% up to 7 years and 12% beyond). Actual returns will differ and are not guaranteed.',
     'Shorter goals usually suit steadier funds; longer goals can take more equity. Review the plan every year and when your income or goals change.'].forEach(function (t) {
      font('normal', 8.4, BODY); var l = doc.splitTextToSize(clean(t), W - 2 * M - 6); need(l.length * 4.2 + 2); fill(GOLD); doc.circle(M + 1.2, y - 1.1, .7, 'F'); doc.text(l, M + 4, y); y += l.length * 4.2 + 1.6;
    });

    // contact panel
    need(52); y += 3;
    fill(BAND); doc.roundedRect(M, y, W - 2 * M, 46, 3, 3, 'F');
    font('serif', 15, [255, 255, 255]); txt('Turn your goals into investments', M + 7, y + 11);
    font('normal', 8.8, [214, 206, 194]); wrap('Share this plan with SAMRIV. We will review it with you, match it to your risk profile and suggest mutual funds for each goal.', M + 7, y + 17.5, W - 2 * M - 14, 4.3);
    [['WhatsApp / Call', '+91 86904 42078'], ['Email', 'samrivcapital@gmail.com'], ['Website', 'samriv.in'], ['Office', 'Pali | serving Mumbai']].forEach(function (k, i) {
      var cx = M + 7 + i * ((W - 2 * M - 14) / 4); font('normal', 6.6, GOLD); doc.setCharSpace(.4); txt(k[0].toUpperCase(), cx, y + 33); doc.setCharSpace(0); font('bold', 8.6, [255, 255, 255]); txt(k[1], cx, y + 38.5); });
    y += 52;

    var n = doc.getNumberOfPages();
    for (var pg = 1; pg <= n; pg++) {
      doc.setPage(pg); draw(LINE); doc.setLineWidth(.3); doc.line(M, H - 18, W - M, H - 18);
      font('normal', 6.9, MUTED);
      wrap('SAMRIV Capital Services, AMFI-registered Mutual Fund Distributor, ARN-327357. This plan is an illustration based on assumed inflation and returns; it is not investment advice and returns are not guaranteed. Mutual fund investments are subject to market risks, read all scheme related documents carefully.', M, H - 14, W - 2 * M - 22, 3.1);
      font('bold', 7.4, INK); txt('Page ' + pg + ' of ' + n, W - M, H - 14, { align: 'right' });
    }
    if (window.samrivWatermark) window.samrivWatermark(doc);
    return doc;
  }

  var msg = $('#gpMsg');
  function say(t, bad) { msg.textContent = t; msg.className = 'rp-send-msg' + (bad ? ' bad' : ' ok'); }
  function fileName(ref) { var n = who().name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, ''); return 'SAMRIV-Goal-Plan' + (n ? '-' + n : '') + '-' + ref + '.pdf'; }
  function ready() {
    if (!state.goals.length) { say('Add at least one goal first.', true); return false; }
    if (!who().name) { say('Please enter your name. It is printed on your plan.', true); $('#gpName').focus(); return false; }
    return true;
  }

  $('#gpPdf').addEventListener('click', function () {
    if (!ready()) return;
    var ref = refNo(), doc = build(ref);
    if (!doc) return say('The plan could not be prepared. Please check your internet connection and try again.', true);
    doc.save(fileName(ref)); say('Your goal plan is downloading (' + fileName(ref) + ').');
  });

  $('#gpSendWa').addEventListener('click', function () {
    if (!ready()) return;
    var c = who(), P = window.SAMRIV_GOAL;
    if (!/^[6-9]\d{9}$/.test(c.phone)) { say('Please enter your 10-digit mobile number.', true); $('#gpPhone').focus(); return; }
    if (c.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) { say('Please check your email address, or leave it blank.', true); $('#gpEmail').focus(); return; }
    var ref = refNo(), doc = build(ref);
    if (!doc) return say('The plan could not be prepared. Please check your internet connection and try again.', true);
    var name = fileName(ref), blob = doc.output('blob');
    var text = 'Hi SAMRIV, this is ' + c.name + ' (' + c.phone + (c.email ? ', ' + c.email : '') + '). I made a goal plan on your website.\n\n' +
      P.rows.map(function (r) { return '- ' + r.g.title + ' (' + r.c.year + '): ' + short(r.c.future, 1) + ', SIP Rs ' + inr(r.c.sip) + '/month'; }).join('\n').replace(/Rs /g, '₹') +
      '\n\nTotal SIP: ₹' + inr(P.total) + ' a month' + (P.step ? ' (step-up ' + P.step + '% a year)' : '') + '\n\nReport no. ' + ref + '. Please help me start.';

    var cfg = window.SAMRIV_CONFIG || {}, reader = new FileReader();
    reader.onload = function () {
      if (!cfg.url) return;
      fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({
        key: cfg.key, action: 'submit', kind: 'goal', client: { name: c.name, phone: c.phone, email: c.email }, sendToClient: false, notifySamriv: true,
        pdfBase64: String(reader.result).split(',')[1], filename: name, leadText: 'Goal plan ' + ref + '\n\n' + text,
        summary: { goals: P.rows.length, goalList: P.rows.map(function (r) { return r.g.title + ' ' + r.c.year; }).join(', '), totalSip: Math.round(P.total), oneTime: Math.round(P.lump), ref: ref } }) }).catch(function () {});
    };
    reader.readAsDataURL(blob);

    var file = null; try { file = new File([blob], name, { type: 'application/pdf' }); } catch (e) {}
    var data = file ? { files: [file] } : null;
    var manual = function () { doc.save(name); window.open('https://wa.me/' + WA + '?text=' + encodeURIComponent(text + '\n\n(I am attaching my PDF plan.)'), '_blank'); showSteps(name); };
    if (data && navigator.canShare && navigator.canShare(data)) {
      say('Tap WhatsApp, choose SAMRIV Capital Services (+91 86904 42078) and tap send. A copy is also being sent to SAMRIV by email.');
      navigator.share(data).catch(function (err) { if (!err || err.name !== 'AbortError') manual(); else say('Sharing was cancelled. Tap the button again to send your plan.', true); });
    } else manual();
  });
  function showSteps(name) {
    msg.className = 'rp-send-msg ok'; msg.innerHTML = '';
    msg.appendChild(document.createTextNode('Your PDF plan has downloaded (' + name + ') and WhatsApp is opening. To attach it:'));
    var ol = document.createElement('ol'); ol.className = 'rp-steps';
    ['In the SAMRIV chat, tap 📎 (or +) and choose Document.', 'Pick the downloaded file ' + name + '.', 'Tap Send. A copy is also being sent to SAMRIV by email.'].forEach(function (t) { var li = document.createElement('li'); li.textContent = t; ol.appendChild(li); });
    msg.appendChild(ol);
  }

  /* phones: a slim bar at the bottom keeps the total in view; it hides when the summary or the send box is on screen */
  var bar = $('#gpBar'), seen = {};
  if (bar && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { seen[e.target.className] = e.isIntersecting; }); bar.classList.toggle('off', Object.keys(seen).some(function (k) { return seen[k]; })); });
    [$('.gp-sum'), $('.gp-send'), $('.gp-hero')].forEach(function (el) { if (el) io.observe(el); });
  }
  if (bar) $('#gpBarBtn').addEventListener('click', function () { $('.gp-sum').scrollIntoView({ behavior: 'smooth', block: 'start' }); });

  renderAll();
})();
