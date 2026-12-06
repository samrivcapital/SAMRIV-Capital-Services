# SAMRIV Capital Services

Website for SAMRIV Capital Services, an AMFI registered Mutual Fund Distributor (ARN-327357). *Where purpose meets prosperity.*

## Files

- `index.html` – landing page (includes a "Know your risk profile" shortcut)
- `styles.css` – design, light and dark themes
- `script.js` – scroll animations, theme switch, calculators, WhatsApp contact form
- `values.html` – Our Values page (five values with sliding cards, values in practice)
- `knowledge.html` + `knowledge-live.js` – Knowledge Centre in three groups: Stay updated (market update, news, categories, industry updates, newsletter), Learn (basics, fund types, ways to invest, tax) and Quick help (glossary, FAQs)
- `market-update.html` + `market.js` – daily Market update and Sector spotlight, with downloadable 1080 × 1350 social media cards and captions
- `backtest.html` – SIP backtest on real NAVs
- `risk-profile.html` + `risk.js` – Risk Profile assessment (25 questions in 5 steps: risk capacity, risk attitude, knowledge & experience; action points and indicative asset mix)
- `updates.js` – industry news shown on the Knowledge Centre page (edit this file to add news, newest first)
- `assets/` – favicon and logo images
- `tools.html` – all free tools in one place (the menu's Tools dropdown links here)
- `fund.html` + `compare.html` + `funds.js` – Fund lookup and Compare funds (Regular plans, Growth option): returns, ranks, expense ratio and 3-year risk ratios; compare up to 8 funds, categories, and funds within a category
- `calculators.html` + `calculators.js` – 20 calculators
- `portfolio-review.html` + `review-app.html` + `review-backend.js` – Portfolio Review (beta); backend in `backend/` (Google Apps Script)
- `privacy.html`, `terms.html`, `commission-disclosure.html`, `grievance.html` – policies

## Fund data (updated every night)

- `scripts/update_fund_data.py` downloads AMFI's NAV files and writes `data/funds.json` (latest NAV, returns, category rank of every active Regular-Growth fund) and `data/nav/<code>.json` (month-end NAV history from Jan 2013).
- `.github/workflows/update-fund-data.yml` runs it at 11:45 pm and 7:45 am IST and commits the new data; Hostinger then publishes it on samriv.in.
- It also adds the 1-day and 1-week change, the Regular-plan expense ratio (TER, from AMFI) and 3-year risk ratios (volatility, Sharpe, Sortino, beta, alpha, worst fall, up/down capture against the category average; liquid funds as the risk-free rate).
- `scripts/update_market.py` then writes the day's Market update and Sector spotlight to `data/daily/` (one file per market day, kept as an archive, plus `latest.json` and `index.json`).
- Run it by hand from the GitHub **Actions** tab → *Update fund data* → *Run workflow*.

## News and newsletter

- `scripts/update_news.py` (workflow *Update news*, about 12:05 am IST) writes `data/news.json` from publishers' RSS feeds.
- Newsletter sign-ups go to the Apps Script backend (`action: "subscribe"`, sheet tab *Subscribers*). In Apps Script run `setupNewsletterTrigger()` once; `sendNewsletter()` then emails the latest market update every morning to daily subscribers and on Saturdays to weekly subscribers.

## Hosting

samriv.in is hosted on Hostinger, which deploys automatically from the `main` branch of this repository.
