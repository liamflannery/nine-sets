/** @OnlyCurrentDoc  limits the permission to this one Sheet */
// Save Point -> Google Sheet + Steam.
// In the "Save Point log" Sheet: Extensions > Apps Script, paste this in, then
// Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
// Steam: Project settings > Script properties, add STEAM_KEY and STEAM_ID. They never leave this script.

var TABS = {
  'Quick add': ['game', 'note', 'status (blank = want to play)', 'added by', 'steam_id', 'matched', 'developer', 'year', 'cover', 'id (filled in for you)'],
  Games: ['id', 'appid', 'name', 'dev', 'year', 'cover', 'status', 'note', 'by', 'platform', 'hours', 'added', 'updated', 'deleted'],
  Diary: ['id', 'game', 'title', 'date', 'end', 'rating', 'review', 'platform', 'hours', 'updated', 'deleted']
};
var ART = 'https://shared.akamai.steamstatic.com/store_item_assets/';

function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    if (p.q) return out({items: search(p.q)});
    if (p.library) return out({games: library()});
    if (p.sync) { var ss = setup(); return out({quick: quickAdds(ss), games: readTab(ss, 'Games'), diary: readTab(ss, 'Diary')}); }
    return out({ok: true, app: 'Save Point'});
  } catch (err) { return out({error: String(err.message || err)}); }
}

