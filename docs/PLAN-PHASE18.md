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

## 18E. What a frame of a battle costs
`tools/perf.mjs` had shown 112 to 136 ms of script a frame in two battles and 15 to 25 in two others. It was the tool's mistake: without a graphics card this browser only notes what is to be painted,
and paints when the script is over, or in the middle of it once too much is noted. All battles are equally fast. The tool says so now where it finds no card.

- **Measured** by reading the canvas back after every call (1440x900, this machine's processor): 23 to 28 ms of painting a frame in a battle, 24 on the map. About three quarters of it is ground that
  hardly changes while the view stands still: terrain 5, mists 5 to 7, the shade around a battle 4, its territory 2 to 5, the sea 1.3. Settlements and squads together 3.
- **Nothing changed in the game.** The mists and the shade are small pictures made larger on every frame (4.7 ms for a full screen; a copy in the screen's own pixels takes 0.4), which a graphics card
  does in no time, and every phone has one. Keeping them in the screen's size would cost a phone memory and gain it nothing. For a computer without a card the way is in docs/BACKLOG.md.

## 18G. A random player, and a message nobody could read
The checks walk the ways somebody wrote down. **`tools/randomPlayer.mjs`** goes the others: real touches, or a mouse and keys, all over the running game in an order nobody thought of; realms from the
first minute to the Crown, battles, challenges, raids and offers in between, the game closed and opened again every other minute. After every step: no error, no NaN, no realm that changed over a reload,
no way that does not lead back to the map, and the text audit of whatever is open. By hand, no part of the deploy (twelve games of five minutes: about twenty minutes).

- **What it found first (live too):** an upright phone showed "Boug..." of "Bought Steel, level 2", and a desktop half of a long one. The line had what was left of the War Council's header. Every check
  had read those words, none had looked at them. The line floats over the lower edge of the list now, beside the prices, and a press goes through it; it takes no row, so no Buy button moves.
- **What it found last:** "Go" (18J). In its last run (12 games, 5541 actions, 381 different controls in 59 places, 1421 panels read) nothing else was wrong.
- **The text audit measures the letters themselves** and no longer the box of their line: five of the six faults of that run were letters that were whole in a row a little lower than their line.
- Tests: `textaudit` buys with real presses and reads the message at every screen and text size.

## 18H. No line across a battle, no strip at its edge
Seen in the random player's pictures. **Reproduced in the live version, in both engines:** the shade round a battle is a picture with the lit arena cut out, and plain colour round that. Where the two met
inside a pixel, that column of the screen was shaded twice or not enough: a thin line from the top of the screen to the bottom. 17 of 21 battles begin with one in view on a phone held sideways, 20 of 21
at 1280x720, 1 to 3 on an upright phone. And at every capture the field shakes: the shade, the mists and the weather shook along and bared a bright strip of up to 6 px at the screen's edge.

- The two meet on whole pixels of the screen now, and the field shakes by whole pixels. What belongs to the screen and not to the land (the mists, Night, the snow) stands still while the land shakes.
- Tests: render.shade, a stand-in canvas that writes down every rectangle laid on it, at six screens and four shakes. 19 mutations, each caught.
- Left as it is: where a piece of the ground happens to end exactly at the screen's edge, up to 6 px of it can miss for a tenth of a second while the field shakes. It is rare, and more ground would be drawn for it on every frame.

## 18I. No box of the browser's own under a finger
A phone's browser lays a box over whatever a finger touches, unless the page says otherwise: Chrome a blue one with sharp corners, an iPhone a grey one, as large as the nearest element that listens for
clicks ([MDN](https://developer.mozilla.org/docs/Web/CSS/-webkit-tap-highlight-color), [React issue 12989](https://github.com/facebook/react/issues/12989)). The game had switched it off for its big
buttons only: every tab, switch, row and label showed it (live too; seen in Chrome, not checked on a real iPhone).

- It is off everywhere. **A press shows in the game's own way:** the big buttons give way as before, every other control dims while it is pressed.
- **The three cards of a Boon showed nothing at all** (live too; found by comparing 667 controls of 48 screens at rest and pressed). The animation that deals them kept its last frame, and an animation
  wins over every other look: no card dimmed, and the chosen one did not lift nor the others fall away, as they were drawn to. They do now. What had lain hidden behind it as well, a card that rises 4 px
  under the mouse, is gone: nothing moves under a press.
- Tests: ui.safari (no rule brings the box back; whatever is left out of the dimming has a pressed look of its own; no control has an animation that keeps its last frame), `panels` on a phone, and
  `phase7`, which looks at every frame of a pick. 13 mutations, each caught.

## 18J. What is to be seen of a button is that button's
Found by the random player on a tablet. The ✕ of a notice has an invisible square of 44 px round it, for the finger. On every touch screen it lay over the last 5 px of a war band's or a Vendetta's gold
"Go": a finger there put the notice away (live too). "Go" lies above that square now.
- The text audit has a rule for it (`taken`: seen from its edges inwards, a control belongs to another one) and reads the notices of a war band and of a Vendetta too. 1 mutation, caught.

## 18K. Hints that lead on, and hints that do not block each other
**Reproduced in the live version with the real pacing.** The checks skip the hints' waits, and with the waits they skipped the fault.

- **Three hints stopped after their first step.** "Build Works in your regions", "Fortify your border" and the Festival's point at a region and go on inside its card: "Tap Build", "Pick Barracks". Such a
  hint waits for a quiet map, and the card it sent the player to ended the quiet: it went the moment the player did what it said. Once up, it keeps its turn on the card of a region of the player's own; a
  rival's card still has the screen for itself.
- **An ignored hint kept the urgent ones away.** One hint is up at a time, and "Build Works" stays until a Work is built. Meanwhile the first war band, the first world event and the first Vendetta came
  without a word, and in battles "Bulwark the target!" waited behind a lesson nobody had followed. What has a clock goes first now, and the other one comes back after it.
- **An urgent hint gives the turn back by itself**, after twelve seconds on the screen at most. A war band's had no end: whoever leaves the defense to the Captain read "Press Go" at every raid.
- On a phone the Festival's words on the card are two, not a sentence over the region's name.
- **The switch of the checks takes away only the wait now, not the rule**, and one check runs at the player's own pace.
- Measured: a hint whose region is out of view waits, and the others waited behind it. After 42 won battles on six continents not one of 152 such regions was out of view, on a phone and on a desktop. (But
  they are once a player has looked at another region: 18L.)
- Tests: app.pacer; `panels` (`PANELS_ONLY=hints`). 20 mutations, each caught.

## 18L. A hint nobody follows ends by itself
**Reproduced in the live version, at the player's own pace.** Somebody who only drags had "Choose how much to send" over the second battle and over every one after it: 170 of 170 seconds, six battles in a
row. One hint is up at a time, and that one waited to be followed. So selecting several, Rally, supply lines, pause and speed, Firestorm and the Marshal were never taught, "Stuck?" never came, and no
leader speaks over a hint. On the map "Build Works" did the same to Fortify, the Festival, the treasures, the Generals, the Bounty Board, the Codex and the Challenges (141 of 155 s, and none of them).
DESIGN §6 has always said "one control per battle".

- **A battle's control has 25 s on the screen.** Left alone until then, it leaves the battle to the player, and the next battle brings the next one. Whoever does what it says, or puts it away, gets the
  next one in the same battle, as before. What is no control (why an order was refused) comes in any battle.
- **Scout has 25 s, Works and Fortify have 40.** The time adds up over the visits to the map and is kept in the save (`state.tutorial.sec`): most visits to an idle game are shorter than that. Only what
  the game cannot go on without waits for ever: the region, Attack, the first drag, the War Council, the next dynasty.
- **On the map the time stands still while nobody is there** (no press, no key, no moved mouse for 20 s). The game is left open for hours, and the hints of two new systems had come, gone and counted as
  read. **And while the player is doing it:** its region's card is open, or Rally waits for its target.
- Whoever watches a battle is there. My first rule counted by the touch in a battle too, and seven more battles showed what that does: a player who finds nothing to capture does not touch the screen, and
  "You can only attack where your land touches theirs" stood for 115 seconds instead of 6, just when "Stuck?" was due.
- **A hint about a region that is not on the screen gives its turn to the next one.** Its bubble is hidden then and its time stands still. Opening a rival's card is enough for that, the map stays where the
  card had moved it, and as long as "Build Works" was out of view nothing else was said (60 s, four others due). On the card of its region it leads on, wherever the name is.
- Tests: app.pacer, ui.hints (the save); `panels` (`PANELS_ONLY=lessons`): two battles on a phone, and a map that nobody touches; (`hints`): the map moved away. 49 mutations, each caught.

## 18M. A war band is explained once
Seen in 45 minutes played on a phone: "A war band is coming! Press Go to defend it yourself, or let your Captain hold it." stood in a battle, and 46 seconds later the same words stood on the map, about the
same war band. They had been two steps, one for each place, and only pressing Go ended both.

- **One step for both places** (F1; F2 is gone). Read in one, it does not come in the other. Its twelve seconds go on where they stopped.
- Tests: app.pacer; `panels` (`PANELS_ONLY=lessons`: a war band during a battle, then the map). 10 mutations, each caught.

## 18N. A power can be cast on a settlement of your own
**Reproduced in the live version, on a phone and on a desktop.** Bulwark protects one of the player's own settlements, and it has no other target. A tap or a click on one called the power off: "Power
cancelled: sending troops instead", and nothing was sent either. A Rally to a settlement of one's own and a Firestorm over one that is being stormed went the same way. Only the keyboard could cast them.
So it had been since the beginning of October: with a power waiting, a drag from a settlement had moved the map, and the correction put the power away as the finger came *down*, before anybody can know
whether that will be a tap or a drag. No check had ever cast Bulwark on the screen, and the players of the checks who can (`tools/battleFuzz.mjs`, the bots) talk to the rules, not to the screen.

- **The power is put away when the drag begins.** A tap is its target. A drag over open ground, or two fingers, move the map and leave it waiting.
- **A slow tap is a tap** (live too). In a battle a finger that stays down for 0.45 s means a supply line, on a settlement of the player's own; everywhere else it meant nothing, and the tap was lost: on a
  rival's settlement to send there, on the target of a power.
- **A Rally with nobody to call is not spent.** With one settlement left it is refused with a word, and still waits for another target.
- **The keyboard and a Raid** (live too). The Outrider's Raid waits for its target like a power, and the first arrow key threw an error; nothing was read out. And "Done." is only said of what was done, not
  after "Bulwark protects your own settlements."
- On the card of a region that a war band marches on, "Go" was 42 px wide (found by the random player on a phone held sideways). It is 44, like every control a finger is meant for.
- The random player compares a realm before and after it was closed: a hint that is over left an empty list behind, which the next loading dropped. It goes at once now. And it no longer takes the very region
  that is being fought over by a hook of the developers', and then reports the error that "Retry" ends in.
- Tests: input; app.pacer; **a new section, `powers`:** every power, cast with taps, clicks and keys, quick and slow, on one's own settlements, on others and with nobody to call. On the live version it
  fails in 30 places. `textaudit` reads the card with a war band. 25 mutations, each caught.

## 18O. What the game tells you to do, done
18N was a sentence of the game's own that could not be followed: the Controls card had promised Bulwark all along. So every sentence that tells a player what to press was done as it says, in the running
game, with a mouse, a keyboard and a finger: the 37 lines of the Controls card, what the guide's 44 pages ask for, the words of the hints. All but these held:

- **The old keys.** Whoever gave Rally, Firestorm, the sizes, the ability, "select all", Pause or Mute another key (Settings > Keyboard controls) was still told the old one by six hints, by the name a
  screen reader reads on the ability's button and by "Sound off: press M to turn it back on". All of them ask the key map now, as the HUD and the Controls card did.
- **A mouse cannot long-press.** The hint about supply lines told it to. "Ctrl-drag (or switch on Auto)" now; a finger still reads "long-press".
- **A trackpad's pinch hardly zoomed.** The first hint of all says "Scroll (or pinch) to zoom". A browser tells of that pinch as a wheel turned with Ctrl held, in very small steps; the game took it for a wheel, and
  fingers twice as far apart made the map 1.11 times as large. Twice as large now, as with two fingers on a touch screen; a real wheel keeps its speed. Safari on a Mac has events of its own for it, and what it
  zooms by itself is the page; the map takes them now. (From their descriptions, which do not agree on every point: it could not be tried here. An iPhone sends them too, beside its two fingers, and nothing
  changes there.)
- **"Space: pause" brought the card back** that says so (live too). A closing card hands the keyboard to the button that opened it, also when a mouse had pressed that button; the next Space then pressed "?" again,
  or, after "Retreat" and "Keep fighting", asked about the retreat a second time. A card that the mouse opened leaves the keyboard on nothing now, as every other press of a mouse does, and Tab still goes on from
  there. Opened with a key, or with a finger (a screen reader), it gives the focus back as before.
- **What makes a region easier** (▲, 17C). The guide named "a General's skill". No skill has ever moved a region's card, which credits its commander by level alone (30 skills at 168 stages of 12 worlds: never).
  What does was neither in the guide nor marked on the map: healing the only General makes some region easier in 48 % of those stages, the Legacy "Veteran Camp" in 43 %, training by a level in 5 %. The guide
  names them now and the map marks them. And the marks wait while the panel they were bought in lies over the map: they ran out after 20 s, with the player still in it.
- Tests: ui.hints, input, app.codexTruth; **two new sections.** `controls` opens the Controls card on the screen and tries every line of it, on a desktop and on a phone; a line without a trial fails, so a new
  one brings its own. `guide` does what no other section had: Muster, and Hold to confirm for both kinds of Demolish, a New Realm over a save and Reset, by finger, mouse and a held Enter. `marks` buys in the
  Generals panel and the Realm panel as well, `options` gives the ability and the sound other keys and reads what is said. On the code before, `controls`, `marks` and `options` fail on just these points.
  `tools/a11ycheck.mjs`: three of its lines about the focus passed with the focus on nothing (the whole page holds the word they look for).
  105 mutations, each caught. The Space above came out of one that was not: with its key taken away the game still "paused", because a card had opened.

## 18P. What the whole text audit found
18G to 18O had each been tried with the part of the text audit they touched. All of it together, on twelve screens and at three text sizes, found what none of the parts had:

- **On the narrowest phones a war band's notice lost its ✕, and "Go" with it** (live too). "The Crimson Legion marches on Brambleborough: arrives in 90 s" with "Go" and ✕ beside it is wider than a phone of 320 px
  at Larger text, or a folded one at any size: the ✕ was off the screen and "Go" half off, for a war band that is on its way. Under 360 px every notice that has a button has it under its words now, as the
  offers do, and the ✕ in its corner. (18A had done it for its own notice alone.)
- **Lines that began with a stray dot.** Two facts are parted by a "·", and where the second went to a line of its own, the dot went with it. Shown on the old code by opening every panel at 14 widths and three
  text sizes: every Deed's reward, a region's "next in 5h 47m" (nearly every phone), the festival's and the wreck's price, what an option can be in the guide, the shared line of a
  challenge, a notice made of several, the step of the founding, a line of the Chronicle. The dot ends a line now (`dotted` in ui/format.js), as it already did in the War Council. A dozen more places say two facts
  like this (the Generals, the Regions list, Boons, Relics, a joining General ...); none of them ever breaks there, and they are as they were.
- **A gold strip under Settings.** On a phone Settings lies over an open region card, and is a little shorter: a strip of the card's gold button looked out below, like a bar that fills. The card is out of sight
  while Settings is open, and back when it closes.
- "Recruitment", bought at Larger text on a folded phone, hung out of the box that says so.
- The audit has a rule for such dots (`dots`). It caught the first try at the festival's button, too: with the dot glued to both sides, name and price were wider than a folded phone's button. Two of the audit's own
  trials were wrong: one bought a power in a realm that had sworn Iron Will, and one measured words that the message of a purchase lay over.
- The whole gate after it: one part of 56 failed, on a trial of its own. `sideways` asked for the hint about Works while another region's card was open; since 18K that hint waits for the quiet map, and since 18L
  for its region to be on the screen. The trial closes the card and goes there first, as a player does.
- Tests: ui.dotted (new; the stand-in page of ui.challengePanels is a file of its own now, ui.standin.js), textaudit, panels.

## 18Q. The hands' checks in Safari's engine
`powers`, `controls` and `guide` had only ever run in Chrome. In the engine of every iPhone browser all of it held but one thing (live too, and always so):

- **A card closed with a finger gave the focus back to nobody.** Safari gives a pressed button no focus, so a card did not know which one had opened it, and VoiceOver was left at the top of the page. The press tells
  it now (`openedBy`). No ring shows round the button: that is the keyboard's. A mouse leaves the focus on nothing, as before.
- `tools/webkit.js`: a second finger that came after the first was played beside it instead of with it, and the first was never lifted: three fingers, one of them for ever. Both pinches passed once that was put right.
- Tests: controls (in Chrome a press that gives no focus is staged, so the deploy sees it as well). 3 mutations, each caught.

## 18R. Every section in Safari's engine
All 36 parts; seven failed. Two faults were the game's (the first is live too, on a desktop, in every browser), the rest the checks' own.

- **"Attack" slid away from under the mouse.** 2.5 s after a new player has opened the first card, the hint "Attack!" comes. On a phone it stands in room that the card opens above the button: the sheet grows upward, and
  the button stays. On a desktop the card hangs from the top, and the same room pushed Attack 99 px down, just as the player may be about to press it. There the hint stands under the card now, on the map, or beside the
  card where a window has no room below, and the card does not move. It was seen because a slow engine measured the button before the hint and pressed after it.
- **A line that began with a dot** (18P) was left: on a folded phone at Large, "Unlocks at Prosperity II / · in 7h 59m" on a region's locked slot. And Shift-Tab, which Safari's engine on Linux calls "Unidentified",
  is known by its place on the keyboard.
- The checks' own faults:
  - The driver told the page how far the wheel stood from its last place, not how far it was turned, and forgot Ctrl.
  - The audit asked whose a point between two pixels was; a press has whole ones.
  - A question that goes after 6 s had gone.
  - "Stuck?" came, a minute into a battle, where the check wanted no hint at all.
  - In Chrome, Tab goes on from the button whose card the mouse has closed. Safari's engine starts at the top of the page once nothing has the focus, whatever a page does (tried in seven ways): asked in Chrome only.
  - A garrison of 100 grew by 2 while the slow engine dragged: the part that was sent is what counts now.
- Tests: playtest (Attack stands still, in every frame from the card's first one; two more windows), ui.works, ui.dialogs (new). 4 mutations, each caught.

## The last gate (2026-12-28, the final game code)
- Chrome: 54 of 56 parts passed, 9550 checks. The other two were the checks' own; the game did what they asked, only later than they looked:
  - `textaudit` (late): what the War Council says after a purchase was looked at once, 0.3 s after the press. It can be read after 75 ms, on a page 15 times slower after 0.41 s. The check waits for it now (it stays for 4 s).
  - `phase7` (desktop): a press of 90 ms on a Boon card lay between two frames of a busy machine, so no frame showed it dimmed. The mouse stays down until one has.
  - Both pass now, `phase7` on a page 6 times slower as well (it failed there every time) and in Safari's engine. 4 mutations, each caught.
- Safari's engine: all 36 parts were run; those that failed pass since 18R.

## QA
- `npm test`
- `node tools/checkpure.js`
- `node tools/modulepreload.mjs --check`
- `node tools/battleFuzz.mjs --n=3000` (18B, about a minute)
- `node tools/defeatAudit.mjs --seeds=72-99 --jobs=4` (18D, about nine minutes; after a change of the battle rules or of the odds)
- `node tools/check.mjs --only=panels`, and with `--engine=webkit` (18A, 18D, 18I, 18K, 18L, 18M); `--only=phase7` (18I); `--only=variety` (18B); `--only=codex` (18F); `--only=textaudit` (18G, 18J, 18N, 18P: all of it, about 13 minutes);
  `--only=powers` (18N; `POWERS_ONLY=phone|desktop` runs one of its two pages); `--only=controls`, `--only=guide`, `--only=marks`, `--only=options` (18O; `CONTROLS_ONLY=mouse|touch`, and
  `CONTROLS_LINE=<pattern>` tries only the lines that match; `GUIDE_ONLY=phone|desktop`; `MARKS_ONLY=desktop|phone` and `MARKS_STEPS=6`; `OPTIONS_ONLY=desktop|phone`)
- `node tools/check.mjs --engine=webkit --only=powers,controls,guide` (18Q, 18R); `--only=playtest` (18R)
- `node tools/randomPlayer.mjs` (18G, by hand, about twenty minutes; look at its pictures)
- the full `node tools/check.mjs`
