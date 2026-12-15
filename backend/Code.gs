/**
 * SAMRIV Capital Services – Portfolio Review backend (Google Apps Script)
 * -----------------------------------------------------------------------
 * Deploy on the SAMRIV Google account (samrivcapital@gmail.com) as a Web app.
 * The website (review-app.html) calls it for four things:
 *
 *   action "claude"  – runs the review with Claude (API key stays here, never in the website)
 *   action "latest"  – list of AMFI open-ended schemes with category + latest NAV
 *   action "navon"   – NAV of every open-ended scheme on a past date (for 1/3/5-year returns)
 *   action "submit"  – emails the PDF to the client from SAMRIV Gmail, sends a lead alert
 *                      to SAMRIV, logs the review in a Google Sheet, optional WhatsApp alert
 *   action "subscribe" – newsletter sign-up from the Knowledge Centre (sheet tab "Subscribers")
 *   action "lead"    – call-back form on the website (sheet tab "Leads")
 *
 * Leads: every review, risk profile, goal plan and call-back request is also added to the sheet tab "Leads"
 * (one list for follow-up, with a Status column you fill in). You get an email alert at once and, if set up,
 * a WhatsApp alert on your own phone (free CallMeBot service: CALLMEBOT_PHONE + CALLMEBOT_KEY).
 * Run setupFollowUpTrigger() once: every morning followUps() emails clients who left an email
 * (day 2 and day 7 after their request) until you change their Status from "New".
 *
 * Newsletter: sendNewsletter() emails the latest Market update from samriv.in to every subscriber.
 * Run setupNewsletterTrigger() once to send it automatically every morning (weekly subscribers: Saturdays).
 *
 * Script properties (Project Settings → Script properties):
 *   ANTHROPIC_API_KEY   Claude API key (required)
 *   SHARED_KEY          (optional) overrides the built-in website key below
 *   SHEET_ID            (optional) a Google Sheet ID; if empty, a sheet "SAMRIV Portfolio Reviews" is created
 *   NOTIFY_EMAIL        where lead alerts go (default: samrivcapital@gmail.com)
 *   MAX_REVIEWS_PER_DAY safety cap on Claude calls per day (default 60 → about 30 reviews)
 *   WA_TOKEN, WA_PHONE_ID, WA_TO, WA_TEMPLATE   (optional) WhatsApp Cloud API alert
 *   CALLMEBOT_PHONE, CALLMEBOT_KEY   (optional) free WhatsApp alert to your own phone (see SETUP.md)
 *   FOLLOWUPS           set to "off" to pause the client follow-up emails
 */

var SENDER_NAME = 'SAMRIV Capital Services';
var WEBSITE_KEY = 'samriv-P4jRqobkd_F8iI0l432rwW69';   // same value as review-config.js on the website
var MODEL = 'claude-opus-5-5';
var AMFI_LATEST = 'https://www.amfiindia.com/spages/NAVAll.txt';
var AMFI_HISTORY = 'https://portal.amfiindia.com/DownloadNAVHistoryReport_Po.aspx';
var MAX_PDF_BYTES = 8 * 1024 * 1024;
var MAX_PROMPT_CHARS = 200000;
var MAX_IMAGES = 8;

function doPost(e) {
  try {
    var props = PropertiesService.getScriptProperties();
    var data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!data || data.key !== (props.getProperty('SHARED_KEY') || WEBSITE_KEY)) return out({ ok: false, error: 'unauthorised' });
    switch (data.action) {
      case 'claude': return out(claude(props, data));
      case 'latest': return out(latest());
      case 'navon': return out(navOn(String(data.date || '')));
      case 'submit': return out(submit(props, data));
      case 'subscribe': return out(subscribe(props, data));
      case 'lead': return out(lead(props, data));
      case 'ping': return out({ ok: true });
      default: return out({ ok: false, error: 'unknown action' });
    }
  } catch (err) {
    return out({ ok: false, error: String(err && err.message || err) });
  }
}

