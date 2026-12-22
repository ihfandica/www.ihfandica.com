var MONTH_NAMES_FULL_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

function parseNotulenFileMeta_(file, folderName) {
  var rawName = String(file.getName() || '').trim();
  var extMatch = rawName.match(/\.([a-zA-Z0-9]+)$/);
  var ext = extMatch ? extMatch[1].toLowerCase() : '';
  var baseName = rawName.replace(/\.[^/.]+$/, '');

  var year = '';
  var monthNum = 0;
  var titlePart = baseName;

  var prefixMatch = baseName.match(/^(\d{4})[-_](\d{1,2})[-_\s]+(.+)$/);
  if (prefixMatch) {
    year = prefixMatch[1];
    monthNum = parseInt(prefixMatch[2], 10);
    titlePart = prefixMatch[3];
  } else {
    var updated = file.getLastUpdated();
    year = String(updated.getFullYear());
    monthNum = updated.getMonth() + 1;
  }

  if (monthNum < 1 || monthNum > 12) {
    monthNum = 1;
  }

  var cleanTitle = titlePart.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  var monthName = MONTH_NAMES_FULL_ID[monthNum - 1];
  var sortKey = year + '-' + (monthNum < 10 ? '0' + monthNum : String(monthNum));

  return {
    id: file.getId(),
    rawName: rawName,
    title: cleanTitle || baseName,
    year: year,
    month: monthNum,
    monthName: monthName,
    sortKey: sortKey,
    periode: folderName,
    ext: ext,
    sizeBytes: file.getSize(),
    updatedAt: Utilities.formatDate(file.getLastUpdated(), Session.getScriptTimeZone(), 'yyyy-MM-dd')
  };
}

function getNotulenList(token) {
  validateSession_(token);
  var conf = getConfData_();
  var rootFolderId = String(conf.FOLDER_NOTULEN_ID || '').trim();
  if (!rootFolderId) {
    return { success: false, message: 'ID folder notulen belum diatur di sheet Conf.' };
  }

  var items = [];
  var yearsSet = {};
  var periodsSet = {};

  try {
    var rootFolder = DriveApp.getFolderById(rootFolderId);
    var subFolders = rootFolder.getFolders();
    var targetFolders = [];

    while (subFolders.hasNext()) {
      var sf = subFolders.next();
      var sfName = String(sf.getName() || '').trim();
      if (sfName.toLowerCase() === 'lainnya') {
        continue;
      }
      if (sfName.toLowerCase().indexOf('rt - sekretaris') === 0 || sfName.toLowerCase().indexOf('notulen') !== -1) {
        targetFolders.push(sf);
      }
    }

    if (targetFolders.length === 0) {
      targetFolders.push(rootFolder);
    }

    var allowedMimes = [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'application/vnd.google-apps.document',
      'application/pdf'
    ];

    for (var i = 0; i < targetFolders.length; i++) {
      var fld = targetFolders[i];
      var fldName = fld.getName();
      var files = fld.getFiles();
      while (files.hasNext()) {
        var f = files.next();
        var mime = f.getMimeType();
        var fNameLower = f.getName().toLowerCase();
        var isDocxExt = fNameLower.slice(-5) === '.docx' || fNameLower.slice(-4) === '.doc' || fNameLower.slice(-4) === '.pdf';
        if (allowedMimes.indexOf(mime) === -1 && !isDocxExt) {
          continue;
        }
        var meta = parseNotulenFileMeta_(f, fldName);
        yearsSet[meta.year] = true;
        periodsSet[meta.periode] = true;
        items.push(meta);
      }
    }
  } catch (err) {
    return { success: false, message: 'Gagal membaca folder Drive: ' + err.message };
  }

  items.sort(function(a, b) {
    if (a.sortKey !== b.sortKey) {
      return a.sortKey < b.sortKey ? 1 : -1;
    }
    return a.title.localeCompare(b.title);
  });

  var years = Object.keys(yearsSet).sort(function(a, b) {
    return Number(b) - Number(a);
  });
  var periods = Object.keys(periodsSet).sort().reverse();

  return {
    success: true,
    items: items,
    years: years,
    periods: periods
  };
}

