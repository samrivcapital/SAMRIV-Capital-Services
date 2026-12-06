#!/usr/bin/env python3
"""
SAMRIV Capital Services – fund data builder (Regular plans, Growth option only).

Runs every night on GitHub Actions (.github/workflows/update-fund-data.yml) and writes
small JSON files that the website reads:

  data/funds.json        every active Regular-Growth scheme: latest NAV, returns, category rank
  data/nav/<code>.json   month-end NAV history of one scheme (for charts, calendar-year and SIP returns)

Source: AMFI (www.amfiindia.com / portal.amfiindia.com) – the official daily NAV files.

Usage:
  python3 scripts/update_fund_data.py                 # nightly update
  python3 scripts/update_fund_data.py --backfill 2013-01   # one-time: month-end history from Jan 2013
Only the Python standard library is used.
"""
import concurrent.futures as cf
import datetime as dt
import json
import os
import re
import sys
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
NAVDIR = os.path.join(DATA, 'nav')
LATEST_URL = 'https://portal.amfiindia.com/spages/NAVAll.txt'
HIST_URL = 'https://portal.amfiindia.com/DownloadNAVHistoryReport_Po.aspx?tp=1&frmdt={a}&todt={b}'
UA = {'User-Agent': 'Mozilla/5.0 (compatible; SAMRIV-fund-data/1.0)'}
MON = {m: i + 1 for i, m in enumerate(['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'])}

# ---------------------------------------------------------------- download + parse
def fetch(url, tries=4):
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=180) as r:
                return r.read().decode('utf-8', 'ignore')
        except Exception as e:  # network hiccups are common on AMFI
            if k == tries - 1:
                raise
            time.sleep(5 * (k + 1))


def iso(s):
    m = re.search(r'(\d{1,2})-([A-Za-z]{3})-(\d{4})', s or '')
    return dt.date(int(m.group(3)), MON[m.group(2).lower()], int(m.group(1))) if m else None


def amfi_date(d):
    return d.strftime('%d-%b-%Y')


def parse(text):
    """Rows of an AMFI NAV file. Header line names the columns; category lines look like
    'Open Ended Schemes(Equity Scheme - Flexi Cap Fund)'; other lines without ';' are fund house names."""
    col, cat, amc, is_open, out = None, '', '', False, []
    for line in text.splitlines():
        L = line.strip()
        if not L:
            continue
        if ';' not in L:
            m = re.match(r'^(Open Ended|Close Ended|Closed Ended|Interval Fund)[^(]*\((.*)\)\s*$', L, re.I)
            if m:
                is_open = m.group(1).lower().startswith('open')
                cat = m.group(2).strip()
            else:
                amc = L
            continue
        f = [x.strip() for x in L.split(';')]
        if 'scheme code' in f[0].lower():
            col = {h.lower(): i for i, h in enumerate(f)}
            continue
        if not col or not f[0].isdigit():
            continue
        try:
            nav = float(f[col['net asset value']])
        except (ValueError, KeyError, IndexError):
            continue
        if nav <= 0:
            continue
        g = lambda k: f[col[k]] if k in col and col[k] < len(f) else ''
        out.append({'code': int(f[0]), 'name': g('scheme name') or g('nav name'), 'plan': g('plan'), 'option': g('option'),
                    'nav': nav, 'date': iso(g('date')), 'cat': cat, 'amc': amc, 'open': is_open})
    return out


def history(a, b):
    return parse(fetch(HIST_URL.format(a=amfi_date(a), b=amfi_date(b))))


