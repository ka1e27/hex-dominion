// Idle economy, upgrades and prestige tuning. Owned by the meta module.

// War Council cost/effect tuning (DESIGN §5.2). Every upgrade's baseCost/growth/magnitude lives here so a
// balance pass touches one file; game/meta/upgrades.js reads this table and merges it into each UPGRADES[id]
// definition (id, tab, name, icon, desc, effectText, max?, startLevel? stay in upgrades.js: they are structural,
// not tuning numbers). Power upgrades (rally/firestorm/bulwark/march/levy) have no `magnitude` here: their
// per-level effect sizes live in game/config/battle.js's POWERS table.
//
// Measured with tools/campaign.mjs (12 seeds, the virtual player): the pacing wants MANY small steps, not a few big
// ones. Army lines are a third of DESIGN's per-level size with a gentle 1.4 cost growth: at DESIGN's size and 2x
// growth a handful of levels decided every fight and the last regions were a cost cliff (days) while the middle fell
// in minutes. Every knob below was settled together by coordinate descent against the whole target set (milestones,
// longest wait per seed, win rate, battle lengths, crown rates); the reasons sit on the lines.
// PLAN-PHASE6 §6C: every upgrade cost x this. The campaign now reads the commander-credited card (what a person sees), which
// opens fights earlier: D1's median fell to 1.11 h. A uniform nudge keeps every ratio between lines as tuned above.
// PLAN-PHASE7: Boons (a draft after every battle win) and Relics took D1's median from 1.24 h to 0.93 h at 1.2 (12 seeds); 1.5 brings it
// back to 1.13 h (1.65: 1.16 h with two D2 waits over 40 min). The War Council stays the army's engine: the campaign still buys ~97% of
// the upgrade levels it bought without Boons. A weak lever (D1 is battle- and frontier-bound), so the Boons were trimmed first.
export const UPGRADE_COST_MULT = 1.5; // 1.06 left D1 at 1.10 h, 1.12 at 1.13 h (12 seeds, pre-Phase-7): D1 is mostly battle- and frontier-bound
// PLAN-PHASE11 (early flow): the multiplier is a RAMP over each upgrade's levels instead of a flat x1.5: [level, multiplier] points, straight
// lines between them, the last one held beyond. The first levels cost x1.0 and climb to the Phase 7 price at level 8, where it stays (the
// late levels, where the optimal campaign's time goes, and the Daily, whose army starts at level 8, are priced as before). Measured with
// tools/campaign.mjs --policy=human together with ENEMY_SCALING.ladderCurve: on its own the ramp moves the human's first hour little (the
// shopper is gold-bound on the ladder, not on the first levels) but takes D2 back toward D1's ratio; ending at level 12 instead slowed one
// Daily date past its 20 minutes (a different purchase order, a capital fight lost on time).
export const UPGRADE_COST_RAMP = Object.freeze([[0, 1.0], [8, UPGRADE_COST_MULT]]);
const UPGRADE_BASE = Object.freeze({ // the pre-Phase-6 prices; UPGRADE_TUNING below applies UPGRADE_COST_RAMP[0] (level 0), upgradeCostRamp the rest
  recruitment: { baseCost: 33, growth: 1.4, magnitude: 0.0333 },  // DESIGN +10%/level; a third of it, see above
  steel: { baseCost: 33, growth: 1.4, magnitude: 0.027 },         // DESIGN +8%
  armour: { baseCost: 33, growth: 1.4, magnitude: 0.027 },        // DESIGN +8%
  logistics: { baseCost: 35, growth: 1.4, magnitude: 0.06 },
  muster: { baseCost: 33, growth: 1.4, magnitude: 2.08 },         // troops per level (DESIGN +6)
  taxes: { baseCost: 59, growth: 1.2, magnitude: 0.0291 },        // DESIGN +10% income; dear to start, cheap to level: income already compounds with depth
  treasury: { baseCost: 120, growth: 1.7, magnitude: 1 },         // +1 h offline cap per level: 120 / 204 / 347 (about one Army upgrade at conquests 3, 6 and 9), 1.0k at level 5, 4.9k at level 8, then steeper
  plunder: { baseCost: 35, growth: 1.4, magnitude: 0.25 },
  // Powers: flat 1.12 growth, so a level is always a cheap, small step (+1.2..3% power on the difficulty card)
  // while unlocking the next power is the real purchase (prices 72 / 143 / 211 / 310 / 457 at level 1). Powers are
  // uncapped. Lever if Army upgrades must matter more: `max: 18` on each power pulls the campaign --no-army stall
  // earlier but puts a long wall on one seed in twelve (tools/campaign.mjs).
  rally: { baseCost: 72, growth: 1.12 },
  firestorm: { baseCost: 143, growth: 1.12 },
  bulwark: { baseCost: 211, growth: 1.12 },
  march: { baseCost: 310, growth: 1.12 },
  levy: { baseCost: 457, growth: 1.12 },
});
export const UPGRADE_TUNING = Object.freeze(Object.fromEntries(Object.entries(UPGRADE_BASE)
  .map(([id, t]) => [id, Object.freeze({ ...t, baseCost: Math.round(t.baseCost * UPGRADE_COST_RAMP[0][1]) })])));
