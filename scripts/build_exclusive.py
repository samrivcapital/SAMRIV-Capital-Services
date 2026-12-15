#!/usr/bin/env python3
"""SAMRIV Exclusive data (exclusive.html), rebuilt every night.

1) Stock -> funds: for every stock in Fund X-Ray, which schemes hold it, how much, and what they bought or sold
   last month.  data/exclusive/stocks.json (search list) + data/exclusive/stk/<ISIN>.json (one file per stock)
2) SAMRIV fund scorecard: every actively managed equity / hybrid scheme scored out of 100 on 7 pillars, inside its
   own category (percentile ranks), the "no weak pillar" rule, category checks, a shortlist per category and three
   model portfolios.  data/exclusive/picks.json

Inputs: data/funds.json (returns, TER, 3-year risk ratios vs category), data/xray/* (holdings, AUM, monthly NAVs,
category index, managers), fund-manager start dates from api.tigzig.com (AMFI scheme documents).
The scorecard itself is in exclusive_score.py.
"""
import datetime as dt, glob, json, math, os, statistics as stt, sys, urllib.request, urllib.parse

ROOT = os.path.join(os.path.dirname(__file__), '..')
XR = os.path.join(ROOT, 'data', 'xray')
OUT = os.path.join(ROOT, 'data', 'exclusive')

# ---------------------------------------------------------------- helpers
def load(p, d=None):
    try:
        return json.load(open(p))
    except Exception:
        return d

def latest_amc_files():
    idx = load(os.path.join(XR, 'index.json'), {})
    for a in idx.get('amcs', []):
        fp = os.path.join(XR, a['month'], 'amc', a['id'] + '.json')
        d = load(fp)
        if d:
            yield a, d

def pct_rank(vals, higher_better=True):
    """values (None allowed) -> percentile 0..1 within the list (None -> None)."""
    xs = [v for v in vals if v is not None and not (isinstance(v, float) and math.isnan(v))]
    if len(xs) < 2:
        return [0.5 if v is not None else None for v in vals]
    xs = sorted(xs)
    out = []
    for v in vals:
        if v is None:
            out.append(None); continue
        below = sum(1 for x in xs if x < v); eq = sum(1 for x in xs if x == v)
        p = (below + 0.5 * (eq - 1)) / (len(xs) - 1)
        out.append(p if higher_better else 1 - p)
    return out

def mean(xs):
    xs = [x for x in xs if x is not None]
    return sum(xs) / len(xs) if xs else None

