function getScopeConfig_(scope) {
  if (scope === 'BEN') {
    return {
      prefix: 'BEN-',
      kasSheet: 'KAS-BEN',
      saldoKey: 'SALDO_AWAL_BEN',
      wajibProp: 'wajibBen',
      modulLabel: 'Bendahara'
    };
  }
  if (scope === 'SOS') {
    return {
      prefix: 'SOS-',
      kasSheet: 'KAS-SOS',
      saldoKey: 'SALDO_AWAL_SOS',
      wajibProp: 'wajibSos',
      modulLabel: 'Sosial'
    };
  }
  return {
    prefix: 'AIR-',
    kasSheet: 'KAS-AIR',
    saldoKey: 'SALDO_AWAL_AIR',
    wajibProp: 'wajibAir',
    modulLabel: 'Koordinator Air'
  };
}

function getLedgerWorkspaceData_(scope, requestedYear) {
  var cfg = getScopeConfig_(scope);
  var matrixPrefix = cfg.prefix;
  var kasSheetName = cfg.kasSheet;
  var conf = getConfData_();
  var usersMap = getUsersMap_();

  var yearsSet = {};
  var existingYears = getAvailableYears_(matrixPrefix);
  for (var i = 0; i < existingYears.length; i++) {
    yearsSet[existingYears[i]] = true;
  }
  var kasRows = parseKasSheetRows_(kasSheetName);
  for (var k = 0; k < kasRows.length; k++) {
    if (kasRows[k].year) {
      yearsSet[kasRows[k].year] = true;
    }
  }
  var currentYearStr = String(new Date().getFullYear());
  if (Object.keys(yearsSet).length === 0) {
    yearsSet[currentYearStr] = true;
  }

  var years = Object.keys(yearsSet).sort(function(a, b) {
    return Number(b) - Number(a);
  });

  var activeYear = String(requestedYear || '').trim();
  if (!activeYear || years.indexOf(activeYear) === -1) {
    activeYear = years.indexOf(currentYearStr) !== -1 ? currentYearStr : years[0];
  }

  var ss = getSpreadsheet_();
  var matrixSheetName = matrixPrefix + activeYear;
  var matrixSheet = ss.getSheetByName(matrixSheetName);
  var sheetExists = Boolean(matrixSheet);

  var matrixByHouse = {};
  if (matrixSheet) {
    var mData = matrixSheet.getDataRange().getValues();
    if (mData.length >= 2) {
      var hMap = buildHeaderMap_(mData[0]);
      var idxNoRumah = hMap['no rumah'];
      var idxNama = hMap['nama'];
      var idxNo = hMap['no'];
      if (idxNoRumah !== undefined) {
        for (var r = 1; r < mData.length; r++) {
          var row = mData[r];
          var rawRumah = String(row[idxNoRumah] || '').trim();
          var upperRumah = rawRumah.toUpperCase();
          if (!rawRumah || upperRumah.indexOf('TOTAL') === 0 || upperRumah === 'JUMLAH') {
            continue;
          }
          var months = [];
          var rowTotal = 0;
          for (var m = 0; m < 12; m++) {
            var cIdx = hMap[MONTH_KEYS_ID[m]];
            var val = cIdx !== undefined ? toNumber_(row[cIdx]) : 0;
            months.push(val);
            rowTotal += val;
          }
          matrixByHouse[upperRumah] = {
            rowIndex: r + 1,
            no: idxNo !== undefined ? row[idxNo] : r,
            nama: idxNama !== undefined ? String(row[idxNama] || '').trim() : '',
            noRumah: rawRumah,
            months: months,
            total: rowTotal
          };
        }
      }
    }
  }

  var orderedKeys = Object.keys(usersMap).sort(function(a, b) {
    return (Number(usersMap[a].no) || 9999) - (Number(usersMap[b].no) || 9999);
  });

  var rows = [];
  var seenKeys = {};
  for (var u = 0; u < orderedKeys.length; u++) {
    var hKey = orderedKeys[u];
    seenKeys[hKey] = true;
    var uObj = usersMap[hKey];
    var mObj = matrixByHouse[hKey];
    var wajib = toNumber_(uObj[cfg.wajibProp]);
    rows.push({
      no: uObj.no,
      nama: uObj.nama,
      noRumah: uObj.noRumah,
      wajib: wajib,
      months: mObj ? mObj.months : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      total: mObj ? mObj.total : 0
    });
  }

  var extraKeys = Object.keys(matrixByHouse);
  for (var e = 0; e < extraKeys.length; e++) {
    var exKey = extraKeys[e];
    if (!seenKeys[exKey]) {
      var exObj = matrixByHouse[exKey];
      rows.push({
        no: exObj.no,
        nama: exObj.nama || ('Rumah ' + exObj.noRumah),
        noRumah: exObj.noRumah,
        wajib: 0,
        months: exObj.months,
        total: exObj.total
      });
    }
  }

  var totalAllIuran = 0;
  for (var yIdx = 0; yIdx < existingYears.length; yIdx++) {
    var yrSummary = readMatrixYearSummary_(matrixPrefix + existingYears[yIdx], '');
    for (var mIdx = 0; mIdx < 12; mIdx++) {
      totalAllIuran += yrSummary.monthTotals[mIdx];
    }
  }

  var totalKasInAll = 0;
  var totalKasOutAll = 0;
  var kasEntries = [];
  var kasSheet = ss.getSheetByName(kasSheetName);
  if (kasSheet && kasSheet.getLastRow() >= 2) {
    var kData = kasSheet.getRange(2, 1, kasSheet.getLastRow() - 1, Math.max(kasSheet.getLastColumn(), 8)).getValues();
    for (var ki = 0; ki < kData.length; ki++) {
      var kr = kData[ki];
      var kId = String(kr[0] || '').trim();
      var kTgl = formatSheetDate_(kr[1]);
      var kJenisRaw = String(kr[2] || '').trim();
      var kKat = String(kr[3] || '').trim() || 'Lainnya';
      var kKet = String(kr[4] || '').trim();
      var kNom = toNumber_(kr[5]);
      var kOleh = String(kr[6] || '').trim();
      var kUpd = formatSheetDateTime_(kr[7]);
      if (!kId && !kTgl && kNom === 0) {
        continue;
      }
      var isOut = kJenisRaw.toLowerCase().indexOf('keluar') !== -1;
      if (isOut) {
        totalKasOutAll += kNom;
      } else {
        totalKasInAll += kNom;
      }
      kasEntries.push({
        id: kId || ('ROW-' + (ki + 2)),
        tanggal: kTgl,
        year: kTgl.length >= 4 ? kTgl.substring(0, 4) : '',
        jenis: isOut ? 'Pengeluaran' : 'Pemasukan',
        isOut: isOut,
        kategori: kKat,
        keterangan: kKet,
        nominal: kNom,
        dicatatOleh: kOleh,
        diperbarui: kUpd
      });
    }
  }

  kasEntries.sort(function(a, b) {
    if (a.tanggal !== b.tanggal) {
      return a.tanggal < b.tanggal ? 1 : -1;
    }
    return a.id < b.id ? 1 : -1;
  });

  var saldoAwal = toNumber_(conf[cfg.saldoKey]);
  var saldoAktif = saldoAwal + totalAllIuran + totalKasInAll - totalKasOutAll;

  return {
    success: true,
    scope: scope,
    years: years,
    activeYear: activeYear,
    sheetExists: sheetExists,
    saldoAktif: saldoAktif,
    rows: rows,
    kasEntries: kasEntries
  };
}

