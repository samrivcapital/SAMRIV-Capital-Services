#!/usr/bin/env python3
"""SAMRIV Exclusive – fund scorecard v2 (called by build_exclusive.py every night).

Every scheme is scored out of 100 inside its own category on 7 pillars (SAMRIV rules), using:
  * full NAV history (month-end, since launch / 2006) from AMFI via api.tigzig.com, cached in data/exclusive/navm.json
    and topped up each night with only the new days
  * the category index (average of all schemes in the category, monthly since 2013) from data/funds.json
  * the scheme's benchmark, through the index fund that tracks it (data/xray/meta.json "p")
  * AMC monthly portfolios (Fund X-Ray): holdings, cash, buying and selling, market-cap tags
  * scheme details (AUM, expense ratio, managers) from AMFI via api.tigzig.com
Outputs data/exclusive/picks.json (scorecard, funds that clear every check, illustrative allocations by risk level and goal, back-test).
"""
import datetime as dt, json, math, os, statistics as stt, sys, time, urllib.parse, urllib.request

ROOT = os.path.join(os.path.dirname(__file__), '..')
XR = os.path.join(ROOT, 'data', 'xray')
OUT = os.path.join(ROOT, 'data', 'exclusive')
API = 'https://api.tigzig.com/mf/v1/'

EQ_CATS = ['Large Cap', 'Large & Mid Cap', 'Multi Cap', 'Flexi Cap', 'Mid Cap', 'Small Cap', 'Focused', 'Value', 'Contra',
           'ELSS (Tax Saver)', 'Dividend Yield', 'Aggressive Hybrid', 'Balanced Advantage', 'Multi Asset Allocation', 'Equity Savings']
DEBT_CATS = ['Arbitrage', 'Liquid', 'Money Market', 'Ultra Short Duration', 'Short Duration', 'Corporate Bond', 'Banking & PSU', 'Dynamic Bond', 'Gilt']
PILLARS = [('cost', 'Cost & structure', 10), ('down', 'Downside & risk', 22), ('cons', 'Consistency', 22), ('ret', 'Long-term return', 3),
           ('size', 'Size & flows', 10), ('port', 'Portfolio quality', 13), ('people', 'People & process', 20)]
DEBT_PILLARS = [('cost', 'Cost', 20), ('down', 'Stability', 30), ('cons', 'Consistency', 30), ('ret', 'Return', 10), ('size', 'Size', 10)]
AUM_CAP = {'Mid Cap': 40000, 'Small Cap': 30000}
# Evidence score: weights chosen from SAMRIV's own back-test (7 dates, 2016-2022, next 3 years): expense ratio was the only
# steady predictor of future returns; 5-year consistency and information ratio helped a little; the risk checks are kept small.
EVIDENCE = [('ter', False, 35), ('beat5c', True, 20), ('beat3b', True, 10), ('ir', True, 10), ('dnc', False, 10), ('ulcer', False, 5), ('lr', True, 10)]
EVIDENCE_DEBT = [('ter', False, 50), ('beat5c', True, 25), ('ir', True, 15), ('lr', True, 10)]
OWN_NAV = [('dnc', False, 5), ('avgdd', False, 4), ('mdd', True, 4), ('sortino', True, 4), ('ulcer', False, 5), ('beat3b', True, 4), ('beat3c', True, 3),
           ('ybeat', True, 3), ('qbeat', True, 3), ('exsd', False, 3), ('ir', True, 3), ('alphaok', True, 3), ('lr', True, 3)]


def weighted(R, vs):
    ranks = [(pct_rank([r.get(v) for r in R], hb), w) for v, hb, w in vs]
    tot = sum(w for _, _, w in vs)
    return [sum((rk[i] if rk[i] is not None else 0.5) * w for rk, w in ranks) / tot * 100 for i in range(len(R))]


def get(path, **q):
    url = API + path + ('?' + urllib.parse.urlencode(q) if q else '')
    for i in range(3):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'samriv-site-builder/1.0'})
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.load(r)
        except Exception as e:
            if i == 2:
                raise
            time.sleep(3 * (i + 1))


