// Per-tick resolution of active fights and assaults (progressive strength trade, capture,
// death), site growth/bleed, and win/lose checks. Split out of sim.js to keep files under
// the line budget.
import { BATTLE } from '../config/battle.js';
import {
  applyStrengthTrade, squadPerTroopStrength, garrisonPerTroopStrength, isDead,
  effectiveCap, effectiveGrowth, PLAYER_OWNER,
} from './combat.js';
import { squadPosition } from './position.js';
import { tileAt } from './runtime.js';
import { checkShrines } from './features.js';
import { cutOffForGood } from './routing.js';
import { damageDragon } from './dragon.js';
import { onAssaultTrade, onClash } from './fallen.js';
import { throneDefMult, usurperStands } from './throne.js';
import { casualty, garrisonCasualty } from './casualties.js';
import {
  boonsOf, squadStrengthMult, assaultStrengthMult, onCapture, secondWind, besiegedGrowthMult, garrisonBoonMult,
} from './boons.js';

function isTargetRegionKeep(battle, site) {
  if (site.type !== 'keep') return false;
  const tile = tileAt(battle, site.tile);
  return !!tile && tile.region === battle.arena.regionId;
}

/** Every site of the target region not held by `winner` surrenders to it (the keep's cascade). Returns the flipped ids. */
function cascade(battle, winner) {
  const flipped = [];
  for (const site of battle.sites) {
    if (site.owner === winner) continue;
    const tile = tileAt(battle, site.tile);
    if (!tile || tile.region !== battle.arena.regionId) continue;
    site.owner = winner;
    site.cap = effectiveCap(site.type, site.owner, battle.player, site.capMult, site.pCapMult);
    site.growth = effectiveGrowth(site.type, site.owner, battle.player, battle.arena.enemyFaction, battle.enemy);
    site.bulwarkUntil = 0;
    site.assault = null;
    flipped.push(site.id);
  }
  return flipped;
}

/** The attack is won now (the Throne of Ages: the Usurper fell with the keep yours): the region surrenders. PLAN-PHASE13. */
export function winNow(battle, t) {
  if (battle.result) return;
  battle.events.push({ type: 'surrender', sites: cascade(battle, PLAYER_OWNER) });
  endBattle(battle, 'win', t);
}

function endBattle(battle, result, t) {
  battle.result = result;
  battle.stats.durationSec = t;
  battle.events.push({ type: 'end', result });
}

function checkWin(battle, capturedSite, t) {
  if (!isTargetRegionKeep(battle, capturedSite)) return;
  if (battle.mode === 'defense') {
    // Defense (ARCHITECTURE §10.3): the attackers took YOUR keep. The region's remaining sites surrender to them.
    if (capturedSite.owner === PLAYER_OWNER) return;
    const flipped = cascade(battle, capturedSite.owner);
    battle.events.push({ type: 'surrender', sites: flipped, to: capturedSite.owner });
    endBattle(battle, 'lose', t);
    return;
  }
  if (capturedSite.owner !== PLAYER_OWNER) return;
  if (battle.dragon && !battle.dragon.dead) return; // a Dragon's Lair falls with its Dragon, not its keep (DESIGN §10.13)
  if (usurperStands(battle)) return; // the Throne of Ages falls with the Usurper, not its keep (PLAN-PHASE13: he marches on it)
  battle.events.push({ type: 'surrender', sites: cascade(battle, PLAYER_OWNER) });
  endBattle(battle, 'win', t);
}

/**
 * What one troop is worth on each side of an assault on `site` at time `t`: the fight itself, and the forecast of what is still missing (sim.js).
 * `atkTotal`: the attackers' troops x power, which a Phalanx counts.
 */
