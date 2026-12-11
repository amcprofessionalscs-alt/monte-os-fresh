/**
 * AI Tech Lab #1 signups: Google Sheet + HubSpot + Gmail.
 *
 * Lives inside the "AI Tech Lab Signups" Google Sheet (Extensions > Apps Script), so the
 * sheet is the door list and the "AI Tech Lab" menu works there.
 *
 * Flow: nextstep-os.com/ai-tech-lab -> Vercel /api/techlab-signup -> doPost() here.
 *   doPost: checks the shared key, decides Registered or Waitlist under a lock, adds a row,
 *   emails the person from this Gmail account, and upserts the contact in HubSpot.
 *
 * Script properties (Project Settings > Script properties):
 *   SIGNUP_KEY     long random string, same value as TECHLAB_KEY in Vercel
 *   HUBSPOT_TOKEN  HubSpot private app token with crm.objects.contacts.read/write and
 *                  crm.schemas.contacts.read/write scopes
 *
 * Nothing sends until setup() has been run and the web app is deployed.
 */

const CONFIG = {
  EVENT_NAME: 'AI Tech Lab',
  DATE_TEXT: 'Thursday, January 28',
  TIME_TEXT: '6:00 to 7:30 PM',
  ARRIVE_TEXT: 'Doors open at 5:45 PM so we can start right at 6.',
  WHERE: '1125 N Water St, Milwaukee, WI 53202',
  WHERE_CONFIRMED: false,       // set to true once the space is confirmed; setup() refuses to run until then
  ENTRY_NOTE: '',               // optional, e.g. 'Enter on the Water St side and take the elevator to floor 2.'
  SEAT_CAP: 60,                 // registered seats; everyone after this goes on the waitlist
  LAPTOP_CAP: 60,               // laptops that can be set aside for people who need one
  FROM_NAME: 'Demonte Williams | AI Tech Lab',
  SIGN_OFF: 'Demonte\nAll For You Empowerment Foundation x Next Step OS',
  // Reminder send times (America/Chicago)
  REMIND_WEEK: '2027-01-21T10:00:00',
  REMIND_DAY_BEFORE: '2027-01-27T10:00:00',
  REMIND_DAY_OF: '2027-01-28T12:00:00',
  SHEET_TAB: 'Signups'
};

const HEADERS = [
  'Signed up', 'Status', 'First name', 'Last name', 'Email', 'Phone', 'ZIP', 'Needs laptop',
  'Laptop set aside', 'Photo OK', 'Heard from', 'Wants help with', 'Checked in',
  'Confirm sent', 'Week reminder', 'Day-before reminder', 'Day-of reminder', 'HubSpot', 'Notes'
];
const COL = Object.fromEntries(HEADERS.map((h, i) => [h, i + 1]));

const HS_GROUP = 'ai_tech_lab';
const HS_PROPS = [
  { name: 'ai_tech_lab_jan28_status', label: 'AI Tech Lab Jan 28 status', type: 'enumeration', fieldType: 'select',
    options: ['Registered', 'Waitlist', 'Cancelled', 'Attended', 'No-show'] },
  { name: 'ai_tech_lab_needs_laptop', label: 'AI Tech Lab needs laptop', type: 'enumeration', fieldType: 'select', options: ['Yes', 'No'] },
  { name: 'ai_tech_lab_laptop_set_aside', label: 'AI Tech Lab laptop set aside', type: 'enumeration', fieldType: 'select', options: ['Yes', 'No'] },
  { name: 'ai_tech_lab_photo_ok', label: 'AI Tech Lab photo/video OK', type: 'enumeration', fieldType: 'select', options: ['Yes', 'No'] },
  { name: 'ai_tech_lab_heard_from', label: 'AI Tech Lab heard from', type: 'string', fieldType: 'text' },
  { name: 'ai_tech_lab_goal', label: 'AI Tech Lab wants help with', type: 'string', fieldType: 'textarea' }
];

/* ---------------- menu ---------------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('AI Tech Lab')
    .addItem('Show counts', 'showCounts')
    .addItem('Fill open seats from waitlist', 'fillFromWaitlist')
    .addItem('Send me a test of every email', 'sendTestEmails')
    .addSeparator()
    .addItem('Run setup (once)', 'setup')
    .addToUi();
}

/* ---------------- setup ---------------- */