def load(p, d=None):
    try:
        return json.load(open(p))
    except Exception:
        return d


def mean(xs):
    xs = [x for x in xs if x is not None]
    return sum(xs) / len(xs) if xs else None


def pct_rank(vals, hb=True):
    xs = sorted(v for v in vals if v is not None)
    if len(xs) < 2:
        return [0.5 if v is not None else None for v in vals]
    out = []
    for v in vals:
        if v is None:
            out.append(None); continue
        below = sum(1 for x in xs if x < v); eq = sum(1 for x in xs if x == v)
        p = (below + 0.5 * (eq - 1)) / (len(xs) - 1)
        out.append(p if hb else 1 - p)
    return out


# ---------------------------------------------------------------- NAV history cache (month-end)
def nav_history(codes):
    """code -> [[YYYY-MM, nav], ...] month-end, full history. Cached; only new days are fetched each night."""
    fp = os.path.join(OUT, 'navm.json')
    cache = load(fp, {})
    today = dt.date.today()
    full = [c for c in codes if str(c) not in cache]
    stale = [c for c in codes if str(c) in cache]
    def merge(code, pts):
        m = {k: v for k, v in cache.get(str(code), [])}
        for p in pts:
            if p.get('nav'):
                m[p['date'][:7]] = p['nav']        # data is in date order, so the last day of each month wins
        cache[str(code)] = sorted([k, v] for k, v in m.items())
    for i in range(0, len(full), 10):
        part = full[i:i + 10]
        try:
            for s in get('schemes/details', schemes=','.join(str(c) for c in part)).get('schemes', []):
                merge(s['scheme_code'], s.get('data', []))
        except Exception as e:
            print('NAV history not loaded for', part, e, file=sys.stderr)
    since = (today.replace(day=1) - dt.timedelta(days=40)).replace(day=1).isoformat()
    for i in range(0, len(stale), 40):
        part = stale[i:i + 40]
        try:
            for s in get('schemes/details', schemes=','.join(str(c) for c in part), since=since).get('schemes', []):
                merge(s['scheme_code'], s.get('data', []))
        except Exception as e:
            print('NAV top-up failed for a batch:', e, file=sys.stderr)
    keep = {str(c) for c in codes}
    cache = {k: v for k, v in cache.items() if k in keep}
    json.dump(cache, open(fp, 'w'), separators=(',', ':'))
    return cache


def details(codes):
    out = {}
    for i in range(0, len(codes), 50):
        try:
            for x in get('details', schemes=','.join(str(c) for c in codes[i:i + 50]), view='compact').get('data', []):
                out[x['scheme_code']] = x
        except Exception as e:
            print('details not loaded for a batch:', e, file=sys.stderr)
    return out


# ---------------------------------------------------------------- statistics from monthly series
def rets(series):
    """[[ym, nav]] -> {ym: monthly return}"""
    out = {}
    for (m0, v0), (m1, v1) in zip(series, series[1:]):
        if v0:
            out[m1] = v1 / v0 - 1
    return out


