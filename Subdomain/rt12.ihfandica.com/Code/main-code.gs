var CACHE_TTL_SEC = 21600;
var DEFAULT_LOGO_URL = 'https://raw.githubusercontent.com/ihfandica/www.ihfandica.com/rt12/Subdomain/rt12.ihfandica.com/Pictures/android-chrome-512x512.png';

function doGet(e) {
  var template = HtmlService.createTemplateFromFile('main-html');
  var conf = getConfData_();
  template.initialLogo = conf.LOGO_URL || DEFAULT_LOGO_URL;
  template.initialRtName = conf.NAMA_RT || 'RT 12';
  return template.evaluate()
    .setTitle((conf.NAMA_RT || 'RT 12') + ' — Portal Warga')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no');
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function getSpreadsheet_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function normalizeHeader_(val) {
  return String(val || '').trim().toLowerCase();
}

function buildHeaderMap_(headerRow) {
  var map = {};
  for (var i = 0; i < headerRow.length; i++) {
    var key = normalizeHeader_(headerRow[i]);
    if (key) {
      map[key] = i;
    }
  }
  return map;
}

function toNumber_(val) {
  if (typeof val === 'number') {
    return isNaN(val) ? 0 : val;
  }
  var cleaned = String(val || '').replace(/[^0-9.-]/g, '');
  var num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function isYes_(val) {
  var str = String(val || '').trim().toUpperCase();
  return str === 'YA' || str === 'YES' || str === 'TRUE' || str === '1';
}

function formatSheetDate_(val) {
  if (!val) {
    return '';
  }
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  var str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.substring(0, 10);
  }
  var parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return Utilities.formatDate(parsed, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return str;
}

function formatSheetDateTime_(val) {
  if (!val) {
    return '';
  }
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  }
  return String(val).trim();
}

function generateRowId_(prefix) {
  var rand = Math.floor(100 + Math.random() * 900);
  return prefix + '-' + Date.now() + '-' + rand;
}

function computeSha256Hex_(input) {
  var rawHash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(input), Utilities.Charset.UTF_8);
  var hex = '';
  for (var i = 0; i < rawHash.length; i++) {
    var byteVal = rawHash[i];
    if (byteVal < 0) {
      byteVal += 256;
    }
    var byteHex = byteVal.toString(16);
    if (byteHex.length === 1) {
      hex += '0';
    }
    hex += byteHex;
  }
  return hex;
}

function hashPasswordWithSalt_(plainPassword, customSalt) {
  var salt = customSalt || Utilities.getUuid().replace(/-/g, '').substring(0, 24);
  var digest = computeSha256Hex_(salt + ':' + String(plainPassword));
  return salt + '$' + digest;
}

function verifyPassword_(plainPassword, storedPassword) {
  var stored = String(storedPassword || '').trim();
  var plain = String(plainPassword || '').trim();
  if (!stored || !plain) {
    return { valid: false, needsUpgrade: false };
  }
  if (stored.indexOf('$') !== -1) {
    var parts = stored.split('$');
    var salt = parts[0];
    var expectedHash = parts[1];
    var computedHash = computeSha256Hex_(salt + ':' + plain);
    return { valid: computedHash === expectedHash, needsUpgrade: false };
  }
  return { valid: plain === stored, needsUpgrade: plain === stored };
}

