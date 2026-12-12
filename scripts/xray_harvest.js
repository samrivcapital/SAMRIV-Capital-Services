// Fund X-Ray link finder. Opens every AMC's portfolio-disclosure page (scripts/xray_amcs.json) in a headless
// browser and saves the Excel/zip links it finds – in the page and in the data the page loads – to <outdir>/<id>.json.
// Each AMC runs in its own process with a hard time limit, so one slow site cannot stop the rest.
// Usage: node scripts/xray_harvest.js <outdir> [id ...]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const REG = JSON.parse(fs.readFileSync(path.join(__dirname, 'xray_amcs.json')));
const FILE = /\.(xlsx?|xlsb|zip)(\?|$|#|&)/i;

async function one(a, out) {
  const res = { id: a.id, page: a.page, files: [], err: null, blocked: [] };
  if (!/^https?:/.test(a.page || '')) { res.err = 'no portfolio page listed on AMFI'; return res; }
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const b = await chromium.launch(proxy ? { proxy: { server: proxy } } : {});
  const ctx = await b.newContext({ ignoreHTTPSErrors: true }), p = await ctx.newPage(), seen = new Set(), blocked = new Set();
  const add = (u, t) => { try { u = new URL(u, a.page).href; } catch (e) { return; } if (FILE.test(u) && !seen.has(u)) { seen.add(u); res.files.push({ u, t: (t || '').replace(/\s+/g, ' ').trim().slice(0, 140) }); } };
  p.on('requestfailed', r => { try { blocked.add(new URL(r.url()).hostname); } catch (e) {} });
  p.on('response', async r => {
    const ct = r.headers()['content-type'] || ''; if (!/json|text\/plain|xml/.test(ct)) return;
    let t = ''; try { t = await r.text(); } catch (e) { return; }
    (t.match(/[^"'\s<>]+\.(?:xlsx?|xlsb|zip)(?:\?[^"'\s<>]*)?/gi) || []).slice(0, 5000).forEach(u => add(u.replace(/\\\//g, '/'), 'api'));
  });
  try {
    await p.goto(a.page, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await p.waitForLoadState('networkidle', { timeout: 25000 }).catch(() => {});
    await p.waitForTimeout(2500);
    // AMC-specific steps from scripts/xray_amcs.json, e.g. open a section or choose from a dropdown
    // "$m1" = name of last month, "$y1" = its year, "$m2"/"$y2" = the month before, and so on
    const MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const ago = n => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - n); return d; };
    const tok = v => String(v).replace(/\$m(\d)/g, (_, n) => MN[ago(+n).getMonth()]).replace(/\$y(\d)/g, (_, n) => String(ago(+n).getFullYear()));
    const collect = async () => (await p.$$eval('a', as => as.map(x => [x.href || '', (x.textContent || '') + ' ' + (x.closest('tr,li') ? (x.closest('tr,li').textContent || '').slice(0, 160) : '')]))).forEach(([u, t]) => add(u, t));
    for (const st of a.steps || []) {
      try {
        if (st.click) await p.getByText(tok(st.click), { exact: !!st.exact }).first().click({ timeout: 5000 });
        if (st.select) await p.locator(st.select).first().selectOption({ label: tok(st.option) });
        if (st.press) await p.locator(st.press).first().click({ timeout: 5000 });
        await p.waitForTimeout(st.wait || 3000);
        await collect();
      } catch (e) {}
    }
    // many AMC pages show the files only after a tab such as "Monthly Portfolio" is clicked
    if (!(a.steps || []).length) for (const re of [/monthly\s*portfolio/i, /portfolio\s*disclosure/i, /^\s*monthly\s*$/i, /scheme\s*portfolio/i, /^\s*portfolio\s*$/i]) {
      const loc = p.locator('a:not([href$=".pdf"]):not([href$=".xlsx"]):not([href$=".xls"]),button,[role=tab],li').filter({ hasText: re });
      const n = Math.min(await loc.count().catch(() => 0), 3);
      for (let i = 0; i < n; i++) { try { const el = loc.nth(i); const t = (await el.innerText({ timeout: 1000 })).trim(); if (t.length > 60) continue; await el.click({ timeout: 3000 }); await p.waitForTimeout(2500); } catch (e) {} }
    }
    const links = await p.$$eval('a', as => as.map(x => [x.href || x.getAttribute('href') || '', (x.textContent || '') + ' ' + (x.getAttribute('title') || '') + ' ' +
      (x.closest('tr,li') ? (x.closest('tr,li').textContent || '').slice(0, 160) : '')]));
    links.forEach(([u, t]) => add(u, t));
  } catch (e) { res.err = String(e.message || e).split('\n')[0].slice(0, 160); }
  res.blocked = [...blocked];
  fs.writeFileSync(path.join(out, a.id + '.json'), JSON.stringify(res));
  await b.close();
}

if (process.argv[2] === '--one') {
  const a = REG.find(x => x.id === process.argv[4]);
  one(a, process.argv[3]).then(() => process.exit(0), () => process.exit(1));
} else {
  const out = process.argv[2], only = process.argv.slice(3); fs.mkdirSync(out, { recursive: true });
  const q = REG.filter(a => ['generic', 'trust'].includes(a.mode) && (!only.length || only.includes(a.id)));
  let running = 0, i = 0;
  const next = () => {
    if (i >= q.length) { if (!running) process.exit(0); return; }
    const a = q[i++]; running++;
    const c = spawn(process.execPath, [__filename, '--one', out, a.id], { stdio: 'ignore' });
    const kill = setTimeout(() => c.kill('SIGKILL'), 95000);
    c.on('exit', code => { clearTimeout(kill); running--;
      if (!fs.existsSync(path.join(out, a.id + '.json'))) fs.writeFileSync(path.join(out, a.id + '.json'), JSON.stringify({ id: a.id, files: [], err: 'page did not finish loading in 95 seconds' }));
      const r = JSON.parse(fs.readFileSync(path.join(out, a.id + '.json')));
      console.log(String(r.files.length).padStart(4) + ' links  ' + a.id + (r.err ? '  (' + r.err + ')' : ''));
      next(); });
  };
  for (let k = 0; k < 6; k++) next();
}