function setup() {
  if (!CONFIG.WHERE_CONFIRMED) throw new Error('Confirm the address in CONFIG.WHERE, then set WHERE_CONFIRMED to true and run setup again.');
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SIGNUP_KEY')) throw new Error('Add SIGNUP_KEY in Project Settings > Script properties first.');

  const sh = sheet_();
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  }

  if (props.getProperty('HUBSPOT_TOKEN')) ensureHubSpotProps_();

  // Reminder triggers (replaces any earlier ones)
  ScriptApp.getProjectTriggers()
    .filter(t => ['remindWeek', 'remindDayBefore', 'remindDayOf'].includes(t.getHandlerFunction()))
    .forEach(t => ScriptApp.deleteTrigger(t));
  const now = new Date();
  [['remindWeek', CONFIG.REMIND_WEEK], ['remindDayBefore', CONFIG.REMIND_DAY_BEFORE], ['remindDayOf', CONFIG.REMIND_DAY_OF]]
    .forEach(([fn, iso]) => {
      const at = new Date(iso + '-06:00');
      if (at > now) ScriptApp.newTrigger(fn).timeBased().at(at).create();
    });
  Logger.log('Setup done. Now Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).');
}

/* ---------------- signup endpoint ---------------- */

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'bad json' }); }
  const key = PropertiesService.getScriptProperties().getProperty('SIGNUP_KEY');
  if (!key || d.k !== key) return json_({ ok: false, error: 'bad key' });

  const email = String(d.email || '').trim().toLowerCase();
  if (!email) return json_({ ok: false, error: 'no email' });

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return json_({ ok: false, error: 'busy' });
  let status, laptop, row;
  try {
    const sh = sheet_();
    const rows = rows_(sh);
    const existing = rows.find(r => r.email === email && r.status !== 'Cancelled');
    if (existing) return json_({ ok: true, status: 'already' });

    const registered = rows.filter(r => r.status === 'Registered').length;
    const laptopsOut = rows.filter(r => r.status === 'Registered' && r.laptop === 'Yes').length;
    status = registered < CONFIG.SEAT_CAP ? 'Registered' : 'Waitlist';
    const needs = d.needs_laptop === 'yes';
    laptop = status === 'Registered' && needs && laptopsOut < CONFIG.LAPTOP_CAP ? 'Yes' : 'No';

    const values = new Array(HEADERS.length).fill('');
    values[COL['Signed up'] - 1] = new Date();
    values[COL['Status'] - 1] = status;
    values[COL['First name'] - 1] = d.first_name;
    values[COL['Last name'] - 1] = d.last_name;
    values[COL['Email'] - 1] = email;
    values[COL['Phone'] - 1] = "'" + d.phone;
    values[COL['ZIP'] - 1] = "'" + d.zip;
    values[COL['Needs laptop'] - 1] = needs ? 'Yes' : 'No';
    values[COL['Laptop set aside'] - 1] = laptop;
    values[COL['Photo OK'] - 1] = d.photo_ok === 'yes' ? 'Yes' : 'No';
    values[COL['Heard from'] - 1] = d.heard;
    values[COL['Wants help with'] - 1] = d.goal || '';
    sh.appendRow(values);
    row = sh.getLastRow();
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }

  const sh = sheet_();
  const person = { first: d.first_name, email: email, needsLaptop: d.needs_laptop === 'yes', laptop: laptop === 'Yes' };
  try {
    sendTemplate_(status === 'Registered' ? 'confirm' : 'waitlist', person);
    sh.getRange(row, COL['Confirm sent']).setValue(new Date());
  } catch (err) {
    sh.getRange(row, COL['Notes']).setValue('Email failed: ' + String(err).slice(0, 150));
  }

  let hubspot = 'skipped';
  try {
    hubspot = upsertHubSpot_(d, email, status, laptop);
  } catch (err) {
    hubspot = 'error: ' + String(err).slice(0, 120);
  }
  sh.getRange(row, COL['HubSpot']).setValue(hubspot);

  return json_({ ok: true, status: status.toLowerCase(), hubspot: hubspot.split(':')[0] });
}

/* ---------------- reminders ---------------- */

function remindWeek() { remind_('week', 'Week reminder'); }
function remindDayBefore() { remind_('dayBefore', 'Day-before reminder'); }
function remindDayOf() { remind_('dayOf', 'Day-of reminder'); }

function remind_(template, column) {
  const sh = sheet_();
  rows_(sh).forEach(r => {
    if (r.status !== 'Registered' || r.raw[COL[column] - 1]) return;
    try {
      sendTemplate_(template, { first: r.first, email: r.email, laptop: r.laptop === 'Yes', needsLaptop: r.needs === 'Yes' });
      sh.getRange(r.row, COL[column]).setValue(new Date());
    } catch (err) {
      sh.getRange(r.row, COL['Notes']).setValue(column + ' failed: ' + String(err).slice(0, 120));
    }
  });
}

/* ---------------- waitlist ---------------- */