/** The cost multiplier of `level` relative to level 0 (UPGRADE_COST_RAMP, interpolated; the last point holds beyond). */
export function upgradeCostRamp(level) {
  const pts = UPGRADE_COST_RAMP;
  let m = pts[pts.length - 1][1];
  for (let i = 1; i < pts.length; i++) {
    if (level <= pts[i][0]) { const [l0, m0] = pts[i - 1]; const [l1, m1] = pts[i]; m = m0 + ((m1 - m0) * (Math.max(l0, level) - l0)) / (l1 - l0); break; }
  }
  return m / pts[0][1];
}

// PLAN-PHASE11b: the council's "Best value" tag (game/app/bestValue.js) rates only cards the player can buy now or within this many seconds
// of current income, so it never points at a Powers unlock far out of reach (the old-bot shopper then bought the first Army card instead).
// With none in reach it names the cheapest card that raises Army Power.
export const BEST_VALUE = Object.freeze({ horizonSec: 60 });

// PLAN-PHASE21 21E: the War Council offers "Buy all" when it is opened with this many levels in reach. Three of four visits of a player who shops as they go
// have 45 or fewer (a purchase stays a choice); one who was away for a quarter of an hour comes back to 118 and more.
// Opened with the gold of an absence still unspent, from fewer: 4 of 10 returns bring 10 to 49 (tools/campaign.mjs --visits), as many presses before the first battle (PLAN-PHASE25 25D).
export const BUY_ALL = Object.freeze({ from: 50, fromAway: 10 });
// The Welcome-back card leads straight to the War Council from this many levels in reach (PLAN-PHASE24 24H).
export const WELCOME_COUNCIL = Object.freeze({ from: 5 });

// Income, bounty and offline rules (DESIGN §5.1). Income rises 39% per depth tier (the lever that keeps the late waits
// short: the last regions pay like the realm they sit in) and the start region pays 1.82 gold/s so the first upgrades
// arrive within a minute. The conquest bounty is bountySeconds of the realm's TOTAL income at the moment of
// conquest (before the new region joins), times the bounty multipliers: it grows with the realm, so Plunder,
// Harbour and crowns stay worth having all game. The offline cap is a base; Treasury adds an hour per level.
export const ECONOMY = Object.freeze({
  baseIncome: 1.0,           // gold/s for a tier-1 region
  incomePerTier: 1.388,      // x this per tier: at a flatter 1.11 the worst seed's longest wait grows from 55 to 69 minutes
  capitalIncomeMult: 2,
  startRegionIncome: 1.82,
  bountySeconds: 51,         // a win pays about 3 upgrades at conquest 1 and 2-3 at 15-25; one crown (+25%) is 0.6-0.85 of one. 90 s or 120 s make every milestone 10-25% faster
  offlineCapHours: 2,        // base; Treasury +1 h per level (DESIGN §5.2). A check-in twice a day then takes about a day per dynasty
  welcomeBackMinSec: 60,
  // a region so far outmatched yields (the same ratio as the label's and the chance's; PLAN-PHASE24 24B: until then the old formula's own ratio, at 3). The Free Folk's card
  // rises faster with the army, and their first ring reads up to 9 before anything is bought: they hold out longer. A patient player is offered 3 of 32 regions in the
  // first dynasty and 5 to 9 in the later ones (8 worlds, tools/campaign.mjs); at 10 or 24 instead of 15 it is one or two more or fewer, and the pace is the same
  surrenderRatio: 5,
  surrenderRatioFreeFolk: 15,
  // ... and then the rest wait to see you fight (PLAN-PHASE25 25D): so many yield between one battle won and the next. After hours away the whole map did, and a tap each took
  // three of four regions of a later dynasty; one visit in four had no battle at all (now one in sixteen: tools/campaign.mjs --visits). In play without a break it is hardly met.
  surrendersPerWin: 2,
  // a win against worse odds pays more (PLAN-PHASE24 24F): x the bounty, by what the card said when the attack began
  oddsBounty: Object.freeze({ Fair: 2, Hard: 3, Deadly: 4 }),
  surrenderWord: 'Surrenders', // what the map, the card and the list say of such a region instead of its label
  difficultyLabels: [        // ratio = power / strength
    { min: 1.55, label: 'Easy' },
    { min: 1.1, label: 'Fair' },
    { min: 0.85, label: 'Hard' },
    { min: 0, label: 'Deadly' },
  ],
});

