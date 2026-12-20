# Moving Pause & Seek to a Google Sheet

The beta reads caches from `data/caches.json` and the Hide and Log forms only show a preview. When you're ready, a Google Sheet can hold the caches and a small Apps Script can receive submissions, the same way the Shelf Life tracker works. No page code changes; only `js/config.js`.

## 1. Make the Sheet

1. Create a Google Sheet called **Pause & Seek**.
2. Rename the first tab to **Caches**.
3. File > Import > Upload `data/caches.csv` from this repository > "Replace current sheet". The column names in row 1 must stay exactly as they are:
   `id, name, type, status, difficulty, terrain, x, y, radius, area, photo, clue, hint, logCondition, tags, note, answerHash, hider, published`
4. Add two more empty tabs: **Hides** and **Logs**. The script below fills them.

Notes on columns:
- `status`: `published`, `needs-location` (shows grey) or `archived` (hidden).
- `tags`: separate with semicolons, e.g. `Mailbox series; Indoors`.
- `photo`: a path like `assets/img/c4.jpg`, or a public image link once photos live in Google Drive.
- `answerHash`: only for Mystery caches. It's the SHA-256 of the answer address in lower case, e.g. `goofy deputy 62`.

## 2. Publish the Caches tab

File > Share > **Publish to web** > choose the **Caches** tab and **Comma-separated values (.csv)** > Publish. Copy the link.

In `js/config.js` set:

```js
source: 'sheet',
sheetCsvUrl: 'the link you copied',
```

Anyone can read a published tab, so don't put private notes in it.

## 3. Receive Hide and Log submissions (optional)

In the Sheet: Extensions > Apps Script, paste the script below, then Deploy > New deployment > type **Web app**, "Execute as: Me", "Who has access: Anyone". Copy the web app URL into `submitUrl` in `js/config.js`.

```js
function doPost(e) {
  const rec = JSON.parse(e.postData.contents);
  const tab = SpreadsheetApp.getActive().getSheetByName(rec.kind === 'hide' ? 'Hides' : 'Logs');
  const keys = Object.keys(rec);
  if (tab.getLastRow() === 0) tab.appendRow(keys);
  const head = tab.getRange(1, 1, 1, tab.getLastColumn()).getValues()[0];
  tab.appendRow(head.map(k => typeof rec[k] === 'object' && rec[k] !== null ? JSON.stringify(rec[k]) : rec[k] ?? ''));
  return ContentService.createTextOutput('ok');
}
```

New hides land in **Hides** for a reviewer. Approving one means copying it into **Caches** with `status` set to `published`.

Photo uploads to Google Drive are the next step after this; the forms already collect the files.