// Mark someone "Cancelled" in the Status column, then run this from the menu.
function fillFromWaitlist() {
  const sh = sheet_();
  const rows = rows_(sh);
  let open = CONFIG.SEAT_CAP - rows.filter(r => r.status === 'Registered').length;
  let laptopsLeft = CONFIG.LAPTOP_CAP - rows.filter(r => r.status === 'Registered' && r.laptop === 'Yes').length;
  let moved = 0;
  rows.filter(r => r.status === 'Waitlist').forEach(r => {
    if (open <= 0) return;
    const laptop = r.needs === 'Yes' && laptopsLeft > 0;
    sh.getRange(r.row, COL['Status']).setValue('Registered');
    sh.getRange(r.row, COL['Laptop set aside']).setValue(laptop ? 'Yes' : 'No');
    sendTemplate_('promoted', { first: r.first, email: r.email, laptop: laptop, needsLaptop: r.needs === 'Yes' });
    try { upsertHubSpot_({ first_name: r.first }, r.email, 'Registered', laptop ? 'Yes' : 'No', true); } catch (err) {}
    open--; if (laptop) laptopsLeft--; moved++;
  });
  SpreadsheetApp.getActive().toast(moved + ' moved from the waitlist. Seats still open: ' + Math.max(open, 0));
}

function showCounts() {
  const rows = rows_(sheet_());
  const c = s => rows.filter(r => r.status === s).length;
  const laptops = rows.filter(r => r.status === 'Registered' && r.laptop === 'Yes').length;
  SpreadsheetApp.getUi().alert(
    'Registered: ' + c('Registered') + ' of ' + CONFIG.SEAT_CAP +
    '\nWaitlist: ' + c('Waitlist') + '\nCancelled: ' + c('Cancelled') +
    '\nLaptops set aside: ' + laptops + ' of ' + CONFIG.LAPTOP_CAP);
}

function sendTestEmails() {
  const me = Session.getEffectiveUser().getEmail();
  ['confirm', 'waitlist', 'promoted', 'week', 'dayBefore', 'dayOf'].forEach(t =>
    sendTemplate_(t, { first: 'Test', email: me, laptop: true, needsLaptop: true }, '[TEST] '));
  SpreadsheetApp.getActive().toast('6 test emails sent to ' + me);
}

/* ---------------- emails ---------------- */

function sendTemplate_(name, p, prefix) {
  const t = TEMPLATES[name](p);
  GmailApp.sendEmail(p.email, (prefix || '') + t.subject, t.body, { name: CONFIG.FROM_NAME });
}

function details_() {
  return [
    'When: ' + CONFIG.DATE_TEXT + ', ' + CONFIG.TIME_TEXT,
    'Where: ' + CONFIG.WHERE,
    CONFIG.ENTRY_NOTE,
    CONFIG.ARRIVE_TEXT
  ].filter(Boolean).join('\n');
}

function laptopLine_(p) {
  if (p.laptop) return 'A laptop is set aside for you. It will be ready for you at check-in.';
  if (p.needsLaptop) return 'Every laptop is spoken for right now. If you can, bring a laptop, tablet or phone. If one frees up, I will email you.';
  return 'Bring your laptop fully charged, and your charger.';
}

const BRING = 'Bring your phone, and make sure you can sign in to your main email (Gmail, Outlook or iCloud) on it. We will use that email to set up your AI account.';
const CANT = "Can't make it? Just reply to this email and I will give your seat to someone on the waitlist.";

const TEMPLATES = {
  confirm: p => ({
    subject: "You're in: AI Tech Lab, Thursday Jan 28 at 6 PM",
    body: [
      'Hi ' + p.first + ',',
      "Your seat is saved for the AI Tech Lab. In 90 minutes you'll set up your own AI assistant and leave with three ways to use it the next morning.",
      details_(),
      laptopLine_(p),
      BRING,
      CANT,
      "I'll send you a reminder before class.",
      CONFIG.SIGN_OFF
    ].join('\n\n')
  }),
  waitlist: p => ({
    subject: "You're on the waitlist: AI Tech Lab, Thursday Jan 28",
    body: [
      'Hi ' + p.first + ',',
      "Thanks for signing up for the AI Tech Lab. Every seat is taken right now, so you're on the waitlist.",
      'If a seat opens, I will email you right away, and the seat is yours. You do not need to do anything else.',
      details_(),
      CONFIG.SIGN_OFF
    ].join('\n\n')
  }),
  promoted: p => ({
    subject: 'A seat opened up: AI Tech Lab, Thursday Jan 28',
    body: [
      'Hi ' + p.first + ',',
      'Good news: a seat opened up and it is yours.',
      details_(),
      laptopLine_(p),
      BRING,
      CANT,
      CONFIG.SIGN_OFF
    ].join('\n\n')
  }),
  week: p => ({
    subject: 'One week out: AI Tech Lab, Thursday Jan 28 at 6 PM',
    body: [
      'Hi ' + p.first + ',',
      'The AI Tech Lab is one week from today, and your seat is saved.',
      details_(),
      laptopLine_(p),
      BRING,
      CANT,
      CONFIG.SIGN_OFF
    ].join('\n\n')
  }),
  dayBefore: p => ({
    subject: 'Tomorrow at 6 PM: AI Tech Lab',
    body: [
      'Hi ' + p.first + ',',
      'See you tomorrow at the AI Tech Lab.',
      details_(),
      laptopLine_(p),
      'One thing to do tonight: make sure you can sign in to your email on your phone. That is the step that slows people down most.',
      CANT,
      CONFIG.SIGN_OFF
    ].join('\n\n')
  }),
  dayOf: p => ({
    subject: 'Tonight at 6: AI Tech Lab',
    body: [
      'Hi ' + p.first + ',',
      'See you tonight.',
      details_(),
      p.laptop ? 'Your laptop will be ready at check-in.' : (p.needsLaptop ? 'Bring a laptop, tablet or phone if you can.' : 'Bring your laptop charged, and your charger.'),
      "If something came up, reply and let me know so I can give your seat to someone on the waitlist.",
      CONFIG.SIGN_OFF
    ].join('\n\n')
  })
};