def stats(fs, cs, bs, end=None):
    """fund, category and benchmark month-end series; optional end month (back-test). Returns dict of variables."""
    if end:
        fs = [p for p in fs if p[0] <= end]; cs = [p for p in cs if p[0] <= end]; bs = [p for p in (bs or []) if p[0] <= end]
    if len(fs) < 25:
        return None
    fr, cr_, br = rets(fs), rets(cs), rets(bs) if bs else {}
    months = sorted(m for m in fr if m in cr_)
    if len(months) < 24:
        return None
    last60 = months[-60:]
    f = [fr[m] for m in last60]; c = [cr_[m] for m in last60]
    up = [(a, b) for a, b in zip(f, c) if b > 0]; dn = [(a, b) for a, b in zip(f, c) if b < 0]
    gm = lambda xs: math.prod(1 + x for x in xs) ** (12 / len(xs)) - 1 if xs else None
    upc = gm([a for a, _ in up]) / gm([b for _, b in up]) * 100 if up and gm([b for _, b in up]) else None
    dnc = gm([a for a, _ in dn]) / gm([b for _, b in dn]) * 100 if dn and gm([b for _, b in dn]) else None
    # drawdowns over the last 5 years
    lvl = 1.0; peak = 1.0; dds = []; under = 0; longest = 0
    for x in f:
        lvl *= 1 + x; peak = max(peak, lvl); d = lvl / peak - 1; dds.append(d)
        under = under + 1 if d < -0.001 else 0; longest = max(longest, under)
    mdd = min(dds) * 100; avgdd = -mean([d * 100 for d in dds if d < 0] or [0])
    ulcer = math.sqrt(sum((d * 100) ** 2 for d in dds) / len(dds))
    neg = [x for x in f if x < 0]
    dsd = math.sqrt(sum(x * x for x in neg) / len(f)) * math.sqrt(12) if neg else None
    sortino = ((math.prod(1 + x for x in f) ** (12 / len(f)) - 1) - 0.065) / dsd if dsd else None
    # rolling windows
    def window(series, months_):
        d = dict(series); keys = [k for k, _ in series]
        out = {}
        for i in range(months_, len(keys)):
            k0, k1 = keys[i - months_], keys[i]
            if d.get(k0):
                out[k1] = (d[k1] / d[k0]) ** (12 / months_) - 1
        return out
    def beat(fw, ow):
        ks = [k for k in fw if k in ow]
        return (sum(1 for k in ks if fw[k] > ow[k]) / len(ks) * 100, ks) if len(ks) >= 6 else (None, ks)
    f3, c3 = window(fs, 36), window(cs, 36)
    f5, c5 = window(fs, 60), window(cs, 60)
    f7 = window(fs, 84)
    beat3c, _ = beat(f3, c3); beat5c, _ = beat(f5, c5)
    beat3b = beat5b = None
    if bs:
        b3, b5 = window(bs, 36), window(bs, 60)
        beat3b, _ = beat(f3, b3); beat5b, _ = beat(f5, b5)
    # yearly (calendar) and quarterly beat rate vs category
    def period_beat(step):
        ks = sorted(k for k in fr if k in cr_)
        out = []; acc_f = acc_c = 1.0; n = 0
        for k in ks:
            acc_f *= 1 + fr[k]; acc_c *= 1 + cr_[k]; n += 1
            if int(k[5:]) % step == 0:
                if n == step:
                    out.append((acc_f - 1, acc_c - 1))
                acc_f = acc_c = 1.0; n = 0
        return out
    yrs = period_beat(12)[-7:]; qtr = period_beat(3)[-20:]
    ybeat = sum(1 for a, b in yrs if a > b) / len(yrs) * 100 if yrs else None
    qbeat = sum(1 for a, b in qtr if a > b) / len(qtr) * 100 if qtr else None
    exsd = stt.pstdev([(a - b) * 100 for a, b in yrs]) if len(yrs) > 2 else None
    # information ratio and alpha vs benchmark (else category)
    ref = br if bs else cr_
    ex = [fr[m] - ref[m] for m in last60 if m in ref]
    ir = (mean(ex) * 12) / (stt.pstdev(ex) * math.sqrt(12)) if len(ex) > 11 and stt.pstdev(ex) > 0 else None
    # share of rolling 3-year windows with positive alpha (fund beat category after adjusting for beta)
    def alpha_ok():
        ks = sorted(m for m in fr if m in cr_); oks = []
        for i in range(36, len(ks) + 1, 3):
            w = ks[i - 36:i]; x = [cr_[m] for m in w]; y = [fr[m] for m in w]
            vx = stt.pvariance(x)
            if vx <= 0:
                continue
            beta = sum((a - mean(x)) * (b - mean(y)) for a, b in zip(x, y)) / len(x) / vx
            oks.append(mean(y) - beta * mean(x) > 0)
        return sum(oks) / len(oks) * 100 if len(oks) >= 4 else None
    lr7 = mean(list(f7.values())[-36:]) if len(f7) >= 12 else None
    lr5 = mean(list(f5.values())[-36:]) if len(f5) >= 12 else None
    return {'age': round(len(fs) / 12, 1), 'upc': upc, 'dnc': dnc, 'mdd': mdd, 'avgdd': avgdd, 'ulcer': ulcer, 'recov': longest, 'sortino': sortino,
            'beat3c': beat3c, 'beat5c': beat5c, 'beat3b': beat3b, 'beat5b': beat5b, 'ybeat': ybeat, 'qbeat': qbeat, 'exsd': exsd, 'ir': ir,
            'alphaok': alpha_ok(), 'lr': (lr7 if lr7 is not None else lr5), 'lrw': 7 if lr7 is not None else 5, '_r3': f3}


