const DASH_CONFIG = {
  SHEET_NAME: 'DB_TRANSAKSI',
  MASTER_KODE_SHEET: 'MASTER_KODE',
  SALDO_AWAL_SHEET: 'SALDO_AWAL',
  APP_TITLE: 'Laporan Keuangan Tirta Berkah',
  CACHE_KEY: 'DASH_KEUANGAN_CHUNKED_V1',
  CACHE_TTL_SEC: 300,
  CHUNK_SIZE: 85000,
  TIMEZONE: 'Asia/Jakarta'
};

function doGet() {
  const template = HtmlService.createTemplateFromFile('dash');
  template.appTitle = DASH_CONFIG.APP_TITLE;

  return template
    .evaluate()
    .setTitle(DASH_CONFIG.APP_TITLE)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0, maximum-scale=5.0')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function getDashboardData(forceRefresh) {
  const cache = CacheService.getScriptCache();

  if (!forceRefresh) {
    try {
      const cachedJson = getChunkedCache_(cache, DASH_CONFIG.CACHE_KEY);
      if (cachedJson) {
        return JSON.parse(cachedJson);
      }
    } catch (err) {
    }
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = findSheetFlexible_(ss, DASH_CONFIG.SHEET_NAME);
  if (!sheet) {
    throw new Error('Sheet "' + DASH_CONFIG.SHEET_NAME + '" tidak ditemukan pada Spreadsheet.');
  }

  const tz = DASH_CONFIG.TIMEZONE;
  const masterKode = readMasterKode_(ss);
  const saldoAwal = readSaldoAwal_(ss, tz);

  const rawValues = sheet.getDataRange().getValues();
  if (!rawValues || rawValues.length < 2) {
    return {
      meta: {
        title: DASH_CONFIG.APP_TITLE,
        generatedAt: Utilities.formatDate(new Date(), tz, 'dd MMM yyyy, HH:mm') + ' WIB',
        totalRecords: 0,
        years: []
      },
      saldoAwal: saldoAwal,
      masterKode: masterKode,
      records: []
    };
  }

  const headers = rawValues[0].map(function (h) {
    return String(h || '').trim().toUpperCase();
  });

  const colIdx = {
    tanggal: headers.indexOf('TANGGAL'),
    kode: headers.indexOf('KODE'),
    keterangan: headers.indexOf('KETERANGAN'),
    masuk: headers.indexOf('MASUK'),
    keluar: headers.indexOf('KELUAR'),
    periode: headers.indexOf('PERIODE IURAN')
  };

  const required = ['tanggal', 'kode', 'keterangan', 'masuk', 'keluar'];
  for (var r = 0; r < required.length; r++) {
    if (colIdx[required[r]] === -1) {
      throw new Error('Kolom wajib "' + required[r].toUpperCase() + '" tidak ditemukan pada header DB_TRANSAKSI.');
    }
  }

  const records = [];
  const yearSet = {};

  for (var i = 1; i < rawValues.length; i++) {
    var row = rawValues[i];
    var ymd = parseDateToYMD_(row[colIdx.tanggal], tz);
    var masuk = parseNumber_(row[colIdx.masuk]);
    var keluar = parseNumber_(row[colIdx.keluar]);

    if (!ymd && masuk === 0 && keluar === 0) continue;
    if (!ymd) continue;

    var parts = ymd.split('-');
    var tahun = parseInt(parts[0], 10);
    var bulan = parseInt(parts[1], 10);
    if (isNaN(tahun) || isNaN(bulan)) continue;

    var kode = String(row[colIdx.kode] || '').trim().toUpperCase() || 'LAINNYA';
    var keterangan = String(row[colIdx.keterangan] || '').trim() || '-';
    var periode = colIdx.periode !== -1 ? parsePeriode_(row[colIdx.periode], tz) : '';
    var rt = extractRT_(keterangan);

    yearSet[tahun] = true;
    if (periode) {
      var pYear = parseInt(periode.split('-')[0], 10);
      if (!isNaN(pYear)) yearSet[pYear] = true;
    }

    records.push({
      t: ymd,
      y: tahun,
      m: bulan,
      k: kode,
      d: keterangan,
      i: masuk,
      o: keluar,
      p: periode,
      r: rt
    });
  }

  records.sort(function (a, b) {
    return a.t < b.t ? 1 : a.t > b.t ? -1 : 0;
  });

  const years = Object.keys(yearSet)
    .map(function (y) { return parseInt(y, 10); })
    .sort(function (a, b) { return b - a; });

  const payload = {
    meta: {
      title: DASH_CONFIG.APP_TITLE,
      generatedAt: Utilities.formatDate(new Date(), tz, 'dd MMM yyyy, HH:mm') + ' WIB',
      totalRecords: records.length,
      years: years
    },
    saldoAwal: saldoAwal,
    masterKode: masterKode,
    records: records
  };

  try {
    const serialized = JSON.stringify(payload);
    saveChunkedCache_(cache, DASH_CONFIG.CACHE_KEY, serialized, DASH_CONFIG.CACHE_TTL_SEC, DASH_CONFIG.CHUNK_SIZE);
  } catch (err) {
  }

  return payload;
}

function saveChunkedCache_(cache, baseKey, jsonStr, ttlSec, chunkSize) {
  if (!jsonStr) return;

  const totalLength = jsonStr.length;
  const chunkCount = Math.ceil(totalLength / chunkSize);
  const cacheEntries = {};

  cacheEntries[baseKey + '_META'] = JSON.stringify({
    chunks: chunkCount,
    length: totalLength,
    timestamp: new Date().getTime()
  });

  for (var i = 0; i < chunkCount; i++) {
    var start = i * chunkSize;
    var end = Math.min(start + chunkSize, totalLength);
    cacheEntries[baseKey + '_' + i] = jsonStr.substring(start, end);
  }

  cache.putAll(cacheEntries, ttlSec);
}

function getChunkedCache_(cache, baseKey) {
  const metaRaw = cache.get(baseKey + '_META');
  if (!metaRaw) return null;

  var meta;
  try {
    meta = JSON.parse(metaRaw);
  } catch (e) {
    return null;
  }

  if (!meta || !meta.chunks) return null;

  const chunkKeys = [];
  for (var i = 0; i < meta.chunks; i++) {
    chunkKeys.push(baseKey + '_' + i);
  }

  const retrievedChunks = cache.getAll(chunkKeys);
  var assembledJson = '';

  for (var j = 0; j < meta.chunks; j++) {
    var key = baseKey + '_' + j;
    var part = retrievedChunks[key];
    if (!part) {
      return null;
    }
    assembledJson += part;
  }

  if (meta.length && assembledJson.length !== meta.length) {
    return null;
  }

  return assembledJson;
}

function findSheetFlexible_(ss, targetName) {
  var cleanTarget = String(targetName || '').trim().toUpperCase();
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    if (sheets[i].getName().trim().toUpperCase() === cleanTarget) {
      return sheets[i];
    }
  }
  return null;
}

