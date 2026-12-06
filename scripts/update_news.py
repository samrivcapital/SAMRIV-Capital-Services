#!/usr/bin/env python3
"""
SAMRIV Capital Services – daily news for the Knowledge Centre.

Runs every night at about midnight IST on GitHub Actions (.github/workflows/update-news.yml).
Reads public RSS feeds of news publishers and regulators, keeps headlines about mutual funds,
the economy and SEBI / RBI from the last few days, and writes data/news.json.
Only the headline, source, time and link are kept: readers click through to the publisher.
Only the Python standard library is used.
"""
import datetime as dt
import email.utils
import html
import json
import os
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'data', 'news.json')
UA = {'User-Agent': 'Mozilla/5.0 (compatible; SAMRIV-news/1.0; +https://samriv.in)'}

# (source name, feed URL, default topic)
FEEDS = [
    ('Economic Times', 'https://economictimes.indiatimes.com/mf/rssfeeds/359241701.cms', 'Mutual funds'),
    ('Economic Times', 'https://economictimes.indiatimes.com/news/economy/rssfeeds/1373380680.cms', 'Economy'),
    ('Mint', 'https://www.livemint.com/rss/money', 'Mutual funds'),
    ('Mint', 'https://www.livemint.com/rss/economy', 'Economy'),
    ('Business Standard', 'https://www.business-standard.com/rss/markets/mutual-fund-10603.rss', 'Mutual funds'),
    ('Business Standard', 'https://www.business-standard.com/rss/economy-102.rss', 'Economy'),
    ('SEBI', 'https://www.sebi.gov.in/sebirss.xml', 'SEBI & RBI'),
    ('RBI', 'https://www.rbi.org.in/pressreleases_rss.xml', 'SEBI & RBI'),
]
MF_WORDS = re.compile(r'\b(mutual funds?|\bmf\b|sip|nav|amfi|amc|elss|nfo|index fund|etf|debt fund|equity fund|flexi ?cap|small ?cap|mid ?cap|large ?cap|sif|fund house|folio)\b', re.I)
ECON_WORDS = re.compile(r'\b(gdp|inflation|cpi|wpi|repo|rbi|monetary policy|interest rate|fiscal|budget|gst|economy|economic|growth|rupee|forex|iip|pmi|exports?|imports?|bond yield|tax)\b', re.I)
REG_WORDS = re.compile(r'\b(sebi|rbi|circular|regulat|consultation|guideline|framework|amfi)\b', re.I)
SKIP = re.compile(r'\b(stock to buy|stocks to buy|buy or sell|target price|multibagger|share price today|live updates?|horoscope|lottery|crypto)\b', re.I)
SEBI_KEEP = re.compile(r'mutual fund|investor|amc|distributor|specialised investment|sif|index|reit|invit|market', re.I)


def fetch(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=40) as r:
        return r.read()


def text(e, tag):
    x = e.find(tag)
    if x is None:
        for ch in e:  # handle namespaced tags (Atom)
            if ch.tag.split('}')[-1] == tag:
                x = ch
                break
    if x is None:
        return ''
    if tag == 'link' and not (x.text or '').strip():
        return x.get('href', '')
    return html.unescape(re.sub(r'<[^>]+>', ' ', x.text or '')).strip()


def when(s):
    s = (s or '').strip()
    if not s:
        return None
    try:
        d = email.utils.parsedate_to_datetime(s)
    except (TypeError, ValueError):
        try:
            d = dt.datetime.fromisoformat(s.replace('Z', '+00:00'))
        except ValueError:
            m = re.search(r'(\d{1,2})\s+([A-Za-z]{3})[a-z]*,?\s+(\d{4})', s)
            if m:
                d = dt.datetime.strptime(' '.join(m.groups()), '%d %b %Y')
            else:
                m = re.search(r'([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})', s)
                if not m:
                    return None
                d = dt.datetime.strptime('%s %s %s' % (m.group(2), m.group(1), m.group(3)), '%d %b %Y')
    if d.tzinfo is None:
        d = d.replace(tzinfo=dt.timezone(dt.timedelta(hours=5, minutes=30)))
    return d.astimezone(dt.timezone.utc)


def parse(xml_bytes, source, topic):
    root = ET.fromstring(xml_bytes)
    items = [e for e in root.iter() if e.tag.split('}')[-1] in ('item', 'entry')]
    out = []
    for e in items:
        title = re.sub(r'\s+', ' ', text(e, 'title'))
        link = text(e, 'link').strip()
        d = when(text(e, 'pubDate') or text(e, 'published') or text(e, 'updated') or text(e, 'date'))
        if not title or not link.startswith('http') or not d:
            continue
        if SKIP.search(title):
            continue
        t = topic
        if source in ('SEBI', 'RBI'):
            if source == 'SEBI' and not SEBI_KEEP.search(title):
                continue
        elif MF_WORDS.search(title):
            t = 'Mutual funds'
        elif REG_WORDS.search(title):
            t = 'SEBI & RBI'
        elif ECON_WORDS.search(title):
            t = 'Economy'
        elif topic == 'Mutual funds':
            continue  # money / markets feeds carry other stories too; keep only fund-related ones
        out.append({'t': title[:220], 'u': link, 's': source, 'k': t, 'd': d.strftime('%Y-%m-%dT%H:%M:%SZ')})
    return out


def build(now=None, days=4, limit=45, feeds=FEEDS, loader=fetch):
    now = now or dt.datetime.now(dt.timezone.utc)
    seen, items, ok = set(), [], []
    for source, url, topic in feeds:
        try:
            got = parse(loader(url), source, topic)
            ok.append(source)
        except Exception as e:  # one bad feed must not stop the others
            print('skip %s %s: %s' % (source, url, e), file=sys.stderr)
            continue
        for it in got:
            key = re.sub(r'[^a-z0-9]', '', it['t'].lower())[:80]
            age = (now - dt.datetime.strptime(it['d'], '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=dt.timezone.utc)).days
            if key in seen or age > days or age < -1:
                continue
            seen.add(key)
            items.append(it)
    items.sort(key=lambda x: x['d'], reverse=True)
    # keep a balance of topics so one busy feed does not crowd out the rest
    picked, per = [], {}
    for it in items:
        if per.get(it['k'], 0) < limit // 2:
            picked.append(it)
            per[it['k']] = per.get(it['k'], 0) + 1
        if len(picked) >= limit:
            break
    return {'updated': now.strftime('%Y-%m-%dT%H:%M:%SZ'), 'sources': sorted(set(ok)), 'items': picked}


def main():
    data = build()
    if not data['items']:
        print('no news items fetched; keeping the previous file', file=sys.stderr)
        return
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print('wrote %d news items from %s' % (len(data['items']), ', '.join(data['sources'])))


if __name__ == '__main__':
    main()
