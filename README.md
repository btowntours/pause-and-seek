# Pause & Seek

**Caching Leonida Style.** A geocaching-style photo scavenger hunt inside the GTA VI map. Players hide caches by photographing a spot in the game; finders track it down and log it with a proof photo.

This is the private-beta site: plain HTML, CSS and JavaScript, served by GitHub Pages. No build step.

## Pages

| Page | What it does |
| --- | --- |
| `index.html` | The map: every cache with its search circle, filters, address readout, Go box, opt-in spoiler layer |
| `cache.html?id=PS-04` | One cache: photo clue, D/T, fuzzy address, hint, mini map, log rules. Mystery caches check answers here |
| `hide.html` | Hide a cache in four steps. Beta: shows what it would send |
| `log.html` | Log a find. Beta: shows what it would send |
| `help.html` | Player help: how it works, cache types, addresses, logging, PS5 photo tips, house rules |
| `review.html` | Reviewer checklist and spacing check (0.1 mile = 161 game metres) |
| `credits.html` | Map, data and software credits |

## Editing caches

Caches live in `data/caches.json` (one entry per cache). `data/caches.csv` is the same list, ready to import into a Google Sheet. Photos go in `assets/img/`.

Coordinates are game metres (`x` east, `y` north), the same numbers the map uses. Addresses like *Knockoff Hitchhiker 85* are worked out from them.

## Moving to a Google Sheet

Everything goes through `js/data.js`, so switching to a Sheet only means editing `js/config.js`. Steps are in [docs/BACKEND.md](docs/BACKEND.md).

## Credits

Map tiles: [GTA VI Map Tiles](https://map.gtadb.org) (CC BY 4.0). Spoiler layer: [Open GTA 6 Map](https://github.com/fbritoferreira/gta6) (CC BY 4.0). Maps by [Leaflet](https://leafletjs.com). Fan project, not affiliated with Rockstar Games.
