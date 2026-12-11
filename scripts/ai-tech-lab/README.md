# AI Tech Lab #1 signups (Thu Jan 28, 2027)

Page: `/ai-tech-lab` (noindex until launch). Form posts to `/api/techlab-signup`, which forwards to the
Apps Script in this folder. The script is the source of truth for the seat count.

```
ai-tech-lab.html -> api/techlab-signup.mjs -> mailer.gs (Google Sheet + Gmail + HubSpot)
```

## What it does
- Seat cap 60 and laptop cap 60 (`CONFIG.SEAT_CAP`, `CONFIG.LAPTOP_CAP`). Past the seat cap, people go on the waitlist.
- One row per signup in the "Signups" tab. Use it as the door list (Checked in column).
- Upserts a HubSpot contact by email with six "AI Tech Lab" contact properties (created by `setup()`).
- Emails from the Gmail account that owns the script: confirmation or waitlist at signup, then reminders
  Jan 21 10 AM, Jan 27 10 AM and Jan 28 noon (Central) to everyone Registered.
- Cancel: set Status to `Cancelled`, then AI Tech Lab menu > Fill open seats from waitlist (emails the next person).
- Personal Gmail can send about 100 emails a day from Apps Script; 60 seats fit inside that.

## Go-live steps (in order)
1. Confirm the room address and how many people it holds. Set `CONFIG.WHERE`, `CONFIG.ENTRY_NOTE`, `CONFIG.SEAT_CAP`,
   then `WHERE_CONFIRMED: true`.
2. Create a Google Sheet "AI Tech Lab Signups", open Extensions > Apps Script, paste `mailer.gs`, and replace
   `appsscript.json` (Project Settings > show manifest) with the one here.
3. HubSpot: create a private app token with scopes `crm.objects.contacts.read`, `crm.objects.contacts.write`,
   `crm.schemas.contacts.read`, `crm.schemas.contacts.write`.
4. Script properties: `SIGNUP_KEY` (long random string) and `HUBSPOT_TOKEN`.
5. Run `setup` once and allow the permissions. Then menu > Send me a test of every email.
6. Deploy > New deployment > Web app, Execute as Me, Who has access Anyone. Copy the /exec URL.
7. Vercel env vars (Production): `TECHLAB_SCRIPT_URL` = the /exec URL, `TECHLAB_KEY` = the same SIGNUP_KEY,
   `TECHLAB_OPEN` = `1`. Redeploy.
8. In `ai-tech-lab.html`, switch robots to `index, follow, max-image-preview:large` and add the page to `sitemap.xml`.
   Merge to `site-scrollcraft`.
