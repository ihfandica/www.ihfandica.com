function colIndexToLetter_(idx) {
  var temp = idx + 1;
  var letter = '';
  while (temp > 0) {
    var rem = (temp - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    temp = Math.floor((temp - rem - 1) / 26);
  }
  return letter;
}

function findConfKeyRowMap_(sheet) {
  var map = {};
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return map;
  }
  var keys = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < keys.length; i++) {
    var k = String(keys[i][0] || '').trim().toUpperCase();
    if (k) {
      map[k] = i + 2;
    }
  }
  return map;
}

function buildDataRowFormulas_(rowNum, hMap, confRowMap) {
  var rKas = confRowMap['TARIF_KAS_RT'] || 8;
  var rMeja = confRowMap['TARIF_MEJA'] || 9;
  var rArisan = confRowMap['TARIF_ARISAN'] || 10;
  var rKeamanan = confRowMap['TARIF_KEAMANAN'] || 11;
  var rSosial = confRowMap['TARIF_SOSIAL'] || 12;
  var rTam1 = confRowMap['TARIF_TAMBAHAN_1'] || 13;
  var rTam2 = confRowMap['TARIF_TAMBAHAN_2'] || 14;
  var rTam3 = confRowMap['TARIF_TAMBAHAN_3'] || 15;
  var rAir1 = confRowMap['TARIF_AIR_1'] || 17;
  var rAir2 = confRowMap['TARIF_AIR_2'] || 18;
  var rAirTam = confRowMap['TARIF_AIR_TAMBAHAN'] || 19;

  var cKas = hMap['ikut kas rt'] !== undefined ? colIndexToLetter_(hMap['ikut kas rt']) : '';
  var cMeja = hMap['ikut meja'] !== undefined ? colIndexToLetter_(hMap['ikut meja']) : '';
  var cArisan = hMap['ikut arisan'] !== undefined ? colIndexToLetter_(hMap['ikut arisan']) : '';
  var cKeamanan = hMap['ikut keamanan'] !== undefined ? colIndexToLetter_(hMap['ikut keamanan']) : '';
  var cSosial = hMap['ikut sosial'] !== undefined ? colIndexToLetter_(hMap['ikut sosial']) : '';
  var cTam1 = hMap['ikut tambahan 1'] !== undefined ? colIndexToLetter_(hMap['ikut tambahan 1']) : '';
  var cTam2 = hMap['ikut tambahan 2'] !== undefined ? colIndexToLetter_(hMap['ikut tambahan 2']) : '';
  var cTam3 = hMap['ikut tambahan 3'] !== undefined ? colIndexToLetter_(hMap['ikut tambahan 3']) : '';
  var cAir1 = hMap['ikut air 1'] !== undefined ? colIndexToLetter_(hMap['ikut air 1']) : '';
  var cAir2 = hMap['ikut air 2'] !== undefined ? colIndexToLetter_(hMap['ikut air 2']) : '';
  var cAirTam = hMap['ikut air tambahan'] !== undefined ? colIndexToLetter_(hMap['ikut air tambahan']) : '';

  var benParts = [];
  if (cKas) benParts.push('IF(' + cKas + rowNum + '="YA";Conf!$B$' + rKas + ';0)');
  if (cMeja) benParts.push('IF(' + cMeja + rowNum + '="YA";Conf!$B$' + rMeja + ';0)');
  if (cArisan) benParts.push('IF(' + cArisan + rowNum + '="YA";Conf!$B$' + rArisan + ';0)');
  if (cKeamanan) benParts.push('IF(' + cKeamanan + rowNum + '="YA";Conf!$B$' + rKeamanan + ';0)');
  if (cTam1) benParts.push('IF(AND(' + cTam1 + rowNum + '="YA";Conf!$D$' + rTam1 + '="BEN");Conf!$B$' + rTam1 + ';0)');
  if (cTam2) benParts.push('IF(AND(' + cTam2 + rowNum + '="YA";Conf!$D$' + rTam2 + '="BEN");Conf!$B$' + rTam2 + ';0)');
  if (cTam3) benParts.push('IF(AND(' + cTam3 + rowNum + '="YA";Conf!$D$' + rTam3 + '="BEN");Conf!$B$' + rTam3 + ';0)');

  var sosParts = [];
  if (cSosial) sosParts.push('IF(' + cSosial + rowNum + '="YA";Conf!$B$' + rSosial + ';0)');
  if (cTam1) sosParts.push('IF(AND(' + cTam1 + rowNum + '="YA";Conf!$D$' + rTam1 + '="SOS");Conf!$B$' + rTam1 + ';0)');
  if (cTam2) sosParts.push('IF(AND(' + cTam2 + rowNum + '="YA";Conf!$D$' + rTam2 + '="SOS");Conf!$B$' + rTam2 + ';0)');
  if (cTam3) sosParts.push('IF(AND(' + cTam3 + rowNum + '="YA";Conf!$D$' + rTam3 + '="SOS");Conf!$B$' + rTam3 + ';0)');

  var airParts = [];
  if (cAir1) airParts.push('IF(' + cAir1 + rowNum + '="YA";Conf!$B$' + rAir1 + ';0)');
  if (cAir2) airParts.push('IF(' + cAir2 + rowNum + '="YA";Conf!$B$' + rAir2 + ';0)');
  if (cAirTam) airParts.push('IF(' + cAirTam + rowNum + '="YA";Conf!$B$' + rAirTam + ';0)');
  if (cTam1) airParts.push('IF(AND(' + cTam1 + rowNum + '="YA";Conf!$D$' + rTam1 + '="AIR");Conf!$B$' + rTam1 + ';0)');
  if (cTam2) airParts.push('IF(AND(' + cTam2 + rowNum + '="YA";Conf!$D$' + rTam2 + '="AIR");Conf!$B$' + rTam2 + ';0)');
  if (cTam3) airParts.push('IF(AND(' + cTam3 + rowNum + '="YA";Conf!$D$' + rTam3 + '="AIR");Conf!$B$' + rTam3 + ';0)');

  return {
    fBen: '=' + (benParts.length > 0 ? benParts.join('+') : '0'),
    fSos: '=' + (sosParts.length > 0 ? sosParts.join('+') : '0'),
    fAir: '=' + (airParts.length > 0 ? airParts.join('+') : '0')
  };
}