function getConfData_() {
  var cache = CacheService.getScriptCache();
  var cached = cache.get('RT12_CONF_CACHE');
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch (e) {}
  }
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName('Conf');
  var conf = {
    NAMA_RT: 'RT 12',
    LOGO_URL: DEFAULT_LOGO_URL,
    FOLDER_NOTULEN_ID: '',
    SALDO_AWAL_BEN: 0,
    SALDO_AWAL_SOS: 0,
    SALDO_AWAL_AIR: 0,
    DATA_VERSION: '1',
    TARIF_KAS_RT: 8000,
    TARIF_MEJA: 5000,
    TARIF_ARISAN: 2000,
    TARIF_KEAMANAN: 5000,
    TARIF_SOSIAL: 5000,
    TARIF_AIR_1: 15000,
    TARIF_AIR_2: 30000,
    TARIF_AIR_TAMBAHAN: 0,
    META_AIR_TAMBAHAN: { label: 'Cadangan Air', kas: 'AIR' },
    TARIF_TAMBAHAN_1: 0,
    TARIF_TAMBAHAN_2: 0,
    TARIF_TAMBAHAN_3: 0,
    META_TAMBAHAN_1: { label: 'Cadangan 1', kas: 'BEN' },
    META_TAMBAHAN_2: { label: 'Cadangan 2', kas: 'BEN' },
    META_TAMBAHAN_3: { label: 'Cadangan 3', kas: 'SOS' },
    NOTIFIKASI: []
  };
  if (sheet) {
    var lastRow = sheet.getLastRow();
    if (lastRow >= 2) {
      var maxCols = Math.max(sheet.getLastColumn(), 10);
      var values = sheet.getRange(2, 1, lastRow - 1, maxCols).getValues();
      for (var i = 0; i < values.length; i++) {
        var key = String(values[i][0] || '').trim().toUpperCase();
        var val = values[i][1];
        var ket = String(values[i][2] || '').trim();
        var posKas = String(values[i][3] || '').trim().toUpperCase();
        if (key) {
          if (key.indexOf('SALDO_AWAL_') === 0 || key.indexOf('TARIF_') === 0) {
            conf[key] = toNumber_(val);
          } else {
            conf[key] = String(val !== '' && val !== null ? val : '').trim();
          }
          if (key === 'TARIF_TAMBAHAN_1' || key === 'TARIF_TAMBAHAN_2' || key === 'TARIF_TAMBAHAN_3') {
            var idx = key.split('_')[2];
            var lbl = ket || ('Cadangan ' + idx);
            var targetKas = posKas || (idx === '3' ? 'SOS' : 'BEN');
            if (targetKas !== 'BEN' && targetKas !== 'SOS' && targetKas !== 'AIR') {
              targetKas = 'BEN';
            }
            conf['META_TAMBAHAN_' + idx] = { label: lbl, kas: targetKas };
          }
          if (key === 'TARIF_AIR_TAMBAHAN') {
            conf.META_AIR_TAMBAHAN = { label: ket || 'Cadangan Air', kas: 'AIR' };
          }
        }
        var notifId = String(values[i][4] || '').trim();
        var notifJudul = String(values[i][5] || '').trim();
        var notifPesan = String(values[i][6] || '').trim();
        var notifTipe = String(values[i][7] || 'info').trim().toLowerCase();
        var notifAktif = String(values[i][8] || '').trim().toUpperCase();
        var notifTanggal = values[i][9];
        if (notifJudul || notifPesan) {
          conf.NOTIFIKASI.push({
            id: notifId || ('NTF-' + (i + 2)),
            rowIndex: i + 2,
            judul: notifJudul,
            pesan: notifPesan,
            tipe: notifTipe || 'info',
            aktif: notifAktif === 'YA',
            tanggal: formatSheetDate_(notifTanggal)
          });
        }
      }
    }
  }
  if (!conf.LOGO_URL) {
    conf.LOGO_URL = DEFAULT_LOGO_URL;
  }
  if (!conf.DATA_VERSION) {
    conf.DATA_VERSION = '1';
  }
  try {
    cache.put('RT12_CONF_CACHE', JSON.stringify(conf), 3600);
  } catch (e) {}
  return conf;
}

function bumpDataVersion_() {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName('Conf');
  var newVersion = String(Date.now());
  if (sheet) {
    var lastRow = sheet.getLastRow();
    var updated = false;
    if (lastRow >= 2) {
      var keys = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (var i = 0; i < keys.length; i++) {
        if (String(keys[i][0] || '').trim().toUpperCase() === 'DATA_VERSION') {
          sheet.getRange(i + 2, 2).setValue(newVersion);
          updated = true;
          break;
        }
      }
    }
    if (!updated) {
      sheet.appendRow(['DATA_VERSION', newVersion, 'Versi sinkronisasi otomatis', '']);
    }
  }
  var cache = CacheService.getScriptCache();
  cache.removeAll([
    'RT12_CONF_CACHE',
    'RT12_DATA_USERS',
    'RT12_DASH_SUMMARY',
    'RT12_INV_LIST'
  ]);
  return newVersion;
}

