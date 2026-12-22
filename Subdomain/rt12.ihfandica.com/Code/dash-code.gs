var MONTH_KEYS_ID = ['jan', 'feb', 'mar', 'apr', 'mei', 'jun', 'jul', 'agu', 'sep', 'okt', 'nov', 'des'];
var MONTH_LABELS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function parseKasSheetRows_(sheetName) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(sheetName);
  var rows = [];
  if (!sheet) {
    return rows;
  }
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return rows;
  }
  var data = sheet.getRange(2, 1, lastRow - 1, Math.max(sheet.getLastColumn(), 8)).getValues();
  for (var i = 0; i < data.length; i++) {
    var r = data[i];
    var tglStr = formatSheetDate_(r[1]);
    var jenis = String(r[2] || '').trim();
    var kategori = String(r[3] || '').trim() || 'Lainnya';
    var keterangan = String(r[4] || '').trim();
    var nominal = toNumber_(r[5]);
    if (!tglStr && !jenis && nominal === 0) {
      continue;
    }
    var year = '';
    var month = 0;
    if (/^\d{4}-\d{2}-\d{2}$/.test(tglStr)) {
      year = tglStr.substring(0, 4);
      month = parseInt(tglStr.substring(5, 7), 10);
    }
    var jenisNorm = jenis.toLowerCase();
    var isOut = jenisNorm.indexOf('keluar') !== -1;
    rows.push({
      id: String(r[0] || '').trim(),
      tanggal: tglStr,
      year: year,
      month: month,
      jenis: isOut ? 'Pengeluaran' : 'Pemasukan',
      isOut: isOut,
      kategori: kategori,
      keterangan: keterangan,
      nominal: nominal
    });
  }
  return rows;
}

function readMatrixYearSummary_(sheetName, targetNoRumah) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(sheetName);
  var monthTotals = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  var userMonths = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  if (!sheet) {
    return { monthTotals: monthTotals, userMonths: userMonths };
  }
  var data = sheet.getDataRange().getValues();
  if (data.length < 2) {
    return { monthTotals: monthTotals, userMonths: userMonths };
  }
  var hMap = buildHeaderMap_(data[0]);
  var idxNoRumah = hMap['no rumah'];
  if (idxNoRumah === undefined) {
    return { monthTotals: monthTotals, userMonths: userMonths };
  }
  var monthColIndices = [];
  for (var m = 0; m < 12; m++) {
    monthColIndices.push(hMap[MONTH_KEYS_ID[m]]);
  }
  var cleanTarget = String(targetNoRumah || '').trim().toUpperCase();
  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    var rawRumah = String(row[idxNoRumah] || '').trim().toUpperCase();
    if (!rawRumah || rawRumah.indexOf('TOTAL') === 0 || rawRumah === 'JUMLAH') {
      continue;
    }
    var isTargetUser = rawRumah === cleanTarget;
    for (var mIdx = 0; mIdx < 12; mIdx++) {
      var cIdx = monthColIndices[mIdx];
      if (cIdx !== undefined) {
        var val = toNumber_(row[cIdx]);
        monthTotals[mIdx] += val;
        if (isTargetUser) {
          userMonths[mIdx] = val;
        }
      }
    }
  }
  return { monthTotals: monthTotals, userMonths: userMonths };
}

