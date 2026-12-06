/* Knowledge Centre: today's news (data/news.json, refreshed at midnight) and the markets snapshot
   (data/funds.json, refreshed every night from AMFI NAVs). */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var V = '?v=' + new Date().toISOString().slice(0, 10);
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function ago(iso) {
    var m = Math.round((Date.now() - Date.parse(iso)) / 60000);
    if (m < 60) return Math.max(1, m) + ' min ago';
    if (m < 1440) return Math.round(m / 60) + ' hr ago';
    return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }

  /* ---------- news ---------- */
  var list = $('#newsList');
  if (list) {
    var items = [], topic = '', shown = 12;
    function draw() {
      var rows = items.filter(function (i) { return !topic || i.k === topic; });
      list.innerHTML = '';
      if (!rows.length) { list.appendChild(el('li', 'nw-empty', items.length ? 'No headlines in this topic today.' : 'Today’s headlines will appear here after the first nightly update.')); }
      rows.slice(0, shown).forEach(function (i) {
        var li = el('li', 'nw-item');
        var meta = el('p', 'nw-src'); meta.appendChild(el('span', 'nw-k', i.k)); meta.appendChild(document.createTextNode(i.s + ' · ' + ago(i.d)));
        var a = el('a', '', i.t); a.href = i.u; a.target = '_blank'; a.rel = 'noopener nofollow';
        li.appendChild(meta); li.appendChild(a); list.appendChild(li);
      });
      $('#newsMore').hidden = rows.length <= shown;
    }
    Array.prototype.forEach.call(document.querySelectorAll('.nw-filters .chip'), function (b, _, all) {
      b.addEventListener('click', function () { topic = b.getAttribute('data-k'); shown = 12; Array.prototype.forEach.call(all, function (x) { x.setAttribute('aria-pressed', String(x === b)); }); draw(); });
    });
    $('#newsMore').addEventListener('click', function () { shown += 12; draw(); });
    fetch('data/news.json' + V).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
      items = j.items || [];
      $('#newsMeta').textContent = 'Updated ' + new Date(j.updated).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) + ' · ' + (j.sources || []).join(', ');
      draw();
    }).catch(function () { draw(); });
  }

  /* ---------- markets snapshot ---------- */
  var mk = $('#mkTable');
  if (mk) {
    var SHOW = [['Equity', ['Large Cap', 'Large & Mid Cap', 'Mid Cap', 'Small Cap', 'Flexi Cap', 'Multi Cap', 'ELSS (Tax Saver)', 'Sectoral & Thematic']],
      ['Hybrid', ['Aggressive Hybrid', 'Balanced Advantage', 'Multi Asset Allocation', 'Arbitrage']],
      ['Debt', ['Liquid', 'Money Market', 'Short Duration', 'Corporate Bond', 'Gilt']]];
    var COLS = [['1m', '1M'], ['6m', '6M'], ['1y', '1Y'], ['3y', '3Y'], ['5y', '5Y']];
    function pct(v) { return v == null ? '–' : (v > 0 ? '+' : '') + v.toFixed(1) + '%'; }
    fetch('data/funds.json' + V).then(function (r) { return r.json(); }).then(function (j) {
      $('#mkMeta').textContent = 'Average return of Regular-plan funds in each category. NAVs as of ' + new Date(j.asOf + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) + ', from AMFI.';
      var head = el('tr'); head.appendChild(el('th', '', 'Category')); head.appendChild(el('th', '', 'Funds'));
      COLS.forEach(function (c) { head.appendChild(el('th', '', c[1])); });
      var th = el('thead'); th.appendChild(head); mk.appendChild(th);
      var tb = el('tbody'); mk.appendChild(tb);
      SHOW.forEach(function (g) {
        var sec = el('tr', 'sec'); var x = el('th', '', g[0]); x.colSpan = COLS.length + 2; sec.appendChild(x); tb.appendChild(sec);
        g[1].forEach(function (name) {
          var c = j.categories[name]; if (!c) return;
          var tr = el('tr'); var t = el('th'); var a = el('a', '', name); a.href = 'compare.html?tab=within&cat=' + encodeURIComponent(name); t.appendChild(a); tr.appendChild(t);
          tr.appendChild(el('td', '', String(c.n)));
          COLS.forEach(function (k) { var v = c.avg[k[0]]; tr.appendChild(el('td', v == null ? '' : v >= 0 ? 'pos' : 'neg', pct(v))); });
          tb.appendChild(tr);
        });
      });
    }).catch(function () { mk.innerHTML = '<tbody><tr><td>Market data could not be loaded just now.</td></tr></tbody>'; });
  }

  /* ---------- market update teaser (data/daily/latest.json) ---------- */
  var kc = $('#kmCanvas');
  function dTxt(iso) { return new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); }
  var issues = $('#nlIssues');
  if (kc || issues) {
    fetch('data/daily/latest.json' + V).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
      if (!kc) return;
      $('#kmDate').textContent = dTxt(d.date);
      var h = $('#kmHead'); h.textContent = d.head + '.';
      $('#kmLines').textContent = d.lines.join(' ');
      if (d.spot) { $('#kmSpot').hidden = false; $('#kmSpotName').textContent = d.spot.n; $('#kmSpotTxt').textContent = d.spot.what; }
      var go = function () { if (window.SAMRIV_MARKET) window.SAMRIV_MARKET.drawMarket(kc, d); };
      (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(go, go);
    }).catch(function () { if (kc) kc.closest('.km-card').classList.add('km-empty'); });
    fetch('data/daily/index.json' + V).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (idx) {
      if (!issues || !idx.length) return;
      issues.innerHTML = '';
      idx.slice(0, 5).forEach(function (e) { var li = el('li'); var a = el('a', '', dTxt(e.d)); a.href = 'market-update.html?d=' + e.d; li.appendChild(a); li.appendChild(el('span', '', e.h + (e.s ? ' · Spotlight: ' + e.s : ''))); issues.appendChild(li); });
    }).catch(function () {});
  }

  /* ---------- newsletter sign-up (Apps Script backend, action "subscribe") ---------- */
  var form = $('#nlForm');
  if (form) {
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var msg = $('#nlMsg'), btn = $('#nlBtn'), email = $('#nlEmail').value.trim(), name = $('#nlName').value.trim();
      var freq = (form.querySelector('input[name="nlFreq"]:checked') || {}).value || 'weekly';
      msg.className = 'nl-msg';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = 'Please enter a valid email address.'; msg.classList.add('bad'); $('#nlEmail').focus(); return; }
      var cfg = window.SAMRIV_CONFIG || {};
      var wa = 'https://wa.me/918690442078?text=' + encodeURIComponent('Hi SAMRIV, please add me to the ' + freq + ' newsletter. Name: ' + (name || '-') + ', email: ' + email);
      var fallback = function () { msg.innerHTML = ''; msg.appendChild(document.createTextNode('We could not sign you up just now. ')); var a = el('a', '', 'Send your request on WhatsApp'); a.href = wa; a.target = '_blank'; a.rel = 'noopener'; msg.appendChild(a); msg.appendChild(document.createTextNode(' and we will add you.')); msg.classList.add('bad'); btn.disabled = false; btn.textContent = 'Subscribe free'; };
      if (!cfg.url) return fallback();
      btn.disabled = true; btn.textContent = 'Subscribing…';
      fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: cfg.key, action: 'subscribe', name: name, email: email, freq: freq }) })
        .then(function (r) { return r.json(); }).then(function (j) {
          if (!j.ok) return fallback();
          msg.textContent = j.already ? 'You are already subscribed. We have updated your choice to ' + freq + '.' : 'Thank you! Please check your inbox for a welcome email.';
          msg.classList.add('ok'); btn.textContent = 'Subscribed ✓'; form.reset();
        }).catch(fallback);
    });
  }
})();
