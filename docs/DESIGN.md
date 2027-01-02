# Hex Dominion 2 — Design

Owner: lead designer. This document is the source of truth for **what** the game is and
**why**. `docs/ARCHITECTURE.md` is the source of truth for **how** it is built. When a
decision is not covered here, pick the option that is simpler, more readable for the player,
and more satisfying to look at — in that order.

---

## 0. Why a redesign (critique of v1)

v1 (tag `v1-final`, still in `src/` for reference only — do not import from it) had a
finished-feeling engine and an unfinished-feeling game:

1. **No visual identity.** Flat slate hexes, thin line icons, tiny monospace labels. It read
   as a dashboard, not a world. The world map was a grid of identical `???` hexes.
2. **Wall of UI on minute one.** The first battle showed 8 troop types, 5 boosters, a
   garrison-% selector, a drag-mode toggle and a speed slider before the player had sent a
   single squad.
3. **Too slow for an idle game.** Battles ran 7–15 minutes. There was nothing to do in a
   two-minute visit.
4. **Choices without consequences.** 8 unit types collapsed into one dominant answer
   (militia-only won 98% where the default loadout won 56%). Six upgrade lines, three
   endgame loops and four currencies, yet the layer around each battle had one right answer.
5. **No sense of place or progress.** You never *saw* your empire grow; you saw a number.

**The v2 thesis:** one beautiful persistent hex continent that you literally paint in your
colour, region by region, with 60–150 second battles that are readable at a glance, and a
small number of choices that each change how the next battle plays.

---

## 1. The pitch

> A living hex continent under drifting clouds. Your banner holds one small corner. Every
> region you conquer pays you gold forever — even while you are away — and that gold buys the
> upgrades and battle powers that crack the next, harder region. Battles are fast, tactile
> and fully deterministic: drag armies between settlements, intercept marches in the field,
> call down fire, and take the enemy keep. Conquer the whole continent, then found a dynasty
> and do it again, stronger, on a new world.

Premise kept from v1: idle conquest of a hex world, one region at a time; conquered regions
pay passive income; income buys upgrades; real-time battles; deterministic combat; runs as a
static site on GitHub Pages with zero dependencies and no build step.

---

## 2. Core loop

```
      ┌──────────────── idle gold (per second, also offline) ────────────────┐
      │                                                                       ▼
 Conquer region ──► +income, +perk, bounty ──► War Council upgrades & powers ──► pick next
      ▲                                                                   frontier region
      └──────────────────────── 60–150 s real-time battle ◄───────────────────┘
```

A two-minute visit: collect offline gold, buy two upgrades, win one battle, watch the region
flood with your colour. A long session: chain battles, push into a rival faction, topple its
capital.

---

## 3. The world

### 3.1 The continent
- One procedurally generated continent per dynasty (seeded, deterministic). Default grid
  **48 × 36** offset hexes (pointy-top, "odd-r"), ~50% land, surrounded by ocean.
- Biomes from elevation + moisture + latitude: ocean, shallows, beach, grassland, meadow,
  forest, pine forest (cold), hills, mountains (impassable), snow (the far north, in fields of several tiles), desert/savanna
  (far south), marsh. Roads link settlements.
- **Coasts** are never straight for long: the land sinks before the edge of the grid can cut it off (at most some 10 tiles of a coast lie in one line, 6 in the middle case).
- **Rivers** come from high ground and reach the sea, a lake or another river, and are seen to run out over the shore. None ends on dry land, crosses a mountain or meets itself.
- **Snow** lies where it is coldest, a country of its own in the far north of most continents, never a white tile among green ones.
- All three hold for every realm and every dynasty begun since PLAN-PHASE26. A continent that is being played keeps the map it was begun on. Challenges and the Daily keep their old maps too: their Medals were measured on them.
- Only the largest landmass is playable. Small islets are decorative.

### 3.2 Regions
- 25 to 30 regions, organic shapes from terrain-weighted flood fill.
- **Region size:** about 25 land tiles and 3 or 4 settlements next to the start, about 30 tiles and 4 or 5 settlements in the
  middle of the continent, and smaller again at its far end (15–22 tiles). A single region has 10 to 70 tiles. How hard a region
  is comes from its tier, not from its size.
- Each region has: a generated name, one **keep** (its capital), 1 to 7 other settlements (mostly 2 to 4), a
  **tier** (graph distance from the start region), an owner, income, bounty, and a **perk**.

