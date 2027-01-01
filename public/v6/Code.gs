/**
 * মেঘনা ফটোস্ট্যাট ও অনলাইন — Google Apps Script Backend (Pro V6)
 *
 * মূল উন্নতিসমূহ (পুরোনো V4/V5 ডাটার কোনো ক্ষতি না করে):
 * 1) Session token ভিত্তিক সার্ভার অথেনটিকেশন (CacheService, ১২ ঘণ্টা মেয়াদ)
 * 2) PIN ও Recovery PIN সোর্স কোডে না রেখে PropertiesService-এ salted SHA-256 hash
 * 3) ৫ বার ভুল PIN দিলে ৫ মিনিট অটো-লকআউট (Rate Limit)
 * 4) Spreadsheet Formula Injection প্রতিরোধ (=, +, -, @ স্যানিটাইজেশন)
 * 5) Edit, Soft Delete (রিসাইকেল বিন) ও Restore সাপোর্ট
 * 6) নতুন কলাম: Payment Method, Paid Amount, Status, Updated At, Deleted At (আগের A-H অক্ষত)
 * 7) setupBusinessSheets() শুধু একবার বা সেটআপের সময় চলে, তাই প্রতিটি রিকোয়েস্ট অনেক দ্রুত
 *
 * প্রথমবার সেটআপ (Apps Script Editor থেকে একবার Run করুন):
 *   1. setupBusinessSheets()
 *   2. পুরোনো V4/V5 থেকে আপগ্রেড হলে: migrateFromLegacySettings()
 *      অথবা নতুন করে সেট করতে: setupInitialCredentials('আপনার_PIN', 'আপনার_RECOVERY_PIN')
 */

var SS = SpreadsheetApp.getActiveSpreadsheet();
var SHEETS = {
  sales: 'Sales',
  expense: 'DailyExpenses',
  purchase: 'Purchases',
  fixed: 'FixedExpenses'
};

// A–H পুরোনো V4/V5 এর মতোই রাখা হয়েছে, I–M নতুন V6 কলাম
var HEADERS = [
  'Transaction ID', 'Date', 'Customer Name', 'Mobile', 'Details', 'Note', 'Amount', 'Created At',
  'Payment Method', 'Paid Amount', 'Status', 'Updated At', 'Deleted At'
];

var SETTINGS_SHEET = 'Settings';
var PROP_PIN_HASH = 'DS_PIN_HASH_V6';
var PROP_PIN_SALT = 'DS_PIN_SALT_V6';
var PROP_REC_HASH = 'DS_REC_HASH_V6';
var PROP_REC_SALT = 'DS_REC_SALT_V6';
var PROP_BUSINESS = 'DS_BUSINESS_NAME';
var PROP_SETUP_DONE = 'DS_SCHEMA_V6_READY';

var TOKEN_TTL_SECONDS = 60 * 60 * 12; // 12 hours
var MAX_FAILED_ATTEMPTS = 5;
var LOCKOUT_SECONDS = 60 * 5; // 5 minutes

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function props_() {
  return PropertiesService.getScriptProperties();
}

function cache_() {
  return CacheService.getScriptCache();
}

