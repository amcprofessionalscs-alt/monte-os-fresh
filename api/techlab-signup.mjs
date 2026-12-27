// Next Step Tech Lab signup (live on Zoom, Thu Jan 28, 2027). /ai-tech-lab -> this function -> Apps Script web app.
// The Apps Script (scripts/ai-tech-lab/mailer.gs) holds the seat count, writes the Google Sheet,
// upserts the HubSpot contact and sends the confirmation or waitlist email from the AMC Gmail.
// This function only validates input and keeps the script URL and shared key off the page.
//
// Env vars (Vercel):
//   TECHLAB_SCRIPT_URL  the Apps Script /exec URL
//   TECHLAB_KEY         shared key, same value as SIGNUP_KEY in the script's properties
//   TECHLAB_OPEN        "1" to accept signups; anything else answers "not open yet"

const HEARD = new Set([
  'Instagram', 'TikTok', 'Facebook', 'LinkedIn', 'Email from Demonte', 'Friend or family',
  'Community group or nonprofit', 'Flyer', 'Other'
]);

function clean(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function validate(input) {
  const d = {
    first_name: clean(input.first_name, 60),
    last_name: clean(input.last_name, 60),
    email: clean(input.email, 120).toLowerCase(),
    phone: clean(input.phone, 20),
    zip: clean(input.zip, 10),
    needs_laptop: clean(input.needs_laptop, 3),
    photo_ok: clean(input.photo_ok, 3),
    heard: clean(input.heard, 40),
    goal: clean(input.goal, 500),
    adult: clean(input.adult, 3)
  };
  const errors = [];
  if (!d.first_name || !d.last_name) errors.push('Please enter your first and last name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email)) errors.push('Please enter a valid email address.');
  const digits = d.phone.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 11) errors.push('Please enter a 10-digit phone number.');
  if (!/^\d{5}(-\d{4})?$/.test(d.zip)) errors.push('Please enter a 5-digit ZIP code.');
  if (!['yes', 'no'].includes(d.needs_laptop)) errors.push('Please say whether you need a laptop.');
  if (!['yes', 'no'].includes(d.photo_ok)) errors.push('Please choose a photo and video option.');
  if (!HEARD.has(d.heard)) errors.push('Please tell us how you heard about the class.');
  if (d.adult !== 'yes') errors.push('This class is for adults 18 and older.');
  return { data: d, errors };
}

function reply(request, status, body) {
  const ct = request.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    // No-JS form post: send the person back to the page with the result.
    const s = body.ok ? body.status : 'error';
    return new Response(null, { status: 303, headers: { location: `/ai-tech-lab?status=${encodeURIComponent(s)}` } });
  }
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}

export async function POST(request) {
  let input = {};
  try {
    const ct = request.headers.get('content-type') || '';
    if (ct.includes('application/json')) input = await request.json();
    else input = Object.fromEntries((await request.formData()).entries());
  } catch {
    return reply(request, 400, { ok: false, message: 'Something went wrong reading the form. Please try again.' });
  }

  // Honeypot: bots fill the hidden box. Answer like a success so they move on.
  if (input.botcheck) return reply(request, 200, { ok: true, status: 'registered' });

  if (process.env.TECHLAB_OPEN !== '1') {
    return reply(request, 503, { ok: false, message: 'Signups for the Next Step Tech Lab open soon. Please check back.' });
  }
  const target = process.env.TECHLAB_SCRIPT_URL || '';
  const key = process.env.TECHLAB_KEY || '';
  if (!target || !key) return reply(request, 500, { ok: false, message: 'Signups are not set up yet. Please check back soon.' });

  const { data, errors } = validate(input);
  if (errors.length) return reply(request, 400, { ok: false, message: errors[0] });

  let upstream;
  try {
    const res = await fetch(target, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ k: key, ...data, source: 'ai-tech-lab page', ua: clean(request.headers.get('user-agent'), 200) }),
      redirect: 'follow',
      signal: AbortSignal.timeout(25000)
    });
    upstream = JSON.parse(await res.text());
  } catch (err) {
    console.log('techlab-signup upstream error', String(err).slice(0, 200));
    return reply(request, 502, { ok: false, message: 'We could not save your seat just now. Please try again in a minute.' });
  }

  console.log('techlab-signup', JSON.stringify({ ok: upstream.ok, status: upstream.status, hubspot: upstream.hubspot }));
  if (!upstream.ok || !['registered', 'waitlist', 'already'].includes(upstream.status)) {
    return reply(request, 502, { ok: false, message: 'We could not save your seat just now. Please try again in a minute.' });
  }
  return reply(request, 200, { ok: true, status: upstream.status });
}
