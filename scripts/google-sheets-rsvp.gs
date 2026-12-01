const SPREADSHEET_ID = '11tRuGjWV7ekw7xB3IUis0BSVgJUDA5xvmNE3zbypKi8';
const SHEET_ID = 0;
const ATTENDANCE_OPTIONS = [
  'обязательно буду!',
  'дам ответ позже',
  'к сожалению, не получится',
];

function doPost(event) {
  const { fullName = '', attendance = '', submissionId = '' } = event?.parameter || {};
  const name = fullName.trim();
  if (!name || name.length > 150 || !ATTENDANCE_OPTIONS.includes(attendance) || !/^[a-f0-9]{32}$/.test(submissionId)) {
    return reply_(false);
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetById(SHEET_ID);
    const lastRow = sheet.getLastRow();
    if (lastRow === 0) {
      sheet.getRange(1, 1, 1, 4).setValues([['Дата и время', 'Имя и фамилия', 'Ответ', 'ID отправки']]);
      sheet.getRange('A2:A').setNumberFormat('dd.MM.yyyy HH:mm:ss');
      sheet.setColumnWidths(1, 3, 210);
      sheet.hideColumns(4);
    }

    // A retry after a dropped response must not append the same reply twice.
    const found = lastRow > 1 && sheet.getRange(2, 4, lastRow - 1, 1)
      .createTextFinder(submissionId).matchEntireCell(true).findNext();
    if (!found) {
      // The leading apostrophe stores guest input as literal text in Sheets.
      sheet.appendRow([new Date(), "'" + name, attendance, "'" + submissionId]);
      SpreadsheetApp.flush();
    }
    return reply_(true);
  } catch (error) {
    console.error(error);
    return reply_(false);
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

function reply_(ok) {
  return ContentService.createTextOutput(JSON.stringify({ ok })).setMimeType(ContentService.MimeType.JSON);
}
