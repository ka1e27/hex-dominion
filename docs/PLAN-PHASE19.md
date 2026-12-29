# Phase 19: What could not be read

Status: **done, live since 2026-12-29 07:56 UTC** (begun 2026-12-28; branch `claude/phase19-next`, on top of Phase 18). Lead: the Claude session.

**Why this phase.** Phase 17 and 18 made what the game says true, and made it say what it kept to itself. This one began with a phone in the hand: the numbers a battle is decided by were too small to read.

## 19A. The numbers of the map can be read on a phone
A battle is decided by its troop numbers, and they were drawn in the size of their settlement alone. **Measured** over 323 battles: on a phone of 390x844 83 % of them had numbers under 11 px (the least there is on the map,
DESIGN §7.5a), half at 8 px or less; held sideways 6 to 7 px; at 320x568 98 %. Everything else on the map kept the rule. Live too, since the first version.

- **A settlement's number is 11 px high at least,** larger at Text size Large and Larger (13.75 px). It grows downward, so the roofs stay in sight; two that would touch move apart by a few pixels, each at its own settlement
  still. Where a screen is too low for that (740x310: one battle in ten) all of the battle's numbers are smaller again, as large as there is room for and never under what they were. Over the same battles: upright every one at 11 px or
  more and none touching another; at 740x310 11 px in the middle, where it was 6.
- The numbers of a battle have one size, and a number keeps its place while its digits go: it is as wide as the widest it has shown in this battle.
- **At the edge of the screen it is whole.** The outermost settlement of a battle stands a few pixels from it on an upright phone: in 538 battles 33 numbers were cut there, on a tablet 43. Framing the battle wider would
  have made four battles in ten smaller; the number moves inward instead. When the view is moved by hand and the settlement goes off the screen, its number goes with it.
- **The count under a squad on the march** is 10 px at least.
- **What is said beside a number** ("holds", "falls, 9 short", "War Camp", "Gate", the padlock) looks for free ground now: under it, over it, or beside it, off every number and off the other words, and on the screen. "falls, 2 short" was
  cut at the edge, "War Camp" lay over the next settlement's number (both live too).
- **On the world map** the garrisons of scouted regions have the same least size (they were 6 to 8 px), and the names of regions keep off them. Far out, where a region is a few of them wide, the numbers of the region that is looked at
  come first: a neighbour's name that finds no other place is left out, its own goes further up. They show there on a tablet and a desktop too; so far only a phone did that, and the ring of the weak point went round nothing.
- Tests: render.badges (every battle of three worlds on six screens; the edge; the words; what is drawn). A new section, `numbers` (tools/numbersChecks.mjs), reads what stands on the canvas itself (tools/canvasWords.mjs notes every word
  that is drawn, also in a picture made in advance, and where it lands): a phone upright and sideways, a tablet, a desktop; the first battle, five later ones at both ends of Text size, squads and chips, the edge, the map far out and near.
  44 mutations, each caught.

## 19B. Words over the field stand where they belong
Found with 19A's reading of the canvas; all live too.

- **The strength of a war band on the map** stood outside its own pill as soon as the pill had moved beside the band to keep off a region's name.
- And the pill kept off names only: in 32 of 110 places along their way over scouted land it lay on a garrison's number. It keeps off both now (none of 110); where every place is taken in part, it stands where it hides least.
- **"Captured!"** at a settlement by the edge of the screen was cut, and so were the icon and words of a Boon. Both are whole; the Boon's words go to the left of its icon there.
- Tests: render.warBands, render.edgeWords; the way of five war bands in the section `numbers`. 13 mutations, each caught (three after the checks had been made stronger).

## 19C. One number for what storms a settlement
Several squads that storm a settlement stand on one spot, and the simulation has always fought them as one. On the screen each had a number of its own, over one another and half under the settlement's: how many are left there could not be read.
Now they share one, their sum, in their colour, beside the settlement's own and before the words about it ("holds", "falls, 9 short"). A squad on its way there keeps its count until it has arrived; boats too.

- Tests: render.storms (3), two squads in a storm on all four screens of `numbers`. 14 mutations, each caught.

## 19D. A notice with a button does not move by itself
A check failed once on a busy machine: a real press on a Duel's "Decline" did nothing. Repeated 176 times on slowed-down pages it was lost twice: a rival had begun to speak in the third of a second between the finger's way to the button and the
page's hearing of it, his words pushed the offer down, and the finger met the map (or the offer's words). The game held everything still *while* a finger was down, not on its way. Measured in every frame on four screens, live too:

- a rival's words pushed an offer's buttons down by 76 to 134 px,
- an offer that came while a raid's "Go" was up went in above it: 113 to 134 px,
- news that ran out above a "Go" drew it up by 46 px,
- and on a wide screen an offer made the column wider, and "Go" went 80 px to the side.

All of them are 0 now. What comes goes under the button, what leaves above it leaves its room; the player's own press on a notice closes up as ever, and a column that no longer fits on the screen gives the room up. A rival who finds no
room waits up to 8 s, as he does while a card is open. Where a low phone has no room for a "Go" and an offer (592x280: half of the offer was off its column), the offer leads as before. One thing does push
notices down still: a battle that begins elsewhere, whose row belongs at the top. Rule: DESIGN §7.5; contract: INTEGRATION-NOTES, "The top lane".