# ---------------------------------------------------------------- 1) stock -> funds
def build_stocks(amcs):
    by = {}
    month = prev = None
    for a, d in amcs:
        for s in d['schemes']:
            month = month or s.get('month'); prev = prev or s.get('prevMonth')
            for r in s.get('rows', []):
                # [name, sector, isin, w1, w0, mv1 Cr, mv0 Cr, q1, q0, flow Cr, status, cap]
                isin = r[2]
                if not isin or not isin.startswith('IN'):
                    continue
                e = by.setdefault(isin, {'n': r[0], 'sec': r[1], 'cap': r[11] if len(r) > 11 else '', 'f': []})
                e['f'].append([s['name'], a['name'].replace(' Mutual Fund', ''), s['cat'], r[3] or 0, r[5] or 0, r[7] or 0, r[9] or 0, r[10], s['id'], a['id'], r[4] or 0, r[8] or 0])
    # 64 shard files (stk/sNN.json, NN = sum of the ISIN's character codes % 64) instead of one file per stock
    sdir = os.path.join(OUT, 'stk'); os.makedirs(sdir, exist_ok=True)
    shards, search = {}, []
    for isin, e in by.items():
        f = sorted(e['f'], key=lambda x: -x[4])
        held = [x for x in f if x[7] != 'X']
        tot = round(sum(x[4] for x in held), 2); flow = round(sum(x[6] for x in f), 2)
        buyers = sum(1 for x in f if x[7] in ('N', 'I')); sellers = sum(1 for x in f if x[7] in ('D', 'X'))
        k = 's%02d.json' % (sum(ord(ch) for ch in isin) % 64)
        shards.setdefault(k, {})[isin] = {'isin': isin, 'name': e['n'], 'sector': e['sec'], 'cap': e['cap'], 'month': month, 'prev': prev, 'total': tot, 'flow': flow,
                                          'funds': [x[:8] + x[10:12] for x in f]}
        search.append([isin, e['n'], e['sec'], e['cap'], len(held), tot, flow, buyers, sellers])
    for k, v in shards.items():
        json.dump(v, open(os.path.join(sdir, k), 'w'), separators=(',', ':'), ensure_ascii=False)
    for fn in os.listdir(sdir):
        if fn not in shards:
            os.remove(os.path.join(sdir, fn))
    search.sort(key=lambda x: -x[5])
    json.dump({'month': month, 'prev': prev, 'stocks': search}, open(os.path.join(OUT, 'stocks.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    print('stocks:', len(search))

# ---------------------------------------------------------------- 2) scorecard
SCORE_CATS = ['Large Cap', 'Large & Mid Cap', 'Multi Cap', 'Flexi Cap', 'Mid Cap', 'Small Cap', 'Focused', 'Value', 'Contra',
              'ELSS (Tax Saver)', 'Dividend Yield', 'Aggressive Hybrid', 'Balanced Advantage', 'Multi Asset Allocation', 'Equity Savings']
PILLARS = [('cost', 'Cost & structure', 10), ('down', 'Downside & risk', 22), ('cons', 'Consistency', 22), ('ret', 'Long-term return', 3),
           ('size', 'Size', 10), ('port', 'Portfolio quality', 13), ('people', 'People & process', 20)]
AUM_CAP = {'Mid Cap': 40000, 'Small Cap': 30000}

def tigzig_managers(codes):
    """code -> list of (name, since) from AMFI scheme documents via api.tigzig.com"""
    out = {}
    for i in range(0, len(codes), 50):
        q = urllib.parse.urlencode({'schemes': ','.join(str(c) for c in codes[i:i + 50]), 'fields': 'ssd'})
        try:
            req = urllib.request.Request('https://api.tigzig.com/mf/v1/details?' + q, headers={'User-Agent': 'samriv-site-builder/1.0'})
            for x in json.load(urllib.request.urlopen(req, timeout=60)).get('data', []):
                out[x['scheme_code']] = [(m.get('name'), m.get('since')) for m in ((x.get('ssd') or {}).get('fund_managers') or [])]
        except Exception as e:
            print('manager dates not loaded for a batch:', e, file=sys.stderr)
    return out

def series_stats(s, cat_idx):
    """monthly NAV list [[ym, nav]] + category index list -> rolling and drawdown stats"""
    if not s or len(s) < 13:
        return {}
    ci = dict(cat_idx or [])
    pts = [(m, v) for m, v in s if v]
    # drawdown, ulcer, recovery
    peak, dds, rec, longest, under = pts[0][1], [], 0, 0, 0
    for _, v in pts:
        peak = max(peak, v); dd = v / peak - 1; dds.append(dd)
        under = under + 1 if dd < -0.001 else 0; longest = max(longest, under)
    ulcer = math.sqrt(sum((d * 100) ** 2 for d in dds) / len(dds))
    avg_dd = -mean([d * 100 for d in dds if d < 0] or [0])
    # rolling windows vs category
    def roll(months):
        beat, ex = [], []
        for i in range(months, len(pts)):
            m0, v0 = pts[i - months]; m1, v1 = pts[i]
            if m0 in ci and m1 in ci and ci[m0]:
                f = (v1 / v0) ** (12 / months) - 1; c = (ci[m1] / ci[m0]) ** (12 / months) - 1
                beat.append(f > c); ex.append((f - c) * 100)
        return beat, ex
    b12, e12 = roll(12); b36, e36 = roll(36)
    # monthly excess -> information ratio
    mex = []
    for i in range(1, len(pts)):
        m0, v0 = pts[i - 1]; m1, v1 = pts[i]
        if m0 in ci and m1 in ci and ci[m0]:
            mex.append((v1 / v0 - 1) - (ci[m1] / ci[m0] - 1))
    ir = (mean(mex) * 12) / (stt.pstdev(mex) * math.sqrt(12)) if len(mex) > 11 and stt.pstdev(mex) > 0 else None
    yearly_ex = e12[::12] if e12 else []
    return {'months': len(pts), 'ulcer': round(ulcer, 2), 'avgdd': round(avg_dd, 2), 'recov': longest,
            'beat1': round(sum(b12) / len(b12) * 100, 1) if b12 else None, 'beat3': round(sum(b36) / len(b36) * 100, 1) if b36 else None,
            'exsd': round(stt.pstdev(yearly_ex), 2) if len(yearly_ex) > 1 else None, 'ir': round(ir, 2) if ir is not None else None,
            'r36': e36}

def build_picks(amcs):
    F = load(os.path.join(ROOT, 'data', 'funds.json'))
    cols = {k: i for i, k in enumerate(F['cols'])}
    fund = {r[0]: r for r in F['funds']}
    meta = load(os.path.join(XR, 'meta.json'), {})
    cats_idx = meta.get('cats', {})
    perf = {}
    for fp in glob.glob(os.path.join(XR, 'perf', '*.json')):
        if not fp.endswith('_bench.json'):
            perf.update(load(fp, {}))
    amc_aum = {}
    rows = []
    for a, d in amcs:
        amc_aum[a['id']] = sum((s.get('aum') or 0) for s in d['schemes'] if s.get('group') == 'Equity')
        for s in d['schemes']:
            if s['cat'] in SCORE_CATS and s.get('code') in fund:
                rows.append((a, s))
    mgr = tigzig_managers([s['code'] for _, s in rows])
    today = dt.date.today()
    recs = []
    for a, s in rows:
        f = fund[s['code']]; g = lambda k: f[cols[k]] if k in cols else None
        st = series_stats(perf.get(str(s['code'])), cats_idx.get(s['cat']))
        # cap mix drift and sector concentration from holdings
        cap1, cap0, sec = {}, {}, {}
        for r in s.get('rows', []):
            c = r[11] if len(r) > 11 and r[11] else 'O'
            cap1[c] = cap1.get(c, 0) + (r[3] or 0); cap0[c] = cap0.get(c, 0) + (r[4] or 0)
            sec[r[1]] = sec.get(r[1], 0) + (r[3] or 0)
        drift = sum(abs(cap1.get(k, 0) - cap0.get(k, 0)) for k in set(cap1) | set(cap0)) / 2 if s.get('prevMonth') else None
        top_sec = max(sec.values()) if sec else None
        ms = mgr.get(s['code'], [])
        since = [m[1] for m in ms if m[1]]
        tenure = round(max((today - dt.date.fromisoformat(x[:10])).days for x in since) / 365.25, 1) if since else None
        lr = g('10y') if g('10y') is not None else g('5y')
        recs.append({
            'code': s['code'], 'id': s['id'], 'amc': a['id'], 'name': s['name'], 'amcName': a['name'].replace(' Mutual Fund', ''), 'cat': s['cat'],
            'aum': s.get('aum'), 'ter': g('ter'), 'r1': g('1y'), 'r3': g('3y'), 'r5': g('5y'), 'r10': g('10y'),
            'dnc': g('dnc'), 'upc': g('upc'), 'mdd': g('mdd'), 'sortino': g('sortino'), 'alpha': g('alpha'), 'sd': g('sd'),
            'age': st.get('months'), 'ulcer': st.get('ulcer'), 'avgdd': st.get('avgdd'), 'recov': st.get('recov'),
            'beat1': st.get('beat1'), 'beat3': st.get('beat3'), 'exsd': st.get('exsd'), 'ir': st.get('ir'), '_r36': st.get('r36') or [],
            'lr': lr, 'stocks': s.get('stocks'), 'top10': s.get('top10'), 'cash': (s.get('alloc') or {}).get('cash'),
            'drift': round(drift, 2) if drift is not None else None, 'topsec': round(top_sec, 2) if top_sec else None,
            'tenure': tenure, 'nmgr': len(ms) or None, 'mgrs': [m[0] for m in ms][:3], 'amcEq': round(amc_aum.get(a['id'], 0)),
        })
    out_cats = []
    for cat in SCORE_CATS:
        R = [r for r in recs if r['cat'] == cat]
        if len(R) < 3:
            continue
        # never in bottom quartile of rolling 3-year excess (rank inside category for each window)
        nw = max((len(r['_r36']) for r in R), default=0)
        for r in R:
            r['botq'] = 0
        for w in range(nw):
            vals = [(r['_r36'][w] if w < len(r['_r36']) else None) for r in R]
            ps = pct_rank(vals)
            for r, p in zip(R, ps):
                if p is not None and p < 0.25:
                    r['botq'] += 1
        med_ter = stt.median([r['ter'] for r in R if r['ter'] is not None] or [0])
        V = {   # variable -> (higher is better?)
            'cost': [('ter', False), ('age', True)],
            'down': [('dnc', False), ('capr', True), ('avgdd', False), ('mdd', True), ('recov', False), ('sortino', True), ('ulcer', False)],
            'cons': [('beat3', True), ('beat1', True), ('exsd', False), ('ir', True), ('alpha', True), ('botq', False)],
            'ret': [('lr', True)],
            'size': [('sizefit', True)],
            'port': [('stocksfit', True), ('top10', False), ('cash', False), ('drift', False), ('topsec', False)],
            'people': [('tenure', True), ('nmgr', True), ('amcEq', True)],
        }
        for r in R:
            r['capr'] = (r['upc'] / r['dnc']) if r['upc'] and r['dnc'] else None
            cap = AUM_CAP.get(cat)
            a_ = r['aum'] or 0
            r['sizefit'] = None if not a_ else (0 if a_ < 300 else 1 if not cap else max(0.0, 1 - max(0, a_ - cap * 0.6) / (cap * 0.6)))
            n = r['stocks'] or 0
            r['stocksfit'] = None if not n else (1 if (cat == 'Focused' and n <= 30) or (cat != 'Focused' and 30 <= n <= 90) else 0.5)
        pil = {}
        for key, vs in V.items():
            parts = []
            for var, hb in vs:
                parts.append(pct_rank([r.get(var) for r in R], hb))
            for i, r in enumerate(R):
                pil.setdefault(i, {})[key] = mean([p[i] for p in parts])
        for i, r in enumerate(R):
            r['p'] = {k: (round(v, 3) if v is not None else None) for k, v in pil[i].items()}
            r['score'] = round(sum((pil[i][k] if pil[i][k] is not None else 0.5) * pts for k, _, pts in PILLARS), 1)
        # pillar percentile inside the category -> "no weak pillar" rule
        for k, _, _ in PILLARS:
            ps = pct_rank([r['p'][k] for r in R])
            for r, q in zip(R, ps):
                r.setdefault('pp', {})[k] = round(q, 3) if q is not None else None
        for r in R:
            strong = sum(1 for k, _, _ in PILLARS if (r['pp'][k] or 0) >= 0.6)
            weak = [lbl for k, lbl, _ in PILLARS if r['pp'][k] is not None and r['pp'][k] < 0.3]
            flags = []
            if cat == 'Large Cap' and r['dnc'] is not None and r['dnc'] >= 95: flags.append('Downside capture 95% or more: an index fund may do the job')
            if cat in AUM_CAP and (r['aum'] or 0) > AUM_CAP[cat]: flags.append('Fund size above ₹%s Cr for its category' % format(AUM_CAP[cat], ','))
            if cat == 'Focused' and (r['stocks'] or 0) > 30: flags.append('More than 30 stocks for a focused fund')
            if cat in ('Flexi Cap', 'ELSS (Tax Saver)') and (r['cash'] or 0) > 10: flags.append('Cash above 10%')
            if (r['age'] or 0) < 36: flags.append('Less than 3 years of history')
            if r['amcEq'] and r['amcEq'] < 1000: flags.append('Fund house equity AUM under ₹1,000 Cr')
            if r['beat3'] is not None and r['beat3'] < 50 and cat == 'Large Cap': flags.append('Beat its category in under half of rolling 3-year periods')
            r['strong'] = strong; r['weak'] = weak; r['flags'] = flags
            r['pass'] = strong >= 5 and not weak and not flags
        R.sort(key=lambda r: (-r['pass'], -r['score']))
        out_cats.append({'cat': cat, 'n': len(R), 'medTer': round(med_ter, 2),
                         'funds': [{k: v for k, v in r.items() if not k.startswith('_') and k not in ('capr', 'sizefit', 'stocksfit')} for r in R]})
    # ---- model portfolios: best passing fund per slot, avoiding high overlap between picks
    hold = {}
    def h(code):
        if code not in hold:
            d = load(os.path.join(XR, 'hold', '%s.json' % code), {}); hold[code] = {x[0]: x[2] for x in d.get('h', [])}
        return hold[code]
    def ov(a, b):
        A, B = h(a), h(b); return sum(min(v, B[k]) for k, v in A.items() if k in B)
    MODELS = [
        ('Conservative', 'Lower swings: mostly hybrid funds that manage equity exposure for you.',
         [('Large Cap', 20), ('Balanced Advantage', 30), ('Multi Asset Allocation', 25), ('Equity Savings', 25)]),
        ('Moderate', 'A balance of growth and stability for goals 5 to 7 years away.',
         [('Large Cap', 25), ('Flexi Cap', 25), ('Large & Mid Cap', 20), ('Balanced Advantage', 15), ('Multi Asset Allocation', 15)]),
        ('Aggressive', 'Maximum growth for goals 7+ years away; expect deep falls along the way.',
         [('Flexi Cap', 25), ('Large & Mid Cap', 20), ('Mid Cap', 20), ('Small Cap', 15), ('Large Cap', 20)]),
    ]
    bycat = {c['cat']: c for c in out_cats}
    models = []
    for name, note, slots in MODELS:
        picks = []
        for cat, w in slots:
            c = bycat.get(cat)
            if not c:
                continue
            cands = [f for f in c['funds'] if f['pass']] or c['funds'][:3]
            choice = None
            for f in cands:
                if all(ov(f['code'], p['code']) < 40 for p in picks) and all(f['code'] != p['code'] for p in picks):
                    choice = f; break
            choice = choice or cands[0]
            picks.append({'cat': cat, 'w': w, 'code': choice['code'], 'name': choice['name'], 'amc': choice['amcName'], 'score': choice['score'], 'pass': choice['pass']})
        pairs = [ov(a['code'], b['code']) for i, a in enumerate(picks) for b in picks[i + 1:]]
        models.append({'name': name, 'note': note, 'picks': picks, 'maxOverlap': round(max(pairs), 1) if pairs else None})
    json.dump({'built': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), 'navAsOf': F.get('asOf'),
               'pillars': [{'key': k, 'label': l, 'pts': p} for k, l, p in PILLARS], 'cats': out_cats, 'models': models},
              open(os.path.join(OUT, 'picks.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    print('scorecard:', sum(c['n'] for c in out_cats), 'schemes in', len(out_cats), 'categories;', sum(1 for c in out_cats for f in c['funds'] if f['pass']), 'pass all checks')

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    amcs = list(latest_amc_files())
    try:
        build_stocks(amcs)
    except Exception as e:
        print('stock list not updated:', e, file=sys.stderr)
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import exclusive_score          # 7-pillar scorecard v2: full NAV history, benchmark, back-test, goal baskets
        exclusive_score.run(amcs)
    except Exception as e:
        import traceback; traceback.print_exc()
        print('scorecard not updated:', e, file=sys.stderr)
