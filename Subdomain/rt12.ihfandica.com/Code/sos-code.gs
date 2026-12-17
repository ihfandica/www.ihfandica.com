function getSosWorkspace(token, year) {
  requireRole_(token, ['sosial']);
  return getLedgerWorkspaceData_('SOS', year);
}

function saveSosMatrixCell(token, year, noRumah, monthIndex, nominal) {
  var user = requireRole_(token, ['sosial']);
  return saveMatrixCellData_(user, 'SOS', year, noRumah, monthIndex, nominal);
}

function saveSosKasEntry(token, payload) {
  var user = requireRole_(token, ['sosial']);
  return saveKasTransactionData_(user, 'SOS', payload);
}

function deleteSosKasEntry(token, txId) {
  var user = requireRole_(token, ['sosial']);
  return deleteKasTransactionData_(user, 'SOS', txId);
}

function createSosYearSheet(token, newYear) {
  var user = requireRole_(token, ['sosial']);
  return createYearMatrixData_(user, 'SOS', newYear);
}