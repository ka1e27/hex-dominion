# Phase 18: What the game did not say

Status: **in progress, begun 2026-12-28** (branch `claude/phase18-kept-realms`). Lead: the Claude session.

**Why this phase.** Phase 17 made what the game says true. What stood last on its list is what the game keeps to itself: that some browsers
throw a realm away, and that a region which has just beaten you is not as easy as its card reads. The battles played to measure the second brought up a third: some battles did not say that they were over.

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

## 18B. Battles that stood still, lost a squad or lost count
Found while 5000 battles were played for the odds of 18D: one of them threw. **Reproduced in the real game:** the Dragon's Lair with the Turncoats Boon. The assault that slew the Dragon went on
after the region had surrendered to it, on a site that had just changed hands, and failed in the middle of its tick. The tick's events were gone, the end among them, and the battle stood still: won,
without a card, without a word. The same with Ghost Legion, without any Boon when the perch's garrison fell in the tick the Dragon did, and in the forecast of a drag. It was in the game since
October. No realm was lost by it: closed and opened again, the game shows the victory card (tried in the live version, and with its save in this one).

- **The Dragon's fall ends the tick** like any victory: every site changes hands, the end is told, nothing is left to go on with.
- **A tick that fails** still hands out what had happened in it. A battle that ended there ends for its player, and neither the picture nor the realm's other battles stop with it. It is logged once in
  five seconds of the battle, not twenty times a second. An enemy whose thinking fails stands still, and the battle goes on.
- **A squad that came upon a rival storming a hamlet of the Free Folk** vanished, uncounted, when the first of the rival's squads had already fallen there. It fights the first one still
  standing, and begins its own assault when none is left. Very rare: a rival takes such a hamlet in about half a second, and none of 2858 random battles met it (staged by hand).
- **The last fraction of a squad** (under half a troop) that arrows, flames or the Dragon had worn down was taken off the field uncounted. Too little to be seen, but the sums are exact now.
- **`tools/battleFuzz.mjs`: random battles against rules that must always hold.** Realms of nine dynasties, islands and the Crown, with any Edict, Challenge, Boon, Relic, Work and General; every kind of
  region; attacks, defenses, Vendettas and Duels, from hopeless to easy, played by the game's own bots with a hurried hand's orders thrown in. After every tick: nothing threw, every number is
  finite, no squad and no troops vanish or are counted twice, the end is told once. A copy out of a save plays on beside the battle and stays the same; a forecast changes nothing; the decided battle is
  settled as the game does it, and the realm's save opens again as it was. 3000 battles take about a minute. After the corrections here and in 18C every rule held in the first 5684.
- Tests: battle.dragon, app.battles, battle.casualties, and battle.fuzz: 39 of the random battles, in which together everything came up that came up in 3000 (4 s). Browser, `variety`: the Lair is won with
  Turncoats by an assault that slays its Dragon; on the old code no card came. 12 mutations, each caught.

## 18C. A Deed that was earned is told
The first thing the random battles found in a save. A Deed waits to be told: for the map, and the first one also for its turn among what is new (Phase 10A). `goals.js` says "kept, not lost", but loading a save
dropped it. **Reproduced in the live version:** a Deed earned, the game closed before its turn, and it was never announced, nor written into the Chronicle; only the Realm panel had it.
- The save keeps what has not been told. It is written anew from the table when it is opened, so a code from elsewhere tells nothing that was not earned, and nothing in words of its own.
- Tests: meta.phase4; save.campaign no longer excuses this list (it compares every field of a realm before and after saving, at every conquest of two dynasties). 5 mutations, each caught.

## 18D. A region that beat you says so
Left over from Phase 17 (17AK). The card's chance is right over many regions, but not for the one that has just beaten a player: a battle has no dice, and the same army fails there again. The card
said "about 3 in 4" once more, and a player who believed it lost three times in a row.

- **Measured** (`tools/defeatAudit.mjs`): 117 worlds, up to three dynasties each, 49,616 regions at one moment each, every one fought four times by the bot with an army nudged by up to 4 %. Won again,
  as a share of the card's chance, by how much stronger the army was by then:

  | Army Power grown by | 0 | 4 % | 8 % | 13 % | 19 % | 26 % | 35 % | 47 % |
  |---|---|---|---|---|---|---|---|---|
  | after one defeat, later in the campaign | .34 | .52 | .68 | .74 | .85 | .88 | .99 | 1.03 |
  | with army levels bought at once (60 worlds) | .34 | .55 | .61 | .71 | .75 | .77 | .78 | .83 |
  | what the game says | .33 | .59 | .69 | .76 | .82 | .85 | .88 | .91 |
  | after two in a row, later | .19 | .35 | .54 | .62 | .75 | .79 | .92 | .99 |
  | bought at once | .19 | .40 | .47 | .58 | .64 | .66 | .69 | .76 |
  | what the game says | .20 | .42 | .52 | .62 | .69 | .74 | .79 | .83 |

  The rule (`INTEL.defeat`) was fitted to the first 89 worlds. On the last 28, which it had never seen, it is within 0.11 of the middle of the two cases everywhere. A first one, fitted to 30, was off by 0.17:
  worlds differ a lot. Whether other neighbours were held by then says nothing; Sabotage helps little (.31 becomes .42).
- **The defeat card** says "Chance to win the same way again: about 1 in 8" between its advice and Retry. The General who lost is wounded, so it reckons with the best of the others, or with the Captain.
- **The region's card** says "It beat you. The same way again: about 1 in 8" under its own chance, until the army is an eighth stronger (after two defeats a quarter). Both cards say the same.
- **What counts:** an attack lost, watched or not, by Quick Conquest too, and a retreat after half of the War Camp had fallen. Nothing before the first victory.
- **What stays as it was:** the label and all that follows it (bounties, contracts, Quick Conquest, ▲). Retry stays the defeat card's first button. The Regions list keeps the card's own chance.
- Tests: meta.intel, app.battles, meta.phase4, meta.phase5, playtest.fixes, ui.challengePanels. Browser, `panels` (`PANELS_ONLY=defeat`): on a phone an attack lost, tried again and lost again, both cards, a
  reload, and an army that grows until the line goes. The random battles check it too. 38 mutations, each caught.

## 18F. The guide explains a region's card
The Codex had 44 pages and none on the first thing a player reads of every region: what Easy, Fair, Hard and Deadly promise, what Scout and Sabotage do, when a region surrenders. "Choosing a fight" says
it now, second in the list and open from the start, with the odds of a region that beat you (18D). Its numbers come from config, and app.codexTruth asks the game the same questions. 4 mutations, each caught.

## QA
- `npm test`
- `node tools/checkpure.js`
- `node tools/modulepreload.mjs --check`
- `node tools/battleFuzz.mjs --n=3000` (18B, about a minute)
- `node tools/defeatAudit.mjs --seeds=72-99 --jobs=4` (18D, about nine minutes; after a change of the battle rules or of the odds)
- `node tools/check.mjs --only=panels`, and with `--engine=webkit` (18A, 18D); `--only=variety` (18B); `--only=codex` (18F)
- the full `node tools/check.mjs`
