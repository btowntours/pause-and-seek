// ---------------------------------------------------------------------------
// Pause & Seek site settings. This is the only file you need to edit to
// switch the site from the built-in data file to a Google Sheet.
// See docs/BACKEND.md for the step-by-step setup.
// ---------------------------------------------------------------------------
window.PS_CONFIG = {
  // Where cache listings come from:
  //   'local' = data/caches.json in this repository
  //   'sheet' = the "Caches" tab of the Pause & Seek Google Sheet, read through the Apps Script
  //             web app below. If the Sheet can't be reached, the site falls back to data/caches.json.
  source: 'sheet',

  // Optional: a "Publish to web" CSV link for the Caches tab. Leave empty to read it through submitUrl.
  sheetCsvUrl: '',

  // The Sheet's Apps Script web app (apps-script/Code.gs, Deploy > Web app). It reads the Caches tab
  // and saves logs, hides, reports, points and photos. Leave empty to keep the forms in preview mode:
  // they show what would be sent and send nothing.
  // Sheet: https://docs.google.com/spreadsheets/d/1db-470lJ-rZiomts2mjizsqmLCbrutSIXek7geh77ow/edit
  submitUrl: 'https://script.google.com/macros/s/AKfycbzWcof4dQB-UvVqLJanCbmumvjum7KzDoM9qH4JcyaEUB7tIq4k7t-eVEnhV7nthtJdOw/exec',

  // Hidden word game: each Monday a new Florida-flavored word hides somewhere on the site, and players
  // who type it into a log get bonus points once a week. The words and their spots live in the Google
  // Sheet's "Hidden words" tab (one row per week), never in this repository. See docs/BACKEND.md.

  // Hiding rule: you must find this many caches of a type before you can hide one of that type.
  // The Sheet checks this again when a hide is sent.
  unlockFinds: 2,
  // Player names exempt from that rule (the owner and reviewers). Beta only: names aren't verified yet.
  staff: ['Maestro'],

  // Site version, shown small in the top banner. Bump it with every merge to main, and add a line to the change log in settings.html.
  // While in beta, keep beta: true so it shows as "v0.11 B".
  version: '0.11',
  beta: true
};
