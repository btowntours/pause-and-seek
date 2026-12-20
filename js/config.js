// ---------------------------------------------------------------------------
// Pause & Seek site settings. This is the only file you need to edit to
// switch the site from the built-in data file to a Google Sheet.
// See docs/BACKEND.md for the step-by-step setup.
// ---------------------------------------------------------------------------
window.PS_CONFIG = {
  // Where cache listings come from:
  //   'local' = data/caches.json in this repository (the beta default)
  //   'sheet' = a Google Sheet tab published to the web as CSV (sheetCsvUrl below)
  source: 'local',

  // Google Sheet > File > Share > Publish to web > pick the "Caches" tab > CSV.
  // Paste the link it gives you here. Leave empty while source is 'local'.
  sheetCsvUrl: '',

  // Google Apps Script web app that receives Hide and Log submissions
  // (Extensions > Apps Script > Deploy > Web app). Leave empty to keep the
  // forms in preview mode: they show what would be sent and send nothing.
  submitUrl: '',

  // This week's log word. Change it every Monday.
  logWord: 'PELICAN',

  // Minimum distance between caches, in game metres (0.1 mile, like geocaching).
  spacingMetres: 161
};
