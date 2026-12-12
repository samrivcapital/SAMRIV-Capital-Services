"""Read an AMC monthly portfolio Excel file (SEBI standard layout) into schemes and holdings.

Every AMC uses the same SEBI columns -- Name of the Instrument, ISIN, Industry / Rating, Quantity,
Market/Fair Value (Rs. in Lakhs), % to Net Assets -- but places them differently, so this reader
looks for the header row on each sheet instead of relying on fixed positions.
"""
import re
import zipfile

import pandas as pd

ISIN_RE = re.compile(r'^[A-Z]{2}[A-Z0-9]{9}[0-9]$')


def _engine(path):
    if path.lower().endswith('.xlsb'):
        return 'pyxlsb'
    with open(path, 'rb') as f:
        head = f.read(8)
    if head.startswith(b'PK') and zipfile.is_zipfile(path):
        return 'openpyxl'
    if head.startswith(b'\xd0\xcf\x11\xe0'):
        return 'xlrd'
    return None


def _num(v):
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return None if v != v else float(v)
    s = str(v).strip().replace(',', '').replace('%', '')
    if s in ('', '-', 'NIL', 'Nil', 'nil', '$', '#'):
        return None
    s = s.lstrip('$#^*').rstrip('$#^*')
    try:
        return float(s)
    except ValueError:
        return None


def _txt(v):
    if v is None or (isinstance(v, float) and v != v):
        return ''
    return str(v).strip()


def _clean(t):
    t = re.sub(r'\s+', ' ', t or '').strip()
    return re.sub(r'[\s#*^$@~\u00a5\u2020\u2021]+$', '', t).strip()


def _is_header(r):
    low = [re.sub(r'\s+', ' ', _txt(c).lower()) for c in r]
    return any(c == 'isin' or c.startswith('isin') for c in low) and any('% to' in c or '% of' in c or c.startswith('% ') or 'percentage to' in c or 'percent to' in c or '%to' in c for c in low) \
        and any('quantity' in c for c in low)


def _find_header(rows):
    return next((i for i, r in enumerate(rows[:60]) if _is_header(r)), None)


def _find_headers(rows):
    return [i for i, r in enumerate(rows) if _is_header(r)]


def _col(low, *keys, exclude=()):
    for j, c in enumerate(low):
        if any(k in c for k in keys) and not any(x in c for x in exclude):
            return j
    return None


SECTION_RULES = [
    ('deriv', ('derivative', 'futures', 'options', 'index futures', 'stock futures')),
    ('foreign', ('foreign', 'overseas', 'international', 'adr', 'gdr')),
    ('equity', ('equity',)),
    ('other', ('mutual fund unit', 'units of', 'reit', 'invit', 'exchange traded fund', 'etf units', 'gold', 'silver')),
    ('debt', ('debt', 'money market', 'certificate of deposit', 'commercial paper', 'treasury', 'government', 'bond',
              'debenture', 'securitised', 'state development', 'g-sec', 'gsec', 'sdl', 'ncd')),
    ('cash', ('treps', 'repo', 'cash', 'net receivable', 'net current', 'margin', 'call money', 'others')),
]


def _section(text):
    t = text.lower()
    for name, keys in SECTION_RULES:
        if any(k in t for k in keys):
            return name
    return None


def _scheme_name(rows, hdr):
    # "SCHEME NAME : xyz" (in one cell, or the label in one cell and the name in the next)
    for r in rows[:hdr]:
        cells = [_txt(c) for c in r]
        for j, t in enumerate(cells):
            m = re.match(r'(?i)\s*scheme\s*(?:name)?\s*[:\-]\s*(.*)$', t) or re.match(r'(?i)\s*scheme\s*name\s*(.*)$', t)
            if m:
                nm = m.group(1).strip() or next((c for c in cells[j + 1:] if c), '')
                if nm:
                    return re.sub(r'\s+', ' ', re.split(r'\n|\(an |\(An ', nm)[0]).strip()
    # "Monthly portfolio statement of XYZ Fund as on ..."
    for r in rows[:hdr]:
        for c in r:
            m = re.search(r'(?i)portfolio statement\s+(?:of|for)\s+(?:the\s+)?(.+?\b(?:fund|etf|fof)\b)', _txt(c))
            if m:
                return re.sub(r'\s+', ' ', m.group(1)).strip()
    for r in rows[:hdr]:
        for c in r:
            t = _txt(c)
            if not t:
                continue
            for line in t.split('\n'):                     # one cell may hold "XYZ Mutual Fund" and the scheme name on two lines
                first = re.split(r'(?i)\(\s*an |\s[-–]\s+an\s', line)[0].strip()   # drop "(An open ended …)" / " - An open ended …"
                low = first.lower()
                if not first or any(x in low for x in ('asset management', 'monthly portfolio', 'portfolio statement', 'registered office', 'cin:',
                                                       'investment manager', 'back to index')):
                    continue
                if re.sub(r'\s*\(.*?\)\s*$', '', low).endswith('mutual fund'):   # "XYZ MUTUAL FUND (LIVE SCHEMES)" is the AMC, not a scheme
                    continue
                if re.search(r'\b(fund|etf|fof|plan|scheme)\b', low) and len(first) <= 120:
                    return re.sub(r'\s+', ' ', first)
    return None


