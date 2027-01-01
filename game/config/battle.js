// Battle tuning. Owned by the battle module; the balance harness tunes these.
import { THRONE } from './crown.js'; // PLAN-PHASE13: the Throne's patience
export const TICK_SEC = 0.05; // fixed simulation timestep (20 Hz)

// Caps are DESIGN §4.2's table x2 (camp 80 -> 160); an enemy settlement's own is this x ENEMY_SCALING.capPerDepth per depth (and
// capitalCapMult, freeFolkCapMult), and no garrison starts above it (battle/garrison.js).
export const SITE_TYPES = Object.freeze({
  hamlet:  { growth: 0.35, cap: 40,  def: 1.0 },
  village: { growth: 0.7,  cap: 80,  def: 1.0 },
  town:    { growth: 1.0,  cap: 120, def: 1.1 },
  fort:    { growth: 0.45, cap: 120, def: 1.8 },
  tower:   { growth: 0.2,  cap: 50,  def: 1.4, range: 2.6, volleySec: 0.5, volleyKills: 1 },
  keep:    { growth: 1.2,  cap: 180, def: 1.6 },
  camp:    { growth: 0.8,  cap: 160, def: 1.2 },
  // A varied map (DESIGN §10.13; game/config/features.js has their garrisons): a Bandit Hold's camp (its veterans' +30% attack and
  // defence ride on the site), a Siege's Gate (the keep cannot be assaulted until it falls), a Raid's Shrines (hold all three).
  bandit:  { growth: 0.5,  cap: 100, def: 1.2 },
  gate:    { growth: 0.25, cap: 120, def: 2.0 },
  shrine:  { growth: 0.2,  cap: 40,  def: 1.0 },
  // PLAN-PHASE12: an archipelago region's quay (its harbour site when it has no harbour settlement, config/sea.js HARBOUR.quayTroops): a
  // hamlet's numbers, one more soft target that opens the sea lanes to whoever holds it
  harbour: { growth: 0.35, cap: 40, def: 1.0 },
});

// The Free Folk strike back (PLAN-PHASE23 23F; battle/strikeBack.js): once a battle their keep answers your first capture.
// Without it nothing in the first twenty minutes of a dynasty could cost you anything (their regions never attack and send no war bands).
export const STRIKE_BACK = Object.freeze({
  fromTier: 2,     // the first ring stays without: it teaches the send, not the defence
  afterSec: 5,     // seconds between your first capture and the call to arms
  warnSec: 3,      // ... and from the call (float text, horn, the Reeve's line) to the march
  share: 0.5,      // of the keep's garrison
  minTroops: 6,    // fewer than this would only feed you the squad: it waits until the keep has more
});