// What is fought for in any case (PLAN-PHASE24 24J): beside every capital, these region types. Before, a Dragon left until the end surrendered in 9 of 12 realms.
// And they gather (PLAN-PHASE25 25D): against an army more than `above` times as strong (`aboveFreeFolk` for a Hold of the Free Folk, whose card rises faster) each holds
// as many times more troops as the army is beyond that, `most` times at the most, so that an army that goes on growing always wins in the end. After hours away
// capitals stood against 19 to 31 times their strength and fell in 35 to 45 s; now they take 65 to 95, and are won as often. In play without a break next to nothing changes.
export const PEAKS = Object.freeze({
  types: Object.freeze(['bandit', 'dragon']),
  gather: Object.freeze({ above: 3, aboveFreeFolk: 9, most: 4 }),
});

// "Lead a smaller army" (PLAN-PHASE27 27E): where the army is at least `from` times as strong as an Easy region, the player may leave most of it at home. Its levels then
// count for the largest share (of `steps` shares, each `step` times the one before) that brings the region down to `ratio` to 1: a Fair fight, won 80 times in 100 and
// said to be 81 (327 fights in 16 worlds and four dynasties), three to five minutes long instead of one, paid as every Fair win is. After hours away no other fight is in doubt.
// All levels alike: with the marching, the powers or the growth left whole the odds were false (55 won of 83 said), or no region could be brought down at all.
// Not against `never`: the dead of a long fight rise against a small army (60 won of 77 said).
export const SMALLER_ARMY = Object.freeze({
  from: 4, ratio: 1.5, step: 0.96, steps: 96, never: Object.freeze(['undying']),
  levels: Object.freeze(['recruitment', 'steel', 'armour', 'muster', 'logistics', 'rally', 'firestorm', 'bulwark', 'march', 'levy']),
});

export const PLAYER_BASE = Object.freeze({
  atk: 1, def: 1, growth: 1, speed: 1,
  campTroops: 30, garrisonShare: 0.0185, capBonus: 0, cooldownMult: 1, // DESIGN 0.35: a thin share keeps border garrisons from out-weighing the camp (BATTLE.playerGarrisonFloor gives each at least 4)
});