def parse_sheets(df, hint=None):
    """One sheet may hold one scheme, or several schemes one below the other (e.g. UTI)."""
    rows = df.values.tolist()
    hs = _find_headers(rows)
    if len(hs) <= 1:
        r = parse_sheet(rows, hint)
        return [r] if r else []
    out = []
    for j, h in enumerate(hs):
        start = hs[j - 1] + 1 if j else 0
        # the block runs from just after the previous scheme's data to just before the next scheme's title lines
        nxt = hs[j + 1] if j + 1 < len(hs) else len(rows)
        top = max(start, h - 10)
        r = parse_sheet(rows[top:nxt], None, title_rows=rows[top:h])
        if r:
            out.append(r)
    return out


def parse_sheet(rows, hint=None, title_rows=None):
    hdr = _find_header(rows) if title_rows is None else len(title_rows)
    if hdr is None:
        return None
    low = [re.sub(r'\s+', ' ', _txt(c).lower()) for c in rows[hdr]]
    ci = {
        'isin': _col(low, 'isin'),
        'name': _col(low, 'name of the instrument', 'name of instrument', 'instrument', 'issuer', 'security', 'company'),
        'ind': _col(low, 'industry', 'rating', 'sector'),
        'qty': _col(low, 'quantity', exclude=('%',)),
        'mv': _col(low, 'market', 'fair value', 'value', 'mkt val', 'mkt. val'),
        'pct': _col(low, '% to', '% of', 'percentage to', 'percent to', '%to'),
    }
    if None in (ci['isin'], ci['qty'], ci['mv'], ci['pct']):
        return None
    if ci['name'] is None or ci['name'] == ci['isin']:
        ci['name'] = max(0, ci['isin'] - 1)
    name = _scheme_name(rows, hdr) or hint
    if name:
        name = _clean(re.sub(r'(?i)\s*\(\s*(erstwhile|formerly)[^)]*\)?', '', name))
    sec, out, aum = 'equity', [], None
    for r in rows[hdr + 1:]:
        cells = [_txt(c) for c in r]
        if not any(cells):
            continue
        get = lambda k: r[ci[k]] if ci[k] is not None and ci[k] < len(r) else None
        isin = _txt(get('isin')).upper().replace(' ', '')
        nm = _txt(get('name'))
        if not nm:   # some sheets put the name one column left (after a code column)
            nm = next((c for c in cells[:ci['isin']] if c and not re.fullmatch(r'[A-Z0-9]{3,10}|\(?[a-zA-Z0-9]{1,3}\)?', c)), '')
        mv, pct, qty = _num(get('mv')), _num(get('pct')), _num(get('qty'))
        line = ' '.join(c for c in cells if c)
        lowl = line.lower()
        if ('grand total' in lowl or 'net assets' in lowl) and not ISIN_RE.match(isin):
            if mv and (aum is None or mv > aum):
                aum = mv
            if 'grand total' in lowl:
                break          # notes, NAV tables and performance tables follow
            continue
        if lowl.startswith('notes') or lowl.startswith('note :') or lowl.startswith('notes :'):
            break
        if not ISIN_RE.match(isin):
            if 'total' in lowl:
                continue
            s = _section(nm or line)
            if (mv is None or pct is None) and s:
                sec = s
            continue          # TREPS, net receivables and cash lines: cash is worked out as the balance
        if mv is None:
            continue
        s = sec
        if s in ('equity', 'foreign') and not isin.startswith('IN'):
            s = 'foreign'
        out.append({'isin': isin, 'name': _clean(nm)[:90], 'ind': _clean(_txt(get('ind')))[:60],
                    'qty': qty, 'mv': mv, 'pct': pct or 0.0, 'sec': s})
    if not out:
        return None
    tot = sum(h['pct'] for h in out if h['sec'] != 'deriv')
    if 0 < tot <= 1.6:   # this AMC writes 0.0366 for 3.66%
        for h in out:
            h['pct'] *= 100
    held = sum(h['pct'] for h in out if h['sec'] != 'deriv')
    out.append({'isin': '', 'name': 'Cash, TREPS and net receivables', 'ind': '', 'qty': None, 'mv': None,
                'pct': round(100 - held, 4), 'sec': 'cash'})
    if aum is None:
        p = sum(h['pct'] for h in out if h['sec'] not in ('deriv', 'cash'))
        m = sum(h['mv'] for h in out if h['sec'] not in ('deriv', 'cash'))
        aum = m / p * 100 if p > 0 else m
    return {'name': name, 'aum_lakh': aum, 'holdings': out}


def parse_file(path):
    eng = _engine(path)
    sheets = pd.read_excel(path, sheet_name=None, header=None, engine=eng)
    # last resort for the scheme name: the file name, e.g. "..._November_2026_SamcoELSSTaxSaverFund.xlsx"
    import os
    stem = os.path.splitext(os.path.basename(path))[0]
    tail = re.split(r'20\d\d', stem)[-1]
    words = [w for w in re.split(r'[\s_\-]+', re.sub(r'(?<=[a-z])(?=[A-Z])', ' ', tail)) if w.isalpha()]
    hint = ' '.join(words) if any(w.lower() in ('fund', 'etf', 'fof') for w in words) else None
    found = {}
    for sh, df in sheets.items():
        try:
            lst = parse_sheets(df, hint if len(sheets) == 1 else None)
        except Exception:
            lst = []
        for s in lst:
            if not s or not s['name']:
                continue
            # "Portfolio of Kotak Flexicap Fund as on 30 Nov 2026" -> "Kotak Flexicap Fund"
            s['name'] = re.sub(r'(?i)\s+as\s+(on|at)\b.*$', '', re.sub(r'(?i)^\s*(monthly\s+)?portfolio\s+(statement\s+)?of\s+(the\s+)?', '', s['name'])).strip()
            k = s['name'].lower()
            if k not in found or len(s['holdings']) > len(found[k]['holdings']):
                found[k] = s
    return list(found.values())
