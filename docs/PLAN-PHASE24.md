# Phase 24: The numbers the game gives you are true

Status: **in work, started 2026-12-31** (branch `claude/phase24-next`, on top of Phase 23, which is live as `main` dc262d5). Lead: the Claude session.

**Why this phase.** Phase 23 measured what each upgrade is worth in real fights and found that the region card's Army Power said something else: Muster, the card's favourite, won next to nothing. "Best value" named it most often. So the
numbers a player goes by were put to the test one after the other: what an upgrade is worth, what a General is worth, what an attack's chance is, what a raid's is. Each was measured in real fights first, then the formula (or the thing itself)
was changed, then it was measured again on worlds it had never seen.

## 24A. What Muster is good for
Muster's troops are in the camp when a fight starts. An attack is decided by what an army makes and how strong each troop is, so a level of Muster wins +1.3 attacks in a hundred where Steel wins +7. In a defense its larger militia is as good as
any other upgrade (+10 in a hundred with the Militia Captain). Making the camp fill faster was tried and did not change that. So Muster stays what it is, and says it:
- the War Council: "More troops in your War Camp, and a bigger militia in every region you hold", "+N% War Camp and militia" (a test holds both to what the upgrade does);
- after a lost attack the tip names Steel or Armour, after a lost defense Fortifications and Muster;
- the coach no longer sends a player who cannot win on to Muster.

## 24B. The region card counts what an army makes
The card (`meta/cardOdds.js`) was written anew: one ratio, Army Power against Region Strength times what the place is worth, and label, chance and surrender all go by it.
- Army Power: the troops an army starts with, those it makes in the time a fight takes, those Levy brings, Firestorm's kills, Bulwark's cover; each troop at attack x defence. A Region's Strength is made the same way.
- The General counts as a whole, by kind and level, not by adding up their passive.
- Every number is fitted to real fights (`tools/labelFit.mjs`). A third of the fights were fought again with the army's upgrades, powers, Boons, Relics and General moved at random (`tools/labelAudit.mjs --shake`): in a campaign everything grows
  together, and only such fights tell what each thing is worth by itself.
- Surrender asks for 5 to 1 from a rival and 15 to 1 from the Free Folk (it was 3 to 1 for all, on another ratio). Tried in campaigns of 8 worlds with 10, 15 and 24 for the Free Folk: the hours per dynasty stay the same (1.06 to 1.2), the
  surrenders go from 3 in the first dynasty to 5 to 9 in the later ones; nobody is ever stuck. Old Alliances (Legacy) brings the Free Folk's 15 down to 10, the Crown of the Reeve (Relic) to 7.

**Two cards.** One card for everybody was fitted first and was wrong about the Free Folk, whichever way it was turned: they never come for you, so what you make meanwhile counts for less, and how good each troop is for far more. So a rival's
region and one of the Free Folk have their own numbers in one shape (`DIFFICULTY.rivals`, `DIFFICULTY.freeFolk`). Fitted to 368,635 fights on 118 worlds, the challenge factors to 286 Dailies and scenarios.

The same four worlds, which neither card had seen, played with the live version and with this one (two players each, every dynasty to the Crown):

| | live version: said / won | now: said / won |
|---|---|---|
| the fights the players chose (1,386 / 1,235) | 90 / 85 | 93 / 93 |
| of these, Fair | 75 / 65 | 75 / 71 |
| of these, against the defensive rival | 89 / 75 | 91 / 86 |
| every region on the frontier (3,409 / 3,445) | 70 / 67 | 67 / 66 |
| how far off on average, per tenth of the scale: chosen / all | 4.9 / 2.6 | 1.0 / 1.4 |

Known and left: at the Throne of Ages (100 fights called Easy: said 94, won 78) a patient player wins nearly all and a hasty one few; the card cannot know which one is playing. The defensive rival's Easy regions are still said 5 too high.

**What each upgrade is said to be worth, and is.** The same 298 fights, each fought again with one upgrade raised for a third of the gold the army had cost (more wins in a hundred, said / won): Levy +20 / +19, Steel +9 / +11, Armour +9 / +10,
Firestorm +8 / +6, Recruitment +6 / +11, Bulwark +2 / +2, Muster +1 / +1, Rally and Forced March 0 / +1, Logistics 0 / +5 (in 75,000 fights of their own its march speed was worth no more than a point or two, so it is left out).
Firestorm was said +13 and won +3 until the card knew that it cannot burn more troops than stand where it falls. That one number helped more on unseen worlds than any other shape that was tried (levels that count less and less; a Firestorm
apart from the army's strength).

**"Best value"** names the upgrade that raises this Army Power most for its gold, so it follows by itself: Muster, its favourite before, is hardly named any more.

Army Power is counted differently, so what an older save remembers of lost attacks compares with nothing now: the card leaves those out (`state.intel` has them under a new name, `beatenAt`) and says nothing rather than something wrong.
The size of the number is as it was early in a dynasty; late it runs up to three times as high.

## 24E. Every General is worth taking along
The same fights, led by the Militia Captain and by each General (1,499 fights the Captain wins half of): more wins in a hundred at level 1 / level 10.

| | before | now |
|---|---|---|
| Gravewarden | +22 / +36 | as before |
| Marshal | +16 / +32 | as before |
| Violet Oracle | +14 / +26 | as before |
| Crimson Champion | +3 / +7 | +20 / +32 |
| Amber Outrider | +4 / +6 | +13 / +22 |
| Admiral (by the sea) | +1 / +3 | +15 / +25 |
| a mercenary | +5 / +12 | as before |

Stronger one-time abilities hardly changed that (a Raid of twice the size, a Charge of twice the strength: a point or two). What decides a fight is how many troops there are and how strong, all through it. So the three weak passives became of
that kind: the Champion gives all your troops +25 % attack in an attack (it was +4 % for squads storming a settlement), the Outrider +20 % troop growth beside the march speed, the Admiral +25 % troop growth by the sea beside the safe lanes.
Abilities, skills and levels are as they were. The card and the battle use the same numbers, and the General it proposes is the one with whom its own chance is best.

## 24D. The odds of a raid are true
The card of a raid and the absences go by `battle/defenseEstimate.js`. Of raids on real realms the Militia Captain was said to hold 69 in a hundred and held 50; in person it said 88 for 75. Now the odds count the troops both sides make until it
is decided, how good they are, Towers and the keep apart from the other settlements, how many settlements there are, and who leads the defense: the Captain, each General by kind and level, or you. Fitted to 66,622 raids on 88 worlds
(`tools/raidAudit.mjs --fit`); on worlds it had not seen every group is within a few points (log loss 0.431 before, 0.386 now). The card shows what was true all along: the Gravewarden (94 in a hundred) and the Marshal (81) hold best, the others 71 to 77.
Absences go by the same odds and stay as gentle as they were (0.3 to 0.75 regions lost in 8 hours, 12 worlds, before and after).