function readCachedPdfBase64_(cacheKeyBase) {
  var cache = CacheService.getScriptCache();
  var metaRaw = cache.get(cacheKeyBase + '_META');
  if (!metaRaw) {
    return null;
  }
  try {
    var meta = JSON.parse(metaRaw);
    var keys = [];
    for (var i = 0; i < meta.chunks; i++) {
      keys.push(cacheKeyBase + '_C' + i);
    }
    var partsMap = cache.getAll(keys);
    var combined = '';
    for (var j = 0; j < meta.chunks; j++) {
      var part = partsMap[cacheKeyBase + '_C' + j];
      if (!part) {
        return null;
      }
      combined += part;
    }
    return combined;
  } catch (e) {
    return null;
  }
}

function writeCachedPdfBase64_(cacheKeyBase, base64Str) {
  try {
    var chunkSize = 85000;
    var totalLen = base64Str.length;
    var chunkCount = Math.ceil(totalLen / chunkSize);
    if (chunkCount > 45) {
      return;
    }
    var cache = CacheService.getScriptCache();
    var payload = {};
    for (var i = 0; i < chunkCount; i++) {
      payload[cacheKeyBase + '_C' + i] = base64Str.substring(i * chunkSize, (i + 1) * chunkSize);
    }
    payload[cacheKeyBase + '_META'] = JSON.stringify({ chunks: chunkCount });
    cache.putAll(payload, 21600);
  } catch (e) {}
}

function convertDocxFileToPdfBytes_(file) {
  var fileId = file.getId();
  var tempName = 'TMP_NOTULEN_' + Date.now() + '_' + file.getName();
  var tempId = '';
  try {
    if (typeof Drive === 'undefined' || !Drive.Files) {
      throw new Error('Layanan Drive API belum diaktifkan pada project Apps Script.');
    }
    var copied = null;
    try {
      copied = Drive.Files.copy(
        { name: tempName, mimeType: 'application/vnd.google-apps.document' },
        fileId
      );
    } catch (v3Err) {
      copied = Drive.Files.copy(
        { title: tempName },
        fileId,
        { convert: true }
      );
    }
    tempId = copied && copied.id ? copied.id : '';
    if (!tempId) {
      throw new Error('Gagal membuat dokumen konversi sementara.');
    }
    var tempDocFile = DriveApp.getFileById(tempId);
    var pdfBlob = tempDocFile.getAs(MimeType.PDF);
    return pdfBlob.getBytes();
  } finally {
    if (tempId) {
      try {
        Drive.Files.remove(tempId);
      } catch (e1) {
        try {
          DriveApp.getFileById(tempId).setTrashed(true);
        } catch (e2) {}
      }
    }
  }
}

function getNotulenPdfData(token, fileId) {
  validateSession_(token);
  var cleanId = String(fileId || '').trim();
  if (!cleanId) {
    return { success: false, message: 'ID berkas notulen tidak valid.' };
  }

  try {
    var file = DriveApp.getFileById(cleanId);
    var stamp = String(file.getLastUpdated().getTime());
    var cacheKeyBase = 'RT12_PDF_' + cleanId + '_' + stamp;

    var cachedB64 = readCachedPdfBase64_(cacheKeyBase);
    if (cachedB64) {
      return {
        success: true,
        fileName: file.getName(),
        updatedStamp: stamp,
        base64: cachedB64
      };
    }

    var mime = file.getMimeType();
    var pdfBytes = null;

    if (mime === MimeType.PDF || mime === 'application/pdf') {
      pdfBytes = file.getBlob().getBytes();
    } else if (mime === MimeType.GOOGLE_DOCS || mime === 'application/vnd.google-apps.document') {
      pdfBytes = file.getAs(MimeType.PDF).getBytes();
    } else {
      pdfBytes = convertDocxFileToPdfBytes_(file);
    }

    var base64Str = Utilities.base64Encode(pdfBytes);
    writeCachedPdfBase64_(cacheKeyBase, base64Str);

    return {
      success: true,
      fileName: file.getName(),
      updatedStamp: stamp,
      base64: base64Str
    };
  } catch (err) {
    return { success: false, message: 'Gagal memproses notulen: ' + err.message };
  }
}