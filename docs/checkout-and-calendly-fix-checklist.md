# Status update: Dec 18, 2026, ~10:45 PM CT

Done tonight (nothing merged, nothing deployed):

- [x] **Stripe $300/mo Contract-Ready link created** (live mode, AMC Professionals LLC account): product `Next Step OS — Contract Ready`, recurring $300.00 USD monthly price, Payment Link https://buy.stripe.com/6oUfZi1LQd0ecam6Cq3Ru0i. After payment it redirects to `https://www.nextstep-os.com/contract-ready-success.html`.
- [x] **Placeholder replaced** in `contract-ready.html` (lines 163/166, 212/215, 250/253) with https://buy.stripe.com/6oUfZi1LQd0ecam6Cq3Ru0i.
- [x] **New free Floor Audit booking event created** in Calendly: `Next Step OS — Floor Audit Session`, https://calendly.com/amcprofessionalscs/next-step-os-floor-audit-session (active, free / is_paid false, 60 min, same locations as /office-hours, America/Chicago availability). `floor-audit-success.html` now books this event instead of `/office-hours`.
- [x] **/office-hours left alone**: still inactive and still is_paid true. Not activated, so paid Floor Audit buyers cannot be charged twice.
- [x] **Availability time zone set to America/Chicago** on the Fit Check, the 15-Minute Call, and the new Floor Audit Session. Each now has its own event schedule with the same days and hours as before (Mon–Fri 9:00 AM–1:30 PM, plus the existing date overrides). The account default schedule "Working hours" is unchanged and still America/New_York.

Still needs Demonte in the Calendly web app or Stripe dashboard:

- [ ] **Turn the Fit Check back on** (`/next-step-os-free-20-minute-fit-check`). It is still inactive. The API accepted the request but left it off.
- [ ] **Turn the 15-Minute Call back on** (`/next-step-os-15-minute-call`). It was active earlier tonight and switched off at the same moment the new Floor Audit Session event was created (10:37 PM CT). The API ignored the request to turn it back on. `contract-ready-success.html` books this event, so kickoff booking is broken until it is back on. If Calendly only allows one active event on the current plan, decide which events stay on.
- [ ] **Account time zone**: still America/New_York. The API has no way to change it. Profile icon, then Account settings, then Time zone, then Central Time (America/Chicago).
- [ ] **Default "Working hours" schedule**: still America/New_York. Only matters for events that use the default schedule.
- [ ] **$197 Floor Audit Payment Link redirect** (`https://buy.stripe.com/28EbJ14sF7Nec0a1odcZa08`): NOT changed. That link is not in the connected Stripe account (AMC Professionals LLC live: 19 payment links, active and inactive, none match; no Floor Audit product). It likely lives in a different Stripe account. Set its after-payment redirect to `https://www.nextstep-os.com/floor-audit-success.html` from whichever account owns it, after this PR is deployed.
- [ ] Review and merge this PR, then deploy `site-scrollcraft`. Until then the success pages return 404 on www.nextstep-os.com.

The original audit below is kept for reference; line numbers there are from before tonight's edits.

---

# Checkout and Calendly fix checklist

Branch audited: `site-scrollcraft` plus this PR's changes. Every `*.html` file was searched for `calendly.com` and `buy.stripe.com`. Line numbers are as of this PR.

## 0. Read this first

- **Nothing is deployed by this PR.** It only adds pages and a checklist. The site is served from `site-scrollcraft`.
- `contract-ready.html` has a **placeholder** Stripe link (`https://buy.stripe.com/REPLACE_WITH_CONTRACT_READY_300_MO_LINK`). Do not merge until the real $300/mo Payment Link is pasted in (Section 3, step 6), or visitors hit a dead button.
- **GA4 not live yet:** commit `2a9e3ec` ("Merge pull request #11 ... ga4-gtag") put GA4 tag `G-XT1DC9Q6C3` on `site-scrollcraft`, but it is **not yet live** on www.nextstep-os.com. The new success pages include the same tag, so purchase tracking starts only after `site-scrollcraft` is deployed. Until then GA4 will not see these visits.

## 1. Inactive Calendly link: every place it appears

Link: `https://calendly.com/amcprofessionalscs/next-step-os-free-20-minute-fit-check`

This event is **INACTIVE** in Calendly. The only active event is `/next-step-os-15-minute-call`. Total: **37 links in 10 files**.

| File | Line(s) |
|---|---|
| `adult-family-home-shift-checklist.html` | 57, 68, 113, 146, 158 |
| `ai-setups/10-leads-thanks.html` | 50 |
| `ai-setups/10-leads-while-i-hit-the-gym.html` | 50 |
| `ai-systems-milwaukee.html` | 57, 68, 173, 185 |
| `care-homes.html` | 23, 57, 68, 145, 147, 194, 206 |
| `contract-ready.html` | 171, 220, 258 (lines 167, 216, 254 are the HTML comments marking the link inactive) |
| `floor-audit.html` | 57, 68, 114, 139, 151 |
| `free-thanks.html` | 50 |
| `free.html` | 58 |
| `index.html` | 22, 329, 449, 460, 464, 465, 466, 514, 548 |

Notes:
- `index.html:22`, `floor-audit.html:23` and `care-homes.html:23` are inside JSON-LD (structured data) blocks, not visible buttons. They still point at the dead link.
- `contract-ready.html` keeps the fit-check link as the secondary CTA ("Book a Free Fit Check") with an HTML comment marking it inactive.
- The new `contract-ready-success.html` and `floor-audit-success.html` do **not** use the inactive link. They use `/next-step-os-15-minute-call` and `/office-hours` respectively (each commented).