// Prestige (DESIGN §5.4). Measured with tools/campaign.mjs --dynasties=3 on 12 seeds (real world regeneration, stars earned).
// A star has one clear effect: +3% income and +3% bounty, no attack or defence (a power star shortened every later dynasty:
// at DESIGN's +20% income / +4% attack and defence D2 took 0.44x and D3 0.27x of D1's time). Longer dynasties come from
// tougher enemies, but only gently: a bigger multiplier stretches them as walls (1.65 gave 5 seeds of 12 a wait over
// 40 minutes). With front lines, Region Works, the arrow-aware bot, the patience cap (config/battle.js) and the troop ladder of
// ENEMY_SCALING (16 seeds, the campaign builds Works the way an engaged player does):
// D1 1.46 h, D2 1.89 h (1.29x), D3 2.03 h (1.39x), a wait over 40 min on 0, 1 and 2 seeds of 16 (worst 26, 43 and 92 min; the 92 is
// one seed, a structural outlier of the dynasty-3 world).
// The first step is bigger than the later ones: stars pile up, so a single multiplier gave D2 about 1.2x while D3 had 1.35x.
export const DYNASTY = Object.freeze({
  incomePerStar: 0.03,       // DESIGN 0.20
  atkDefPerStar: 0,          // DESIGN 0.04: stars do not touch the fight
  bountyPerStar: 0.03,       // DESIGN 0.10
  regionsPerDynasty: 1,      // each new dynasty's continent has this many more regions (more steps do not lengthen a run: the top of the ladder does)
  maxRegions: 46,
  enemyMultFirst: 2.1,       // garrisons x this once the first dynasty is completed (dynasty 2; 1.7 until the Generals of a grown roster were all of use, PLAN-PHASE24 24I) ...
  enemyMultPerDynasty: 1.25, // ... and x this again for every further dynasty completed (dynasty 3 is 2.63x dynasty 1)
  starBase: 3,               // stars earned on founding = starBase + the dynasty level just completed
});

/**
 * The region card's odds (DESIGN §5.3; the formula is game/meta/cardOdds.js). PLAN-PHASE24 24B: fitted by tools/labelFit.mjs on fights of tools/labelAudit.mjs --shake: every
 * attackable region at every third conquest of whole campaigns (D1-D7, the Crown, Ascension 0/5/10; the bot and a patient player), each fought with the army the player has there
 * and once more with one whose upgrades, powers, Boons and General were moved at random. In a campaign everything rises together: only the shaken armies can tell what
 * each part is worth by itself. A number is here only if it made the card more honest on worlds the fit had not seen. The yardstick is the bot in game/battle/bot.js (a good
 * human: one look at the board every 3 s); a battle that outlasts its patience (config/battle.js patienceFor) counts as lost.
 * There are two cards of one shape. The Free Folk never come for you (but once: STRIKE_BACK), so holding counts for little there: a defensive General wins nothing, and how
 * strong each of their troops is decides more. One card for both called their regions Fair that were won 57 times in 100, and it said 74.
 */
