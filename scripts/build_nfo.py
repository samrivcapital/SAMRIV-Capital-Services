#!/usr/bin/env python3
"""NFO tracker data for the Knowledge Centre (data/nfo.json).

Lists mutual fund schemes launched in the last 120 days (first NAV date), from AMFI records via the open
api.tigzig.com MF API: category, fund house, riskometer, benchmark, fund managers, expense ratio, fund size
and the change in NAV since launch. Regular plan, growth option, one row per scheme.
Runs nightly in .github/workflows/update-fund-data.yml. Keeps the old file if the API is down.
"""
import datetime as dt, json, os, re, sys, urllib.request, urllib.parse

API = 'https://api.tigzig.com/mf/v1/'
OUT = os.path.join(os.path.dirname(__file__), '..', 'data', 'nfo.json')
DAYS = 120


def get(path, **q):
    url = API + path + ('?' + urllib.parse.urlencode(q) if q else '')
    req = urllib.request.Request(url, headers={'User-Agent': 'samriv-site-builder/1.0'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def kind(r):
    g, c, t = (r.get('group') or ''), (r.get('category_sub') or ''), (r.get('scheme_type') or '')
    cat = r.get('category') or ''
    if 'Index Funds' in cat:
        return 'Index fund' + (' (debt)' if 'Debt' in c else ' (hybrid)' if 'Hybrid' in c else '')
    if 'Fixed Term' in c:
        return 'Fixed maturity plan (FMP)'
    if 'Fund of Funds' in c:
        return 'Fund of funds'
    if 'ETF' in c or 'Exchange Traded' in cat:
        return 'ETF'
    return {'Equity Scheme': 'Equity', 'Debt Scheme': 'Debt', 'Hybrid Scheme': 'Hybrid'}.get(g, 'Other')


def clean(name):
    n = re.sub(r'\s*[-–]\s*(Regular|Growth|Direct)\b.*$', '', name, flags=re.I)          # "X Fund - Regular Plan - Growth"
    n = re.sub(r'\s+(Regular\s+(Plan\s*)?)?Growth(\s+Option)?\s*$', '', n, flags=re.I)      # "X Fund Regular Growth"
    n = re.sub(r'\s+Regular(\s+Plan)?\s*$', '', n, flags=re.I)
    n = n.strip(' -')
    if n.isupper():   # "BANK OF INDIA VALUE FUND" -> "Bank Of India Value Fund", keep short codes like ELSS / ETF
        n = ' '.join(w if len(w) <= 4 and w not in ('FUND', 'BANK', 'OF', 'AND', 'THE', 'PLAN') else w.capitalize() for w in n.split()).replace(' Of ', ' of ').replace(' And ', ' and ')
        n = re.sub(r'\b(Of|And|The)\b', lambda m: m.group(0).lower(), n)
        n = n[0].upper() + n[1:]
    return n


def main():
    since = (dt.date.today() - dt.timedelta(days=DAYS)).isoformat()
    rows, off = [], 0
    while True:
        d = get('search', first_date_from=since, plan='regular', option='growth', limit=100, offset=off)
        rows += d.get('results', [])
        off += 100
        if off >= d.get('total_matches', 0) or not d.get('results'):
            break
    codes = [str(r['scheme_code']) for r in rows]
    det, nav = {}, {}
    for i in range(0, len(codes), 50):
        part = ','.join(codes[i:i + 50])
        for x in get('details', schemes=part, view='compact').get('data', []):
            det[str(x['scheme_code'])] = x
        for x in get('schemes/details', schemes=part).get('schemes', []):
            pts = [p for p in x.get('data', []) if p.get('nav')]
            if pts:
                nav[str(x['scheme_code'])] = (pts[0], pts[-1])
    try:   # which schemes the Fund lookup page knows (data/funds.json is built just before this script)
        known = {r[0] for r in json.load(open(os.path.join(os.path.dirname(OUT), 'funds.json')))['funds']}
    except Exception:
        known = set()
    funds = []
    for r in rows:
        c = str(r['scheme_code']); x = det.get(c, {}); ad = x.get('amfi_daily') or {}; sd = x.get('ssd') or {}; te = x.get('ter') or {}
        n = nav.get(c)
        ret = round((n[1]['nav'] / n[0]['nav'] - 1) * 100, 2) if n and n[0]['nav'] else None
        funds.append({
            'code': int(c), 'name': clean(x.get('fund_name_latest') or r['scheme_name']), 'amc': re.sub(r'\s*Mutual Fund$', '', r.get('amc') or ''),
            'kind': kind(r), 'cat': r.get('category_sub') or '', 'open': 'Close ended' not in (r.get('scheme_type') or '') and 'Close' not in (r.get('scheme_type') or ''),
            'launch': r.get('first_date'), 'risk': ad.get('riskometer'), 'bench': ad.get('benchmark'),
            'aum': round(ad['fund_aum_cr_all_plans'], 1) if ad.get('fund_aum_cr_all_plans') else None,
            'mgr': [m.get('name') for m in (sd.get('fund_managers') or []) if m.get('name')][:3],
            'ter': te.get('regular') if te.get('regular') and te.get('regular') <= 3 else None,   # above SEBI's cap = a data error
            'nav0': n[0]['nav'] if n else None, 'nav': n[1]['nav'] if n else None,
            'navDate': n[1]['date'] if n else None, 'ret': ret, 'lookup': int(c) in known,
        })
    funds.sort(key=lambda f: f['launch'] or '', reverse=True)
    out = {'built': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), 'since': since, 'days': DAYS, 'funds': funds}
    json.dump(out, open(OUT, 'w'), separators=(',', ':'), ensure_ascii=False)
    print('nfo.json:', len(funds), 'schemes launched since', since)


if __name__ == '__main__':
    try:
        main()
    except Exception as e:   # never fail the whole data job because of this
        print('NFO tracker not updated:', e, file=sys.stderr)