function sha256Hex_(text) {
  var digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(text),
    Utilities.Charset.UTF_8
  );
  return digest.map(function(b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function hashSecret_(secret, salt) {
  return sha256Hex_(salt + '|meghna-v6|' + String(secret));
}

function sanitizeCell_(val) {
  var s = String(val == null ? '' : val);
  if (/^[=+\-@\t\r]/.test(s)) {
    return "'" + s;
  }
  return s;
}

function unquoteCell_(val) {
  var s = String(val == null ? '' : val);
  if (s.length > 1 && s.charAt(0) === "'" && /^[=+\-@\t\r]/.test(s.charAt(1))) {
    return s.substring(1);
  }
  return s;
}

function ensureSheetHeader_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.getRange(1, 1, 1, HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#dff8f5');
  } else if (sheet.getLastColumn() < HEADERS.length) {
    // পুরোনো ডাটা না মুছেই শুধু নতুন কলাম হেডার যুক্ত করবে
    var startCol = sheet.getLastColumn() + 1;
    var missing = HEADERS.slice(startCol - 1);
    if (missing.length > 0) {
      sheet.getRange(1, startCol, 1, missing.length)
        .setValues([missing])
        .setFontWeight('bold')
        .setBackground('#dff8f5');
    }
  }
  sheet.setFrozenRows(1);
  ['A:A', 'B:B', 'C:C', 'D:D', 'E:E', 'F:F', 'I:I', 'K:K', 'L:L', 'M:M'].forEach(function(rng) {
    sheet.getRange(rng).setNumberFormat('@');
  });
  sheet.getRange('G:G').setNumberFormat('#,##0.00');
  sheet.getRange('J:J').setNumberFormat('#,##0.00');
  sheet.getRange('H:H').setNumberFormat('dd/MM/yy hh:mm AM/PM');
}

function setupBusinessSheets() {
  Object.keys(SHEETS).forEach(function(k) {
    var name = SHEETS[k];
    var s = SS.getSheetByName(name);
    if (!s) s = SS.insertSheet(name);
    ensureSheetHeader_(s);
  });
  props_().setProperty(PROP_SETUP_DONE, '1');
  return 'V6 Setup complete (কোনো পুরোনো ডাটা ডিলিট করা হয়নি)';
}

function ensureReady_() {
  if (props_().getProperty(PROP_SETUP_DONE) !== '1') {
    setupBusinessSheets();
  }
}

/**
 * নতুন শিট হলে অথবা PIN/Recovery PIN পরিবর্তন করতে চাইলে Apps Script Editor থেকে একবার রান করুন।
 * উদাহরণ: setupInitialCredentials('1234', '01XXXXXXXXX')
 */
function setupInitialCredentials(pin, recoveryPin) {
  var p = String(pin || '').replace(/\D/g, '');
  var r = String(recoveryPin || '').replace(/\D/g, '');
  if (!/^\d{4,8}$/.test(p)) throw new Error('PIN ৪–৮ সংখ্যার হতে হবে');
  if (r.length < 6) throw new Error('Recovery PIN কমপক্ষে ৬ সংখ্যার হতে হবে');

  var ps = Utilities.getUuid();
  var rs = Utilities.getUuid();
  var sp = props_();
  sp.setProperty(PROP_PIN_SALT, ps);
  sp.setProperty(PROP_PIN_HASH, hashSecret_(p, ps));
  sp.setProperty(PROP_REC_SALT, rs);
  sp.setProperty(PROP_REC_HASH, hashSecret_(r, rs));
  if (!sp.getProperty(PROP_BUSINESS)) {
    sp.setProperty(PROP_BUSINESS, 'মেঘনা ফটোস্ট্যাট ও অনলাইন');
  }
  return 'Credentials নিরাপদভাবে PropertiesService-এ সংরক্ষিত হয়েছে';
}

/**
 * পুরোনো V4/V5 Settings শিট থেকে PIN মাইগ্রেট করার হেল্পার (পুরোনো শিট ডিলিট করে না)
 */
function migrateFromLegacySettings() {
  var sp = props_();
  var s = SS.getSheetByName(SETTINGS_SHEET);
  if (s && s.getLastRow() >= 2) {
    var vals = s.getDataRange().getDisplayValues();
    for (var i = 1; i < vals.length; i++) {
      var key = String(vals[i][0] || '').trim();
      var val = String(vals[i][1] || '').trim();
      if (key === 'PIN' && /^\d{4,8}$/.test(val) && !sp.getProperty(PROP_PIN_HASH)) {
        var salt = Utilities.getUuid();
        sp.setProperty(PROP_PIN_SALT, salt);
        sp.setProperty(PROP_PIN_HASH, hashSecret_(val, salt));
      }
      if (key === 'BusinessName' && val) {
        sp.setProperty(PROP_BUSINESS, val);
      }
    }
  }
  setupBusinessSheets();
  return 'Migration complete. এরপর চাইলে setupRecoveryPinOnly("আপনার_নতুন_RECOVERY_PIN") চালান।';
}

function setupRecoveryPinOnly(recoveryPin) {
  var r = String(recoveryPin || '').replace(/\D/g, '');
  if (r.length < 6) throw new Error('Recovery PIN কমপক্ষে ৬ সংখ্যার হতে হবে');
  var rs = Utilities.getUuid();
  props_().setProperty(PROP_REC_SALT, rs);
  props_().setProperty(PROP_REC_HASH, hashSecret_(r, rs));
  return 'Recovery PIN নিরাপদভাবে সংরক্ষিত হয়েছে';
}

function verifySecret_(input, saltKey, hashKey) {
  var sp = props_();
  var salt = sp.getProperty(saltKey);
  var hash = sp.getProperty(hashKey);
  if (!salt || !hash) return false;
  return hashSecret_(input, salt) === hash;
}

function isLockedOut_(bucket) {
  var c = cache_();
  var lockUntil = Number(c.get('lock_' + bucket) || 0);
  if (lockUntil && Date.now() < lockUntil) {
    return Math.ceil((lockUntil - Date.now()) / 1000);
  }
  return 0;
}

function recordFailure_(bucket) {
  var c = cache_();
  var key = 'fail_' + bucket;
  var count = Number(c.get(key) || 0) + 1;
  if (count >= MAX_FAILED_ATTEMPTS) {
    c.put('lock_' + bucket, String(Date.now() + LOCKOUT_SECONDS * 1000), LOCKOUT_SECONDS);
    c.remove(key);
    return true;
  }
  c.put(key, String(count), LOCKOUT_SECONDS);
  return false;
}

function clearFailures_(bucket) {
  var c = cache_();
  c.remove('fail_' + bucket);
  c.remove('lock_' + bucket);
}

function issueToken_() {
  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  cache_().put('tok_' + token, '1', TOKEN_TTL_SECONDS);
  return token;
}

function requireToken_(token) {
  if (!token) return false;
  return cache_().get('tok_' + String(token)) === '1';
}

function isoToDisplay_(v) {
  var m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? m[3] + '/' + m[2] + '/' + m[1].slice(-2) : '';
}

function displayToIso_(v) {
  var m = String(v || '').match(/^(\d{2})\/(\d{2})\/(\d{2})$/);
  return m ? '20' + m[3] + '-' + m[2] + '-' + m[1] : '';
}

function doGet(e) {
  try {
    ensureReady_();
    var p = (e && e.parameter) || {};
    var action = String(p.action || 'ping');

    if (action === 'ping') {
      return json_({
        status: 'success',
        version: 'v6',
        serverTime: new Date().toISOString(),
        configured: Boolean(props_().getProperty(PROP_PIN_HASH))
      });
    }

    if (action === 'list') {
      if (!requireToken_(p.token)) {
        return json_({ status: 'error', code: 'UNAUTHORIZED', message: 'অনুমোদিত সেশন নয় — আবার PIN দিয়ে লগ ইন করুন' });
      }
      return json_({
        status: 'success',
        version: 'v6',
        data: listAll_(),
        businessName: props_().getProperty(PROP_BUSINESS) || 'মেঘনা ফটোস্ট্যাট ও অনলাইন'
      });
    }

    return json_({ status: 'error', message: 'Unknown action' });
  } catch (err) {
    return json_({ status: 'error', message: String(err.message || err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    ensureReady_();
    var p = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var action = String(p.action || '');

    if (action === 'ping') {
      return json_({ status: 'success', version: 'v6', serverTime: new Date().toISOString() });
    }
    if (action === 'login') return login_(p);
    if (action === 'logout') return logout_(p);
    if (action === 'changePin') return changePin_(p);

    // নিচের প্রতিটি অ্যাকশনে বৈধ Session Token বাধ্যতামূলক
    if (!requireToken_(p.token)) {
      return json_({ status: 'error', code: 'UNAUTHORIZED', message: 'সেশন শেষ হয়েছে — আবার PIN দিয়ে লগ ইন করুন' });
    }

    if (action === 'list') {
      return json_({
        status: 'success',
        version: 'v6',
        data: listAll_(),
        businessName: props_().getProperty(PROP_BUSINESS) || 'মেঘনা ফটোস্ট্যাট ও অনলাইন'
      });
    }
    if (action === 'add') return add_(p);
    if (action === 'update') return update_(p);
    if (action === 'delete') return setRowStatus_(p, 'deleted');
    if (action === 'restore') return setRowStatus_(p, 'active');
    if (action === 'saveSettings') return saveSettings_(p);

    return json_({ status: 'error', message: 'Unknown action' });
  } catch (err) {
    return json_({ status: 'error', message: String(err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function login_(p) {
  var wait = isLockedOut_('pin');
  if (wait > 0) {
    return json_({ status: 'error', code: 'LOCKED', retryAfter: wait, message: wait + ' সেকেন্ড পর আবার চেষ্টা করুন' });
  }
  if (!props_().getProperty(PROP_PIN_HASH)) {
    return json_({
      status: 'error',
      code: 'NOT_CONFIGURED',
      message: 'Apps Script Editor থেকে setupInitialCredentials বা migrateFromLegacySettings একবার রান করুন'
    });
  }
  var pin = String(p.pin || '').replace(/\D/g, '');
  if (!verifySecret_(pin, PROP_PIN_SALT, PROP_PIN_HASH)) {
    var locked = recordFailure_('pin');
    return json_({
      status: 'error',
      code: locked ? 'LOCKED' : 'INVALID_PIN',
      message: locked ? 'অনেকবার ভুল চেষ্টা — ৫ মিনিট লক করা হয়েছে' : 'PIN সঠিক নয়'
    });
  }
  clearFailures_('pin');
  return json_({
    status: 'success',
    version: 'v6',
    token: issueToken_(),
    businessName: props_().getProperty(PROP_BUSINESS) || 'মেঘনা ফটোস্ট্যাট ও অনলাইন'
  });
}

function logout_(p) {
  if (p.token) cache_().remove('tok_' + String(p.token));
  return json_({ status: 'success' });
}

function changePin_(p) {
  var np = String(p.newPin || '').replace(/\D/g, '');
  if (!/^\d{4,8}$/.test(np)) {
    return json_({ status: 'error', message: 'নতুন PIN ৪–৮ সংখ্যার হতে হবে' });
  }

  // Logged-in পরিবর্তন (বর্তমান PIN দিয়ে)
  if (p.currentPin && requireToken_(p.token)) {
    var cp = String(p.currentPin || '').replace(/\D/g, '');
    if (!verifySecret_(cp, PROP_PIN_SALT, PROP_PIN_HASH)) {
      return json_({ status: 'error', message: 'বর্তমান PIN সঠিক নয়' });
    }
  } else {
    // Recovery PIN দিয়ে রিসেট
    var wait = isLockedOut_('recovery');
    if (wait > 0) {
      return json_({ status: 'error', code: 'LOCKED', message: wait + ' সেকেন্ড পর আবার চেষ্টা করুন' });
    }
    var rec = String(p.recoveryPin || '').replace(/\D/g, '');
    if (!verifySecret_(rec, PROP_REC_SALT, PROP_REC_HASH)) {
      var locked = recordFailure_('recovery');
      return json_({
        status: 'error',
        message: locked ? 'অনেকবার ভুল Recovery PIN — ৫ মিনিট লক' : 'Recovery PIN সঠিক নয়'
      });
    }
    clearFailures_('recovery');
  }

  var newSalt = Utilities.getUuid();
  props_().setProperty(PROP_PIN_SALT, newSalt);
  props_().setProperty(PROP_PIN_HASH, hashSecret_(np, newSalt));
  return json_({ status: 'success', message: 'PIN সফলভাবে আপডেট হয়েছে' });
}

function saveSettings_(p) {
  if (p.businessName) {
    props_().setProperty(PROP_BUSINESS, sanitizeCell_(String(p.businessName).slice(0, 100)));
  }
  return json_({ status: 'success', message: 'সেটিংস সংরক্ষিত হয়েছে' });
}

function findRowById_(sheet, id) {
  var last = sheet.getLastRow();
  if (last < 2) return -1;
  var ids = sheet.getRange(2, 1, last - 1, 1).getDisplayValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) return i + 2;
  }
  return -1;
}

function add_(p) {
  var section = String(p.section || '');
  if (!SHEETS[section]) return json_({ status: 'error', message: 'Invalid section' });
  var id = String(p.transactionId || ('DS-' + Date.now() + '-' + Utilities.getUuid().slice(0, 6).toUpperCase()));
  var date = String(p.date || '');
  var amount = Number(p.amount || 0);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json_({ status: 'error', message: 'Invalid date' });
  if (!(amount > 0)) return json_({ status: 'error', message: 'Invalid amount' });

  var s = SS.getSheetByName(SHEETS[section]);
  if (findRowById_(s, id) !== -1) {
    return json_({ status: 'success', duplicate: true, transactionId: id });
  }

  var now = new Date();
  var paymentMethod = String(p.paymentMethod || 'cash');
  var paidAmount = p.paidAmount != null ? Number(p.paidAmount) : (paymentMethod === 'due' ? 0 : amount);
  if (!(paidAmount >= 0)) paidAmount = 0;
  if (paidAmount > amount) paidAmount = amount;

  var row = [
    sanitizeCell_(id),
    isoToDisplay_(date),
    sanitizeCell_(p.name || ''),
    sanitizeCell_(p.mobile || ''),
    sanitizeCell_(p.details || ''),
    sanitizeCell_(p.note || ''),
    amount,
    now,
    sanitizeCell_(paymentMethod),
    paidAmount,
    'active',
    '',
    ''
  ];

  s.insertRowBefore(2);
  var r = s.getRange(2, 1, 1, row.length);
  r.setValues([row]);
  s.getRange(2, 1, 1, 6).setNumberFormat('@');
  s.getRange(2, 7).setNumberFormat('#,##0.00');
  s.getRange(2, 8).setNumberFormat('dd/MM/yy hh:mm AM/PM');
  s.getRange(2, 9).setNumberFormat('@');
  s.getRange(2, 10).setNumberFormat('#,##0.00');
  s.getRange(2, 11, 1, 3).setNumberFormat('@');

  return json_({ status: 'success', transactionId: id, createdAt: now.toISOString() });
}

function update_(p) {
  var section = String(p.section || '');
  var id = String(p.transactionId || '');
  if (!SHEETS[section] || !id) return json_({ status: 'error', message: 'Invalid section or ID' });

  var s = SS.getSheetByName(SHEETS[section]);
  var rowNum = findRowById_(s, id);
  if (rowNum === -1) return json_({ status: 'error', message: 'এন্ট্রিটি পাওয়া যায়নি' });

  var amount = Number(p.amount || 0);
  var date = String(p.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json_({ status: 'error', message: 'Invalid date' });
  if (!(amount > 0)) return json_({ status: 'error', message: 'Invalid amount' });

  var existing = s.getRange(rowNum, 1, 1, HEADERS.length).getValues()[0];
  var paymentMethod = String(p.paymentMethod || existing[8] || 'cash');
  var paidAmount = p.paidAmount != null ? Number(p.paidAmount) : (paymentMethod === 'due' ? 0 : amount);
  var updatedAt = new Date().toISOString();

  var updated = [
    existing[0],
    isoToDisplay_(date),
    sanitizeCell_(p.name || ''),
    sanitizeCell_(p.mobile || ''),
    sanitizeCell_(p.details || ''),
    sanitizeCell_(p.note || ''),
    amount,
    existing[7],
    sanitizeCell_(paymentMethod),
    Math.min(Math.max(0, paidAmount), amount),
    existing[10] || 'active',
    updatedAt,
    existing[12] || ''
  ];
  s.getRange(rowNum, 1, 1, HEADERS.length).setValues([updated]);
  return json_({ status: 'success', transactionId: id, updatedAt: updatedAt });
}

function setRowStatus_(p, status) {
  var section = String(p.section || '');
  var id = String(p.transactionId || '');
  if (!SHEETS[section] || !id) return json_({ status: 'error', message: 'Invalid request' });

  var s = SS.getSheetByName(SHEETS[section]);
  var rowNum = findRowById_(s, id);
  if (rowNum === -1) return json_({ status: 'error', message: 'এন্ট্রিটি পাওয়া যায়নি' });

  var nowIso = new Date().toISOString();
  s.getRange(rowNum, 11).setValue(status);
  s.getRange(rowNum, 12).setValue(nowIso);
  s.getRange(rowNum, 13).setValue(status === 'deleted' ? nowIso : '');
  return json_({ status: 'success', transactionId: id, statusValue: status });
}

function listAll_() {
  var tz = SS.getSpreadsheetTimeZone() || 'Asia/Dhaka';
  var all = [];
  Object.keys(SHEETS).forEach(function(section) {
    var s = SS.getSheetByName(SHEETS[section]);
    if (!s || s.getLastRow() < 2) return;
    var cols = Math.max(s.getLastColumn(), 8);
    var v = s.getRange(2, 1, s.getLastRow() - 1, Math.min(cols, HEADERS.length)).getValues();
    v.forEach(function(r) {
      var created = r[7] instanceof Date ? r[7] : new Date(r[7]);
      var rawDate = r[1] instanceof Date
        ? Utilities.formatDate(r[1], tz, 'yyyy-MM-dd')
        : String(r[1] || '');
      var iso = /^\d{2}\/\d{2}\/\d{2}$/.test(rawDate) ? displayToIso_(rawDate) : rawDate;
      var amount = Number(r[6] || 0);
      var pm = String(r[8] || 'cash');
      var paidRaw = r[9];
      var paidAmount = (paidRaw !== '' && paidRaw != null && !isNaN(Number(paidRaw)))
        ? Number(paidRaw)
        : (pm === 'due' ? 0 : amount);

      all.push({
        transactionId: unquoteCell_(r[0] || ''),
        date: iso,
        section: section,
        name: unquoteCell_(r[2] || ''),
        mobile: unquoteCell_(r[3] || ''),
        details: unquoteCell_(r[4] || ''),
        note: unquoteCell_(r[5] || ''),
        amount: amount,
        createdAt: isNaN(created.getTime()) ? '' : created.toISOString(),
        createdAtDisplay: isNaN(created.getTime()) ? '' : Utilities.formatDate(created, tz, 'dd/MM/yy hh:mm a'),
        paymentMethod: pm,
        paidAmount: paidAmount,
        status: String(r[10] || 'active'),
        updatedAt: String(r[11] || ''),
        deletedAt: String(r[12] || '')
      });
    });
  });

  all.sort(function(a, b) {
    return String(b.createdAt || b.date).localeCompare(String(a.createdAt || a.date));
  });
  return all;
}