export const BATTLE = Object.freeze({
  baseSpeed: 0.9,            // hexes per second on cost-1.0 terrain
  overCapBleed: 0.02,        // fraction of the excess lost per second above cap
  minBleed: 0.5,             // troops per second, minimum bleed while above cap
  interceptRadius: 0.35,     // hexes: opposing squads closer than this fight
  fightRateFrac: 0.6,        // strength traded per second as a fraction of the smaller side (fights last 0.5-2 s). Faster trades (1.0 with a minimum of 45) shaved only 5% off mid and capital fights and cost the campaign dearly (36 seeds: battle win rate 76% to 67%, Easy fights won 88% to 80% even after refitting the card, Unbroken in mid regions 55% to 25%): quick trades take away the window for staggered reinforcements and relieving a threatened settlement
  fightRateMin: 20,          // minimum strength traded per second; a garrison regrows < this per second (1.92 x growth x atk x def), so no keep is an unbreakable stalemate
  arenaPlayerDepth: 2,       // player-owned tiles within this many hexes join the arena (DESIGN: 4; at 4 the border garrisons out-weighed the camp)
  // Back to DESIGN's starting garrisons (the earlier 1.5-2x raise made tier 1 read Fair and gave
  // 1000-troop keeps once tiers compound); depth comes from ENEMY_SCALING now, not raw size.
  enemyStart: { hamlet: 8, village: 12, town: 18, fort: 22, tower: 10, keep: 35 },
  playerGarrisonFloor: 4,    // troops every own border settlement starts a battle with at least (garrisonShare x cap alone is 1-4)
  freeFolkGrowthMult: 0.25,  // passive Free Folk regrow slowly (was 0.4): a too-strong one must not be a 240 s stalemate that only gets worse while you wait
  sendFractions: [0.25, 0.5, 0.75, 1.0],
  defaultSendFraction: 0.5,
  // Front lines (DESIGN §4.4): the arena guarantees a fight that opens on soft targets. If fewer than this many
  // settlements other than the keep can be attacked from the War Camp at the start, arena.js opens a corridor of
  // connector (link) tiles, across as few foreign tiles as possible, to the nearest one that cannot. The first ring
  // (the tutorial fights) opens on two: with one, a first-timer's opening fight ran about 10 s longer (median 69 s against 61 s
  // without front lines, 30 seeds), with two it is back to 61 s. The same corridors connect any of the player's own
  // border settlements the camp could not otherwise reach. A corridor tile costs this much extra to cross when the
  // corridor is planned, so it cuts through as little enemy land as it can.
  openingTargets: 1,
  openingTargetsFirstRing: 2,
  // "Take the near settlements, then the keep": when true, arena.js also guarantees that every settlement other than the keep
  // can be taken, in some order, before the keep (opening a corridor wherever the keep's land is what walls one in).
  softBeforeKeep: true,
  corridorTilePenalty: 20,   // crossing a foreign tile costs this much extra when a strip is planned, so the fewest foreign tiles always wins
  corridorMaxTiles: 3,       // a border march is at most this many tiles (DESIGN §4.4: "a short strip"); a guarantee that needs more is not given
  // PLAN-PHASE15: ... except "take the near settlements first" (softBeforeKeep), which may use a strip of up to this many tiles as a last
  // resort. Without it a settlement walled in by the keep's land fed the keep from behind, out of reach: with only the War Camp and no
  // powers (Holy Ground) such fights were lost at any strength (Penhold, seed 11 D3: 0 of 21 probes, up to a 2.7 raw ratio)
  corridorMaxTilesLastResort: 6,
  // The War Camp's approach (arena.js planApproach): a region whose border with the player is only mountains is reached by a strip of at
  // most corridorMaxTiles tiles from the player's nearest passable land. With this on, the strip may climb the ridge (the mountain tiles
  // on it become hill tiles flagged `pass`, a pass over the mountains); off, it may only use passable land round the ridge, and about
  // 2.5% of frontier regions (16% of conquest states have one) cannot be attacked until another neighbour is taken. Measured over
  // 20,064 conquest states: blocked frontier regions 3815 of 146187 (off) against about 0.1% (on).
  approachCrossesMountains: true,
  // An attack whose War Camp and squads are gone, and whose last settlements no road leads to or from, is lost after this long (it would never end)
  cutOffSec: 10,
  corridorKeepPenalty: 40,   // and a foreign tile on the keep's tile or next to it costs this much more: a strip hugging the keep reads as a highway
});

// The War Camp's arrows (Region Works, DESIGN §5.8): `PlayerStats.campVolleyLevel` (0..3, the Watchtowers next to the target
// region) lets the player's War Camp loose a volley at the nearest enemy squad in range, like a tower. `volleySec[level - 1]`
// is the gap between volleys: a level-III camp shoots at 36% of a tower's rate (SITE_TYPES.tower.volleySec). Measured with the
// bot (tools/balance.mjs --works=watchtower1:N): worth x1.11 / x1.13 / x1.18 of Army Power at level I / II / III. The first
// table, [1.6, 1.1, 0.7] (x1.15 / x1.23 / x1.40), made the Watchtower the best Work by far: a campaign that built it first
// finished 20-25% sooner than one that built nothing, and Barracks, Shrines and Stables were not worth a slot.
export const CAMP_VOLLEY = Object.freeze({
  range: 2.6,                  // hexes, as a tower
  volleySec: [2.6, 1.9, 1.4],
  kills: 1,                    // x the owner's attack, as a tower
});

