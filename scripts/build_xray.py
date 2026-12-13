"""Fund X-Ray: monthly portfolios of equity and hybrid schemes, and what each fund bought and sold.

Runs from GitHub Actions (update-xray.yml) between the 5th and 15th of every month. For each AMC it
downloads the latest monthly portfolio disclosure and the one before it, reads every scheme
(scripts/xray_parse.py), compares the two months stock by stock and writes small JSON files that
xray.html reads:

  data/xray/index.json              AMCs, schemes, categories and months available
  data/xray/<month>/amc/<id>.json   every equity/hybrid scheme of one AMC, with its stock-level changes
  data/xray/<month>/cat/<slug>.json the same schemes grouped by SEBI category, across AMCs

A month is only replaced when the new files pass sanity checks; otherwise the last good month stays.
Usage: python3 scripts/build_xray.py [--cache DIR] [--only amc1,amc2]
"""
import argparse
import datetime as dt
import difflib
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.error
import urllib.request

sys.path.insert(0, os.path.dirname(__file__))
from xray_parse import parse_file  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'data', 'xray')
UA = 'SAMRIV-FundXRay/1.0 (+https://samriv.in)'
MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
MON3 = [m[:3] for m in MONTHS]

# Categories shown in Fund X-Ray (SEBI equity and hybrid categories). Arbitrage is left out: its stock
# positions are hedged with futures, so "buying" there is not a view on the stock.
CATS = ['Large Cap', 'Mid Cap', 'Small Cap', 'Large & Mid Cap', 'Multi Cap', 'Flexi Cap', 'Focused', 'Value', 'Contra',
        'Dividend Yield', 'ELSS (Tax Saver)', 'Sectoral & Thematic', 'Aggressive Hybrid', 'Balanced Advantage',
        'Dynamic Asset Allocation', 'Multi Asset Allocation', 'Equity Savings', 'Conservative Hybrid', 'Balanced Hybrid', 'Index Funds']
HYBRID = {'Aggressive Hybrid', 'Balanced Advantage', 'Dynamic Asset Allocation', 'Multi Asset Allocation', 'Equity Savings', 'Conservative Hybrid', 'Balanced Hybrid'}


def get(url, path=None, data=None, headers=None, tries=3):
    h = {'User-Agent': UA, 'Accept': '*/*'}
    h.update(headers or {})
    for i in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers=h)
            with urllib.request.urlopen(req, timeout=90) as r:
                body = r.read()
            if path:
                with open(path, 'wb') as f:
                    f.write(body)
            return body
        except urllib.error.HTTPError as e:  # refused or missing: trying again will not help
            if e.code < 500 or i == tries - 1:
                raise RuntimeError(f'{url}: HTTP {e.code}')
            time.sleep(3 * (i + 1))
        except Exception as e:  # network hiccup: wait and try again
            if i == tries - 1:
                raise RuntimeError(f'{url}: {e}')
            time.sleep(3 * (i + 1))


def mkey(y, m):
    return f'{y:04d}-{m:02d}'


def prev_key(k):
    y, m = map(int, k.split('-'))
    return mkey(y - 1, 12) if m == 1 else mkey(y, m - 1)


# ---------------------------------------------------------------- AMC sources --------------
# Each source returns {month_key: [local file paths]} for the two latest months it publishes.

def src_ppfas(cache):
    html = get('https://amc.ppfas.com/downloads/portfolio-disclosure/').decode('utf-8', 'ignore')
    found = {}
    for href in re.findall(r'href="([^"]*PPFAS_Monthly_Portfolio_Report_([A-Za-z]+)_\d+_(\d{4})\.xlsx?[^"]*)"', html):
        url, mon, yr = href
        if mon.capitalize() not in MONTHS:
            continue
        k = mkey(int(yr), MONTHS.index(mon.capitalize()) + 1)
        found.setdefault(k, urllib.parse.urljoin('https://amc.ppfas.com/', url))
    out = {}
    for k in sorted(found)[-2:]:
        p = os.path.join(cache, f'ppfas_{k}.xlsx')
        if not os.path.exists(p):
            get(found[k], p)
        out[k] = [p]
    return out


def src_invesco(cache):
    today = dt.date.today()
    files = {}
    for yr in (today.year, today.year - 1):
        for cls in ('equity', 'hybrid'):
            try:
                lst = json.loads(get(f'https://www.invescomutualfund.com/api/CompleteMonthlyHoldings?year={yr}&classification={cls}'))
            except Exception:
                continue
            for f in lst:
                for i, m in enumerate(MON3):
                    u = f.get(m + 'Url')
                    if u:
                        files.setdefault(mkey(yr, i + 1), {})[f['Name'].strip()] = u
    out = {}
    for k in sorted(files)[-2:]:
        paths = []
        for n, u in files[k].items():
            p = os.path.join(cache, 'invesco_' + k + '_' + re.sub(r'[^A-Za-z0-9]+', '_', n) + '.xlsx')
            if not os.path.exists(p):
                get(u, p)
            paths.append(p)
        out[k] = paths
    return out


