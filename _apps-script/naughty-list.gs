/**
 * Bad Santa and the Angry Elves — Naughty List form handler
 * ---------------------------------------------------------
 * Lives in its own Apps Script project and writes to the sheet
 * below by ID. Deploy → New deployment →
 * Web app (Execute as: Me, Who has access: Anyone).
 * Put the /exec URL into ENDPOINT in naughty-list.html.
 *
 * Bot protection, in order:
 *   1. Honeypot field ("website") must be empty
 *   2. Page must have run the site's JavaScript
 *   3. Form can't be submitted faster than a human can type
 *   4. Optional Cloudflare Turnstile check (set TURNSTILE_SECRET
 *      under Project Settings → Script Properties to turn on)
 *   5. Same email can't resubmit more than once a minute
 *
 * If an email is already on the list, its row is updated
 * (so people can change their opt-ins) instead of duplicated.
 */

var SPREADSHEET_ID = '196qv6zPh3_lbZ1LE4sS_yTdVLPeOM8G5NNAgTcJUAt0';
var SHEET_NAME = 'Naughty List';
var MIN_FILL_MS = 2500;
// Show RSVPs (free admission). Each closes at midnight Eastern at the end of the day
// before the show. col = 1-based sheet column of the RSVP Yes/No; guests go in col + 1.
// Keep in sync with SHOWS in thenaughtylist.html.
var SHOWS = [
  { key: 'gp', name: 'The Green Parrot', date: '12/18', closes: Date.UTC(2026, 11, 18, 5, 0, 0), col: 16 }, // P, Q
  { key: 'll', name: 'The Lucky Lure',   date: '12/20', closes: Date.UTC(2026, 11, 20, 5, 0, 0), col: 18 }  // R, S
];
var LAST_COL = 19; // S

// Keep this in sync with the SMS checkbox text on naughty-list.html.
// It's saved with every SMS opt-in as a record of what the person agreed to.
var SMS_CONSENT_TEXT =
  'By checking this box, I agree to receive recurring automated text messages from ' +
  'Bad Santa and the Angry Elves at the phone number provided, including show ' +
  'announcements, RSVP reminders and updates. Consent is not a condition of purchase. ' +
  'Message frequency varies. Message and data rates may apply. Reply STOP to opt out ' +
  'at any time or HELP for help. We never sell or share your phone number.';

// Column order must match row 1 of the sheet.
// Timestamp | First Name | Last Name | Email | Phone | SMS Opt-In | Marketing Opt-In |
// SMS Consent Language Shown | Source Page | Referrer | User Agent |
// RSVP: BSide @ Ten10 Brewing 11/27/2026 | Guests (incl. self) |
// Christmas Wish | Note to Bad Santa |
// RSVP: Green Parrot 12/18/2026 | Green Parrot Guests (incl. self) |
// RSVP: Lucky Lure 12/20/2026 | Lucky Lure Guests (incl. self)
//
// BSide columns (L, M) are no longer written by the form; on an update they keep
// whatever was there. A show RSVP that's already Yes stays Yes if the person
// re-submits without that box checked (edit the sheet by hand to cancel one).

