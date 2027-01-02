# Phase 25: The map at your hour, and rivals with a move of their own

Status: **in work, started 2027-01-02** (branch `claude/phase24-next`, on top of Phase 24). Lead: the Claude session.

**Why this phase.** Phase 24 was about numbers. This one is about what a player sees and feels who opens the game for five minutes, several times a day.

## 25A. The light of the day
The map looked the same at every hour. It now takes the light of the player's own clock: as painted by day, golden in the evening, rose at dusk, moonlit at night, and from dusk on every settlement is lit (DESIGN 7.3a).

- **How dark a night may be** was measured, not chosen. The first one (every colour times 112, 130, 190) looked best and halved how far the factions' colours are apart: the nearest pair 11 where the game's own bar is 15 (24 by day). People play in the
  evening, so that would have been the game's usual face. The night is now as dark as that bar allows (160, 174, 220), and a test holds every quarter of an hour to it.
- **Battles are fought by day.** The night lifts while the field lights up and the rest of the map dims, and comes back in the 300 ms in which a battle is left.
- What is written and what sparkles is drawn after the light: names, odds, garrisons, coins. For that the fog is now drawn before them, not after.
- Cost: 17.4 ms a frame at night, 17.1 by day (phone at three times the pixels, painted without a graphics card, in alternating blocks).
- The clock is read every 20 s, and at once when the page comes back: a phone put away at noon wakes to the evening.
- A page opened with `?dev=1` is at noon whatever the clock says, or at `?hour=`: no other check depends on when it runs.

Checked by `render.daylight.test.js`, `ui.options.test.js` (12 rules undone one by one, all noticed) and the browser section `daylight` (the real clock on the title, waking at another hour, the switch by real presses and after a reload, High contrast and a colour preset, the way into
and out of a battle), in Chrome and in Safari's engine.

Beside it in Settings: **"Effects" stood at the far left for "Full"**, where every other slider has its least. It is turned round: Minimal, Reduced, Full.

## 25C. Each rival has a move of its own
**What was there.** The three rivals of a first dynasty differed on paper. Measured on real campaign states (six seeds, two dynasties, the fights a player would pick): the Crimson Legion and the Amber Horde fought alike, 37 to 55 small raids a fight, the largest
a seventh of their men; the Violet Covenant sent 20 and was otherwise nothing but thicker walls. The Ashen Host, the Sea Kings and the Usurper each have a trick one plays against. These three now have one too: the **Charge**, the **Eye**, the **Riders** (DESIGN 4.6).

**Held to:** played well, a fight is won as often as before and takes no longer. The same states with and without the move:

| | won before | won now | seconds before | now | raids a fight before | now |
|---|---|---|---|---|---|---|
| Legion, regions | 96 | 96 | 103 | 114 | 44 | 23 |
| Legion, capitals | 93 | 100 | 187 | 184 | 84 | 37 |
| Covenant, regions | 92 | 93 | 176 | 170 | 23 | 24 |
| Covenant, capitals | 86 | 95 | 222 | 225 | 32 | 34 |
| Horde, regions | 89 | 89 | 110 | 98 | 53 | 25 |
| Horde, capitals | 85 | 78 | 162 | 151 | 108 | 48 |

(In 100 fights; 71, 14, 61, 21, 106 and 27 fights.)

**What had to be corrected on the way.**
- The Riders on top of the Horde's old raids were far too much (90 won became 57). Between two moves the Legion and the Horde now raid one at a time.
- The Eye made every siege 20 to 50 s longer. All their other walls are now weaker than before (×0.8), it is blind after the settlement under it falls, and it closes over the last one.
- **A General left alone with an attack did not hear the horn.** A Militia Captain's fights against the Legion fell from 65 won in 100 to 24. Three things mend it: the Steward looks at once when a move is called, counts the called men, and sends the men of a settlement
  that nothing can save out to strike; the Charge never falls on a War Camp; and the first one comes after 20 s. Now 46 to 51; against the Horde a Captain wins more than before (32 to 40), against the Covenant the same. A General of level 4: 56 to 65, 25 to 26, 31 to 42.
  Three further rules for the Steward changed nothing in 200 fights each and were taken out again.
- Two scenarios had to be set again for it. *Many Fronts* begins with one more level of each army upgrade and asks 90 s for its third star: three battles at once take 69 to 76 s, two 76 to 88, one after the other 99 to 111. *The Gatekeeper*'s third star asks 145 s (150):
  a weaker army now just made it.

Checked by `battle.rivalMoves.test.js` (13 tests; 33 rules undone one by one, all noticed) and `meta.intel.test.js`; the hints by `tools/hints.mjs`.
