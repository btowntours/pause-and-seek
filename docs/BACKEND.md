# The Pause & Seek Google Sheet

The site's data lives in the Google Sheet **Pause & Seek** in the Sheetcake Apps Google account (the project account, not a personal one):
https://docs.google.com/spreadsheets/d/1db-470lJ-rZiomts2mjizsqmLCbrutSIXek7geh77ow/edit

A small Apps Script inside the Sheet (`apps-script/Code.gs` in this repository) is the go-between: the site reads the Caches tab through it and sends everything else to it. Only `js/config.js` needs to know its address (`submitUrl`).

## Tabs

| Tab | What's in it | Written by |
|---|---|---|
| Caches | One row per cache. Same columns as `data/caches.csv`. The site shows these. | You (the reviewer) |
| Collectibles | The Completionist game: one row per collectible (`id`, `set`, `name`, `series`, `status`, `difficulty`, `terrain`, `description`, `x`, `y`, `salt`, `source`). Only rows with status `published` show | You |
| Scavenger | The Scavenger Hunt: one row per thing (`start`, `title`, `line`, `id`, `name`, `level`, `counts`, `art`). See below | You |
| Logs | Every log: cache, log type, player, hidden word, text, proof photo link, first to find | Log form |
| Hides | New hides waiting for review, with links to the spot photo and pause map | Hide form |
| Points | Every point a player earns or spends: hints, finds, hides, hidden word, first to find | The site |
| Reports | Report button on cache pages, and ⚑ flags on logs (those rows have `logId`, `logPlayer`, `logPhoto`; one flag per browser per log) | Cache page |
| Leaderboard | Points earned per player (a formula over Points). The site's own leaderboards (`?tab=leaderboard`) are worked out by the script from Logs and Caches instead | Automatic |
| Players | Each player name, the browser that claimed it first, and `codeHash`, a scrambled copy of the player's save code. Players move to a new browser themselves (Settings: name + save code). There's no recovery for a lost code: the player picks a new name. Deleting a row frees the name | The script |
| Staff | Reviewer names and their secret codes. Add a name, then run `makeStaffCodes` in the script editor to give it a code. Reviewers type the code into Settings | You |
| Hidden words | One row per week: `word`, `page`, `selector`, `how`. Row 2 is the week starting Mon Dec 21, 2026, row 3 the next, and so on; when the list runs out it starts again at the top. The `week` column is just a reminder | You |

Caches columns:
- `status`: `published`, `needs-location` (shows as coming soon), `private` or `archived` (both hidden, and the script never sends them to the site).
- `region`, `town`: Photohunt hints 1 and 2. Use names from the in-game map.
- Tag `Collectible` stops the Photohunt hints at the town.
- `tags`: separate with semicolons, e.g. `Mailbox series; Indoors`.
- Tag `Maybe a spoiler` puts a warning on the photo card and at the top of the cache page.
- `photo`: a path like `assets/img/c4.jpg`, or a public image link.
- `answerHash`: only for Mystery caches. The SHA-256 of the answer address in lower case (like `sweaty gator 47`). The script checks answers; the hash never leaves the Sheet.

Keep the row-1 column names as they are. The script adds a new column by itself if the site starts sending a new field.

## The Completionist game

`completionist.html` reads the **Collectibles** tab through `?tab=collect`. The site gets the words, series and ratings. `x`, `y`, `salt` and `source` never leave the Sheet. `data/completionist.json` is a copy of the public words, shown if the Sheet can't be reached.

- **Coordinates** (`form: ccoord`): 5, 10, 20, then 40 points. The first two are circles of 1 mile and a quarter mile around a nudged point. The nudge comes from the row's secret `salt` (16 random hex characters), because this code is public. A row without a salt can't sell rough coordinates.
- **Finds** (`form: cfind`): `photo` pays 20 + 10 per star and opens every coordinate and photo. `word` pays 1 and opens nothing, so claiming a find isn't a cheap look; a photo can be added later for the difference. `had` pays nothing. `undo` takes back a `word` or a `had`.
- **Other players' photos** (`form: cphotos`): 15 points.
- In Points these are the kinds `coord`, `photos`, `find`, `claim`, `had` and `undo`. In Logs, a find without a photo has the log type `Found, no photo`, which becomes `Photo added` or `Undone` later.
- To add a set: add its rows, copy their public words to `data/completionist.json`, then set `live`, `line` and `yours` for its key in `js/pages/collect-sets.js`. The page shows one set at a time; `?set=KEY` opens a set and `?id=ID` opens one collectible.
- The daily photo check gets the name and description to compare with, since there's no hider's photo. `?tab=review` has no login, so someone who reads this code could find photo links there without paying. Coordinates can't be reached that way.

## The Scavenger Hunt

`scavenger.html` reads the **Scavenger** tab through `?tab=scav`. Rows with the same `start` date are one hunt.

- **Timing:** a hunt opens at midnight Indianapolis time on its `start` date (`2027-01-11`) and runs until the next hunt's start. If there's no later hunt in the tab, the last one stays open, so nothing breaks when the lists run out. Later hunts never leave the Sheet early.
- `title` and `line` are the page's heading and the sentence under it. They only need to be on a hunt's first row.
- `id`: a short word, used once per hunt. Don't change it, or delete a finished hunt's rows: logs and leaderboards look them up.
- `level`: `Gimme` (5), `Look around` (10), `Tricky` (20) or `Good luck` (50), exactly like that. A row with anything else is skipped.
- `counts`: the sentence that says what counts.
- `art`: the name of a drawing in `js/pages/scav-art.js`, or an emoji.
- **Finds** (`form: scav`): one photo per player and thing. The first 100 finders get double; reviewers don't use up those places. Everything on the list pays 50 more. In Points these are the kinds `scav` and `scavall`. In Logs they have `cacheId` `SH-<start>-<id>`.
- **Turning a photo down:** `no` in the Logs column `approved`, as always. The player can send another, but it pays only once.
- Other players' photos go only to a browser that has found the same thing. `?tab=review` has the same gap as in the Completionist game.