def fwd(fs, start, months=36):
    d = dict(fs); keys = [k for k, _ in fs]
    if start not in d:
        return None
    i = keys.index(start)
    if i + months >= len(keys):
        return None
    return (d[keys[i + months]] / d[start]) ** (12 / months) - 1


# ---------------------------------------------------------------- scoring
def score_category(R, cat, debt):
    nw = max((len(r['_r3']) for r in R), default=0)
    keys = sorted({k for r in R for k in r['_r3']})
    for r in R:
        r['botq'] = 0; r['_wins'] = 0
    for k in keys[-60:]:
        vals = [r['_r3'].get(k) for r in R]
        for r, p in zip(R, pct_rank(vals)):
            if p is not None:
                r['_wins'] += 1
                if p < 0.25:
                    r['botq'] += 1
    for r in R:
        r['botqp'] = r['botq'] / r['_wins'] * 100 if r['_wins'] else None
        r['capr'] = r['upc'] / r['dnc'] if r.get('upc') and r.get('dnc') and r['dnc'] > 0 else None
        cap = AUM_CAP.get(cat); a = r.get('aum') or 0
        r['sizefit'] = None if not a else (0 if a < (100 if debt else 300) else 1 if not cap else max(0.0, 1 - max(0, a - cap * 0.6) / (cap * 0.6)))
        n = r.get('stocks') or 0
        r['stocksfit'] = None if debt or not n else (1 if (cat == 'Focused' and n <= 30) or (cat != 'Focused' and 30 <= n <= 90) else 0.5)
        r['agefit'] = min(r['age'], 10) if r.get('age') else None
    V = {
        'cost': [('ter', False), ('agefit', True)] + ([] if debt else [('turnover', False)]),
        'down': [('dnc', False), ('capr', True), ('avgdd', False), ('mdd', True), ('recov', False), ('sortino', True), ('ulcer', False)],
        'cons': [('beat3b', True), ('beat5b', True), ('beat3c', True), ('ybeat', True), ('qbeat', True), ('exsd', False), ('ir', True), ('alphaok', True), ('botqp', False)],
        'ret': [('lr', True)],
        'size': [('sizefit', True)] + ([] if debt else [('flow', True)]),
        'port': [('active', True), ('stocksfit', True), ('top10', False), ('cash', False), ('drift', False), ('topsec', False)],
        'people': [('tenure', True), ('nmgr', True), ('amcEq', True)],
    }
    P = DEBT_PILLARS if debt else PILLARS
    for key, _, _ in P:
        parts = [pct_rank([r.get(v) for r in R], hb) for v, hb in V[key]]
        for i, r in enumerate(R):
            r.setdefault('p', {})[key] = mean([p[i] for p in parts])
    for r in R:
        r['score'] = round(sum((r['p'][k] if r['p'][k] is not None else 0.5) * pts for k, _, pts in P), 1)
    for k, _, _ in P:
        for r, q in zip(R, pct_rank([r['p'][k] for r in R])):
            r.setdefault('pp', {})[k] = q
    need = 5 if not debt else 4
    for r, e in zip(R, weighted(R, EVIDENCE_DEBT if debt else EVIDENCE)):
        r['ev'] = round(e, 1)
    for r, q in zip(R, pct_rank([r['ev'] for r in R])):
        r['evp'] = q
    for r in R:
        strong = sum(1 for k, _, _ in P if (r['pp'][k] or 0) >= 0.6)
        weak = [lbl for k, lbl, _ in P if r['pp'][k] is not None and r['pp'][k] < 0.3]
        fl = []
        if r.get('age', 0) < 3: fl.append('Less than 3 years of history')
        if cat == 'Large Cap' and r.get('dnc') is not None and r['dnc'] >= 95: fl.append('Downside capture 95% or more: an index fund may do the job')
        if cat == 'Large Cap' and r.get('beat3b') is not None and r['beat3b'] < 70: fl.append('Beat its benchmark in under 70% of rolling 3-year periods')
        if cat in AUM_CAP and (r.get('aum') or 0) > AUM_CAP[cat]: fl.append('Fund size above ₹%s Cr for its category' % format(AUM_CAP[cat], ','))
        if cat == 'Focused' and (r.get('stocks') or 0) > 30: fl.append('More than 30 stocks for a focused fund')
        if cat in ('Flexi Cap', 'ELSS (Tax Saver)') and (r.get('cash') or 0) > 10: fl.append('Cash above 10%')
        if cat in ('Flexi Cap', 'ELSS (Tax Saver)', 'Large & Mid Cap', 'Multi Cap') and (r.get('drift') or 0) > 8: fl.append('Market-cap mix changed sharply last month')
        if r.get('amcEq') is not None and not debt and r['amcEq'] < 1000: fl.append('Fund house equity AUM under ₹1,000 Cr')
        if r.get('botqp') is not None and r['botqp'] > 40: fl.append('Often in the bottom quarter of its category')
        r['avoid'] = r['evp'] is not None and r['evp'] < 0.3
        r['strong'] = strong; r['weak'] = weak; r['flags'] = fl
        r['own'] = strong >= need and not weak and not fl            # passes SAMRIV's 7-pillar rules
        r['pass'] = r['own'] and (r['evp'] or 0) >= 0.5              # shortlist: good on both scores
        r['both'] = round((r['score'] + r['ev']) / 2, 1)
    R.sort(key=lambda r: (-r['pass'], -r['both']))
    return P