# ---------------------------------------------------------------- categories
CAT_MAP = [  # (pattern on the part after ' - ', group, clean name, ranked among peers?)
    (r'^flexi ?cap', 'Equity', 'Flexi Cap', True), (r'^large & mid cap', 'Equity', 'Large & Mid Cap', True),
    (r'^large cap', 'Equity', 'Large Cap', True), (r'^mid cap', 'Equity', 'Mid Cap', True), (r'^small cap', 'Equity', 'Small Cap', True),
    (r'^multi cap', 'Equity', 'Multi Cap', True), (r'^focused', 'Equity', 'Focused', True), (r'^value', 'Equity', 'Value', True),
    (r'^contra', 'Equity', 'Contra', True), (r'^elss', 'Equity', 'ELSS (Tax Saver)', True),
    (r'sectoral|thematic', 'Equity', 'Sectoral & Thematic', False),
    (r'^aggressive hybrid', 'Hybrid', 'Aggressive Hybrid', True), (r'^balanced hybrid', 'Hybrid', 'Balanced Hybrid', True),
    (r'^conservative hybrid', 'Hybrid', 'Conservative Hybrid', True), (r'^arbitrage', 'Hybrid', 'Arbitrage', True),
    (r'balanced advantage|dynamic asset allocation', 'Hybrid', 'Balanced Advantage', True),
    (r'^equity savings', 'Hybrid', 'Equity Savings', True), (r'^multi asset', 'Hybrid', 'Multi Asset Allocation', True),
    (r'^liquid', 'Debt', 'Liquid', True), (r'^overnight', 'Debt', 'Overnight', True), (r'^money market', 'Debt', 'Money Market', True),
    (r'^ultra short to short', 'Debt', 'Ultra Short to Short Term', True), (r'^ultra short', 'Debt', 'Ultra Short Duration', True),
    (r'^short (duration|term)', 'Debt', 'Short Duration', True), (r'^medium to long', 'Debt', 'Medium to Long Duration', True),
    (r'^medium (duration|term)', 'Debt', 'Medium Duration', True), (r'^long (duration|term)', 'Debt', 'Long Duration', True),
    (r'^dynamic (bond|term)', 'Debt', 'Dynamic Bond', True), (r'^corporate bond', 'Debt', 'Corporate Bond', True),
    (r'^credit risk', 'Debt', 'Credit Risk', True), (r'^banking and psu', 'Debt', 'Banking & PSU', True),
    (r'10.year constant', 'Debt', 'Gilt (10-year constant maturity)', True), (r'^gilt', 'Debt', 'Gilt', True),
    (r'^floating', 'Debt', 'Floater', True),
    (r'retirement', 'Solution Oriented', 'Retirement', False), (r'child', 'Solution Oriented', 'Children’s', False),
    (r'life cycle', 'Solution Oriented', 'Life Cycle', False),
]


def category(header):
    head = header.lower()
    if 'exchange traded' in head or re.search(r'\betfs?\b', head):
        return None  # ETFs trade on the exchange; not part of Regular-plan distribution
    sub = re.sub(r'\s+', ' ', header.split(' - ', 1)[-1]).strip().lower()
    if head.startswith('index funds') or sub == 'index funds':
        return ('Index & Passive', 'Index Funds', False)
    if 'fund of funds' in head or sub.startswith('fof') or 'fund of funds' in sub:
        return ('Fund of Funds', 'FoF – Overseas' if 'overseas' in head + sub else 'FoF – Domestic', False)
    if head.startswith('income/debt') and 'sectoral' in sub:
        return ('Debt', 'Debt – Sectoral', False)
    for pat, grp, name, ranked in CAT_MAP:
        if re.search(pat, sub):
            return (grp, name, ranked)
    return ('Other', sub.title(), False)


# ---------------------------------------------------------------- universe: active Regular plan, Growth option
NOT_GROWTH = re.compile(r'idcw|dividend|bonus|payout|reinvest|income distribution', re.I)


def is_regular_growth(r, full_name):
    text = ' '.join([r['plan'], r['option'], full_name]).lower()
    if 'direct' in text:
        return False
    if NOT_GROWTH.search(r['option'] + ' ' + full_name):
        return False
    return 'growth' in text


def clean_name(n):
    n = re.sub(r'\s*[-–(]\s*(regular|growth|plan|option)\b.*$', '', n, flags=re.I)
    return re.sub(r'\s+', ' ', n).strip(' -–')


def universe(latest_rows, recent_rows):
    full = {r['code']: r['name'] for r in recent_rows if r['name']}
    newest = max(r['date'] for r in latest_rows if r['date'])
    out = {}
    for r in latest_rows:
        if not r['open'] or not r['date'] or (newest - r['date']).days > 10:
            continue
        name = r['name']
        if not (r['plan'] or r['option']):
            name = full.get(r['code'], name)  # history file has the full name with plan and option
        if not is_regular_growth(r, name):
            continue
        if re.search(r'unclaimed|investor education|segregat', name, re.I):
            continue
        c = category(r['cat'])
        if not c:
            continue
        out[r['code']] = {'code': r['code'], 'name': clean_name(r['name'] if r['plan'] else name), 'amc': r['amc'].replace(' Mutual Fund', ''),
                          'group': c[0], 'cat': c[1], 'ranked': c[2], 'nav': r['nav'], 'date': r['date']}
    return out, newest


# ---------------------------------------------------------------- returns
PERIODS = [('1m', 1, 0), ('3m', 3, 0), ('6m', 6, 0), ('1y', 0, 1), ('3y', 0, 3), ('5y', 0, 5), ('10y', 0, 10)]