function buildTariffList_(conf) {
  return [
    { key: 'kas_rt', col: 'ikut kas rt', label: 'Kas RT', nominal: toNumber_(conf.TARIF_KAS_RT), kas: 'BEN', isReserve: false },
    { key: 'meja', col: 'ikut meja', label: 'Uang Meja', nominal: toNumber_(conf.TARIF_MEJA), kas: 'BEN', isReserve: false },
    { key: 'arisan', col: 'ikut arisan', label: 'Uang Arisan', nominal: toNumber_(conf.TARIF_ARISAN), kas: 'BEN', isReserve: false },
    { key: 'keamanan', col: 'ikut keamanan', label: 'Keamanan', nominal: toNumber_(conf.TARIF_KEAMANAN), kas: 'BEN', isReserve: false },
    { key: 'sosial', col: 'ikut sosial', label: 'Sosial', nominal: toNumber_(conf.TARIF_SOSIAL), kas: 'SOS', isReserve: false },
    { key: 'air_1', col: 'ikut air 1', label: 'Air Tarif 1', nominal: toNumber_(conf.TARIF_AIR_1), kas: 'AIR', isReserve: false },
    { key: 'air_2', col: 'ikut air 2', label: 'Air Tarif 2', nominal: toNumber_(conf.TARIF_AIR_2), kas: 'AIR', isReserve: false },
    { key: 'air_tambahan', col: 'ikut air tambahan', label: conf.META_AIR_TAMBAHAN.label, nominal: toNumber_(conf.TARIF_AIR_TAMBAHAN), kas: 'AIR', isReserve: true },
    { key: 'tambahan_1', col: 'ikut tambahan 1', label: conf.META_TAMBAHAN_1.label, nominal: toNumber_(conf.TARIF_TAMBAHAN_1), kas: conf.META_TAMBAHAN_1.kas, isReserve: true },
    { key: 'tambahan_2', col: 'ikut tambahan 2', label: conf.META_TAMBAHAN_2.label, nominal: toNumber_(conf.TARIF_TAMBAHAN_2), kas: conf.META_TAMBAHAN_2.kas, isReserve: true },
    { key: 'tambahan_3', col: 'ikut tambahan 3', label: conf.META_TAMBAHAN_3.label, nominal: toNumber_(conf.TARIF_TAMBAHAN_3), kas: conf.META_TAMBAHAN_3.kas, isReserve: true }
  ];
}

function calculateUserDuesProfile_(row, hMap, tariffList) {
  var wajibBen = 0;
  var wajibSos = 0;
  var wajibAir = 0;
  var items = [];
  var flags = {};
  for (var i = 0; i < tariffList.length; i++) {
    var t = tariffList[i];
    var colIdx = hMap[t.col];
    var ikut = false;
    if (colIdx !== undefined) {
      ikut = isYes_(row[colIdx]);
    }
    flags[t.key] = ikut;
    var tagihan = (ikut && t.nominal > 0) ? t.nominal : 0;
    if (t.kas === 'BEN') {
      wajibBen += tagihan;
    } else if (t.kas === 'SOS') {
      wajibSos += tagihan;
    } else if (t.kas === 'AIR') {
      wajibAir += tagihan;
    }
    items.push({
      key: t.key,
      label: t.label,
      nominal: t.nominal,
      kas: t.kas,
      isReserve: t.isReserve,
      ikut: ikut,
      tagihan: tagihan
    });
  }
  return {
    wajibBen: wajibBen,
    wajibSos: wajibSos,
    wajibAir: wajibAir,
    flags: flags,
    items: items
  };
}

