/* SAMRIV · sends website call-back requests to the SAMRIV Google Sheet ("Leads" tab) via the Apps Script backend.
   Uses the backend address and key in review-config.js. Fire-and-forget: WhatsApp still opens as before. */
(function () {
  window.samrivLead = function (d) {
    var C = window.SAMRIV_CONFIG || {};
    if (!C.url || /PASTE/.test(C.url)) return;
    try {
      fetch(C.url, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ key: C.key, action: 'lead', source: d.source || 'Website', name: d.name, phone: d.phone, email: d.email || '', details: d.details || '' }) });
    } catch (e) {}
  };
})();