function getAdminDashboardData(token) {
  requireRole_(token, ['admin']);
  var ss = getSpreadsheet_();
  var conf = getConfData_();
  var tariffList = buildTariffList_(conf);

  var residents = [];
  var dataSheet = ss.getSheetByName('Data');
  if (dataSheet && dataSheet.getLastRow() >= 2) {
    var values = dataSheet.getDataRange().getValues();
    var hMap = buildHeaderMap_(values[0]);
    var idxNo = hMap['no'];
    var idxNama = hMap['nama'];
    var idxTelp = hMap['telepon'];
    var idxRumah = hMap['no rumah'];
    var idxSandi = hMap['sandi'];
    var idxAkses = hMap['akses'];
    var idxBend = hMap['bendahara'];
    var idxSos = hMap['sosial'];
    var idxAir = hMap['air'];

    for (var i = 1; i < values.length; i++) {
      var row = values[i];
      var noRumah = idxRumah !== undefined ? String(row[idxRumah] || '').trim() : '';
      if (!noRumah) {
        continue;
      }
      var sandiStr = idxSandi !== undefined ? String(row[idxSandi] || '').trim() : '';
      var isHashed = sandiStr.indexOf('$') !== -1;
      var aksesVal = idxAkses !== undefined ? String(row[idxAkses] || '').trim().toLowerCase() : '';
      var bendVal = idxBend !== undefined ? String(row[idxBend] || '').trim().toUpperCase() : '';
      var sosVal = idxSos !== undefined ? String(row[idxSos] || '').trim().toUpperCase() : '';
      var airVal = idxAir !== undefined ? String(row[idxAir] || '').trim().toUpperCase() : '';
      var dues = calculateUserDuesProfile_(row, hMap, tariffList);

      residents.push({
        rowIndex: i + 1,
        no: idxNo !== undefined ? row[idxNo] : i,
        nama: idxNama !== undefined ? String(row[idxNama] || '').trim() : '',
        telepon: idxTelp !== undefined ? String(row[idxTelp] || '').trim() : '',
        noRumah: noRumah,
        isHashed: isHashed,
        isAdmin: aksesVal === 'admin',
        isBendahara: bendVal === 'YA' || bendVal === 'BENDAHARA',
        isSosial: sosVal === 'YA' || sosVal === 'SOSIAL',
        isAir: airVal === 'YA' || airVal === 'AIR',
        flags: dues.flags,
        wajibBen: dues.wajibBen,
        wajibSos: dues.wajibSos,
        wajibAir: dues.wajibAir
      });
    }
  }

  var logs = [];
  var logSheet = ss.getSheetByName('Log_Aktivitas');
  if (logSheet && logSheet.getLastRow() >= 2) {
    var lastLogRow = logSheet.getLastRow();
    var startRow = Math.max(2, lastLogRow - 149);
    var numRows = lastLogRow - startRow + 1;
    var logValues = logSheet.getRange(startRow, 1, numRows, 8).getValues();
    for (var j = logValues.length - 1; j >= 0; j--) {
      var lr = logValues[j];
      logs.push({
        id: String(lr[0] || '').trim(),
        waktu: formatSheetDateTime_(lr[1]),
        noRumah: String(lr[2] || '').trim(),
        nama: String(lr[3] || '').trim(),
        peran: String(lr[4] || '').trim(),
        modul: String(lr[5] || '').trim(),
        aksi: String(lr[6] || '').trim(),
        detail: String(lr[7] || '').trim()
      });
    }
  }

  return {
    success: true,
    residents: residents,
    conf: conf,
    tariffList: tariffList,
    logs: logs
  };
}