/* ======================= Claude ======================= */
function claude(props, d) {
  var key = props.getProperty('ANTHROPIC_API_KEY');
  if (!key) return { ok: false, error: 'not_configured' };
  if (!dailyOk(props)) return { ok: false, error: 'rate_limited' };
  var prompt = String(d.prompt || '');
  if (!prompt || prompt.length > MAX_PROMPT_CHARS) return { ok: false, error: 'prompt_too_large' };
  var content = [];
  (d.images || []).slice(0, MAX_IMAGES).forEach(function (im) {
    if (im && /^image\/(jpeg|png|webp|gif)$/.test(im.mediaType) && im.data) content.push({ type: 'image', source: { type: 'base64', media_type: im.mediaType, data: im.data } });
  });
  content.push({ type: 'text', text: prompt });
  var effort = { low: 'low', medium: 'medium', high: 'high' }[d.effort] || 'medium';
  var body = {
    model: MODEL,
    max_tokens: 16000,
    output_config: { effort: effort },
    fallbacks: 'default',                    // if Claude declines, the API retries on a fallback model
    system: 'You are the review engine of SAMRIV Capital Services, an AMFI-registered mutual fund distributor in India. Reply with ONLY one valid JSON object, no other text.',
    messages: [{ role: 'user', content: content }]
  };
  var res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-beta': 'server-side-fallback-2026-07-01' },
    payload: JSON.stringify(body)
  });
  var code = res.getResponseCode(), txt = res.getContentText();
  if (code === 429 || code === 529) return { ok: false, error: 'rate_limited' };
  if (code >= 400) return { ok: false, error: 'api_error ' + code + ': ' + txt.slice(0, 300) };
  var msg = JSON.parse(txt);
  if (msg.stop_reason === 'refusal') return { ok: false, error: 'refusal' };
  var text = (msg.content || []).filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('');
  if (msg.stop_reason === 'max_tokens') return { ok: false, error: 'invalid_json' };
  var a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a < 0 || b < a) return { ok: false, error: 'invalid_json' };
  try { return { ok: true, json: JSON.parse(text.slice(a, b + 1)) }; }
  catch (err) { return { ok: false, error: 'invalid_json' }; }
}
function dailyOk(props) {
  var cap = Number(props.getProperty('MAX_REVIEWS_PER_DAY') || 60);
  var cache = CacheService.getScriptCache(), k = 'c_' + Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyyMMdd');
  var lock = LockService.getScriptLock(); lock.waitLock(5000);
  try { var n = Number(cache.get(k) || 0); if (n >= cap) return false; cache.put(k, String(n + 1), 21600 * 4); return true; }
  finally { lock.releaseLock(); }
}

/* ======================= AMFI data ======================= */
// Parses AMFI text files. Header line names the columns; category lines look like
// "Open Ended Schemes(Equity Scheme - Flexi Cap Fund)".
function parseAmfi(text, wantCategory) {
  var lines = text.split(/\r?\n/), col = null, cat = '', open = false, rows = [];
  for (var i = 0; i < lines.length; i++) {
    var L = lines[i].trim();
    if (!L) continue;
    if (L.indexOf(';') < 0) {
      var m = /^(Open Ended|Close Ended|Closed Ended|Interval Fund)[^(]*\((.*)\)\s*$/i.exec(L);
      if (m) { open = /^Open/i.test(m[1]); var parts = m[2].split(' - '); cat = (parts.length > 1 ? parts.slice(1).join(' - ') : parts[0]).replace(/\s*\/\s*/g, '/').trim(); }
      continue;
    }
    var f = L.split(';');
    if (/scheme code/i.test(f[0])) { col = {}; f.forEach(function (h, j) { col[h.trim().toLowerCase()] = j; }); continue; }
    if (!col || !/^\d+$/.test(f[0].trim())) continue;
    var nav = Number(f[col['net asset value']]);
    if (!(nav > 0)) continue;
    var r = { c: f[0].trim(), v: nav, d: toIso(f[col['date']]) };
    if (wantCategory) {
      // AMFI gives the plan and option in their own columns for many schemes; join them into the name
      var nm = String(f[col['scheme name'] != null ? col['scheme name'] : col['nav name']] || '').trim();
      var bare = true;
      ['plan', 'option'].forEach(function (c) {
        var v = col[c] != null ? String(f[col[c]] || '').trim() : '';
        if (v) bare = false;
        if (v && nm.toLowerCase().indexOf(v.toLowerCase()) < 0) nm += ' - ' + v;
      });
      r.n = nm; r.k = cat; r.o = open ? 1 : 0; r.b = bare;
    }
    rows.push(r);
  }
  return rows;
}
var MON = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };
function toIso(s) { var m = /(\d{1,2})-([A-Za-z]{3})-(\d{4})/.exec(String(s || '')); return m ? m[3] + '-' + MON[m[2].toLowerCase()] + '-' + ('0' + m[1]).slice(-2) : ''; }
function amfiDate(iso) { var d = new Date(iso + 'T00:00:00Z'); return Utilities.formatDate(d, 'UTC', 'dd-MMM-yyyy'); }
function fetchText(url) {
  var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
  if (res.getResponseCode() >= 400) throw new Error('AMFI returned ' + res.getResponseCode());
  return res.getContentText();
}