def build(amcs):
    F = load(os.path.join(ROOT, 'data', 'funds.json'))
    cols = {k: i for i, k in enumerate(F['cols'])}
    fund = {r[0]: r for r in F['funds']}
    catidx = {k: v.get('idx') or [] for k, v in F['categories'].items()}
    meta = load(os.path.join(XR, 'meta.json'), {}).get('schemes', {})
    hidx = load(os.path.join(XR, 'hold', '_index.json'), {})
    hold = lambda c: {x[0]: x[2] for x in (load(os.path.join(XR, 'hold', '%s.json' % c), {}) or {}).get('h', [])}

    # universe: equity/hybrid schemes with portfolios (X-Ray) + debt categories from AMFI data
    xs, amc_eq = {}, {}
    for a, d in amcs:
        amc_eq[a['id']] = sum((s.get('aum') or 0) for s in d['schemes'] if s.get('group') == 'Equity')
        for s in d['schemes']:
            if s['cat'] in EQ_CATS and s.get('code') in fund:
                xs[s['code']] = (a, s)
    debt = [r[0] for r in F['funds'] if r[cols['cat']] in DEBT_CATS]
    codes = list(xs) + debt
    bench = {c: (meta.get(str(c)) or {}).get('p') for c in xs}
    navs = nav_history(sorted(set(codes) | {b for b in bench.values() if b}))
    det = details(codes)
    # AUM snapshots by month (for 12-month growth once a year of snapshots exists)
    ahp = os.path.join(OUT, 'aum_hist.json'); ah = load(ahp, {})
    ym = dt.date.today().strftime('%Y-%m')
    ah[ym] = {str(c): round(((det.get(c) or {}).get('amfi_daily') or {}).get('fund_aum_cr_all_plans') or 0, 1) for c in codes}
    ah = dict(sorted(ah.items())[-25:]); json.dump(ah, open(ahp, 'w'), separators=(',', ':'))
    old = ah.get(sorted(ah)[0]) if len(ah) >= 13 else None

    today = dt.date.today(); recs = []
    for c in codes:
        f = fund[c]; g = lambda k: f[cols[k]] if k in cols else None
        cat = f[cols['cat']]; isdebt = cat in DEBT_CATS
        st = stats(navs.get(str(c), []), catidx.get(cat, []), navs.get(str(bench.get(c))) if bench.get(c) else None)
        if not st:
            continue
        dd = det.get(c) or {}; ad = dd.get('amfi_daily') or {}; ms = (dd.get('ssd') or {}).get('fund_managers') or []
        since = [m.get('since') for m in ms if m.get('since')]
        r = dict(st)
        r.update({'code': c, 'name': g('name'), 'cat': cat, 'amcName': g('amc'), 'ter': (dd.get('ter') or {}).get('regular', g('ter')),
                  'aum': ad.get('fund_aum_cr_all_plans'), 'risk': ad.get('riskometer'), 'bench': ad.get('benchmark'),
                  'r1': g('1y'), 'r3': g('3y'), 'r5': g('5y'), 'r10': g('10y'),
                  'mgrs': [m.get('name') for m in ms if m.get('name')][:3], 'nmgr': len(ms) or None,
                  'tenure': round(max((today - dt.date.fromisoformat(x[:10])).days for x in since) / 365.25, 1) if since else None})
        if r['ter'] is not None and r['ter'] > 3:
            r['ter'] = None
        if old and old.get(str(c)) and r['aum']:
            r['aumg'] = round((r['aum'] / old[str(c)] - 1) * 100, 1)
        if c in xs:
            a, s = xs[c]
            rows = s.get('rows', [])
            eq = sum((x[5] or 0) for x in rows if x[10] != 'X') or None
            buy = sum(x[9] for x in rows if (x[9] or 0) > 0); sell = -sum(x[9] for x in rows if (x[9] or 0) < 0)
            cap1, cap0, sec = {}, {}, {}
            for x in rows:
                k = x[11] if len(x) > 11 and x[11] else 'O'
                cap1[k] = cap1.get(k, 0) + (x[3] or 0); cap0[k] = cap0.get(k, 0) + (x[4] or 0); sec[x[1]] = sec.get(x[1], 0) + (x[3] or 0)
            p = bench.get(c); act = None
            if p and str(p) in hidx:
                B = hold(p); A = {x[2]: x[3] or 0 for x in rows if x[10] != 'X'}
                if B and A:
                    tot = sum(A.values()) or 1
                    act = round(sum(abs(A.get(k, 0) / tot * 100 - B.get(k, 0)) for k in set(A) | set(B)) / 2, 1)
            r.update({'id': s['id'], 'amc': a['id'], 'amcName': a['name'].replace(' Mutual Fund', ''),
                      'stocks': s.get('stocks'), 'top10': s.get('top10'), 'cash': (s.get('alloc') or {}).get('cash'),
                      'turnover': round((buy + sell) / 2 / eq * 12 * 100, 1) if eq else None,
                      'flow': round((buy - sell) / eq * 100, 2) if eq else None,
                      'drift': round(sum(abs(cap1.get(k, 0) - cap0.get(k, 0)) for k in set(cap1) | set(cap0)) / 2, 2) if s.get('prevMonth') else None,
                      'topsec': round(max(sec.values()), 2) if sec else None, 'active': act, 'amcEq': round(amc_eq.get(a['id'], 0))})
        recs.append(r)

    # one row per scheme: AMFI sometimes lists two regular-growth codes for the same fund (keep the one with the longest history)
    def tidy(n):
        n = str(n or '').strip()
        if n.isupper():
            n = ' '.join(w if (len(w) <= 4 and w.isalpha() and w not in ('FUND', 'BANK', 'GILT', 'PLAN', 'CAP', 'FLEXI', 'MULTI', 'LONG', 'TERM', 'DEBT', 'BOND', 'OF', 'AND', 'THE', 'FOR')) else w.capitalize() for w in n.split())
            n = n.replace(' Of ', ' of ').replace(' And ', ' and ').replace(' The ', ' the ')
        return n
    seen = {}
    for r in recs:
        r['name'] = tidy(r['name'])
        k = (r['cat'], ''.join(ch for ch in r['name'].lower() if ch.isalnum()))
        if k not in seen or (r.get('age') or 0) > (seen[k].get('age') or 0):
            seen[k] = r
    recs = list(seen.values())
    cats_out, P_by = [], {}
    for cat in EQ_CATS + DEBT_CATS:
        R = [r for r in recs if r['cat'] == cat]
        if len(R) < 4:
            continue
        P = score_category(R, cat, cat in DEBT_CATS); P_by[cat] = P
        cats_out.append({'cat': cat, 'debt': cat in DEBT_CATS, 'n': len(R), 'pillars': [{'key': k, 'label': l, 'pts': p} for k, l, p in P],
                         'funds': [{k: (round(v, 3) if isinstance(v, float) else v) for k, v in r.items() if not k.startswith('_') and k not in ('capr', 'sizefit', 'stocksfit', 'agefit', 'botq')} for r in R]})

    # ---- back-test: score each fund as it looked on a past date, then check the next 3 years against the category median.
    # Both methods: SAMRIV's 7-pillar weights (NAV-based part) and the evidence score. TER uses today's value (no history).
    bt = []
    for asof in ['2016-12', '2017-12', '2018-12', '2019-12', '2020-12', '2021-12', '2022-12']:
        acc = {'own': [0, 0, [], 0, 0], 'ev': [0, 0, [], 0, 0]}
        for cat in EQ_CATS:
            R = []
            for c in [c for c in xs if fund[c][cols['cat']] == cat]:
                s_ = stats(navs.get(str(c), []), catidx.get(cat, []), navs.get(str(bench.get(c))) if bench.get(c) else None, end=asof)
                fr = fwd(navs.get(str(c), []), asof)
                if s_ and fr is not None and s_['age'] >= 3:
                    s_['_fwd'] = fr; s_['ter'] = fund[c][cols['ter']]; R.append(s_)
            if len(R) < 6:
                continue
            med = stt.median([r['_fwd'] for r in R]); k = max(1, round(len(R) * 0.3))
            for key, vs in (('own', OWN_NAV), ('ev', EVIDENCE)):
                sc = weighted(R, vs); order = sorted(range(len(R)), key=lambda i: -sc[i])
                for i in order[:k]:
                    acc[key][0] += 1; acc[key][1] += R[i]['_fwd'] > med; acc[key][2].append((R[i]['_fwd'] - med) * 100)
                for i in order[-k:]:
                    acc[key][3] += 1; acc[key][4] += R[i]['_fwd'] > med
        row = {'asof': asof}
        for key, (n, h, ex, nb, hb) in acc.items():
            if n:
                row[key] = {'picks': n, 'hit': round(h / n * 100, 1), 'excess': round(mean(ex), 2), 'avoidHit': round(hb / nb * 100, 1) if nb else None}
        bt.append(row)
    return cats_out, P_by, bt, hold