/* ---------------- HubSpot ---------------- */

function hs_(method, path, payload) {
  const token = PropertiesService.getScriptProperties().getProperty('HUBSPOT_TOKEN');
  if (!token) return { code: 0, body: null };
  const res = UrlFetchApp.fetch('https://api.hubapi.com' + path, {
    method: method,
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token },
    payload: payload ? JSON.stringify(payload) : undefined,
    muteHttpExceptions: true
  });
  let body = null;
  try { body = JSON.parse(res.getContentText()); } catch (err) {}
  return { code: res.getResponseCode(), body: body };
}

function ensureHubSpotProps_() {
  const g = hs_('get', '/crm/v3/properties/contacts/groups/' + HS_GROUP);
  if (g.code === 404) hs_('post', '/crm/v3/properties/contacts/groups', { name: HS_GROUP, label: 'AI Tech Lab', displayOrder: -1 });
  HS_PROPS.forEach(p => {
    const got = hs_('get', '/crm/v3/properties/contacts/' + p.name);
    if (got.code === 200) return;
    const def = { name: p.name, label: p.label, type: p.type, fieldType: p.fieldType, groupName: HS_GROUP };
    if (p.options) def.options = p.options.map((o, i) => ({ label: o, value: o, displayOrder: i }));
    const made = hs_('post', '/crm/v3/properties/contacts', def);
    if (made.code >= 300) throw new Error('HubSpot property ' + p.name + ' failed: ' + made.code);
  });
}

function upsertHubSpot_(d, email, status, laptop, statusOnly) {
  const props = statusOnly
    ? { ai_tech_lab_jan28_status: status, ai_tech_lab_laptop_set_aside: laptop }
    : {
        email: email,
        firstname: d.first_name,
        lastname: d.last_name,
        phone: d.phone,
        zip: d.zip,
        ai_tech_lab_jan28_status: status,
        ai_tech_lab_needs_laptop: d.needs_laptop === 'yes' ? 'Yes' : 'No',
        ai_tech_lab_laptop_set_aside: laptop,
        ai_tech_lab_photo_ok: d.photo_ok === 'yes' ? 'Yes' : 'No',
        ai_tech_lab_heard_from: d.heard,
        ai_tech_lab_goal: d.goal || ''
      };
  const res = hs_('post', '/crm/v3/objects/contacts/batch/upsert', {
    inputs: [{ idProperty: 'email', id: email, properties: props }]
  });
  if (res.code === 0) return 'skipped (no token)';
  if (res.code >= 300) return 'error: ' + res.code + ' ' + JSON.stringify(res.body).slice(0, 100);
  const id = res.body && res.body.results && res.body.results[0] && res.body.results[0].id;
  return 'ok ' + (id || '');
}

/* ---------------- helpers ---------------- */

function sheet_() {
  const ss = SpreadsheetApp.getActive();
  return ss.getSheetByName(CONFIG.SHEET_TAB) || ss.insertSheet(CONFIG.SHEET_TAB);
}

function rows_(sh) {
  const n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, HEADERS.length).getValues().map((v, i) => ({
    row: i + 2,
    raw: v,
    status: String(v[COL['Status'] - 1]).trim(),
    first: String(v[COL['First name'] - 1]),
    email: String(v[COL['Email'] - 1]).trim().toLowerCase(),
    needs: String(v[COL['Needs laptop'] - 1]),
    laptop: String(v[COL['Laptop set aside'] - 1])
  }));
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
