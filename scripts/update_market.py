#!/usr/bin/env python3
"""
SAMRIV Capital Services – daily Market update and Sector spotlight.

Runs right after scripts/update_fund_data.py on GitHub Actions, every night.
Uses only data/funds.json (AMFI NAVs), so there are no extra data sources to break:
  * index moves are read from the NAVs of index funds that track them (median of all such funds),
  * sector moves from the sectoral / thematic funds and sector index funds.
Writes one file per market day, kept for good, plus an index for the archive:
  data/daily/YYYY-MM-DD.json, data/daily/latest.json, data/daily/index.json
The website (market-update.html) turns each file into ready-to-post social media cards.
"""
import datetime as dt
import json
import os
import re
import statistics

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
OUT = os.path.join(DATA, 'daily')
PER = ['1d', '1w', '1m', '1y']

# what each index line is read from: index funds whose name matches, never ELSS versions
PULSE = [
    ('Nifty 50', r'\bnifty 50 index fund'),
    ('Sensex', r'\bsensex index fund'),
    ('Nifty Next 50', r'\bnifty next 50 index fund'),
    ('Nifty Midcap 150', r'\bnifty midcap 150 index fund'),
    ('Nifty Smallcap 250', r'\bnifty smallcap 250 index fund'),
    ('Nifty Bank', r'\bnifty bank index fund'),
    ('Gold', r'^(?!.*silver).*\bgold\b'),
    ('Silver', r'^(?!.*gold).*\bsilver\b'),
]

SECTORS = [
    # (name, pattern on fund name, what it is, what moves it)
    ('Banking & Financials', r'\bbank|financial|fin(ancial)? ?serv|bfsi', 'Banks, NBFCs, insurers and other finance companies.',
     'Interest rates, loan growth and bad loans.'),
    ('Technology', r'\bit\b|technology|\btech\b|digital', 'IT services, software and internet companies.',
     'US and European tech spending, the rupee and deal wins.'),
    ('Pharma & Healthcare', r'pharma|health', 'Drug makers, hospitals and diagnostics.',
     'Exports to the US, new launches and regulatory approvals.'),
    ('Infrastructure', r'infra', 'Roads, construction, cement, capital goods and utilities.',
     'Government spending, order books and interest rates.'),
    ('Consumption', r'consum|fmcg|retail|lifestyle', 'Everyday goods, retail, autos and leisure brands.',
     'Rural and urban demand, inflation and incomes.'),
    ('PSU', r'\bpsu\b|public sector|cpse', 'Companies owned by the government.',
     'Government policy, dividends and disinvestment.'),
    ('Energy & Power', r'energy|power|\boil\b|natural resource', 'Oil, gas, power and renewable energy companies.',
     'Crude oil prices, power demand and green energy plans.'),
    ('Manufacturing', r'manufactur|make in india|industrial', 'Factories making autos, machines, chemicals and more.',
     'PLI schemes, exports and industrial demand.'),
    ('Auto & Mobility', r'\bauto|\bev\b|mobility|transport', 'Car, bike, truck and auto-parts makers.',
     'Monthly sales, fuel prices and interest rates.'),
    ('Defence', r'defen[cs]e', 'Companies making defence equipment.',
     'Defence orders, budgets and export deals.'),
    ('MNC', r'\bmnc\b|multinational', 'Indian arms of global companies.',
     'Brand strength, royalty rules and parent-company plans.'),
    ('Housing & Realty', r'housing|realty|real estate', 'Real estate developers, building materials and home loans.',
     'Home sales, interest rates and property prices.'),
]
EQUITY_CATS = ['Large Cap', 'Mid Cap', 'Small Cap', 'Large & Mid Cap', 'Multi Cap', 'Flexi Cap', 'Focused', 'Value', 'Contra',
               'ELSS (Tax Saver)', 'Aggressive Hybrid', 'Balanced Advantage', 'Multi Asset Allocation']