function doPost(e) {
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var d = JSON.parse(e.postData.contents), ss = setup(), names = {};
    if (!Array.isArray(d.games) || !Array.isArray(d.diary)) throw new Error('bad data');
    d.games.forEach(function (g) { names[g.id] = g.name; });
    d.diary.forEach(function (l) { l.title = names[l.game] || ''; });
    writeTab(ss, 'Games', d.games); writeTab(ss, 'Diary', d.diary);
    return out({ok: true});
  } catch (err) { return out({error: String(err.message || err)}); } finally { lock.releaseLock(); }
}
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// ---- Sheet ----
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABS).forEach(function (name) {
    if (ss.getSheetByName(name)) return;
    var first = ss.getSheets()[0], blank = ss.getSheets().length === 1 && first.getLastRow() === 0;
    var sh = blank ? first.setName(name) : ss.insertSheet(name);
    sh.getRange(1, 1, 1, TABS[name].length).setValues([TABS[name]]).setFontWeight('bold');
    sh.setFrozenRows(1);
  });
  return ss;
}
function readTab(ss, name) {
  var sh = ss.getSheetByName(name), n = sh.getLastRow() - 1, cols = TABS[name];
  if (n < 1) return [];
  return sh.getRange(2, 1, n, cols.length).getValues().filter(function (r) { return r[0]; }).map(function (r) {
    var o = {}; cols.forEach(function (c, i) { o[c] = r[i] instanceof Date ? Utilities.formatDate(r[i], Session.getScriptTimeZone(), 'yyyy-MM-dd') : typeof r[i] === 'string' ? r[i].replace(/^'(?=[=+'])/, '') : r[i]; }); return o;
  });
}
function writeTab(ss, name, items) {
  var sh = ss.getSheetByName(name), cols = TABS[name], had = sh.getLastRow() - 1;
  if (had > 0) sh.getRange(2, 1, had, cols.length).clearContent();
  if (!items.length) return;
  var range = sh.getRange(2, 1, items.length, cols.length);
  range.setNumberFormat('@'); // plain text, so "1/2" stays as typed; the quote added below stops "=x" becoming a formula
  range.setValues(items.map(function (o) { return cols.map(function (c) { return o[c] == null ? '' : String(o[c]).replace(/^(?=[=+'])/, "'"); }); }));
}
// Any row with a game name works. The first time a row is seen it gets an id and its Steam details.
function quickAdds(ss) {
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var sh = ss.getSheetByName('Quick add'), n = sh.getLastRow() - 1; if (n < 1) return [];
    var rows = sh.getRange(2, 1, n, 10).getValues(), list = [], fresh = 0;
    rows.forEach(function (r, i) {
      var name = String(r[0]).trim(); if (!name) return;
      if (!r[9] && fresh < 15) { // a few at a time keeps the app quick; the rest follow next time
        fresh++;
        var hit = null; try { hit = r[4] ? details([r[4]])[0] : bestMatch(name); } catch (err) { return; } // Steam down: try again next open
        if (hit) { r[4] = hit.appid; r[5] = hit.name; r[6] = hit.dev; r[7] = hit.year; r[8] = hit.cover; } else r[5] = 'not on Steam';
        r[9] = Utilities.getUuid();
        sh.getRange(i + 2, 5, 1, 6).setValues([r.slice(4, 10)]);
      }
      if (r[9]) list.push({id: String(r[9]), name: r[4] ? String(r[5]) : name, note: String(r[1]), status: String(r[2]).trim().toLowerCase(), by: String(r[3]), appid: r[4], dev: String(r[6]), year: r[7], cover: String(r[8])});
    });
    return list;
  } finally { lock.releaseLock(); }
}

// ---- Steam ----
function getJson(url) { var r = UrlFetchApp.fetch(url, {muteHttpExceptions: true}); if (r.getResponseCode() !== 200) throw new Error('steam ' + r.getResponseCode()); return JSON.parse(r.getContentText()); }
function search(q) {
  var hits = getJson('https://store.steampowered.com/api/storesearch/?cc=au&l=english&term=' + encodeURIComponent(q)).items || [];
  return details(hits.map(function (h) { return h.id; }));
}
var ROMAN = {ii: 2, iii: 3, iv: 4, vi: 6, vii: 7, viii: 8, ix: 9}; // so "hades 2" finds Hades II
function clean(s) { return String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f'’™®]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').map(function (w) { return ROMAN[w] || w; }).join(' '); }
// Only accept a hit that really contains the typed name, so a PS5 or Switch exclusive isn't matched to something else.
function bestMatch(name) {
  var q = clean(name), hits = search(name);
  return hits.filter(function (h) { return clean(h.name) === q; })[0] || hits.filter(function (h) { return q && (' ' + clean(h.name) + ' ').indexOf(' ' + q + ' ') >= 0; })[0] || null;
}
function itemsUrl(ids) {
  return 'https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=' + encodeURIComponent(JSON.stringify({
    ids: ids.map(function (i) { return {appid: +i}; }), context: {language: 'english', country_code: 'AU'}, data_request: {include_assets: true, include_release: true, include_basic_info: true}
  }));
}
function details(ids) {
  if (!ids.length) return [];
  var reqs = []; for (var i = 0; i < ids.length; i += 30) reqs.push({url: itemsUrl(ids.slice(i, i + 30)), muteHttpExceptions: true}); // short addresses: Apps Script caps their length
  var by = {};
  UrlFetchApp.fetchAll(reqs).forEach(function (r) {
    if (r.getResponseCode() !== 200) return;
    (JSON.parse(r.getContentText()).response.store_items || []).forEach(function (s) {
      if (s.success !== 1 || s.type !== 0) return; // 0 = game; skips soundtracks, DLC and demos
      var a = s.assets || {}, f = a.library_capsule || a.header, dev = s.basic_info && s.basic_info.developers, t = s.release && (s.release.original_release_date || s.release.steam_release_date);
      by[s.appid] = {appid: s.appid, name: s.name, dev: dev && dev[0] ? dev[0].name : '', year: t ? new Date(t * 1000).getFullYear() : '', cover: f && a.asset_url_format ? ART + a.asset_url_format.replace('${FILENAME}', f) : ''};
    });
  });
  return ids.map(function (i) { return by[i]; }).filter(Boolean);
}
function library() {
  var p = PropertiesService.getScriptProperties(), key = p.getProperty('STEAM_KEY'), id = p.getProperty('STEAM_ID');
  if (!key || !id) throw new Error('nokey');
  var g = getJson('https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?include_appinfo=1&include_played_free_games=1&key=' + encodeURIComponent(key) + '&steamid=' + encodeURIComponent(id)).response.games || [];
  var info = {}; details(g.map(function (x) { return x.appid; })).forEach(function (d) { info[d.appid] = d; });
  return g.map(function (x) { var d = info[x.appid] || {}; return {appid: x.appid, name: d.name || x.name, mins: x.playtime_forever || 0, last: x.rtime_last_played || 0, cover: d.cover || '', dev: d.dev || '', year: d.year || ''}; });
}