// Latest NAV + category of every open-ended scheme. Cached 3 hours.
function latest() {
  var hit = cacheGet('latest3'); if (hit) return { ok: true, gz: hit };
  var rows = parseAmfi(fetchText(AMFI_LATEST), true).filter(function (r) { return r.o; });
  // Some rows in the daily file have no plan/option; the history file has their full names
  try {
    var to = new Date(), from = new Date(to.getTime() - 4 * 86400000), full = {};
    parseAmfi(fetchText(AMFI_HISTORY + '?tp=1&frmdt=' + amfiDate(from.toISOString().slice(0, 10)) + '&todt=' + amfiDate(to.toISOString().slice(0, 10))), true)
      .forEach(function (h) { if (h.n) full[h.c] = h.n; });
    rows.forEach(function (r) { if (r.b && full[r.c]) r.n = full[r.c]; });
  } catch (err) {}
  rows.forEach(function (r) { if (r.b && !/\b(regular|direct)\b/i.test(r.n)) r.n += ' (plan not stated)'; });
  var list = rows.map(function (r) { return [Number(r.c), r.n, r.k, r.v, r.d]; });
  var gz = gzip64(JSON.stringify(list));
  cachePut('latest3', gz, 3 * 3600);
  return { ok: true, gz: gz };
}

// NAV of every open-ended scheme on a date: newest NAV in the 7 days up to that date. Cached 6 hours.
function navOn(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return { ok: false, error: 'bad date' };
  var hit = cacheGet('nav_' + iso); if (hit) return { ok: true, gz: hit };
  var from = new Date(Date.parse(iso + 'T00:00:00Z') - 7 * 86400000).toISOString().slice(0, 10);
  var url = AMFI_HISTORY + '?tp=1&frmdt=' + amfiDate(from) + '&todt=' + amfiDate(iso);
  var rows = parseAmfi(fetchText(url), false), best = {};
  rows.forEach(function (r) { if (r.d && r.d <= iso && (!best[r.c] || r.d > best[r.c][1])) best[r.c] = [r.v, r.d]; });
  var gz = gzip64(JSON.stringify(best));
  cachePut('nav_' + iso, gz, 6 * 3600);
  return { ok: true, gz: gz };
}

function gzip64(s) { return Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(s, 'application/json')).getBytes()); }
// CacheService holds 100 KB per key, so large values are stored in pieces.
function cachePut(k, v, ttl) {
  var c = CacheService.getScriptCache(), size = 90000, n = Math.ceil(v.length / size), obj = {};
  if (n > 30) return;
  for (var i = 0; i < n; i++) obj[k + '_' + i] = v.slice(i * size, (i + 1) * size);
  obj[k + '_n'] = String(n);
  c.putAll(obj, ttl);
}
function cacheGet(k) {
  var c = CacheService.getScriptCache(), n = Number(c.get(k + '_n') || 0);
  if (!n) return null;
  var keys = []; for (var i = 0; i < n; i++) keys.push(k + '_' + i);
  var got = c.getAll(keys), s = '';
  for (var j = 0; j < n; j++) { if (got[keys[j]] == null) return null; s += got[keys[j]]; }
  return s;
}