- The two checks that had failed: `variety` waits for the press to be heard (it gave it half a second); `controls` measures a battle's speed again where a busy moment has slowed it (2.6 for 3x).
- Tests: `still` in the section `toplane` (`TOPLANE_ONLY=still`, `still-390`): four screens, the button's place read in every frame; the version before fails 26 of its 62 checks. 17 mutations, each caught (four after the checks had been made stronger).

## 19E. A wall that opens stays open, and says so
When nothing on the frontier reads Easy or Fair for a minute and a half, the weakest region there falls into Unrest and its garrisons thin until it can be fought (Phase 11b). **Measured** on 40 worlds, a player at such a wall, half an hour of
play: the region read Fair after about two minutes, began to recover in the same moment, and read Hard again after 10 to 50 seconds; then nothing happened for a minute and a half, it thinned a step, read Fair for 10 to 50 seconds, and so on in
a circle. **It could be fought for 10 to 37 % of the time, and nobody was told when.** Whoever waited for it looked at "Hard". Live too, since the first version of the rule.

- **It stays as thin as it took,** until it is attacked or another region reads Easy or Fair; then it recovers as before. On the same 40 worlds it can be fought all of the time. A region whose General has gone elsewhere reads Hard meanwhile: it waits,
  and thins on only after the whole minute and a half.
- **It is told:** "▲ Corworth is easier now: Unrest has thinned its garrisons.", with the ▲ on the map that a purchase gives. News that comes in a battle has its mark on the map after the battle.
- Its card says "have thinned", no longer "are recovering" at the moment it opened (or "are thinning" at the most that it thins). The guide says the same.
- **Found on the way:** the Unrest's line went into an open card at once, also under a press: "Attack" slid 45 px away under the held mouse button. The card follows within a second now, never under a press; the same for Quick Conquest's button.
- The pace is the same (`tools/campaign.mjs --policy=human`, 32 worlds, the first hour: 28 battles, 1.6 to 1.8 minutes of longest idling before and after): the simulated player attacks in the second a region turns Fair. People do not.
- Tests: `meta.unrest.test.js` (7; five of them fail on the version before), step 7 of the section `marks` (`MARKS_STEPS=7`; 14 of its checks fail there). 17 mutations, each caught (two after the tests had been made stronger).

## 19F. A surrender is seen, and is a choice
A region three times weaker than the army offers its surrender. **Measured** on simulated playthroughs it happens one to five times in each. Two things were wrong with it, both live and as old as the game:

- **It was not to be seen.** The map said "Easy" of such a region, as of any easy one; only its card and the Regions list told. The map says **"Surrenders"** under its name now, and so do the card and the list: one word for it everywhere.
- **It was no choice.** DESIGN 4.8 calls it one ("the instant win, or fight for the full bounty"), and a hint said "or attack for crowns!". But the card put "Accept Surrender" in the place of "Attack": the other two crowns of such a region could
  never be won. The card has **"Fight"** beside it now, and says what each earns: "Surrender: 1 crown. Fight: up to 3, +25% bounty each". Not where there is nothing to choose: behind mountains, or on a region taken back whose crowns are paid.
- **A purchase that brings a surrender is told,** also of a region that wears the ▲ already: "▲ Corworth would surrender to you now, 2 more are easier".
- **Found on the way:** whoever bought several upgrades in one visit to the War Council was told only of what the last of them had made easier. The notice tells of the whole visit now.
- And the list went on saying that a region would surrender while its battle was being fought, which its card has not done since 17L.
- Tests: `render.labels`, `ui.regions`, `ui.crowncopy`; step 8 of the section `marks` (`MARKS_STEPS=8`), whose version before fails 16 of its checks. 22 mutations, each caught (one after its check had been made stronger).

## 19G. Every General's skill does something, and Generals hold while nobody is there
**Every path through every General's skill tree was tried by a script** (does the pick change anything at all that the General brings?). Not all did, live and since the Generals exist:

- the Champion's "Steward retakes at 1.3x odds" (level 4): his style does that already;
- the Oracle's "Steward calls Firestorm" (level 4): so does hers;
- "Steward thinks faster" picked a second time (a Mercenary's level 8);
- the Outrider's "Raid squads ignore tower fire" picked a second time (level 6).

A pick is permanent, so each was a level lost. **What to put there was measured:** raids of simulated realms fought unattended, each once with the skill and once without.

| skill | raids held, without -> with it | won only with / only without |
|---|---|---|
| thinks faster (Oracle, level 4; 292 raids) | 69.5 -> 79.1 % | 43 / 15 |
| thinks faster (Champion, level 4; 292) | 63.7 -> 71.9 % | 49 / 25 |
| sees 4 s further (Oracle, 684; Champion, 684) | 74.5 -> 75.1 %; 68.0 -> 70.5 % | 18 / 14; 26 / 9 |
| retakes at other odds (Champion, 392) | 71.2 -> 69.9 to 71.7 % | nothing to tell from chance |

- The Champion and the Oracle get "Steward thinks faster" at level 4. Picked again it counts again (as many raids held, 3 % more of the settlements kept).
- The Outrider's sixth level offers what his second left out. Picks are kept by their place, so whoever had a dead one has a working one now; no save loses anything.
- **Generals hold while the game is closed.** DESIGN 10.10 always said so; the code let the Militia Captain hold every raid of an absence. It is the free General nearest the region now, as in a live raid, or the Captain when all are wounded and under Lone Banner.
  Measured on 8 hours away (seeds 11-18): 0.67-0.93 regions lost with the Captain, 0.40-0.67 with a Marshal of level 1, 0.27-0.60 at level 10.
- **Found on the way:** a war band already on its way when the game closed was counted as an ordinary one, also the gentle first raid of a realm (0.6 of the strength) and one that Deserters had thinned (0.7): 50 % to hold instead of 84 %.
- **Who holds is named.** The notice and the card of a region under attack said "your Captain holds it" also when a General did: "Marshal Hadric holds it" now. The odds on the card of a region that a band marches on are the odds of whoever will hold it; they were the Captain's.
- Tests: `meta.generals` (every path of every tree), `meta.frontier`, `app.raidNotice`, `battle.abilities`; the section `frontier` reads the card. 19 mutations, each caught (two after a test had been added).

## 19H. What a region gives can be seen before it is taken
DESIGN 3.5 says that perks "are shown with an icon on the map" and that they make "the choice of which frontier region to attack next meaningful". They stood on the region's card only: to compare ten regions, ten cards had to be opened.

- **The perk's sign stands on the label** of each region that can be attacked, before its difficulty, and beside its name in the Regions list (whose spoken sentence names it). On a phone's map the same 230 chips and 402 names are drawn as before.
- **The Codex has a page "Region perks":** each sign, its name and what it gives, and the Throne; open from the start.
- The pickaxe and the horse were hard to tell at 14 px: redrawn in the shapes of the map's signs.
- **The Scout report names the leader** (DESIGN 5.7 promised it): "High Seer Selavane. Defensive: strikes when you overextend". And the Amber Horde's line no longer says "fast": its squads march like everyone's.
- **The design text was held against the code, number by number.** Some twenty statements in DESIGN.md were out of date (region sizes, par times, the bounty, Walls and Militia Hall, which lesson comes in which battle ...). The code is right in all of them, each measured or tuned later; the text is corrected.
- Tests: `render.labels`, `ui.regions`, `ui.bonuscopy`, `meta.intel`, `ui.intel`; `variety` with `VARIETY_ONLY=signs`. 18 mutations, each caught (two after the tests had been made stronger).

## 19I. What the mouse lies over answers
DESIGN 7.4: "Hover: settlements and regions lift/brighten". Regions did; a settlement of a battle only while a power was being aimed. Under a mouse it stood in no other light than its neighbours, and only the pointer became a hand.

- A settlement brightens under the mouse, the ground round it and its walls.
- **Found on the way:** the light stayed on when the mouse went from the map to a panel or a button, on regions too (since the first version): the last region it had crossed went on glowing. It goes out now.
- A finger leaves no such light, as before.
- Tests: a new section, `hover` (`HOVER_ONLY=mouse|touch`), reads the picture itself. 5 mutations, each caught.

## Checks that judged too early
The whole gate, three sections side by side, failed in four of 57 parts, and the next run in four others; alone each passed. Each was looked into, and none was the game's:

- `marks`: the place of "Attack" was read while the card was still sliding in, so the press lay beside it. Seen again on purpose, with ten busy loops beside the browser. It waits until the card stands, and says what moved.
- `marks`, `toplane`: they gave a page 0.3 to 20 s for something it did later. They wait for the thing itself now, up to a minute.
- `robust` step 9 read the pictures 2.5 s after they were lost; it goes on looking for 6 s.
- `sideways` took a notice on its way for one that lies on a button. What lies there still does so after a second.
- `controls`: the finger of a busy machine lay still for over 0.45 s before it moved, which means a supply line. It drags once more, up to three times.

- `toplane` in Safari's engine: a finger is a mouse there, and it lay on the very notice that was to run out. A notice under a mouse stays, so it never went.

The quick way to see such a check fail: a few busy loops beside it (`node -e "for(;;);"`).

## QA
- `npm test`, `node tools/checkpure.js`, `node tools/modulepreload.mjs --check`
- `node tools/check.mjs --only=numbers` (19A; `NUMBERS_ONLY=390x844|740x310|768x1024|1280x720` runs one of its four screens)
- `node tools/check.mjs --only=toplane` (19D; `TOPLANE_ONLY=still`), `variety`, `controls`
- `node tools/check.mjs --only=marks` (19E and 19F; `MARKS_STEPS=7,8`)
- `node tools/check.mjs --only=hover` (19I)
- `node tools/check.mjs --only=frontier` (19G), `variety` (19H; `VARIETY_ONLY=signs`)
- the full `node tools/check.mjs`