export function assaultStrengths(battle, site, attackerOwner, atkTotal, t) {
  const { player, enemy, arena } = battle;
  const boons = boonsOf(battle); // PLAN-PHASE7: Phalanx / Martyr's Crown on the assault, Siegecraft on a Gate (1 without Boons)
  const atkPerTroop = squadPerTroopStrength(attackerOwner, player, arena.enemyFaction, enemy) * assaultStrengthMult(battle, attackerOwner, atkTotal, t);
  const gateCut = site.type === 'gate' && attackerOwner === PLAYER_OWNER && boons.gateDefMult ? boons.gateDefMult : 1;
  const defPerTroop = garrisonPerTroopStrength(site, site.owner, player, arena.enemyFaction, enemy, t) * gateCut * garrisonBoonMult(battle, site, t) // Last Stand (PLAN-PHASE8)
    * (battle.throne ? throneDefMult(battle, site, t) : 1); // the Throne (PLAN-PHASE13): the Champions harden the Gate, the borrowed Plague weakens your sites
  return { atkPerTroop, defPerTroop };
}

/** Resolves every squad-vs-squad fight and site assault in progress this tick. */
export function resolveCombat(battle, dt, t) {
  const { player, enemy, arena } = battle;
  const dead = new Set();
  const seen = new Set();

  for (const squad of battle.squads) {
    if (squad.state !== 'fight' || seen.has(squad.id)) continue;
    const foe = battle.squads.find((s) => s.id === squad.foe);
    if (!foe) {
      squad.state = 'march';
      squad.foe = null;
      continue;
    }
    seen.add(squad.id);
    seen.add(foe.id);
    // Boons (PLAN-PHASE7): Phalanx, Ambushers, Martyr's Crown on the player's side (1 without Boons)
    const aPerTroop = squadPerTroopStrength(squad.owner, player, arena.enemyFaction, enemy, true) * (squad.power ?? 1) * squadStrengthMult(battle, squad, t, true);
    const bPerTroop = squadPerTroopStrength(foe.owner, player, arena.enemyFaction, enemy, true) * (foe.power ?? 1) * squadStrengthMult(battle, foe, t, true);
    const beforeA = squad.count;
    const beforeB = foe.count;
    const traded = applyStrengthTrade({
      atkTroops: squad.count, atkPerTroop: aPerTroop, defTroops: foe.count, defPerTroop: bPerTroop, dt,
    });
    squad.count = Math.max(0, traded.atkTroops);
    foe.count = Math.max(0, traded.defTroops);
    casualty(battle, squad.owner, beforeA - squad.count, foe.owner); // PLAN-PHASE17: counted as they fall, not only a squad's last troops
    casualty(battle, foe.owner, beforeB - foe.count, squad.owner);
    onClash(battle, t, squad, beforeA, foe, beforeB); // the losses log Raise the Fallen reads (PLAN-PHASE6)
    const aDead = isDead(squad.count);
    const bDead = isDead(foe.count);
    if (aDead || bDead) {
      const pos = squadPosition(battle, squad);
      const winner = aDead && bDead ? null : (aDead ? foe.id : squad.id);
      battle.events.push({ type: 'clashEnd', x: pos.x, y: pos.y, winner });
      if (aDead) { dead.add(squad.id); casualty(battle, squad.owner, squad.count, foe.owner); } // the few left under the death threshold
      else { squad.state = 'march'; squad.foe = null; }
      if (bDead) { dead.add(foe.id); casualty(battle, foe.owner, foe.count, squad.owner); }
      else { foe.state = 'march'; foe.foe = null; }
    }
  }

  for (const site of battle.sites) {
    if (!site.assault) continue;
    const squads = site.assault.squads
      .map((id) => battle.squads.find((s) => s.id === id))
      .filter(Boolean)
      .sort((a, b) => a.id - b.id);
    if (squads.length === 0) {
      site.assault = null;
      continue;
    }
    const attackerOwner = site.assault.owner;
    // Charge squads (DESIGN §10.11) count `power` x their troops; with none, power is 1 and this is the plain troop sum
    const atkTotal = squads.reduce((sum, s) => sum + s.count * (s.power ?? 1), 0);
    const boons = boonsOf(battle);
    const { atkPerTroop, defPerTroop } = assaultStrengths(battle, site, attackerOwner, atkTotal, t);
    const beforeDef = site.troops;
    const traded = applyStrengthTrade({
      atkTroops: atkTotal, atkPerTroop, defTroops: site.troops, defPerTroop, dt,
    });
    let loss = Math.max(0, atkTotal - traded.atkTroops);
    // a Dragon perched here takes the blows the assault lands (DESIGN §10.13)
    const slain = battle.dragon && battle.dragon.perch === site.id && attackerOwner === PLAYER_OWNER
      && damageDragon(battle, (beforeDef - Math.max(0, traded.defTroops)) * defPerTroop * (boons.dragonDmgMult || 1), t); // Dragonbane
    const countBefore = squads.reduce((sum, s) => sum + s.count, 0);
    for (const s of squads) {
      const p = s.power ?? 1;
      const take = Math.min(loss, s.count * p);
      s.count -= take / p;
      loss -= take;
      if (isDead(s.count)) dead.add(s.id);
    }
    site.troops = Math.max(0, traded.defTroops);
    // PLAN-PHASE17: both sides' losses as they fall; the player's are kept against this site (the defeat card names it)
    casualty(battle, attackerOwner, countBefore - squads.reduce((sum, s) => sum + (dead.has(s.id) ? 0 : s.count), 0), site.owner, site.id);
    garrisonCasualty(battle, site, beforeDef - site.troops, attackerOwner);
    if (slain) { // the region surrenders with it: every site changes hands and no assault is left to go on with (PLAN-PHASE18 18B)
      battle.events.push({ type: 'surrender', sites: cascade(battle, PLAYER_OWNER) });
      endBattle(battle, 'win', t);
      break;
    }
    if ((boons.turncoatShare || boons.ghostShare) && attackerOwner === PLAYER_OWNER) site.assault.lost = (site.assault.lost || 0) + (beforeDef - site.troops); // Turncoats
    // The Ashen Host (PLAN-PHASE6): The Fallen Rise, war-band growth, the Gravewarden's passive, the losses log
    const alive = squads.filter((s) => !dead.has(s.id));
    const atkLost = countBefore - squads.reduce((sum, s) => sum + Math.max(0, s.count), 0);
    onAssaultTrade(battle, site, attackerOwner, alive, atkLost, beforeDef - site.troops, isDead(site.troops), t);

    if (isDead(site.troops) && secondWind(battle, site, t)) {
      // Second Wind (PLAN-PHASE7): the player's settlement holds this once; the assault goes on
    } else if (isDead(site.troops)) {
      const survivors = squads.filter((s) => !dead.has(s.id));
      const garrison = survivors.reduce((sum, s) => sum + s.count, 0);
      const fromOwner = site.owner;
      garrisonCasualty(battle, site, site.troops, attackerOwner); // the few left under the death threshold (site.owner is still fromOwner)
      site.owner = attackerOwner;
      site.troops = garrison;
      site.cap = effectiveCap(site.type, site.owner, player, site.capMult, site.pCapMult);
      site.growth = effectiveGrowth(site.type, site.owner, player, arena.enemyFaction, enemy);
      site.bulwarkUntil = 0;
      const defLost = site.assault.lost || 0;
      site.assault = null;
      for (const s of survivors) dead.add(s.id);
      if (attackerOwner === PLAYER_OWNER) battle.stats.captured += 1;
      const pos = tileAt(battle, site.tile);
      battle.events.push({ type: 'capture', site: site.id, from: fromOwner, to: attackerOwner, x: pos.x, y: pos.y });
      onCapture(battle, site, defLost, t); // Turncoats, Hit and Run, Lightning War, Blood Price, Plunderers (PLAN-PHASE7)
      checkWin(battle, site, t);
    } else if (squads.every((s) => dead.has(s.id))) {
      site.assault = null;
    }
  }

  if (dead.size) battle.squads = battle.squads.filter((s) => !dead.has(s.id));
}

