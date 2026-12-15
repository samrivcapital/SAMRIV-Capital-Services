/* SAMRIV · NFO tracker (Knowledge Centre → Latest updates → NFO tracker). Data: data/nfo.json, built nightly from AMFI records. */
(function () {
  var box = document.getElementById('nfoList'); if (!box) return;
  var tabs = document.querySelectorAll('[data-upd-tab]'), panes = document.querySelectorAll('[data-upd-pane]');
  function show(t) {
    tabs.forEach(function (b) { var on = b.getAttribute('data-upd-tab') === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
    panes.forEach(function (p) { p.hidden = p.getAttribute('data-upd-pane') !== t; });
  }
  tabs.forEach(function (b) { b.addEventListener('click', function () { show(b.getAttribute('data-upd-tab')); try { history.replaceState(null, '', '#' + (b.getAttribute('data-upd-tab') === 'nfo' ? 'nfo' : 'updates')); } catch (e) {} }); });
  function fromHash() { if (location.hash === '#nfo') { show('nfo'); var s = document.getElementById('updates'); if (s) s.scrollIntoView(); } }
  window.addEventListener('hashchange', fromHash); fromHash();

  var esc = function (t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  var M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var day = function (d) { var p = String(d || '').split('-'); return p.length === 3 ? (+p[2]) + ' ' + M[+p[1] - 1] + ' ' + p[0] : ''; };
  var GROUPS = [['all', 'All'], ['eq', 'Equity'], ['idx', 'Index funds'], ['hyb', 'Hybrid'], ['fof', 'Fund of funds'], ['debt', 'Debt & FMP']];
  function grp(f) { var k = f.kind || ''; return /^Index fund$/.test(k) ? 'idx' : /Index fund \(debt\)|Debt|FMP/.test(k) ? 'debt' : /Index fund \(hybrid\)|Hybrid/.test(k) ? 'hyb' : /Fund of funds/.test(k) ? 'fof' : k === 'Equity' ? 'eq' : 'other'; }
  function plain(f) {
    var k = f.kind, c = (f.cat || '').replace(/ Fund$/, '').toLowerCase();
    if (/FMP/.test(k)) return 'A closed-ended debt plan that holds bonds until a fixed date. Money is locked in till maturity.';
    if (/Index fund \(debt\)/.test(k)) return 'A debt index fund that copies a bond index' + (f.bench ? ' (' + f.bench + ')' : '') + '. Lower risk, returns close to the index.';
    if (/Index fund/.test(k)) return 'A low-cost fund that copies ' + (f.bench || 'a market index') + '. No stock picking: returns follow the index.';
    if (/Fund of funds/.test(k)) return 'Invests in other mutual funds or ETFs rather than directly in stocks or bonds.';
    if (k === 'Equity') return 'An actively managed ' + c + ' fund: the fund manager picks stocks' + (f.bench ? ' and aims to beat ' + f.bench : '') + '.';
    if (k === 'Hybrid') return 'A ' + (c || 'hybrid') + ' fund that mixes asset classes such as equity, debt or arbitrage.';
    if (k === 'Debt') return 'A ' + (c || 'debt') + ' fund that invests in bonds and money-market papers.';
    return 'A new ' + c + ' scheme.';
  }
  var cur = 'all', D = null;
  function draw() {
    var list = D.funds.filter(function (f) { return cur === 'all' || grp(f) === cur; });
    var cnt = {}; D.funds.forEach(function (f) { var g = grp(f); cnt[g] = (cnt[g] || 0) + 1; });
    document.getElementById('nfoChips').innerHTML = GROUPS.filter(function (g) { return g[0] === 'all' || cnt[g[0]]; }).map(function (g) {
      return '<button type="button" class="nfo-chip' + (cur === g[0] ? ' on' : '') + '" data-g="' + g[0] + '">' + g[1] + ' <i>' + (g[0] === 'all' ? D.funds.length : cnt[g[0]]) + '</i></button>'; }).join('');
    box.innerHTML = list.map(function (f) {
      var r = f.ret, fresh = f.launch && (Date.now() - Date.parse(f.launch)) / 86400000 < 30;
      return '<article class="nfo-card">' +
        '<div class="nfo-top"><span class="nfo-kind">' + esc(f.kind) + '</span>' + (fresh ? '<span class="nfo-new">New this month</span>' : '') + '<span class="nfo-date">Launched ' + day(f.launch) + '</span></div>' +
        '<h3>' + esc(f.name) + '</h3><p class="nfo-amc">' + esc(f.amc) + (f.cat ? ' · ' + esc(f.cat) : '') + (f.open ? '' : ' · Close ended') + '</p>' +
        '<p class="nfo-plain">' + esc(plain(f)) + '</p>' +
        '<dl class="nfo-facts">' +
          '<div><dt>Since launch</dt><dd class="' + (r == null ? '' : r >= 0 ? 'pos' : 'neg') + '">' + (r == null ? '–' : (r >= 0 ? '+' : '') + r.toFixed(2) + '%') + '</dd></div>' +
          '<div><dt>Riskometer</dt><dd>' + esc(f.risk || '–') + '</dd></div>' +
          '<div><dt>Fund size</dt><dd>' + (f.aum ? '₹' + Math.round(f.aum).toLocaleString('en-IN') + ' Cr' : '–') + '</dd></div>' +
          '<div><dt>Expense ratio</dt><dd>' + (f.ter != null ? f.ter.toFixed(2) + '%' : '–') + '</dd></div>' +
        '</dl>' +
        (f.mgr && f.mgr.length ? '<p class="nfo-mgr">Fund manager' + (f.mgr.length > 1 ? 's' : '') + ': ' + esc(f.mgr.join(', ')) + '</p>' : '') +
        '<div class="nfo-act">' + (f.lookup ? '<a class="link-arrow" href="fund.html?code=' + f.code + '">Fund details <span aria-hidden="true">→</span></a>' : '') +
        '<a class="link-arrow" target="_blank" rel="noopener" href="https://wa.me/918690442078?text=' + encodeURIComponent('Hi SAMRIV, is the new fund "' + f.name + '" right for me?') + '">Ask SAMRIV <span aria-hidden="true">→</span></a></div></article>';
    }).join('') || '<p class="fl-note">No new funds in this group.</p>';
  }
  document.getElementById('nfoChips').addEventListener('click', function (e) { var b = e.target.closest('[data-g]'); if (b) { cur = b.getAttribute('data-g'); draw(); } });
  fetch('data/nfo.json?v=' + new Date().toISOString().slice(0, 10)).then(function (r) { return r.json(); }).then(function (d) {
    D = d; document.getElementById('nfoMeta').textContent = d.funds.length + ' schemes launched in the last ' + Math.round(d.days / 30) + ' months · from AMFI records, updated every night';
    draw();
  }).catch(function () { box.innerHTML = '<p class="fl-note">The NFO list could not be loaded right now. Please try again later.</p>'; });
})();
