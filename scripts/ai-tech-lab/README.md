# Next Step Tech Lab, Session 01 signups (live on Zoom, Thu Jan 28, 2027, 6-7:30 PM CT)

Page: `/ai-tech-lab` (noindex until launch). Form posts to `/api/techlab-signup`, which forwards to the
Apps Script in this folder. The script is the source of truth for the seat count.

```
ai-tech-lab.html -> api/techlab-signup.mjs -> mailer.gs (Google Sheet + Gmail + HubSpot)
```

## What it does
- Seat cap 60 (`CONFIG.SEAT_CAP`). Past it, people go on the waitlist.
- One row per signup in the "Signups" tab. Use it as the attendance list (Checked in column).
- Upserts a HubSpot contact by email with five "AI Tech Lab" contact properties (created by `setup()`).
- Emails from the Gmail account that owns the script: confirmation or waitlist at signup, then reminders
  Jan 21 10 AM, Jan 27 10 AM and Jan 28 noon (Central) to everyone Registered.
- Every email carries the Zoom join link from `CONFIG.ZOOM_LINK`.
- Cancel: set Status to `Cancelled`, then Tech Lab menu > Fill open seats from waitlist (emails the next person).
- Personal Gmail can send about 100 emails a day from Apps Script; 60 seats fit inside that.

## Go-live steps (in order)
1. Make the Zoom meeting (a meeting, not a webinar, so people can unmute and use breakout rooms) for Thu Jan 28,
   5:50 to 7:45 PM Central, on a paid Zoom plan (free meetings end at 40 minutes). Paste its link into
   `CONFIG.ZOOM_LINK` and, if you like, the meeting ID and passcode into `CONFIG.ZOOM_ID_LINE`.
2. Create a Google Sheet "Tech Lab Signups", open Extensions > Apps Script, paste `mailer.gs`, and replace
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
