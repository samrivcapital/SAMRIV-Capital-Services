"""Fund X-Ray extras, run after build_xray.py (update-xray.yml):

1. Market cap: tags every stock in data/xray/<month>/{amc,cat}/*.json with Large / Mid / Small cap,
   from AMFI's half-yearly list "Average Market Capitalization of listed companies" (SEBI categorisation).
   The tag is added as the 12th item of each holding row: 'L', 'M' or 'S' ('' when the stock is not on the list).
2. data/xray/meta.json, read by xray.js for the scheme report:
   - fund managers and benchmark of each scheme (AMFI scheme details, published by api.tigzig.com)
   - for the performance chart: an index fund that tracks the benchmark (its NAV is the benchmark line,
     official index values are not openly published) and the category average growth (data/funds.json)
If a source cannot be reached, the last saved values are kept.
Usage: python3 scripts/xray_meta.py
"""
import csv
import datetime as dt
import glob
import gzip
import io
import json
import os
import re
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
XR = os.path.join(ROOT, 'data', 'xray')
UA = {'User-Agent': 'SAMRIV-FundXRay/1.0'}
DETAILS = 'https://api.tigzig.com/mf/v1/download/scheme_details_latest.csv.gz'
CAP_URL = 'https://www.amfiindia.com/Themes/Theme1/downloads/AverageMarketCapitalization{d}.xlsx'


def get(url, timeout=120):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
        return r.read()


# ---------------------------------------------------------------- market cap
def cap_list():
    """Newest AMFI list that can be downloaded: ISIN -> 'L'/'M'/'S', and the date it is for."""
    import pandas as pd
    today = dt.date.today()
    for y in range(today.year, today.year - 3, -1):
        for d in (f'31Dec{y}', f'30Jun{y}', f'31December{y}', f'30June{y}'):
            try:
                raw = get(CAP_URL.format(d=d), 60)
            except Exception:
                continue
            if raw[:2] != b'PK':
                continue
            x = pd.read_excel(io.BytesIO(raw), header=None)
            hdr = next(i for i in range(10) if any('ISIN' == str(v).strip() for v in x.iloc[i]))
            cols = [str(v) for v in x.iloc[hdr]]
            ci = cols.index('ISIN')
            ki = next(i for i, c in enumerate(cols) if 'Categori' in c)
            out = {}
            for row in x.iloc[hdr + 1:].itertuples(index=False):
                isin, k = str(row[ci]).strip(), str(row[ki]).strip().lower()
                if re.match(r'^IN[EF]\w{9}$', isin) and k[:1] in 'lms':
                    out[isin] = k[0].upper()
            if len(out) > 1000:
                return out, d
    return None, None


def tag_caps(caps):
    n = 0
    for fp in glob.glob(os.path.join(XR, '*', 'amc', '*.json')) + glob.glob(os.path.join(XR, '*', 'cat', '*.json')):
        D = json.load(open(fp))
        changed = False
        for s in D.get('schemes', []):
            for r in s.get('rows', []):
                k = caps.get(r[2], '') if len(r) > 2 else ''
                if len(r) == 11:
                    r.append(k); changed = True
                elif len(r) > 11 and r[11] != k:
                    r[11] = k; changed = True
        if changed:
            json.dump(D, open(fp, 'w'), separators=(',', ':'), ensure_ascii=False)
            n += 1
    return n


# ---------------------------------------------------------------- managers, benchmark, chart lines
def index_key(bm):
    """'Nifty 500 TRI' -> 'nifty 500'; hybrid / debt benchmarks (CRISIL etc.) return None."""
    b = (bm or '').lower().replace('total return index', '').replace('tri', '')
    b = re.sub(r'\s+', ' ', re.sub(r'[()]', ' ', b)).strip(' -')
    if not b or not re.match(r'^(nifty|bse|s&p bse)\b', b) or re.search(r'debt|bond|gilt|liquid|crisil|composite|hybrid|arbitrage|equity savings|1d rate', b):
        return None
    return b.replace('s&p bse', 'bse')