def shift(d, months=0, years=0):
    y, m = d.year - years, d.month - months
    while m <= 0:
        m += 12
        y -= 1
    for day in (d.day, 30, 29, 28):
        try:
            return dt.date(y, m, day)
        except ValueError:
            continue


def nav_on(rows, codes, when):
    best = {}
    for r in rows:
        if r['code'] in codes and r['date'] and r['date'] <= when and (r['code'] not in best or r['date'] > best[r['code']][1]):
            best[r['code']] = (r['nav'], r['date'])
    return best


def ret(now, past, years):
    if not past:
        return None
    ratio = now / past[0]
    if years >= 1:
        r = (ratio ** (1 / years) - 1) * 100
        ok = -40 < r < 120
    else:
        r = (ratio - 1) * 100
        ok = -50 < r < 150
    return round(r, 2) if ok else None  # outside these bounds it is a unit change, not a real return


# ---------------------------------------------------------------- month-end history
def month_end(y, m):
    return (dt.date(y + (m == 12), m % 12 + 1, 1) - dt.timedelta(days=1))


def months_between(a, b):
    y, m = a
    while (y, m) <= b:
        yield y, m
        m += 1
        if m == 13:
            y, m = y + 1, 1


def month_points(y, m, codes):
    e = month_end(y, m)
    rows = history(e - dt.timedelta(days=4), e)
    return '%04d-%02d' % (y, m), nav_on(rows, codes, e)


def prev_month(ym):
    y, m = int(ym[:4]), int(ym[5:])
    return '%04d-%02d' % ((y, m - 1) if m > 1 else (y - 1, 12))


def load_series(code):
    p = os.path.join(NAVDIR, '%d.json' % code)
    if os.path.exists(p):
        with open(p) as f:
            return json.load(f)
    return {'c': code, 's': []}


def save_series(obj):
    obj['s'].sort(key=lambda x: x[0])
    with open(os.path.join(NAVDIR, '%d.json' % obj['c']), 'w') as f:
        json.dump(obj, f, separators=(',', ':'))


def add_months(months, codes, workers=6):
    series = {c: load_series(c) for c in codes}
    have = {c: {p[0] for p in series[c]['s']} for c in codes}
    todo = [ym for ym in months if any('%04d-%02d' % ym not in have[c] for c in codes)]
    print('downloading %d month-end files' % len(todo), flush=True)
    with cf.ThreadPoolExecutor(workers) as ex:
        for k, (label, pts) in enumerate(ex.map(lambda ym: month_points(ym[0], ym[1], codes), todo)):
            for c, (nav, _) in pts.items():
                if label not in have[c]:
                    series[c]['s'].append([label, nav]); have[c].add(label)
            if k % 12 == 0:
                print('  ', label, len(pts), 'funds', flush=True)
    for c in codes:
        save_series(series[c])