/* ======================= Email + lead ======================= */
function submit(props, data) {
  var c = data.client || {};
  var name = clean(c.name, 80), phone = String(c.phone || '').replace(/\D/g, '').slice(-10), email = clean(c.email, 120);
  if (!name || !/^[6-9]\d{9}$/.test(phone)) return { ok: false, error: 'invalid client details' };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'invalid email' };
  if (!rateOk(phone)) return { ok: false, error: 'too many requests' };

  var pdf = null;
  if (data.pdfBase64) {
    var bytes = Utilities.base64Decode(String(data.pdfBase64));
    if (bytes.length > MAX_PDF_BYTES) return { ok: false, error: 'pdf too large' };
    pdf = Utilities.newBlob(bytes, 'application/pdf', clean(data.filename, 120) || 'SAMRIV-Portfolio-Review.pdf');
  }
  var s = data.summary || {};
  var notify = props.getProperty('NOTIFY_EMAIL') || 'samrivcapital@gmail.com';

  var clientMailed = false;
  if (email && data.sendToClient === true && pdf) {
    GmailApp.sendEmail(email, 'Your Portfolio Review Report | SAMRIV Capital Services', defaultBody(name), {
      name: SENDER_NAME, replyTo: notify, htmlBody: htmlBody(name), attachments: [pdf.copyBlob()]
    });
    clientMailed = true;
  }
  // Lead alert to SAMRIV: only once per review (the website sends the lead first, then any email request)
  if (data.kind === 'risk') {                     // risk profile report from risk-profile.html
    GmailApp.sendEmail(notify, 'New risk profile: ' + name + ' (' + phone + ') – ' + clean(s.riskProfile, 40),
      clean(data.leadText, 4000) || ('Name: ' + name + '\nMobile: ' + phone), { name: 'SAMRIV Website', attachments: pdf ? [pdf.copyBlob()] : [] });
    riskSheet(props).appendRow([new Date(), name, "'" + phone, clean(s.riskProfile, 40), num(s.capacity), num(s.attitude), num(s.knowledge), clean(s.ref, 30)]);
    addLead(props, 'Risk profile', name, phone, email, 'Profile: ' + clean(s.riskProfile, 40));
    return { ok: true, clientMailed: false };
  }
  if (data.kind === 'goal') {                     // goal plan from goal-planner.html
    GmailApp.sendEmail(notify, 'New goal plan: ' + name + ' (' + phone + ') – ' + num(s.goals) + ' goals, SIP Rs ' + num(s.totalSip) + '/month',
      clean(data.leadText, 4000) || ('Name: ' + name + '\nMobile: ' + phone), { name: 'SAMRIV Website', attachments: pdf ? [pdf.copyBlob()] : [] });
    goalSheet(props).appendRow([new Date(), name, "'" + phone, email, num(s.goals), clean(s.goalList, 500), num(s.totalSip), num(s.oneTime), clean(s.ref, 30)]);
    addLead(props, 'Goal plan', name, phone, email, num(s.goals) + ' goals, SIP Rs ' + num(s.totalSip) + '/month');
    return { ok: true, clientMailed: false };
  }
  if (data.notifySamriv !== false) {
    GmailApp.sendEmail(notify, 'New portfolio review: ' + name + ' (' + phone + ')' + (clientMailed ? ' – report emailed' : ''),
      clean(data.leadText, 4000) || ('Name: ' + name + '\nMobile: ' + phone), { name: 'SAMRIV Website', attachments: pdf ? [pdf.copyBlob()] : [] });
    sheet(props).appendRow([new Date(), name, "'" + phone, email, clean(s.riskProfile, 40), num(s.portfolioValue), num(s.schemes),
      num(s.equityPct), num(s.healthScore), clean(s.actions, 500), clean(s.topInsight, 500), clientMailed ? 'Yes' : 'No']);
    try { whatsapp(props, name, phone, s); } catch (err) {}
    addLead(props, 'Portfolio review', name, phone, email, 'Value Rs ' + num(s.portfolioValue) + ', ' + num(s.schemes) + ' schemes, health ' + num(s.healthScore) + (clean(s.actions, 200) ? '; action: ' + clean(s.actions, 200) : ''));
  } else if (clientMailed) {
    GmailApp.sendEmail(notify, 'Report emailed to ' + name + ' (' + phone + ')', 'The portfolio review report was emailed to ' + email + '.', { name: 'SAMRIV Website' });
  }
  return { ok: true, clientMailed: clientMailed };
}