def main():
    os.makedirs(XR, exist_ok=True)
    mp = os.path.join(XR, 'meta.json')
    old = json.load(open(mp)) if os.path.exists(mp) else {}
    caps, cap_date = None, None
    try:
        caps, cap_date = cap_list()
    except Exception as e:
        print('market cap list:', e)
    if caps:
        print('market cap list', cap_date, len(caps), 'stocks; files updated:', tag_caps(caps))
    else:
        print('PROBLEM: AMFI market cap list could not be downloaded; stocks keep their last tags')

    codes = set()
    for fp in glob.glob(os.path.join(XR, '*', 'amc', '*.json')):
        codes |= {x['code'] for x in json.load(open(fp)).get('schemes', []) if x.get('code')}
    funds = json.load(open(os.path.join(ROOT, 'data', 'funds.json')))
    cols = funds['cols']
    F = [dict(zip(cols, f)) for f in funds['funds']]

    det = {}
    try:
        raw = gzip.decompress(get(DETAILS))
        for r in csv.DictReader(io.StringIO(raw.decode('utf-8', 'ignore'))):
            try:
                det[int(r['scheme_code'])] = r
            except Exception:
                pass
    except Exception as e:
        print('PROBLEM: scheme details could not be downloaded:', e)

    def first_month(code):
        p = os.path.join(ROOT, 'data', 'nav', f'{code}.json')
        try:
            s = json.load(open(p))['s']
            return s[0][0] if s else '9999'
        except Exception:
            return '9999'

    # index funds (Regular, Growth) that can stand in for a benchmark
    index_funds = [f for f in F if re.search(r'index fund', f['name'], re.I)]
    proxy_cache = {}

    def proxy(key):
        if key in proxy_cache:
            return proxy_cache[key]
        pat = re.compile(r'(^|\s)' + re.escape(key).replace(r'\ ', r'\s*') + r'\s+index fund', re.I)
        c = [f for f in index_funds if pat.search(f['name'])]
        best = min(c, key=lambda f: first_month(f['code'])) if c else None
        proxy_cache[key] = (best['code'], best['name']) if best and first_month(best['code']) != '9999' else None
        return proxy_cache[key]

    schemes = old.get('schemes', {}) if not det else {}
    for code in sorted(codes):
        r = det.get(code)
        if not r:
            if str(code) in old.get('schemes', {}):
                schemes[str(code)] = old['schemes'][str(code)]
            continue
        mgr = [re.sub(r'\s*\(since.*?\)', '', m).strip() for m in (r.get('ssd_fund_managers') or '').split(';')]
        bm = (r.get('amfi_daily_benchmark') or r.get('ssd_benchmark_tier1_std') or '').strip()
        o = {'m': [m for m in mgr if m][:6], 'b': bm}
        k = index_key(bm)
        p = proxy(k) if k else None
        if p and p[0] != code:
            o['p'], o['pn'] = p
        schemes[str(code)] = o

    # month-end NAV for the performance chart (last 5 years), one small file per AMC plus one for benchmark funds
    def series(code):
        try:
            return json.load(open(os.path.join(ROOT, 'data', 'nav', f'{code}.json')))['s'][-61:]
        except Exception:
            return None
    pdir = os.path.join(XR, 'perf'); os.makedirs(pdir, exist_ok=True)
    bench = {}
    for fp in glob.glob(os.path.join(XR, '*', 'amc', '*.json')):
        D = json.load(open(fp)); amc = os.path.basename(fp)[:-5]; navs = {}
        for x in D.get('schemes', []):
            c = x.get('code'); sr = series(c) if c else None
            if sr: navs[str(c)] = sr
            p = schemes.get(str(c), {}).get('p')
            if p and str(p) not in bench:
                b = series(p)
                if b: bench[str(p)] = b
        json.dump(navs, open(os.path.join(pdir, amc + '.json'), 'w'), separators=(',', ':'))
    json.dump(bench, open(os.path.join(pdir, '_bench.json'), 'w'), separators=(',', ':'))
    # equity holdings of each scheme for the portfolio-overlap section of compare.html: data/xray/hold/<code>.json
    hdir = os.path.join(XR, 'hold'); os.makedirs(hdir, exist_ok=True)
    keep_h = set()
    for fp in glob.glob(os.path.join(XR, '*', 'amc', '*.json')):
        D = json.load(open(fp))
        for x in D.get('schemes', []):
            c = x.get('code')
            rows = [[r[2], r[0], round(r[3], 2)] for r in x.get('rows', []) if r[3] and r[3] > 0 and r[2]]
            if not c or not rows:
                continue
            rows.sort(key=lambda r: -r[2])
            json.dump({'m': x.get('month'), 'amc': x.get('amc'), 'id': x.get('id'), 'h': rows}, open(os.path.join(hdir, f'{c}.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
            keep_h.add(f'{c}.json')
    # code -> [amc id, scheme name, category] so the portfolio review can find holdings for any plan of a scheme
    names = {}
    try:
        for a in json.load(open(os.path.join(XR, 'index.json'))).get('amcs', []):
            for sc in a.get('schemes', []):
                names[sc['id']] = (a['id'], sc.get('name', ''), sc.get('cat', ''))
    except Exception:
        pass
    hidx = {}
    for f in keep_h:
        try:
            h = json.load(open(os.path.join(hdir, f)))
            nm = names.get(h.get('id'), (h.get('amc'), h.get('id'), ''))
            hidx[f[:-5]] = [nm[0], nm[1], nm[2]]
        except Exception:
            pass
    json.dump(hidx, open(os.path.join(hdir, '_index.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    keep_h.add('_index.json')
    for f in os.listdir(hdir):
        if f not in keep_h:
            os.remove(os.path.join(hdir, f))
    cats = {c: v['idx'][-61:] for c, v in funds.get('categories', {}).items() if v.get('idx')}
    out = {'built': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), 'capList': cap_date or old.get('capList'),
           'schemes': schemes, 'cats': cats}
    json.dump(out, open(mp, 'w'), separators=(',', ':'), ensure_ascii=False)
    print('meta.json:', len(schemes), 'schemes,', sum(1 for s in schemes.values() if s.get('m')), 'with managers,',
          sum(1 for s in schemes.values() if s.get('p')), 'with a benchmark line')


if __name__ == '__main__':
    sys.exit(main())
