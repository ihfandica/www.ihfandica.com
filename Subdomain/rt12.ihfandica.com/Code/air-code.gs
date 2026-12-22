function getAirWorkspace(token, year) {
  requireRole_(token, ['air']);
  return getLedgerWorkspaceData_('AIR', year);
}

function saveAirMatrixCell(token, year, noRumah, monthIndex, nominal) {
  var user = requireRole_(token, ['air']);
  return saveMatrixCellData_(user, 'AIR', year, noRumah, monthIndex, nominal);
}

function saveAirKasEntry(token, payload) {
  var user = requireRole_(token, ['air']);
  return saveKasTransactionData_(user, 'AIR', payload);
}

function deleteAirKasEntry(token, txId) {
  var user = requireRole_(token, ['air']);
  return deleteKasTransactionData_(user, 'AIR', txId);
}

function createAirYearSheet(token, newYear) {
  var user = requireRole_(token, ['air']);
  return createYearMatrixData_(user, 'AIR', newYear);
}