function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function clean(v, max) { return v == null ? '' : String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').slice(0, max || 500); }
function num(v) { var n = Number(v); return isFinite(n) ? n : ''; }
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function defaultBody(name) {
  return 'Dear ' + name.split(' ')[0] + ',\n\nThank you for using the SAMRIV portfolio review. Your report is attached.\n\n' +
    'We would be happy to walk you through it. Reply to this email or WhatsApp us on +91 86904 42078.\n\n' +
    'Warm regards,\nTeam SAMRIV Capital Services\nAMFI Registered Mutual Fund Distributor | ARN-327357\n\n' +
    'Mutual fund investments are subject to market risks, read all scheme related documents carefully. This report is for information only and is not investment advice.';
}
function htmlBody(name) {
  return '<div style="font-family:Arial,sans-serif;color:#1d1d1f;max-width:560px;line-height:1.55">' +
    '<p style="font-family:Georgia,serif;font-size:22px;letter-spacing:4px;margin:0">SAMRIV</p><p style="font-size:10px;letter-spacing:3px;color:#A27A3A;margin:0 0 18px">CAPITAL SERVICES</p>' +
    '<p>Dear ' + esc(name.split(' ')[0]) + ',</p><p>Thank you for using the SAMRIV portfolio review. <b>Your report is attached as a PDF.</b></p>' +
    '<p>We would be happy to walk you through it. Reply to this email or <a href="https://wa.me/918690442078">WhatsApp us on +91 86904 42078</a>.</p>' +
    '<p>Warm regards,<br>Team SAMRIV Capital Services<br><span style="color:#6e6e73">AMFI Registered Mutual Fund Distributor | ARN-327357</span></p>' +
    '<p style="font-size:11px;color:#8e887e">Mutual fund investments are subject to market risks, read all scheme related documents carefully. This report is for information only and is not investment advice.</p></div>';
}
function rateOk(phone) {
  var cache = CacheService.getScriptCache(), k = 'r_' + phone, n = Number(cache.get(k) || 0);
  if (n >= 6) return false;
  cache.put(k, String(n + 1), 3600);
  return true;
}
function sheet(props) {
  var id = props.getProperty('SHEET_ID'), ss;
  if (id) ss = SpreadsheetApp.openById(id);
  else { ss = SpreadsheetApp.create('SAMRIV Portfolio Reviews'); props.setProperty('SHEET_ID', ss.getId()); }
  var sh = ss.getSheetByName('Reviews');
  if (!sh) {
    sh = ss.insertSheet('Reviews');
    sh.appendRow(['Date', 'Name', 'Mobile', 'Email', 'Risk profile', 'Portfolio value (Rs)', 'Schemes', 'Equity %', 'Health score', 'Schemes needing action', 'Top insight', 'Report emailed to client']);
    sh.setFrozenRows(1);
  }
  return sh;
}
function riskSheet(props) {
  sheet(props);  // makes sure the spreadsheet exists
  var ss = SpreadsheetApp.openById(props.getProperty('SHEET_ID')), sh = ss.getSheetByName('Risk profiles');
  if (!sh) { sh = ss.insertSheet('Risk profiles'); sh.appendRow(['Date', 'Name', 'Mobile', 'Risk profile', 'Capacity %', 'Attitude %', 'Knowledge %', 'Report no.']); sh.setFrozenRows(1); }
  return sh;
}
function goalSheet(props) {
  sheet(props);  // makes sure the spreadsheet exists
  var ss = SpreadsheetApp.openById(props.getProperty('SHEET_ID')), sh = ss.getSheetByName('Goal plans');
  if (!sh) { sh = ss.insertSheet('Goal plans'); sh.appendRow(['Date', 'Name', 'Mobile', 'Email', 'Goals', 'Goal list', 'Total SIP / month (Rs)', 'One-time today (Rs)', 'Report no.']); sh.setFrozenRows(1); }
  return sh;
}
function whatsapp(props, name, phone, s) {
  var token = props.getProperty('WA_TOKEN'), pid = props.getProperty('WA_PHONE_ID'), to = props.getProperty('WA_TO'), tpl = props.getProperty('WA_TEMPLATE');
  if (!token || !pid || !to || !tpl) return 'skipped';
  var res = UrlFetchApp.fetch('https://graph.facebook.com/v20.0/' + pid + '/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify({ messaging_product: 'whatsapp', to: to, type: 'template', template: { name: tpl, language: { code: 'en' }, components: [{ type: 'body', parameters: [
      { type: 'text', text: name }, { type: 'text', text: phone }, { type: 'text', text: String(s.riskProfile || '-') }, { type: 'text', text: String(s.healthScore || '-') }] }] } })
  });
  return res.getResponseCode() < 300 ? 'sent' : 'failed: ' + res.getResponseCode();
}