function saveMatrixCellData_(user, scope, year, noRumah, monthIndex, nominal) {
  var cfg = getScopeConfig_(scope);
  var mIdx = Number(monthIndex);
  if (isNaN(mIdx) || mIdx < 0 || mIdx > 11) {
    return { success: false, message: 'Indeks bulan tidak valid.' };
  }
  var cleanYear = String(year || '').trim();
  if (!/^\d{4}$/.test(cleanYear)) {
    return { success: false, message: 'Tahun tidak valid.' };
  }
  var cleanRumah = String(noRumah || '').trim();
  if (!cleanRumah) {
    return { success: false, message: 'Nomor rumah tidak valid.' };
  }
  var amount = Math.max(0, toNumber_(nominal));
  var sheetName = cfg.prefix + cleanYear;

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      return { success: false, message: 'Sheet ' + sheetName + ' belum dibuat.' };
    }
    var data = sheet.getDataRange().getValues();
    var hMap = buildHeaderMap_(data[0]);
    var idxNoRumah = hMap['no rumah'];
    var idxMonth = hMap[MONTH_KEYS_ID[mIdx]];
    if (idxNoRumah === undefined || idxMonth === undefined) {
      return { success: false, message: 'Struktur kolom pada ' + sheetName + ' tidak sesuai.' };
    }

    var targetRow = -1;
    var totalRowIndex = -1;
    for (var i = 1; i < data.length; i++) {
      var valRumah = String(data[i][idxNoRumah] || '').trim().toUpperCase();
      if (valRumah.indexOf('TOTAL') === 0 || valRumah === 'JUMLAH') {
        totalRowIndex = i + 1;
      } else if (valRumah === cleanRumah.toUpperCase()) {
        targetRow = i + 1;
        break;
      }
    }

    if (targetRow === -1) {
      var usersMap = getUsersMap_();
      var uInfo = usersMap[cleanRumah.toUpperCase()];
      var insertAt = totalRowIndex > 1 ? totalRowIndex : sheet.getLastRow() + 1;
      if (totalRowIndex > 1) {
        sheet.insertRowBefore(totalRowIndex);
      }
      var newRow = new Array(Math.max(data[0].length, 16)).fill('');
      if (hMap['no'] !== undefined) newRow[hMap['no']] = uInfo ? uInfo.no : insertAt - 1;
      if (hMap['nama'] !== undefined) newRow[hMap['nama']] = uInfo ? uInfo.nama : ('Rumah ' + cleanRumah);
      newRow[idxNoRumah] = uInfo ? uInfo.noRumah : cleanRumah;
      newRow[idxMonth] = amount;
      sheet.getRange(insertAt, 1, 1, newRow.length).setValues([newRow]);
      if (hMap['total'] !== undefined) {
        sheet.getRange(insertAt, hMap['total'] + 1).setFormula('=SUM(D' + insertAt + ':O' + insertAt + ')');
      }
    } else {
      sheet.getRange(targetRow, idxMonth + 1).setValue(amount);
    }

    appendActivityLog_(
      user,
      cfg.modulLabel,
      'Update Iuran',
      'Rumah ' + cleanRumah + ' (' + MONTH_LABELS_ID[mIdx] + ' ' + cleanYear + ') -> Rp ' + amount
    );
    var newVer = bumpDataVersion_();
    return { success: true, message: 'Iuran berhasil disimpan.', version: newVer };
  } finally {
    lock.releaseLock();
  }
}

