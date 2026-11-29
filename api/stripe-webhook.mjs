// Stripe webhook for the $47 "10 Leads While I Hit the Gym" setup.
// Stripe -> this function (verifies Stripe's signature) -> AMC Apps Script web app,
// which emails the buyer from amcprofessionalscs@gmail.com and logs the sale.
//
// Env vars (Vercel, production):
//   STRIPE_WEBHOOK_SECRETS  comma-separated whsec_... signing secrets (live, optionally test)
//   APPS_SCRIPT_URL         the Apps Script /exec URL including ?k=<webhook secret>
import crypto from 'node:crypto';

const TOLERANCE_SECONDS = 300;

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' }
  });
}

function verify(raw, header, secrets) {
  if (!header) return false;
  let t = '';
  const v1 = [];
  for (const part of header.split(',')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k === 't') t = v;
    else if (k === 'v1') v1.push(v);
  }
  if (!t || !v1.length) return false;
  const age = Math.abs(Math.floor(Date.now() / 1000) - Number(t));
  if (!Number.isFinite(age) || age > TOLERANCE_SECONDS) return false;
  for (const secret of secrets) {
    const expected = crypto.createHmac('sha256', secret).update(`${t}.${raw}`, 'utf8').digest('hex');
    const e = Buffer.from(expected, 'utf8');
    for (const sig of v1) {
      const s = Buffer.from(sig, 'utf8');
      if (s.length === e.length && crypto.timingSafeEqual(s, e)) return true;
    }
  }
  return false;
}

export async function POST(request) {
  const secrets = String(process.env.STRIPE_WEBHOOK_SECRETS || '')
    .split(',').map((s) => s.trim()).filter(Boolean);
  const target = process.env.APPS_SCRIPT_URL || '';
  if (!secrets.length || !target) return json(500, { ok: false, error: 'not configured' });

  const raw = await request.text();
  if (!verify(raw, request.headers.get('stripe-signature'), secrets)) {
    return json(400, { ok: false, error: 'bad signature' });
  }

  let event;
  try { event = JSON.parse(raw); } catch { return json(400, { ok: false, error: 'bad json' }); }
  if (event.type !== 'checkout.session.completed') {
    return json(200, { ok: true, skipped: 'type', type: event.type });
  }

  // Forward the verified event. Apps Script answers POST with a 302 to the output;
  // fetch follows it (as GET), which returns the script's JSON.
  let upstream;
  try {
    const res = await fetch(target, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: raw,
      redirect: 'follow',
      signal: AbortSignal.timeout(25000)
    });
    const text = await res.text();
    try { upstream = JSON.parse(text); } catch { upstream = { ok: false, error: 'non-json', status: res.status, head: text.slice(0, 120) }; }
  } catch (err) {
    upstream = { ok: false, error: 'fetch failed', detail: String(err).slice(0, 200) };
  }

  console.log('stripe-webhook', event.id, JSON.stringify(upstream));
  // Non-2xx makes Stripe retry; the script de-dupes by session id and event id.
  if (upstream && upstream.ok) return json(200, { ok: true, upstream });
  return json(502, { ok: false, upstream });
}

export function GET() {
  return json(405, { ok: false, error: 'POST only' });
}