# ---------------------------------------------------------------- main
def main():
    os.makedirs(NAVDIR, exist_ok=True)
    backfill = sys.argv[sys.argv.index('--backfill') + 1] if '--backfill' in sys.argv else None
    latest = parse(fetch(LATEST_URL))
    newest = max(r['date'] for r in latest if r['date'])
    recent = history(newest - dt.timedelta(days=4), newest)
    funds, newest = universe(latest, recent)
    codes = set(funds)
    # returns are measured from the most common latest-NAV date (overnight/liquid funds also publish on holidays)
    common = {}
    for f in funds.values():
        common[f['date']] = common.get(f['date'], 0) + 1
    newest = max(common, key=lambda d: (common[d], d))
    print('universe: %d Regular-Growth schemes, NAV date %s' % (len(funds), newest), flush=True)

    # month-end history: backfill once, then keep adding the last completed month
    last_done = (newest.replace(day=1) - dt.timedelta(days=1))
    start = tuple(int(x) for x in backfill.split('-')) if backfill else (shift(newest, months=3).year, shift(newest, months=3).month)
    add_months(list(months_between(start, (last_done.year, last_done.month))), codes)

    # unit resets: a month-end NAV that more than halves or doubles in a month is a change of unit value,
    # not a real return. Adjust the earlier history so charts stay continuous, and remember the month.
    breaks = {}
    for c in codes:
        obj = load_series(c)
        s, last_break = obj['s'], None
        for i in range(len(s) - 1, 0, -1):
            r = s[i][1] / s[i - 1][1]
            if r > 2 or r < 0.5:
                for j in range(i):
                    s[j][1] = round(s[j][1] * r, 4)
                last_break = last_break or s[i][0]
        if last_break:
            breaks[c] = last_break
            obj['adj'] = sorted(set(obj.get('adj', []) + [last_break]))
            save_series(obj)
        elif obj.get('adj'):
            breaks[c] = max(obj['adj'])
    # anything in the latest NAV itself (e.g. a reset this month) is caught by comparing with last month-end
    for c in codes:
        s = load_series(c)['s']
        if s and (funds[c]['nav'] / s[-1][1] > 2 or funds[c]['nav'] / s[-1][1] < 0.5):
            breaks[c] = funds[c]['date'].strftime('%Y-%m')
    print('unit resets found in %d schemes' % len(breaks), flush=True)

    # point-to-point returns on exact dates (nearest earlier NAV)
    anchors = {}
    for key, mo, yr in PERIODS:
        d = shift(newest, months=mo, years=yr)
        rows = history(d - dt.timedelta(days=7), d)
        anchors[key] = nav_on(rows, codes, d)
        print('  returns', key, d, len(anchors[key]), flush=True)
    for c, f in funds.items():
        f['r'] = {}
        for key, mo, yr in PERIODS:
            d = shift(newest, months=mo, years=yr)
            if c in breaks and breaks[c] > d.strftime('%Y-%m'):
                f['r'][key] = None          # a unit reset falls inside this period
            else:
                f['r'][key] = ret(f['nav'], anchors[key].get(c), yr if yr else mo / 12)
    # plans whose NAV has not moved for 3 months are dormant (e.g. closed legacy plans)
    for c in [c for c, f in funds.items() if f['r'].get('3m') == 0 and f['r'].get('1m') == 0]:
        del funds[c]
    codes = set(funds)

    # category averages and ranks
    cats = {}
    for f in funds.values():
        cats.setdefault(f['cat'], {'group': f['group'], 'ranked': f['ranked'], 'n': 0, 'avg': {}, 'funds': []})
        cats[f['cat']]['n'] += 1
        cats[f['cat']]['funds'].append(f)
    for name, c in cats.items():
        for key, _, _ in PERIODS:
            vals = sorted([f for f in c['funds'] if f['r'][key] is not None], key=lambda f: -f['r'][key])
            c['avg'][key] = round(sum(f['r'][key] for f in vals) / len(vals), 2) if vals else None
            if c['ranked'] and key in ('1y', '3y', '5y'):
                for i, f in enumerate(vals):
                    f.setdefault('rank', {})[key] = [i + 1, len(vals)]
        # category average growth: equal-weight average of the funds' month-on-month returns, chained from 100
        rets = {}
        for f in c['funds']:
            ser = load_series(f['code'])['s']
            for (m0, v0), (m1, v1) in zip(ser, ser[1:]):
                if v0 > 0 and 0.5 < v1 / v0 < 2:
                    rets.setdefault(m1, []).append(v1 / v0 - 1)
        idx, level = [], 100.0
        for m in sorted(rets):
            if len(rets[m]) >= 3:
                if not idx:
                    idx.append([prev_month(m), 100.0])
                level *= 1 + sum(rets[m]) / len(rets[m])
                idx.append([m, round(level, 3)])
        c['idx'] = idx
        del c['funds']

    out = {'asOf': newest.isoformat(), 'built': dt.datetime.now(dt.timezone.utc).replace(microsecond=0).strftime('%Y-%m-%dT%H:%M:%SZ'), 'source': 'AMFI',
           'plan': 'Regular', 'option': 'Growth', 'periods': [p[0] for p in PERIODS], 'categories': cats,
           'funds': [[f['code'], f['name'], f['amc'], f['cat'], f['nav'], f['date'].isoformat()] + [f['r'][k] for k, _, _ in PERIODS] +
                     [f.get('rank', {}).get(k) for k in ('1y', '3y', '5y')] for f in sorted(funds.values(), key=lambda f: f['name'].lower())],
           'cols': ['code', 'name', 'amc', 'cat', 'nav', 'date'] + [p[0] for p in PERIODS] + ['rank1y', 'rank3y', 'rank5y']}
    with open(os.path.join(DATA, 'funds.json'), 'w') as f:
        json.dump(out, f, separators=(',', ':'), ensure_ascii=False)
    # remove history files of schemes that are no longer active
    for fn in os.listdir(NAVDIR):
        if fn.endswith('.json') and int(fn[:-5]) not in codes:
            os.remove(os.path.join(NAVDIR, fn))
    print('wrote data/funds.json with %d funds in %d categories' % (len(funds), len(cats)))


if __name__ == '__main__':
    main()