export const DIFFICULTY = Object.freeze({
  // a rival's region
  rivals: Object.freeze({
    // Army Power: the troops an army brings and makes x its attack x its defence
    army: Object.freeze({
      scale: 0.064,         // only for the eye: the numbers on the card are about as large as they were before
      makeSec: 400,         // this many seconds of what the camp and the border's settlements make (with Levy and Firestorm): more than a battle lasts, for
                            // whatever you take makes troops too, and the same Recruitment speeds it all up. (Fights cannot tell 300 from 600: what the
                            // camp starts with counts for very little beside what is made.)
      levy: 0.68,           // a troop of Levy's against one the settlements make
      levyCamp: 2.15,       // the War Camp's Levy against a settlement's
      firestorm: 0.84,      // a troop that Firestorm burns against one of yours
      fireCap: 0.021,       // ... and it burns no more than about this share of what the region's garrisons start with: a town's worth
      bulwark: 0.57,        // x (1 + this x the share of the fight that Bulwark can stand)
      volley: 0.074,        // x (1 + this) a level of the camp's arrows (Watchtowers next door)
      field: 0.08,          // Stables' charge, per unit of (strength multiplier - 1): +75% in clashes at level III is worth about x1.06 (game/config/works.js)
      // the Boons and Relics that move a fight beyond what the stats above already say; the others were measured at next to nothing
      boons: Object.freeze({ ironRations: 1.25, gravewardensLantern: 1.05, warlordsMark: 1.05, emberHeart: 1.06, scorchedEarth: 1.04 }),
    }),
    // the General who leads it, x Army Power against the Militia Captain: [at level 1, at level 10], measured in the same fights led by each of them (tools/generalsWorth.mjs)
    generals: Object.freeze({
      marshal: Object.freeze([1.27, 1.61]), crimson: Object.freeze([1.33, 1.63]), violet: Object.freeze([1.28, 1.77]), amber: Object.freeze([1.23, 1.35]),
      gravewarden: Object.freeze([1.41, 1.74]), admiral: Object.freeze([1.2, 1.4]), mercenary: Object.freeze([1.07, 1.11]),
    }),
    // ... and against the rival they once led (GENERALS.knows), by kind: nobody is worth as much as the Gravewarden against the Fallen
    knows: Object.freeze({ crimson: 1.43, violet: 1.31, amber: 1.37, gravewarden: 2.16, admiral: 1.37 }),
    // Region Strength: (what its garrisons start with and make in horizonSec) ^ troops x (attack x defence of one) ^ unit; the Free Folk's also x (the share nobody thinned) ^ thinned
    region: Object.freeze({ scale: 3.282, horizonSec: 90, troops: 0.58, unit: 0.864 }),
    // What neither army says, x the ratio of the two (above 1: won more often than they tell)
    place: Object.freeze({
      dynasty: Object.freeze([1.01, 1.01, 1.01, 1, 0.96, 0.96, 0.93]), // the last one also serves the Crown and later
      challenge: 1.6,       // on a challenge's small continent, whose ladder is short (on top of the first dynasty's)
      personality: Object.freeze({ defensive: 1.24, swarm: 0.72, undying: 0.78, raider: 0.95, usurper: 0.98 }), // against the aggressive rival
      tier: Object.freeze({ 1: 1.26, 2: 1.12, 4: 1.07, 5: 1.11, 6: 1.05 }), // against tier 3
      lastTier: 6,          // 7+ are rare: they read as this one
      capital: 1.06,
      barrow: 0.55,         // the Fallen's capital, the Barrow Keep: its Risings (battle/fallen.js)
      throne: 0.44,         // the Throne of Ages: the borrowing, the Champions, the Usurper himself
      type: Object.freeze({ bandit: 0.95, ruins: 0.76, dragon: 0.87 }),
      twist: Object.freeze({ blizzard: 1.18, holy: 1.22 }),
    }),
  }),
  // a region of the Free Folk
  freeFolk: Object.freeze({
    army: Object.freeze({
      scale: 0.078, makeSec: 400, levy: 2.11, levyCamp: 0.42, firestorm: 0.16, fireCap: 1, bulwark: 0.15,
      volley: 0,            // nobody comes to be shot at
      field: 0.08,
      boons: Object.freeze({ warlordsMark: 1.4 }),
    }),
    // the Marshal, the Gravewarden, the Oracle and a mercenary win nothing more here than the Militia Captain does
    generals: Object.freeze({ crimson: Object.freeze([1.73, 2.14]), amber: Object.freeze([1.21, 1.27]), admiral: Object.freeze([1.3, 1.41]) }),
    region: Object.freeze({ scale: 0.1183, horizonSec: 90, troops: 0.765, unit: 2.165, thinned: 0.78 }),
    place: Object.freeze({
      dynasty: Object.freeze([0.66, 0.8, 1.04, 1, 0.94, 0.81, 0.73]),
      challenge: 0.76,
      personality: Object.freeze({}),
      tier: Object.freeze({ 1: 0.74, 3: 1.2 }), // against tier 2
      lastTier: 3,          // the few beyond it read as this one
      type: Object.freeze({ ruins: 0.48 }),
      twist: Object.freeze({ holy: 1.48, raid: 1.9, siege: 0.95 }),
    }),
  }),
  // The chance of winning the card shows (progression.js winChance): the win rate each label promises at its LOWER edge (DESIGN
  // §5.3: Easy >= 85%, Fair 60-85%, Hard 35-60%, Deadly under 35%). Between the three edges the chance runs along a straight line in
  // (ln ratio, logit of the win rate); the two segments have almost the same slope (3.97 and 3.88), and beyond them the nearer
  // segment is extended. The range is kept off the certainties.
  winAtLabelEdge: Object.freeze({ Easy: 0.85, Fair: 0.60, Hard: 0.35 }),
  winChanceRange: Object.freeze([0.01, 0.99]),
});
