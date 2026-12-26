/**
 * Приём анкет гостей в Google Таблицу.
 * Как подключить — см. README.md, раздел «Анкета → Google Таблица».
 *
 * @OnlyCurrentDoc
 */

const ANSWERS = 'Ответы';
const TOTALS = 'Итоги';
const HEAD = ['Когда', 'ФИО', 'Ответ', 'Спутник', 'Аллергии', 'Трансфер', 'Ночёвка', 'Комментарий'];
const ATTENDANCE = { yes: 'Придёт', plus_one: 'Придёт +1', no: 'Не придёт' };
const YES_NO = { yes: 'да', no: 'нет' };

/** Запустить один раз вручную: создаёт листы и запрашивает доступ к таблице. */
function setup() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  answersSheet_(book);
  if (book.getSheetByName(TOTALS)) return;

  const col = (c) => `'${ANSWERS}'!${c}2:${c}`;
  // «Придёт +1» — это два человека
  const people = (c) =>
    `=COUNTIFS(${col('C')};"Придёт";${col(c)};"да")+2*COUNTIFS(${col('C')};"Придёт +1";${col(c)};"да")`;
  const rows = [
    ['Анкет', `=COUNTA(${col('B')})`],
    ['Гостей придёт', `=COUNTIF(${col('C')};"Придёт")+2*COUNTIF(${col('C')};"Придёт +1")`],
    ['Не придут (анкет)', `=COUNTIF(${col('C')};"Не придёт")`],
    ['С аллергией (анкет)', `=COUNTIF(${col('E')};"?*")`],
    ['Человек на трансфер', people('F')],
    ['Человек на ночёвку', people('G')],
  ];
  const sheet = book.insertSheet(TOTALS);
  rows.forEach(([label, formula], i) => {
    sheet.getRange(i + 1, 1).setValue(label);
    sheet.getRange(i + 1, 2).setFormula(formula);
  });
  sheet.setColumnWidth(1, 220);
}

/** Проверка в браузере: откройте адрес веб-приложения. */
function doGet() {
  return ContentService.createTextOutput('Анкета подключена');
}

function doPost(e) {
  let data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'Некорректные данные' });
  }
  if (!data || typeof data !== 'object') return json_({ ok: false, error: 'Некорректные данные' });

  // ловушка для ботов — поле, которое человек не видит
  if (data.website) return json_({ ok: true });

  const name = text_(data.name, 120);
  const attendance = pick_(ATTENDANCE, data.attendance);
  if (!name) return json_({ ok: false, error: 'Укажите, пожалуйста, ФИО' });
  if (!attendance) return json_({ ok: false, error: 'Отметьте, сможете ли вы прийти' });
  const coming = data.attendance !== 'no';

  const row = [
    new Date(),
    name,
    attendance,
    data.attendance === 'plus_one' ? text_(data.plusOneName, 120) : '',
    coming ? text_(data.allergies, 500) : '',
    coming ? pick_(YES_NO, data.transfer) : '',
    coming ? pick_(YES_NO, data.overnight) : '',
    text_(data.comment, 1000),
  ];

  // по одному, чтобы одновременные ответы не затёрли друг друга
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    answersSheet_(SpreadsheetApp.getActiveSpreadsheet()).appendRow(row);
    SpreadsheetApp.flush();
    return json_({ ok: true });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'Не удалось сохранить ответ. Попробуйте ещё раз через минуту' });
  } finally {
    lock.releaseLock();
  }
}

function answersSheet_(book) {
  let sheet = book.getSheetByName(ANSWERS);
  if (!sheet) {
    sheet = book.insertSheet(ANSWERS, 0);
    sheet.appendRow(HEAD);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, HEAD.length).setFontWeight('bold');
    sheet.getRange('A2:A').setNumberFormat('dd.mm.yyyy hh:mm');
  }
  return sheet;
}

/** Обрезает текст и не даёт ему стать формулой в таблице. */
function text_(value, max) {
  const s = typeof value === 'string' ? value.trim().slice(0, max) : '';
  return /^[=+\-@']/.test(s) ? "'" + s : s;
}

function pick_(map, key) {
  return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : '';
}

function json_(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}