// How long a person stays in one fight (DESIGN §4.7: battles of 60-150 s). The calibration tools stop a battle at this many seconds and count
// it lost, which is what a player who retreats from a slog does: the difficulty labels, the campaign and the bot's win rates all
// mean "wins within this time". By band: the first two rings near home, the body of the campaign, a rival capital. Before, the cap
// was 480 s, and Free Folk keeps at ring 2 (passive, never attack) were "Easy" although beating them took 4-5 minutes.
export const PATIENCE_SEC = Object.freeze({ early: 150, mid: 240, capital: 300 });

// Later dynasties fight bigger garrisons on purpose (DYNASTY.enemyMult*), so the patience grows with them: this share of the band's seconds per
// dynasty above the first.
export const PATIENCE_PER_DYNASTY = 1;
// PLAN-PHASE14: ... but never past this many seconds (the Throne has its own). Won battles take a median 2-2.5 minutes in EVERY dynasty
// (tools/_p14pace.mjs, 12 seeds, human and optimal), so a dynasty-7 patience of 17-35 minutes only measured stalemates: one timeout
// was a 35-70 minute wait for a person. QUICK's cap (min(maxSimSec 600, 2 x this)) is unchanged at every dynasty.
export const PATIENCE_MAX_SEC = 600;

/** The patience cap for a region: its band's seconds, longer in later dynasties. Tools only. */
export function patienceFor(region, dynastyLevel = 1) {
  if (region.throne) return THRONE.patienceSec; // PLAN-PHASE13: the Throne of Ages (a timeout past 15 minutes)
  const base = region.isCapital ? PATIENCE_SEC.capital : region.tier <= 2 ? PATIENCE_SEC.early : PATIENCE_SEC.mid;
  return Math.min(PATIENCE_MAX_SEC, base * (1 + PATIENCE_PER_DYNASTY * Math.max(0, dynastyLevel - 1))); // tougher dynasties are meant to be longer
}

// Supply lines (DESIGN §4.3): a standing order from one settlement to another. While it stands, the source sends
// `fraction` of its troops every `intervalSec` whenever it holds at least `minTroops` and has a route.
export const SUPPLY = Object.freeze({
  minTroops: 10,
  intervalSec: 3,
  fraction: 0.5,
});

// The forecast of a send and of an attack on your settlements (battle/sim.js previewSend, scenes/battleThreat.js) plays the battle on.
export const FORECAST = Object.freeze({
  maxSec: 120,        // ... for at most this many battle seconds
  shortTries: 2,      // a send that fails is played again with the troops it lacks, at most this often: "12 short" must be enough
  refreshMs: 200,     // and is asked again at most this often (real time) while the pointer stays over one settlement
  sliceTicks: 20,     // A whole one takes about 4 ms on a computer, 15 to 45 on one four times slower. So it is played in pieces of this many ticks,
  frameShare: 0.1,    // as many to a frame as fit into this share of its time
});

// The finish (PLAN-PHASE24 24G, battle/ai.js beaten): in an attack, an enemy that goes on the offensive at all ends a battle it has won. The player is beaten
// with under `ofEnemy` of its strength and under `ofMost` of the most men they had in this battle, until they are back at `rallied` of that. Once that has
// lasted `afterSec` the enemy plays with `window`: nobody waits, and a wave is at least `men` strong and twice what the settlement holds. Before, the two or
// three men it thought it needed walked into a last tower's arrows one by one, for ever. Measured on 623 attacks by the bot, each played to its end or to ten
// minutes (weak and strong armies): 139 without an end became 122 (the rest: no road to the player's last settlement, hint V7), 123 won became 120. An army
// does come back from a last settlement now and then: with `rallied` at a half, or the finish at once, most of those (12 of 239) were lost.
export const FINISH = Object.freeze({
  ofEnemy: 0.05,
  ofMost: 0.1,
  rallied: 0.12,
  afterSec: 20,
  window: Object.freeze({ men: 12, margin: 2, sources: 9, maxCommit: 1, softOnly: false, neutrals: false }),
});

