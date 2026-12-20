# The Pause & Seek Google Sheet

The site's data lives in the Google Sheet **Pause & Seek** in Maestro's Drive:
https://docs.google.com/spreadsheets/d/1PeFec1d0bRGq3RHRz1xXFgWUootGqqBYo-WK4d4PBsQ/edit

A small Apps Script inside the Sheet (`apps-script/Code.gs` in this repository) is the go-between: the site reads the Caches tab through it and sends everything else to it. Only `js/config.js` needs to know its address (`submitUrl`).

## Tabs

| Tab | What's in it | Written by |
|---|---|---|
| Caches | One row per cache. Same columns as `data/caches.csv`. The site shows these. | You (the reviewer) |
| Logs | Every log: cache, log type, player, hidden word, text, proof photo link, first to find | Log form |
| Hides | New hides waiting for review, with links to the spot photo and pause map | Hide form |
| Points | Every point a player earns or spends: hints, finds, hides, hidden word, first to find | The site |
| Reports | Report button on cache pages | Cache page |
| Leaderboard | Points earned per player (a formula over Points) | Automatic |

Caches columns:
- `status`: `published`, `needs-location` (shows as coming soon), `private` or `archived` (both hidden, and the script never sends them to the site).
- `region`, `town`: Photohunt hints 1 and 2. Use names from the in-game map.
- Tag `Collectible` stops the Photohunt hints at the town.
- `tags`: separate with semicolons, e.g. `Mailbox series; Indoors`.
- `photo`: a path like `assets/img/c4.jpg`, or a public image link.
- `answerHash`: only for Mystery caches. The SHA-256 of the answer address in lower case, e.g. `goofy deputy 62`.

Keep the row-1 column names as they are. The script adds a new column by itself if the site starts sending a new field.

## Publishing a hide

A new hide lands in **Hides**. To publish it, add a row to **Caches** with its details and `status` set to `published`. The site picks it up on the next page load. (Hide points are still paid when the form is sent, during the beta.)

## Photos

Photos are shrunk to 1600 px in the browser and saved by the script in a Drive folder called **Pause & Seek photos**, shared as "anyone with the link can view". The Logs and Hides rows hold the links.

## Setting up the script (one time)

1. Open the Sheet. Menu **Extensions > Apps Script**.
2. Delete what's in the editor, paste all of `apps-script/Code.gs`, and press the save icon.
3. In the function box at the top pick **setup**, press **Run**, and allow the permissions it asks for (Google will warn the app isn't verified: **Advanced > Go to … (unsafe)**; it's your own script).
4. **Deploy > New deployment**. Gear icon > **Web app**. Execute as **Me**, Who has access **Anyone**. **Deploy**, then copy the **Web app URL**.
5. Put that URL in `submitUrl` in `js/config.js`.

After changing the script later: **Deploy > Manage deployments > pencil > Version: New version > Deploy**. The URL stays the same.

## What the site still keeps in the browser

- Each player's points ledger is also kept in their browser, so the score in the corner works offline. The Points tab is the shared copy, used for the leaderboard.
- Points bought before a player has typed their name carry a browser id; the script fills the name in once that browser sends a log or hide.

## Before a public launch

- Anyone can send to the script's URL. Fine for a beta; a public launch wants a simple check (a sign-in, or a review step before points count).
- Exact spots are still readable in `caches.json` and the Caches CSV. Move `x`/`y` for unrevealed caches to a private tab and have the script hand out only the hints a player has paid for.