### 3.3 Owners (factions)
| id | name | colour | emblem | personality |
|---|---|---|---|---|
| 0 | **You** (player realm) | Azure `#3d7ef0` | star | — |
| 1 | **Free Folk** | Stone `#a19c92` | wheat | passive: never opens an attack, grows slowly, reinforces; from tier 2 on its keep strikes back once a battle (§4.6) |
| 2 | **Crimson Legion** | Crimson `#c63932` | sword | aggressive: a few early raids on what stands weak, and **the Charge** (§4.6) |
| 3 | **Violet Covenant** | Violet `#6d1b99` | eye | defensive: extra forts & towers, counterattacks when you overextend, and **the Eye** (§4.6) |
| 4 | **Amber Horde** | Amber `#f29e38` | sun | swarm: decides fastest and strikes first, and **the Riders** (§4.6) (its troops grow and march like everyone's) |

- Faction colours are chosen so that every pair is ≥ 15 CIEDE2000 apart under deuteranopia,
  protanopia and tritanopia (≥ 20 normally); a unit test enforces this. Emblems carry identity too,
  so banners are large with a dark under-stroke.
- The player starts in one coastal region near an edge. The tier 1 regions around it and about
  70 % of tier 2 belong to the Free Folk (a gentle start). The rest of the map is split into three contiguous
  sectors, one per rival faction, each with a **capital region** deepest in its sector.
- **Decapitation:** conquering a faction's capital cuts the starting garrisons of all its
  remaining regions by 30% (what such a cut is worth on a card: §5.7), and it attacks half as often (§10.1). Going for the
  throne early is a real strategic option.

### 3.4 Fog of the unknown
Regions that are neither owned nor adjacent to owned territory are hidden under soft,
drifting clouds. Conquering a region parts the clouds over its neighbours — exploration is a
reward you can see.

### 3.5 Region perks
Each region carries one perk that fits its land, weighed so that a continent has some of each and neighbours rarely share
one; your home region always has Fertile Plains. Capitals carry a stronger unique perk. Perks stack additively and are shown with an icon on the map (on the label of every region that can be attacked), beside its name in the Regions
list and on its card, and the Codex has a page of all of them ("Region perks", open from the start; PLAN-PHASE19 19H).

| perk | from biome | effect |
|---|---|---|
| Fertile Plains | grassland/meadow | +12% gold income |
| Timberland | forest/pine | +6% troop growth |
| Iron Hills | hills | +5% attack |
| Stone Quarry | mountains-adjacent | +5% defence |
| Horse Pastures | savanna/meadow | +6% march speed |
| Harbour | coastal | +20% conquest bounty |
| Old Shrine | marsh/snow | −6% power cooldowns |
| Throne (capital) | — | +15% of one stat (faction-specific) and +25% income |

This makes the choice of *which* frontier region to attack next meaningful.

### 3.6 Rival leaders
Each faction has a leader with a seeded name (new per dynasty) and a fixed title:
- Crimson Legion: *Warlord*
- Violet Covenant: *High Seer*
- Amber Horde: *Khan*
- Free Folk: *Reeve*

Leaders speak one short line at key moments, shown in a small banner with their emblem that
never blocks input. The trigger moments:
- first contact (their land becomes your frontier)
- battle start (a different line at their capital)
- their keep under assault
- their keep lost
- surrender offer
- decapitation
- your defeat
- your retreat
- being scouted
- being sabotaged (§5.7)

Voice follows personality:
- Crimson boasts and threatens.
- Violet warns and speaks in omens.
- Amber jeers and taunts.
- Free Folk grumble like put-upon farmers.

Limits:
- Lines are at most about 70 characters.
- At most one line per trigger per battle, and at least 15 s between lines; a keep lost, a decapitation and a Vendetta's oath
  do not wait. In a realm's first 10 minutes of play it is 60 s, and only the oath does not wait.
- Never at the same time as a tutorial hint.
- A "Leader voices" setting turns them off.

All writing is original.

---

## 4. Battles

Battles happen **on the world map itself**: the camera flies into the target region, the rest
of the world dims, and the fight plays out on the real terrain. Winning floods the region
with your colour in place.

### 4.1 The arena
- The target region's tiles, plus your own tiles within 2 hexes of it.
- Your forces: a **War Camp** (always on your side of the border: where most settlements that can be taken first are in reach,
  then nearest the enemy keep) holding your expedition army, plus any of your own settlements inside the arena
  (with a partial garrison).
- Enemy forces: every settlement in the target region. In rival regions, hamlets start as
  Free Folk (neutral, capturable).

### 4.2 Settlements
| type | grows/s | cap | defence | role |
|---|---|---|---|---|
| hamlet | 0.35 | 20 | 1.0 | small, usually neutral |
| village | 0.7 | 40 | 1.0 | bread and butter |
| town | 1.0 | 60 | 1.1 | strong producer |
| fort | 0.45 | 60 | 1.8 | walls: hard to take, slow to grow |
| tower | 0.2 | 25 | 1.4 | shoots arrows at enemy squads within 2.6 hexes |
| keep | 1.2 | 90 | 1.6 | region capital — **take it to win** |
| camp | 0.8 | 80 | 1.2 | your War Camp (player only) |

The table shows the design's starting proportions. Live caps and rates are tuned in
`game/config/battle.js`: caps are roughly double these, and enemy caps scale with depth
(§4.6). Growth only happens below cap; above cap (reinforcements, a Rally) a garrison slowly bleeds back down. Growth, attack,
defence and speed are multiplied by the owner's stats (upgrades for you). A deeper region has more troops, higher caps and
better attack and defence; it does not grow faster, so that a siege can still be won.

### 4.3 Orders
- **Drag** from one of your settlements to any settlement: sends a share of its garrison
  (default 50%; 25/50/75/100% selectable with the HUD or keys 1–4).
- **Tap/click** your settlements to select several, then tap a target to send from all of
  them. Shift-drag (desktop) lassos. `A` selects all. Right-click / Esc clears. A settlement that falls is
  selected no more, and a send being drawn goes on without it.
- Sending to your own settlement reinforces it.
- **Supply lines (auto-send):** a standing order from one of your settlements to any
  settlement. While it stands, the source automatically sends half its troops along its
  route whenever it holds at least about 10 (checked every few seconds; numbers in config).
  - **Create:** Ctrl-drag (desktop), long-press then drag (touch), or switch on **Auto** in
    the battle HUD so that drags make supply lines instead of one-off sends.
  - **Rules:** one line per source, and a new one replaces it. Repeating the gesture on the
    same target, or right-clicking / long-pressing the source, removes it.
  - **Capture and loss:** a line survives its target being captured (it then reinforces it)
    and ends if the source falls.
  - **Look:** drawn as flowing chevrons in your colour. Saved with the battle.
  - **Why:** turns a battle from constant dragging into setting up flows and reacting.

### 4.4 Movement and combat (deterministic — no dice anywhere)
- Squads march along the cheapest hex path. Terrain costs: road 0.55, grassland 1.0,
  beach/savanna 1.1, hills 1.5, forest 1.6, snow 1.4, marsh 1.8; crossing a river +0.8;
  mountains and water impassable. Base speed 0.9 hexes/s on cost 1.0.
- **Strength** of one troop = attack × defence of its owner (the defender at a settlement
  also multiplies by the settlement's defence). Fights trade strength 1:1:
  `30 vs 20` at equal stats leaves `10`. This is the rule players can do in their heads.
- Fights resolve **progressively**, most of them within two seconds, the biggest in up to about nine (for visual
  impact), but the outcome is identical to the instant rule unless reinforcements arrive
  mid-fight — which is exactly the tactical opening a player should be able to exploit.
- **Front lines (no marching through enemy land):** every arena tile belongs to someone.
  Tiles of the target region belong to their nearest settlement's owner (they recolour live
  as settlements flip), and your own land is yours.
  - **The rule:** a squad marches only through its own side's land, neutral land (e.g. Free
    Folk hamlets inside a rival region), and the tiles of the settlement it is attacking.
    So you can attack a settlement only where its land touches land you can cross. Take the
    near settlements to open a path to the keep. The same rule binds the enemy.
  - **Routes:** a route is fixed when the squad sets out. A send with no legal route is
    refused. While dragging, reachable targets glow and unreachable ones read "No route:
    take a closer settlement first".
  - **Rally:** sends only from settlements that have a route.
  - **A battle can always be won:** should no attack at all be possible by this rule, your squads (never the enemy's) take the
    plain shortest way until one is. A keep behind its Gate (Siege) may not be attacked, so a road to it does not count as one.
  - **Border marches:** where a region would otherwise leave you no soft target (only the keep
    reachable, or villages walled in behind it), the battle opens a short strip of **neutral
    no-man's-land** (drawn untinted with a dashed edge) so that at least one ordinary
    settlement can be attacked first. It is neutral in the rules too, so no squad ever
    crosses enemy land.
  - **Border marches stay short:** at most 3 tiles (up to 6 only where no ordinary settlement could be
    taken first otherwise), the shortest strip to the nearest soft site, and never along the keep. They exist only to open a first target. They never link
    your own settlements together; a settlement cut off from the War Camp fights from where
    it stands.
- **Interception:** opposing squads that meet in the field stop and fight. You can catch a
  march before it reaches your village.
- **Towers** loose an arrow volley every 0.5 s at the nearest enemy squad in range.
- **A squad worn down to nothing**, by arrows, a Firestorm or flames, is gone at once: it fights nobody, holds nobody up
  and storms nothing.
- **Win:** capture the enemy keep — every remaining enemy settlement in the region
  surrenders and flips to you in a cascade. **Lose:** you have no settlements and no squads
  left in the arena, or, for 10 s, only settlements behind mountains that no road leaves or reaches, with the War Camp gone (PLAN-PHASE22 22H). **Retreat** is always available: it ends the battle at once and counts as a lost battle (it breaks the
  Conquest Streak, wounds the commanding General, and costs whatever else a loss costs; PLAN-PHASE17 17J).
- **A lost fight ends** (PLAN-PHASE24 24G). Where the enemy has no road to your last settlement though one leads out of it, nothing happens by itself, and a hint says so the first time:
  march out, or retreat. (What the enemy does about a beaten player it can reach: 4.6.)

### 4.5 Powers (active abilities)
Bought and levelled in the War Council; used in battle with cooldowns. Each is a big,
readable, satisfying moment.

| power | target | effect (level 1) | cooldown |
|---|---|---|---|
| **Rally** (horn) | any settlement | every settlement you own sends 50% toward it at once | 30 s |
| **Firestorm** (flame) | any hex | after 0.8 s, blast radius 1.3 hexes: −10 troops from each enemy squad and garrison inside | 25 s |
| **Bulwark** (shield) | your settlement | defence ×2.5 for 8 s | 30 s |
| **Forced March** (boot) | global | your squads move ×2 for 6 s | 35 s |
| **Levy** (bell) | global | +8 troops at every settlement you own | 45 s |

Rally is owned from the start (the tutorial teaches it). The rest are unlocked with gold.

**Levels** (PLAN-PHASE23 23G). Every level brings a power back 5% sooner, down to half its first wait (level 15). From there it comes
back no sooner and grows stronger instead, by as much as the shorter wait would have been worth: a late battle is about choosing the moment,
not about pressing five buttons as fast as they fill. Besides, a level adds about 1% to Rally's share (less and less, 85% at most: it never empties a settlement), +3 to Firestorm's damage, +2 to the Levy,
1 s to Bulwark; Forced March lasts 0.5 s longer up to level 15, and past it each level adds 0.03 to its ×2 pace, so that it never lasts for ever.

A power with a target waits for it after its button was pressed: a press on the target casts it (with a finger, the first tap shows where a Firestorm would fall, the second
lets it fall). It is put away by its button, Esc, a press on open ground (but for Firestorm, which falls there), or a drag from one of your settlements, which sends troops
instead and says so. Moving or zooming the map leaves it waiting. A target that makes no sense (Bulwark on a rival's settlement, Rally with no other settlement to call, or none with a troop to send) is
refused with a word and costs nothing.

### 4.6 The enemy
- Rival AIs think every 1.2–2.5 s depending on tier (the Legion a little faster, the Horde much faster, the Free Folk slower), pick the most valuable target they can
  afford (troops needed vs. distance), converge multi-settlement attacks when one
  settlement is not enough, and reinforce settlements that are about to fall.
- Personalities change *how* they play (see 3.3), not just numbers.
- Enemy strength climbs one even step per region along a difficulty ladder (ordered by tier),
  so every conquest makes the next one a little harder, whatever the world's size.
- Deeper regions' settlements hold more: enemy settlement caps scale with depth, so late
  regions and capitals are real sieges, not just higher numbers against the same walls.
- **A garrison starts full, never overfull** (PLAN-PHASE23 23D). It grows with depth until it reaches what its settlement holds;
  from about the third tier on every garrison starts at its cap, and depth goes on in the caps and in attack and defence.
  (Before, late garrisons started at 8 to 19 times their cap and drained for minutes before a fight could begin.) Only a raider's own
  settlements beside a region under attack still start as they did.
- Free Folk settlements cap lower (they are farmers, not soldiers).
- **The Free Folk strike back** (PLAN-PHASE23 23F). They never open an attack, but from tier 2 on their keep answers your first
  capture, once a battle: 5 s after it a call to arms (words over the keep, a horn, the Reeve's line), 3 s later half the keep's
  garrison marches on the weakest settlement you took that it can reach. Hold it, or storm the keep while its men are out. A keep
  that is being stormed, or has too few men, keeps them. The first ring stays without it: it teaches the send, not the defence.
- **Each rival has a move of its own** (PLAN-PHASE25 25C), from tier 2 on, told before it comes and with an answer. At their capitals it comes a quarter sooner; in the Dragon's Lair never, there the Dragon is what comes.
  The numbers are in `config/rivalMoves.js`; the first time each is seen a hint says what it is, and the region's card names it once scouted.
  - **The Crimson Legion charges.** A horn, a ring on the target and chevrons on the roads; 5 s later three quarters of every garrison (30 % of the keep's) march on one settlement of yours, every half a minute. Never on a War Camp, and
    not in the first 20 s. Is the settlement it was called for lost or out of reach by then, nobody marches, and the horn sounds again. Between two Charges the Legion raids one at a time. *Answer:* meet them there with your men, or strike the walls they leave empty.
  - **The Violet Covenant's Eye** floats over one of its settlements: there walls hold ×1.75, at all the others ×0.8. Every 10 s it looks where most of your men are marching, and glides there in 2.5 s, guarding nothing on the way.
    *Answer:* lead it away with your largest march and strike where it is not. When the settlement under it falls it is blind for 10 s; when one settlement is left it closes.
  - **The Amber Horde rides.** 3 s after the call a third of every garrison gallops (×1.7) at your three weakest settlements, each to another, every half a minute; between that it raids one at a time. *Answer:* leave a few men at home.
- **The finish** (PLAN-PHASE24 24G). Once you are down to a twentieth of their strength and a tenth of the most men you had in the battle, and have not rallied for 20 s, a rival that
  attacks at all sends at least twelve men, and twice what the settlement holds. Before, two or three men at a time walked into a last tower's arrows for ever. An army that rallies is fought as before; the Free Folk and a raid never do this.
- Rival AIs hold off attacking your settlements for a short opening grace (longer at shallow
  tiers), so you can read the field.
- Exact numbers live in `game/config/battle.js` and are tuned with the balance harness.

### 4.7 Length and pacing targets
- Tier 1: 45–75 s. Mid tiers: 60–120 s. Capitals: 120–180 s.
- Battle speed 1× / 2× / 3× and pause (the idle economy always runs on wall-clock time).

### 4.8 Crowns
Winning a region's battle awards up to three crowns:

| crown | condition |
|---|---|
| **Victory** | win the battle |
| **Swift** | win within the region's **par time** (battle seconds, at any speed) |
| **Unbroken** | win without the enemy capturing any settlement you held **when the battle began** (sites you capture mid-battle and lose again don't count) |

- **Par time** comes from the tier band, calibrated by the balance harness to each band's
  median winning battle, so a competent player earns Swift about half the time: 0:43 in tier 1,
  1:54 in tier 2, 1:55 in tiers 3–5, 2:10 from tier 6 on, 2:55 for a capital (`game/config/crowns.js`).
- **Reward:** each crown adds +25% of the conquest bounty, which is realm-sized (§5.1).
- **Surrender:** accepting a surrender (§5.3) awards Victory only. That makes it a real
  choice: the instant win, or fight for more crowns (and, for a capital or a region with a type, a Boon).
  So the card offers both, "Accept Surrender" and "Fight", and says what each earns.
- **In battle,** the timer shows the Swift par as a countdown ("0:31 · Swift 0:43"), so Swift
  is a goal you can chase. It dims once missed.
- Crowns are fixed once the region is conquered. Retries after a loss count only the
  winning battle.
- **Where crowns show:**
  - The region card shows par time and three empty crowns before an attack, and the earned
    crowns once the region is conquered.
  - The victory card awards them one by one. A retake of a region that already holds crowns earns none: the card shows the
    crowns it keeps, not awarded, and says so (PLAN-PHASE17 17J).
  - The first victory's card says in one line how a later win earns the crowns that this one missed, and only those (17AE).
  - Owned regions show small crown pips under their map label.
  - The Realm panel shows lifetime crowns and this dynasty's crowns against the total
    possible.
- Tuning numbers live in `game/config/crowns.js`.

---

## 5. The idle meta

### 5.1 Gold
- Gold is the main currency (Renown, §10.7, is the second). Gold is earned per second from every region you own (also while the tab is closed,
  up to an offline cap), plus a one-time **bounty** for each conquest.
- Region income rises gently with depth; capitals pay extra. Exact numbers live in
  `game/config/meta.js`.
- **Bounty = 51 s of your realm's *total* income at the moment of conquest × bounty
  multipliers** (Plunder, Harbour, dynasty stars). Tying it to the whole realm keeps the bounty,
  Plunder, Harbour and crowns (§4.8) meaningful at every stage of the campaign
  (`ECONOMY.bountySeconds`).
- **A win against worse odds pays more** (PLAN-PHASE24 24F): the bounty ×2 for a battle that read Fair when it began, ×3 for Hard, ×4 for Deadly (`ECONOMY.oddsBounty`).
  A surrender and the retaking of a region of yours pay as before. The card says it beside the chance of winning, together with the Boon such a win brings ("Fair odds: bounty
  doubled, and a Boon"); the victory card names it again. The Boon of a capital and of the Dragon is Rare or better (24J). Sabotage can turn Fair into Easy, and the pay with it, so its button says the new word ("Then Easy: about 5 in 6").
  So does another General sent into the running battle from the tray: an attack that is easier with them pays as such. What is bought while it runs changes nothing (24K).
- Returning after ≥ 60 s away shows a **Welcome back** card: time away, gold earned, and how many upgrades of the War Council
  the gold now buys. The War Council's button wears a dot from then on until it is opened (PLAN-PHASE21 21B).
  From five upgrades on the card's gold button opens the War Council, Collect beside it (PLAN-PHASE24 24H).
  When the return lands in a battle (Continue resumes one), the card waits for the map, then shows once it is calm; an
  absence before the card is seen adds to it, a return to the tab while it waits included (PLAN-PHASE17 17I, 17J).

### 5.2 War Council (upgrades)
Three tabs, each item shows level, current → next effect, and cost (exponential):

- **Army:** Recruitment (growth), Steel (attack), Armour (defence), Logistics (march speed),
  Muster (War Camp troops, and the militia of every region held: worth little in an attack, as much as any other in a defense; PLAN-PHASE24 24A).
- **Realm:** Taxes (income), Treasury (+1 h offline cap, **base 2 h**), Plunder (bounty).
- Per-level sizes are small and costs rise gently, so there is a purchase every few minutes and
  no single level decides a fight. The exact numbers are in `UPGRADE_TUNING` in
  `game/config/meta.js`, and the council shows current → next.
- Offline earnings pay in full, up to a 2 h base cap that Treasury extends (its levels are
  priced as a real mid-game purchase). Offline gold is a welcome-back boost, not the pacing
  control. The balance harness showed that a returning player's active play sets the pace, and
  only cutting offline efficiency to about 10% would stretch a dynasty to a day, which would
  break the "pays you even while you're away" promise.
- Away is any time without the game running: closed, in a background tab (closed later or not), on a locked phone, on a
  machine asleep with the game in front, or behind the title of a saved realm. It is paid once, from the last moment the
  game ran, and told on one card (PLAN-PHASE17 17AA).
- **Powers:** unlock Firestorm / Bulwark / Forced March / Levy, then level each (bigger
  effect, shorter cooldown). Rally levels here too.
- **Best value** marks the card that raises the army's power the most for its price, and the power is what real fights say each thing is worth (§5.3). **Buy Max** puts all the gold into one card. **Buy all** spends it on the cheapest
  upgrades of all three tabs; it is offered only when the council is opened with 50 or more of them in reach (PLAN-PHASE21 21E), or with 10 or more while the gold of an absence is unspent (PLAN-PHASE25 25D): at an ordinary visit each purchase is a choice.

**What a purchase made easier is marked.** When something the player buys or chooses lowers a frontier region's label (Hard to Fair), a green ▲ stands beside it: a level here, a Work, a General
trained or healed, a mercenary hired, a Legacy, a Boon. A notice names it once the panel closes (all of the visit's purchases in one; a region that has come to offer its surrender first), and the marks stay for 20 s from then. A General's skill moves no label: the card credits its commander by level.

No upgrade is a strict prerequisite for another. Costs rise so that later regions require
spending idle income, which is what makes the idle half matter.

### 5.3 Difficulty readout and surrender
Every region card shows your **Army Power** against the region's **Strength**, with a label:
Easy / Fair / Hard / Deadly. If you outmatch a region by ≥ 5× (a region of the Free Folk by ≥ 15×), it **offers surrender**:
conquer it instantly without a battle. (Makes second dynasties fast in the early game.) It goes by the same ratio as the chance, which also
takes in what the two numbers don't show (the kind of region, its twist, whose it is), so they can stand a little apart from 5 to 1. (The Free Folk's first regions are up to 11 times outmatched before anything is bought, hence their 15.)
The map, the card and the Regions list then say "Surrenders" instead of the label.
Where the whole continent is on the screen, the map shows these words alone, without names, and only on regions you can attack (PLAN-PHASE27 27A).
**Lead a smaller army** (PLAN-PHASE27 27E): where you are at least 4 times as strong as an Easy region that does not surrender, its card has a switch for it. The levels of your army and your powers then count
for as much as brings the region to 1.5 to 1: a Fair fight, won 4 times in 5 as the card says, three to five minutes long, and paid as every Fair win is (bounty doubled, a Boon). After a defeat the same button brings
the whole army. Not against the Fallen, in a challenge or on a region of yours that was taken. It is there for who comes back after hours and finds no fight in doubt; who uses it at every chance needs longer for a continent, not less.
Surrender is never offered before you have won your first battle, so the tutorial battle
always happens. Nor by a rival's capital, a Bandit Hold or the Dragon's Lair (PLAN-PHASE24 24J): they are the peaks of a continent and have to be beaten.
One that was yours and was taken from you does surrender.
- **Two yield for each battle won** (PLAN-PHASE25 25D). After two surrenders the others wait to see you fight: the map writes their odds again, the notice of the second says "Win a battle, and more will." and their cards
  "It will surrender once you win another battle". Any battle won counts, a Quick Conquest and a defense too; taking back what was yours neither counts nor waits. Who plays on without a break hardly meets this. Who comes back after hours
  found a whole map that yielded: a tap each, and no battle at all in one visit of four.
- **The peaks gather against a great army** (25D). Against an army more than 3 times as strong (a Free Folk Hold: 9 times) a capital, a Bandit Hold or the Dragon's Lair holds as many times more troops as the army is beyond that, four
  times at the most; its card says "It has gathered against your great army: 2.2× its usual troops". It is measured by the army as the Militia Captain would lead it and by the region as it is untouched: what you thin
  (Sabotage, a Plague, a fallen capital) stays thinned, and a stronger army always stands better than a weaker one. Not on a challenge's continent, whose times are compared; nor the Throne of Ages (PLAN-PHASE13), whose battle has a size of its own.
- **A wall opens by itself (Unrest).** When no frontier region reads Easy or Fair for 90 s of play, the weakest of them falls into Unrest: its garrisons thin (20 % a minute, 40 % at most) until it reads
  Easy or Fair. So it stays until it is attacked or another region can be fought; then it slowly recovers. A notice and the ▲ on the map say when it can be fought. Not in a challenge.
- **The bar shows your chance of winning**, not a raw power ratio. It's derived from the same
  calibration as the labels (e.g. "about 1 in 5"), so a Deadly region never looks like a close
  fight. Your Army Power and their Strength stay as small numbers beside it.
- **The chance is measured, not guessed.** It's fitted to about 184,000 fights from simulated campaigns on
  60 worlds and 200 Dailies, by a hasty and by a patient player, and checked on worlds the fit had never seen
  (`tools/labelAudit.mjs`, `tools/labelFit.mjs`). A third of them were fought again with the army's upgrades moved at random, because in a campaign everything
  grows together and only such fights tell what each upgrade is worth by itself.
- **Army Power counts what an army makes, not only what it starts with** (PLAN-PHASE24 24B). A fight lasts a minute or two; the troops made in that time,
  and those Levy brings, win it far more often than the camp's first ones. Firestorm counts for what it burns, which is never more than stands there: on a region with small garrisons a stronger one adds little. So do attack and defence: both count for every troop, one that holds as much as one that storms. Every kind of region can read Easy once your army
  is strong enough, Holy Ground included. What only some regions have counts too: the Risings of
  the Fallen's capital, and Shrines that rivals take back and the Free Folk don't (PLAN-PHASE17 17P).
- **The Free Folk have a card of their own.** They never come for you, so a fight there is decided by other things than one against a rival: how good each troop is counts far more, how fast you make them less. Against them
  the Champion is the General to take; the Marshal, the Gravewarden and the Oracle win no more there than the Militia Captain. So the same army has a slightly different Army Power on a rival's card.
- **A region that beat you says so.** The chance is right over many regions. But battles have no dice: an army
  that has just been beaten is beaten again. After one defeat the next attack is won less than half as often as the
  card says, after two in a row a quarter as often. So the defeat card says "Chance to win the same way again: about 1 in 6",
  and the region's card, under its own chance, "It beat you. The same way again: about 1 in 6". The line goes once
  your Army Power has grown by about a twelfth (after two defeats by a fifth; PLAN-PHASE24 24L), when the region offers its
  surrender or is yours, and with the dynasty.
  - A retreat was a defeat too once half of your War Camp's troops had fallen; sooner it was a change of mind.
    Before your first victory nothing is remembered.
  - Nothing else goes by it. The label, the bounties, the contracts and Quick Conquest follow the card's own chance:
    losing on purpose must not pay.

### 5.4 Dynasty (prestige)
When the whole continent is yours: **Found a Dynasty**. You keep dynasty stars, lifetime stats, settings, your Generals,
Deeds, Legacy (§10.15) and the Reliquary's list of what you have found. Gold, upgrades, Renown, Boons, Relics, Trophies, Grudges,
contracts and the streak start over on a **new continent** with tougher enemies.

**The moment it is whole** (PLAN-PHASE24 24G): when the last region falls, by battle or by surrender, the map draws back until the continent is in view and glitters, and a card says it is won, what
founding gives (stars, Legacy points) and whether a Dragon is left. Its buttons: Stay a while, Watch your conquest (the card stays until the story is there to play), Found a Dynasty. It comes once, and not after a fight for the Dragon; the Realm button keeps a dot for as long as a dynasty can be founded.
A challenge's little continent says nothing. Before, the end of an hour's conquest was a notice like any other.

**Pacing philosophy:** waits stay short (no wait over about 40 min between conquests), and
length comes from the dynasty loop, not from walls. The first continent is a fast hook of
about 45 minutes of play without a break, the next dynasties take about 50 each (tougher enemies, garrisons ×2.1 in the second and ×1.25 more in each after it), with
stars and open surrenders making their early regions fast. Who never buys Plunder needs 1 h and 1.1 to 1.3 h. (Medians of 8 worlds and five dynasties at a person's pace, January 2027:
`node tools/campaign.mjs --policy=human --seeds=1,2,3,4,5,6,7,8 --dynasties=5`, `--plunder=off`; the longest wait with Plunder was 17 minutes.)
Played as most people play it, a few minutes now and then, a dynasty is 7 or 8 visits and about 44 minutes (`--visits`, PLAN-PHASE25 25D).

Each star: about +3% income and +3% bounty (one clear effect; the numbers are in config).
Stars earned = 3 + the dynasty level just completed.

**What each dynasty brings** (PLAN-PHASE23 23H; no continent before the end should be "the same again, bigger"). The card of a won continent and the Realm panel name it before the founding, where it is certain (PLAN-PHASE25 25D):
- Dynasty 2: a new rival, the Ashen Host.
- Dynasty 3: the first archipelago, with the Sea Kings. It comes for certain; after it one founding in three is one.
- From Dynasty 5: the founding offers the **Crown of Ages**, the last continent and the end of the tale (docs/PLAN-PHASE13.md). It is a choice, and it stays open.
- After the Crown: Ascension, ten levels, each with a rule of its own.

### 5.5 Records
A Realm panel shows lifetime stats (battles won/lost, regions conquered, gold earned, troops
sent, settlements taken, best battle time, time played) — the numbers-go-up screen idle
players want.

### 5.6 Prosperity
Regions you hold grow prosperous over wall-clock time, including while you're away:

| level | reached after holding the region | effect |
|---|---|---|
| I | 30 min | +5% of that region's income |
| II | 2 h | +10% |
| III | 8 h | +15% |

- The level-up is visible on the map (§7.7) and celebrated with a small "Fenwall prospers!"
  pop and a chime.
- The region card of an owned region shows its level and the time to the next level.
- The welcome-back card mentions regions that prospered while you were away.
- Prosperity resets with the dynasty.
- It gives old conquests a reason to exist beyond a number, and gives idle players something
  to come back and look at.
- Tuning numbers live in `game/config/prosperity.js`.

### 5.7 Scout and Sabotage
Two gold actions on a frontier region's card. They turn the difficulty label into a lever: a
choice between broad upgrades and a surgical push on the one region you want next.

**Scout** (one-off, cheap: 20 s of current income, at least 20 gold; free on the tutorial region).
The card starts with a single small *Scout* button under the difficulty bar. Scouting
reveals:
- **Composition:** every settlement with its type and starting garrison, forts and towers
  called out. It is the field the battle will have: the Gate of a Siege, the Throne's Champions, a tower's
  real reach, and the Walls and Arrow Tower of yours an occupier holds (PLAN-PHASE17 17M).
- **The leader and personality:** the leader's name (§3.6) and a one-line read, e.g.
  "Aggressive: will counterattack early".
- **A suggested weak point:** the site to hit first, by garrison and defence.

On the world map, a scouted region's settlements show their garrison badges, and the names of
regions keep off them. The badges of the region that is looked at show however far out the map is. The leader may
react with a line (trigger `scouted`).

**Sabotage** (only after scouting; at most 2 times per region).
- Pay gold to cut that region's starting garrisons, and what its settlements can hold, by 15% each time
  (−30% at most). Growth and stats are unaffected.
- **What a cut is worth.** What it says, at any depth: a garrison starts full at most (§4.6), so a cut comes off what
  stands there. A Plague, a fallen capital or Kingslayer cut the start alone, and it grows back; Sabotage lowers the cap with it.
- **The button says what you pay for:** "Chance then: about 3 in 4", or "still about 2 in 3" when a step
  does not move the odds by a whole notch. Once it is paid for, the card says just that. When gold is short
  the same line says how much is missing. It sits inside the button, so a phone's card is no taller for it.
- The first step costs 4.5 times the next level of Steel, the second 9 times, and never less than 270 and 675 s of the realm's
  income. An Easy region sells none unless it would change the words of the card (PLAN-PHASE24 24J), and none is sold while the region's battle runs. It is tuned so that sabotage never beats
  upgrading as a general strategy. It is a finisher for a region sitting just past Fair.
- The difficulty label and surrender check update immediately.
- A sabotaged region shows a small torch mark by its map label.
- In battle, a toast notes the sabotage, and the leader reacts (trigger `sabotaged`).

Scout and sabotage state is per region and resets with the dynasty, and so does what a region
remembers of the attacks lost there (§5.3). Tuning numbers live in `game/config/intel.js`.

### 5.8 Region Works (upgrades per region)
- **Slots:** each region you own can build **Works**: 1 slot on conquest, +1 at Prosperity
  II, +1 at Prosperity III.
- **Building:** a Work is built and levelled (I–III) with gold from the owned region's card.
  Costs scale with the region's depth and the Work's level.
- **Effects are local.** "Next to" means the target region shares a border with the Work's
  region. Effects from several regions stack.

| Work | effect (per level) |
|---|---|
| **Barracks** | battles next to this region: your War Camp starts with more troops and grows faster |
| **Stables** | battles next to this region: your squads march faster, hit harder in field clashes (cavalry), and your supply lines send more often |
| **Shrine** | battles next to this region: power cooldowns are shorter |
| **Watchtower** | regions next to this one are scouted for free, and in battles next to it your War Camp looses arrows like a tower |
| **Market** | this region pays more income |

- **Why:** it makes *where* you conquer and build a decision. Markets suit safe inner
  regions; Barracks, Stables, Shrines and Watchtowers belong on the frontier facing your
  next target. Owned regions stay interesting after conquest.
- **On the map:** small building icons by the region's keep. The War Council keeps its
  realm-wide upgrades; Works are the local, spatial layer on top.
- Tuning numbers live in `game/config/works.js`.

### 5.9 Keepsakes: the Chronicle and the Tapestry
**Chronicle.** A running history of your realm in the Realm panel: short, dated, iconed entries
for the moments worth remembering, e.g.:
- the first conquest
- each capital toppled, and decapitation
- a triple-crown victory
- a new fastest battle
- the first Prosperity III
- surrenders accepted
- a region lost to a raid, and won back
- the dynasty founded

Each dynasty keeps its own chapter, of at most about 40 entries; lifetime highlights carry over.
Entries name regions and rival leaders, so the history reads like a story ("Year 2: Khan
Gashrok's Amber Horde yields Dunspire").

**Tapestry.** "Save the map" in the Realm panel, and offered on the Found a Dynasty screen,
renders your whole continent with the real renderer: your territory, banners and region names.
It's framed as a woven/parchment keepsake with the dynasty number, the date and the headline
stats (regions, battles won, crowns, time played), and downloaded as a PNG; an iPhone or iPad opens its share sheet
with it instead, from where it can go to Photos (PLAN-PHASE21 21C). No server; it's
balance-neutral pure delight. The map is the game's best screenshot, so let players keep it.

**Watch your conquest** (PLAN-PHASE20 20A). The realm remembers when each region changed hands, and the Realm panel and the Found a
Dynasty screen play it back on the map itself: the continent as it was at first, then every conquest in turn with its name, the colours
flooding in, regions lost and won back too, to the realm as it stands today. It takes about 8 to 30 s, whatever the realm took. It can be
held and gone on with (its button, Space, or a press on the picture), played again at its end, and any moment of
it looked at on its bar. Nothing in the realm changes by it. A realm begun before this was built shows what its conquests' dates can still
tell. With Reduce Motion the colours change at once and the view stays where it is.

---

## 6. First-time experience: a tutorial that teaches every control

Principles:
- Teach **one thing at a time, when it is useful**, and advance when the player *does* it.
  Never a wall of text.
- The first battle teaches the essentials. Later battles introduce the rest, one control
  per battle.
- Every hint points exactly at what it talks about (PLAYFEEL §4 placement rules), can be
  dismissed, and "Hints" in Settings turns them off. As it comes, the button it is about does not move.
- **One hint at a time.** One with a clock (a war band, an offer, the Dragon's warning) goes before one that waits for the
  player, for twelve seconds at most; the other comes back after it. A hint about a region leads on inside that region's card
  ("Tap Build", "Pick Barracks"); a rival's card has the screen for itself. While its region is not on the screen, the next hint has the turn.
- **A hint nobody follows ends by itself.** A battle's control has 25 s on the screen; left alone, it is the only one of its battle, and the next battle brings the next. Scout has 25 s in all, Works and
  Fortify 40. On the map the time runs only while somebody is there, and nowhere while the player is doing what the hint says. Only what the game cannot go on without waits for ever: the region, Attack, the first
  drag, the War Council, the next dynasty.
- "Replay tutorial" in Settings starts it again.
- The `?` controls card lists everything, with mouse/keyboard and touch columns: every key of the key map, under the player's own names for them.
  Whatever else names a key (a hint, a notice, a button read aloud) names the player's own too. **What a sentence tells a player to press works as it says**, and a check does it.
  The column of what the player uses (a finger or the mouse) comes first: on a phone the two stand one under the other.
- **A key answers as its button does,** also when it is refused (a power that is not unlocked yet says how to unlock it).
- **Whoever plays with the mouse has the keys for the game.** A button or a card that the mouse has used leaves the keyboard's focus on nothing, so Space pauses. Whoever plays with the keyboard keeps the focus
  where it was: a card gives it back to the button that opened it.

Sequence (details in PLAYFEEL §4):
1. **World:** your realm pays gold. Then pan and zoom the map (drag, scroll or pinch, on a trackpad as on a touch screen:
   fingers twice as far apart, a map twice as large). Then
   click a glowing region, then Attack.
2. **Battle 1 (the essentials):**
   - drag from the War Camp (green arrow = capture)
   - capture to grow troops, and take the keep to win
3. **From battle 2 on, one control at a time** (one that is not followed ends by itself and leaves that battle to the player):
   - choose how much to send (1–4 or the bar)
   - send from several settlements at once (click or tap to select; shift-drag lasso; `A` for all)
   - **Rally**: what it does and how to aim it
   - supply lines (auto-send), front lines ("you can only attack where your land touches theirs", when one is in the way),
     pause and speed
4. **As each unlocks:** Firestorm (the other powers explain themselves on their buttons and in the Codex), clearing a selection
   (right-click or Esc).
5. **World, as each becomes relevant:** the War Council after the first victory, Scout on
   the first unscouted frontier card, Region Works after the third conquest, Found a Dynasty
   when the continent is yours.

---

## 7. Art direction — "tabletop diorama"

The world should look like a hand-painted board-game map someone would want to screenshot.
Everything is drawn procedurally on canvas: no image assets.

### 7.1 Terrain
- **2.5D hex tiles**: pointy-top, each land tile a top face plus a darker "skirt" below it,
  so the land reads as a raised diorama over the sea. Elevation levels: water 0, lowland 1,
  hills 2, mountains 3. Lower-right skirt faces are darker than lower-left (light from top-left).
- Rows are drawn back-to-front so nearer tiles overlap farther skirts.
- Per-tile colour jitter (±4% lightness, seeded) so fields of grass never look flat.
- Palette (top faces):
  - deep ocean `#1f4f6e`, ocean `#27668a`, shallows `#3b8fb0`, beach `#e3cf98`
  - grassland `#86b46a`, meadow `#9cc46e`, forest floor `#5f9a55`, pine floor `#4f8a5a`
  - hills `#a9b66c`, mountain rock `#8d8478` (snowcap `#f4f6f8`), snow `#e8eef2`
  - savanna `#cdb96c`, desert `#e0c07e`, marsh `#6f9a7d`
  - river `#4fa6cc`, road `#c9a66b` (edge `#9c7c4a`)
- Decorations: forests get 4–6 stylised trees, darker than their floor and lit from the upper left (round deciduous, triangular pines in the
  cold, palms/cacti in the arid south) with soft contact shadows; hills get one to three
  rounded backs that grow out of the ground, lit from the upper left; mountains make **ranges**: here and there a summit (about 2 hex sizes high, one tile in ten, never two side by side, always with mountains behind it, so that it
  hides no road and no settlement), ridges half as high beside it, and broad foothills without snow, every peak with its own uneven outline; grassland gets
  sparse tufts; tiles next to villages get farm fields, beside the road and the river, on covered ground (woods, marsh, desert) one narrow strip at most, none in the snow;
  haystacks, hedges and the scarecrow of a prosperous region belong to a field.
- What stands on a tile (trees, hills, pools, tufts, drifts of snow) stands **beside** the road, the river and the fields, never on them: a road through a forest is seen from end to end.
- Water: depth-shaded, gentle animated wave glints, white foam along coastlines.
- **Rivers and roads** are one line from end to end: no mark where one tile's piece meets the next. They are seen to go down the small step from a hill to the lowland. A river begins thin and opens out where it reaches
  the water; its water lies over the realm's outline there, and on a southern shore it falls into the sea with a line of foam.
- Clouds: large soft puffs (layered radial gradients) that drift slowly over hidden regions
  and part (expand + fade) when revealed. Faint cloud *shadows* drift over the visible land.

### 7.2 Settlements and units
- Drawn as little buildings: cream walls, roofs in the owner colour (Free Folk: warm brown),
  stone greys for forts/towers/keeps. Hamlet = 2 cottages, village = 3 + well, town = 5 +
  bell tower, fort = square wall with corner towers, tower = tall crenellated tower, keep =
  castle with towers and a big banner, camp = three tents.
- Every owned settlement flies a waving banner in its owner colour with the owner emblem
  (colour-blind safe: emblems differ, not just hues).
- Troop count: a rounded pill under the settlement, owner colour, bold white numerals with a
  dark outline. Always legible over any terrain.
- Squads: a tight cluster of little soldier dots (up to 12 drawn, count on a small pill)
  in the owner colour with a leading banner, a faint dust trail, and a gentle bob.
  Each carries its count; those that storm a settlement stand on one spot and fight as one, and share one number beside the settlement's.

### 7.3 Territory
- Owned land is tinted in the owner colour; the border of each owner's territory is a crisp
  2–3 px line in the owner colour with a dark hairline outside. Region boundaries inside an
  owner's territory are thin dashed light lines.
- In battle, each tile of the target region belongs to its nearest settlement, so the land
  itself recolours as settlements flip.

### 7.3a The light of the day (PLAN-PHASE25 25A)
- The map, the title and "Watch your conquest" take the light of the player's own clock: as painted by day, golden towards 18:30, rose at dusk, a moonlit blue from 22 h to 5 h. From dusk on every settlement is lit.
- One wash over the finished picture, then a warm light at each settlement (`render/daylight.js`, hours and colours in `config/daylight.js`). Names, chips, numbers, coins and the interface come after it: they are as bright at night.
- Colour says whose land it is, so no hour may be darker than that bears: the factions' colours stay at least 15 apart (CIEDE2000), the player's own at least 18 from all others.
- Battles are fought by day: the hour's light goes while the field lights up, and comes back afterwards. A battle under Night (§10.13) is a thing of its own. The saved picture of the map is by day too.
- Settings > Display > "Light of the day" turns it off. High contrast and the colour-vision presets do so by themselves.

### 7.4 Juice (non-negotiable)
- Send: whoosh + dust puff at the gate. Field clash: sparks and a thud. Capture: shockwave
  ring, owner-colour burst, banner raise, the surrounding tiles recolour in a ripple, and a
  gentle screen shake. Tower arrows are visible. Firestorm is a proper fireball with embers
  and a scorch that fades.
- Victory: the whole region floods with your colour tile-by-tile from the keep outward,
  coins arc from the keep to the gold counter, a banner-style **VICTORY** card.
- Idle: periodic "+gold" coin pops rise from your regions, each with what that region pays in three seconds; the gold counter rolls smoothly.
- Hover: settlements and regions brighten under the mouse, and only while it lies on them (PLAN-PHASE19 19I); buttons have press states.
- Honour the Reduce Motion setting: no shake, fewer particles, instant camera cuts.

### 7.5 UI
- Map-first: the world is always the background; UI floats on it in glass panels.
- Panels: `rgba(16,20,30,0.9)` with `backdrop-filter: blur(10px)`, 1 px
  `rgba(255,255,255,0.08)` border, 14 px radius, soft shadow.
- Text: cream `#f3ead7`, muted `#b9c0cd`. Gold `#f5c451`. Good `#6fcf97`. Bad `#eb5757`.
- Primary buttons: gold gradient `#f7d774 → #e0a82e`, dark text `#2a1d05`, 10 px radius,
  press-down state. Secondary: translucent with light border.
- Type: **Cinzel** (600 to 800) for titles, region names and banners; **Nunito** (600 to 900)
  for everything else; tabular numerals for numbers. Both are the game's own files
  (`game/styles/fonts/`, SIL Open Font License); until they are there, Georgia / system-ui.
- Icons: a small hand-made inline SVG set (coin, sword, shield, boot, horn, flame, bell,
  crown, star, clock, castle, tower, tent, gear, sound on/off).
- Numbers are formatted short: 950, 1.2K, 34.5K, 1.20M, 3.4B, then letter pairs.
- **A low, wide screen** (a phone held sideways, a desktop window at 200% zoom: 480 px high or less, 540 wide or more) has the map in
  the middle and the interface at its sides:
  - The region card stands at the right, its Attack button in view. What is said without being asked (a rival, notices, running
    battles) runs down the left edge, and the two never meet.
  - A battle has at least 55% of the height to itself, and every settlement stands clear of the controls when it begins.
  - A card that comes up by itself is on the screen with its buttons, whatever there is to scroll.
- **The gold bar's five buttons** have fixed places, on every screen, whatever the numbers are: the numbers fit themselves into the room beside them, at
  12 px or more. The buttons show their words where all five fit whole (from 720 px), their icons below that.
- **A narrow screen** (under 360 px: an older small phone, one whose whole display is zoomed, a folded one, a window at 400% zoom) has the gold
  bar in two rows, the gold over its five buttons. On 320 px every word is whole and every button in reach at every text size; on 280 px too.
- **The send row of a battle** (the ability, Auto, the four sizes) keeps to one line on a phone, at every text size from 344 px up: a second one takes
  60 px from the battle.
- **A tab says its word**, chosen or not, and choosing one moves none of them. A picture alone is no name; where a button has only that, a screen
  reader is told what it is.
- **Where there is room for one word** a General goes by their name ("Osric", "Bator"), not by a title or the last word of it.
- **Nothing lies over words:** where a number does not fit beside its label, or two buttons beside their question, they go under it.
- **A panel scrolls up and down only:** nothing in it is wider than its place. A dialog on a phone has one scroller, not a list that scrolls in a page
  that scrolls.
- **A game, not a document:** no press marks the interface's words or opens a menu of the browser's over the map, no box zooms the page when it is chosen,
  and pulling a panel down does not reload it. What somebody may want to copy (a save code, the line to share) or reads at length (the Codex, the
  Chronicle) can still be marked, and a visitor's own zoom and text size still work. Every button and drop-down list is painted by the game, so it
  looks the same in every browser.
- **Where a browser deletes a realm** that nobody has visited for a week (Safari, every browser of an iPhone), the map says so once a quarter of an hour has
  been played, and again after five hours without a new copy of the save code; never over anything else, and only to somebody who is there. Its button leads
  to the code. Settings says it beside the code and names the way out: the game on the Home Screen, with the code brought over; the title of an empty copy
  there says how.
- **The edges of the glass:** the map runs to them. Words and buttons keep clear of a notch, round corners and the home bar, and
  panels go by the height that is really visible (never `vh`).
- **What hangs under the gold bar** (a challenge's line with its Leave button, the streak's flame, a Boon or an offer left for later) takes a
  second row where one is too short for it. The running battles, the notices and an open region card start under whatever hangs above
  them, at every text size.
- **The map comes back where the front is.** Its first view shows the whole realm only while the signs (how hard a region is) can be read; a larger realm is shown around the region just fought for, with as many attackable regions as fit
  (PLAN-PHASE23 23E). Pinch out, or "Watch your conquest", for the whole of it.
- **A panel is no wall.** With a panel open, one press on a button of the gold bar beside it closes the panel and does what the button says; a press anywhere else beside it only closes it.
- **The region a card is about stays in sight beside it.** On a phone held upright the card covers more than half of the map: the map moves until the region
  stands above it, at the edge of the land too, and again when the card grows. It moves under no finger, and not once the player has taken it elsewhere.
  The keyboard's cursor stays in sight beside an open card as well.
- **The map stays where it is let go.** Thrown, it glides on; held still first, it does not.
- **Notices never lie over an open region card** where there is room beside it: on a tablet and in a small window they stand in the middle
  of the map that the card leaves free. Only a phone held upright has no such room: there a notice may cover the card's title for a moment.
- **A notice with a button ("Accept", "Decline", a raid's "Go") does not move by itself.** What comes while it is up goes under it: an offer, news, a rival's words (these
  wait for a moment where there is no room). News that runs out above it leaves its room until the button has gone. Only the player's own press on a notice closes up,
  a screen too small for both, or a battle that begins elsewhere (its row stands at the top).
- **Notices stay on the screen:** a phone shows two at most, and when both are long their column scrolls. A Relic's claim and a Duo's reveal have the
  screen to themselves, as a dialog has: what comes in meanwhile comes out after them. Under 360 px a notice's button stands under its words.
- **A dot between two facts ends a line, it never begins the next one** ("All tiers earned · +1% income each").
- **A challenge speaks for itself alone** (a Daily or a scenario, PLAN-PHASE9): its realm ends with it, so its panels and cards promise nothing that only the realm keeps (Deeds, Trophies, the Reliquary, records, a founding,
  the Bounty Board, the Treasury, Prosperity with time). Where it pays no gold, nothing there speaks of gold: no income, bounty or reward, nothing for sale, no coins, no streak. A loss that ends it says so, before a battle is
  given up and on its card, which then offers no Retry. No hints show there. What its battles say of themselves holds: a lost attack ends its streak as it ends the realm's.
- **The answer to a press comes at once:** a power refused, an instruction, what a tapped thing is, an offer its envelope brings back, what an
  accepted offer brought. It waits behind no other news and no rival's words.
- **What is closed stays closed.** The countdown of a war band does not come back once its ✕ was pressed: the band still marches on the map, the
  region's card says when it comes and has a Go of its own, and its arrival is news again. The same goes for news that waits
  while a rival speaks: an offer answered or closed meanwhile, or "A Boon awaits" once the Boon is taken, does not come after him (17AE).
- **A phone that is turned** keeps what its player was looking at in view: the chosen region beside its card, or the one the hint is about.
- **Buttons that lie straight on the map** have a dark ground of their own: they read at 4.5:1 even over snow and cloud.
- **The top of a battle:** its line (the region, the tug-of-war bar, the clock) is whole on every screen, and a twist or a boss has a row of its
  own under it. "Paused", an ability's name and a fallen champion come up under whatever stands there, never over it, in three lines at most on a
  phone held upright.
- **A battle waits for its player** (PLAN-PHASE24 24H). After 5 s and more without a picture (another app, a locked phone), and when a saved battle is opened again, it stands still under "Paused while you were away" until Resume is pressed.
  An unfinished challenge waits too: the title and the hub say so, Resume comes first, and a new run is asked about before it ends the old one.
- **The Regions button says how far the continent is** ("18/28"; the Dragon's Lair does not count), and its list opens with the regions that can be attacked. Continue opens the map with the easiest of them in view (24H).
- **What only says something takes no press:** a finger or a click on the words of a hint, on "Paused", on a battle's banner or on the reason of a refused send reaches the map
  under it. Only their buttons can be pressed.
- **A battle begins with every settlement in view**, clear of the controls and of the other battles' rows. When a row comes up later (a raid
  arrives) the view makes room, but not under a finger and not once the player has moved it.

### 7.5a Accessibility (requirements, not nice-to-haves)
- **Keyboard:** the whole core loop is playable without a pointer.
  - World: a **Regions** list panel in the HUD, which also serves as a realm overview for
    everyone, plus an arrow-key map cursor (Enter opens the card). It goes along with a click: the
    arrow keys go on from the region whose card was opened last.
  - Battle: an arrow-key site cursor. Enter selects your site or sends to another; a power
    armed with its hotkey takes the target under the cursor.
  - Every panel and dialog: focus moves in, Tab is trapped, Escape closes, focus is restored.
  - Shortcuts never fire through a focused button or an open dialog; letter keys use physical
    key codes.
  - A battle auto-pauses while a dialog is open.
- **Screen readers:** every control has a name and state (powers: "Rally, level 1, ready";
  switches; fractions with pressed state). Toasts, hints, results and the welcome-back card
  are polite live regions. The canvas has a text summary.
- **Motion:** Reduce Motion starts from the OS `prefers-reduced-motion`. It freezes the title
  drift, makes camera flights instant, parts the clouds without animation, stills the pulses, flags, smoke and glows on the
  map and in a battle (nothing on the canvas moves but what is the game itself: squads on the march, numbers, a fight;
  PLAN-PHASE20 20B), and turns infinite CSS animations off. No words are lost to it: what comes and goes by itself (a battle's banners) stands still for as long as
  it would have been there.
- **Never colour alone:**
  - The send arrow's outcome is also a shape: a solid shaft with ✓ for capture, dashed with
    × for not enough, dotted for no route. The outcome word sits by the arrowhead, and on
    touch the tooltip appears above the finger.
  - Faction colours stay distinguishable under deuteranopia and protanopia (azure vs violet
    especially), with larger emblems on banners.
- **Contrast and size:**
  - Text ≥ 4.5:1 over the lightest map there is, which is snow: lighter muted/dim tokens, and panels about 90%
    opaque where text sits. Big letters, and words on a control that cannot be pressed now, ≥ 3:1. It is measured on the pixels
    (`tools/contrast.mjs`), not worked out from the colours.
  - Words that lie straight on the map (a power's name, the reveals) have a dark outline or ground of their own that holds over snow.
  - Text floor of 12 px on phones, upright or sideways (map chips 11 px). The troop numbers of a battle and of a scouted region are map chips; the count under a squad on the march is 10 px at least. Only where
    two numbers would touch are they smaller, as large as there is room for (PLAN-PHASE19 19A). They grow with Settings → Text size.
  - Touch targets ≥ 44 px.
  - A visible focus ring on every control.
- **Assist:** a 0.5× battle speed (Settings → "Slow battles"; when on, the speed button
  cycles 0.5×/1×/2×/3×, otherwise 1×/2×/3×); "Paused" shown as text; toasts pause while hovered or
  focused; a separate sound-effects volume and an M mute key.

### 7.5b Presses (`game/ui/press.js`)
- **Every press that is meant counts.** A panel somebody opens answers at once. What costs gold, and every switch, counts each
  click however fast they come.
- **Nothing moves or goes from under a press.** What a timer or a refresh changes in a panel (a note that leaves, the chip of a
  battle that has ended, a war band's line on the region card) waits until the finger is up. A notice or a region card that the mouse
  is on stays where it is, too, when what hangs above it goes. A price or a clock on a button changes in place: Safari forgets a
  click when the text under it was replaced meanwhile.
- **What is to be seen of a button is that button's.** The room for a finger round a small ✕ never reaches over the button beside it.
- **A press can be seen, in the game's own way:** the big buttons give way, every other control dims while it is held. No browser lays
  its own blue or grey box over what a finger touches.
- **A press acts only on what was there when it began.** The second click of a double click, a held Enter, or a tap that was
  already on its way never chooses what came up, or slid there, meanwhile: no Boon behind "Continue", no Sabotage behind "Scout",
  no Respec where "Heal" was, no attack behind a tap on the map.
  - What comes up by itself (the card after a battle or a lost Quick Conquest, a Boon to choose, the ending) takes no press in the
    first 0.3 s that it can be seen, and no Escape either: the ending plays once.
  - Somebody who taps on and on at one place is answered after 0.7 s.
  - It goes by the finger's own time, so it holds on a slow phone: a second tap for want of an answer is about the old picture.
- **What costs Renown is paid once per double click** (Festival, Muster, Train, Heal, Respec, Hire, both Rerolls): the next one has
  another price, or is another offer. A power or an ability is used, armed or called off once.
- **A held key acts once.** Only the arrows go on, and Escape closes one thing, not what lies under it too. Pressed again, a key
  counts again, however soon: Enter opens a region's card, Enter attacks. (Nobody presses a key twice by habit, as people
  double-click.)
- **The victory scene** can be skipped by a tap or by Skip, from 0.7 s after the last blow: a tap sooner than that was meant for
  the battle.

### 7.6 Sound
Synthesised with WebAudio (no files): send, clash, capture, lose settlement, arrow, fireball,
rally horn, shield, levy bell, coin, upgrade sparkle, button tick, victory fanfare, defeat.
Master mute in settings, remembered. Audio starts on the first user gesture. When a phone takes the sound away (a call, Siri, a locked screen) it is
back with the next press, or as soon as the game is in view again.

### 7.7 Living map
The map is the progress bar: you should *see* your empire grow and work.

- **Caravans:** little carts with cloth in your colour roll along the roads from your
  settlements to their region's keep, then keep to keep toward your home capital. Income made
  visible:
  - Density scales with the income of the region's tier (Works and Prosperity show in other ways).
  - At most 40 on screen.
  - Faint dust behind them.
  - Hidden at far overview zoom; drawn as tiny dots between zooms.
- **Prosperity growth (§5.6):**
  - Level I: farm fields spread one more ring around villages and hamlets.
  - Level II: extra cottages on nearby grass and a windmill.
  - Level III: the region's roads are paved in stone and a market awning appears at the
    keep.
  These visuals are baked into the terrain chunks, so they cost nothing per frame.
- **Ambient life:**
  - chimney smoke rising from your settlements
  - windmill sails turning
  - small sailboats bobbing off Harbour regions
  - an occasional flock of birds crossing forests
- **Budget:** at most 1 ms per frame for all ambient life at 1440×900. None of it appears in
  the battle arena while a battle is on.
- **Reduce Motion:** no birds, static windmills, fewer smoke puffs, caravans still move
  (slowly).
- **Rest:** an idle game stays open for hours. Once nobody has touched the map (or the title) for five seconds and its camera stands still, it is drawn
  30 to 41 times a second instead of as often as the screen can (60 to 240), which spares a phone's battery and a laptop's fans. A key, the
  mouse or a finger wakes it before the next picture. Battles never rest.

---

## 8. Platform

- Static site on GitHub Pages at `https://ka1e27.github.io/hex-dominion/`. All paths relative.
- Zero dependencies, no build step, vanilla ES modules. The page asks no other server for
  anything, its letters included: one that did not answer would keep the game from starting.
- Works on desktop (mouse + keyboard) and phones (touch: tap-select, drag-send, pinch-zoom,
  two-finger pan), portrait and landscape.
- Installable PWA with an offline service worker. A visit runs the newest version; one that arrives incomplete never leaves
  the player on the loading screen: the game loads again by itself once, then says what happened and offers "Try again".
- Save in `localStorage` (new key, independent of v1), autosave every 5 s and on hide; the
  in-progress battle is saved too, so a reload resumes the fight. Export/import save string
  in settings: it takes the results of the challenges along, and an import takes away none
  that are there.
- `?dev=1` enables a developer panel (grant gold, reveal map, win/lose battle, idle income ×8,
  reseed).

---

## 9. Explicitly out of scope
Multiplayer, accounts, servers, monetisation, energy timers, random loot. Multiple troop
types (the v1 lesson: one troop type plus settlements, terrain, towers, interception and
powers gives more real decisions than eight unit types did).

## 10. The Living Frontier (round 4, 2026-10-02): your land must be held

The user's direction: rivals counterattack the regions you hold, you fortify them, fortifications
change hands when a region falls, several battles can run at once and you switch between them,
Generals command the fronts, and a second currency (Renown) speeds up prosperity. This section
supersedes the earlier "conquered regions are permanent" and "one currency" rules.

### 10.1 Counterattacks (while you play)
- **Who attacks:** a rival faction (never the Free Folk) with a region bordering yours.
  - It marches on one of your border regions.
  - It is **telegraphed**: a war band marches visibly across the map, a leader line plays,
    and a toast reads "The Crimson Legion marches on Fenwall: arrives in 45 s [Go]".
- **Pace** (starting values, tuned by balance):
  - about one attack per bordering rival every ~10 min of active play
  - aggressive ×1.4; swarm ×1.6 but weaker; defensive mostly after you take one of theirs
  - a decapitated faction attacks half as often
  - at most 2 incoming or ongoing defenses at once
  - a 15 min cooldown per region after it's attacked; a Vendetta (§10.14) keeps to it too
- **A band that cannot come** (PLAN-PHASE22 22F): while a battle holds the region, or the only land the band could come from, it waits at the border and says so. If you take
  that land, it turns back, the notice says why, and nothing it stood for is used up. (Taking the way in is an answer to a raid, and to a Vendetta.)
- **Grace:**
  - none during the tutorial or the first 20 min of a realm; 10 min in every later dynasty (PLAN-PHASE25 25D: who has held a border before needs no lesson, and the calm was nearly half of a dynasty)
  - none before you hold 4 regions
- **The defense battle** is fought in YOUR region:
  - **Defending:** your settlements with their militia garrisons (§10.4) and your
    fortifications (§10.3).
  - **Attacking:** the enemy war band at a camp on their border, plus partial garrisons of
    their adjacent settlements.
  - **Front lines (§4.4)** apply to both sides.
  - **You win** by holding your keep until the siege timer runs out (about 90–150 s by tier)
    or by destroying every attacker.
  - **They win** by taking your keep: your remaining sites surrender, and the region becomes
    **occupied** (§10.2).
- **Rewards:** a defense won pays a bounty-style reward plus Renown (§10.7).

### 10.2 Occupation
- An occupied region becomes the attacker's. Its income stops, and its **prosperity is frozen,
  not erased**.
- Its fortifications now **fight for the occupier**: their towers shoot you. Its Works stand idle until it is retaken.
- It shows as a frontier target, "Occupied by the Amber Horde: Retake". Its garrison is what
  the region has under a rival, plus the captured fortifications.
- **Retaking it** restores income, the frozen prosperity, and every building. Retaking pays
  Renown.

### 10.3 Fortifications (defenses per region)
- **Slots:** each owned region has **2 fortification slots**, +1 at Prosperity II. They are
  separate from Works.
- **Building:** with gold, from the owned-region card.

| Fortification | per level |
|---|---|
| **Arrow Tower** (I–III) | a real tower site in the region; range and volley rate grow |
| **Walls** (I–III) | the keep and forts defend ×1.5 / ×1.65 / ×1.85 |
| **Militia Hall** (I–III) | militia garrisons +60% / +100% / +140%, and they refill faster |
| **Beacon** (I–II) | +20 s / +40 s of warning before an attack; your squads +10% speed in this region's defenses |

- When a region falls, its fortifications are captured with it (§10.2) and returned when you
  retake it. Over-fortifying a frontier region you can't hold therefore feeds the enemy.
- The table shows starting values. The live numbers are tuned in `game/config/frontier.js` (the Arrow Tower
  was strengthened; Walls I was raised so that every pair of fortifications is viable).
- **Enemies probe weak spots:** a raid prefers your less-defended border regions (low
  fortification levels, low militia, recently drained), and a war band sent at a fortified region
  comes better prepared (larger, scaled by the target's fortification levels). Fortifying is
  protection, not immunity.
- Fortifications show on the map as real structures (towers, wall rings).

### 10.4 Militia garrisons
- Each settlement in a region you own holds a **militia garrison** that refills over time,
  full in about 8 min after a defense. Militia Halls raise it.
- Militia defend in defense battles. In your own attack battles the halo still uses the small
  border share, so attacks aren't trivialised.

### 10.5 Several battles at once
- Up to **3 battles** can run at the same time (e.g. your attack plus two defenses). Every one
  keeps running whether you watch it or not.
- **Battle tray** (under the HUD): one chip per running battle showing the region, kind
  (sword = attack, shield = defense), a strength bar, its clock, and a pulse when more troops march on one of your
  settlements than hold it.
  - Click a chip, or press Tab, to **switch**: the camera flies there and you command it.
  - Over a battle on a phone it is one line: the other battles, and the Delegate switch of the one you watch. The commanders are chosen on
    the map.
  - New attacks can be started from the map while defenses run.
- **On the world map:** contested regions show crossed swords, and incoming war bands march
  visibly.
- **Speed and pause are global:** they apply to every running battle. Retreat applies to the
  battle you're watching.
- **A settlement can only be in one battle at a time.** A region that is a battle target is
  excluded from other arenas' halos.

### 10.6 The Steward (your troops when you're not watching)
- Every battle you aren't watching (or any you set to **Delegate**) is commanded by its
  **commander**: a General (§10.8), or a basic Militia Captain.
- **Its aim, per the user: keep your troops and buildings alive as long as possible:**
  - reinforce threatened sites early
  - pull troops back into defensible sites (keep, forts, towers). No General does this yet
    (`GENERALS.steward.tacticsFromLevel`: with it a level-10 General held 98 % of the raids, and there was nothing left to defend)
  - never send into a losing fight
  - retake a site only with clear odds (≥ 1.5×; a Bold General ≥ 1.3×)
  - use defensive powers (Bulwark, Levy) when they're ready
  - in an attack it holds what it has and attacks only with overwhelming odds (≥ 2×; a Bold General ≥ 1.7×). A full keep behind its walls never gives those, so an attack that has
    stood still for 20 s, with nothing of its own threatened, is pressed: over the next 30 s it sends its reserves too and takes smaller odds, down to 1.1×, and less when its settlements bring up more
    strength than theirs, for then every wave costs them more than it costs you (PLAN-PHASE22 22J)
  - it never retreats a battle (only you can)
- The commander's style (§10.8) changes how well and how it holds.

### 10.7 Renown (the second currency)
- **Earned from deeds:**
  - each crown: 1
  - a defense won: 2 (3 if no settlement was lost)
  - retaking an occupied region: 2
  - later, bosses and events (§10.9)
- **Spent on:**
  - **Festival:** a region instantly gains one prosperity level. The cost rises by level and
    with each festival held.
  - **General training:** a General gains a level.
  - **Hire a mercenary General.**
  - **Muster:** instantly refill a region's militia.
- It shows in the HUD next to gold (a laurel). Crowns now pay something you can feel.

### 10.8 Generals
- **Recruiting:** you start with one named General. Toppling each rival capital recruits
  that faction's champion; mercenaries can be hired with Renown.
- **Each General has:**
  - a **passive** (while commanding)
  - an **active ability** (once per battle, a button in the battle HUD)
  - a **steward style**: *Stalwart* (holds sites), *Bold* (counterattacks), *Cunning* (uses
    powers), or *Swift* (relocates troops fast)
  - a **level** (1–10) gained from battles and defenses, with a **1-of-2 skill pick** at each
    level that shapes the passive, ability or style
- **Assignment:** a General commands one battle at a time. Attacks: pick on the region card
  (default: the best one free). Defenses: the free General closest to the region is assigned
  when the attack is announced; change it in the tray.
  - A battle with no free General gets a Militia Captain (weak steward, no passive).
- **Losses:** losing a battle, a retreat included, **wounds** its General for 10 min. A Duel lost costs nothing. An attack left before anybody marched or a power was used is called off: it was no battle, costs nothing and leaves a region in Unrest as it was (PLAN-PHASE23 23E).
- **Persistence:** Generals carry across dynasties, so their levels and skills are long-term
  progress.
- Their names, portraits and voices tie into the rival leaders and factions (§3.6).

### 10.9 A varied map (later phase)
- **Region types:**
  - Gold Mine (big bounty)
  - Monastery (Renown, free scouting)
  - Bandit Hold (elite fight)
  - Ruins (a Renown cache)
  - Dragon's Lair (a once-per-dynasty boss)
- **Battle twists:**
  - Night: towers see half as far; counts hidden until scouted
  - Blizzard: slower marches
  - Flooded: rivers can't be crossed
  - Holy Ground: no powers
  - Siege: walls before the keep, which also suits capitals
  - Raid: capture 3 shrines instead of the keep
- **Opt-in world events:** a merchant, a plague in rival lands, a rival leader's duel.

### 10.10 While you're away (per the user: only a gentle trickle)
- Attacks don't happen live while the game is closed. On your return, a reduced number of
  attacks (about one-fifth of the live rate) are **resolved automatically** from your
  fortifications, your militia and your Generals: the free one nearest the region holds it, as in a live raid (one still
  wounded at that hour does not; with none, or under Lone Banner, the Militia Captain does). Nobody earns XP or is wounded.
  Until PLAN-PHASE19 19G the Captain held every one of them. Over 8 hours away a Marshal of level 1 brings the regions
  lost from about 0.8 to 0.5.
- A war band already on the march when the game closes stays what it is: the gentle first raid, or one thinned by Deserters (19G).
- **A battle left running stands still** until you are back; what it holds is not raided meanwhile, and a band it holds up goes on waiting (PLAN-PHASE22 22E).
- An absence starts at a minute (the welcome-back card's): a tab switch or a quick reload resolves nothing, and the raids
  and a Vendetta on the march keep marching (PLAN-PHASE17 17I).
- **Limits on losses:**
  - A region can only be lost while away if the absence is over 3 h.
  - At most 1 region per 4 h away, and at most 2 per absence.
  - Never your home region.
- **The welcome-back card reports it:** "While you were away: 4 attacks repelled at Fenwall
  and Lowshire. Brindle was occupied by the Amber Horde: retake it." A region that threw attacks back and then fell is named once:
  "Kilgard threw back 2 attacks, then fell to the Amber Horde: retake it."

### 10.11 Phase 2 detail: Generals (supersedes the summary in §10.8 where more specific)
**The roster** persists across dynasties (stored outside the per-dynasty state).

| General | Joins | Style | Passive (while commanding) | Active (once per battle) |
|---|---|---|---|---|
| **Marshal** (seeded name, e.g. "Marshal Edric") | at the start | Stalwart | your settlements +15% defence | **Shield Wall:** Bulwark on every settlement you hold, for 5 s |
| **Crimson Champion** (seeded, e.g. "Gorran Redhand") | when you topple the Crimson capital | Bold | in an attack, all your troops +25% attack | **Charge:** your next 3 squads march +50% faster and hit +30% harder |
| **Violet Oracle** (e.g. "Sister Veyl") | when you topple the Violet capital | Cunning | power cooldowns −20% | **Foresight:** every enemy squad's target is revealed and enemy squads march −30% for 8 s |
| **Amber Outrider** (e.g. "Tamsin of the Steppe") | when you topple the Amber capital | Swift | squads +20% march speed, settlements +20% troop growth | **Raid:** a free squad (45% of the camp's starting troops) rides from your strongest site to the target |
| **Gravewarden** (e.g. "Sexton Mourne") | when you topple the Ashen Host's Barrow Keep (PLAN-PHASE6) | Stalwart | 10% of the enemies killed attacking a settlement of yours join it | **Raise the Fallen:** the troops you lost in the last 20 s rise at your strongest site (at most 25% of the camp's starting troops) |
| **Admiral** (e.g. "Dagny of the Reef") | when you topple the Sea Kings' Tide Fortress (PLAN-PHASE12) | Swift | by the sea: +25% troop growth, and your squads on sea lanes take no tower fire | **Broadside:** every enemy settlement on the coast loses 2% of its troops a second for 8 s |
| **Mercenary** (up to 2, hired with Renown) | on hire | a seeded style | one smaller passive (+10% camp troops, +10% speed, or +10% defence) | **Pay the Bonus:** +20% troops at the camp |

**Every one of them is worth taking along** (PLAN-PHASE24 24E). In fights the Militia Captain wins six times in ten, a General of level 1 wins 14 to 23 more in a hundred, one of level 10
22 to 34 more (`tools/generalsWorth.mjs`). What decides a fight is how many troops there are and how strong, all through it: a passive of that kind counts,
and an ability that helps once hardly does. They are good at different things: the Champion is the one to take against the Free Folk (the Marshal, the Gravewarden and the Oracle win no more
there than the Captain), and the Gravewarden and the Marshal hold a region best. The cards' chances say so.

**A rival's former leader knows that rival** (PLAN-PHASE24 24I): in an attack on one of their old regions, in any dynasty, all your troops have +35% attack with them in command. The region card says "Knows them: +35% attack" above
the picker. So each front has its own General; before, the Marshal led four attacks in five in every dynasty. Where no power can be used (Holy Ground, Iron Will) the Oracle is never the one proposed.

**Levels 1–10.** Nobody is more than two levels below the best of the roster: who joins comes at that level, their skills still to pick, and the others learn with the best
(PLAN-PHASE24 24I; before, every champion began at level 1 beside a Marshal of level 8 and never led). XP comes from battles commanded:
- a win: 100
- a defense won: 80
- a loss: 40

The Usurper has no champion to give. Each level adds 6% of the passive's own value (the Marshal's +15% is +23% at level 10). At **levels 2, 4, 6, 8 and 10** you pick **1 of 2 skills** from that General's tree; the choice is permanent, and a respec costs Renown. Skills change the active, the passive or the steward. Examples:
- *Marshal:* "Shield Wall lasts 2 s longer" or "Shield Wall heals 10% of garrisons"
- *Outrider:* "Raid sends two squads" or "Raid squads ignore tower fire"
- *Steward skills:* "Steward never abandons a fort", "Steward sees 4 s further ahead", "Steward thinks faster"

**Every pick does something, whatever was picked before it** (PLAN-PHASE19 19G; a unit test tries every path through every
tree). Where a skill could come twice and mean nothing the second time, the pick offers another one instead (the Outrider's
sixth level). "Steward thinks faster" counts again each time.

**Steward quality** improves with level: faster thinking and looking further ahead. A level-1 General already holds better than the Militia Captain.

**Assignment:**
- Each battle has a commander slot; a General commands one battle at a time.
- **Attacks:** pick on the region card ("Commander: Marshal Edric ▾"); the default is the free General with whom the card's chance is best, which is how good that kind of General has proved at their
  level (the Admiral, whose skills need the sea, comes last for a region without a coast).
- **Defenses:** the free General nearest the region is assigned when the attack is announced; change it from the tray chip. Two bands on the march
  never count on the same General: the second gets the next nearest, or the Militia Captain (PLAN-PHASE22 22C).
- With no free General, the Militia Captain commands.
- **You** command when you watch a battle, and the General's passive and active still apply.
- **Wounds:** losing a battle wounds its General for 10 min; a retreat is a lost battle, a Duel lost is not. Renown heals them at once.

### 10.12 Phase 2 detail: Renown and Festivals
**Earned:**

| Deed | Renown |
|---|---|
| each crown | 1 |
| a defense won | 2 (+1 if no settlement was lost) |
| a retake | 2 |
| toppling a capital | 3 |

**Spent** (starting values; tuned):

| Spend | Effect | Cost |
|---|---|---|
| **Festival** | an owned region's prosperity rises one level now, and its tenure clock jumps to that level's threshold so natural growth continues from there | 3 × the target level, +25% for each festival this dynasty |
| **Training** | a General gains a level | 2 × the current level |
| **Hire a Mercenary** | up to 2 | 12 |
| **Muster** | refill a region's militia now | 1 |
| **Heal** | a wounded General returns now | 2 |
| **Respec** | a General picks their skills again | 5 |

Renown persists within a dynasty and resets on a new one. Generals keep their levels.

**UI:**
- a laurel counter in the HUD beside gold
- the owned card's prosperity row gets "Festival · 6 Renown"
- the fortifications/militia row gets "Muster · 1"
- a **Generals** HUD button opens the roster: portrait-emblem, level and XP bar, passive, active, style, skill picks, Train / Heal / Respec, and Hire for mercenaries
- the battle HUD gets the commander's **ability button**
- the tray shows each battle's commander

### 10.13 Phase 3 detail: a varied map (supersedes the summary in §10.9)
Variety arrives after the first ring: no types or twists on the tutorial region or first ring,
so the opening stays clean. Everything is seeded per world, shown on the region card before you
commit, and revealed in full by Scouting.

**Region types** (about 1 region in 4 beyond the first ring; at most one type per region):

| Type | On the map | What it does |
|---|---|---|
| **Gold Mine** | pickaxe | bounty ×3; +25% of the region's income while held |
| **Monastery** | bell tower | +3 Renown on conquest; regions within 2 are scouted for free while you hold it |
| **Bandit Hold** | skull banner | an elite fight: an extra Bandit Camp site with veteran troops (+30% attack and defence). Reward: bounty ×2, +2 Renown |
| **Ruins** | broken arch | an Ancient Tower site (a strong tower) defends it; +5 Renown on first conquest |
| **Dragon's Lair** | dragon | **one on nearly every continent (3 of 200 have no place for it), deep:** a boss battle (below), **optional**: a dynasty can be founded without it; +10 Renown and a dynasty-long boon, **Dragonscale** (every fortification you build counts as one level higher, up to its top level; an upgrade that would change nothing is not sold) |

**The Dragon (boss mechanics in the sim):**
- **Movement:** the dragon perches on an enemy site and flies between them.
- **Fire:** every ~12 s it breathes fire on the player's strongest nearby site or squad cluster (an enemy Firestorm with a 1.5 s telegraph).
- **Defeat:** troops assaulting its perch damage it; it has a health bar. Defeat it and the region surrenders.
- **Telegraphs and counterplay:** split your forces, bait the breath, Bulwark the target.

**Battle twists** (about 1 region in 3 beyond the first ring; at most one per region):

| Twist | Effect |
|---|---|
| **Night** | tower range −50% (both sides); enemy garrisons show "?" until scouted or adjacent to your land |
| **Blizzard** | march speed −30% (both sides); Firestorm +50% |
| **Flooded** | river crossings are impassable except on road bridges |
| **Holy Ground** | powers can't be used (General abilities still can); its garrisons start smaller, and at no more than twice their cap |
| **Siege** | a **Gate** site stands before the keep; the keep can't be assaulted until the Gate falls. The Gate is a wall: it holds with its own garrison and is never reinforced from the keep. **All rival capitals have Siege** (this also gives capital fights a second phase, from the backlog) |
| **Raid** | 3 Shrine sites appear, always three (PLAN-PHASE20 20B); take and hold all 3 at once for 10 s to win, or take the keep as usual |

**World events** (opt-in; about every 15 min of active play, the first after 25 min in a realm's first continent and after 12 in a later dynasty; at most one pending; never in the tutorial, and never during a battle: an open offer waits there with its time standing still, one that falls due comes once the map is back, PLAN-PHASE23 23E):
- **Merchant:** a caravan offers one deal for 90 s, e.g. a free fortification level in a region of your choice for gold, or gold for Renown.
- **Plague:** a rival faction's regions are −20% strength for 10 min. A window to strike, shown on their regions with a sickly tint.
- **Duel:** a rival leader challenges you: a short no-powers battle against their champion's war band in a contested region, for +3 Renown (more with the Duellist deed; the offer and the card show what a win pays), or no shame in declining.

- **Deserters:** a bordering rival's troops desert to you: that rival's next raid is 30% smaller, or every militia of yours is full at once.
- **Harvest Festival:** for a minute's income prosperity grows three times as fast for 10 min in every region you hold.
- **Shipwreck** (archipelagos only): salvage it for 90 s of income, or search it for a Relic (about 1 in 3).

A toast offers Accept / Decline with a countdown (a Shipwreck: its two choices), and the Chronicle remembers them. A rival who has a reason to
speaks: the one challenged for, plagued or deserted, a neighbour who grumbles about the caravan or the feast; a Shipwreck passes in silence.

**Balance intent:**
- Types and twists change *how* a fight plays, not mainly how hard it is.
- Labels and win chance include them (Night is harder unscouted; Siege is longer).
- Gold Mines and Monasteries make route choice matter.
- Bandit Holds and the Dragon are optional peaks: hard, well rewarded, and clearly labelled.

### 10.14 Phase 4: Goals and Rivals (2026-10-03)
Full spec and contract: `docs/PLAN-PHASE4.md`. Tuned values below supersede the plan where they differ.

The Phase 4 problem: there was no goal between "this battle" and "this continent". It adds:
- **Bounty Board:** 3 seeded contracts (13 kinds; only ones you can currently complete are drawn, under the dynasty's Edict and Challenges too, never two of the same kind, after one that was paid another kind where there is one, and a General by name only when you have two; PLAN-PHASE27 27B). It lives in the Regions panel, because the phone HUD is full; "Regions" shows a dot when it opens and when a new contract comes, until somebody has looked. A challenge has no board.
  - Rewards: gold, 0.7 to 2.4 conquest bounties (Plunder, perks, stars and Deeds count for it as they do for a conquest; PLAN-PHASE25 25D), plus Renown or General XP on harder contracts.
  - Reroll: free every 20 active minutes, otherwise 1 Renown.
  - A contract that can no longer be done in this dynasty makes room for another by itself, never while a battle is fought (PLAN-PHASE24 24J).
  - A region whose conquest would fulfil a contract that names a kind of region wears a gold dot on its map label, a line on its card with the pay, and a sign in the Regions list (24J); none where only mountains lead there.
- **Conquest Streak:** conquests within 8 active minutes of each other multiply gold bounty: ×1.1 / 1.2 / 1.3 (capped at ×1.3; ×1.5 made the first dynasty too fast).
  - A won defense refreshes the window.
  - A lost or retreated *attack* breaks it (a defense retreat does not, PLAN-PHASE5 §5E).
  - All it does is raise bounties: where no gold is paid (five of the six scenarios) it counts in silence, with no flame and no word (PLAN-PHASE17 17AF).
  - It shows as a flame chip under the gold.
- **Deeds:** 15 deeds with 36 tiers, kept forever in `state.generals.deeds` (they survive dynasties and New Realm). Each earned tier gives a small capped permanent bonus, about +10% power-equivalent in total. Shown in the Realm panel.
- **Grudges and Vendettas:**
  - **Grudge:** each rival leader has 0–100. Taking a region adds +16 (+12 rarely filled before the capital fell), a capital +40. Beaten raids, sabotage and Duels add smaller amounts. It decays slowly while you play.
  - **Warning at 50:** a voice line.
  - **Vendetta at 100:** a raid the leader leads in person, with a 90 s warning, a ×1.5 war band, and a **Champion** squad (power 2.0) that marches on your keep, or on the settlement in his way. Killing the Champion cuts the war band's attack by 20%.
  - **Win:** a Trophy (their banner in the Realm panel, +5% attack against them in every battle, stacking to 3) and +4 Renown.
  - **Loss:** the region is occupied and the Grudge drops to 30.
  - A leader whose capital you hold is broken and never swears a Vendetta. Measured: Vendettas are held 82% of the time (target 70–85%: a peak, not a formality).
- **Leader voices:** 8 new triggers: grudge, vendetta, vendettaWon/Lost, plague, merchant, duelWon/Lost. The `vendetta` line is gap-exempt.
- **Envelope:** a dismissed world-event offer can be reopened from an envelope pip until it expires. A festival that the realm cannot pay for yet says what it costs, and its offer comes back by itself.

### 10.15 Phase 5: Dynasties that change the rules (2026-10-03)
Full spec and contract: `docs/PLAN-PHASE5.md`.

The Phase 5 problem: founding a dynasty was "the same game, bigger". Now each dynasty is different:
- **Edicts:** choose 1 of 3 at founding; 4 with the Heralds Legacy node. The pool has 10 trade-offs, e.g. Age of Iron, Merchant Princes, Long Winter, Iron Frontier, Peace of the Crowns, Age of Dragons, Bounty Hunters, Grand Festival, Warrior Kings, Open Roads. Each lasts the dynasty. The first dynasty has no Edict.
- **Legacy:** points equal to the stars earned at founding (stars keep their +3% income/bounty), spent in a lasting 3-branch tree (War / Realm / Court, 15 nodes). Nodes add options rather than percentages, e.g. Quick Conquest, a 4th Edict choice, an extra contract slot, free scouts, weaker capital Gates.
- **Challenges:** opt-in at founding: Iron Will (no powers), Overrun (enemy troops ×1.4), Lone Banner (no Generals). Each completed dynasty with a challenge on pays +50% Legacy at the next founding, plus a laurel in the Realm panel.
- **Quick Conquest** (Legacy): Easy regions only (Fair ones too with the Cartographer Boon), never Bandit Holds, the Lair or capitals. The battle is fought out at once by the same player the campaign tool uses, with your commander's passive, and pays the Victory crown only, at 75% bounty. Watching the battle stays the better-paying way. A lost one costs what any lost battle costs (the streak, the commander's wound, a cursed Boon's price) and says so (PLAN-PHASE17 17Z).
- **The founding ceremony:** dynasty summary → Legacy → Edicts → Challenges → the new continent. Its offer is fixed for the dynasty: reopening the ceremony, or a reload, offers the same Edicts and leads to the same continent (PLAN-PHASE17 17J).