function getUsersMap_() {
  var cache = CacheService.getScriptCache();
  var cached = cache.get('RT12_DATA_USERS');
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch (e) {}
  }
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName('Data');
  var map = {};
  if (!sheet) {
    return map;
  }
  var data = sheet.getDataRange().getValues();
  if (data.length < 2) {
    return map;
  }
  var hMap = buildHeaderMap_(data[0]);
  var idxNoRumah = hMap['no rumah'];
  if (idxNoRumah === undefined) {
    return map;
  }
  var conf = getConfData_();
  var tariffList = buildTariffList_(conf);
  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    var rawRumah = String(row[idxNoRumah] || '').trim();
    if (!rawRumah) {
      continue;
    }
    var keyRumah = rawRumah.toUpperCase();
    var aksesVal = hMap['akses'] !== undefined ? String(row[hMap['akses']] || '').trim().toLowerCase() : '';
    var bendVal = hMap['bendahara'] !== undefined ? String(row[hMap['bendahara']] || '').trim().toUpperCase() : '';
    var sosVal = hMap['sosial'] !== undefined ? String(row[hMap['sosial']] || '').trim().toUpperCase() : '';
    var airVal = hMap['air'] !== undefined ? String(row[hMap['air']] || '').trim().toUpperCase() : '';
    var isAdmin = aksesVal === 'admin';
    var isBend = isAdmin || bendVal === 'YA' || bendVal === 'BENDAHARA' || aksesVal === 'bendahara';
    var isSos = isAdmin || sosVal === 'YA' || sosVal === 'SOSIAL' || aksesVal === 'sosial';
    var isAir = isAdmin || airVal === 'YA' || airVal === 'AIR' || aksesVal === 'air';
    var duesProfile = calculateUserDuesProfile_(row, hMap, tariffList);
    map[keyRumah] = {
      rowIndex: i + 1,
      no: hMap['no'] !== undefined ? row[hMap['no']] : i,
      nama: hMap['nama'] !== undefined ? String(row[hMap['nama']] || '').trim() : ('Rumah ' + rawRumah),
      telepon: hMap['telepon'] !== undefined ? String(row[hMap['telepon']] || '').trim() : '',
      noRumah: rawRumah,
      roles: {
        admin: isAdmin,
        bendahara: isBend,
        sosial: isSos,
        air: isAir
      },
      wajibBen: duesProfile.wajibBen,
      wajibSos: duesProfile.wajibSos,
      wajibAir: duesProfile.wajibAir,
      flags: duesProfile.flags,
      items: duesProfile.items
    };
  }
  try {
    cache.put('RT12_DATA_USERS', JSON.stringify(map), 3600);
  } catch (e) {}
  return map;
}

function getAvailableYears_(prefix) {
  var ss = getSpreadsheet_();
  var sheets = ss.getSheets();
  var years = [];
  var upperPrefix = String(prefix || '').toUpperCase();
  for (var i = 0; i < sheets.length; i++) {
    var name = sheets[i].getName().toUpperCase();
    if (name.indexOf(upperPrefix) === 0) {
      var suffix = name.substring(upperPrefix.length).trim();
      if (/^\d{4}$/.test(suffix)) {
        years.push(suffix);
      }
    }
  }
  years.sort(function(a, b) {
    return Number(b) - Number(a);
  });
  return years;
}

function createSessionToken_(userObj) {
  var token = Utilities.getUuid() + '-' + Date.now();
  var cache = CacheService.getScriptCache();
  cache.put('RT12_SESS_' + token, JSON.stringify(userObj), CACHE_TTL_SEC);
  return token;
}

function validateSession_(token) {
  var cleanToken = String(token || '').trim();
  if (!cleanToken) {
    throw new Error('SESI_TIDAK_VALID');
  }
  var cache = CacheService.getScriptCache();
  var raw = cache.get('RT12_SESS_' + cleanToken);
  if (!raw) {
    throw new Error('SESI_TIDAK_VALID');
  }
  var user = JSON.parse(raw);
  cache.put('RT12_SESS_' + cleanToken, raw, CACHE_TTL_SEC);
  return user;
}