GOALS = [
    ('wealth', 'Long-term wealth creation', '10+ years', 'For goals far away: grow money ahead of inflation. Expect deep falls along the way.',
     [('Flexi Cap', 30), ('Large & Mid Cap', 20), ('Mid Cap', 20), ('Small Cap', 10), ('Large Cap', 20)]),
    ('child', 'Child’s higher education', '8 to 15 years', 'Growth now, then move to safer funds in the last 3 years before the fees are due.',
     [('Large Cap', 25), ('Flexi Cap', 30), ('Large & Mid Cap', 20), ('Balanced Advantage', 15), ('Multi Asset Allocation', 10)]),
    ('retire', 'Retirement corpus', '15+ years', 'Steady compounding over decades: core equity with a cushion.',
     [('Large Cap', 25), ('Flexi Cap', 30), ('Mid Cap', 15), ('Aggressive Hybrid', 15), ('Multi Asset Allocation', 15)]),
    ('income', 'Income in retirement (SWP)', 'Already retired', 'Monthly withdrawals from a low-volatility mix; the balance keeps growing.',
     [('Balanced Advantage', 30), ('Equity Savings', 20), ('Multi Asset Allocation', 20), ('Short Duration', 15), ('Corporate Bond', 15)]),
    ('tax', 'Save tax (old regime)', '3+ years lock-in', '80C deduction up to ₹1.5 lakh a year. Two ELSS funds with low overlap.',
     [('ELSS (Tax Saver)', 60), ('ELSS (Tax Saver)', 40)]),
    ('first', 'First-time investor', '5+ years', 'Start simple: one diversified fund and one that manages equity exposure for you.',
     [('Flexi Cap', 50), ('Balanced Advantage', 50)]),
    ('home', 'Home down payment', '3 to 5 years', 'Shorter goal: limited equity, more stability.',
     [('Balanced Advantage', 35), ('Equity Savings', 25), ('Short Duration', 20), ('Corporate Bond', 20)]),
    ('park', 'Emergency fund / parking', 'Any time', 'Money you may need at short notice: safety and easy withdrawal first.',
     [('Liquid', 40), ('Money Market', 30), ('Arbitrage', 30)]),
]
MODELS = [
    ('Conservative', 'Lower swings: mostly hybrid and debt funds.', [('Large Cap', 15), ('Balanced Advantage', 25), ('Multi Asset Allocation', 20), ('Equity Savings', 20), ('Short Duration', 10), ('Corporate Bond', 10)]),
    ('Moderate', 'Growth with stability, for goals 5 to 7 years away.', [('Large Cap', 25), ('Flexi Cap', 25), ('Large & Mid Cap', 15), ('Balanced Advantage', 15), ('Multi Asset Allocation', 10), ('Short Duration', 10)]),
    ('Aggressive', 'Maximum growth for goals 7+ years away; expect deep falls.', [('Flexi Cap', 25), ('Large & Mid Cap', 20), ('Mid Cap', 20), ('Small Cap', 15), ('Large Cap', 20)]),
]