/** Growth below cap, bleed above cap (DESIGN §4.2). */
export function applyGrowth(battle, dt) {
  const defense = battle.mode === 'defense';
  for (const site of battle.sites) {
    // Defense battles: a garrison under assault does not regrow. A walled, Bulwarked keep with a strong player's attack and
    // defence regrows nearly BATTLE.fightRateMin of strength a second, so an assault on it could never finish (a stalemate
    // the siege timer would always win); attack battles keep their own tuned rule.
    const rations = besiegedGrowthMult(battle, site); // Iron Rations (PLAN-PHASE7): a besieged settlement of yours keeps growing, faster
    if (defense && site.assault && site.troops < site.cap && !rations) continue;
    if (site.troops < site.cap) {
      site.troops = Math.min(site.cap, site.troops + site.growth * dt * (rations || 1));
    } else if (site.troops > site.cap) {
      const excess = site.troops - site.cap;
      const bleed = Math.max(BATTLE.minBleed, BATTLE.overCapBleed * excess);
      site.troops = Math.max(site.cap, site.troops - bleed * dt);
    }
  }
}

/**
 * Lose: the player has no sites and no squads left in the arena, or only sites that nobody can leave or reach (checkCutOff).
 * Defense mode (ARCHITECTURE §10.3) also ends in a WIN when the siege timer runs out with the player's keep still held
 * (`battle.t >= battle.siegeSec`), or when the attackers (the arena's enemy faction) have no sites and no squads left.
 */