Active Calendly links used by the new pages (not part of the inactive list):
- `contract-ready-success.html:77` `https://calendly.com/amcprofessionalscs/next-step-os-15-minute-call` (the only active event)
- `floor-audit-success.html:69` `https://calendly.com/amcprofessionalscs/office-hours` (OS Audit; confirm the slug)

## 2. Stripe links: every place they appear

| Link | File | Line(s) | Product |
|---|---|---|---|
| `https://buy.stripe.com/28EbJ14sF7Nec0a1odcZa08` | `adult-family-home-shift-checklist.html` | 146 | $197 Floor Audit (live) |
| `https://buy.stripe.com/8x27sM9ei7FU6Q21i63Ru0h` | `ai-setups/10-leads-while-i-hit-the-gym.html` | 60, 84 | $47 AI setup |
| `https://buy.stripe.com/28EbJ14sF7Nec0a1odcZa08` | `ai-systems-milwaukee.html` | 68, 173 | $197 Floor Audit (live) |
| `https://buy.stripe.com/28EbJ14sF7Nec0a1odcZa08` | `care-homes.html` | 23, 68, 146, 194 | $197 Floor Audit (live) |
| `https://buy.stripe.com/28EbJ14sF7Nec0a1odcZa08` | `floor-audit.html` | 23, 68, 114, 139 | $197 Floor Audit (live) |
| `https://buy.stripe.com/28EbJ14sF7Nec0a1odcZa08` | `index.html` | 22, 329, 462, 514 | $197 Floor Audit (live) |
| `https://buy.stripe.com/REPLACE_WITH_CONTRACT_READY_300_MO_LINK` | `contract-ready.html` | 166, 215, 253 | $300/mo Contract-Ready (PLACEHOLDER) |

`api/stripe-webhook.mjs` handles the $47 checkout only and has no Calendly or Stripe Payment Link URLs.

## 3. Calendly checklist for Demonte

Do these in Calendly (you must be logged in; Claude cannot do them).

1. Open Calendly, then **Event Types**. Confirm which events are active. Today only `/next-step-os-15-minute-call` is active.
2. Fix the dead Fit Check. Pick **one** option:
   - **Option A (recommended, no code change):** find the event "Next Step OS Free 20-Minute Fit Check", open its menu, and turn it **On / Active**. Check its URL slug is exactly `next-step-os-free-20-minute-fit-check`. All 37 links on the site then work again.
   - **Option B:** leave it off and change every link in Section 1 to `https://calendly.com/amcprofessionalscs/next-step-os-15-minute-call`. Note that is a 15-minute event while the site copy says "20-minute". Ask Claude for a follow-up PR that swaps the links and the copy.
3. Open the **OS Audit** event (`/office-hours`). Go to **Payments** and turn **off** `is_paid` (collect payment). Save. The $197 is now collected only by Stripe, so buyers are not charged twice. Confirm the slug is `office-hours`, because `floor-audit-success.html` links to `https://calendly.com/amcprofessionalscs/office-hours`.
4. Fix the time zone, which is currently `America/New_York`. Milwaukee is `America/Chicago`.
   1. **Account:** profile icon, then **Account settings**, then **Time zone**. Choose **Central Time - US & Canada (America/Chicago)**. Save.
   2. **Working hours:** **Availability**, then **Working hours** (schedule). Set the schedule's time zone to **America/Chicago** and re-check your hours (they may shift by an hour). Save.
   3. Re-check any event that uses its own custom schedule.
5. Test: open each event's public link in a private window and check it shows your Central-time hours and (for OS Audit) no payment step.

## 4. Stripe checklist for Demonte

Do these in the Stripe Dashboard (Claude cannot do them).

1. **Product catalog**, then **Add product**. Name: `Contract-Ready`. Price: **$300.00 USD, Recurring, Monthly**. Save.
2. **Payment links**, then **New**. Select the Contract-Ready $300/mo product. Quantity 1.
3. Under **After payment**, choose **Don't show confirmation page** and **Redirect customers to your website**. URL: `https://www.nextstep-os.com/contract-ready-success`
4. Create the link and copy the URL (`https://buy.stripe.com/...`).
5. Optional but recommended: collect the customer's phone number and set a limit of 5 total payments/spots if you want the Payment Link to stop itself at 5.
6. Paste the URL into `contract-ready.html`, replacing every `https://buy.stripe.com/REPLACE_WITH_CONTRACT_READY_300_MO_LINK` (lines 166, 215, 253). Then merge the PR and deploy.
7. Edit the live **$197 Floor Audit** Payment Link (`https://buy.stripe.com/28EbJ14sF7Nec0a1odcZa08`): open it, then **Edit**, then **After payment**, choose **Redirect customers to your website**, URL: `https://www.nextstep-os.com/floor-audit-success`. Save. (Do this only after the PR is deployed, or buyers land on a 404.)
8. Test both links with Stripe **test mode** (card `4242 4242 4242 4242`) before going live, and confirm each redirect lands on the right page.

## 5. Order of operations

1. Calendly steps 3 and 4 (turn off `is_paid`, fix the time zone) and step 2 (Fit Check).
2. Stripe: create the $300/mo link (steps 1 to 4).
3. Paste the link into `contract-ready.html` (step 6), merge this PR, deploy `site-scrollcraft`.
4. Stripe: set both redirects (step 3 and step 7).
5. Test with real clicks. Remember GA4 (`G-XT1DC9Q6C3`) only starts reporting once `2a9e3ec` is live.