// Enemy scaling by DEPTH (progression.js enemyDepth: every region but the start is a rung on one evenly spaced
// ladder from 1 to the table's last entry, so each conquest is one small step up, in worlds of any size).
// Troops, settlement caps and per-troop attack/defence all follow depth. Measured with tools/campaign.mjs.
export const ENEMY_SCALING = Object.freeze({
  freeFolkTroopMult: 1,      // garrisons of passive (Free Folk) regions x this on top: farmers, not soldiers; they never open an attack (STRIKE_BACK: one answer a battle)
  troopAtDepth1: 1.15,       // garrison x this at depth 1 (the tutorial fight: about a minute for a first-timer) ...
  troopPerTier: 2.5,         // ... and x this for every further depth (depth d is troopAtDepth1 x this^(d-1)). Steep on purpose: difficulty comes from
                             // garrison size while atk/def climb gently (below); a strength-trade fight needs troops in proportion to strength
                             // whichever way it is split, so this is the pace lever, not the fight-length lever (that is PATIENCE_SEC)
  growthPerTier: 1,          // regrowth is per-site, not per-depth: deeper keeps hit harder, they do not refill faster (stalemate bound, see fightRateMin)
  // Enemy atk AND def by depth (index = depth, last entry repeats). Tier 1 is 0.88: a leisurely first-timer wins the tutorial
  // fight in ~60 s (0.82 was a 54 s stroll, 1.0 a 104 s grind). Depth 2 -> 7 climbs 1.22 -> 2.73 (it was 1.76 -> 2.73: that cliff made ring 2
  // thirteen times as strong as ring 1 and its Free Folk keeps a four-minute siege): the top is pinned by the
  // stalemate bound (a garrison must regrow less than fightRateMin per second), so the ladder cannot be steeper.
  atkDefByTier: [1, 0.88, 1.22, 1.523, 1.826, 2.128, 2.431, 2.734],
  personalityStat: { passive: 1.09, defensive: 0.86, aggressive: 0.82, swarm: 0.77, undying: 0.75, raider: 0.8, usurper: 0.84 }, // usurper (PLAN-PHASE13): between the classic factions' (mixed garrisons); // raider (PLAN-PHASE12): light garrisons, it evacuates by sea rather than holding; // undying (PLAN-PHASE6): softer per troop than the others, because its garrisons grow from your dead (0.86 made D2 1.6x a classic D2); extra atk AND def from depth 2. Free Folk only 9%: they never attack, so a stronger keep is not a harder fight, it is a stalemate (+40% gave 100-troop keeps the bot timed out on)
  regionJitter: 0.05,        // each region's atk AND def x 1 +/- this (hash of world seed + region id): regions of one rung are not clones
  ladderCurve: 1.12,         // 1 = evenly spaced rungs; >1 keeps more regions easy and crowds the hard ones at the end. PLAN-PHASE11: 1.12 (was 1). A person shopping every few minutes (tools/campaign.mjs --policy=human, 32 seeds) had an Easy or Fair fight in 50% of the first hour's minutes at 1 and 79% at 1.12; the optimal D1 falls from 1.33 h to 1.01 h (24 seeds), the floor of its 1.0-1.6 h band (1.15: 0.99-1.01 h, 1.2: 0.95 h). Challenge worlds keep 1 (progression.js enemyDepth)
  capitalStat: 1.038,        // capitals' atk AND def x this on top (capitals already carry capitalMult troops)
  // Opening grace: seconds before a rival AI may attack (it still defends) so the player can read the
  // board; by tier (index = tier, last repeats), capitals get capitalGraceMult of it.
  graceSecByTier: [20, 20, 20, 18, 15, 12, 10, 8],
  capitalGraceMult: 0.7,
  graceFloorSec: 8,
  capitalMult: 1.6,          // DESIGN §4.6
  decapitationMult: 0.7,     // DESIGN §3.3 (measured: the campaign barely notices it, 0.7 vs 1.0 moves no milestone)
  // Settlement caps of enemy sites (DESIGN §4.6): a multiplier on SITE_TYPES[type].cap, fixed per site when the arena is built (arena.js).
  // A garrison never starts above it (battle/garrison.js), so from about depth 2 on this, not troopPerTier, is how many troops stand in a region.
  // PLAN-PHASE23 23D: 1.3 (was 1.1, with garrisons that started at 8 to 19 times their caps and drained for minutes before a fight could begin).
  // It sets the pace of a dynasty: the patient player's median hours for dynasties 1 to 4 over 8 worlds (tools/campaign.mjs --policy=human) were
  // 1.12 / 1.38 / 1.36 / 1.40 before; with the powers' floor and the Free Folk's strike 0.96 / 1.20 / 1.16 / 1.24 at 1.25, 0.98 / 1.21 / 1.27 / 1.26
  // at 1.28 and 1.07 / 1.26 / 1.24 / 1.32 at 1.31, no wait over half an hour in any of them.
  capPerDepth: 1.3,          // x this per depth above 1 (depth 7: x4.8)
  capitalCapMult: 1.3,       // a rival capital's sites hold this much more on top
  freeFolkCapMult: 0.6,      // Free Folk sites (their own regions and neutral hamlets in rival ones): farmers, not soldiers
  thinkSecByTier: [2.5, 2.4, 2.2, 2.0, 1.8, 1.6, 1.5, 1.4, 1.3, 1.2],
});