function saveResidentData(token, payload) {
  var adminUser = requireRole_(token, ['admin']);
  var editRowIndex = Number(payload.rowIndex) || 0;
  var noRumah = String(payload.noRumah || '').trim();
  var nama = String(payload.nama || '').trim();
  var telepon = String(payload.telepon || '').trim();
  var noUrut = payload.no !== '' && payload.no !== null && payload.no !== undefined ? payload.no : '';
  var newSandi = String(payload.sandi || '').trim();

  if (!noRumah || !nama) {
    return { success: false, message: 'Nomor rumah dan nama warga wajib diisi.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName('Data');
    if (!sheet) {
      return { success: false, message: 'Sheet Data tidak ditemukan.' };
    }
    var confSheet = ss.getSheetByName('Conf');
    var confRowMap = confSheet ? findConfKeyRowMap_(confSheet) : {};

    var values = sheet.getDataRange().getValues();
    var hMap = buildHeaderMap_(values[0]);
    var idxNoRumah = hMap['no rumah'];
    if (idxNoRumah === undefined) {
      return { success: false, message: 'Kolom No Rumah tidak ditemukan di sheet Data.' };
    }

    for (var i = 1; i < values.length; i++) {
      var rNumCheck = i + 1;
      if (editRowIndex > 0 && rNumCheck === editRowIndex) {
        continue;
      }
      var existingRumah = String(values[i][idxNoRumah] || '').trim().toUpperCase();
      if (existingRumah === noRumah.toUpperCase()) {
        return { success: false, message: 'Nomor rumah ' + noRumah + ' sudah terdaftar pada baris ' + rNumCheck + '.' };
      }
    }

    var flags = payload.flags || {};
    var targetRow = editRowIndex > 1 ? editRowIndex : (sheet.getLastRow() + 1);
    var rowArray = editRowIndex > 1
      ? values[editRowIndex - 1].slice()
      : new Array(values[0].length).fill('');

    while (rowArray.length < values[0].length) {
      rowArray.push('');
    }

    if (hMap['no'] !== undefined) {
      rowArray[hMap['no']] = noUrut !== '' ? noUrut : (targetRow - 1);
    }
    if (hMap['nama'] !== undefined) rowArray[hMap['nama']] = nama;
    if (hMap['telepon'] !== undefined) rowArray[hMap['telepon']] = telepon;
    rowArray[idxNoRumah] = noRumah;

    if (hMap['sandi'] !== undefined) {
      if (editRowIndex <= 1) {
        rowArray[hMap['sandi']] = hashPasswordWithSalt_(newSandi || '123');
      } else if (newSandi) {
        rowArray[hMap['sandi']] = hashPasswordWithSalt_(newSandi);
      }
    }

    if (hMap['akses'] !== undefined) rowArray[hMap['akses']] = payload.isAdmin ? 'Admin' : '';
    if (hMap['bendahara'] !== undefined) rowArray[hMap['bendahara']] = payload.isBendahara ? 'Ya' : '';
    if (hMap['sosial'] !== undefined) rowArray[hMap['sosial']] = payload.isSosial ? 'Ya' : '';
    if (hMap['air'] !== undefined) rowArray[hMap['air']] = payload.isAir ? 'Ya' : '';

    var flagMapCols = {
      'ikut kas rt': 'kas_rt',
      'ikut meja': 'meja',
      'ikut arisan': 'arisan',
      'ikut keamanan': 'keamanan',
      'ikut sosial': 'sosial',
      'ikut air 1': 'air_1',
      'ikut air 2': 'air_2',
      'ikut air tambahan': 'air_tambahan',
      'ikut tambahan 1': 'tambahan_1',
      'ikut tambahan 2': 'tambahan_2',
      'ikut tambahan 3': 'tambahan_3'
    };

    var colKeys = Object.keys(flagMapCols);
    for (var c = 0; c < colKeys.length; c++) {
      var colName = colKeys[c];
      var fKey = flagMapCols[colName];
      if (hMap[colName] !== undefined) {
        rowArray[hMap[colName]] = flags[fKey] ? 'Ya' : '';
      }
    }

    sheet.getRange(targetRow, 1, 1, rowArray.length).setValues([rowArray]);

    var formulas = buildDataRowFormulas_(targetRow, hMap, confRowMap);
    if (hMap['wajib ben'] !== undefined) {
      sheet.getRange(targetRow, hMap['wajib ben'] + 1).setFormula(formulas.fBen);
    }
    if (hMap['wajib sos'] !== undefined) {
      sheet.getRange(targetRow, hMap['wajib sos'] + 1).setFormula(formulas.fSos);
    }
    if (hMap['wajib air'] !== undefined) {
      sheet.getRange(targetRow, hMap['wajib air'] + 1).setFormula(formulas.fAir);
    }

    var aksiLabel = editRowIndex > 1 ? 'Edit Warga' : 'Tambah Warga';
    appendActivityLog_(adminUser, 'Admin', aksiLabel, 'Rumah ' + noRumah + ' — ' + nama);
    var newVer = bumpDataVersion_();
    return { success: true, message: 'Data warga berhasil disimpan.', version: newVer };
  } finally {
    lock.releaseLock();
  }
}

function deleteResidentData(token, rowIndex, noRumah) {
  var adminUser = requireRole_(token, ['admin']);
  var targetRow = Number(rowIndex) || 0;
  var cleanRumah = String(noRumah || '').trim();
  if (targetRow < 2 || !cleanRumah) {
    return { success: false, message: 'Parameter warga tidak valid.' };
  }
  if (cleanRumah.toUpperCase() === adminUser.noRumah.toUpperCase()) {
    return { success: false, message: 'Anda tidak dapat menghapus akun Admin yang sedang aktif digunakan.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName('Data');
    if (!sheet || targetRow > sheet.getLastRow()) {
      return { success: false, message: 'Baris data warga tidak ditemukan.' };
    }
    var values = sheet.getDataRange().getValues();
    var hMap = buildHeaderMap_(values[0]);
    var idxNoRumah = hMap['no rumah'];
    var actualRumah = String(values[targetRow - 1][idxNoRumah] || '').trim();
    if (actualRumah.toUpperCase() !== cleanRumah.toUpperCase()) {
      return { success: false, message: 'Data baris telah berubah. Silakan muat ulang halaman.' };
    }
    var namaWarga = hMap['nama'] !== undefined ? String(values[targetRow - 1][hMap['nama']] || '').trim() : '';
    sheet.deleteRow(targetRow);
    appendActivityLog_(adminUser, 'Admin', 'Hapus Warga', 'Rumah ' + cleanRumah + ' — ' + namaWarga);
    var newVer = bumpDataVersion_();
    return { success: true, message: 'Data warga berhasil dihapus.', version: newVer };
  } finally {
    lock.releaseLock();
  }
}

function migrateAllPlainPasswords(token) {
  var adminUser = requireRole_(token, ['admin']);
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName('Data');
    if (!sheet || sheet.getLastRow() < 2) {
      return { success: false, message: 'Sheet Data masih kosong.' };
    }
    var values = sheet.getDataRange().getValues();
    var hMap = buildHeaderMap_(values[0]);
    var idxSandi = hMap['sandi'];
    if (idxSandi === undefined) {
      return { success: false, message: 'Kolom Sandi tidak ditemukan.' };
    }
    var count = 0;
    for (var i = 1; i < values.length; i++) {
      var rawPass = String(values[i][idxSandi] || '').trim();
      if (rawPass && rawPass.indexOf('$') === -1) {
        var hashed = hashPasswordWithSalt_(rawPass);
        sheet.getRange(i + 1, idxSandi + 1).setValue(hashed);
        count++;
      }
    }
    if (count > 0) {
      appendActivityLog_(adminUser, 'Admin', 'Enkripsi Sandi Massal', count + ' akun warga dienkripsi SHA-256 + Salt');
      bumpDataVersion_();
    }
    return {
      success: true,
      count: count,
      message: count > 0 ? (count + ' sandi warga berhasil dienkripsi dengan SHA-256 + Salt.') : 'Seluruh sandi warga sudah terenkripsi.'
    };
  } finally {
    lock.releaseLock();
  }
}

function saveAdminConfSettings(token, payload) {
  var adminUser = requireRole_(token, ['admin']);
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName('Conf');
    if (!sheet) {
      return { success: false, message: 'Sheet Conf tidak ditemukan.' };
    }
    var rowMap = findConfKeyRowMap_(sheet);
    var updates = [
      { key: 'NAMA_RT', val: String(payload.NAMA_RT || 'RT 12').trim(), ket: 'Nama paguyuban / RT', pos: '' },
      { key: 'LOGO_URL', val: String(payload.LOGO_URL || DEFAULT_LOGO_URL).trim(), ket: 'URL logo raw GitHub', pos: '' },
      { key: 'FOLDER_NOTULEN_ID', val: String(payload.FOLDER_NOTULEN_ID || '').trim(), ket: 'ID folder induk Perumahan', pos: '' },
      { key: 'SALDO_AWAL_BEN', val: toNumber_(payload.SALDO_AWAL_BEN), ket: 'Saldo awal kas Bendahara', pos: '' },
      { key: 'SALDO_AWAL_SOS', val: toNumber_(payload.SALDO_AWAL_SOS), ket: 'Saldo awal kas Sosial', pos: '' },
      { key: 'SALDO_AWAL_AIR', val: toNumber_(payload.SALDO_AWAL_AIR), ket: 'Saldo awal kas Air', pos: '' },
      { key: 'TARIF_KAS_RT', val: toNumber_(payload.TARIF_KAS_RT), ket: 'Tarif bulanan Kas RT', pos: 'BEN' },
      { key: 'TARIF_MEJA', val: toNumber_(payload.TARIF_MEJA), ket: 'Tarif bulanan Uang Meja', pos: 'BEN' },
      { key: 'TARIF_ARISAN', val: toNumber_(payload.TARIF_ARISAN), ket: 'Tarif bulanan Uang Arisan', pos: 'BEN' },
      { key: 'TARIF_KEAMANAN', val: toNumber_(payload.TARIF_KEAMANAN), ket: 'Tarif bulanan Keamanan', pos: 'BEN' },
      { key: 'TARIF_SOSIAL', val: toNumber_(payload.TARIF_SOSIAL), ket: 'Tarif bulanan Sosial', pos: 'SOS' },
      { key: 'TARIF_AIR_1', val: toNumber_(payload.TARIF_AIR_1), ket: 'Tarif bulanan Air Kategori 1', pos: 'AIR' },
      { key: 'TARIF_AIR_2', val: toNumber_(payload.TARIF_AIR_2), ket: 'Tarif bulanan Air Kategori 2', pos: 'AIR' },
      {
        key: 'TARIF_AIR_TAMBAHAN',
        val: toNumber_(payload.TARIF_AIR_TAMBAHAN),
        ket: String(payload.LABEL_AIR_TAMBAHAN || 'Cadangan Air').trim(),
        pos: 'AIR'
      },
      {
        key: 'TARIF_TAMBAHAN_1',
        val: toNumber_(payload.TARIF_TAMBAHAN_1),
        ket: String(payload.LABEL_TAMBAHAN_1 || 'Cadangan 1').trim(),
        pos: String(payload.POS_TAMBAHAN_1 || 'BEN').trim().toUpperCase()
      },
      {
        key: 'TARIF_TAMBAHAN_2',
        val: toNumber_(payload.TARIF_TAMBAHAN_2),
        ket: String(payload.LABEL_TAMBAHAN_2 || 'Cadangan 2').trim(),
        pos: String(payload.POS_TAMBAHAN_2 || 'BEN').trim().toUpperCase()
      },
      {
        key: 'TARIF_TAMBAHAN_3',
        val: toNumber_(payload.TARIF_TAMBAHAN_3),
        ket: String(payload.LABEL_TAMBAHAN_3 || 'Cadangan 3').trim(),
        pos: String(payload.POS_TAMBAHAN_3 || 'SOS').trim().toUpperCase()
      }
    ];

    for (var i = 0; i < updates.length; i++) {
      var item = updates[i];
      var rIdx = rowMap[item.key];
      if (rIdx) {
        sheet.getRange(rIdx, 2, 1, 3).setValues([[item.val, item.ket, item.pos]]);
      } else {
        var nextRow = Math.max(sheet.getLastRow() + 1, 2);
        sheet.getRange(nextRow, 1, 1, 4).setValues([[item.key, item.val, item.ket, item.pos]]);
      }
    }

    appendActivityLog_(adminUser, 'Admin', 'Update Pengaturan', 'Memperbarui konfigurasi sistem & master tarif iuran');
    var newVer = bumpDataVersion_();
    return { success: true, message: 'Pengaturan sistem dan tarif berhasil disimpan.', version: newVer };
  } finally {
    lock.releaseLock();
  }
}

