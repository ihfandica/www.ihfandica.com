const KWITANSI_CONFIG = {
  PREFIX_NOMOR: 'PGYTB',
  LOKASI_DEFAULT: 'Kendal',
  NAMA_INSTANSI: 'Paguyuban Tirta Berkah',
  PETUGAS_PENERIMA_SETORAN: [
    'Mahfuddin Firdaus',
    'Ihfandi C. A'
  ]
};

function getKwitansiConfig() {
  return {
    prefix: KWITANSI_CONFIG.PREFIX_NOMOR,
    lokasi: KWITANSI_CONFIG.LOKASI_DEFAULT,
    instansi: KWITANSI_CONFIG.NAMA_INSTANSI,
    penandaTangan: KWITANSI_CONFIG.PETUGAS_PENERIMA_SETORAN
  };
}

function buildNomorKwitansi_(year, month, rt) {
  var yy = String(year || '').slice(-2).padStart(2, '0');
  var mm = String(parseInt(month, 10) || 1).padStart(2, '0');
  var rtDigits = String(rt || '').replace(/\D/g, '');
  var rtCode = 'RT' + (rtDigits ? rtDigits.padStart(3, '0') : '000');
  return KWITANSI_CONFIG.PREFIX_NOMOR + '-' + yy + mm + '-' + rtCode;
}
