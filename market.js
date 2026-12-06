/* SAMRIV Capital Services – daily Market update and Sector spotlight.
 * Reads data/daily/*.json (built every night from AMFI NAVs by scripts/update_market.py)
 * and draws two ready-to-post social media cards (1080 × 1350) plus a web version. */
(function () {
  'use strict';
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var W = 1080, H = 1350;
  var C = { bg: '#F8F5EF', bg2: '#F1EBE0', card: '#FFFFFF', ink: '#151515', ink2: '#57534D', muted: '#8E887E', gold: '#A27A3A', gold2: '#C6A266', up: '#1E7B34', down: '#C0392B', line: 'rgba(21,21,21,.10)' };
  var SERIF = '"Cormorant Garamond", "Times New Roman", serif', SANS = '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif';
  var day = null;

  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function pct(v, d) { return v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d == null ? 2 : d) + '%'; }
  function tone(v) { return v == null ? '' : v > 0 ? 'pos' : v < 0 ? 'neg' : ''; }
  function dateTxt(iso, long) { var d = new Date(iso + 'T00:00:00'); return d.toLocaleDateString('en-IN', long ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short', year: 'numeric' }); }
  function getJSON(u) { return fetch(u + '?v=' + Math.floor(Date.now() / 36e5)).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }

  /* ---------------- canvas helpers ---------------- */
  function font(px, w, fam) { return (w || 400) + ' ' + px + 'px ' + (fam || SANS); }
  function wrap(ctx, text, x, y, maxW, lh, maxLines) {
    var words = String(text).split(/\s+/), line = '', n = 0;
    for (var i = 0; i < words.length; i++) {
      var t = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(t).width > maxW && line) {
        n++; if (maxLines && n === maxLines) { ctx.fillText(line.replace(/[,.;]?$/, '…'), x, y); return y + lh; }
        ctx.fillText(line, x, y); y += lh; line = words[i];
      } else line = t;
    }
    if (line) { ctx.fillText(line, x, y); y += lh; }
    return y;
  }
  function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function valColor(v) { return v == null ? C.muted : v > 0 ? C.up : v < 0 ? C.down : C.ink2; }

  function frame(ctx, eyebrow, d) {
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    // soft gold glow
    var g = ctx.createRadialGradient(W - 120, 80, 10, W - 120, 80, 520); g.addColorStop(0, 'rgba(198,162,102,.28)'); g.addColorStop(1, 'rgba(198,162,102,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    ctx.fillStyle = C.ink; ctx.font = font(46, 500, SERIF); ctx.letterSpacing = '10px'; ctx.fillText('SAMRIV', 72, 118);
    ctx.fillStyle = C.gold; ctx.font = font(15, 500); ctx.letterSpacing = '6px'; ctx.fillText('CAPITAL SERVICES', 74, 146);
    ctx.letterSpacing = '0px';
    ctx.textAlign = 'right'; ctx.fillStyle = C.ink2; ctx.font = font(26, 500); ctx.fillText(dateTxt(d, false), W - 72, 118);
    ctx.fillStyle = C.muted; ctx.font = font(18, 400); ctx.fillText(new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long' }), W - 72, 146);
    ctx.textAlign = 'left';
    ctx.strokeStyle = C.gold; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(72, 182); ctx.lineTo(W - 72, 182); ctx.stroke();
    ctx.fillStyle = C.gold; ctx.font = font(20, 600); ctx.letterSpacing = '5px'; ctx.fillText(eyebrow, 72, 236); ctx.letterSpacing = '0px';
  }
  function footer(ctx, note) {
    ctx.fillStyle = C.ink; ctx.fillRect(0, H - 150, W, 150);
    ctx.fillStyle = '#F3EFE6'; ctx.font = font(30, 600); ctx.fillText('samriv.in', 72, H - 92);
    ctx.fillStyle = C.gold2; ctx.font = font(19, 500); ctx.textAlign = 'right'; ctx.fillText('WhatsApp +91 86904 42078', W - 72, H - 92); ctx.textAlign = 'left';
    ctx.fillStyle = '#BDB6AA'; ctx.font = font(15, 400);
    wrap(ctx, 'AMFI-registered Mutual Fund Distributor, ARN-327357. ' + (note ? note + ' ' : '') + 'Mutual fund investments are subject to market risks, read all scheme related documents carefully. Past performance is not indicative of future returns.', 72, H - 58, W - 144, 21, 2);
  }

  /* ---------------- card 1: Market update ---------------- */
  function drawMarket(cv, d) {
    var ctx = cv.getContext('2d');
    frame(ctx, 'DAILY MARKET UPDATE', d.date);
    ctx.fillStyle = C.ink; ctx.font = font(78, 500, SERIF); ctx.fillText('Market update', 72, 318);
    // mood pill
    var mood = { up: ['▲  Markets up', C.up], down: ['▼  Markets down', C.down], flat: ['●  Markets flat', C.ink2] }[d.mood] || ['●  Markets', C.ink2];
    ctx.font = font(24, 600); var pw = ctx.measureText(mood[0]).width + 44;
    rrect(ctx, W - 72 - pw, 268, pw, 54, 27); ctx.fillStyle = mood[1]; ctx.globalAlpha = .12; ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = mood[1]; ctx.fillText(mood[0], W - 72 - pw + 22, 304);
    ctx.fillStyle = C.ink2; ctx.font = font(32, 400);
    var y = wrap(ctx, d.head + '.', 72, 384, W - 144, 44, 2);
    // pulse table
    y += 22; rrect(ctx, 56, y, W - 112, 86 + 64 * Math.min(8, d.pulse.length), 28); ctx.fillStyle = C.card; ctx.fill();
    ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.stroke();
    var cols = [W - 470, W - 300, W - 110];
    ctx.font = font(18, 600); ctx.fillStyle = C.muted; ctx.letterSpacing = '2px';
    ctx.fillText('INDEX', 96, y + 52); ctx.textAlign = 'right';
    ['1 DAY', '1 MONTH', '1 YEAR'].forEach(function (h, i) { ctx.fillText(h, cols[i], y + 52); });
    ctx.letterSpacing = '0px'; ctx.textAlign = 'left';
    d.pulse.slice(0, 8).forEach(function (p, i) {
      var ry = y + 86 + 64 * i + 42;
      if (i) { ctx.strokeStyle = C.line; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(96, ry - 42); ctx.lineTo(W - 96, ry - 42); ctx.stroke(); }
      ctx.fillStyle = C.ink; ctx.font = font(29, 500); ctx.fillText(p.n, 96, ry);
      ctx.textAlign = 'right'; ctx.font = font(30, 600);
      [p['1d'], p['1m'], p['1y']].forEach(function (v, k) { ctx.fillStyle = valColor(v); ctx.fillText(pct(v, k ? 1 : 2), cols[k], ry); });
      ctx.textAlign = 'left';
    });
    y += 86 + 64 * Math.min(8, d.pulse.length) + 34;
    // sectors line
    var ss = d.sectors.filter(function (s) { return s['1d'] != null; }).sort(function (a, b) { return b['1d'] - a['1d']; });
    if (ss.length) {
      ctx.font = font(24, 500); ctx.fillStyle = C.ink2;
      ctx.fillText('Best sector', 72, y + 6); ctx.fillText('Weakest sector', W / 2 + 12, y + 6);
      ctx.font = font(30, 600); ctx.fillStyle = C.ink;
      ctx.fillText(ss[0].n, 72, y + 48); ctx.fillText(ss[ss.length - 1].n, W / 2 + 12, y + 48);
      ctx.font = font(28, 600);
      ctx.fillStyle = valColor(ss[0]['1d']); ctx.fillText(pct(ss[0]['1d']), 72, y + 88);
      ctx.fillStyle = valColor(ss[ss.length - 1]['1d']); ctx.fillText(pct(ss[ss.length - 1]['1d']), W / 2 + 12, y + 88);
      y += 124;
    }
    // tip
    var th = H - 150 - 40 - y; if (th > 110) {
      rrect(ctx, 56, y, W - 112, th, 26); ctx.fillStyle = 'rgba(162,122,58,.12)'; ctx.fill();
      ctx.fillStyle = C.gold; ctx.font = font(19, 700); ctx.letterSpacing = '4px'; ctx.fillText('SAMRIV TIP', 96, y + 48); ctx.letterSpacing = '0px';
      ctx.fillStyle = C.ink; ctx.font = font(27, 400); wrap(ctx, d.tip, 96, y + 90, W - 192, 38, Math.max(1, Math.floor((th - 80) / 38)));
    }
    footer(ctx, 'Index moves are read from index-fund NAVs.');
  }

  /* ---------------- card 2: Sector spotlight ---------------- */
  function drawSpot(cv, d) {
    var ctx = cv.getContext('2d'), s = d.spot;
    frame(ctx, 'SECTOR SPOTLIGHT', d.date);
    if (!s) { ctx.fillStyle = C.ink; ctx.font = font(60, 500, SERIF); ctx.fillText('No spotlight today', 72, 330); footer(ctx); return; }
    ctx.fillStyle = C.ink; ctx.font = font(84, 500, SERIF); var y = wrap(ctx, s.n, 72, 322, W - 144, 84, 2);
    ctx.fillStyle = C.ink2; ctx.font = font(29, 400); y = wrap(ctx, s.what, 72, y + 8, W - 144, 40, 2);
    ctx.fillStyle = C.gold; ctx.font = font(26, 600); y = wrap(ctx, 'What moves it: ' + s.drivers, 72, y + 8, W - 144, 36, 2);
    // stat tiles
    y += 24; var tw = (W - 144 - 3 * 18) / 4;
    [['1 week', s['1w']], ['1 month', s['1m']], ['1 year', s['1y']], ['3 years*', s['3y']]].forEach(function (t, i) {
      var x = 72 + i * (tw + 18); rrect(ctx, x, y, tw, 150, 22); ctx.fillStyle = C.card; ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = C.muted; ctx.font = font(21, 500); ctx.fillText(t[0], x + 24, y + 48);
      ctx.fillStyle = valColor(t[1]); ctx.font = font(40, 700); ctx.fillText(pct(t[1], 1), x + 24, y + 112);
    });
    y += 150 + 26;
    ctx.fillStyle = C.ink2; ctx.font = font(22, 400);
    ctx.fillText('Average of ' + s.k + ' sector funds · *yearly average' + (s.rank1m ? ' · No. ' + s.rank1m + ' of ' + d.sectors.length + ' sectors this month' : ''), 72, y + 8);
    y += 44;
    // bars: all sectors, 1 month
    var list = d.sectors.filter(function (x) { return x['1m'] != null; }).sort(function (a, b) { return b['1m'] - a['1m']; });
    var space = H - 150 - 150 - y, rowH = Math.max(30, Math.min(44, Math.floor(space / Math.max(1, list.length))));
    var max = Math.max.apply(null, list.map(function (x) { return Math.abs(x['1m']); }).concat([1]));
    var x0 = 420, bw = W - 72 - 120 - x0;
    ctx.fillStyle = C.muted; ctx.font = font(18, 600); ctx.letterSpacing = '3px'; ctx.fillText('ALL SECTORS · LAST 1 MONTH', 72, y + 14); ctx.letterSpacing = '0px';
    y += 32;
    var zero = list.some(function (x) { return x['1m'] < 0; }) ? x0 + bw * (Math.max.apply(null, list.map(function (x) { return x['1m'] < 0 ? -x['1m'] : 0; })) / (max * 2)) : x0;
    var scale = list.some(function (x) { return x['1m'] < 0; }) ? bw / (max * 2) : bw / max;
    list.forEach(function (x, i) {
      var cy = y + i * rowH, on = x.n === s.n;
      ctx.fillStyle = on ? C.ink : C.ink2; ctx.font = font(on ? 22 : 21, on ? 700 : 400); ctx.fillText(x.n, 72, cy + rowH * .62);
      var len = Math.abs(x['1m']) * scale, bx = x['1m'] >= 0 ? zero : zero - len;
      rrect(ctx, bx, cy + rowH * .2, Math.max(4, len), rowH * .56, 6); ctx.fillStyle = on ? C.gold : x['1m'] >= 0 ? 'rgba(30,123,52,.45)' : 'rgba(192,57,43,.45)'; ctx.fill();
      ctx.fillStyle = on ? C.ink : valColor(x['1m']); ctx.font = font(20, on ? 700 : 600); ctx.textAlign = 'right'; ctx.fillText(pct(x['1m'], 1), W - 72, cy + rowH * .62); ctx.textAlign = 'left';
    });
    y += list.length * rowH + 22;
    var bh = H - 150 - 36 - y; if (bh > 80) {
      rrect(ctx, 56, y, W - 112, bh, 24); ctx.fillStyle = 'rgba(162,122,58,.12)'; ctx.fill();
      ctx.fillStyle = C.ink; ctx.font = font(24, 400);
      wrap(ctx, 'Sector funds can rise fast and fall fast. Keep them to a small part of your portfolio, for 5 years or more. Talk to SAMRIV before you invest.', 96, y + 48, W - 192, 34, Math.max(1, Math.floor((bh - 30) / 34)));
    }
    footer(ctx, 'Returns are averages of Regular-plan funds; not a recommendation.');
  }

  /* ---------------- page ---------------- */
  function copy(text, btn) {
    var done = function () { var t = btn.textContent; btn.textContent = 'Copied ✓'; setTimeout(function () { btn.textContent = t; }, 1600); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
    function fallback() { var ta = el('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) {} ta.remove(); }
  }
  function cardBlock(box, title, draw, caption, name) {
    box.innerHTML = '';
    var cv = el('canvas', 'mu-canvas'); cv.width = W; cv.height = H; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', title + ' card for ' + day.date);
    box.appendChild(cv);
    var go = function () { draw(cv, day); };
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(go, go);
    var bar = el('div', 'mu-actions');
    var dl = el('button', 'btn btn-gold btn-sm', 'Download image'); dl.type = 'button';
    dl.addEventListener('click', function () { cv.toBlob(function (b) { var a = el('a'); a.href = URL.createObjectURL(b); a.download = name + '-' + day.date + '.png'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); }, 'image/png'); });
    var cp = el('button', 'btn btn-ghost btn-sm', 'Copy caption'); cp.type = 'button'; cp.addEventListener('click', function () { copy(caption, cp); });
    bar.appendChild(dl); bar.appendChild(cp);
    if (navigator.canShare) {
      var sh = el('button', 'btn btn-ghost btn-sm', 'Share'); sh.type = 'button';
      sh.addEventListener('click', function () { cv.toBlob(function (b) { var f = new File([b], name + '-' + day.date + '.png', { type: 'image/png' }); var data = { files: [f], text: caption }; if (navigator.canShare(data)) navigator.share(data).catch(function () {}); else copy(caption, sh); }, 'image/png'); });
      bar.appendChild(sh);
    }
    var wa = el('a', 'btn btn-ghost btn-sm', 'WhatsApp'); wa.href = 'https://wa.me/?text=' + encodeURIComponent(caption); wa.target = '_blank'; wa.rel = 'noopener'; bar.appendChild(wa);
    box.appendChild(bar);
  }
  function table(t, head, rows) {
    t.innerHTML = ''; var th = el('thead'), tr = el('tr'); head.forEach(function (h) { tr.appendChild(el('th', '', h)); }); th.appendChild(tr); t.appendChild(th);
    var tb = el('tbody'); rows.forEach(function (r) { var x = el('tr'); r.forEach(function (c, i) { var cell = el(i ? 'td' : 'th', c && c.c || '', c && c.t != null ? c.t : c); x.appendChild(cell); }); tb.appendChild(x); }); t.appendChild(tb);
  }
  function v(x, d) { return { t: pct(x, d), c: tone(x) }; }

  function render(d) {
    day = d;
    $('#muDate').textContent = dateTxt(d.date, true);
    $('#muHead').textContent = d.head + '.';
    $('#muLines').textContent = d.lines.join(' ');
    cardBlock($('#muCard1'), 'Market update', drawMarket, d.caption, 'samriv-market-update');
    cardBlock($('#muCard2'), 'Sector spotlight', drawSpot, d.spotCaption || d.caption, 'samriv-sector-spotlight');
    table($('#muPulse'), ['Index', '1 day', '1 week', '1 month', '1 year'], d.pulse.map(function (p) { return [p.n, v(p['1d']), v(p['1w']), v(p['1m'], 1), v(p['1y'], 1)]; }));
    table($('#muCats'), ['Category (average)', '1 day', '1 week', '1 month', '1 year', '3 years*'], d.cats.map(function (c) { return [c.n, v(c['1d']), v(c['1w']), v(c['1m'], 1), v(c['1y'], 1), v(c['3y'], 1)]; }));
    table($('#muSectors'), ['Sector (average)', '1 day', '1 week', '1 month', '1 year', '3 years*'], d.sectors.slice().sort(function (a, b) { return (b['1m'] || -99) - (a['1m'] || -99); }).map(function (s) { return [s.n + (d.spot && s.n === d.spot.n ? ' ★' : ''), v(s['1d']), v(s['1w']), v(s['1m'], 1), v(s['1y'], 1), v(s['3y'], 1)]; }));
    var sp = $('#muSpot'); sp.innerHTML = '';
    if (d.spot) {
      sp.appendChild(el('h3', '', d.spot.n)); sp.appendChild(el('p', '', d.spot.what + ' What moves it: ' + d.spot.drivers));
      if (d.spot.top && d.spot.top.length) {
        sp.appendChild(el('p', 'mu-small', 'Funds in this theme with the best 3-year record (Regular plans, not a recommendation):'));
        var ul = el('ul', 'mu-top'); d.spot.top.forEach(function (f) { var li = el('li'); var a = el('a', '', f.n); a.href = 'fund.html?code=' + f.c; li.appendChild(a); li.appendChild(el('span', tone(f['3y']), pct(f['3y'], 1) + ' a year')); ul.appendChild(li); }); sp.appendChild(ul);
      }
    }
    $('#muTip').textContent = d.tip;
    try { history.replaceState(null, '', '?d=' + d.date); } catch (e) {}
  }
  function empty() {
    $('#muBody').hidden = true; $('#muEmpty').hidden = false;
  }

  if (document.body.getAttribute('data-page') === 'market') {
    var want = new URLSearchParams(location.search).get('d');
    Promise.all([getJSON('data/daily/index.json').catch(function () { return []; }), getJSON('data/daily/' + (want && /^\d{4}-\d{2}-\d{2}$/.test(want) ? want : 'latest') + '.json').catch(function () { return want ? getJSON('data/daily/latest.json') : null; })]).then(function (r) {
      var idx = r[0] || [], d = r[1];
      if (!d) return empty();
      render(d);
      var sel = $('#muPick'); sel.innerHTML = '';
      idx.forEach(function (e) { sel.appendChild(Object.assign(el('option', '', dateTxt(e.d) + (e.s ? ' · ' + e.s : '')), { value: e.d })); });
      if (!idx.length) sel.appendChild(Object.assign(el('option', '', dateTxt(d.date)), { value: d.date }));
      sel.value = d.date; sel.addEventListener('change', function () { getJSON('data/daily/' + sel.value + '.json').then(render); });
      var ar = $('#muArchive'); ar.innerHTML = '';
      idx.slice(0, 30).forEach(function (e) { var li = el('li'); var a = el('a', '', dateTxt(e.d)); a.href = '?d=' + e.d; a.addEventListener('click', function (ev) { ev.preventDefault(); sel.value = e.d; getJSON('data/daily/' + e.d + '.json').then(function (x) { render(x); window.scrollTo({ top: 0, behavior: 'smooth' }); }); }); li.appendChild(a); li.appendChild(el('span', 'mu-mood ' + e.m, e.h)); ar.appendChild(li); });
    }).catch(empty);
  }
  window.SAMRIV_MARKET = { drawMarket: drawMarket, drawSpot: drawSpot };
})();