function saveAdminNotification(token, payload) {
  var adminUser = requireRole_(token, ['admin']);
  var editId = String(payload.id || '').trim();
  var judul = String(payload.judul || '').trim();
  var pesan = String(payload.pesan || '').trim();
  var tipe = String(payload.tipe || 'info').trim().toLowerCase();
  var aktif = payload.aktif ? 'YA' : 'TIDAK';
  var tanggal = formatSheetDate_(payload.tanggal) || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');

  if (!judul || !pesan) {
    return { success: false, message: 'Judul dan isi pengumuman wajib diisi.' };
  }
  if (tipe !== 'info' && tipe !== 'penting' && tipe !== 'peringatan') {
    tipe = 'info';
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName('Conf');
    if (!sheet) {
      return { success: false, message: 'Sheet Conf tidak ditemukan.' };
    }
    var lastRow = sheet.getLastRow();
    var list = [];
    if (lastRow >= 2) {
      var rawNotifs = sheet.getRange(2, 5, lastRow - 1, 6).getValues();
      for (var i = 0; i < rawNotifs.length; i++) {
        var r = rawNotifs[i];
        if (String(r[0] || '').trim() || String(r[1] || '').trim() || String(r[2] || '').trim()) {
          list.push([
            String(r[0] || ('NTF-' + (i + 2))).trim(),
            String(r[1] || '').trim(),
            String(r[2] || '').trim(),
            String(r[3] || 'info').trim(),
            String(r[4] || 'YA').trim().toUpperCase(),
            formatSheetDate_(r[5])
          ]);
        }
      }
    }

    var updated = false;
    if (editId) {
      for (var j = 0; j < list.length; j++) {
        if (list[j][0] === editId) {
          list[j] = [editId, judul, pesan, tipe, aktif, tanggal];
          updated = true;
          break;
        }
      }
    }
    if (!updated) {
      list.unshift([generateRowId_('NTF'), judul, pesan, tipe, aktif, tanggal]);
    }

    var clearRows = Math.max(lastRow - 1, list.length);
    if (clearRows > 0) {
      sheet.getRange(2, 5, clearRows, 6).clearContent();
    }
    if (list.length > 0) {
      sheet.getRange(2, 5, list.length, 6).setValues(list);
      sheet.getRange(2, 10, list.length, 1).setNumberFormat('@');
    }

    appendActivityLog_(adminUser, 'Admin', updated ? 'Edit Pengumuman' : 'Tambah Pengumuman', judul + ' (' + aktif + ')');
    var newVer = bumpDataVersion_();
    return { success: true, message: 'Pengumuman warga berhasil disimpan.', version: newVer };
  } finally {
    lock.releaseLock();
  }
}