def src_motilal(cache):
    api = 'https://www.motilaloswalmf.com/content/aem-cloud-dept-backend-motilal-oswal/api/search-documents.json?year=&category=month%20end%20portfolio&month=&type=mf'
    txt = get(api).decode('utf-8', 'ignore')
    found = {}
    for path in set(re.findall(r'/content/dam/[^"]*?Scheme Portfolio Details[^"]*?\.xlsx', txt)):
        m = re.search(r'Details\s+([A-Za-z]+)\s+(20\d\d)', path)
        if not m:
            continue
        mon = m.group(1)[:3].capitalize()
        if mon not in MON3:
            continue
        found.setdefault(mkey(int(m.group(2)), MON3.index(mon) + 1), 'https://www.motilaloswalmf.com' + urllib.parse.quote(path))
    out = {}
    for k in sorted(found)[-2:]:
        p = os.path.join(cache, f'motilal_{k}.xlsx')
        if not os.path.exists(p):
            get(found[k], p)
        out[k] = [p]
    return out


def src_mirae(cache, amc, harvest_dir):
    """Mirae lists only 10 files on the page; its own download service returns the full list."""
    body = json.dumps({'request': {'modulename': 'portfolio_tab1', 'pgno': 1, 'pgsize': 600}}).encode()
    txt = get('https://www.miraeassetmf.co.in/AjaxService/GetDownloadsData', data=body, headers={'Content-Type': 'application/json'}).decode('utf-8', 'ignore')
    files = [{'u': urllib.parse.urljoin('https://www.miraeassetmf.co.in/', u), 't': ''} for u in set(re.findall(r'[^"\\]+\.xlsx', txt))]
    return src_generic(cache, amc, harvest_dir, files)


def src_uti(cache, amc, harvest_dir):
    """UTI: its download form calls a public service that returns the consolidated zip for a year and month."""
    today = dt.date.today()
    files = []
    for back in range(1, 6):
        y, m = today.year, today.month - back
        while m < 1:
            y, m = y - 1, m + 12
        try:
            d = json.loads(get(f'https://www.utimf.com/api/get-consolidate-portfolio-disclosure?year={y}&month={MONTHS[m - 1]}'))
        except Exception:
            continue
        for r in d.get('rows', []):
            files.append({'u': r.get('url') or r.get('doc'), 't': f"{r.get('name', '')} {MONTHS[m - 1]} {y}"})
    return src_generic(cache, amc, harvest_dir, files)


def src_franklin(cache, amc, harvest_dir):
    """Franklin Templeton: its literature feed lists each month's portfolio; files are served under /download."""
    txt = get('https://www.franklintempletonindia.com/api/literature/v1/responseLitJson?type=report').decode('utf-8', 'ignore')
    files = []
    for href, desc in re.findall(r'"literatureHref"\s*:\s*"(/en-in/monthly-portfolio-dsclr/[^"]+)".{0,400}?"description"\s*:\s*"([^"]*)"', txt):
        files.append({'u': 'https://www.franklintempletonindia.com/download' + href, 't': desc})
    return src_generic(cache, amc, harvest_dir, files)


def src_hsbc(cache, amc, harvest_dir):
    """HSBC: the information library lists one file per scheme in folders named document-DDMMYYYY (links have no .xlsx ending)."""
    html = get('https://www.assetmanagement.hsbc.co.in/en/mutual-funds/investor-resources/information-library').decode('utf-8', 'ignore')
    files = []
    for folder, name in set(re.findall(r'-/media/files/attachments/india/mutual-funds/portfolios/document-(\d{8})/([a-z0-9-]+)', html, re.I)):
        if re.search(r'fortnight|fmp|tracking', name, re.I):
            continue
        u = f'https://www.assetmanagement.hsbc.co.in/-/media/files/attachments/india/mutual-funds/portfolios/document-{folder}/{name}?f=.xlsx'
        files.append({'u': u, 't': f'{folder[:2]}-{folder[2:4]}-{folder[4:]}'})
    return src_generic(cache, amc, harvest_dir, files)