/* ======================= Leads + follow-up ======================= */
// Call-back form on the website
function lead(props, d) {
  var name = clean(d.name, 80), phone = String(d.phone || '').replace(/\D/g, '').slice(-10), email = clean(d.email, 120);
  if (!name || !/^[6-9]\d{9}$/.test(phone)) return { ok: false, error: 'invalid details' };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) email = '';
  if (!rateOk(phone)) return { ok: false, error: 'too many requests' };
  var src = clean(d.source, 40) || 'Website', details = clean(d.details, 600);
  var notify = props.getProperty('NOTIFY_EMAIL') || 'samrivcapital@gmail.com';
  GmailApp.sendEmail(notify, 'New call-back request: ' + name + ' (' + phone + ')', 'Name: ' + name + '\nMobile: ' + phone + (email ? '\nEmail: ' + email : '') + '\nFrom: ' + src + '\n' + details +
    '\n\nCall or WhatsApp: https://wa.me/91' + phone, { name: 'SAMRIV Website' });
  addLead(props, src, name, phone, email, details);
  return { ok: true };
}
function leadsSheet(props) {
  sheet(props);  // makes sure the spreadsheet exists
  var ss = SpreadsheetApp.openById(props.getProperty('SHEET_ID')), sh = ss.getSheetByName('Leads');
  if (!sh) {
    sh = ss.insertSheet('Leads', 0);
    sh.appendRow(['Date', 'Source', 'Name', 'Mobile', 'Email', 'Details', 'Status', 'Follow-up email 1', 'Follow-up email 2', 'Notes', 'WhatsApp link']);
    sh.setFrozenRows(1);
    sh.getRange('G2:G').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['New', 'Contacted', 'Meeting fixed', 'Became client', 'Not interested', 'Stop emails'], true).build());
  }
  return sh;
}
// one row per lead in "Leads" + WhatsApp alert to SAMRIV's own phone
function addLead(props, source, name, phone, email, details) {
  try {
    leadsSheet(props).appendRow([new Date(), source, name, "'" + phone, email || '', clean(details, 600), 'New', '', '', '', 'https://wa.me/91' + phone]);
  } catch (err) {}
  try { waAlert(props, 'New lead (' + source + '): ' + name + ', ' + phone + (details ? ' - ' + clean(details, 200) : '') + ' | wa.me/91' + phone); } catch (err) {}
}
// free WhatsApp message to your own number through CallMeBot (https://www.callmebot.com/blog/free-api-whatsapp-messages/)
function waAlert(props, text) {
  var to = props.getProperty('CALLMEBOT_PHONE'), key = props.getProperty('CALLMEBOT_KEY');
  if (!to || !key) return 'skipped';
  var r = UrlFetchApp.fetch('https://api.callmebot.com/whatsapp.php?phone=' + encodeURIComponent(to) + '&text=' + encodeURIComponent(text) + '&apikey=' + encodeURIComponent(key), { muteHttpExceptions: true });
  return r.getResponseCode() < 300 ? 'sent' : 'failed: ' + r.getResponseCode();
}
// every morning: day-2 and day-7 emails to leads with an email whose Status is still "New"
function followUps() {
  var props = PropertiesService.getScriptProperties();
  if (String(props.getProperty('FOLLOWUPS') || '').toLowerCase() === 'off') return 'paused';
  var sh = leadsSheet(props), rows = sh.getDataRange().getValues(), now = new Date(), sent = 0, notify = props.getProperty('NOTIFY_EMAIL') || 'samrivcapital@gmail.com';
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i], email = String(r[4] || '').trim(), status = String(r[6] || 'New');
    if (!email || status !== 'New' || !(r[0] instanceof Date)) continue;
    var days = (now - r[0]) / 86400000, first = String(r[2] || '').split(' ')[0] || 'there';
    if (days >= 2 && !r[7]) {
      GmailApp.sendEmail(email, 'Any questions about your ' + String(r[1]).toLowerCase() + '?', fu1(first, r[1]), { name: SENDER_NAME, replyTo: notify, htmlBody: fuHtml(fu1(first, r[1])) });
      sh.getRange(i + 1, 8).setValue(new Date()); sent++;
    } else if (days >= 7 && r[7] && !r[8]) {
      GmailApp.sendEmail(email, 'A free 15-minute call with SAMRIV', fu2(first), { name: SENDER_NAME, replyTo: notify, htmlBody: fuHtml(fu2(first)) });
      sh.getRange(i + 1, 9).setValue(new Date()); sent++;
    }
    if (sent >= 40) break;
  }
  return sent + ' follow-up emails sent';
}
function fu1(first, source) {
  return 'Dear ' + first + ',\n\nThank you for using the SAMRIV ' + String(source).toLowerCase() + ' on samriv.in.\n\n' +
    'If anything in it was unclear, or you would like us to walk you through it, simply reply to this email or WhatsApp us on +91 86904 42078. ' +
    'Our Chartered Accountant team will be happy to help, free of charge.\n\n' + FU_SIGN;
}
function fu2(first) {
  return 'Dear ' + first + ',\n\nA short note to say we are here when you are ready.\n\n' +
    'In a free 15-minute call we can look at your goals, your current funds and the next steps, with no obligation. ' +
    'Reply with a convenient time, or WhatsApp us on +91 86904 42078.\n\n' + FU_SIGN;
}
var FU_SIGN = 'Warm regards,\nTeam SAMRIV Capital Services\nAMFI Registered Mutual Fund Distributor | ARN-327357\n' + 'https://samriv.in\n\n' +
  'Mutual fund investments are subject to market risks, read all scheme related documents carefully.\nTo stop these emails, just reply "stop".';
