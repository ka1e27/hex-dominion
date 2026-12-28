# Phase 18: What the game did not say

Status: **in progress, begun 2026-12-28** (branch `claude/phase18-kept-realms`). Lead: the Claude session.

**Why this phase.** Phase 17 made what the game says true. What stood last on its list is what the game keeps to itself: that some browsers
throw a realm away, and that a region which has just beaten you is not as easy as its card reads.

## 18A. A realm that may be lost is spoken of in time
Safari and every browser of an iPhone delete what a page has stored once a week of browsing has passed without a visit to it
([WebKit: Updates to Storage Policy](https://webkit.org/blog/14403/updates-to-storage-policy/)). Since 17U Settings says so beside the save code. A player
who never opens Settings lost a realm of many hours without a word.

- **The map says it:** "This browser may delete your realm after a week without a visit.", with a button "Keep a copy". Only where it is true: a browser that
  keeps what it stores never says it, nor does a copy of the game on the Home Screen or in a Mac's Dock (each has a store and a count of its own).
- **When.** After a quarter of an hour of play, when there is something to lose. On a map that has been quiet for six seconds: no card, panel, hint, other notice
  or speaking rival. It takes its turn among what is new (app/pacer.js), and it speaks to somebody: only within 20 seconds of a touch, a key or a moving mouse, so a game
  left open all night tells no empty room.
- **Again after five hours of play without a new copy.** The save counts it (`stats.copiedSec`), so a reload, an import and a new dynasty know of the last copy. Making the code in
  Settings counts as one, in every browser.
- **Where the button leads.** Settings opens at the save code: made, with Copy in view and chosen, and what is said of the code above it (on a phone held sideways, too). Opened by its own button it
  begins at the top, as ever. Its note names a place for the copy ("in your notes") now.
- **On the narrowest phones** (under 360 px) the notice's button stands under its words, as an offer's do. Beside it they had one line for each word at Larger text.
- **The other end.** A copy of the game on the Home Screen starts empty, and nothing on its title said how the realm comes along: "To bring your realm here, import its save code in Settings."
- **Not done:** no share button for the code (Copy is enough), no reminder at each founding (hours of play say more), no `navigator.storage.persist()` (Safari's rule is about visits, and it does not
  ask).
- Tests: app.keepCopy (which browser forgets, when a copy is due, what a save, an import and a founding keep of it, whether somebody is there). Browser, `panels`: eight reasons to stay silent, one at a
  time; the pace, and that what is new next waits behind it; the button, the code and the focus, upright and sideways; the copy that knows it was made; 320 px; the title of a copy on the Home Screen, empty
  and after the import; a desktop's browser that keeps what it stores. `PANELS_ONLY=desktop,phone` runs those of the section's three pages. 23 mutations, each caught by its own check.
- **A run that checks nothing no longer passes.** A misspelt `--only` or `..._ONLY` ran nothing, and `tools/check.mjs` said "ALL CHECKS PASSED". It names the section now, and fails.

## QA
- `npm test`
- `node tools/checkpure.js`
- `node tools/modulepreload.mjs --check`
- `node tools/check.mjs --only=panels`, and with `--engine=webkit` (18A)
- the full `node tools/check.mjs`
