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
  // "rehost": [from, to] moves file links to the AMC's own allowed address, e.g. mahindramanulife.com -> www.mahindramanulife.com
  const add = (u, t) => { if (a.rehost && String(u).startsWith(a.rehost[0])) u = a.rehost[1] + String(u).slice(a.rehost[0].length); try { u = new URL(u, a.page).href; } catch (e) { return; } if (FILE.test(u) && !seen.has(u)) { seen.add(u); res.files.push({ u, t: (t || '').replace(/\s+/g, ' ').trim().slice(0, 140) }); } };
  p.on('requestfailed', r => { try { blocked.add(new URL(r.url()).hostname); } catch (e) {} });
  p.on('response', async r => {
    const ct = r.headers()['content-type'] || ''; if (!/json|text\/plain|xml/.test(ct)) return;
    let t = ''; try { t = await r.text(); } catch (e) { return; }
    // find ".xlsx"/".zip" first and walk back to the start of the link – a plain pattern search is very slow on long encrypted text
    const re = /\.(?:xlsx?|xlsb|zip)(?:\?[^"'\s<>]{0,300})?/gi, stop = /["'\s<>]/; let m, k = 0;
    while ((m = re.exec(t)) && k++ < 5000) { let i = m.index; const lim = Math.max(0, i - 400); while (i > lim && !stop.test(t[i - 1])) i--; if (i > lim || i === 0) add(t.slice(i, m.index + m[0].length).replace(/\\\//g, '/'), 'api'); }
  });
  try {
    await p.goto(a.page, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await p.waitForLoadState('networkidle', { timeout: 25000 }).catch(() => {});
    await p.waitForTimeout(2500);
    // AMC-specific steps from scripts/xray_amcs.json, e.g. open a section or choose from a dropdown
    // "$m1" = name of last month ("$s1" = "Nov"), "$y1" = its year, "$f1" = its financial year ("2026-27"; "$F1" = "2026-2027"), "$m2"/"$y2"/"$f2" = the month before
    const MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const ago = n => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - n); return d; };
    // "$f1" = Indian financial year of that month, e.g. "2026-27"
    const fy = d => { const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; return y + '-' + String((y + 1) % 100).padStart(2, '0'); };
    const tok = v => String(v).replace(/\$m(\d)/g, (_, n) => MN[ago(+n).getMonth()]).replace(/\$y(\d)/g, (_, n) => String(ago(+n).getFullYear())).replace(/\$f(\d)/g, (_, n) => fy(ago(+n))).replace(/\$s(\d)/g, (_, n) => MN[ago(+n).getMonth()].slice(0, 3)).replace(/\$F(\d)/g, (_, n) => fy(ago(+n)).replace(/-(\d\d)$/, (_, z) => '-' + String(+fy(ago(+n)).slice(0, 4) + 1)));
    const collect = async () => (await p.$$eval('a', as => as.map(x => [x.href || '', (x.textContent || '') + ' ' + (x.closest('tr,li') ? (x.closest('tr,li').textContent || '').slice(0, 160) : '')]))).forEach(([u, t]) => add(u, t));
    for (const st of a.steps || []) {
      if (process.env.XR_DEBUG) console.error(new Date().toISOString().slice(11, 19), JSON.stringify(st).slice(0, 70));
      try {
        if (st.click) await p.getByText(tok(st.click), { exact: !!st.exact }).first().click({ timeout: 5000 });
        if (st.select) await p.locator(st.select).first().selectOption({ label: tok(st.option) }, { timeout: 5000 });
        if (st.reload) { await p.goto(a.page, { waitUntil: 'domcontentloaded', timeout: 60000 }); await p.waitForLoadState('networkidle', { timeout: 25000 }).catch(() => {}); }
        if (st.key) await p.keyboard.press(st.key);
        if (st.press) await p.locator(tok(st.press)).first().click({ timeout: 5000, force: !!st.force });
        // "grab": click every matching download button and note the Excel file it asks for (the file itself is not opened here)
        // "each": open a dropdown, choose every scheme in turn and press its download button; only the file's address is kept
        if (st.each) {
          const skip = st.skip ? new RegExp(st.skip, 'i') : null;
          await p.locator(st.each).first().click({ timeout: 5000 }); await p.waitForTimeout(1200);
          const names = [...new Set((await p.locator(st.options).allInnerTexts()).map(x => x.trim()).filter(x => x && x.length < 120 && (!st.match || new RegExp(st.match).test(x)) && !(skip && skip.test(x))))];
          await p.keyboard.press('Escape'); await p.locator(st.each).first().click({ timeout: 3000 }).catch(() => {});
          for (const nm of names.slice(0, +process.env.XR_EACH_LIMIT || 999)) {
            if (st.pause) await p.waitForTimeout(st.pause);            // be gentle with sites that slow down after quick requests
            for (let tries = 0; tries < 2; tries++) {
              try {
                const opt = p.locator(st.options).filter({ hasText: new RegExp('^\\s*' + nm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$') }).first();
                if (!(await opt.isVisible().catch(() => false))) { await p.locator(st.each).first().click({ timeout: 6000, force: true }); await p.waitForTimeout(700); }
                await opt.evaluate(e => { e.scrollIntoView({ block: 'center' }); e.click(); });   // the list scrolls inside a small box
                // wait until the file row shows this scheme, e.g. "Bandhan Small Cap Fund 30 November 2026"
                await p.waitForFunction(n => [...document.querySelectorAll('body *')].some(e => !e.children.length && (e.textContent || '').trim().startsWith(n + ' ') && /\d{4}\s*$/.test(e.textContent || '')), nm, { timeout: 12000 });
                await p.waitForTimeout(300);
                const [d] = await Promise.all([p.waitForEvent('download', { timeout: 12000 }).catch(() => null), p.locator(st.download).first().click({ timeout: 6000, force: true })]);
                if (d) { add(d.url() + '#f=' + d.suggestedFilename(), d.suggestedFilename()); await d.cancel().catch(() => {}); break; }
              } catch (e) { if (process.env.XR_DEBUG) console.error('each', nm, String(e.message).split('\n').slice(0, 2).join(' / ')); }
              await p.keyboard.press('Escape').catch(() => {}); await p.waitForTimeout(1000);
            }
          }
        }
        if (st.grab) {
          let loc = p.locator(st.grab); if (st.match) loc = loc.filter({ hasText: new RegExp(tok(st.match), 'i') });
          const n = Math.min(await loc.count(), st.max || 12);
          for (let i = 0; i < n; i++) {
            const el = loc.nth(i), t = (await el.innerText({ timeout: 2000 }).catch(() => '')).trim();
            const got = new Promise(done => { const h = r => { if (FILE.test(r.url())) { ctx.off('request', h); done(r.url()); } }; ctx.on('request', h); setTimeout(() => { ctx.off('request', h); done(null); }, 8000); });
            await el.click({ timeout: 5000, force: true }).catch(() => {});
            const u = await got; if (u) add(u, t);
            for (const pg of ctx.pages()) if (pg !== p) await pg.close().catch(() => {});
          }
        }
        await p.waitForTimeout(st.wait || 3000);
        await collect();
      } catch (e) { if (process.env.XR_DEBUG) console.error("step", JSON.stringify(st).slice(0, 80), String(e.message).split("\n")[0]); }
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
    const kill = setTimeout(() => c.kill('SIGKILL'), (a.timeout || 95) * 1000);
    c.on('exit', code => { clearTimeout(kill); running--;
      if (!fs.existsSync(path.join(out, a.id + '.json'))) fs.writeFileSync(path.join(out, a.id + '.json'), JSON.stringify({ id: a.id, files: [], err: 'page did not finish loading in ' + (a.timeout || 95) + ' seconds' }));
      const r = JSON.parse(fs.readFileSync(path.join(out, a.id + '.json')));
      console.log(String(r.files.length).padStart(4) + ' links  ' + a.id + (r.err ? '  (' + r.err + ')' : ''));
      next(); });
  };
  for (let k = 0; k < 6; k++) next();
}