// Per-level growth trimmed (firestorm +5 -> +3 damage, bulwark +2 -> +1 s, march +1 -> +0.5 s, levy +4 -> +2,
// cooldown x0.92 -> x0.95 per level): tools/campaign.mjs bought powers to level 8-10 by mid-game
// and a level-8 Levy alone out-produced every village the player held, swinging fights at
// 35-troops-a-site-a-half-minute; powers should sharpen a fight, not carry it.
export const POWERS = Object.freeze({
  rally:     { cooldown: 30, share: 0.5, shareMost: 0.85, shareStep: 0.03 }, // each level closes this much of the way from half to shareMost (1 % at first, 79 % at level 57): it never empties a settlement
  firestorm: { cooldown: 25, delay: 0.8, radius: 1.3, damage: 10, damagePerLevel: 3 },
  bulwark:   { cooldown: 30, mult: 2.5, duration: 8, durationPerLevel: 1 },
  march:     { cooldown: 35, mult: 2.0, duration: 6, durationPerLevel: 0.5, multPerLevel: 0.03 },
  levy:      { cooldown: 45, troops: 8, troopsPerLevel: 2 },
  cooldownPerLevel: 0.95,    // each level past 1 multiplies the cooldown by this ...
  // ... down to this share of it (level 15); past that a power grows stronger instead (battle/powerLevels.js, PLAN-PHASE23 23G). Measured over the
  // last third of dynasties 1 to 3 (63 fights, the good player's hands / a hand that casts one power every 6 s): no floor 94 % / 75 % won at 14.0
  // casts a minute; 0.5: 89 / 83 at 10.4; 0.6: 87 / 79 at 9.4; 0.7: 87 / 79 at 8.1.
  cooldownFloor: 0.5,
});

// The defeat card's tip (PLAN-PHASE17, app/defeatTip.js): name the settlement that broke the attack when at least `minLost`
// of your troops fell against it, and at least `minShare` of all you lost (battle/casualties.js costliestSite).
// `badTrade`: "you are trading troops badly" only above this lost/killed. Measured over 126 bot defeats and 77 wins with
// honest counts: wins run 1.22 at the median (attacking costs more than it kills), defeats 0.85, the worst tenth of defeats 1.9.
// `fortShare`: "Forts defend at 1.8x" only when the forts took at least this share of the losses. It used to show whenever the region
// had a fort: in 25 of 30 such bot defeats the forts had taken under 10 % (first-timer policy: 2 of 13).
// The same minLost / minShare name "your own settlements" when most of the losses were garrisons a counterattack overran (17F).
export const AFTER_ACTION = Object.freeze({
  minLost: 10,
  minShare: 0.4,
  badTrade: 2,
  fortShare: 0.25,
  // PLAN-PHASE23 23B: "Never used: Levy and Firestorm" once a battle has lasted this long (a power left alone in a shorter one is not why it was lost)
  idleSec: 30,
  bandShare: 1.15, // a lost defense names the war band's strength from this many times the garrisons it met
});
