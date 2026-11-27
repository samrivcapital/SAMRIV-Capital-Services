# Portfolio Review – go-live setup (about 15 minutes)

The website does the screens. This small Google script (on the SAMRIV Google account) does the work:
runs the review with Claude, reads AMFI NAV data, emails the PDF to the client and alerts SAMRIV.

## You need
- The SAMRIV Google account (samrivcapital@gmail.com)
- A Claude API key: sign up at console.anthropic.com → API keys → Create key. Add some credit (roughly ₹20–30 per review).

## Step 1 – Google Sheet for leads
1. Open sheets.google.com → Blank sheet → name it **SAMRIV Reviews**.
2. Copy its ID from the address bar: the long text between `/d/` and `/edit`.

## Step 2 – Create the script
1. Go to script.google.com → **New project** → name it **SAMRIV Review Backend**.
2. Delete what is in `Code.gs` and paste the whole of `backend/Code.gs`. Save.
3. Left menu **Project Settings** (gear) → **Script properties** → add:

| Property | Value |
|---|---|
| `ANTHROPIC_API_KEY` | your Claude API key |
| `SHARED_KEY` | any long random text, e.g. `samriv-7Kq2xP9w-review` |
| `SHEET_ID` | the Sheet ID from Step 1 |
| `NOTIFY_EMAIL` | samrivcapital@gmail.com |
| `MAX_REVIEWS_PER_DAY` | 60 (Claude calls per day; 2 per review) |

## Step 3 – Check it
1. Back in the editor, choose the function **testSetup** at the top → **Run**.
2. Google asks for permission (Gmail, Sheets, external requests) → Allow.
3. Open **Execution log**. You should see: keys "set", AMFI scheme counts, Claude `ok: true`, and a test lead email in your inbox.

## Step 4 – Publish it
1. **Deploy → New deployment** → type **Web app**.
2. Execute as: **Me**. Who has access: **Anyone**. → Deploy.
3. Copy the **Web app URL** (ends with `/exec`).

## Step 5 – Connect the website
Open `review-config.js` and paste the two values:
```
url: 'https://script.google.com/macros/s/....../exec',
key: 'the same SHARED_KEY text'
```
Send me the URL and key, or edit the file on GitHub yourself. The review page goes live as soon as it is saved.

## What happens on every review
- The client's report appears on screen and can be downloaded.
- If the client gave an email, the PDF is emailed to them **from samrivcapital@gmail.com**.
- SAMRIV gets a lead email with the client's details and the PDF.
- A row is added to the **Reviews** tab of the Sheet.
- Optional WhatsApp alert: add `WA_TOKEN`, `WA_PHONE_ID`, `WA_TO`, `WA_TEMPLATE` (WhatsApp Cloud API).

## Good to know
- Gmail sends up to about 100 emails a day from a free account.
- `MAX_REVIEWS_PER_DAY` protects your Claude credit. Raise it when traffic grows.
- If you change `Code.gs` later: **Deploy → Manage deployments → Edit → New version**. The URL stays the same.