export function checkEndConditions(battle, t) {
  if (battle.result) return;
  const hasSite = battle.sites.some((s) => s.owner === PLAYER_OWNER);
  const hasSquad = battle.squads.some((s) => s.owner === PLAYER_OWNER);
  if (!hasSite && !hasSquad) {
    endBattle(battle, 'lose', t);
    return;
  }
  if (battle.mode !== 'defense') {
    if (battle.dragon && battle.dragon.dead) { // the Dragon fell (or had nowhere left to perch): the region surrenders
      battle.events.push({ type: 'surrender', sites: cascade(battle, PLAYER_OWNER) });
      endBattle(battle, 'win', t);
      return;
    }
    if (checkShrines(battle, t)) { // Raid (DESIGN §10.13): every Shrine held long enough
      battle.events.push({ type: 'surrender', sites: cascade(battle, PLAYER_OWNER) });
      endBattle(battle, 'win', t);
      return;
    }
    checkCutOff(battle, t);
    return;
  }
  const foe = battle.arena.enemyFaction;
  if (!battle.sites.some((s) => s.owner === foe) && !battle.squads.some((s) => s.owner === foe)) {
    endBattle(battle, 'win', t);
    return;
  }
  if (t + 1e-9 >= battle.siegeSec && keepHeld(battle)) endBattle(battle, 'win', t);
}

/**
 * An attack that nothing would ever end (PLAN-PHASE22 22H): the War Camp and every squad are gone, and what is left of the player's stands behind mountains (DESIGN
 * 4.4: "fights from where it stands"), where no road leads out and none in. It is lost once that has lasted BATTLE.cutOffSec. `battle.cutOffAt` is there only then.
 */
function checkCutOff(battle, t) {
  const cut = !battle.squads.some((q) => q.owner === PLAYER_OWNER)
    && !battle.sites.some((s) => s.owner === PLAYER_OWNER && (s.type === 'camp' || s.type === 'shrine')) && cutOffForGood(battle);
  if (!cut) { delete battle.cutOffAt; return; }
  battle.cutOffAt ??= t;
  if (t - battle.cutOffAt + 1e-9 >= BATTLE.cutOffSec) endBattle(battle, 'lose', t);
}

/** True while the player holds the target region's keep (a defense arena always has one). */
export function keepHeld(battle) {
  const keep = battle.sites.find((s) => isTargetRegionKeep(battle, s));
  return !!keep && keep.owner === PLAYER_OWNER;
}
