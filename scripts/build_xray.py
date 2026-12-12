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
        'Dynamic Asset Allocation', 'Multi Asset Allocation', 'Equity Savings', 'Conservative Hybrid', 'Index Funds']
HYBRID = {'Aggressive Hybrid', 'Balanced Advantage', 'Dynamic Asset Allocation', 'Multi Asset Allocation', 'Equity Savings', 'Conservative Hybrid'}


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


AMCS = [
    # id, display name, name used in data/funds.json, source
    ('invesco', 'Invesco Mutual Fund', 'Invesco', src_invesco),
    ('motilal', 'Motilal Oswal Mutual Fund', 'Motilal Oswal', src_motilal),
    ('ppfas', 'PPFAS Mutual Fund', 'PPFAS', src_ppfas),
]


# ---------------------------------------------------------------- helpers ------------------
def norm(s):
    s = s.lower().replace('&', ' and ').replace('flexicap', 'flexi cap').replace('midcap', 'mid cap').replace('smallcap', 'small cap') \
        .replace('largecap', 'large cap').replace('multicap', 'multi cap')
    s = re.sub(r'\b(fund|scheme|the|an|open ended|plan)\b', ' ', s)
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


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
def build(cache, only=None):
    os.makedirs(cache, exist_ok=True)
    funds, catinfo, nav_asof = load_funds()
    by_amc = {}
    for f in funds:
        by_amc.setdefault(f['amc'], []).append(f)
    idx_path = os.path.join(OUT, 'index.json')
    index = json.load(open(idx_path)) if os.path.exists(idx_path) else {'amcs': []}
    keep = {a['id']: a for a in index.get('amcs', [])}
    problems = []
    cat_groups = {}

    for amc_id, amc_name, funds_name, src in AMCS:
        if only and amc_id not in only:
            continue
        try:
            months = src(cache)
        except Exception as e:
            problems.append(f'{amc_name}: download failed – {e}')
            continue
        if not months:
            problems.append(f'{amc_name}: no monthly portfolio found')
            continue
        cur_k = max(months)
        prev_k = prev_key(cur_k)
        cur, prev = [], []
        try:
            for p in months[cur_k]:
                cur += parse_file(p)
            for p in months.get(prev_k, []):
                prev += parse_file(p)
        except Exception as e:
            problems.append(f'{amc_name}: could not read the file – {e}')
            continue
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
                'id': slug(f['name']), 'name': f['name'], 'amc': amc_id, 'amcName': amc_name, 'cat': cat,
                'group': 'Hybrid' if cat in HYBRID else 'Equity', 'code': f['code'], 'month': cur_k,
                'prevMonth': prev_k if p else None, 'aum': r2(s['aum_lakh'] / 100, 0),
                'nav': f.get('nav'), 'navDate': f.get('date'),
                'ret': {k: f.get(k) for k in ('1m', '3m', '6m', '1y', '3y', '5y')},
                'catRet': {k: (ci.get('avg') or {}).get(k) for k in ('1m', '3m', '6m', '1y', '3y', '5y')},
                'alloc': a, 'stocks': len(eq_rows),
                'top5': r2(sum(r[3] or 0 for r in top[:5])), 'top10': r2(sum(r[3] or 0 for r in top[:10])),
                'rows': rows,
            }
            out_schemes.append(obj)
            cat_groups.setdefault((cur_k, cat), []).append(obj)
        d = os.path.join(OUT, cur_k, 'amc')
        os.makedirs(d, exist_ok=True)
        json.dump({'amc': amc_id, 'name': amc_name, 'month': cur_k, 'prevMonth': prev_k, 'schemes': out_schemes},
                  open(os.path.join(d, amc_id + '.json'), 'w'), separators=(',', ':'))
        keep[amc_id] = {'id': amc_id, 'name': amc_name, 'month': cur_k,
                        'schemes': [{'id': o['id'], 'name': o['name'], 'cat': o['cat']} for o in out_schemes]}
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
    a = ap.parse_args()
    probs = build(a.cache, set(x for x in a.only.split(',') if x))
    with open(os.path.join(a.cache, 'problems.txt'), 'w') as f:
        f.write('\n'.join(probs))
