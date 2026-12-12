/* SAMRIV Capital Services – Risk profile PDF report.
 * Builds a branded A4 PDF from the result (window.SAMRIV_RISK, set by risk.js) with jsPDF:
 * SAMRIV logo, client details, risk gauge, profile, scores, asset mix, fund categories, action points,
 * all 25 answers, next steps with SAMRIV's contact details, and the client's name and page numbers on every page.
 *  - "Download PDF report": saves the PDF on the client's device.
 *  - "Send report to SAMRIV on WhatsApp":
 *      1. emails the PDF to SAMRIV and logs it in the Google Sheet (Apps Script backend, action "submit", kind "risk"),
 *      2. on phones, opens the share sheet with the PDF attached, so the client sends it to SAMRIV's WhatsApp chat;
 *         on computers, opens WhatsApp with the summary and the report number.
 * A website cannot attach a file to a WhatsApp chat by itself; only the client's phone can, hence the share sheet. */
(function () {
  'use strict';
  var WA = '918690442078';
  var $ = function (s) { return document.querySelector(s); };
  var dl = $('#rpPdf'), send = $('#rpSendWa'), msg = $('#rpSendMsg');
  if (!dl || !send) return;

  var GOLD = [162, 122, 58], INK = [21, 21, 21], BAND = [22, 21, 19], MUTED = [110, 104, 96], LINE = [226, 218, 204], SOFT = [246, 240, 230], BODY = [62, 58, 52];
  var MIXC = [[162, 122, 58], [79, 111, 158], [214, 186, 110]];
  var GAUGE = [[94, 158, 90], [157, 191, 90], [227, 194, 79], [229, 154, 69], [201, 80, 60]];
  var BANDS = ['Conservative', 'Moderately Conservative', 'Moderate', 'Moderately Aggressive', 'Aggressive'];

  // the logo is loaded once when the page opens, so the PDF can be built instantly on a tap
  var LOGO = null;
  try {
    var img = new Image();
    img.onload = function () { var cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight; cv.getContext('2d').drawImage(img, 0, 0); try { LOGO = cv.toDataURL('image/jpeg', .9); } catch (e) {} };
    img.src = 'assets/logo-report.jpg';
  } catch (e) {}

  function clean(s) { return String(s == null ? '' : s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/₹/g, 'Rs ').replace(/[^\x09\x0A\x0D\x20-\x7E]/g, ''); }
  function refNo() { var d = new Date(); return 'RP-' + d.getFullYear().toString().slice(2) + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '-' + Math.random().toString(36).slice(2, 6).toUpperCase(); }
  function who() {
    return { name: ($('#rpNameIn').value || '').trim().replace(/\s+/g, ' ').slice(0, 80), phone: ($('#rpPhoneIn').value || '').replace(/\D/g, '').slice(-10),
      email: (($('#rpEmailIn') || {}).value || '').trim().slice(0, 120) };
  }

  function build(ref) {
    var R = window.SAMRIV_RISK; if (!R || !window.jspdf) return null;
    var doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' }), W = 210, H = 297, M = 16, y = 0, c = who();
    var dateTxt = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
    function fill(a) { doc.setFillColor(a[0], a[1], a[2]); } function draw(a) { doc.setDrawColor(a[0], a[1], a[2]); } function col(a) { doc.setTextColor(a[0], a[1], a[2]); }
    function font(style, size, color) { doc.setFont(style === 'serif' ? 'times' : 'helvetica', style === 'serif' ? 'bold' : style); doc.setFontSize(size); col(color || INK); }
    function txt(s, x, yy, o) { doc.text(clean(s), x, yy, o || {}); }
    function wrap(s, x, yy, w, lh) { var lines = doc.splitTextToSize(clean(s), w); doc.text(lines, x, yy); return yy + lines.length * lh; }
    function pageTop() {           // slim brand strip on pages 2+
      fill(BAND); doc.rect(0, 0, W, 13, 'F');
      font('normal', 9, [255, 255, 255]); doc.setCharSpace(1.6); doc.setFont('times', 'normal'); txt('SAMRIV', M, 8.4); doc.setCharSpace(0);
      font('normal', 7.6, [205, 196, 182]); txt('Risk Profile Report  |  ' + (c.name || 'Investor') + '  |  ' + ref, W - M, 8.4, { align: 'right' });
      fill(GOLD); doc.rect(0, 13, W, .7, 'F');
    }
    function need(h) { if (y + h > H - 24) { doc.addPage(); pageTop(); y = 24; } }
    function head(t) { need(16); y += 3; font('bold', 10.5, GOLD); doc.setCharSpace(.6); txt(t.toUpperCase(), M, y); doc.setCharSpace(0); y += 2.4; draw(GOLD); doc.setLineWidth(.45); doc.line(M, y, M + 24, y); y += 6.5; }

    /* ---------- page 1 header: logo band ---------- */
    fill(BAND); doc.rect(0, 0, W, 42, 'F');
    if (LOGO) doc.addImage(LOGO, 'JPEG', M - 2, 7, 82, 28);
    else { font('normal', 24, [255, 255, 255]); doc.setFont('times', 'normal'); doc.setCharSpace(3); txt('SAMRIV', M, 22); doc.setCharSpace(0); font('normal', 8, GOLD); txt('CAPITAL SERVICES', M, 29); }
    font('bold', 12.5, [255, 255, 255]); txt('Risk Profile Report', W - M, 17, { align: 'right' });
    font('normal', 8, [205, 196, 182]); txt('Founded by Chartered Accountants', W - M, 23, { align: 'right' }); txt('AMFI-registered Mutual Fund Distributor  |  ARN-327357', W - M, 28, { align: 'right' });
    fill(GOLD); doc.rect(0, 42, W, .9, 'F');
    y = 52;

    /* ---------- client details ---------- */
    fill([255, 255, 255]); draw(LINE); doc.setLineWidth(.3); doc.roundedRect(M, y, W - 2 * M, 27, 2.5, 2.5, 'FD');
    var cells = [['Prepared for', c.name || 'Investor'], ['Mobile', c.phone ? '+91 ' + c.phone.slice(0, 5) + ' ' + c.phone.slice(5) : '-'], ['Email', c.email || '-'],
      ['Date', dateTxt], ['Report no.', ref], ['Prepared by', 'SAMRIV Capital Services']];
    cells.forEach(function (k, i) {
      var cx = M + 6 + (i % 3) * ((W - 2 * M - 12) / 3), cy = y + 8 + Math.floor(i / 3) * 11;
      font('normal', 6.8, MUTED); doc.setCharSpace(.4); txt(k[0].toUpperCase(), cx, cy); doc.setCharSpace(0);
      font(i === 0 ? 'bold' : 'normal', i === 0 ? 10.5 : 9, INK); var v = doc.splitTextToSize(clean(k[1]), (W - 2 * M - 12) / 3 - 4)[0]; doc.text(v, cx, cy + 4.6);
    });
    y += 34;

    /* ---------- profile + gauge ---------- */
    fill(SOFT); doc.roundedRect(M, y, W - 2 * M, 52, 3, 3, 'F');
    var gx = M + 33, gy = y + 36, gr = 21;
    doc.setLineWidth(5.2); doc.setLineCap && doc.setLineCap('butt');
    GAUGE.forEach(function (rgb, i) {                       // 5 coloured arcs, left (conservative) to right (aggressive)
      var a0 = Math.PI - i * Math.PI / 5 - .03, a1 = Math.PI - (i + 1) * Math.PI / 5 + .03, n = 10;
      draw(i === R.index ? rgb : rgb.map(function (v) { return Math.round(v + (255 - v) * .55); }));
      for (var k = 0; k < n; k++) { var t0 = a0 + (a1 - a0) * k / n, t1 = a0 + (a1 - a0) * (k + 1) / n; doc.line(gx + gr * Math.cos(t0), gy - gr * Math.sin(t0), gx + gr * Math.cos(t1), gy - gr * Math.sin(t1)); }
    });
    var na = Math.PI - (R.index + .5) * Math.PI / 5;   // needle points at the client's band
    draw(INK); doc.setLineWidth(1.1); doc.line(gx, gy, gx + (gr - 6) * Math.cos(na), gy - (gr - 6) * Math.sin(na)); fill(INK); doc.circle(gx, gy, 1.8, 'F');
    font('normal', 6.2, MUTED); txt('Conservative', gx - gr - 2, gy + 6); txt('Aggressive', gx + gr + 2, gy + 6, { align: 'right' });
    var tx = M + 66, tw = W - M - 6 - tx;
    font('bold', 7.4, GOLD); doc.setCharSpace(.6); txt('YOUR RISK PROFILE', tx, y + 10); doc.setCharSpace(0);
    font('serif', 21, INK); txt(R.profile, tx, y + 19.5);
    font('normal', 9, BODY); var yy = wrap(R.desc, tx, y + 26, tw, 4.3);
    font('italic', 8.2, MUTED); wrap('What to expect: ' + R.swing, tx, yy + 1.2, tw, 4);
    y += 58;

    /* ---------- scores ---------- */
    head('Your scores');
    [['Risk capacity', 'What your finances can handle: income, savings, dependants, loans and safety nets.', R.cap, R.capBand],
     ['Risk attitude', 'How you feel and act when markets fall.', R.att],
     ['Knowledge & experience', 'What you know about investing and what you have done before.', R.kno],
     ['Willingness to take risk', 'Your attitude and knowledge together.', R.will, R.willBand]].forEach(function (s) {
      need(13);
      font('bold', 9.6, INK); txt(s[0], M, y); if (s[3]) { font('normal', 7.8, GOLD); txt(s[3], M + doc.getTextWidth(clean(s[0])) + 18, y); }
      font('normal', 7.8, MUTED); txt(s[1], M, y + 4.2);
      fill(LINE); doc.roundedRect(122, y - 3, 56, 3.6, 1.6, 1.6, 'F'); fill(GOLD); doc.roundedRect(122, y - 3, Math.max(2, 56 * s[2] / 100), 3.6, 1.6, 1.6, 'F');
      font('bold', 10.5, INK); txt(s[2] + '%', W - M, y, { align: 'right' });
      y += 11.5;
    });
    if (R.note) { need(12); fill(SOFT); var nl = doc.splitTextToSize(clean(R.note), W - 2 * M - 10); doc.roundedRect(M, y - 4, W - 2 * M, nl.length * 4 + 5, 2, 2, 'F'); font('italic', 8.4, BODY); doc.text(nl, M + 5, y + .4); y += nl.length * 4 + 6; }

    /* ---------- asset mix ---------- */
    head('Indicative asset mix');
    need(30);
    var x = M; R.mix.forEach(function (v, i) { var w = (W - 2 * M) * v / 100; fill(MIXC[i]); doc.rect(x, y, w, 8, 'F'); if (w > 14) { font('bold', 8, [255, 255, 255]); txt(v + '%', x + w / 2, y + 5.4, { align: 'center' }); } x += w; });
    y += 13;
    R.mix.forEach(function (v, i) { var lx = M + i * 46; fill(MIXC[i]); doc.rect(lx, y - 3, 3.4, 3.4, 'F'); font('normal', 9, INK); txt(['Equity', 'Debt', 'Gold'][i] + '  ' + v + '%', lx + 5.5, y); });
    y += 8;
    font('bold', 8.8, BODY); txt('Fund categories usually considered for this profile:', M, y); y += 5.2;
    R.cats.forEach(function (ct) { need(6); font('normal', 9, INK); fill(GOLD); doc.circle(M + 1.2, y - 1.1, .7, 'F'); txt(ct, M + 4, y); y += 5; });

    /* ---------- action points ---------- */
    head('Your action points');
    if (!R.acts.length) { font('normal', 9, INK); y = wrap('Your foundation looks strong: you have a safety net, protection and a suitable time horizon. You are ready to invest as per your profile.', M, y, W - 2 * M, 4.4) + 2; }
    R.acts.forEach(function (a) {
      font('normal', 8.4, BODY); var lines = doc.splitTextToSize(clean(a.text), W - 2 * M - 32); need(9 + lines.length * 4.2);
      var cc = a.level === 'high' ? [192, 80, 63] : a.level === 'mid' ? GOLD : MUTED;
      fill(cc); doc.rect(M, y - 3.2, 1, 7 + lines.length * 4.2, 'F');
      font('bold', 6.8, cc); txt(a.level === 'high' ? 'DO THIS FIRST' : a.level === 'mid' ? 'WORTH REVIEWING' : 'GOOD TO KNOW', M + 4, y);
      font('bold', 9.4, INK); txt(a.title, M + 32, y);
      font('normal', 8.4, BODY); doc.text(lines, M + 32, y + 4.4);
      y += 8 + lines.length * 4.2;
    });

    /* ---------- answers ---------- */
    y += 2; head('Your answers');
    R.answers.forEach(function (sec) {
      need(14); font('bold', 9, GOLD); txt(sec.title, M, y); y += 5.5;
      sec.items.forEach(function (it, i) {
        font('normal', 8, MUTED); var ql = doc.splitTextToSize(clean(it.q), 110); font('bold', 8, INK); var al = doc.splitTextToSize(clean(it.a), W - 2 * M - 116);
        var h = Math.max(ql.length, al.length) * 3.9 + 2.6; need(h + 1);
        if (i % 2 === 0) { fill([250, 247, 241]); doc.rect(M - 1, y - 3.4, W - 2 * M + 2, h, 'F'); }
        font('normal', 8, BODY); doc.text(ql, M, y); font('bold', 8, INK); doc.text(al, M + 116, y);
        y += h;
      });
      y += 3;
    });

    /* ---------- next steps + contact ---------- */
    need(52); y += 3;
    fill(BAND); doc.roundedRect(M, y, W - 2 * M, 46, 3, 3, 'F');
    font('serif', 15, [255, 255, 255]); txt('Turn your profile into a plan', M + 7, y + 11);
    font('normal', 8.8, [214, 206, 194]); wrap('Share this report with SAMRIV. We will review it with you, confirm your risk profile and suggest mutual funds that match your goals.', M + 7, y + 17.5, W - 2 * M - 14, 4.3);
    var contact = [['WhatsApp / Call', '+91 86904 42078'], ['Email', 'samrivcapital@gmail.com'], ['Website', 'samriv.in'], ['Offices', 'Mumbai | Pali (Rajasthan)']];
    contact.forEach(function (k, i) { var cx = M + 7 + i * ((W - 2 * M - 14) / 4); font('normal', 6.6, GOLD); doc.setCharSpace(.4); txt(k[0].toUpperCase(), cx, y + 33); doc.setCharSpace(0); font('bold', 8.6, [255, 255, 255]); txt(k[1], cx, y + 38.5); });
    y += 52;

    /* ---------- footer + page numbers on every page ---------- */
    var n = doc.getNumberOfPages();
    for (var pg = 1; pg <= n; pg++) {
      doc.setPage(pg);
      draw(LINE); doc.setLineWidth(.3); doc.line(M, H - 18, W - M, H - 18);
      font('normal', 6.9, MUTED);
      wrap('SAMRIV Capital Services, AMFI-registered Mutual Fund Distributor, ARN-327357. This questionnaire is for awareness only and gives an indicative result; it is not investment advice. Your risk profile is confirmed with you during onboarding. Mutual fund investments are subject to market risks, read all scheme related documents carefully.', M, H - 14, W - 2 * M - 22, 3.1);
      font('bold', 7.4, INK); txt('Page ' + pg + ' of ' + n, W - M, H - 14, { align: 'right' });
    }
    if (window.samrivWatermark) window.samrivWatermark(doc);
    return doc;
  }

  function fileName(ref) { var n = who().name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, ''); return 'SAMRIV-Risk-Profile' + (n ? '-' + n : '') + '-' + ref + '.pdf'; }
  function say(t, bad) { msg.textContent = t; msg.className = 'rp-send-msg' + (bad ? ' bad' : ' ok'); }
  function needName() { if (who().name) return true; say('Please enter your name. It is printed on your report.', true); $('#rpNameIn').focus(); return false; }

  dl.addEventListener('click', function () {
    if (!needName()) return;
    var ref = refNo(), doc = build(ref);
    if (!doc) return say('The report could not be prepared. Please check your internet connection and try again.', true);
    doc.save(fileName(ref));
    say('Your report is downloading (' + fileName(ref) + ').');
  });

  send.addEventListener('click', function () {
    if (!needName()) return;
    var c = who(), R = window.SAMRIV_RISK;
    if (!/^[6-9]\d{9}$/.test(c.phone)) { say('Please enter your 10-digit mobile number.', true); $('#rpPhoneIn').focus(); return; }
    if (c.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) { say('Please check your email address, or leave it blank.', true); $('#rpEmailIn').focus(); return; }
    var ref = refNo(), doc = build(ref);
    if (!doc || !R) return say('The report could not be prepared. Please check your internet connection and try again.', true);
    var name = fileName(ref), blob = doc.output('blob');
    var text = 'Hi SAMRIV, this is ' + c.name + ' (' + c.phone + (c.email ? ', ' + c.email : '') + '). I completed the risk profile on your website.\n\nMy risk profile: ' + R.profile +
      '\nRisk capacity: ' + R.cap + '%\nRisk attitude: ' + R.att + '%\nKnowledge & experience: ' + R.kno + '%' +
      (R.firstActs.length ? '\n\nAction points:\n' + R.firstActs.map(function (t) { return '- ' + t; }).join('\n') : '') +
      '\n\nReport no. ' + ref + '. Please help me plan my investments.';

    // 1) email the PDF to SAMRIV + log it (runs in the background; the share sheet must open right away)
    var cfg = window.SAMRIV_CONFIG || {};
    var reader = new FileReader();
    reader.onload = function () {
      if (!cfg.url) return;
      fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({
        key: cfg.key, action: 'submit', kind: 'risk', client: { name: c.name, phone: c.phone, email: c.email }, sendToClient: false, notifySamriv: true,
        pdfBase64: String(reader.result).split(',')[1], filename: name, leadText: 'Risk profile report ' + ref + '\n\n' + text,
        summary: { riskProfile: R.profile, capacity: R.cap, attitude: R.att, knowledge: R.kno, ref: ref } }) }).catch(function () {});
    };
    reader.readAsDataURL(blob);

    // 2) phones: share ONLY the PDF file (WhatsApp, especially on iPhone, drops the file when text is shared with it).
    //    If the share menu is not available or fails: download the PDF, open the SAMRIV chat and show how to attach it.
    var file = null; try { file = new File([blob], name, { type: 'application/pdf' }); } catch (e) {}
    var data = file ? { files: [file] } : null;
    var manual = function () {
      doc.save(name);
      window.open('https://wa.me/' + WA + '?text=' + encodeURIComponent(text + '\n\n(I am attaching my PDF report.)'), '_blank');
      showSteps(name);
    };
    if (data && navigator.canShare && navigator.canShare(data)) {
      say('Tap WhatsApp, choose SAMRIV Capital Services (+91 86904 42078) and tap send. A copy is also being sent to SAMRIV by email.');
      navigator.share(data).catch(function (err) { if (!err || err.name !== 'AbortError') manual(); else say('Sharing was cancelled. Tap the button again to send your report.', true); });
    } else {
      manual();
    }
  });

  function showSteps(name) {
    msg.className = 'rp-send-msg ok';
    msg.innerHTML = '';
    msg.appendChild(document.createTextNode('Your PDF report has downloaded (' + name + ') and WhatsApp is opening. To attach it:'));
    var ol = document.createElement('ol'); ol.className = 'rp-steps';
    ['In the SAMRIV chat, tap 📎 (or +) and choose Document.', 'Pick the downloaded file ' + name + '.', 'Tap Send. A copy is also being sent to SAMRIV by email.'].forEach(function (t) { var li = document.createElement('li'); li.textContent = t; ol.appendChild(li); });
    msg.appendChild(ol);
  }
})();
