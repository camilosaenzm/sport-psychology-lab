// Sport Psychology Lab: receives results from the lab page and returns class data.
// Paste this into Extensions > Apps Script in the "Sport Psychology Lab results" sheet,
// then Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).

var HEADERS = ['timestamp', 'session', 'name', 'round', 'pulse15', 'arousal', 'reaction_ms', 'counting', 'recall_digits', 'start_number', 'pulse_pre15', 'feedback_group'];

function sheet_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  if (sh.getLastRow() === 0) sh.appendRow(HEADERS);
  return sh;
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Sheets can turn "2026-12-07" into a date: compare sessions as yyyy-MM-dd text.
function sess_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  return String(v);
}

function num_(v, lo, hi) {
  if (v === null || v === undefined || v === '') return '';
  var n = Number(v);
  if (!isFinite(n) || n < lo || n > hi) return '';
  return Math.round(n * 10) / 10;
}

function clean_(s, max) {
  return String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var d = JSON.parse(e.postData.contents);
    var session = clean_(d.session, 30), name = clean_(d.name, 40), round = Number(d.round);
    if (!session || !name || [1, 2, 3].indexOf(round) < 0) return out_({ ok: false, error: 'missing fields' });
    var row = [new Date(), "'" + session, name, round,
      num_(d.pulse15, 5, 60), num_(d.arousal, 0, 10), num_(d.reaction_ms, 80, 3000),
      num_(d.counting, 0, 60), num_(d.recall_digits, 0, 6), num_(d.start_number, 0, 9999),
      num_(d.pulse_pre15, 5, 60), ['feedback', 'none'].indexOf(d.feedback_group) >= 0 ? d.feedback_group : ''];
    var sh = sheet_(), last = sh.getLastRow();
    if (last > 1) {
      var keys = sh.getRange(2, 2, last - 1, 3).getValues();
      for (var i = 0; i < keys.length; i++) {
        if (sess_(keys[i][0]) === session && String(keys[i][1]).toLowerCase() === name.toLowerCase() && Number(keys[i][2]) === round) {
          sh.getRange(i + 2, 1, 1, row.length).setValues([row]);
          return out_({ ok: true, updated: true });
        }
      }
    }
    sh.appendRow(row);
    return out_({ ok: true });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// Returns the results of one session.
// With board=1: names and scores of Rounds 2 and 3, for the live leaderboard.
// Otherwise: all rounds without names (each student gets an anonymous id).
function doGet(e) {
  var p = (e && e.parameter) || {};
  var session = clean_(p.session, 30), board = p.board === '1';
  var sh = sheet_(), last = sh.getLastRow(), rows = [], ids = {}, n = 0;
  if (last > 1) {
    var vals = sh.getRange(2, 1, last - 1, HEADERS.length).getValues();
    vals.forEach(function (r) {
      if (session && sess_(r[1]) !== session) return;
      if (board) {
        if (Number(r[3]) === 2 || Number(r[3]) === 3) rows.push({ name: String(r[2]), round: r[3], reaction_ms: r[6], counting: r[7], ts: r[0] instanceof Date ? r[0].toISOString() : '' });
        return;
      }
      var key = String(r[2]).toLowerCase();
      if (!(key in ids)) ids[key] = ++n;
      rows.push({ id: ids[key], round: r[3], pulse15: r[4], arousal: r[5], reaction_ms: r[6], counting: r[7], recall_digits: r[8], pulse_pre15: r[10], feedback_group: r[11] });
    });
  }
  return out_({ ok: true, session: session, rows: rows });
}
