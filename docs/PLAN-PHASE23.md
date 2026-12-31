# Phase 23: The game teaches what wins, and battles start at once

Status: **done and checked 2026-12-31, live since 14:01 UTC that day** together with Phase 22 (`main` dc262d5; branch `claude/phase23-next`, on top of Phase 22). Lead: the Claude session.

**Why this phase.** The user asked for ten more hours of work. Before anything was built, the game was asked what decides a fight, by playing the same battles with one thing taken away at a time, and two fresh critics played it: one the first
hour on a phone, one the middle and the late game.

## What decides a fight
The same attacks from real campaigns, fought by a careful player and by a beginner, each with one habit taken away:

| | fights won |
|---|---|
| a careful player | 92 % |
| ... who never uses a power | 34 % |
| ... who sends from one settlement at a time | 63 % |
| a beginner who sends from one settlement at a time, no powers | 4 % |
| ... from several together | 31 % |
| ... from several together and with every power | 87 to 90 % |

Two habits win battles: several settlements at one target, and every power as soon as it is ready. The game taught neither well: the hint for the first was about selecting ("Click your settlements to select several"), three of the five powers had
no hint at all, and the card after a defeat never said that three powers had stood ready all along.

## 23A. Rally stays as it is
Rally looked weak: a careful player wins 59 % of 223 hard fights without it and 61 % with it, and making its squads 1.15 to 1.5 times stronger changes that by a point. That player sends from everywhere already, by hand. For one pair of hands (one
order every 1.5 s, 101 fights) Rally does not win more either (87 % both ways), but the fight takes 119 s instead of 159 and 23 orders instead of 34; for a beginner who sends from one settlement at a time it takes 10 % to 24 %. So it is what its
card says, one press instead of many, and it helps most whoever needs it most. Making it stronger would add 0 to 4 points and take that away from nobody but the balance. No change.

## 23B. The game teaches what wins
- **Every power has its hint**, in the first battle where it helps: Levy as soon as it is ready ("fresh troops in every settlement you hold, at once"), Forced March while squads of yours are on the road, Bulwark while a settlement of yours is under
  attack. Levy comes first, it is worth the most. They are lessons like Firestorm's: 25 s, one a battle, and gone for good once the power is used. The two that wait for a moment stay 4 s after it (squads arrive one by one, and a hint must not blink).