def baskets(cats_out, hold):
    by = {c['cat']: c for c in cats_out}
    hc = {}
    def ov(a, b):
        if a not in hc: hc[a] = hold(a)
        if b not in hc: hc[b] = hold(b)
        A, B = hc[a], hc[b]
        return sum(min(v, B[k]) for k, v in A.items() if k in B)
    def fill(slots):
        picks = []
        for cat, w in slots:
            c = by.get(cat)
            if not c:
                continue
            cands = [f for f in c['funds'] if f['pass']] or [f for f in c['funds'] if not f.get('avoid')][:5] or c['funds'][:5]
            choice = next((f for f in cands if all(f['code'] != p['code'] for p in picks) and all(ov(f['code'], p['code']) < 40 for p in picks)), None)
            choice = choice or next((f for f in c['funds'] if all(f['code'] != p['code'] for p in picks)), cands[0])
            picks.append({'cat': cat, 'w': w, 'code': choice['code'], 'name': choice['name'], 'amc': choice.get('amcName'), 'score': choice['score'], 'pass': choice['pass']})
        pairs = [ov(a['code'], b['code']) for i, a in enumerate(picks) for b in picks[i + 1:]]
        return picks, (round(max(pairs), 1) if pairs else None)
    models = []
    for name, note, slots in MODELS:
        p, m = fill(slots); models.append({'name': name, 'note': note, 'picks': p, 'maxOverlap': m})
    goals = []
    for key, name, horizon, note, slots in GOALS:
        p, m = fill(slots); goals.append({'key': key, 'name': name, 'horizon': horizon, 'note': note, 'picks': p, 'maxOverlap': m})
    return models, goals


def run(amcs):
    cats_out, P_by, bt, hold = build(amcs)
    models, goals = baskets(cats_out, hold)
    F = load(os.path.join(ROOT, 'data', 'funds.json'))
    json.dump({'built': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), 'navAsOf': F.get('asOf'), 'version': 2,
               'pillars': [{'key': k, 'label': l, 'pts': p} for k, l, p in PILLARS], 'cats': cats_out, 'models': models, 'goals': goals, 'backtest': bt},
              open(os.path.join(OUT, 'picks.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    print('scorecard v2:', sum(c['n'] for c in cats_out), 'schemes in', len(cats_out), 'categories;',
          sum(1 for c in cats_out for f in c['funds'] if f['pass']), 'pass; back-test', bt)