function requireRole_(token, allowedRoles) {
  var user = validateSession_(token);
  if (user.roles.admin) {
    return user;
  }
  for (var i = 0; i < allowedRoles.length; i++) {
    var r = allowedRoles[i];
    if (user.roles[r]) {
      return user;
    }
  }
  throw new Error('AKSES_DITOLAK');
}

function appendActivityLog_(user, modul, aksi, detail) {
  try {
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName('Log_Aktivitas');
    if (!sheet) {
      sheet = ss.insertSheet('Log_Aktivitas');
      sheet.appendRow(['ID', 'Waktu', 'No Rumah', 'Nama', 'Peran', 'Modul', 'Aksi', 'Detail']);
    }
    var peranList = [];
    if (user.roles.admin) peranList.push('Admin');
    if (user.roles.bendahara) peranList.push('Bendahara');
    if (user.roles.sosial) peranList.push('Sosial');
    if (user.roles.air) peranList.push('Air');
    if (peranList.length === 0) peranList.push('Warga');
    var nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
    var logId = generateRowId_('LOG');
    sheet.appendRow([
      logId,
      nowStr,
      user.noRumah,
      user.nama,
      peranList.join(', '),
      modul,
      aksi,
      detail
    ]);
  } catch (e) {}
}

function loginUser(noRumahInput, sandiInput) {
  var noRumah = String(noRumahInput || '').trim().toUpperCase();
  var sandi = String(sandiInput || '').trim();
  if (!noRumah || !sandi) {
    return { success: false, message: 'Nomor rumah dan sandi wajib diisi.' };
  }
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName('Data');
  if (!sheet) {
    return { success: false, message: 'Sheet Data tidak ditemukan.' };
  }
  var data = sheet.getDataRange().getValues();
  if (data.length < 2) {
    return { success: false, message: 'Data warga masih kosong.' };
  }
  var hMap = buildHeaderMap_(data[0]);
  var idxNoRumah = hMap['no rumah'];
  var idxSandi = hMap['sandi'];
  if (idxNoRumah === undefined || idxSandi === undefined) {
    return { success: false, message: 'Kolom No Rumah atau Sandi tidak ditemukan.' };
  }
  var conf = getConfData_();
  var tariffList = buildTariffList_(conf);
  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    var rowRumah = String(row[idxNoRumah] || '').trim().toUpperCase();
    if (rowRumah === noRumah) {
      var authCheck = verifyPassword_(sandi, row[idxSandi]);
      if (!authCheck.valid) {
        return { success: false, message: 'Sandi yang Anda masukkan salah.' };
      }
      if (authCheck.needsUpgrade) {
        var lock = LockService.getScriptLock();
        if (lock.tryLock(5000)) {
          try {
            var upgradedHash = hashPasswordWithSalt_(sandi);
            sheet.getRange(i + 1, idxSandi + 1).setValue(upgradedHash);
          } finally {
            lock.releaseLock();
          }
        }
      }
      var aksesVal = hMap['akses'] !== undefined ? String(row[hMap['akses']] || '').trim().toLowerCase() : '';
      var bendVal = hMap['bendahara'] !== undefined ? String(row[hMap['bendahara']] || '').trim().toUpperCase() : '';
      var sosVal = hMap['sosial'] !== undefined ? String(row[hMap['sosial']] || '').trim().toUpperCase() : '';
      var airVal = hMap['air'] !== undefined ? String(row[hMap['air']] || '').trim().toUpperCase() : '';
      var isAdmin = aksesVal === 'admin';
      var isBend = isAdmin || bendVal === 'YA' || bendVal === 'BENDAHARA' || aksesVal === 'bendahara';
      var isSos = isAdmin || sosVal === 'YA' || sosVal === 'SOSIAL' || aksesVal === 'sosial';
      var isAir = isAdmin || airVal === 'YA' || airVal === 'AIR' || aksesVal === 'air';
      var duesProfile = calculateUserDuesProfile_(row, hMap, tariffList);
      var userPayload = {
        rowIndex: i + 1,
        no: hMap['no'] !== undefined ? row[hMap['no']] : i,
        nama: hMap['nama'] !== undefined ? String(row[hMap['nama']] || '').trim() : ('Rumah ' + rowRumah),
        telepon: hMap['telepon'] !== undefined ? String(row[hMap['telepon']] || '').trim() : '',
        noRumah: String(row[idxNoRumah] || '').trim(),
        roles: {
          admin: isAdmin,
          bendahara: isBend,
          sosial: isSos,
          air: isAir
        },
        wajibBen: duesProfile.wajibBen,
        wajibSos: duesProfile.wajibSos,
        wajibAir: duesProfile.wajibAir,
        paketItems: duesProfile.items
      };
      var token = createSessionToken_(userPayload);
      return {
        success: true,
        token: token,
        user: userPayload,
        conf: {
          namaRt: conf.NAMA_RT,
          logoUrl: conf.LOGO_URL,
          tarifList: tariffList,
          notifikasi: conf.NOTIFIKASI.filter(function(n) { return n.aktif; })
        },
        version: conf.DATA_VERSION
      };
    }
  }
  return { success: false, message: 'Nomor rumah tidak terdaftar.' };
}

