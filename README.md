# SAMRIV Capital Services

Website for SAMRIV Capital Services, an AMFI registered Mutual Fund Distributor (ARN-327357). *Where purpose meets prosperity.*

## Files

- `index.html` – landing page (includes a "Know your risk profile" shortcut)
- `styles.css` – design, light and dark themes
- `script.js` – scroll animations, theme switch, calculators, WhatsApp contact form
- `values.html` – Our Values page (five values with sliding cards, values in practice)
- `knowledge.html` – Knowledge Centre page (basics, fund types, ways to invest, tax guide, updates, glossary, FAQs)
- `risk-profile.html` + `risk.js` – Risk Profile assessment (25 questions in 5 steps: risk capacity, risk attitude, knowledge & experience; action points and indicative asset mix)
- `updates.js` – industry news shown on the Knowledge Centre page (edit this file to add news, newest first)
- `assets/` – favicon and logo images
- `tools.html` – all free tools in one place (the menu's Tools dropdown links here)
- `fund.html` + `compare.html` + `funds.js` – Fund lookup and Compare funds (Regular plans, Growth option)
- `calculators.html` + `calculators.js` – 18 calculators
- `portfolio-review.html` + `review-app.html` + `review-backend.js` – Portfolio Review (beta); backend in `backend/` (Google Apps Script)
- `privacy.html`, `terms.html`, `commission-disclosure.html`, `grievance.html` – policies

## Fund data (updated every night)

- `scripts/update_fund_data.py` downloads AMFI's NAV files and writes `data/funds.json` (latest NAV, returns, category rank of every active Regular-Growth fund) and `data/nav/<code>.json` (month-end NAV history from Jan 2013).
- `.github/workflows/update-fund-data.yml` runs it at 11:45 pm and 7:45 am IST and commits the new data; Hostinger then publishes it on samriv.in.
- Run it by hand from the GitHub **Actions** tab → *Update fund data* → *Run workflow*.

## Hosting

samriv.in is hosted on Hostinger, which deploys automatically from the `main` branch of this repository.