function fuHtml(text) {
  return '<div style="font-family:Arial,sans-serif;color:#1d1d1f;max-width:560px;line-height:1.55">' +
    '<p style="font-family:Georgia,serif;font-size:22px;letter-spacing:4px;margin:0">SAMRIV</p><p style="font-size:10px;letter-spacing:3px;color:#A27A3A;margin:0 0 18px">CAPITAL SERVICES</p>' +
    esc(text).replace(/\n\n/g, '</p><p>').replace(/\n/g, '<br>').replace(/^/, '<p>') + '</p></div>';
}
// run once from the editor: follow-up emails every morning around 10 am
function setupFollowUpTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'followUps') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('followUps').timeBased().everyDays(1).atHour(10).inTimezone('Asia/Kolkata').create();
  leadsSheet(PropertiesService.getScriptProperties());
  return 'Follow-up emails will run every morning at about 10 am IST. The "Leads" tab is ready.';
}

/* ======================= Newsletter ======================= */
var SITE = 'https://samriv.in';
function subscribe(props, d) {
  var name = clean(d.name, 80), email = clean(d.email, 120).toLowerCase().trim(), freq = d.freq === 'daily' ? 'Daily' : 'Weekly';
  var topics = clean((d.topics || []).join(', '), 200);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'invalid email' };
  if (!rateOk('nl_' + email)) return { ok: false, error: 'too many requests' };
  var sh = subscribers(props), rows = sh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][2]).toLowerCase() === email) {
      sh.getRange(i + 1, 4, 1, 3).setValues([[freq, topics, 'Active']]);
      return { ok: true, already: true };
    }
  }
  sh.appendRow([new Date(), name, email, freq, topics, 'Active']);
  var notify = props.getProperty('NOTIFY_EMAIL') || 'samrivcapital@gmail.com';
  GmailApp.sendEmail(email, 'Welcome to the SAMRIV newsletter', 'Hi ' + (name || 'there') + ',\n\nThank you for subscribing. You will get the SAMRIV market update ' + freq.toLowerCase() + ', in plain words.\n\nRead today\'s update: ' + SITE + '/market-update.html\n\nTo stop, just reply "unsubscribe".\n\nTeam SAMRIV Capital Services\nAMFI Registered Mutual Fund Distributor | ARN-327357', { name: SENDER_NAME, replyTo: notify });
  GmailApp.sendEmail(notify, 'New newsletter subscriber: ' + (name || email), 'Name: ' + name + '\nEmail: ' + email + '\nFrequency: ' + freq + '\nTopics: ' + topics, { name: 'SAMRIV Website' });
  return { ok: true };
}
function subscribers(props) {
  sheet(props);  // makes sure the spreadsheet exists
  var ss = SpreadsheetApp.openById(props.getProperty('SHEET_ID')), sh = ss.getSheetByName('Subscribers');
  if (!sh) { sh = ss.insertSheet('Subscribers'); sh.appendRow(['Date', 'Name', 'Email', 'Frequency', 'Topics', 'Status (Active / Stopped)']); sh.setFrozenRows(1); }
  return sh;
}
// Emails the latest market update to subscribers. Weekly subscribers get it on Saturdays; daily subscribers every run.
function sendNewsletter() {
  var props = PropertiesService.getScriptProperties();
  var d = JSON.parse(UrlFetchApp.fetch(SITE + '/data/daily/latest.json?t=' + Date.now()).getContentText());
  if (props.getProperty('NL_LAST') === d.date) return 'already sent for ' + d.date;
  var sat = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'u') === '6';
  var pc = function (v) { return v == null ? '–' : (v > 0 ? '+' : '') + v.toFixed(2) + '%'; };
  var col = function (v) { return v == null ? '#8e887e' : v >= 0 ? '#1e7b34' : '#c0392b'; };
  var rows = d.pulse.map(function (p) { return '<tr><td style="padding:6px 0;border-bottom:1px solid #eee">' + esc(p.n) + '</td><td align="right" style="color:' + col(p['1d']) + '">' + pc(p['1d']) + '</td><td align="right" style="color:' + col(p['1m']) + '">' + pc(p['1m']) + '</td><td align="right" style="color:' + col(p['1y']) + '">' + pc(p['1y']) + '</td></tr>'; }).join('');
  var s = d.spot;
  var html = '<div style="font-family:Arial,sans-serif;color:#1d1d1f;max-width:600px;line-height:1.55">' +
    '<p style="font-family:Georgia,serif;font-size:22px;letter-spacing:4px;margin:0">SAMRIV</p><p style="font-size:10px;letter-spacing:3px;color:#A27A3A;margin:0 0 18px">CAPITAL SERVICES · MARKET UPDATE · ' + esc(d.date) + '</p>' +
    '<h2 style="font-family:Georgia,serif;font-weight:normal;margin:0 0 6px">' + esc(d.head) + '.</h2><p style="color:#57534d">' + esc(d.lines.join(' ')) + '</p>' +
    '<table width="100%" style="border-collapse:collapse;font-size:14px"><tr style="color:#8e887e;font-size:12px"><td>Index</td><td align="right">1 day</td><td align="right">1 month</td><td align="right">1 year</td></tr>' + rows + '</table>' +
    (s ? '<h3 style="font-family:Georgia,serif;font-weight:normal;margin:22px 0 4px">Sector spotlight: ' + esc(s.n) + '</h3><p style="color:#57534d;margin:0">' + esc(s.what) + ' What moves it: ' + esc(s.drivers) + '</p><p>1 month <b style="color:' + col(s['1m']) + '">' + pc(s['1m']) + '</b> · 1 year <b style="color:' + col(s['1y']) + '">' + pc(s['1y']) + '</b></p>' : '') +
    '<p style="background:#f4ede1;padding:12px 14px;border-radius:10px"><b style="color:#A27A3A">SAMRIV tip:</b> ' + esc(d.tip) + '</p>' +
    '<p><a href="' + SITE + '/market-update.html?d=' + d.date + '" style="color:#A27A3A">Read the full update on samriv.in</a> · <a href="https://wa.me/918690442078" style="color:#A27A3A">WhatsApp SAMRIV</a></p>' +
    '<p style="font-size:11px;color:#8e887e">You get this because you subscribed on samriv.in. Reply "unsubscribe" to stop. AMFI Registered Mutual Fund Distributor, ARN-327357. Mutual fund investments are subject to market risks, read all scheme related documents carefully. Past performance is not indicative of future returns.</p></div>';
  var list = subscribers(props).getDataRange().getValues().slice(1).filter(function (r) { return /active/i.test(r[5]) && (r[3] === 'Daily' || sat); });
  var left = MailApp.getRemainingDailyQuota(), sent = 0;
  list.forEach(function (r) { if (sent < left - 5) { GmailApp.sendEmail(r[2], 'SAMRIV market update: ' + d.head, d.caption, { name: SENDER_NAME, htmlBody: html }); sent++; } });
  props.setProperty('NL_LAST', d.date);
  return 'sent to ' + sent + ' of ' + list.length;
}
// Run once from the editor: sends the newsletter every morning at about 8 am IST (weekly subscribers only on Saturdays).
function setupNewsletterTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'sendNewsletter') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sendNewsletter').timeBased().everyDays(1).atHour(8).inTimezone('Asia/Kolkata').create();
  return 'newsletter trigger set';
}