TIPS = [
    'Markets go up and down every day. A SIP buys more units when prices fall, which helps over time.',
    'Stopping a SIP when markets fall locks in the dip. Staying invested gives the recovery a chance to work.',
    'Sector funds can rise fast and fall fast. Keep them to a small part of your portfolio.',
    'Check your portfolio once a quarter, not every day. Daily moves are noise for a 10-year goal.',
    'Match the fund to the goal: liquid funds for money needed soon, equity for goals 5+ years away.',
    'An emergency fund of 6 months of expenses keeps your long-term investments safe from surprises.',
    'Step up your SIP by 10% every year as your income grows. It makes a big difference over time.',
    'Equity gains up to ₹1.25 lakh a year are tax-free. Plan redemptions with this limit in mind.',
    'Too many funds can mean the same stocks again and again. 4 to 6 well-chosen funds are usually enough.',
    'Past returns are a guide, not a promise. Look at how a fund behaved in falls too.',
    'Rebalance once a year to bring your equity and debt mix back to your plan.',
    'Add a nominee to every folio. It makes things simple for your family.',
    'A small SIP started early can beat a big SIP started late. Time in the market matters most.',
    'ELSS funds save tax under the old regime and have the shortest lock-in (3 years) among 80C options.',
]


def median(v):
    v = [x for x in v if x is not None]
    return round(statistics.median(v), 2) if v else None


def mean(v):
    v = [x for x in v if x is not None]
    return round(sum(v) / len(v), 2) if v else None


def sign(x, d=2):
    return '—' if x is None else ('+' if x > 0 else '') + ('%.' + str(d) + 'f') % x + '%'


def load():
    with open(os.path.join(DATA, 'funds.json')) as f:
        j = json.load(f)
    C = {c: i for i, c in enumerate(j['cols'])}
    funds = [{c: a[i] for c, i in C.items()} for a in j['funds']]
    return j, funds


def build(j, funds, recent_spot=()):
    as_of = j['asOf']
    today = [f for f in funds if f['date'] == as_of]

    pulse = []
    for name, pat in PULSE:
        grp = [f for f in today if re.search(pat, f['name'], re.I) and not re.search(r'elss|tax saver', f['name'], re.I)]
        if grp:
            pulse.append({'n': name, 'k': len(grp), **{p: median([f[p] for f in grp]) for p in PER}})

    cats = []
    for c in EQUITY_CATS:
        grp = [f for f in today if f['cat'] == c]
        if len(grp) >= 3:
            cats.append({'n': c, 'k': len(grp), **{p: mean([f[p] for f in grp]) for p in PER + ['3y']}})

    pool = [f for f in today if f['cat'] in ('Sectoral & Thematic', 'Index Funds')]
    sectors = []
    for name, pat, what, drivers in SECTORS:
        grp = [f for f in pool if re.search(pat, re.sub(r'^bank of india ', '', f['name'], flags=re.I), re.I)]
        if len(grp) < 3:
            continue
        top = sorted([f for f in grp if f['3y'] is not None and f['cat'] == 'Sectoral & Thematic'], key=lambda f: -f['3y'])[:3]
        sectors.append({'n': name, 'k': len(grp), 'what': what, 'drivers': drivers,
                        **{p: mean([f[p] for f in grp]) for p in PER + ['3y']},
                        'top': [{'c': f['code'], 'n': f['name'], '3y': f['3y'], '1y': f['1y']} for f in top]})
    for p in ('1m', '1y'):
        for i, s in enumerate(sorted([s for s in sectors if s[p] is not None], key=lambda s: -s[p])):
            s['rank' + p] = i + 1

    # spotlight: the sector that moved most this week, skipping those featured in the last few days
    cand = [s for s in sectors if s['n'] not in recent_spot and s['1w'] is not None] or [s for s in sectors if s['1w'] is not None]
    spot = max(cand, key=lambda s: abs(s['1w'])) if cand else None

    n50 = next((p for p in pulse if p['n'] == 'Nifty 50'), None)
    mid = next((p for p in pulse if p['n'] == 'Nifty Midcap 150'), None)
    small = next((p for p in pulse if p['n'] == 'Nifty Smallcap 250'), None)
    mood = 'flat'
    if n50 and n50['1d'] is not None:
        mood = 'up' if n50['1d'] >= 0.25 else 'down' if n50['1d'] <= -0.25 else 'flat'
    head = 'Markets were steady'
    if n50 and n50['1d'] is not None:
        head = 'Nifty 50 %s %s' % ('rose' if n50['1d'] > 0 else 'fell' if n50['1d'] < 0 else 'was flat at', sign(abs(n50['1d']) if n50['1d'] else 0).lstrip('+'))
        if mid and small and mid['1d'] is not None and small['1d'] is not None:
            broad = (mid['1d'] + small['1d']) / 2
            if broad - n50['1d'] > 0.4:
                head += ', mid and small caps did better'
            elif n50['1d'] - broad > 0.4:
                head += ', mid and small caps lagged'
    best = max(sectors, key=lambda s: s['1d'] if s['1d'] is not None else -99) if sectors else None
    worst = min(sectors, key=lambda s: s['1d'] if s['1d'] is not None else 99) if sectors else None
    lines = []
    if best and best['1d'] is not None:
        lines.append('%s led the sectors (%s).' % (best['n'], sign(best['1d'])))
    if worst and worst is not best and worst['1d'] is not None:
        lines.append('%s was the weakest (%s).' % (worst['n'], sign(worst['1d'])))
    gold = next((p for p in pulse if p['n'] == 'Gold'), None)
    if gold and gold['1d'] is not None:
        lines.append('Gold %s %s.' % ('rose' if gold['1d'] > 0 else 'fell' if gold['1d'] < 0 else 'was flat', sign(abs(gold['1d'])).lstrip('+')))

    d = dt.date.fromisoformat(as_of)
    tip = TIPS[d.toordinal() % len(TIPS)]
    tags = '#SAMRIV #MutualFunds #MarketUpdate #Nifty50 #SIP #InvestSmart #MutualFundsSahiHai'
    cap = ['📊 Market update – %s' % d.strftime('%d %b %Y'), '', head + '.']
    cap += lines
    cap += [''] + ['%s: %s (1D) · %s (1M)' % (p['n'], sign(p['1d']), sign(p['1m'])) for p in pulse[:6]]
    cap += ['', '💡 ' + tip, '', 'Start or review your SIP with SAMRIV: https://samriv.in',
            'Mutual fund investments are subject to market risks, read all scheme related documents carefully.', '', tags]
    scap = []
    if spot:
        scap = ['🔦 Sector spotlight – %s' % spot['n'], '', spot['what'], 'What moves it: ' + spot['drivers'], '',
                'Average of %d sector funds:' % spot['k'], '1 week %s · 1 month %s · 1 year %s · 3 years %s a year' % (sign(spot['1w']), sign(spot['1m']), sign(spot['1y']), sign(spot['3y'])), '',
                'Sector funds can swing a lot. Keep them to a small part of your portfolio, and only for 5+ years.', '',
                'Talk to SAMRIV before you invest: https://samriv.in',
                'Mutual fund investments are subject to market risks, read all scheme related documents carefully.', '',
                '#SAMRIV #SectorSpotlight #MutualFunds #' + re.sub(r'[^A-Za-z]', '', spot['n'])]
    return {'date': as_of, 'built': dt.datetime.now(dt.timezone.utc).replace(microsecond=0).strftime('%Y-%m-%dT%H:%M:%SZ'),
            'mood': mood, 'head': head, 'lines': lines, 'pulse': pulse, 'cats': cats, 'sectors': sectors,
            'spot': spot, 'tip': tip, 'caption': '\n'.join(cap), 'spotCaption': '\n'.join(scap),
            'source': 'AMFI NAVs of Regular-plan funds. Index moves are read from index funds that track them.'}