def src_trust(cache, amc, harvest_dir):
    """Trust MF names monthly portfolio files by upload time (Port_YYYYMMDDhhmmss.xlsx), uploaded early in the next month."""
    hp = os.path.join(harvest_dir or '', amc['id'] + '.json')
    if not harvest_dir or not os.path.exists(hp):
        raise RuntimeError('portfolio page was not checked')
    files = []
    for f in json.load(open(hp)).get('files', []):
        m = re.search(r'/Port_(\d{4})(\d{2})(\d{2})\d*\.xlsx', f['u'])
        if not m:
            continue
        y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
        real = f"https://www.trustmf.com/Content/{m.group(1)}/{m.group(2)}/Monthly%20" + f['u'].split('/')[-1]
        if d > 20:                                       # uploaded late in the month: not a month-end portfolio
            continue
        y, mo = (y - 1, 12) if mo == 1 else (y, mo - 1)
        files.append({'u': real, 't': f'Monthly portfolio {MONTHS[mo - 1]} {y}'})
    return src_generic(cache, amc, harvest_dir, files)


def src_quant(cache, amc, harvest_dir):
    """quant: the disclosures page asks a service for each category; "Monthly Portfolio" returns the consolidated files."""
    files = []
    for yr in (dt.date.today().year, dt.date.today().year - 1):
        try:
            txt = get('https://quantmutual.com/statutorydisclosures.aspx/displaydisclouser', data=("{id:'%d',cat:'Monthly Portfolio'}" % yr).encode(),
                      headers={'Content-Type': 'application/json; charset=utf-8'}).decode('utf-8', 'ignore')
        except Exception:
            continue
        for path in set(re.findall(r"/Admin/disclouser/[^\\\"']+?\.xlsx?", txt)):
            files.append({'u': 'https://quantmutual.com' + path, 't': ''})
    return src_generic(cache, amc, harvest_dir, files)


def src_abakkus(cache, amc, harvest_dir):
    """Abakkus: the disclosures page carries its full document list as JSON ("verticals-data"), titled by date."""
    html = get('https://www.abakkusmf.com/statutory-disclosures.html').decode('utf-8', 'ignore')
    m = re.search(r'<script id="verticals-data" type="application/json">(.*?)</script>', html, re.S)
    files = []
    for vt in (json.loads(m.group(1)) if m else []):
        if not vt.get('title', '').startswith('Monthly Portfolio'):
            continue
        for sec in vt.get('sections') or []:
            for sub in sec.get('subSections') or []:
                for it in sub.get('items') or []:
                    u = (it.get('downloadMedia') or {}).get('url') or it.get('downloadUrl')
                    if u:
                        files.append({'u': urllib.parse.urljoin('https://www.abakkusmf.com/', u), 't': it.get('title', '')})
    # names vary ("Abakkus_MF_October_31_2026"); the item title "October 31, 2026" carries the month
    for f in files:
        f['u'] += ('&' if '?' in f['u'] else '?') + 'm=' + re.sub(r'[^A-Za-z0-9]+', '_', f['t'])
    return src_generic(cache, amc, harvest_dir, files)


def src_lic(cache, amc, harvest_dir):
    """LIC MF: the "Consolidated portfolio" tab returns that month's equity and debt portfolio files (type 639 = monthly)."""
    today = dt.date.today()
    files = []
    for back in range(1, 5):
        y, m = today.year, today.month - back
        while m < 1:
            y, m = y - 1, m + 12
        try:
            html = get('https://www.licmf.com/downloads/consolidated-portfolio-files', data=f'id=639&month={m}&year={y}'.encode(),
                       headers={'Content-Type': 'application/x-www-form-urlencoded'}).decode('utf-8', 'ignore')
        except Exception:
            continue
        for href in set(re.findall(r'href="([^"]+\.xlsx?)"', html)):
            files.append({'u': urllib.parse.urljoin('https://www.licmf.com/', urllib.parse.quote(href)), 't': f'{MONTHS[m - 1]} {y}'})
    return src_generic(cache, amc, harvest_dir, files)


def src_choice(cache, amc, harvest_dir):
    """Choice MF: a service lists each scheme's monthly report with its date; files are on doc.choicemf.com."""
    d = json.loads(get('https://choicemf.com/api/monthly-portfolio-report/portfolio-website-list', data=b'{}', headers={'Content-Type': 'application/json'}))
    files = []
    for sch in (d.get('body') or {}).get('data', []):
        for r in sch.get('reports', []):
            y, m = int(r['report_date'][:4]), int(r['report_date'][5:7])
            files.append({'u': 'https://doc.choicemf.com/' + urllib.parse.quote(r['file_path']) + '?m=' + MONTHS[m - 1] + f'_{y}', 't': f'{MONTHS[m - 1]} {y}'})
    return src_generic(cache, amc, harvest_dir, files)


