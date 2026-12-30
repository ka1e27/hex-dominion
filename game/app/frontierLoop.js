// The Living Frontier's live loop (DESIGN 10.1, ARCHITECTURE 10.5): runs the raid scheduler on ACTIVE play time, tells the player a war band is coming
// (a toast with Go and a countdown; the band marches on the map), and starts the defense battle when it arrives. Browser side (no pure-module rules), but
// it owns no game rules: those are meta/frontier.js (tickFrontier, defenseRunFor, estimateDefense) and the battle manager.
//
//   const frontier = createFrontierLoop({ getState, getWorld, manager, ui, services, isActive });
//   frontier.tick(dtSec)          // every frame from main.js
//
// "Active" is the game open on the map or in a battle, not paused and with no dialog open: the raid clock then stands still as the battles do.
import { touchesOpenSea } from '../world/archipelago.js';
import { canBuildDefenseArena } from '../battle/defenseArena.js';
import { theFaction } from '../core/format.js';
import { PLAYER_FACTION } from '../meta/state.js';
import { FEATURES } from './features.js';
import { FRONTIER } from '../config/frontier.js';
import { nearestFreeGeneral, freeGenerals, commanderName } from '../meta/generals.js';
import { commanderFor as edictCommander } from '../meta/edicts.js';
import { playerBattleStats } from '../meta/progression.js';
import { tickFrontier, defenseRunFor, estimateDefense, borderingRivals, raidDepth, raidEnemyStats, ensureFrontier } from '../meta/frontier.js';

/**
 * @param {{ getState: () => object, getWorld: () => object, manager: object, ui: object, services: object, isActive: () => boolean }} deps
 */
