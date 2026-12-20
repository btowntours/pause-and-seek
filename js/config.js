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

  // Site version, shown small in the top banner. Bump it with every merge to main, and add a line to the change log in settings.html.
  // While in beta, keep beta: true so it shows as "v0.3 B".
  version: '0.5',
  beta: true
};
