# Pause & Seek

**Caching Leonida Style.** A photo scavenger hunt inside the GTA VI map. Players hide caches by photographing a spot in the game; finders track it down and log it with a proof photo.

This is the private-beta site: plain HTML, CSS and JavaScript, served by GitHub Pages at https://pauseandseek.sheetcakeapps.com (the `CNAME` file sets the address). No build step.

## Pages

| Page | What it does |
| --- | --- |
| `index.html` | Photohunt gallery (home page) with the player's points |
| `map.html` | The map: place names, address grid toggle, pins for puzzle caches, unlocked Photohunt squares |
| `cache.html?id=PS-04` | One cache: Photohunt hint ladder (or puzzle checker), log rules, Report button |
| `points.html` | Points balance, rules and history (kept in the Google Sheet) |
| `settings.html` | Units switch, site version and the change log (update it with every merge) |
| `hide.html` | Hide a cache in four steps; goes to the Sheet's Hides tab |
| `log.html` | Log a find; goes to the Sheet's Logs tab |
| `scavenger.html` | The Scavenger Hunt: a list of everyday things to photograph, from the Sheet's Scavenger tab |
| `fame.html` | Hall of fame: proof photos reviewers picked to keep (Logs column `fame`) |
| `help.html` | Player help: how it works, cache types, addresses, logging, PS5 photo tips, house rules |
| `review.html` | Reviewer checklist |
| `about.html`, `privacy.html` | About the site and what it keeps, signed Sheetcake Apps |
| `credits.html` | Map, data and software credits |

## Editing caches

Caches live in `data/caches.json` (one entry per cache). `data/caches.csv` is the same list, ready to import into a Google Sheet. Photos go in `assets/img/`.

Coordinates are game metres (`x` east, `y` north), the same numbers the map uses. Addresses like *Knockoff Hitchhiker 85* are worked out from them.

## Moving to a Google Sheet

Everything goes through `js/data.js`, so switching to a Sheet only means editing `js/config.js`. Steps are in [docs/BACKEND.md](docs/BACKEND.md).

## Credits

Map tiles and place names: [gtadb.org](https://gtadb.org) (CC BY 4.0). Maps by [Leaflet](https://leafletjs.com). Fan project, not affiliated with Rockstar Games.
