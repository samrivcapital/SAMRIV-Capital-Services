# Portfolio Review – switch it on (about 10 minutes)

The website is ready. It needs one small Google script on the SAMRIV Google account to
run the review, read AMFI NAV data and send the emails. Only you can do these steps,
because they need your logins.

## 1. Get a Claude API key (3 min)
1. Go to **console.anthropic.com** and sign up / log in.
2. **Billing** → add a card and some credit (a review costs roughly ₹20–30).
3. **API keys** → **Create key** → copy it.

## 2. Create the Google script (5 min) – logged in as samrivcapital@gmail.com
1. Open **script.google.com** → **New project**. Rename it **SAMRIV Review Backend**.
2. Delete everything in `Code.gs`. Paste the whole of **backend/Code.gs** from the website files. Press **Save**.
3. Left menu **⚙ Project Settings** → scroll to **Script properties** → **Add script property**:
   - Property: `ANTHROPIC_API_KEY`  Value: the key from step 1 → **Save**.
4. Back to the **‹› Editor**. In the top bar choose the function **testSetup** → **Run**.
   Google asks for permission → choose the SAMRIV account → **Advanced** → **Go to SAMRIV Review Backend** → **Allow**.
5. The log at the bottom should show AMFI scheme counts, `Claude: {"ok":true…}` and a test lead email arrives in your inbox.
   A Google Sheet **SAMRIV Portfolio Reviews** is created in your Drive for the leads.

## 3. Publish it (1 min)
1. **Deploy** → **New deployment** → gear icon → **Web app**.
2. Execute as: **Me**. Who has access: **Anyone**. → **Deploy**.
3. Copy the **Web app URL** (ends with `/exec`) and send it to me.

I put the URL in the website and push. The review goes live right away.

## Good to know
- Every review: the client sees the report, gets the PDF by email (if they gave one) from samrivcapital@gmail.com, and you get a lead email with the PDF plus a row in the Sheet.
- Safety cap: 60 Claude calls a day (2 per review). Change it with a script property `MAX_REVIEWS_PER_DAY`.
- Gmail sends about 100 emails a day from a free account.
- If the script code changes later: **Deploy → Manage deployments → ✎ Edit → Version: New version → Deploy**. The URL stays the same.
- Optional WhatsApp alert: script properties `WA_TOKEN`, `WA_PHONE_ID`, `WA_TO`, `WA_TEMPLATE` (WhatsApp Cloud API).

## Lead follow-up (Leads tab, WhatsApp alert, follow-up emails) – added 15 Dec 2026

1. Open the Apps Script project → replace all of **Code.gs** with the new backend/Code.gs → **Save**.
2. **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy** (the web app link stays the same).
3. In the editor choose the function **setupFollowUpTrigger** → **Run** → allow the permissions.
   - This creates the **Leads** tab in your Google Sheet and turns on the follow-up emails (every morning, about 10 am IST).
4. WhatsApp alert on your own phone (free, optional):
   - Save **+34 644 51 95 23** in your phone as "CallMeBot".
   - From your WhatsApp number send it: `I allow callmebot to send me messages`
   - It replies with an **apikey**.
   - In **Project Settings → Script properties** add `CALLMEBOT_PHONE` = `918690442078` (your number with 91) and `CALLMEBOT_KEY` = the apikey.

How it works
- Every portfolio review, risk profile, goal plan and website call-back request is added to **Leads** with Status **New**.
- You get an email alert at once (and a WhatsApp alert if step 4 is done).
- Clients who gave an email get a short, polite email on **day 2** and **day 7**, only while their Status is **New**.
- Change Status to Contacted / Meeting fixed / Became client / Not interested / Stop emails and the emails stop for that person.
- To pause all follow-up emails: add the Script property `FOLLOWUPS` = `off`.
