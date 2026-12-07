/* SAMRIV Capital Services – Investor services desk.
 * A searchable list of official websites for everyday mutual fund service needs
 * (KYC, nominee, statements, bank change, SIP stop, complaints). Each card links to the
 * official site and offers "Ask SAMRIV to help" on WhatsApp.
 * To add or change a link: edit the DESK list below (group, title, what it does, what you need, who runs it, URL, task words). */
(function () {
  'use strict';
  var WA = '918690442078';
  var DESK = [
    // [group, title, what you can do, what you need, run by, url, extra search words]
    ['KYC', 'Check KYC status (CVL KRA)','See if your KYC is registered, validated or on hold, across all KRAs.', 'PAN', 'CVL KRA', 'https://validate.cvlindia.com/CVLKRAVerification/', 'kyc status validated on hold kra'],
    ['KYC', 'Check KYC status (CAMS KRA)', 'On the CAMS KRA site, choose “KYC Inquiry” and enter your PAN to see whether your KYC is registered, validated or on hold.', 'PAN', 'CAMS KRA', 'https://www.camskra.com/', 'kyc status check cams kra inquiry enquiry'],
    ['KYC', 'Modify KYC (address, mobile, email)', 'Update your KYC details online with Aadhaar e-sign.', 'PAN, Aadhaar OTP', 'CAMS', 'https://digital.camsonline.com/kycmodification', 'kyc change address modify'],
    ['KYC', 'CAMS KRA – PAN details', 'Check or update PAN-related KYC details held with CAMS KRA.', 'PAN', 'CAMS KRA', 'https://camskra.com/PanDetailsUpdate.aspx', 'kyc pan kra'],
    ['KYC', 'NDML KRA – KYC services', 'Start or update KYC with NDML KRA.', 'PAN, Aadhaar OTP', 'NSDL (NDML) KRA', 'https://kra.ndml.in/ClientInitiateKYC', 'kyc kra ndml nsdl'],
    ['KYC', 'NSE KRA', 'KYC services from the NSE KYC registration agency.', 'PAN', 'NSE KRA', 'https://nsekra.com/', 'kyc kra nse'],

    ['Nominee & contact', 'Add or change nominee', 'Add, change or opt out of nomination across your folios in one place.', 'PAN, registered mobile / email OTP', 'MF Central', 'https://www.mfcentral.com/', 'nominee nomination add change opt out'],
    ['Nominee & contact', 'Update email (CAMS funds)', 'Change the email ID on folios serviced by CAMS.', 'Folio / PAN, OTP', 'CAMS', 'https://www.camsonline.com/Investors/Service-requests/GoGreen/Update-email', 'email contact update cams'],
    ['Nominee & contact', 'Update contact details (KFintech funds)', 'Change mobile, email and other details on folios serviced by KFintech.', 'Folio / PAN, OTP', 'KFintech', 'https://mfs.kfintech.com/investor/', 'mobile email contact update kfintech'],

    ['Statements & tax', 'Consolidated statement (CAS)', 'One statement of all your mutual funds across fund houses, by email.', 'PAN, registered email', 'MF Central', 'https://www.mfcentral.com/', 'cas statement consolidated all funds'],
    ['Statements & tax', 'Statements & capital gains (KFintech funds)', 'Account statements and capital gains reports for KFintech-serviced funds.', 'Folio / PAN, OTP', 'KFintech', 'https://mfs.kfintech.com/investor/General/StatementsAndReports', 'statement capital gains tax report kfintech'],
    ['Statements & tax', 'Capital gains & statements (CAMS funds)', 'Capital gains statements and account statements for CAMS-serviced funds.', 'PAN, registered email', 'CAMS', 'https://www.camsonline.com/', 'capital gains statement tax cams'],
    ['Statements & tax', 'NSDL CAS (with demat holdings)', 'Consolidated statement that also shows your demat holdings.', 'PAN, NSDL login', 'NSDL', 'https://eservices.nsdl.com/cas-stmt-mf-conv/#/login', 'cas nsdl demat statement'],
    ['Statements & tax', 'Link PAN with Aadhaar', 'Link or check the PAN–Aadhaar link on the income tax portal.', 'PAN, Aadhaar, OTP', 'Income Tax Department', 'https://eportal.incometax.gov.in/iec/foservices/#/pre-login/bl-link-aadhaar', 'pan aadhaar link income tax'],

    ['Transactions & changes', 'Stop / cancel a SIP or STP (KFintech funds)', 'Cancel systematic transactions without logging in.', 'Folio, PAN, OTP', 'KFintech', 'https://mfs.kfintech.com/Investor/General/NonLoginCancelSystematicTransactions', 'sip cancel stop stp swp systematic kfintech'],
    ['Transactions & changes', 'Change bank account (CAMS funds)', 'Change the bank account linked to your folio.', 'Folio, PAN, new bank proof', 'CAMS', 'https://digital.camsonline.com/cobm', 'bank change mandate account cams'],
    ['Transactions & changes', 'Minor to major (CAMS funds)', 'Move a folio held as a minor to the investor’s own name at 18.', 'Folio, PAN, KYC, bank proof', 'CAMS', 'https://digital.camsonline.com/minortomajor', 'minor major child 18'],
    ['Transactions & changes', 'Transfer of units (CAMS funds)', 'Transfer mutual fund units to another person, where allowed.', 'Folio, PAN of both', 'CAMS', 'https://digital.camsonline.com/transfer', 'transfer units gift'],
    ['Transactions & changes', 'Transfer of units (KFintech funds)', 'Transfer units on KFintech-serviced funds, where allowed.', 'Folio, PAN of both', 'KFintech', 'https://mfs.kfintech.com/transferofUnits/', 'transfer units gift kfintech'],
    ['Transactions & changes', 'Update PAN on folio (CAMS funds)', 'Add or correct PAN on an old folio.', 'Folio, PAN', 'CAMS', 'https://www.camsonline.com/Investors/Service-requests/GoGreen/Pan-updation', 'pan update folio'],
    ['Transactions & changes', 'Unclaimed redemption & IDCW', 'Find and claim redemption or dividend amounts that were never received.', 'Folio / PAN', 'CAMS', 'https://www.camsonline.com/Investors/Service-requests/GoGreen/Unclaimed-redemption%26IDCW', 'unclaimed dividend idcw redemption money'],

    ['Registrars & platforms', 'MF Central', 'Common platform by CAMS and KFintech for most service requests across fund houses.', 'PAN, OTP', 'CAMS & KFintech', 'https://www.mfcentral.com/', 'mf central all services'],
    ['Registrars & platforms', 'CAMS investor services', 'Registrar for many fund houses: statements, service requests and more.', 'PAN / folio', 'CAMS', 'https://www.camsonline.com/', 'cams registrar rta'],
    ['Registrars & platforms', 'KFintech investor services', 'Registrar for many fund houses: statements, service requests and more.', 'PAN / folio', 'KFintech', 'https://mfs.kfintech.com/investor/', 'kfintech karvy registrar rta'],

    ['Complaints & help', 'SEBI SCORES – raise a complaint', 'Raise a complaint with SEBI if your issue is not resolved by the fund house or distributor.', 'PAN, email, details of the issue', 'SEBI', 'https://scores.sebi.gov.in/', 'complaint grievance sebi scores'],
    ['Complaints & help', 'Online Dispute Resolution (Smart ODR)', 'Online conciliation and arbitration for securities market disputes.', 'SCORES complaint details', 'SEBI-recognised ODR portal', 'https://smartodr.in/', 'dispute odr arbitration complaint'],
    ['Complaints & help', 'AMFI – investor corner', 'Industry body: NAVs, fund lists and investor awareness.', '—', 'AMFI', 'https://www.amfiindia.com/', 'amfi nav investor'],
    ['Complaints & help', 'SEBI', 'Securities market regulator: rules, circulars and investor alerts.', '—', 'SEBI', 'https://www.sebi.gov.in/', 'sebi regulator'],
    ['Complaints & help', 'NISM', 'Certifications and investor education from the National Institute of Securities Markets.', '—', 'NISM', 'https://www.nism.ac.in/', 'nism education']
  ];
  // quick tasks at the top: label -> search words
  var QUICK = [['Update KYC', 'kyc'], ['Add nominee', 'nominee'], ['Get statement', 'statement'], ['Capital gains', 'capital gains'], ['Change bank', 'bank'], ['Stop a SIP', 'sip cancel'], ['Raise a complaint', 'complaint']];

  var $ = function (s) { return document.querySelector(s); };
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  var box = $('#sdResults'); if (!box) return;
  var q = $('#sdSearch'), nav = $('#sdGroups'), quick = $('#sdQuick'), active = 'All';
  var groups = ['All'].concat(DESK.map(function (r) { return r[0]; }).filter(function (g, i, a) { return a.indexOf(g) === i; }));
  function host(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } }

  groups.forEach(function (g) {
    var b = el('button', 'sd-g', g === 'All' ? 'All services' : g); b.type = 'button'; b.setAttribute('aria-pressed', String(g === active));
    var n = g === 'All' ? DESK.length : DESK.filter(function (r) { return r[0] === g; }).length;
    b.appendChild(el('span', 'sd-gn', String(n)));
    b.addEventListener('click', function () { active = g; Array.prototype.forEach.call(nav.children, function (x) { x.setAttribute('aria-pressed', String(x === b)); }); render(); });
    nav.appendChild(b);
  });
  QUICK.forEach(function (t) {
    var b = el('button', 'chip', t[0]); b.type = 'button';
    b.addEventListener('click', function () { q.value = t[1]; active = 'All'; Array.prototype.forEach.call(nav.children, function (x, i) { x.setAttribute('aria-pressed', String(i === 0)); }); render(); box.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    quick.appendChild(b);
  });

  function render() {
    var words = q.value.toLowerCase().trim().split(/\s+/).filter(Boolean), byG = {}, n = 0;
    DESK.forEach(function (r) {
      if (active !== 'All' && r[0] !== active) return;
      var hay = r.slice(1, 5).concat(r[6]).join(' ').toLowerCase();
      if (words.every(function (w) { return hay.indexOf(w) >= 0; })) (byG[r[0]] = byG[r[0]] || []).push(r);
    });
    box.innerHTML = '';
    Object.keys(byG).forEach(function (g) {
      var sec = el('section', 'sd-sec'), head = el('div', 'sd-head');
      head.appendChild(el('h2', '', g)); head.appendChild(el('span', 'sd-count', byG[g].length + (byG[g].length === 1 ? ' service' : ' services')));
      var grid = el('div', 'sd-grid');
      byG[g].forEach(function (r) {
        n++;
        var c = el('article', 'sd-card');
        var top = el('div', 'sd-top'); top.appendChild(el('h3', '', r[1])); top.appendChild(el('span', 'sd-by', r[4])); c.appendChild(top);
        c.appendChild(el('p', 'sd-desc', r[2]));
        if (r[3] && r[3] !== '—') { var need = el('p', 'sd-need'); need.appendChild(el('b', '', 'You need: ')); need.appendChild(document.createTextNode(r[3])); c.appendChild(need); }
        var act = el('div', 'sd-act');
        var a = el('a', 'sd-open', 'Open official site'); a.href = r[5]; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.title = host(r[5]); a.appendChild(el('span', '', ' ↗'));
        var w = el('a', 'sd-help', 'Ask SAMRIV to help'); w.href = 'https://wa.me/' + WA + '?text=' + encodeURIComponent('Hi SAMRIV, I need help with: ' + r[1] + '.'); w.target = '_blank'; w.rel = 'noopener';
        act.appendChild(a); act.appendChild(w); c.appendChild(act);
        c.appendChild(el('span', 'sd-host', host(r[5])));
        grid.appendChild(c);
      });
      sec.appendChild(head); sec.appendChild(grid); box.appendChild(sec);
    });
    $('#sdTotal').textContent = n;
    if (!n) {
      var e = el('div', 'sd-empty'); e.appendChild(el('p', '', 'No matching service. Try another word, or ask us directly.'));
      var w2 = el('a', 'btn btn-gold btn-sm', 'Ask SAMRIV on WhatsApp'); w2.href = 'https://wa.me/' + WA + '?text=' + encodeURIComponent('Hi SAMRIV, I need help with: ' + q.value); w2.target = '_blank'; w2.rel = 'noopener';
      e.appendChild(w2); box.appendChild(e);
    }
  }
  q.addEventListener('input', render);
  var pre = new URLSearchParams(location.search).get('q'); if (pre) q.value = pre;
  render();
})();