function saveKasTransactionData_(user, scope, payload) {
  var cfg = getScopeConfig_(scope);
  var sheetName = cfg.kasSheet;
  var tgl = formatSheetDate_(payload.tanggal);
  var jenis = String(payload.jenis || '').trim().toLowerCase().indexOf('keluar') !== -1 ? 'Pengeluaran' : 'Pemasukan';
  var kategori = String(payload.kategori || '').trim() || 'Lainnya';
  var keterangan = String(payload.keterangan || '').trim();
  var nominal = Math.max(0, toNumber_(payload.nominal));
  var editId = String(payload.id || '').trim();

  if (!tgl || nominal <= 0) {
    return { success: false, message: 'Tanggal dan nominal lebih dari 0 wajib diisi.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
      sheet.appendRow(['ID', 'Tanggal (YYYY-MM-DD)', 'Jenis (Pemasukan/Pengeluaran)', 'Kategori', 'Keterangan', 'Nominal', 'Dicatat Oleh', 'Diperbarui']);
    }
    var nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
    var actor = user.nama + ' (' + user.noRumah + ')';

    if (editId) {
      var lastRow = sheet.getLastRow();
      if (lastRow >= 2) {
        var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
        for (var i = 0; i < ids.length; i++) {
          if (String(ids[i][0] || '').trim() === editId) {
            var rIdx = i + 2;
            var cellTgl = sheet.getRange(rIdx, 2);
            cellTgl.setNumberFormat('@');
            cellTgl.setValue(tgl);
            sheet.getRange(rIdx, 3, 1, 6).setValues([[jenis, kategori, keterangan, nominal, actor, nowStr]]);
            appendActivityLog_(user, cfg.modulLabel, 'Edit Kas', jenis + ' ' + kategori + ' Rp ' + nominal + ' (' + keterangan + ')');
            var verUpd = bumpDataVersion_();
            return { success: true, message: 'Transaksi kas diperbarui.', version: verUpd };
          }
        }
      }
      return { success: false, message: 'Data transaksi tidak ditemukan.' };
    }

    var newId = generateRowId_(scope);
    var appendRowIdx = sheet.getLastRow() + 1;
    sheet.getRange(appendRowIdx, 1).setValue(newId);
    var newTglCell = sheet.getRange(appendRowIdx, 2);
    newTglCell.setNumberFormat('@');
    newTglCell.setValue(tgl);
    sheet.getRange(appendRowIdx, 3, 1, 6).setValues([[jenis, kategori, keterangan, nominal, actor, nowStr]]);

    appendActivityLog_(user, cfg.modulLabel, 'Tambah Kas', jenis + ' ' + kategori + ' Rp ' + nominal + ' (' + keterangan + ')');
    var verNew = bumpDataVersion_();
    return { success: true, message: 'Transaksi kas ditambahkan.', version: verNew };
  } finally {
    lock.releaseLock();
  }
}