def src_generic(cache, amc, harvest_dir, files=None):
    """Any AMC: links found on its page by scripts/xray_harvest.js; take the latest month that has files and the month before."""
    import zipfile
    from xray_pick import pick
    if files is not None:
        h = {'files': files}
    else:
        hp = os.path.join(harvest_dir or '', amc['id'] + '.json')
        if not harvest_dir or not os.path.exists(hp):
            raise RuntimeError('portfolio page was not checked')
        h = json.load(open(hp))
    if not h.get('files') and amc.get('page', '').startswith('http'):
        # the browser timed out or found nothing: read the page's own HTML for file links
        try:
            html = get(amc['page']).decode('utf-8', 'ignore').replace('\\/', '/')
            links = set(re.findall(r'(?:href|src|url)\s*[=:]\s*["\']([^"\']+\.(?:xlsx?|xlsb|zip)(?:\?[^"\']*)?)', html, re.I))
            links |= set(re.findall(r'https?://[^"\'\s<>]+\.(?:xlsx?|xlsb|zip)', html, re.I))
            h = {'files': [{'u': urllib.parse.urljoin(amc['page'], u.replace('&amp;', '&')), 't': ''} for u in links], 'err': h.get('err')}
        except Exception:
            pass
    if not h.get('files'):
        raise RuntimeError(h.get('err') or 'no Excel or zip files found on the portfolio page (the page may need a click, or the files are PDFs)')
    today = dt.date.today()
    cands = []
    for back in range(1, 5):
        y, m = today.year, today.month - back
        while m < 1:
            y, m = y - 1, m + 12
        cands.append((y, m))
    cur = next(((y, m) for y, m in cands if pick(h['files'], y, m)), None)
    if not cur:
        raise RuntimeError('no monthly portfolio file for the last 4 months could be recognised among %d file links' % len(h['files']))
    prev = (cur[0] - 1, 12) if cur[1] == 1 else (cur[0], cur[1] - 1)
    out = {}
    for (y, m) in (cur, prev):
        urls = pick(h['files'], y, m)[:150]
        paths, fails = [], 0
        for u in urls:
            if fails >= 6 and not paths:
                break                                          # the AMC refuses downloads: stop early
            u = re.sub(r'/href=/?u0027/', '/', u)          # some pages escape their links oddly
            base = urllib.parse.unquote(u.split('?')[0].split('#')[0].split('/')[-1])
            if 'filepath=' in u:                               # e.g. download-doc?filepath=<storage address of the file>
                base = urllib.parse.unquote(u.split('filepath=')[-1].split('&')[0].split('#')[0]).split('/')[-1]
            elif 'file=' in u:                                 # e.g. viewfile.php?file=Monthly-Portfolio.xlsx
                base = urllib.parse.unquote(u.split('file=')[-1].split('&')[0])
            fn = os.path.join(cache, amc['id'] + '_' + mkey(y, m) + '_' + re.sub(r'[^A-Za-z0-9.]+', '_', base)[-90:])
            try:
                if not os.path.exists(fn):
                    get(u, fn)
            except Exception:
                fails += 1
                continue
            if open(fn, 'rb').read(2) == b'PK' and zipfile.is_zipfile(fn) and not re.search(r'\.xls[xb]?$', fn, re.I):
                with zipfile.ZipFile(fn) as z:
                    is_xlsx = '[Content_Types].xml' in z.namelist()
                if is_xlsx:                                     # an Excel file served without its .xlsx ending
                    import shutil
                    if not os.path.exists(fn + '.xlsx'):
                        shutil.copyfile(fn, fn + '.xlsx')
                    paths.append(fn + '.xlsx')
                    continue
            if fn.lower().endswith('.zip') or (open(fn, 'rb').read(2) == b'PK' and zipfile.is_zipfile(fn) and not re.search(r'\.xls[xb]?$', fn, re.I)):
                d = fn + '_x'
                if not os.path.isdir(d):
                    with zipfile.ZipFile(fn) as z:
                        z.extractall(d)
                for root_, _, fs in os.walk(d):
                    paths += [os.path.join(root_, f) for f in fs if re.search(r'\.xls[xb]?$', f, re.I)]
            else:
                paths.append(fn)
        if paths:
            out[mkey(y, m)] = paths
    if mkey(*cur) not in out:
        raise RuntimeError('monthly portfolio files were found but could not be downloaded')
    return out


UPLOADS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'xray-uploads')


