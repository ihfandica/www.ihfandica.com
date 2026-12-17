function getMyDuesData(token) {
  var user = validateSession_(token);
  var usersMap = getUsersMap_();
  var latestUser = usersMap[user.noRumah.toUpperCase()] || user;

  var yearsSet = {};
  var benYears = getAvailableYears_('BEN-');
  var sosYears = getAvailableYears_('SOS-');
  var airYears = getAvailableYears_('AIR-');
  for (var i = 0; i < benYears.length; i++) yearsSet[benYears[i]] = true;
  for (var j = 0; j < sosYears.length; j++) yearsSet[sosYears[j]] = true;
  for (var k = 0; k < airYears.length; k++) yearsSet[airYears[k]] = true;

  var years = Object.keys(yearsSet).sort(function(a, b) {
    return Number(b) - Number(a);
  });

  var byYear = {};
  for (var y = 0; y < years.length; y++) {
    var yr = years[y];
    var benData = readMatrixYearSummary_('BEN-' + yr, user.noRumah);
    var sosData = readMatrixYearSummary_('SOS-' + yr, user.noRumah);
    var airData = readMatrixYearSummary_('AIR-' + yr, user.noRumah);
    byYear[yr] = {
      benMonths: benData.userMonths,
      sosMonths: sosData.userMonths,
      airMonths: airData.userMonths
    };
  }

  return {
    success: true,
    profile: {
      nama: latestUser.nama,
      noRumah: latestUser.noRumah,
      wajibBen: latestUser.wajibBen,
      wajibSos: latestUser.wajibSos,
      wajibAir: latestUser.wajibAir || 0,
      items: latestUser.items || latestUser.paketItems || []
    },
    years: years,
    byYear: byYear
  };
}