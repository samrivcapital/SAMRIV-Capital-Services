/* SAMRIV – Google Analytics 4 (visits, plus taps on WhatsApp, call, email,
   account opening and the risk report). Runs only on the live site. */
(function () {
  var ID = 'G-SEW7DKND2P';
  var host = location.hostname.replace(/^www\./, '');
  if (host !== 'samriv.in') return;

  window.dataLayer = window.dataLayer || [];
  function gtag() { dataLayer.push(arguments); }
  window.gtag = gtag;
  gtag('js', new Date());
  gtag('config', ID);

  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + ID;
  document.head.appendChild(s);

  function send(name, label) {
    gtag('event', name, { link_label: label, page_path: location.pathname });
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('a, button') : null;
    if (!el) return;
    var href = el.getAttribute('href') || '';
    var label = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (el.id === 'rpPdf') return send('risk_report_download', label);
    if (el.id === 'rpSendWa') return send('risk_report_send', label);
    if (/wa\.me|whatsapp\.com/.test(href)) return send('whatsapp_click', label);
    if (/^tel:/.test(href)) return send('call_click', label);
    if (/^mailto:/.test(href)) return send('email_click', label);
    if (/fundzbazar\.com/.test(href)) return send('open_account_click', label);
  }, true);
})();
