/*
 * SAMRIV Portfolio Review – website connector.
 * Connects the review tool (review-app.html) to the SAMRIV Google Apps Script backend
 * (backend/Code.gs), which runs Claude, reads AMFI NAV data and sends emails.
 * Settings are in review-config.js.
 */
(function () {
  var C = window.SAMRIV_CONFIG || {};
  if (window.claude || !C.url || /PASTE/.test(C.url)) return;   // not configured yet

  function err(code) { var e = new Error(code); e.code = code; return e; }
  async function call(action, body, signal) {
    var res;
    try {
      res = await fetch(C.url, { method: 'POST', signal: signal, headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ key: C.key, action: action }, body || {})) });
    } catch (e) { if (signal && signal.aborted) throw err('cancelled'); throw err('network'); }
    var j = null; try { j = await res.json(); } catch (e) { throw err('network'); }
    if (!j || !j.ok) {
      var m = j && j.error || 'error';
      throw err(/rate_limited/.test(m) ? 'rate_limited' : /invalid_json/.test(m) ? 'invalid_json' : /prompt_too_large/.test(m) ? 'prompt_too_large' : /unauthorised|not_configured/.test(m) ? 'not_granted' : m);
    }
    return j;
  }
  async function gunzip(b64) {
    var bin = atob(b64), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    var stream = new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'));
    return JSON.parse(await new Response(stream).text());
  }

  /* ---------- Claude (runs on the backend) ---------- */
  async function toImage(blob) {
    var bmp = await createImageBitmap(blob), max = 1600, s = Math.min(1, max / Math.max(bmp.width, bmp.height));
    var c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    var url = c.toDataURL('image/jpeg', 0.82);
    return { mediaType: 'image/jpeg', data: url.slice(url.indexOf(',') + 1) };
  }
  var sample = async function () { throw err('unsupported'); };
  sample.json = async function (prompt, o) {
    o = o || {};
    var images = [];
    for (var i = 0; i < (o.images || []).length; i++) images.push(await toImage(o.images[i]));
    if (o.onText) o.onText({ text: '' });
    var j = await call('claude', { prompt: prompt, images: images, effort: o.effort || (o.modelTier === 'quick' ? 'low' : 'medium') }, o.signal);
    return j.json;
  };
  sample.limits = async function () { return { maxPromptBytes: 200000, images: { maxCount: 8 } }; };

  /* ---------- AMFI fund data (same shape as the Mutual Fund Research tools) ---------- */
  var uniP = null, navP = {};
  function universe() {
    if (!uniP) uniP = call('latest').then(function (j) { return gunzip(j.gz); }).then(function (rows) {
      var maxD = rows.reduce(function (m, r) { return r[4] > m ? r[4] : m; }, '');
      var stale = new Date(Date.parse(maxD) - 30 * 86400000).toISOString().slice(0, 10);
      return rows.map(function (r) {
        var low = r[1].toLowerCase();
        return { code: r[0], name: r[1], low: low, cat: r[2], catLow: r[2].toLowerCase(), nav: r[3], date: r[4], stale: r[4] < stale,
          plan: /plan not stated/.test(low) ? 'Unknown' : /\bdirect\b/.test(low) ? 'Direct' : /\bregular\b/.test(low) ? 'Regular' : 'Other',
          option: /idcw|dividend|bonus|payout|reinvest|income distribution/.test(low) ? 'IDCW' : 'Growth' };
      });
    }, function (e) { uniP = null; throw e; });
    return uniP;
  }
  function navOn(iso) {
    if (!navP[iso]) navP[iso] = call('navon', { date: iso }).then(function (j) { return gunzip(j.gz); }, function (e) { delete navP[iso]; throw e; });
    return navP[iso];
  }
  function base(n) {
    return String(n || '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/&/g, ' and ')
      .replace(/\b(direct|regular|plan|growth|option|idcw|dividend|payout|reinvestment|re-investment|fund|scheme|the|mf|mutual)\b/g, ' ')
      .replace(/[^a-z0-9]+/g, '');
  }
  var siteP = null;
  function siteData() {
    if (!siteP) siteP = Promise.all([
      fetch('data/funds.json').then(function (r) { return r.json(); }),
      fetch('data/xray/meta.json').then(function (r) { return r.ok ? r.json() : { schemes: {} }; }).catch(function () { return { schemes: {} }; })
    ]).then(function (d) {
      var F = d[0], col = {}, funds = {};
      F.cols.forEach(function (k, i) { col[k] = i; });
      F.funds.forEach(function (r) { var k = base(r[col.name]); if (!funds[k]) funds[k] = { code: r[col.code], amc: r[col.amc], ter: r[col.ter] }; });
      return { funds: funds, meta: d[1].schemes || {} };
    }, function (e) { siteP = null; throw e; });
    return siteP;
  }
  var tools = {
    mf_search: async function (q) {
      var U = await universe();
      var words = String(q.q || '').toLowerCase().split(/\s+/).filter(Boolean);
      var cat = q.category ? String(q.category).toLowerCase() : null;
      var plans = q.plan ? String(q.plan).split(',') : null;
      var ex = q.exclude ? String(q.exclude).toLowerCase().split(',') : [];
      var res = U.filter(function (s) {
        if (cat && s.catLow.indexOf(cat) < 0) return false;
        if (plans && plans.indexOf(s.plan) < 0) return false;
        if (q.option && s.option !== q.option) return false;
        if (ex.some(function (w) { return w && s.low.indexOf(w) >= 0; })) return false;
        return words.every(function (w) { return s.low.indexOf(w) >= 0; });
      }).map(function (s) {
        return { scheme_code: s.code, scheme_name: s.name, category_sub: s.cat, is_active: !s.stale, is_stale: s.stale, relevance: 100 - s.name.split(/\s+/).length };
      });
      res.sort(function (a, b) { return b.relevance - a.relevance; });
      return { results: res.slice(0, Number(q.limit) || 25) };
    },
    // scheme details from the website's own nightly data: expense ratio (Regular plan) from data/funds.json,
    // fund managers and benchmark from data/xray/meta.json; matched on the scheme's base name (plan words removed)
    mf_details: async function (q) {
      var codes = String(q.schemes || '').split(',').filter(Boolean);
      var S = await siteData(), U = await universe(), by = {};
      U.forEach(function (s) { by[s.code] = s; });
      return { data: codes.map(function (c) {
        var u = by[c] || by[Number(c)]; if (!u) return null;
        var f = S.funds[base(u.name)]; if (!f) return null;
        var m = S.meta[String(f.code)] || {}, direct = /\bdirect\b/i.test(u.name);
        return { scheme_code: Number(c), amc: f.amc,
          ter: { regular: f.ter, direct: null }, ter_note: direct ? 'Regular plan TER only' : '',
          amfi_daily: { benchmark: m.b || null },
          ssd: { fund_managers: (m.m || []).map(function (n) { return { name: n }; }) } };
      }).filter(Boolean) };
    },
    mf_nav: async function (q) {
      var codes = String(q.schemes || '').split(',');
      if (q.to) {
        var m = await navOn(q.to);
        return { schemes: codes.filter(function (c) { return m[c]; }).map(function (c) { return { scheme_code: Number(c), data: [{ date: m[c][1], nav: m[c][0] }] }; }) };
      }
      var U = await universe(), by = {};
      U.forEach(function (s) { by[s.code] = s; });
      return { schemes: codes.filter(function (c) { return by[c]; }).map(function (c) { return { scheme_code: Number(c), data: [{ date: by[c].date, nav: by[c].nav }] }; }) };
    }
  };
  var mcp = { callTool: async function (server, tool, input) { if (!tools[tool]) throw err('tool_error'); return { payload: await tools[tool](input || {}) }; } };

  /* ---------- Downloads ---------- */
  var downloads = {
    save: async function (o) {
      var a = document.createElement('a'); a.href = URL.createObjectURL(o.data); a.download = o.filename || 'report.pdf';
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    }
  };

  window.claude = { use: async function (n) { return n === 'sample' ? sample : n === 'mcp' ? mcp : n === 'downloads' ? downloads : null; } };
  window.SAMRIV_API = { submit: function (payload) { return call('submit', payload); } };
  universe().catch(function () {});           // start loading fund data early
})();