function readMasterKode_(ss) {
  var sheet = findSheetFlexible_(ss, DASH_CONFIG.MASTER_KODE_SHEET);
  if (!sheet) return [];

  var vals = sheet.getDataRange().getValues();
  if (!vals || vals.length < 2) return [];

  var headers = vals[0].map(function (h) {
    return String(h || '').trim().toUpperCase();
  });

  var idxKode = headers.indexOf('KODE');
  var idxNama = headers.indexOf('NAMA_KATEGORI');
  var idxArus = headers.indexOf('ARUS_KAS');
  var idxKet = headers.indexOf('KETERANGAN_DEFAULT');

  if (idxKode === -1) return [];

  var list = [];
  for (var i = 1; i < vals.length; i++) {
    var row = vals[i];
    var kode = String(row[idxKode] || '').trim().toUpperCase();
    if (!kode) continue;

    list.push({
      k: kode,
      n: idxNama !== -1 ? String(row[idxNama] || '').trim() : '-',
      a: idxArus !== -1 ? String(row[idxArus] || '').trim().toUpperCase() : '',
      d: idxKet !== -1 ? String(row[idxKet] || '').trim() : '-'
    });
  }
  return list;
}

function readSaldoAwal_(ss, tz) {
  var sheet = findSheetFlexible_(ss, DASH_CONFIG.SALDO_AWAL_SHEET);
  if (!sheet) return null;

  var vals = sheet.getDataRange().getValues();
  if (!vals || vals.length < 2) return null;

  var headers = vals[0].map(function (h) {
    return String(h || '').trim().toUpperCase();
  });

  var idxTgl = headers.indexOf('TANGGAL');
  var idxSaldo = headers.indexOf('SALDO');
  if (idxTgl === -1 || idxSaldo === -1) return null;

  for (var i = 1; i < vals.length; i++) {
    var ymd = parseDateToYMD_(vals[i][idxTgl], tz);
    var nominal = parseNumber_(vals[i][idxSaldo]);
    if (ymd) {
      return {
        t: ymd,
        y: parseInt(ymd.split('-')[0], 10),
        v: nominal
      };
    }
  }
  return null;
}

function parseDateToYMD_(val, tz) {
  if (!val) return '';

  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, tz, 'yyyy-MM-dd');
  }

  var str = String(val).trim();
  var isoMatch = str.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  if (isoMatch) {
    return isoMatch[1] + '-' + pad2_(isoMatch[2]) + '-' + pad2_(isoMatch[3]);
  }

  var idMatch = str.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
  if (idMatch) {
    return idMatch[3] + '-' + pad2_(idMatch[2]) + '-' + pad2_(idMatch[1]);
  }

  return '';
}

function parsePeriode_(val, tz) {
  if (!val) return '';

  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, tz, 'yyyy-MM');
  }

  var str = String(val).trim();
  var match = str.match(/^(\d{4})[-\/](\d{1,2})/);
  if (match) {
    return match[1] + '-' + pad2_(match[2]);
  }

  return '';
}

function parseNumber_(val) {
  if (typeof val === 'number') {
    return isNaN(val) ? 0 : Math.round(val * 100) / 100;
  }
  if (!val) return 0;

  var str = String(val).trim().replace(/Rp\.?\s*/gi, '').replace(/\s+/g, '');
  if (!str) return 0;

  if (str.indexOf(',') !== -1 && str.indexOf('.') !== -1) {
    if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      str = str.replace(/,/g, '');
    }
  } else if (str.indexOf(',') !== -1) {
    var parts = str.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      str = parts[0] + '.' + parts[1];
    } else {
      str = str.replace(/,/g, '');
    }
  } else if (str.indexOf('.') !== -1) {
    if (/^\d{1,3}(\.\d{3})+$/.test(str)) {
      str = str.replace(/\./g, '');
    }
  }

  var num = parseFloat(str);
  return isNaN(num) ? 0 : Math.round(num * 100) / 100;
}

function extractRT_(text) {
  if (!text) return '';
  var match = String(text).match(/\bRT[\s\-_]*0*(\d+)\b/i);
  if (!match) return '';
  var num = parseInt(match[1], 10);
  if (isNaN(num)) return '';
  return 'RT' + String(num).padStart(3, '0');
}

function pad2_(n) {
  var num = parseInt(n, 10);
  return (num < 10 ? '0' : '') + num;
}