function getDashboardData(token) {
  var user = validateSession_(token);
  var conf = getConfData_();
  var usersMap = getUsersMap_();
  var latestUser = usersMap[user.noRumah.toUpperCase()] || user;

  var yearsSet = {};
  var benYears = getAvailableYears_('BEN-');
  var sosYears = getAvailableYears_('SOS-');
  var airYears = getAvailableYears_('AIR-');
  for (var i = 0; i < benYears.length; i++) yearsSet[benYears[i]] = true;
  for (var j = 0; j < sosYears.length; j++) yearsSet[sosYears[j]] = true;
  for (var k = 0; k < airYears.length; k++) yearsSet[airYears[k]] = true;

  var kasBenRows = parseKasSheetRows_('KAS-BEN');
  var kasSosRows = parseKasSheetRows_('KAS-SOS');
  var kasAirRows = parseKasSheetRows_('KAS-AIR');
  for (var kb = 0; kb < kasBenRows.length; kb++) {
    if (kasBenRows[kb].year) yearsSet[kasBenRows[kb].year] = true;
  }
  for (var ks = 0; ks < kasSosRows.length; ks++) {
    if (kasSosRows[ks].year) yearsSet[kasSosRows[ks].year] = true;
  }
  for (var ka = 0; ka < kasAirRows.length; ka++) {
    if (kasAirRows[ka].year) yearsSet[kasAirRows[ka].year] = true;
  }

  var now = new Date();
  var nowYearStr = String(now.getFullYear());
  var nowMonthNum = now.getMonth() + 1;
  yearsSet[nowYearStr] = true;

  var years = Object.keys(yearsSet).sort(function(a, b) {
    return Number(b) - Number(a);
  });

  var monthlyByYear = {};
  var myDuesSummary = {};
  var totalAllBenIn = 0;
  var totalAllSosIn = 0;
  var totalAllAirIn = 0;

  for (var y = 0; y < years.length; y++) {
    var yr = years[y];
    var benRes = readMatrixYearSummary_('BEN-' + yr, user.noRumah);
    var sosRes = readMatrixYearSummary_('SOS-' + yr, user.noRumah);
    var airRes = readMatrixYearSummary_('AIR-' + yr, user.noRumah);
    var arr = [];
    var userPaidBen = 0;
    var userLunasBen = 0;
    var userPaidSos = 0;
    var userLunasSos = 0;
    var userPaidAir = 0;
    var userLunasAir = 0;

    for (var m = 0; m < 12; m++) {
      totalAllBenIn += benRes.monthTotals[m];
      totalAllSosIn += sosRes.monthTotals[m];
      totalAllAirIn += airRes.monthTotals[m];
      arr.push({
        month: m + 1,
        label: MONTH_LABELS_ID[m],
        benIuran: benRes.monthTotals[m],
        benKasIn: 0,
        benOut: 0,
        sosIuran: sosRes.monthTotals[m],
        sosKasIn: 0,
        sosOut: 0,
        airIuran: airRes.monthTotals[m],
        airKasIn: 0,
        airOut: 0
      });
      var uBen = benRes.userMonths[m];
      var uSos = sosRes.userMonths[m];
      var uAir = airRes.userMonths[m];
      userPaidBen += uBen;
      userPaidSos += uSos;
      userPaidAir += uAir;
      if (latestUser.wajibBen > 0 && uBen >= latestUser.wajibBen) {
        userLunasBen++;
      }
      if (latestUser.wajibSos > 0 && uSos >= latestUser.wajibSos) {
        userLunasSos++;
      }
      if (latestUser.wajibAir > 0 && uAir >= latestUser.wajibAir) {
        userLunasAir++;
      }
    }

    monthlyByYear[yr] = arr;
    myDuesSummary[yr] = {
      wajibBen: latestUser.wajibBen,
      paidBen: userPaidBen,
      lunasBenCount: userLunasBen,
      wajibSos: latestUser.wajibSos,
      paidSos: userPaidSos,
      lunasSosCount: userLunasSos,
      wajibAir: latestUser.wajibAir,
      paidAir: userPaidAir,
      lunasAirCount: userLunasAir
    };
  }

  var totalAllBenOut = 0;
  var totalAllSosOut = 0;
  var totalAllAirOut = 0;
  var expenseEntries = [];

  for (var a = 0; a < kasBenRows.length; a++) {
    var rBen = kasBenRows[a];
    if (rBen.isOut) {
      totalAllBenOut += rBen.nominal;
      expenseEntries.push({
        year: rBen.year,
        month: rBen.month,
        kas: 'Bendahara',
        kategori: rBen.kategori,
        nominal: rBen.nominal
      });
    } else {
      totalAllBenIn += rBen.nominal;
    }
    if (rBen.year && monthlyByYear[rBen.year] && rBen.month >= 1 && rBen.month <= 12) {
      if (rBen.isOut) {
        monthlyByYear[rBen.year][rBen.month - 1].benOut += rBen.nominal;
      } else {
        monthlyByYear[rBen.year][rBen.month - 1].benKasIn += rBen.nominal;
      }
    }
  }

  for (var b = 0; b < kasSosRows.length; b++) {
    var rSos = kasSosRows[b];
    if (rSos.isOut) {
      totalAllSosOut += rSos.nominal;
      expenseEntries.push({
        year: rSos.year,
        month: rSos.month,
        kas: 'Sosial',
        kategori: rSos.kategori,
        nominal: rSos.nominal
      });
    } else {
      totalAllSosIn += rSos.nominal;
    }
    if (rSos.year && monthlyByYear[rSos.year] && rSos.month >= 1 && rSos.month <= 12) {
      if (rSos.isOut) {
        monthlyByYear[rSos.year][rSos.month - 1].sosOut += rSos.nominal;
      } else {
        monthlyByYear[rSos.year][rSos.month - 1].sosKasIn += rSos.nominal;
      }
    }
  }

  for (var c = 0; c < kasAirRows.length; c++) {
    var rAir = kasAirRows[c];
    if (rAir.isOut) {
      totalAllAirOut += rAir.nominal;
      expenseEntries.push({
        year: rAir.year,
        month: rAir.month,
        kas: 'Air',
        kategori: rAir.kategori,
        nominal: rAir.nominal
      });
    } else {
      totalAllAirIn += rAir.nominal;
    }
    if (rAir.year && monthlyByYear[rAir.year] && rAir.month >= 1 && rAir.month <= 12) {
      if (rAir.isOut) {
        monthlyByYear[rAir.year][rAir.month - 1].airOut += rAir.nominal;
      } else {
        monthlyByYear[rAir.year][rAir.month - 1].airKasIn += rAir.nominal;
      }
    }
  }

  var saldoAwalBen = toNumber_(conf.SALDO_AWAL_BEN);
  var saldoAwalSos = toNumber_(conf.SALDO_AWAL_SOS);
  var saldoAwalAir = toNumber_(conf.SALDO_AWAL_AIR);

  return {
    success: true,
    years: years,
    defaultYear: years.indexOf(nowYearStr) !== -1 ? nowYearStr : years[0],
    defaultMonth: String(nowMonthNum),
    saldoBen: saldoAwalBen + totalAllBenIn - totalAllBenOut,
    saldoSos: saldoAwalSos + totalAllSosIn - totalAllSosOut,
    saldoAir: saldoAwalAir + totalAllAirIn - totalAllAirOut,
    monthlyByYear: monthlyByYear,
    expenseEntries: expenseEntries,
    myDuesSummary: myDuesSummary
  };
}