def uploaded(amc):
    """Files SAMRIV uploaded by hand for AMCs whose websites block automatic downloads: xray-uploads/<amc id>/."""
    d = os.path.join(UPLOADS, amc['id'])
    if not os.path.isdir(d):
        return []
    return [os.path.join(d, f) for f in sorted(os.listdir(d)) if re.search(r'\.(xlsx?|xlsb|zip)$', f, re.I)]


def file_month(path):
    """Portfolio month of a file: from its name, else from the 'as on <date>' line near the top of its sheets."""
    import pandas as pd
    from xray_pick import matches_month
    today = dt.date.today()
    cands = []
    for back in range(1, 8):                       # a portfolio is always for a past month
        y, m = today.year, today.month - back
        while m < 1:
            y, m = y - 1, m + 12
        cands.append((y, m))
    name = os.path.basename(path)
    for y, m in cands:
        if matches_month(name, y, m):
            return mkey(y, m)
    if path.lower().endswith('.zip'):
        return None
    try:
        from xray_parse import _engine
        sheets = pd.read_excel(path, sheet_name=None, header=None, nrows=15, engine=_engine(path))
    except Exception:
        return None
    for df in list(sheets.values())[:4]:
        text = ' '.join(str(v) for v in df.values.ravel() if str(v) != 'nan')
        # only the statement date ("Portfolio as on November 30, 2026"), not maturity or other dates
        for snip in re.findall(r'(?i)(?:as\s+(?:on|at)|ended|ending|for the month of)\s*[:\-]?\s*(.{0,30})', text):
            for y, m in cands:
                if matches_month(snip, y, m):
                    return mkey(y, m)
    return None


def src_manual(cache, amc, files):
    """Hand-uploaded files: the latest month found and the month before it.
    A zip may hold several months (e.g. "Oct-Nov 2026"), so each file inside is dated on its own
    (its name, folder or "as on" line); the zip's own name is used only for files with no date at all."""
    import zipfile
    by = {}
    for f in files:
        k = file_month(f)
        if f.lower().endswith('.zip'):
            d = os.path.join(cache, amc['id'] + '_upload_' + re.sub(r'[^A-Za-z0-9]+', '_', os.path.basename(f)))
            if not os.path.isdir(d):
                with zipfile.ZipFile(f) as z:
                    z.extractall(d)
            for root_, _, fs in os.walk(d):
                for x in fs:
                    if not re.search(r'\.xls[xb]?$', x, re.I):
                        continue
                    full = os.path.join(root_, x)
                    rel = os.path.relpath(full, d)                     # folder names count, e.g. "November 2026/…"
                    kk = file_month(full)
                    if not kk:
                        from xray_pick import matches_month
                        kk = next((mkey(y, m) for y, m in _recent() if matches_month(rel, y, m)), None) or k
                    if kk:
                        by.setdefault(kk, []).append(full)
        elif k:
            by.setdefault(k, []).append(f)
    if not by:
        raise RuntimeError('uploaded files found in xray-uploads/%s, but the month could not be read from them' % amc['id'])
    cur = max(by)
    y, m = int(cur[:4]), int(cur[5:])
    prev = mkey(y - 1, 12) if m == 1 else mkey(y, m - 1)
    return {k: v for k, v in by.items() if k in (cur, prev)}


def _recent():
    today = dt.date.today()
    out = []
    for back in range(1, 8):
        y, m = today.year, today.month - back
        while m < 1:
            y, m = y - 1, m + 12
        out.append((y, m))
    return out


SPECIAL = {'invesco': src_invesco, 'motilal': src_motilal, 'ppfas': src_ppfas}
SPECIAL_H = {'mirae': src_mirae, 'uti': src_uti, 'franklin': src_franklin, 'hsbc': src_hsbc, 'trust': src_trust, 'quant': src_quant, 'abakkus': src_abakkus, 'lic': src_lic, 'choice': src_choice}
AMCS = [a for a in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'xray_amcs.json')))]


# ---------------------------------------------------------------- helpers ------------------
def strip_former(s):
    return re.sub(r'(?i)\s*\(\s*(formerly|erstwhile|earlier)[^)]*\)?', '', s or '').strip()


def norm(s):
    s = strip_former(s).lower().replace('&', ' and ').replace('flexicap', 'flexi cap').replace('midcap', 'mid cap').replace('smallcap', 'small cap') \
        .replace('largecap', 'large cap').replace('multicap', 'multi cap')
    s = re.sub(r'\b(fund|scheme|the|an|open ended|plan)\b', ' ', s)
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


