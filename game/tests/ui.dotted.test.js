// The "·" between two facts ends a line, it never begins the next one (PLAN-PHASE18 18P): on a narrow phone a Deed's reward, a region's next Prosperity and the
// price of a festival began with a stray dot. tools/textAuditChecks.mjs looks for such lines on the real screens; here are the places it does not come to at a
// width where they break, and the rule itself.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { dotted } from '../ui/format.js';
import { createEventsLoop } from '../app/eventsLoop.js';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { codexData } from '../app/codexTopics.js';
import { find, putPage, takePageAway } from './ui.standin.js';

const ui = {};
before(async () => {
  putPage();
  Object.assign(ui, await import('../ui/council.js'), await import('../ui/regionCard.js'), await import('../ui/codex.js'), await import('../ui/toasts.js'));
});
after(takePageAway);

const NB = '\u00a0';
/** Its dots are there, and none of them can begin a line. */
const holds = (text, dots = 1) => {
  assert.equal(text.split('·').length - 1, dots, `"${text}" has ${dots}`);
  assert.doesNotMatch(text, /(^|[ \n])·/, `"${text}" can begin a line with a dot`);
};

test('the space before a dot does not break, the one after it does; nothing else changes', () => {
  assert.equal(dotted('All tiers earned · +1% income each · x'), `All tiers earned${NB}· +1% income each${NB}· x`);
  for (const same of ['', 'Plain words, 5% each', 'a·b', `done${NB}· already`]) assert.equal(dotted(same), same);
  assert.equal(dotted(null), '');
  assert.equal(dotted(undefined), '');
  assert.equal(dotted(7), '7');
});

test('a region of yours: the dot stands behind its Prosperity, not before the time to the next', () => {
  const card = ui.createRegionCard();
  const mine = { id: 1, name: 'Dunridge', tier: 2, owned: true, owner: { name: 'Your Realm', color: '#37e', emblem: 'star' }, income: 1.6, parSec: 60, crowns: [] };
  const line = (prosperity) => { card.update({ ...mine, prosperity }); const [next] = find(card.el, 'region-card-next'); return [next.parentNode.childNodes[1].textContent, next.textContent]; };
  assert.deepEqual(line({ level: 2, label: 'II', nextInMs: 6 * 3600e3, bonusPct: 10 }), [`Prosperity II${NB}· +10% income${NB}·`, 'next in 6h 0m']);
  assert.deepEqual(line({ level: 0, label: '', nextInMs: 90e3, bonusPct: 0 }), [`Prosperity: newly held${NB}·`, 'next in 1m 30s']);
  assert.deepEqual(line({ level: 5, label: 'V', nextInMs: null, bonusPct: 25 }), [`Prosperity V${NB}· +25% income`, ''], 'the highest: no dot is left over');
});

test("a rival's region: the Grudge has a line on the card once there is one (PLAN-PHASE26 26I)", () => {
  const card = ui.createRegionCard();
  const theirs = { id: 2, name: 'Duskworth', tier: 3, owned: false, owner: { name: 'Amber Horde', color: '#e90', emblem: 'star' }, income: 2.9, parSec: 115, crowns: [], difficulty: { label: 'Fair', power: 50, strength: 60 } };
  const shown = (grudge) => { card.update({ ...theirs, grudge }); return !find(card.el, 'region-card-grudge')[0].hidden; };
  const at = (value, more) => shown({ value, max: 100, leader: 'Khan Yuzak', ...more });
  assert.deepEqual([shown(null), at(0), at(0.4), at(1), at(16), at(0, { broken: true })], [false, false, false, true, true, true]);
});

test('the War Council: what a power does, now and next, and the words that both share before and after them', () => {
  const effect = (current, next) => {
    const council = ui.createCouncil();
    council.update({ upgrades: [{ id: 'x', tab: 'army', icon: 'shield', name: 'X', desc: '', level: 1, max: null, locked: false, cost: 10, affordable: true, current, next }] });
    return find(council.el, 'upgrade-card')[0].textContent;
  };
  holds(effect('Defence ×2.5 for 8s · 30s cooldown', 'Defence ×2.8 for 9s · 28s cooldown'), 2);
  holds(effect('Send 50% from every settlement · 30s cooldown', 'Send 50% from every settlement · 28.5s cooldown'));
  holds(effect('Slows 20% of the foes · 30s cooldown', 'Slows 25% of the foes · 30s cooldown'));
});

test('the Codex: the choices of an option, listed beside its name', () => {
  const codex = ui.createCodex();
  const data = codexData(createGame(5, generateWorld(5), 0), 'options');
  const all = data.groups.flatMap((g) => g.topics).filter((x) => !x.locked).flatMap((x) => { codex.open(data, x.id); return find(codex.el, 'codex-numbers')[0].childNodes.filter((n) => n.tagName === 'dd').map((n) => n.textContent); });
  const listed = all.filter((x) => x.includes('·'));
  assert.ok(listed.length >= 2, `${listed.length} of ${all.length}`);
  for (const x of listed) holds(x, x.split('·').length - 1);
});

test('a notice made of several news', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 16); // (its entrance)
  t.after(() => { delete globalThis.requestAnimationFrame; });
  const toasts = ui.createToasts();
  toasts.update({ message: 'Marshal Edda is back · +3 Renown · Two regions rebel', duration: 5000 });
  t.mock.timers.tick(100);
  holds(find(toasts.el, 'toast-message')[0].textContent, 2);
});

test('an offer\'s button and its price: the price may take a line of its own, the dot stays with the words (glued to both, they were wider than the button on a folded phone)', () => {
  const world = generateWorld(5);
  const state = createGame(5, world, 0);
  for (const r of world.regions) if (r.tier <= 2) { state.owner[r.id] = 0; state.conqueredAt[r.id] = 0; }
  Object.assign(state, { battles: [], gold: 1e6 });
  const said = [];
  const loop = createEventsLoop({ getState: () => state, getWorld: () => world, ui: { toasts: { update: (x) => said.push(x), dismissId() {}, has: () => false } }, services: {}, isActive: () => true,
    manager: { list: () => [], busy: () => ({ regions: new Set(), sites: new Set() }) } });
  loop.devOffer('harvest');
  assert.match(said.at(-1).action.label, new RegExp(`^Hold the festival${NB}· \\S+$`));
  state.worldEvents.pending = { id: 'wreck', kind: 'shipwreck', regionId: 0, gold: 3214, relicChance: 0.2, text: 'A wreck.', expiresAt: 1e15 };
  loop.reopen();
  assert.match(said.at(-1).action.label, new RegExp(`^Salvage it${NB}· 3\\.21K$`));
});
