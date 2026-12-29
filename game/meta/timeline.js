// "Watch your conquest" (DESIGN §5.9): the realm's record (meta/timelineState.js) as a story in steps, every word from config/chronicle.js. PURE.
//
//   canReplay(state, world)              there is something to watch
//   replayScript(state, world, nowMs)    what scenes/replay.js plays
import { CHRONICLE } from '../config/chronicle.js';
import { PLAYER_FACTION } from './state.js';
import { timelineOf, timelineOwners } from './timelineState.js';
import { leaderFor, hasLeader } from './leaders.js';
import { theFaction } from '../core/format.js';

/** A word of the button's: 'button' | 'busy' | 'failed'. */
export const replayText = (key) => CHRONICLE.replay[key];

const fill = (template, vars) => template.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m));
const heldIn = (owners) => owners.reduce((n, o) => n + (o === PLAYER_FACTION ? 1 : 0), 0);

/** How many changes of hands came before the player's first: a challenge's lands are there from the start. */
function openingOf(ev) {
  let n = 0;
  while (n < ev.length && ev[n][0] === 0) n += 1;
  return n;
}

export function canReplay(state, world, nowMs) {
  const { ev } = timelineOf(state, world, nowMs);
  return ev.slice(openingOf(ev)).filter((e) => e[2] === PLAYER_FACTION).length >= CHRONICLE.replay.minConquests;
}

/**
 * @typedef {Object} ReplayStep
 * @property {'opening'|'won'|'capital'|'back'|'lost'} kind
 * @property {number} region     the region that changed hands (the opening: the home region)
 * @property {number} from       the faction that held it before
 * @property {number[]} owners   region id -> faction, after it
 * @property {string} text
 * @property {string} year       "Year 3"
 * @property {string} count      "12 of 28 regions"
 *
 * @typedef {Object} ReplayScript
 * @property {string} title
 * @property {ReplayStep[]} steps   the first is the opening picture; the last is the realm as it stands
 * @property {string} end           the line it ends with
 * @property {boolean} whole        the continent is won
 */

/** @returns {ReplayScript} */
export function replayScript(state, world, nowMs) {
  const words = CHRONICLE.replay;
  const { ev } = timelineOf(state, world, nowMs);
  const total = world.regions.length;
  const home = world.regions[world.startRegion] || world.regions[0];
  const year = (sec) => CHRONICLE.labels.year.replace('{n}', String(Math.floor((sec * 1000) / CHRONICLE.dayMs) + 1));
  const step = (kind, region, from, owners, sec) => {
    const r = world.regions[region];
    const other = kind === 'lost' ? owners[region] : from;
    const leader = kind === 'capital' && hasLeader(r.faction) ? leaderFor(state.seed, state.dynasty ? state.dynasty.level : 1, r.faction).fullName : theFaction(world.factions[r.faction]);
    return {
      kind, region, from, owners,
      text: fill(words.text[kind], { region: r.name, faction: theFaction(world.factions[other]), leader }),
      year: year(sec),
      count: fill(words.count, { held: heldIn(owners), total }),
    };
  };
  const begin = openingOf(ev);
  let owners = timelineOwners(world, ev, begin);
  const had = new Set(owners.flatMap((o, id) => (o === PLAYER_FACTION ? [id] : [])));
  const steps = [step('opening', home.id, PLAYER_FACTION, owners, 0)];
  for (const [sec, region, owner] of ev.slice(begin)) {
    const from = owners[region];
    owners = owners.slice();
    owners[region] = owner;
    const r = world.regions[region];
    const kind = owner !== PLAYER_FACTION ? 'lost' : had.has(region) ? 'back' : r.isCapital ? 'capital' : 'won';
    if (owner === PLAYER_FACTION) had.add(region);
    steps.push(step(kind, region, from, owners, sec));
  }
  const whole = heldIn(owners) === total;
  return { title: fill(words.title, { region: home.name }), steps, end: whole ? words.text.whole : words.text.now, whole };
}