function logoutUser(token) {
  var cleanToken = String(token || '').trim();
  if (cleanToken) {
    CacheService.getScriptCache().remove('RT12_SESS_' + cleanToken);
  }
  return { success: true };
}

function checkSyncVersion(token, clientVersion) {
  var sessionUser = validateSession_(token);
  var conf = getConfData_();
  var tariffList = buildTariffList_(conf);
  var usersMap = getUsersMap_();
  var latestUser = usersMap[sessionUser.noRumah.toUpperCase()];
  var activeUser = sessionUser;
  if (latestUser) {
    activeUser = {
      rowIndex: latestUser.rowIndex,
      no: latestUser.no,
      nama: latestUser.nama,
      telepon: latestUser.telepon,
      noRumah: latestUser.noRumah,
      roles: latestUser.roles,
      wajibBen: latestUser.wajibBen,
      wajibSos: latestUser.wajibSos,
      wajibAir: latestUser.wajibAir,
      paketItems: latestUser.items
    };
  }
  return {
    success: true,
    upToDate: String(clientVersion || '') === String(conf.DATA_VERSION),
    version: conf.DATA_VERSION,
    user: activeUser,
    conf: {
      namaRt: conf.NAMA_RT,
      logoUrl: conf.LOGO_URL,
      tarifList: tariffList,
      notifikasi: conf.NOTIFIKASI.filter(function(n) { return n.aktif; })
    }
  };
}

function changeOwnPassword(token, oldPassword, newPassword) {
  var user = validateSession_(token);
  var oldPass = String(oldPassword || '').trim();
  var newPass = String(newPassword || '').trim();
  if (!oldPass || newPass.length < 4) {
    return { success: false, message: 'Sandi baru minimal 4 karakter.' };
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName('Data');
    var data = sheet.getDataRange().getValues();
    var hMap = buildHeaderMap_(data[0]);
    var idxNoRumah = hMap['no rumah'];
    var idxSandi = hMap['sandi'];
    for (var i = 1; i < data.length; i++) {
      if (String(data[i][idxNoRumah] || '').trim().toUpperCase() === user.noRumah.toUpperCase()) {
        var check = verifyPassword_(oldPass, data[i][idxSandi]);
        if (!check.valid) {
          return { success: false, message: 'Sandi lama tidak sesuai.' };
        }
        var hashed = hashPasswordWithSalt_(newPass);
        sheet.getRange(i + 1, idxSandi + 1).setValue(hashed);
        appendActivityLog_(user, 'Akun', 'Ubah Sandi', 'Warga memperbarui sandi mandiri');
        return { success: true, message: 'Sandi berhasil diperbarui.' };
      }
    }
    return { success: false, message: 'Data akun tidak ditemukan.' };
  } finally {
    lock.releaseLock();
  }
}