## The leaderboards

`leaderboard.html` reads `?tab=leaderboard&player=NAME`. The script works everything out from Logs, Caches, Collectibles, Scavenger and Hidden words each time, so there is nothing to reset and no tab to look after.

- Boards count points **earned**, not the balance, so buying hints never moves anyone down.
- `week`, `month` and `year` start fresh on Monday, the 1st and January 1, Indianapolis time. `all` is everything. `hot` is each player's best 10 photo finds of the last 30 days. `fresh` is players within 30 days of their first points.
- A hide counts from the cache's `published` date in Caches.
- Everyone in the Staff tab is left off every board, finds and hides both. They keep their points to spend.
- **At launch:** set `BOARD_START` near the leaderboard code to launch day (like `2027-02-01`) and deploy a new version. Every board then ignores beta points. Players keep their balance.
- The board sizes and day counts are the constants on the next line.

## Publishing a hide

A new hide lands in **Hides**. To publish it, add a row to **Caches** with its details and `status` set to `published`. The site picks it up on the next page load. (Hide points are still paid when the form is sent, during the beta.)

## What stays secret

`Code.gs` and everything else in this repository are public, so they hold no secrets.

- **Photohunt rows** go to the site without `x`, `y`, `radius`, `region`, `town`, `area`, `clue`, `hint` and `note`. The script hands them out one hint at a time, only to the browser that paid for that hint (or logged a find). Other cache types keep their listed spot, as before.
- **Mystery answers**: `answerHash` never leaves the Sheet. The cache page sends the player's answer and the script says right or wrong (30 tries an hour per browser).
- **The hidden word** lives in the Hidden words tab. The script sends it only to the page it's hidden on, and checks it when a log comes in.
- `data/caches.json` and `data/caches.csv` (the fallback if the Sheet can't be reached) have the same columns left out.

## What the script checks

- Player names: the first browser to use a name keeps it; anyone else gets "That player name is taken". Staff names work from any browser with the right staff code.
- Every field: known cache, known log type and report reason, player names (letters, numbers, spaces and `. _ ' -`, up to 30), text lengths, difficulty and terrain 1 to 5 in halves, pins inside the map.
- Photos: JPEG, PNG or WebP only, at most 450 KB each (the site shrinks them to about 200 KB first).
- Points are worked out by the script, never taken from the browser: a find pays 20 + 10 per star once per player, first to find +25, the hidden word +15 once a week, a hide +50 once per name (beta), and a hint costs its price only if the browser's balance in Points covers it.
- One send at a time (`LockService`), so two players can't both be first to find.
- A few sends per browser every 10 minutes, so one person can't flood the Sheet.
- Text goes into the Sheet as plain text, never as a formula.

## Photos

Photos are shrunk in the browser to about 300 KB (at most 1600 px) and saved by the script in a Drive folder called **Pause & Seek photos**, shared as "anyone with the link can view". The Logs and Hides rows hold the links. Cache pages show each log's proof photo.

**Photo policy:** proof photos are deleted (sent to the Drive trash) a year after the log. The script does this itself once a day, on the first log, report or flag of the day: it clears `proofPhoto` and writes the date in `photoRemoved`. The log, the find and the points stay forever. Spot photos and pause maps (Hides tab) are not touched.

**Hall of fame:** a log with a month (like `2026-12`) in the Logs column `fame` is kept forever and shows on `fame.html`. Reviewers set it with the 🏆 button in a log's ⚑ menu (needs the staff code in Settings), or by typing the month into the column. Clear the cell to take it out.

**Voiding a log:** type `no` in the Logs column `approved`. The log disappears from the cache page and its points stop counting.

**Daily photo check:** a scheduled Claude task reads `?tab=review&since=<ISO time>` (new logs and flags, no browser ids) and `?tab=photo&id=<Drive id>` (one proof photo, only if a log links to it), compares each proof with the cache photo, and tells Maestro only about doubtful ones.

## Setting up the script (one time)

1. Signed in as the Sheetcake Apps account, open script.google.com and make a new project (or use the Sheet's **Extensions > Apps Script**).
2. Delete what's in the editor, paste all of `apps-script/Code.gs`, and press the save icon.
3. In the function box at the top pick **setup**, press **Run**, and allow the permissions it asks for (Google will warn the app isn't verified: **Advanced > Go to … (unsafe)**; it's your own script).
4. **Deploy > New deployment**. Gear icon > **Web app**. Execute as **Me**, Who has access **Anyone**. **Deploy**, then copy the **Web app URL**.
5. Put that URL in `submitUrl` in `js/config.js`.

After changing the script later: **Deploy > Manage deployments > pencil > Version: New version > Deploy**. The URL stays the same.

## What the site still keeps in the browser

- A random browser id (`ps-device`). Points and hints in the Sheet belong to that id, so a player who clears their browser or switches phone starts again (for now).
- A copy of the browser's points, refreshed from the Sheet on every page, so the score in the corner shows straight away.
- The player name last typed, and the units setting.

## Before a public launch

- Anyone can still send to the script's URL. The checks above stop bad data and fake points, but not someone logging a find they didn't make. Reviewers can set `approved` to `no` on a Logs row, which takes it off the leaderboard.
- Old versions of `data/caches.json` with exact spots are still in the repository's history. Make the repository private, or scrub the history, before launch.
