/* SAMRIV Capital Services – Risk profile PDF report.
 * Builds a branded A4 PDF from the result (window.SAMRIV_RISK, set by risk.js) with jsPDF.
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

  var GOLD = [162, 122, 58], INK = [21, 21, 21], MUTED = [110, 104, 96], LINE = [226, 218, 204], SOFT = [246, 240, 230];
  var MIXC = [[162, 122, 58], [79, 111, 158], [214, 186, 110]];

  function clean(s) { return String(s == null ? '' : s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/₹/g, 'Rs ').replace(/[^\x09\x0A\x0D\x20-\x7E]/g, ''); }
  function refNo() { var d = new Date(); return 'RP-' + d.getFullYear().toString().slice(2) + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '-' + Math.random().toString(36).slice(2, 6).toUpperCase(); }
  function who() { return { name: ($('#rpNameIn').value || '').trim(), phone: ($('#rpPhoneIn').value || '').replace(/\D/g, '').slice(-10) }; }

  function build(ref) {
    var R = window.SAMRIV_RISK; if (!R || !window.jspdf) return null;
    var doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' }), W = 210, H = 297, M = 16, y = 0, c = who();
    function txt(s, x, yy, o) { doc.text(clean(s), x, yy, o || {}); }
    function wrap(s, x, yy, w, lh) { var lines = doc.splitTextToSize(clean(s), w); doc.text(lines, x, yy); return yy + lines.length * lh; }
    function need(h) { if (y + h > H - 22) { footer(); doc.addPage(); y = 20; } }
    function footer() {
      doc.setDrawColor.apply(doc, LINE); doc.line(M, H - 16, W - M, H - 16);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.2); doc.setTextColor.apply(doc, MUTED);
      wrap('SAMRIV Capital Services | AMFI-registered Mutual Fund Distributor, ARN-327357 | samriv.in | WhatsApp +91 86904 42078. This questionnaire is for awareness only and gives an indicative result; it is not investment advice. Your risk profile is confirmed with you during onboarding. Mutual fund investments are subject to market risks, read all scheme related documents carefully.', M, H - 12, W - 2 * M, 3.2);
    }
    function head(t) { need(14); y += 4; doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor.apply(doc, GOLD); txt(t.toUpperCase(), M, y); y += 2.5; doc.setDrawColor.apply(doc, GOLD); doc.setLineWidth(.4); doc.line(M, y, M + 22, y); y += 6; }

    // header band
    doc.setFillColor(21, 21, 21); doc.rect(0, 0, W, 34, 'F');
    doc.setFont('times', 'normal'); doc.setFontSize(22); doc.setTextColor(255, 255, 255); doc.setCharSpace(2.2); txt('SAMRIV', M, 16); doc.setCharSpace(0);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor.apply(doc, GOLD); doc.setCharSpace(1.4); txt('CAPITAL SERVICES', M, 22); doc.setCharSpace(0);
    doc.setFontSize(9); doc.setTextColor(230, 225, 215); txt('Risk Profile Report', W - M, 15, { align: 'right' });
    doc.setFontSize(7.5); doc.setTextColor(190, 182, 170);
    txt(new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) + '   |   Ref ' + ref, W - M, 21, { align: 'right' });
    y = 44;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor.apply(doc, MUTED);
    txt('Prepared for: ' + (c.name || 'Investor') + (c.phone ? '   |   Mobile: ' + c.phone : ''), M, y); y += 9;

    // profile box
    doc.setFillColor.apply(doc, SOFT); doc.roundedRect(M, y, W - 2 * M, 40, 3, 3, 'F');
    doc.setFontSize(8); doc.setTextColor.apply(doc, GOLD); doc.setFont('helvetica', 'bold'); txt('YOUR RISK PROFILE', M + 6, y + 8);
    doc.setFont('times', 'bold'); doc.setFontSize(22); doc.setTextColor.apply(doc, INK); txt(R.profile, M + 6, y + 18);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.2); doc.setTextColor(60, 56, 50);
    var yy = wrap(R.desc, M + 6, y + 25, W - 2 * M - 12, 4.4);
    doc.setTextColor.apply(doc, MUTED); doc.setFontSize(8.4); wrap('What to expect: ' + R.swing, M + 6, yy + 1, W - 2 * M - 12, 4);
    // band scale
    var bx = M + 6, bw = W - 2 * M - 12, seg = bw / 5;
    y += 44;
    ['Conservative', 'Mod. Conservative', 'Moderate', 'Mod. Aggressive', 'Aggressive'].forEach(function (n, i) {
      var on = i === R.index; doc.setFillColor.apply(doc, on ? GOLD : LINE); doc.roundedRect(bx + i * seg + .6, y, seg - 1.2, 3.2, 1.2, 1.2, 'F');
      doc.setFont('helvetica', on ? 'bold' : 'normal'); doc.setFontSize(6.8); doc.setTextColor.apply(doc, on ? INK : MUTED); txt(n, bx + i * seg + seg / 2, y + 8, { align: 'center' });
    });
    y += 14;

    // scores
    head('Your scores');
    [['Risk capacity', 'what your finances can handle', R.cap, R.capBand], ['Risk attitude', 'how you feel and act in falls', R.att], ['Knowledge & experience', 'what you know and have done', R.kno], ['Willingness to take risk', 'attitude and knowledge together', R.will, R.willBand]].forEach(function (s) {
      need(12);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor.apply(doc, INK); txt(s[0], M, y);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.8); doc.setTextColor.apply(doc, MUTED); txt(s[1] + (s[3] ? '  -  ' + s[3] : ''), M, y + 4);
      doc.setFillColor.apply(doc, LINE); doc.roundedRect(110, y - 3, 66, 3.6, 1.6, 1.6, 'F');
      doc.setFillColor.apply(doc, GOLD); doc.roundedRect(110, y - 3, Math.max(2, 66 * s[2] / 100), 3.6, 1.6, 1.6, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor.apply(doc, INK); txt(s[2] + '%', W - M, y, { align: 'right' });
      y += 11;
    });
    if (R.note) { need(12); doc.setFont('helvetica', 'italic'); doc.setFontSize(8.4); doc.setTextColor(60, 56, 50); y = wrap(R.note, M, y, W - 2 * M, 4) + 2; }

    // asset mix
    head('Indicative asset mix');
    need(26);
    var x = M; R.mix.forEach(function (v, i) { var w = (W - 2 * M) * v / 100; doc.setFillColor.apply(doc, MIXC[i]); doc.rect(x, y, w, 7, 'F'); x += w; });
    y += 12;
    doc.setFontSize(9); R.mix.forEach(function (v, i) { var lx = M + i * 46; doc.setFillColor.apply(doc, MIXC[i]); doc.rect(lx, y - 3, 3.4, 3.4, 'F'); doc.setFont('helvetica', 'normal'); doc.setTextColor.apply(doc, INK); txt(['Equity', 'Debt', 'Gold'][i] + '  ' + v + '%', lx + 5.5, y); });
    y += 8;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.6); doc.setTextColor.apply(doc, MUTED); txt('Fund categories usually considered:', M, y); y += 5;
    doc.setFont('helvetica', 'normal'); doc.setTextColor.apply(doc, INK); R.cats.forEach(function (ct) { need(6); txt('-  ' + ct, M + 2, y); y += 5; });

    // action points
    head('Your action points');
    if (!R.acts.length) { doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor.apply(doc, INK); y = wrap('Your foundation looks strong: you have a safety net, protection and a suitable time horizon.', M, y, W - 2 * M, 4.4) + 2; }
    R.acts.forEach(function (a) {
      var lines = doc.splitTextToSize(clean(a.text), W - 2 * M - 30); need(8 + lines.length * 4.2);
      var col = a.level === 'high' ? [192, 80, 63] : a.level === 'mid' ? GOLD : MUTED;
      doc.setFont('helvetica', 'bold'); doc.setFontSize(6.8); doc.setTextColor.apply(doc, col); txt(a.level === 'high' ? 'DO THIS FIRST' : a.level === 'mid' ? 'WORTH REVIEWING' : 'GOOD TO KNOW', M, y);
      doc.setFontSize(9.4); doc.setTextColor.apply(doc, INK); txt(a.title, M + 30, y);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.4); doc.setTextColor(70, 66, 60); doc.text(lines, M + 30, y + 4.4);
      y += 7 + lines.length * 4.2;
    });

    // answers (continue on the same page when there is room)
    y += 2;
    head('Your answers');
    R.answers.forEach(function (sec) {
      need(12); doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor.apply(doc, GOLD); txt(sec.title, M, y); y += 5.5;
      sec.items.forEach(function (it) {
        var ql = doc.splitTextToSize(clean(it.q), 108), al = doc.splitTextToSize(clean(it.a), W - 2 * M - 114), h = Math.max(ql.length, al.length) * 3.9 + 2.4;
        need(h + 1);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor.apply(doc, MUTED); doc.text(ql, M, y);
        doc.setFont('helvetica', 'bold'); doc.setTextColor.apply(doc, INK); doc.text(al, M + 114, y);
        y += h; doc.setDrawColor.apply(doc, LINE); doc.setLineWidth(.15); doc.line(M, y - 2.2, W - M, y - 2.2);
      });
      y += 3;
    });
    need(30); y += 4;
    doc.setFillColor.apply(doc, SOFT); doc.roundedRect(M, y, W - 2 * M, 20, 3, 3, 'F');
    doc.setFont('times', 'bold'); doc.setFontSize(13); doc.setTextColor.apply(doc, INK); txt('Turn your profile into a plan', M + 6, y + 8);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.8); doc.setTextColor(60, 56, 50); txt('WhatsApp us on +91 86904 42078 or visit samriv.in. We will review this with you and suggest funds that suit you.', M + 6, y + 14.5);
    footer();
    return doc;
  }

  function fileName(ref) { var n = who().name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, ''); return 'SAMRIV-Risk-Profile' + (n ? '-' + n : '') + '-' + ref + '.pdf'; }
  function say(t, bad) { msg.textContent = t; msg.className = 'rp-send-msg' + (bad ? ' bad' : ' ok'); }

  dl.addEventListener('click', function () {
    var ref = refNo(), doc = build(ref);
    if (!doc) return say('The report could not be prepared. Please check your internet connection and try again.', true);
    doc.save(fileName(ref));
    say('Your report is downloading (' + fileName(ref) + ').');
  });

  send.addEventListener('click', function () {
    var c = who(), R = window.SAMRIV_RISK;
    if (!c.name) { say('Please enter your name, so we know whose report it is.', true); $('#rpNameIn').focus(); return; }
    if (!/^[6-9]\d{9}$/.test(c.phone)) { say('Please enter your 10-digit mobile number.', true); $('#rpPhoneIn').focus(); return; }
    var ref = refNo(), doc = build(ref);
    if (!doc || !R) return say('The report could not be prepared. Please check your internet connection and try again.', true);
    var name = fileName(ref), blob = doc.output('blob');
    var text = 'Hi SAMRIV, this is ' + c.name + ' (' + c.phone + '). I completed the risk profile on your website.\n\nMy risk profile: ' + R.profile +
      '\nRisk capacity: ' + R.cap + '%\nRisk attitude: ' + R.att + '%\nKnowledge & experience: ' + R.kno + '%' +
      (R.firstActs.length ? '\n\nAction points:\n' + R.firstActs.map(function (t) { return '- ' + t; }).join('\n') : '') +
      '\n\nReport no. ' + ref + '. Please help me plan my investments.';

    // 1) email the PDF to SAMRIV + log it (runs in the background; the share sheet must open right away)
    var cfg = window.SAMRIV_CONFIG || {};
    var reader = new FileReader();
    reader.onload = function () {
      if (!cfg.url) return;
      fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({
        key: cfg.key, action: 'submit', kind: 'risk', client: { name: c.name, phone: c.phone, email: '' }, sendToClient: false, notifySamriv: true,
        pdfBase64: String(reader.result).split(',')[1], filename: name, leadText: 'Risk profile report ' + ref + '\n\n' + text,
        summary: { riskProfile: R.profile, capacity: R.cap, attitude: R.att, knowledge: R.kno, ref: ref } }) }).catch(function () {});
    };
    reader.readAsDataURL(blob);

    // 2) phones: share the PDF itself to WhatsApp; computers: open WhatsApp with the summary
    var file = null; try { file = new File([blob], name, { type: 'application/pdf' }); } catch (e) {}
    var data = file ? { files: [file], title: 'SAMRIV risk profile report', text: text } : null;
    if (data && navigator.canShare && navigator.canShare(data)) {
      say('Choose WhatsApp, then SAMRIV Capital Services (+91 86904 42078), and tap send. A copy is also being sent to SAMRIV by email.');
      navigator.share(data).catch(function () { window.open('https://wa.me/' + WA + '?text=' + encodeURIComponent(text), '_blank'); });
    } else {
      window.open('https://wa.me/' + WA + '?text=' + encodeURIComponent(text), '_blank');
      say('Your full PDF report is being sent to SAMRIV by email. WhatsApp is opening with your summary.');
    }
  });
})();