def main():
    j, funds = load()
    moved = sum(1 for f in funds if f['date'] == j['asOf'] and f.get('1d') is not None)
    if moved < 200:
        print('only %d funds have a 1-day change for %s; no new market day, nothing written' % (moved, j['asOf']))
        return
    os.makedirs(OUT, exist_ok=True)
    idx_path = os.path.join(OUT, 'index.json')
    idx = json.load(open(idx_path)) if os.path.exists(idx_path) else []
    idx = [e for e in idx if e['d'] != j['asOf']]
    recent = [e.get('s') for e in idx if e['d'] < j['asOf']][:4]
    day = build(j, funds, recent)
    with open(os.path.join(OUT, j['asOf'] + '.json'), 'w') as f:
        json.dump(day, f, ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(OUT, 'latest.json'), 'w') as f:
        json.dump(day, f, ensure_ascii=False, separators=(',', ':'))
    idx.insert(0, {'d': j['asOf'], 'h': day['head'], 'm': day['mood'], 's': day['spot']['n'] if day['spot'] else None})
    idx.sort(key=lambda e: e['d'], reverse=True)
    with open(idx_path, 'w') as f:
        json.dump(idx, f, ensure_ascii=False, separators=(',', ':'))
    print('market update for %s: %s | spotlight %s' % (j['asOf'], day['head'], day['spot']['n'] if day['spot'] else '-'))


if __name__ == '__main__':
    main()