KEEP_UP = {'SBI', 'ELSS', 'ETF', 'PSU', 'ESG', 'MNC', 'BFSI', 'DSP', 'HDFC', 'ICICI', 'UTI', 'LIC', 'NJ', 'IT', 'FOF', 'BSE', 'NSE', 'US', 'PPFAS', 'BAF', 'II', 'III', 'S&P', 'NASDAQ', 'TMT', 'CPSE', 'PSE', 'MNC', 'BOI', 'BNP', 'HSBC', 'ITI', 'JM'}


def nice(name):
    """AMFI writes some names in capitals ("SBI FLEXICAP FUND"); show them as "SBI Flexicap Fund"."""
    name = re.sub(r'^([A-Za-z]+)\s+-\s+', r'\1 ', strip_former(name)).rstrip('.').strip()
    name = re.sub(r'(?i)\btrustmf\b', 'TRUSTMF', name)
    name = re.sub(r'(?i)\bMahindraManulife\b', 'Mahindra Manulife', name)
    name = re.sub(r'(?i)\b360 one\b', '360 ONE', name)
    name = re.sub(r'^BANDHAN\b', 'Bandhan', name)
    letters = [c for c in name if c.isalpha()]
    if not letters or sum(c.isupper() for c in letters) / len(letters) < 0.8:
        return name
    name = ' '.join(w if w in KEEP_UP else w.capitalize() if w.isalpha() else '-'.join(x if x in KEEP_UP else x.capitalize() for x in w.split('-')) for w in name.split(' '))
    name = re.sub(r'^BANDHAN\b', 'Bandhan', name)                  # AMFI sometimes writes the AMC name in capitals
    return re.sub(r'(?i)\b360 one\b', '360 ONE', name)


def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')


def r2(x, n=2):
    return None if x is None else round(x, n)


def load_funds():
    d = json.load(open(os.path.join(ROOT, 'data', 'funds.json')))
    cols = d['cols']
    rows = [dict(zip(cols, f)) for f in d['funds']]
    return rows, d.get('categories', {}), d.get('asOf')


def match_scheme(name, amc_funds):
    if not amc_funds:
        return None
    n = norm(name)
    best = max(amc_funds, key=lambda f: difflib.SequenceMatcher(None, n, norm(f['name'])).ratio())
    score = difflib.SequenceMatcher(None, n, norm(best['name'])).ratio()
    return best if score >= 0.82 else None


def split_like(q0, q1, p0, p1):
    """True when a quantity change looks like a split/bonus rather than buying (weight barely moved)."""
    if not q0 or not q1 or not p0:
        return False
    r = q1 / q0
    for k in (2, 3, 4, 5, 10, 1.5, 1.25, 1.2, 4 / 3, 0.5, 0.2, 0.1):
        if abs(r / k - 1) < 0.015:
            return abs((p1 or 0) / p0 - 1) < 0.25
    return False


def compare(cur, prev):
    """Stock-level rows for one scheme: this month vs last month (Indian and foreign equity only)."""
    eq = ('equity', 'foreign')
    a = {h['isin']: h for h in prev['holdings'] if h['sec'] in eq and h['isin']} if prev else {}
    b = {h['isin']: h for h in cur['holdings'] if h['sec'] in eq and h['isin']}
    rows = []
    for isin in set(a) | set(b):
        h0, h1 = a.get(isin), b.get(isin)
        q0 = (h0 or {}).get('qty') or 0
        q1 = (h1 or {}).get('qty') or 0
        mv0 = (h0 or {}).get('mv') or 0
        mv1 = (h1 or {}).get('mv') or 0
        p0 = (h0 or {}).get('pct') or 0
        p1 = (h1 or {}).get('pct') or 0
        price = (mv1 / q1) if q1 else ((mv0 / q0) if q0 else 0)        # Rs lakh per share
        if prev is None:
            st, flow = 'H', 0
        elif not h0:
            st, flow = 'N', mv1
        elif not h1:
            st, flow = 'X', -mv0
        elif split_like(q0, q1, p0, p1):
            st, flow = 'H', 0
        else:
            flow = (q1 - q0) * price
            st = 'I' if q1 > q0 and flow > 0.5 else 'D' if q1 < q0 and flow < -0.5 else 'H'
            if st == 'H':
                flow = 0
        h = h1 or h0
        rows.append([h['name'], h['ind'] or 'Others', isin, r2(p1, 2), r2(p0, 2), r2(mv1 / 100, 2), r2(mv0 / 100, 2),
                     q1, q0, r2(flow / 100, 2), st])
    rows.sort(key=lambda r: -(r[3] or 0) if r[10] != 'X' else 1e9 - (r[4] or 0))
    return rows


