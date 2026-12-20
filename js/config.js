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
  // Sheet: https://docs.google.com/spreadsheets/d/1PeFec1d0bRGq3RHRz1xXFgWUootGqqBYo-WK4d4PBsQ/edit
  submitUrl: 'https://script.google.com/macros/s/AKfycby5Ukft-1ZaVczhfvT6gEDw9SwqBMzz9nmHm-XL0kQEBfhi0Xw5KSzLJJGMUxg6hDtl/exec',

  // Hidden word game. Each Monday a new Florida-flavored word is hidden somewhere on the site.
  // Players who type it into a log get bonus points, once per week.
  //   week: the Monday this word starts (YYYY-MM-DD); a new week means a new bonus can be earned.
  //   code: the word in ROT13 (so it isn't sitting in plain sight in this file).
  //   spot: where it shows up: the page, a CSS selector on that page, and where to put it
  //         ('beforeend' = inside at the end, 'afterend' = just after). Good spots: a heading or
  //         paragraph on help, credits, settings, points; a photo caption ('#cap' on cache.html
  //         with page 'cache.html?id=PS-05'); the gallery ('.shot:nth-child(7) .meta' on index.html).
  //   Never write the plain word in the change log, a commit message or a PR.
  hiddenWord: {week: '2026-12-21', code: 'FHAOHEA', spot: {page: 'credits.html', selector: 'main h2:nth-of-type(3)', how: 'beforeend'}},

  // Hiding rule: you must find this many caches of a type before you can hide one of that type.
  // Beta: finds are read from this browser's points ledger; with the Sheet it moves to the server.
  unlockFinds: 2,
  // Player names exempt from that rule (the owner and reviewers). Beta only: names aren't verified yet.
  staff: ['Maestro'],

  // Site version, shown small in the top banner. Bump it with every merge to main, and add a line to the change log in settings.html.
  // While in beta, keep beta: true so it shows as "v0.3 B".
  version: '0.7',
  beta: true
};
