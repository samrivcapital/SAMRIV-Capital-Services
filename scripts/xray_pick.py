"""Pick the monthly portfolio files for a given month from a list of links found on an AMC's page.

AMCs name their files in many ways ("November 2026", "Nov-26", "30112026", "2026/11", "nov2026"...),
so a link counts for a month when its URL or its visible text mentions that month and year, and it is
not a fortnightly, half-yearly, factsheet, risk-o-meter or similar file.
"""
import re
import urllib.parse

MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
SKIP = re.compile(r'fortnight|half[\s_-]*year|semi[\s_-]*annual|annual[\s_-]*report|factsheet|fact[\s_-]*sheet|risk[\s_-]*o[\s_-]*meter|riskometer|'
                  r'product[\s_-]*label|\bter\b|expense|unclaimed|voting|stewardship|nav[\s_-]*history|dividend|idcw|scheme[\s_-]*information|'
                  r'\bsid\b|\bkim\b|addend|notice|ytm|debt[\s_-]*portfolio[\s_-]*fortnightly|aum|investor[\s_-]*complaint|average|dashboard|'
                  r'transaction|overlap|empanel|risk[\s_-]*param|proxy|stress[\s_-]*test|liquidity|commission|brokerage|sector[\s_-]*wise|(^|_)ir_|prc[\s_-]*matrix', re.I)


def month_tokens(y, m):
    mon = MONTHS[m - 1]
    yy = str(y)[2:]
    last = [31, 29 if y % 4 == 0 else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]
    D, E = r'(?<!\d)', r'(?!\d)'
    return [
        rf'{mon}[\s_\-.,]*(\d{{1,2}}(st|nd|rd|th)?[\s_\-.,]*)?{y}', rf'{mon[:3]}[a-z]*[\s_\-.,]*(\d{{1,2}}[\s_\-.,]*)?({y}|{yy}{E})',
        rf'{D}{last}[\s_\-./]*{m:02d}[\s_\-./]*({y}|{yy}{E})', rf'{D}{y}[\s_\-./]*{m:02d}[\s_\-./]*{last}{E}',
        rf'{D}{last}[\s_\-.]*{mon[:3]}[a-z]*[\s_\-.]*({y}|{yy}{E})', rf'{y}[/_\-]{mon[:3]}', rf'{D}{y}[_\-]?{m:02d}(?![0-9A-Za-z])',
        rf'{D}(2[5-9]|3[01])[\s_\-.]*{m:02d}[\s_\-.]*({y}|{yy}{E})',
    ]


def matches_month(text, y, m):
    t = text.lower()
    return any(re.search(p, t) for p in month_tokens(y, m))


def any_month(text, y):
    return any(matches_month(text, yy, mm) for yy in (y - 1, y, y + 1) for mm in range(1, 13))


def pick(files, y, m):
    """files: [{'u': url, 't': link text}] -> urls for that month (Excel/zip only)."""
    out = []
    for f in files:
        u = f['u']
        full = urllib.parse.unquote(u)
        base = full.split('/')[-1]                       # file name (and query, e.g. viewfile.php?file=...)
        path, _, q = u.partition('?')
        if q and 'file' not in q.lower():                # a query such as ?prefix=documents/... is not the file name
            base = urllib.parse.unquote(path).split('/')[-1]
        if not re.search(r'\.(xlsx?|xlsb|zip)(\?|$|&)', base, re.I):
            continue
        if SKIP.search(base) or SKIP.search((f.get('t') or '')[:80]):
            continue
        name = base
        # trust the file name first; use the link text only when the name carries no month at all
        if matches_month(name, y, m) or (not any_month(name, y) and matches_month((f.get('t') or '')[:120], y, m)):
            out.append(u)
    return sorted(set(out))