def alloc(s):
    out = {'equity': 0, 'foreign': 0, 'debt': 0, 'other': 0, 'deriv': 0, 'cash': 0}
    for h in s['holdings']:
        out[h['sec']] = out.get(h['sec'], 0) + (h['pct'] or 0)
    return {k: round(v, 2) for k, v in out.items()}


def sane(schemes):
    bad = []
    for s in schemes:
        a = alloc(s)
        tot = sum(v for k, v in a.items() if k not in ('deriv', 'cash'))
        if not (40 <= tot <= 110):
            bad.append(f"{s['name']}: holdings add up to {tot:.0f}%")
    return bad


# ---------------------------------------------------------------- build --------------------
def build(cache, only=None, harvest_dir=None):
    os.makedirs(cache, exist_ok=True)
    funds, catinfo, nav_asof = load_funds()
    by_amc = {}
    for f in funds:
        by_amc.setdefault(f['amc'], []).append(f)
    idx_path = os.path.join(OUT, 'index.json')
    index = json.load(open(idx_path)) if os.path.exists(idx_path) else {'amcs': []}
    ids = {a['id'] for a in AMCS}
    keep = {a['id']: a for a in index.get('amcs', []) if a['id'] in ids}
    problems = []
    cat_groups = {}

    for amc in AMCS:
        amc_id, amc_name, funds_name = amc['id'], amc['name'], amc['funds']
        if only and amc_id not in only:
            continue
        if not funds_name:
            problems.append(f'{amc_name}: no equity or hybrid scheme in AMFI NAV data, skipped')
            continue
        try:
            up = uploaded(amc)
            months = src_manual(cache, amc, up) if up else SPECIAL[amc['mode']](cache) if amc['mode'] in SPECIAL else (SPECIAL_H[amc['mode']](cache, amc, harvest_dir) if amc['mode'] in SPECIAL_H else src_generic(cache, amc, harvest_dir))
        except Exception as e:
            problems.append(f'{amc_name}: download failed – {e}')
            continue
        if not months:
            problems.append(f'{amc_name}: no monthly portfolio found')
            continue
        cur_k = max(months)
        prev_k = prev_key(cur_k)
        cur, prev = [], []
        bad_files = 0
        for lst, key in ((cur, cur_k), (prev, prev_k)):
            for p in months.get(key, []):
                try:
                    lst += parse_file(p)
                except Exception:
                    bad_files += 1
        if bad_files:
            problems.append(f'{amc_name}: {bad_files} file(s) could not be opened')
        prev_by = {norm(s['name']): s for s in prev}
        schemes = []
        # one-to-one matching of file schemes to AMFI schemes (best scores first; ETFs only match ETFs)
        pairs = []
        for i, s in enumerate(cur):
            for f in by_amc.get(funds_name, []):
                if ('etf' in norm(s['name']).split()) != ('etf' in norm(f['name']).split()):
                    continue
                sc = difflib.SequenceMatcher(None, norm(s['name']), norm(f['name'])).ratio()
                if sc >= 0.82:
                    pairs.append((sc, i, f['code'], f))
        used_s, used_f, chosen = set(), set(), {}
        for sc, i, code, f in sorted(pairs, key=lambda x: -x[0]):
            if i in used_s or code in used_f:
                continue
            used_s.add(i); used_f.add(code); chosen[i] = f
        for i, s in enumerate(cur):
            f = chosen.get(i)
            if not f or f['cat'] not in CATS:
                continue
            a = alloc(s)
            if f['cat'] == 'Index Funds' and a['equity'] + a['foreign'] < 50:
                continue
            p = prev_by.get(norm(s['name']))
            if p is None:
                pm = difflib.get_close_matches(norm(s['name']), list(prev_by), n=1, cutoff=0.9)
                p = prev_by[pm[0]] if pm else None
            schemes.append((s, f, a, p))
        bad = sane([x[0] for x in schemes])
        if not schemes:
            problems.append(f'{amc_name}: no equity or hybrid schemes recognised in {cur_k}')
            continue
        if len(bad) > max(1, len(schemes) // 5):
            problems.append(f'{amc_name}: file looks wrong ({"; ".join(bad[:3])}) – kept the previous month')
            continue
        out_schemes = []
        for s, f, a, p in schemes:
            cat = f['cat']
            ci = catinfo.get(cat, {})
            rows = compare(s, p)
            eq_rows = [r for r in rows if r[10] != 'X']
            top = sorted(eq_rows, key=lambda r: -(r[3] or 0))
            obj = {
                'id': slug(f['name']), 'name': nice(f['name']), 'amc': amc_id, 'amcName': amc_name, 'cat': cat,
                'group': 'Hybrid' if cat in HYBRID else 'Equity', 'code': f['code'], 'month': cur_k,
                'prevMonth': prev_k if p else None, 'aum': r2(s['aum_lakh'] / 100, 0),
                'nav': f.get('nav'), 'navDate': f.get('date'),
                'ret': {k: f.get(k) for k in ('1m', '3m', '6m', '1y', '3y', '5y')},
                'catRet': {k: (ci.get('avg') or {}).get(k) for k in ('1m', '3m', '6m', '1y', '3y', '5y')},
                'alloc': a, 'stocks': len(eq_rows),
                'top5': r2(sum(r[3] or 0 for r in top[:5])), 'top10': r2(sum(r[3] or 0 for r in top[:10])),
                'rows': rows,
                # everything that is not a stock: bonds, money market, REITs/InvITs, fund units, gold, derivatives
                'other': [[h['name'], h['ind'], h['sec'], r2(h['pct'], 2), r2((h['mv'] or 0) / 100, 2)]
                          for h in sorted(s['holdings'], key=lambda h: -(h['pct'] or 0))
                          if h['sec'] not in ('equity', 'foreign') and h['isin']][:150],
            }
            out_schemes.append(obj)
            cat_groups.setdefault((cur_k, cat), []).append(obj)
        d = os.path.join(OUT, cur_k, 'amc')
        os.makedirs(d, exist_ok=True)
        json.dump({'amc': amc_id, 'name': amc_name, 'month': cur_k, 'prevMonth': prev_k, 'schemes': out_schemes},
                  open(os.path.join(d, amc_id + '.json'), 'w'), separators=(',', ':'))
        keep[amc_id] = {'id': amc_id, 'name': amc_name, 'month': cur_k,
                        'schemes': [{'id': o['id'], 'name': o['name'], 'cat': o['cat'], 'aum': o['aum']} for o in out_schemes]}
        print(f'{amc_name}: {cur_k}, {len(out_schemes)} schemes')

    # categories across AMCs (rebuilt from the AMC files of each AMC's latest month)
    months = sorted({a['month'] for a in keep.values()})
    for mk in months:
        groups = {}
        for a in keep.values():
            if a['month'] != mk:
                continue
            fp = os.path.join(OUT, mk, 'amc', a['id'] + '.json')
            if os.path.exists(fp):
                for o in json.load(open(fp))['schemes']:
                    groups.setdefault(o['cat'], []).append(o)
        d = os.path.join(OUT, mk, 'cat')
        os.makedirs(d, exist_ok=True)
        for cat, lst in groups.items():
            json.dump({'cat': cat, 'month': mk, 'schemes': lst}, open(os.path.join(d, slug(cat) + '.json'), 'w'), separators=(',', ':'))

    cats = {}
    for a in keep.values():
        for s in a['schemes']:
            cats.setdefault(s['cat'], set()).add(a['id'])
    index = {
        'built': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
        'latest': max(months) if months else None,
        'navAsOf': nav_asof,
        'amcs': sorted(keep.values(), key=lambda a: a['name']),
        'cats': [{'name': c, 'slug': slug(c), 'group': 'Hybrid' if c in HYBRID else 'Equity', 'amcs': len(v)}
                 for c, v in sorted(cats.items(), key=lambda kv: CATS.index(kv[0]))],
        'problems': problems,
    }
    os.makedirs(OUT, exist_ok=True)
    if os.path.exists(idx_path):   # keep the old timestamp when nothing changed, so the daily run makes no commit
        old = json.load(open(idx_path))
        if {k: v for k, v in old.items() if k != 'built'} == {k: v for k, v in index.items() if k != 'built'}:
            index['built'] = old.get('built', index['built'])
    json.dump(index, open(idx_path, 'w'), indent=1)
    # keep only the months in use, so the repository does not grow every month
    import shutil
    for name in os.listdir(OUT):
        if re.fullmatch(r'\d{4}-\d{2}', name) and name not in months:
            shutil.rmtree(os.path.join(OUT, name), ignore_errors=True)
    for p in problems:
        print('PROBLEM:', p)
    return problems


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--cache', default=os.path.join(os.environ.get('RUNNER_TEMP', '/tmp'), 'xray-cache'))
    ap.add_argument('--only', default='')
    ap.add_argument('--harvest', default='')
    a = ap.parse_args()
    probs = build(a.cache, set(x for x in a.only.split(',') if x), a.harvest or None)
    with open(os.path.join(a.cache, 'problems.txt'), 'w') as f:
        f.write('\n'.join(probs))