function deleteKasTransactionData_(user, scope, txId) {
  var cfg = getScopeConfig_(scope);
  var cleanId = String(txId || '').trim();
  if (!cleanId) {
    return { success: false, message: 'ID transaksi tidak valid.' };
  }
  var sheetName = cfg.kasSheet;

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet || sheet.getLastRow() < 2) {
      return { success: false, message: 'Data kas kosong.' };
    }
    var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, 6).getValues();
    for (var i = 0; i < values.length; i++) {
      if (String(values[i][0] || '').trim() === cleanId) {
        var detail = values[i][2] + ' ' + values[i][3] + ' Rp ' + values[i][5];
        sheet.deleteRow(i + 2);
        appendActivityLog_(user, cfg.modulLabel, 'Hapus Kas', detail);
        var ver = bumpDataVersion_();
        return { success: true, message: 'Transaksi berhasil dihapus.', version: ver };
      }
    }
    return { success: false, message: 'Transaksi tidak ditemukan.' };
  } finally {
    lock.releaseLock();
  }
}

function createYearMatrixData_(user, scope, newYear) {
  var cfg = getScopeConfig_(scope);
  var yr = String(newYear || '').trim();
  if (!/^\d{4}$/.test(yr)) {
    return { success: false, message: 'Format tahun harus 4 digit angka.' };
  }
  var sheetName = cfg.prefix + yr;

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = getSpreadsheet_();
    if (ss.getSheetByName(sheetName)) {
      return { success: false, message: 'Sheet ' + sheetName + ' sudah tersedia.' };
    }
    var usersMap = getUsersMap_();
    var keys = Object.keys(usersMap).sort(function(a, b) {
      return (Number(usersMap[a].no) || 9999) - (Number(usersMap[b].no) || 9999);
    });

    var sheet = ss.insertSheet(sheetName);
    var headers = ['No', 'Nama', 'No Rumah', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des', 'Total'];
    sheet.getRange(1, 1, 1, 16).setValues([headers]).setFontWeight('bold');

    if (keys.length > 0) {
      var rows = [];
      for (var i = 0; i < keys.length; i++) {
        var u = usersMap[keys[i]];
        var rNum = i + 2;
        rows.push([
          u.no,
          u.nama,
          u.noRumah,
          '', '', '', '', '', '', '', '', '', '', '', '',
          '=SUM(D' + rNum + ':O' + rNum + ')'
        ]);
      }
      sheet.getRange(2, 1, rows.length, 16).setValues(rows);
      var totRow = rows.length + 2;
      var totArr = ['', '', 'TOTAL BULAN'];
      for (var c = 4; c <= 16; c++) {
        var colLetter = String.fromCharCode(64 + c);
        totArr.push('=SUM(' + colLetter + '2:' + colLetter + (totRow - 1) + ')');
      }
      sheet.getRange(totRow, 1, 1, 16).setValues([totArr]).setFontWeight('bold');
    }

    appendActivityLog_(user, cfg.modulLabel, 'Buat Sheet Tahun', 'Membuat ' + sheetName);
    var ver = bumpDataVersion_();
    return { success: true, message: 'Sheet ' + sheetName + ' berhasil dibuat.', version: ver };
  } finally {
    lock.releaseLock();
  }
}

function getBendWorkspace(token, year) {
  requireRole_(token, ['bendahara']);
  return getLedgerWorkspaceData_('BEN', year);
}

function saveBendMatrixCell(token, year, noRumah, monthIndex, nominal) {
  var user = requireRole_(token, ['bendahara']);
  return saveMatrixCellData_(user, 'BEN', year, noRumah, monthIndex, nominal);
}

function saveBendKasEntry(token, payload) {
  var user = requireRole_(token, ['bendahara']);
  return saveKasTransactionData_(user, 'BEN', payload);
}

function deleteBendKasEntry(token, txId) {
  var user = requireRole_(token, ['bendahara']);
  return deleteKasTransactionData_(user, 'BEN', txId);
}

function createBendYearSheet(token, newYear) {
  var user = requireRole_(token, ['bendahara']);
  return createYearMatrixData_(user, 'BEN', newYear);
}