function getInventarisData(token) {
  validateSession_(token);
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName('Inventaris');
  var items = [];
  var categoriesSet = {};

  if (sheet && sheet.getLastRow() >= 2) {
    var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, Math.max(sheet.getLastColumn(), 9)).getValues();
    for (var i = 0; i < data.length; i++) {
      var r = data[i];
      var id = String(r[0] || '').trim();
      var nama = String(r[1] || '').trim();
      var kategori = String(r[2] || '').trim() || 'Umum';
      var jumlah = toNumber_(r[3]);
      var satuan = String(r[4] || '').trim() || 'Unit';
      var statusRaw = String(r[5] || '').trim();
      var lokasi = String(r[6] || '').trim();
      var keterangan = String(r[7] || '').trim();
      var diperbarui = formatSheetDateTime_(r[8]);

      if (!id && !nama) {
        continue;
      }

      var isLayak = statusRaw.toLowerCase().indexOf('tidak') === -1;
      categoriesSet[kategori] = true;
      items.push({
        id: id || ('INV-' + (i + 2)),
        nama: nama,
        kategori: kategori,
        jumlah: jumlah,
        satuan: satuan,
        status: isLayak ? 'Layak' : 'Tidak Layak',
        isLayak: isLayak,
        lokasi: lokasi,
        keterangan: keterangan,
        diperbarui: diperbarui
      });
    }
  }

  var categories = Object.keys(categoriesSet).sort();
  return {
    success: true,
    items: items,
    categories: categories
  };
}

function saveInventarisItem(token, payload) {
  var user = requireRole_(token, ['bendahara', 'sosial']);
  var editId = String(payload.id || '').trim();
  var nama = String(payload.nama || '').trim();
  var kategori = String(payload.kategori || '').trim() || 'Umum';
  var jumlah = Math.max(0, toNumber_(payload.jumlah));
  var satuan = String(payload.satuan || '').trim() || 'Unit';
  var status = String(payload.status || '').trim().toLowerCase().indexOf('tidak') !== -1 ? 'Tidak Layak' : 'Layak';
  var lokasi = String(payload.lokasi || '').trim();
  var keterangan = String(payload.keterangan || '').trim();

  if (!nama) {
    return { success: false, message: 'Nama barang wajib diisi.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName('Inventaris');
    if (!sheet) {
      sheet = ss.insertSheet('Inventaris');
      sheet.appendRow(['ID', 'Nama Barang', 'Kategori', 'Jumlah', 'Satuan', 'Status', 'Lokasi', 'Keterangan', 'Diperbarui']);
    }
    var nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');

    if (editId) {
      var lastRow = sheet.getLastRow();
      if (lastRow >= 2) {
        var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
        for (var i = 0; i < ids.length; i++) {
          if (String(ids[i][0] || '').trim() === editId) {
            sheet.getRange(i + 2, 2, 1, 8).setValues([[nama, kategori, jumlah, satuan, status, lokasi, keterangan, nowStr]]);
            appendActivityLog_(user, 'Inventaris', 'Edit Barang', nama + ' (' + jumlah + ' ' + satuan + ', ' + status + ')');
            var verUpd = bumpDataVersion_();
            return { success: true, message: 'Data inventaris diperbarui.', version: verUpd };
          }
        }
      }
      return { success: false, message: 'Barang inventaris tidak ditemukan.' };
    }

    var newId = generateRowId_('INV');
    sheet.appendRow([newId, nama, kategori, jumlah, satuan, status, lokasi, keterangan, nowStr]);
    appendActivityLog_(user, 'Inventaris', 'Tambah Barang', nama + ' (' + jumlah + ' ' + satuan + ', ' + status + ')');
    var verNew = bumpDataVersion_();
    return { success: true, message: 'Barang inventaris ditambahkan.', version: verNew };
  } finally {
    lock.releaseLock();
  }
}

function deleteInventarisItem(token, itemId) {
  var user = requireRole_(token, ['bendahara', 'sosial']);
  var cleanId = String(itemId || '').trim();
  if (!cleanId) {
    return { success: false, message: 'ID barang tidak valid.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName('Inventaris');
    if (!sheet || sheet.getLastRow() < 2) {
      return { success: false, message: 'Data inventaris kosong.' };
    }
    var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 4).getValues();
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0] || '').trim() === cleanId) {
        var detail = rows[i][1] + ' (' + rows[i][3] + ')';
        sheet.deleteRow(i + 2);
        appendActivityLog_(user, 'Inventaris', 'Hapus Barang', detail);
        var ver = bumpDataVersion_();
        return { success: true, message: 'Barang inventaris dihapus.', version: ver };
      }
    }
    return { success: false, message: 'Barang tidak ditemukan.' };
  } finally {
    lock.releaseLock();
  }
}