function doPost(e) {
  try {
    var p = (e && e.parameter) || {};

    // 1. Honeypot: bots fill every field. Pretend it worked so they move on.
    if (p.website) return json_({ ok: true });

    // 2. Must come from the real page.
    if (p.js !== 'kringle') return json_({ ok: true });

    // 3. Too fast to be a person.
    var elapsed = Number(p.elapsed || 0);
    if (!elapsed || elapsed < MIN_FILL_MS) {
      return json_({ ok: false, error: 'Whoa, that was fast! Give it a second and try again.' });
    }

    // 4. Optional Turnstile.
    var secret = PropertiesService.getScriptProperties().getProperty('TURNSTILE_SECRET');
    if (secret) {
      if (!p.turnstileToken || !verifyTurnstile_(secret, p.turnstileToken)) {
        return json_({ ok: false, error: 'The bot check didn’t pass. Please refresh and try again.' });
      }
    }

    // Validate fields.
    var first = clean_(p.firstName, 60);
    var last = clean_(p.lastName, 60);
    var email = String(p.email || '').trim().toLowerCase().slice(0, 120);
    var phoneRaw = String(p.phone || '').trim().slice(0, 20);
    var phoneDigits = phoneRaw.replace(/\D/g, '');
    var sms = p.smsOptIn === 'yes';
    var marketing = p.marketing === 'yes' ? 'yes' : (p.marketing === 'no' ? 'no' : '');
    // Show RSVPs. Blank if the page didn't send them (older cached page).
    var rsvps = {};
    for (var si = 0; si < SHOWS.length; si++) {
      var sh = SHOWS[si];
      var v = p['rsvp_' + sh.key];
      var r = { rsvp: v === 'yes' ? 'Yes' : (v === 'no' ? 'No' : ''), guests: '' };
      if (r.rsvp === 'Yes' && Date.now() >= sh.closes) {
        return json_({ ok: false, error: 'RSVPs for ' + sh.name + ' are closed. Uncheck that show to still join the Naughty List.' });
      }
      if (r.rsvp === 'Yes') {
        r.guests = Math.floor(Number(p['guests_' + sh.key]));
        if (!(r.guests >= 1 && r.guests <= 4)) return json_({ ok: false, error: 'Please pick 1 to 4 people for ' + sh.name + ', including yourself.' });
      }
      rsvps[sh.key] = r;
    }

    if (!first || !last) return json_({ ok: false, error: 'Please enter your first and last name.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json_({ ok: false, error: 'Please enter a valid email address.' });
    if (phoneRaw && (phoneDigits.length < 10 || phoneDigits.length > 15)) return json_({ ok: false, error: 'Please enter a valid phone number.' });
    if (sms && phoneDigits.length < 10) return json_({ ok: false, error: 'Add your phone number to get text alerts.' });
    if (!marketing) return json_({ ok: false, error: 'Please choose whether you want email updates.' });

    // 5. Rate limit per email.
    var cache = CacheService.getScriptCache();
    var key = 'nl:' + Utilities.base64EncodeWebSafe(email);
    if (cache.get(key)) return json_({ ok: true });
    cache.put(key, '1', 60);

    var row = [
      new Date(),
      first,
      last,
      email,
      phoneRaw ? formatPhone_(phoneDigits) : '',
      sms ? 'Yes' : 'No',
      marketing === 'yes' ? 'Yes' : 'No',
      sms ? SMS_CONSENT_TEXT : '',
      clean_(p.page, 300),
      clean_(p.referrer, 300),
      clean_(p.ua, 300),
      '', // L: BSide RSVP (closed; kept from the existing row on update)
      '', // M: BSide guests
      clean_(p.wish, 200),
      cleanNote_(p.note, 1000)
    ];
    SHOWS.forEach(function (sh) {
      row[sh.col - 1] = rsvps[sh.key].rsvp;
      row[sh.col] = rsvps[sh.key].guests;
    });

    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
      var sheet = ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0];
      var existing = sheet.getRange('D:D').createTextFinder(email).matchEntireCell(true).findNext();
      if (existing && existing.getRow() > 1) {
        var old = sheet.getRange(existing.getRow(), 1, 1, LAST_COL).getValues()[0];
        row[11] = old[11]; // keep BSide RSVP
        row[12] = old[12];
        SHOWS.forEach(function (sh) {
          // Don't let a later signup (or an old cached page) wipe an existing Yes.
          if (row[sh.col - 1] !== 'Yes' && old[sh.col - 1] === 'Yes') {
            row[sh.col - 1] = old[sh.col - 1];
            row[sh.col] = old[sh.col];
          }
        });
        sheet.getRange(existing.getRow(), 1, 1, row.length).setValues([row]);
      } else {
        sheet.appendRow(row);
      }
    } finally {
      lock.releaseLock();
    }

    return json_({ ok: true });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'The Elves dropped your form. Please try again.' });
  }
}

// Read-only guest list for the unlinked roster page (names + RSVP only, nothing else).
// Requests must include ?list=1&key=LIST_KEY. Change the key here and in
// naughtylist-roster.html to cut off old copies of that page.
var LIST_KEY = 'Oh6aXB9IoYaxHqTz3tO8WrlbdkSp';

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.list === '1') {
    if (p.key !== LIST_KEY) return json_({ ok: false, error: 'Not allowed.' });
    var sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(SHEET_NAME);
    var values = sheet.getDataRange().getValues();
    var people = [];
    for (var i = 1; i < values.length; i++) {
      var r = values[i];
      if (!r[1] && !r[2]) continue;
      var person = {
        first: String(r[1] || ''),
        last: String(r[2] || ''),
        rsvp: String(r[11] || ''),
        guests: Number(r[12]) || 0
      };
      SHOWS.forEach(function (sh) {
        person['rsvp_' + sh.key] = String(r[sh.col - 1] || '');
        person['guests_' + sh.key] = Number(r[sh.col]) || 0;
      });
      people.push(person);
    }
    return json_({ ok: true, updated: new Date().toISOString(), people: people });
  }
  return json_({ ok: true, service: 'Bad Santa Naughty List' });
}

/* ---------- helpers ---------- */

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// Trim, cap length, and stop spreadsheet formula injection (=, +, -, @).
function clean_(v, max) {
  var s = String(v || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max || 100);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

// Like clean_ but keeps line breaks, so longer notes stay readable in the sheet.
function cleanNote_(v, max) {
  var s = String(v || '').replace(/\r\n?/g, '\n').replace(/\t/g, ' ').trim().slice(0, max || 1000);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function formatPhone_(d) {
  if (d.length === 11 && d.charAt(0) === '1') d = d.slice(1);
  if (d.length === 10) return '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6);
  return "'+" + d;
}

function verifyTurnstile_(secret, token) {
  var res = UrlFetchApp.fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'post',
    payload: { secret: secret, response: token },
    muteHttpExceptions: true
  });
  try { return JSON.parse(res.getContentText()).success === true; } catch (x) { return false; }
}
