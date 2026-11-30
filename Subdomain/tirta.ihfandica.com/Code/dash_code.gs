const DASH_CONFIG = {
  SHEET_NAME: 'DB_TRANSAKSI',
  APP_TITLE: 'Dashboard Laporan Keuangan',
  CACHE_KEY: 'DASH_KEUANGAN_PAYLOAD_V1',
  CACHE_TTL_SEC: 300,
  MAX_CACHE_BYTES: 95000,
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
      const cached = cache.get(DASH_CONFIG.CACHE_KEY);
      if (cached) {
        return JSON.parse(cached);
      }
    } catch (err) {
    }
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(DASH_CONFIG.SHEET_NAME);
  if (!sheet) {
    throw new Error('Sheet "' + DASH_CONFIG.SHEET_NAME + '" tidak ditemukan pada Spreadsheet.');
  }

  const rawValues = sheet.getDataRange().getValues();
  if (!rawValues || rawValues.length < 2) {
    return {
      meta: {
        title: DASH_CONFIG.APP_TITLE,
        generatedAt: Utilities.formatDate(new Date(), DASH_CONFIG.TIMEZONE, 'dd MMM yyyy, HH:mm') + ' WIB',
        totalRecords: 0,
        years: []
      },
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
      throw new Error('Kolom wajib "' + required[r].toUpperCase() + '" tidak ditemukan pada header.');
    }
  }

  const tz = DASH_CONFIG.TIMEZONE;
  const records = [];
  const yearSet = {};

  for (var i = 1; i < rawValues.length; i++) {
    var row = rawValues[i];
    var ymd = parseDateToYMD_(row[colIdx.tanggal], tz);
    var masuk = parseNumber_(row[colIdx.masuk]);
    var keluar = parseNumber_(row[colIdx.keluar]);

    if (!ymd && masuk === 0 && keluar === 0) {
      continue;
    }
    if (!ymd) {
      continue;
    }

    var parts = ymd.split('-');
    var tahun = parseInt(parts[0], 10);
    var bulan = parseInt(parts[1], 10);
    if (isNaN(tahun) || isNaN(bulan)) {
      continue;
    }

    var kode = String(row[colIdx.kode] || '').trim().toUpperCase() || 'LAINNYA';
    var keterangan = String(row[colIdx.keterangan] || '').trim() || '-';
    var periode = colIdx.periode !== -1 ? parsePeriode_(row[colIdx.periode], tz) : '';
    var rt = extractRT_(keterangan);

    yearSet[tahun] = true;

    if (periode) {
      var pYear = parseInt(periode.split('-')[0], 10);
      if (!isNaN(pYear)) {
        yearSet[pYear] = true;
      }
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
    records: records
  };

  try {
    const serialized = JSON.stringify(payload);
    if (serialized.length < DASH_CONFIG.MAX_CACHE_BYTES) {
      cache.put(DASH_CONFIG.CACHE_KEY, serialized, DASH_CONFIG.CACHE_TTL_SEC);
    }
  } catch (err) {
  }

  return payload;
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