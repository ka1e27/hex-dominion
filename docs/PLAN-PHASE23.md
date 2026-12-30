# Phase 23: The game teaches what wins, and battles start at once

Status: **in work** (branch `claude/phase23-next`, on top of Phase 22, which waits for the user's word). Not deployed. Lead: the Claude session.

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