/* ======================= Setup checks (run from the editor) ======================= */
// 1) Run testSetup once: it asks for Gmail / Sheets / external-request permission and checks everything.
function testSetup() {
  var p = PropertiesService.getScriptProperties();
  Logger.log('ANTHROPIC_API_KEY: ' + (p.getProperty('ANTHROPIC_API_KEY') ? 'set' : 'MISSING – add it in Project Settings → Script properties'));
  var L = latest(); Logger.log('AMFI latest: ' + (L.ok ? JSON.parse(Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(L.gz), 'application/x-gzip')).getDataAsString()).length + ' open-ended schemes' : L.error));
  var y = new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10), N = navOn(y);
  Logger.log('AMFI history ' + y + ': ' + (N.ok ? Object.keys(JSON.parse(Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(N.gz), 'application/x-gzip')).getDataAsString())).length + ' schemes' : N.error));
  var C = claude(p, { prompt: 'Reply with {"ok": true}', effort: 'low' }); Logger.log('Claude: ' + JSON.stringify(C));
  Logger.log('Lead email + sheet: ' + JSON.stringify(submit(p, { client: { name: 'Setup Test', phone: '9999999999', email: Session.getEffectiveUser().getEmail() }, sendToClient: false, leadText: 'Setup test lead – you can ignore this.', summary: { riskProfile: 'Moderate', healthScore: 70 } })));
}