function deleteAdminNotification(token, notifId) {
  var adminUser = requireRole_(token, ['admin']);
  var cleanId = String(notifId || '').trim();
  if (!cleanId) {
    return { success: false, message: 'ID pengumuman tidak valid.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName('Conf');
    if (!sheet || sheet.getLastRow() < 2) {
      return { success: false, message: 'Data pengumuman kosong.' };
    }
    var lastRow = sheet.getLastRow();
    var rawNotifs = sheet.getRange(2, 5, lastRow - 1, 6).getValues();
    var kept = [];
    var removedTitle = '';

    for (var i = 0; i < rawNotifs.length; i++) {
      var r = rawNotifs[i];
      var idVal = String(r[0] || '').trim();
      var titleVal = String(r[1] || '').trim();
      var msgVal = String(r[2] || '').trim();
      if (!idVal && !titleVal && !msgVal) {
        continue;
      }
      if (idVal === cleanId) {
        removedTitle = titleVal;
        continue;
      }
      kept.push([
        idVal,
        titleVal,
        msgVal,
        String(r[3] || 'info').trim(),
        String(r[4] || 'YA').trim().toUpperCase(),
        formatSheetDate_(r[5])
      ]);
    }

    sheet.getRange(2, 5, lastRow - 1, 6).clearContent();
    if (kept.length > 0) {
      sheet.getRange(2, 5, kept.length, 6).setValues(kept);
      sheet.getRange(2, 10, kept.length, 1).setNumberFormat('@');
    }

    appendActivityLog_(adminUser, 'Admin', 'Hapus Pengumuman', removedTitle || cleanId);
    var newVer = bumpDataVersion_();
    return { success: true, message: 'Pengumuman berhasil dihapus.', version: newVer };
  } finally {
    lock.releaseLock();
  }
}