export function createFrontierLoop({ getState, getWorld, manager, ui, services, isActive }) {
  const goFor = new Set(); // raid ids the player pressed Go for: their defense opens on arrival
  const commanderFor = new Map(); // raid id -> the General assigned when it was announced (DESIGN 10.11: the free one nearest the region)
  const closed = new Set(); // raid ids whose notice the player closed: the countdown does not bring it back (the band is on the map and on the region's card)
  let lastToastSec = -1;

  const secondsLeft = (raid) => Math.max(0, Math.ceil(raid.arriveAt - (getState().frontier ? getState().frontier.activeSec : 0)));

  const nameOf = (regionId) => getWorld().regions[regionId]?.name || 'your land';
  const capital = (text) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
  const isPlural = (who) => /s$/i.test(who) && !/host$/i.test(who); // "the Sea Kings" take a plural verb
  /** The band stands at the border while a battle is in its way (meta/frontier.js processArrivals): its countdown would start over every five seconds. */
  const waitText = (who, raid) => `${capital(who)} ${!raid.vendetta && isPlural(who) ? 'wait' : 'waits'} outside ${nameOf(raid.toRegionId)} until a battle ends${goFor.has(raid.id) ? '. You will be taken there.' : ''}`;

  function raidText(raid) {
    const world = getWorld();
    if (raid.waiting) return waitText(theFaction(world.factions[raid.faction]), raid);
    const to = world.regions[raid.toRegionId];
    const left = secondsLeft(raid);
    const go = goFor.has(raid.id);
    const who = theFaction(world.factions[raid.faction]);
    // PLAN-PHASE12: a raid by sea "sails on" (it lands on the coast); a plural name ("the Sea Kings") takes a plural verb
    const plural = isPlural(who);
    const verb = raid.landing ? (plural ? 'sail on' : 'sails on') : (plural ? 'march on' : 'marches on');
    return `${capital(who)} ${verb} ${to ? to.name : 'your land'}: ${raid.landing ? 'they land' : 'arrives'} in ${left} s${go ? '. You will be taken there.' : ''}`;
  }

  /** Go on an incoming raid: the map flies to the region now (when the map is up), and the defense opens when the band arrives. */
  function go(raidId) {
    const state = getState();
    const raid = (state.frontier && state.frontier.incoming || []).find((r) => r.id === raidId);
    if (raid) {
      goFor.add(raidId);
      closed.delete(raidId); // Go on the region's card is answered by the notice: "You will be taken there."
      services.focusRegion?.(raid.toRegionId);
      services.tutorial?.notify('raidGo');
      return;
    }
    // already arrived: open its defense
    const run = manager.list().find((r) => r.raidId === raidId);
    if (run) services.switchToBattle?.(run.id);
  }

  /** "Khan Bokbek swears vengeance: Ashford, in 1:30" (PLAN-PHASE4 §4D) */
  function vendettaText(raid) {
    const world = getWorld();
    if (raid.waiting) return waitText(raid.vendetta.leader || 'A rival leader', raid);
    const to = world.regions[raid.toRegionId];
    const left = secondsLeft(raid);
    const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    return `${raid.vendetta.leader || 'A rival leader'} swears vengeance: ${to ? to.name : 'your land'}, in ${clock}${goFor.has(raid.id) ? '. You will be taken there.' : ''}`;
  }

  function toastRaid(raid, { fresh = false } = {}) {
    if (closed.has(raid.id)) return;
    const onClose = () => closed.add(raid.id);
    if (raid.vendetta) {
      const f = getWorld().factions[raid.vendetta.faction];
      ui.toasts.update({
        id: `raid-${raid.id}`, type: 'warning', icon: 'pennant', className: 'is-vendetta', accent: f ? f.color : undefined,
        message: vendettaText(raid), duration: (secondsLeft(raid) + 2) * 1000, onClose,
        action: { label: 'Go', ariaLabel: `Go to ${getWorld().regions[raid.toRegionId]?.name || 'the region'} to meet the Vendetta`, onClick: () => { services.tutorial?.notify('vendettaGo'); go(raid.id); } },
      });
      if (fresh) services.tutorial?.notify('vendettaAnnounced');
      return;
    }
    ui.toasts.update({
      id: `raid-${raid.id}`, type: 'warning', icon: 'sword', message: raidText(raid), duration: (secondsLeft(raid) + 2) * 1000, onClose,
      action: { label: 'Go', ariaLabel: `Go to ${getWorld().regions[raid.toRegionId]?.name || 'the region'}`, onClick: () => go(raid.id) },
    });
    if (fresh) services.tutorial?.notify('raidAnnounced');
  }

  function onAnnounce(raid) {
    services.pacer?.introduce(raid.vendetta ? 'vendetta' : 'raids'); // Phase 10A: urgent, never waits; the next new system waits behind it
    const world = getWorld();
    try {
      const id = defenders(raid).get(raid.id);
      if (id) commanderFor.set(raid.id, id);
    } catch { /* no General: the Militia Captain */ }
    const to = world.regions[raid.toRegionId];
    // the warning first (on a phone a toast waits while a leader banner shows; the banner slides in under a toast already up), then the leader's line
    toastRaid(raid, { fresh: true });
    if (raid.vendetta) {
      services.sfx?.play('horn', { volume: 0.9 });
      services.goals?.onVendettaSworn(raid);
    } else {
      try { services.speak?.('battleStart', raid.faction, raid.fromRegionId); } catch { /* a leader line is a nicety */ }
    }
    services.onRaidAnnounced?.(raid, to);
  }

  /** The band turned back: its faction has no way into the region any more. Its notice says so, closed or not. */
  function onCalledOff(raid) {
    const world = getWorld();
    for (const kept of [goFor, commanderFor, closed]) kept.delete(raid.id);
    const taken = getState().owner[raid.fromRegionId] === PLAYER_FACTION;
    const who = theFaction(world.factions[raid.faction]);
    const why = taken ? `${nameOf(raid.fromRegionId)}, the way in, is yours` : 'there is no way in any more';
    ui.toasts.dismissId?.(`raid-${raid.id}`); // (updated in place it would keep its "Go")
    ui.toasts.update({
      id: `raid-off-${raid.id}`, type: 'success', icon: 'shield', duration: 8000,
      message: raid.vendetta ? `${raid.vendetta.leader || 'A rival leader'} gives up the Vendetta on ${nameOf(raid.toRegionId)}: ${why}.`
        : `${capital(who)} ${isPlural(who) ? 'turn' : 'turns'} back from ${nameOf(raid.toRegionId)}: ${why}.`,
    });
  }

  /**
   * Which General holds against which band if they arrived now (raid id -> General id), `raid` and the others on the march: each keeps the one it was
   * given at the announcement while that one is free; then, first to arrive first, the free one nearest its region that no other band has.
   */
  function defenders(raid) {
    const state = getState();
    const now = Date.now();
    const bands = [raid, ...((state.frontier && state.frontier.incoming) || []).filter((r) => r.id !== raid.id)].sort((a, b) => a.arriveAt - b.arriveAt || a.id - b.id);
    const free = new Set(freeGenerals(state, now).map((g) => g.id));
    const out = new Map();
    for (const r of bands) if (free.has(commanderFor.get(r.id))) out.set(r.id, commanderFor.get(r.id));
    for (const r of bands) {
      if (out.has(r.id)) continue;
      const g = nearestFreeGeneral(state, getWorld(), r.toRegionId, now, new Set(out.values()));
      if (g) out.set(r.id, g.id);
    }
    return out;
  }

  /** Who would hold against this raid if it arrived now: a General, or (null) the Militia Captain. */
  function defenderNow(raid) {
    return edictCommander(getState(), defenders(raid).get(raid.id)); // Lone Banner: the Militia Captain holds every defense
  }

  function onArrive(raid) {
    const state = getState();
    const world = getWorld();
    let run = null;
    try {
      const commander = defenderNow(raid);
      commanderFor.delete(raid.id);
      const player = playerBattleStats(state, world, raid.toRegionId, { commander });
      run = defenseRunFor(state, world, raid, player, { nowMs: Date.now(), busy: manager.busy() });
      run.commander = commander;
    } catch (err) {
      console.warn('[frontier] the defense could not start:', err && (err.code || err.message));
      return;
    }
    const started = manager.start(run);
    if (!started) return;
    const name = world.regions[raid.toRegionId] ? world.regions[raid.toRegionId].name : 'your region';
    if (goFor.has(raid.id)) {
      goFor.delete(raid.id);
      ui.toasts.dismissId?.(`raid-${raid.id}`); // the countdown is over: the defense itself is the news now
      services.switchToBattle?.(started.id);
    } else {
      ui.toasts.update({
        id: `raid-${raid.id}`, type: 'warning', icon: 'shield',
        message: `${name} is under attack: ${commanderName(state, started.commander)} holds it. Go to command it yourself.`, duration: 9000,
        action: { label: 'Go', ariaLabel: `Go to the defense of ${name}`, onClick: () => services.switchToBattle?.(started.id) },
      });
    }
    services.tutorial?.notify('defenseStarted');
    services.onDefenseStarted?.(started);
  }

  /** @param {number} dtSec */
  function tick(dtSec) {
    if (!FEATURES.frontier) return;
    if (!isActive()) return;
    const state = getState();
    const world = getWorld();
    // Phase 10A: the first Vendetta is a new system: it does not set out until the pacer gives it its turn (app/pacer.js). The first raid is core
    // gameplay (lead decision): it comes on its own grace and only restarts the pacer's clock (onAnnounce)
    const p = services.pacer;
    const hold = (name) => !!p && !p.known(name) && !p.ready(name);
    const res = tickFrontier(state, world, Date.now(), dtSec, { holdVendettas: hold('vendetta') });
    const { announced, arrived } = res;
    for (const raid of announced) onAnnounce(raid);
    for (const raid of arrived) onArrive(raid);
    for (const raid of res.calledOff) onCalledOff(raid);
    if (res.streakEnded) services.goals?.onStreakEnded(res.streakEnded); // PLAN-PHASE4 §4B: the window ran out
    // the countdown in each incoming toast, once a second
    const sec = Math.floor(state.frontier ? state.frontier.activeSec : 0);
    if (sec !== lastToastSec) {
      lastToastSec = sec;
      for (const raid of (state.frontier && state.frontier.incoming) || []) toastRaid(raid);
    }
  }

  /** The incoming raid on a region (for its card), or null: { raid, secondsLeft, waiting, byName, estimate }. */
  function incomingOn(regionId) {
    const state = getState();
    const raid = ((state.frontier && state.frontier.incoming) || []).find((r) => r.toRegionId === regionId);
    if (!raid) return null;
    let estimate = null;
    try { estimate = estimateDefense(state, getWorld(), regionId, raid, { general: defenderNow(raid), nowMs: Date.now() }); } catch { estimate = null; }
    return { raid, secondsLeft: secondsLeft(raid), waiting: !!raid.waiting, byName: theFaction(getWorld().factions[raid.faction]), estimate };
  }

  /**
   * Dev / checks only: a war band sets out NOW against one of your regions (the one given, else the first a rival borders), arriving in `sec` active
   * seconds; `first` makes it the weak, forgiving first raid; `mult` scales its strength (meta/frontier.js raidEnemyStats honours it). Returns the raid or null.
   */
  function devRaid(toRegionId, { sec = 20, first = false, mult, faction: onlyFaction } = {}) {
    const state = getState();
    const world = getWorld();
    const rivals = borderingRivals(state, world).filter((r) => onlyFaction == null || r.faction === onlyFaction);
    let pair = null;
    let faction = null;
    for (const r of rivals) {
      const p = r.pairs.find((x) => (toRegionId == null || x.to === toRegionId) && canBuildDefenseArena(world, state.owner, x.to, r.faction));
      if (p) { pair = p; faction = r.faction; break; }
    }
    if (!pair) return null;
    const f = ensureFrontier(state);
    const raid = {
      id: f.seq++, faction, fromRegionId: pair.from, toRegionId: pair.to, announcedAt: f.activeSec, arriveAt: f.activeSec + sec,
      strength: 0, depth: raidDepth(state, world, pair.to), first,
    };
    if (Number.isFinite(mult)) raid.mult = mult;
    // PLAN-PHASE12: a raider's war band on a coastal region lands from the sea, as meta/frontier.js announces it (the dev path mirrors that rule)
    const fac = world.factions[faction];
    if (world.archipelago && fac && fac.personality === 'raider'
      && world.regions[pair.to].tiles.some((i) => world.tiles[i].land && touchesOpenSea(world.tiles, i, world.cols, world.rows))) raid.landing = true;
    raid.strength = Math.round(raidEnemyStats(state, world, raid).campTroops);
    f.incoming.push(raid);
    f.stats.raids += 1;
    onAnnounce(raid);
    return raid;
  }

  /**
   * Dev / checks only: `faction` swears a Vendetta now (its Grudge is set to the maximum and the scheduler is asked at once), arriving in `sec` active
   * seconds (default: the config's telegraph). Returns the raid or null (no target, no free defense slot, a broken leader).
   */
  function devVendetta(faction, { sec } = {}) {
    const state = getState();
    const world = getWorld();
    const f = ensureFrontier(state);
    if (faction == null) {
      const rivals = borderingRivals(state, world).filter((r) => r.faction > 1);
      faction = rivals.length ? rivals[0].faction : null;
    }
    if (faction == null) return null;
    if (f.activeSec < FRONTIER.graceSec) f.activeSec = FRONTIER.graceSec; // past the opening grace (dev only)
    if (!state.grudges || typeof state.grudges !== 'object') state.grudges = { v: 1, at: f.activeSec, news: [] };
    state.grudges.at = f.activeSec; // no cooling for the jump
    const key = String(faction);
    state.grudges[key] = { ...(state.grudges[key] || {}), value: 100, warnedAt: f.activeSec, vendettaAt: null, orphanSince: null };
    f.nextCheckAt = f.activeSec; // the next tick checks (and swears) at once
    const before = f.incoming.length;
    const res = tickFrontier(state, world, Date.now(), 0);
    for (const raid of res.announced) onAnnounce(raid);
    for (const raid of res.arrived) onArrive(raid);
    const raid = f.incoming.slice(before).find((r) => r.vendetta && r.vendetta.faction === faction) || f.incoming.find((r) => r.vendetta && r.vendetta.faction === faction) || null;
    if (raid && Number.isFinite(sec)) { raid.arriveAt = f.activeSec + sec; toastRaid(raid); }
    return raid;
  }

  return { tick, go, incomingOn, secondsLeft, devRaid, devVendetta, commanderOf: (raidId) => commanderFor.get(raidId) ?? null, reset: () => { goFor.clear(); commanderFor.clear(); closed.clear(); lastToastSec = -1; } };
}