- **"Attack together"**: the hint about selecting several settlements says what it is for before it says how.
- **The defeat card names the powers that stood unused**: "Never used: Levy and Firestorm. Powers decide most battles: use each as soon as it is ready.", or with one, what it would have done ("Levy was ready and never used: it brings fresh troops
  to every settlement you hold."). Only after 30 s of battle, only powers the player could have used, Rally only after a capture, Bulwark only if the enemy struck one of the player's. With that line the card does not guess
  beside it ("Upgrade Muster or Steel ..."); what the battle itself showed (the fort that cost most, the settlements lost at home) still comes first.
- **Found on the way:** the hints and the pause's "Stuck?" line named powers under Iron Will and on Holy Ground, where there are none. They ask the same question as the buttons now (`usablePower`).
- The guide says both: "Sending troops" has a line on attacking from several settlements, "Powers" that they decide most battles.
- Tests: ui.hints (every power has its lesson, their order, their moments), app.defeatTip, ui.challengePanels, app.pacer; the hint tour (`tools/hints.mjs`) plays a third battle with all five powers bought and follows each hint.

## 23C. What two fresh critics found
One played the first hour on a phone, the other the middle and the late game. Each finding was looked for in the running game or measured before anything was built.
- "The deep battles begin with one to two minutes in which nothing can be done", "after the first evening every farmers' region is the same": 23D and 23F.
- "Late in a dynasty the powers are a drum roll": 23G.
- What the first hour showed on the phone: 23E.

## 23D. Garrisons start full, never overfull
**Measured** (six worlds, dynasties 1 to 7, 1,686 fights): a garrison grew by the same share with every step away from the first village, whatever its settlement can hold. In the deep regions it started at 8 to 19 times its cap and had to bleed
down to it before any attack made sense: in a capital 37,800 troops stood on the field at the start, the player's first attack came after 97 s of a fight of 281 s.

**The rule** (`battle/garrison.js`, one for the arena, the Scout report and the region card): garrisons grow with depth until they are full, and never start fuller than their settlement can hold. A capital starts with 4,460 troops, the
first attack comes after 45 s, the fight takes 199 s. What a cut or a raise does to a garrison (Sabotage, Plague, a holy guard, the Kingslayer's keep) counts after the cap: a cut is always felt.
- That made the deep regions easier in the plain sense, so their settlements hold more with each step (`ENEMY_SCALING.capPerDepth` 1.1 to 1.3; the war bands of a raid keep 1.1). It was set by the length of a campaign, not by the odds.
- The special battles keep their shape: a risen barrow's troops, the Throne's own caps. A battle saved before this rule goes on as it was: its Risings are counted from what the keep holds, not from the overfull garrison it began with.
- One place keeps the old start: the raider's own settlements that lie beside a region under attack (`battle/defenseArena.js`), because raids keep all their numbers.
- Gone with it: four constants that estimated how much of an overfull garrison "really counted" when it was cut.
- **The odds were fitted anew** to 110,797 fights on the new rules (23D, 23F and 23G together; 72 worlds, dynasties 1 to 7, the Crown, Ascension). On worlds the fit had not seen, 3 of 158 kinds of fight are off target; with the old numbers it was
  7 to 17 of about 155 for each twelve worlds. Easy is won 94 % (the card says 95), Fair 74 (74), Hard 49 (49), Deadly 15 (16).

| eight worlds, a patient player | D1 | D2 | D3 | D4 |
|---|---|---|---|---|
| before: hours (median), battles, won | 1.12 h, 31, 93 % | 1.38 h, 32, 92 % | 1.36 h, 32, 95 % | 1.40 h, 32, 97 % |
| now | 0.98 h, 30, 94 % | 1.19 h, 31, 93 % | 1.19 h, 32, 96 % | 1.27 h, 31, 98 % |

As many battles, won as often, in about a tenth less time: what is gone is the waiting for overfull garrisons to drain.
- **The Swift crown's times were measured again** (`game/config/crowns.js`): shorter fights had made it a gift at capitals (72 % instead of 33 % for the bot). Tiers 3 to 5 now 1:55 (was 2:16), deeper 2:10 (2:44), capitals 2:55 (3:27): about half again.

## 23E. What a newcomer's first hour stumbled over
A fresh player (an agent that knew nothing of the code) played the first hour on a phone. Each finding was reproduced first; these were real:

1. **The map's home view hid the odds.** From about the seventh region on, the view that shows the whole realm is zoomed out past the point where the regions' signs (label, odds) are drawn: 74 of 96 views with 7 to 14 regions, and all 155 with
   15 or more, on every phone and on a tablet upright. Now the home view never goes below that zoom (`SIGN_ZOOM`): a realm too wide for the screen is shown around the region just fought for (else the one won last), with as many attackable
   regions as fit. Over twelve worlds: 5.5 to 8.1 attackable regions in view, never none, on every screen size; on a computer nothing changed. The whole realm is a pinch or "Watch your conquest" away.
2. **The supply-line hint stopped half way.** Once Auto was switched on it still said "switch on Auto". It now says what comes next: drag from a settlement of yours to a target.
3. **A press on the gold bar's buttons under an open panel only closed the panel.** It now closes the panel and does what the button says, with one press. Everything else beside a panel still only closes it.
4. **A merchant's or a wanderer's offer came over a battle** and covered 366x126 px of a phone for up to 90 s. Offers now wait for the map (6 s after the battle ends), their time standing still meanwhile. A raid's notice stays: it is urgent.
5. **An attack begun by mistake cost a defeat** (streak, wounded General). While nobody has marched and no power was used, Retreat now reads "Call the attack off?", and nothing is lost; a region in Unrest, which an attack calms, goes on thinning as it was.
6. **"Region lost" did not say why.** The card now names the powers that stood unused all along or, if they were used, attackers who were plainly more (by 15 %), with what helps next time (a General only if none led).
7. **"Win a battle to choose your first Boon"** was not true of an Easy win. It says "a battle marked Fair or harder".

Looked at and left: a green forecast can still fail when reinforcements arrive (it says what happens now); a region lost costs its income until it is retaken, nothing more (by design); the first raid came at 32 minutes instead of 22 to 25,
because the clock counts only the time the game is on the screen. "Idle income is small beside the bounties": over a played first dynasty it is 30 % of all gold (248K of 828K), in the second 43 %
(296K of 692K), before anything earned while away; bounties are meant to pay for the next step (51 s of income each), so nothing was changed.

## 23F. The Free Folk strike back
**Measured:** in the first dynasty a passive region is won by whoever keeps sending; nothing the player owns is ever in danger there, so holding a settlement, Bulwark and reinforcing are first needed against the first rival.

**The rule** (`battle/strikeBack.js`, `STRIKE_BACK`): from the second ring on, five seconds after the player takes the first settlement, the keep calls its men to arms, and three seconds later half of them march on the weakest settlement the
player took. Once a battle. Storm the keep in time and nobody marches; while they are out the keep stands half empty. The player sees "To arms!" over the keep, hears a horn, a Reeve says a line, and the first time a hint says both answers.
- Measured on the real code (six worlds, the same fights before and after): a careful player wins 62 to 60 % of 98 fights in the first dynasty and 52 to 51 % of 106 in the second, in the same time. A beginner who sends from several
  settlements and uses powers wins 92 % of the 52 fights a person would pick, as before; without powers 17 to 25 % (the keep stands half empty). A settlement of the player's is lost at least once in 65 to 88 % of the battles instead of
  17 to 44 %.
- The region's card and the Codex say it ("The Free Folk strike back once").
- **Found on the way:** the lines a leader says inside a battle did not listen to "Leader voices: off", and could come over a hint. Both are kept now, as on the map.

## 23G. A power's wait stops at half; from there it grows stronger
**Measured:** every power gets a level for each region of its resource and from the War Council, and each level shortened its wait by 4.5 % without end. By a dynasty's end the levels stand at 25 to 57: each power came back every 3 to 9
seconds, Forced March and Bulwark never ended, and the last third of a dynasty was 14 casts and 19 orders a minute. The same army in slower hands (one cast every six seconds) won 75 % of those fights instead of 96 %, in 241 seconds instead of 143.

**The rule** (`battle/powerLevels.js`, `POWERS.cooldownFloor`): the wait shrinks to half its base (level 15) and no further. From there a level makes the power stronger: Firestorm and Levy by what the shorter wait would have been worth, Forced
March faster, Bulwark longer. Rally calls more of each settlement with every level from the first on (it had nothing but its wait to grow): half at first, 56 % at level 7,
62 % at 15, 79 % at 57, never more than 85 %, so that it empties no settlement.

| the same 63 fights of the last third | casts a minute | fast hands win | slow hands win |
|---|---|---|---|
| no floor | 14.0 | 94 % | 75 % |
| **floor at a half** | 10.4 | 89 % | 83 % |
| at 0.6 | 9.4 | 87 % | 79 % |
| at 0.7 | 8.1 | 87 % | 79 % |

## 23H. Something new in every dynasty
**Measured** (eight worlds, seven dynasties): the first dynasty shows 19 to 24 new things (rivals, kinds of region, powers, ...), the second 3 to 5, the third to sixth 0 to 4; on seven of eight worlds the fifth had nothing new at all.
Archipelagos were a roll of one in three at every founding from the third on, so about three players in ten had never seen the sea by the end of their fifth. The Crown of Ages, the end of the tale, was offered with the seventh, after more than six hours.

- **The first archipelago comes for certain**, at the first founding that can have one (dynasty 3); whoever is past that without having toppled the Sea Kings gets it at the next founding. After it the roll decides, as before. Realms in progress keep
  their maps (whether one is an archipelago is stored in the realm).
- **The Crown is offered from dynasty 5.** Six worlds, each played on from the same realm at 5, 6 and 7: the computer's patient player topples the Usurper at the first try each time, after 1.4, 1.0 and 1.1 hours of that dynasty. After the Crown every
  founding can take a level of Ascension, and each of the ten has a rule of its own: there is always something new from there on.

**Looked at and left:** "the last third of a dynasty is a formality". True of the odds (six worlds on the final rules: every fight of it won, 90 to 100 % before it), but it is also the shortest third (10 to 16 minutes of a dynasty's 43 to 70 spent fighting) and a region in five gives up without a
fight there. One great battle instead of the last ten would take away the gold, the Boons and the Generals of those capitals; not built.


## A second reading
A reader who had not seen the work before went through 23D to 23H and found, all mended before anything else was built on them:
- A Barrow Keep or Throne battle saved by the older version would have raised Risings four to six times too large, because its keep had begun overfull (23D).
- Rally's share grew without end and emptied every settlement from level 51 on; it now closes on 85 % (23G).
- Calling an attack off calmed a region in Unrest, though "nothing is lost"; it goes on as it was, also after a reload (23E).
- "The war band was the stronger" counted the raider's settlements next door too and advised a General where one had led; it says "They were more" now (23E).
- Texts that said Rally sends "half", and a document that claimed one garrison rule everywhere (the raider's own settlements beside a region under attack keep the old one).

## 23I. A rival's words and a long notice
The hint tour found it on the narrowest phone held sideways, with Larger text: after a battle "+2 Renown · Marshal Osric reaches level 4 · ..." takes four lines, and a rival who spoke at that moment stood partly over it. Where the two have no
room together on a low screen the words now wait until the notice has gone, as they already did for a notice with a button; and a second rival waits until the first has finished. (The words slide to their place from where the last ones stood, so
the room is judged by where they will stand, not by where they are: the first version of this missed that, and the tour found it again.)

## What the upgrades are worth (measured, nothing changed)
2,143 attacks of 26 campaigns (four dynasties each), each fought again with 35 % of the gold spent so far put into one card:

| | more fights won | what the region's card promised |
|---|---|---|
| Levy | +14.6 | +8.8 |
| Recruitment | +7.5 | +4.6 |
| Steel, Armour | +6.9, +6.8 | +6.4, +6.5 |
| Firestorm | +4.7 | +3.0 |
| Logistics | +3.7 | 0 |
| Bulwark | +3.0 | +1.6 |
| Forced March | +1.6 | +1.2 |
| **Muster** | **+0.4** | **+8.4** |
| Rally (its levels) | 0.0 | +1.8 |

(in points of a hundred; each is right to about 0.7.) So the card counts the War Camp's first troops far too high, and "Best value" in the War Council, which goes by the card, names Muster two times out of three. The troops an army *makes* in a
battle of two minutes are many times those it starts with: even four times as many per level of Muster won only 4 fights in a hundred more.
- **Tried:** a player who follows an honest "Best value" (Levy most of the time) takes 1.07, 1.17, 1.21 and 1.20 hours for the first four dynasties instead of 1.02, 1.21, 1.27 and 1.26 (eight worlds). No difference that eight worlds can show, because
  that player buys by price as well.
- **Left for a round of its own** (docs/BACKLOG.md): the strength formula would have to count what the army makes (as it does for the enemy, `horizonSec`), which moves every odd in the game and the Challenges' cards, and asks for the whole
  measurement again. And Levy is only worth that much to somebody who casts it whenever it is ready.

## What was measured besides
- **The checks at the end:** 1749 unit tests; the whole gate on a frozen copy (57 parts, about 9,600 checks): 52 passed. Four of the others held checks that did not know the new rules (an offer over a battle; the keep that strikes back at a Shrine; an
  army without a single upgrade, before which nothing reads Hard any more), and one had found 23I. With the checks brought up to date and 23I mended, those five and ten more parts that it could touch: all passed. Every rule of 23D to 23I was
  undone on a copy, and its own check noticed each time.
- **Safari's engine:** `panels`, `dialogs`, `phone`, `marks`, `battleline`, `frontier`, `powers`, `playtest`, `goals`, the phone's part of `variety`, the narrowest sideways phone of `sideways` and `toplane`, and the cards of `textaudit` pass. It cannot
  press twice within 0.4 s, so double presses beside a panel were tried in Chrome only; four checks were unfair to an engine this slow and were mended, the game was not at fault.
- **The random player**, interrupted in one action of five: twelve games on the final code, 1761 actions, 383 panels read, nothing to look at.
- **Random battles:** 2,380 on the final code and 2,863 before the second reading's corrections, every rule held.
- **Speed against the live version:** 16 KB more to load (1,294 instead of 1,278); title and map are up as fast (3.1 and 5.0 s against 3.1 and 5.1 on a slow phone's line). Drawing by turns, three times each: no difference that this machine, without a
  graphics card, can show.
