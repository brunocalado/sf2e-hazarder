/*!
 * SF2e Hazarder
 * 2026 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */
import { EFFECT, RANKS } from '../constants.js';
import { countsToDisable } from '../services/RulesEngine.js';

const int = (v) => {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : null;
};
// The largest values among the system's own hazards are a count of 4, 9 actions, 6 successes and
// DC 51. Far past these the tracker is a chat message too big to redraw on every success.
export const LIMITS = Object.freeze({ count: 20, actions: 20, successes: 20, dc: 100 });
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const clampOrNull = (n, min, max) => (n == null ? null : clamp(n, min, max));
const list = (obj) =>
  Array.isArray(obj)
    ? obj
    : Object.keys(obj ?? {})
        .sort((a, b) => a - b)
        .map((k) => obj[k]);

export function nextId(prefix, items) {
  let max = 0;
  for (const it of items ?? []) {
    const id = String(it?.id ?? '');
    const n =
      id.startsWith(prefix) && /^[0-9]+$/.test(id.slice(prefix.length))
        ? Number(id.slice(prefix.length))
        : 0;
    max = Math.max(max, n);
  }
  return `${prefix}${max + 1}`;
}

const CORE_SKILLS = [
  'acrobatics',
  'arcana',
  'athletics',
  'crafting',
  'deception',
  'diplomacy',
  'intimidation',
  'medicine',
  'nature',
  'occultism',
  'performance',
  'religion',
  'society',
  'stealth',
  'survival',
  'thievery',
];

const capitalise = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Skill choices for the disable-option skill field (free text stays allowed for Lores). */
export function skillOptions() {
  const configured = globalThis.CONFIG?.PF2E?.skills;
  const options = configured
    ? Object.entries(configured).map(([slug, v]) => ({
        slug,
        label: game.i18n.localize(v?.label ?? v ?? capitalise(slug)),
      }))
    : CORE_SKILLS.map((slug) => ({ slug, label: capitalise(slug) }));
  options.push({
    slug: 'perception',
    label: configured ? game.i18n.localize('PF2E.PerceptionLabel') : 'Perception',
  });
  return options.sort((a, b) => a.label.localeCompare(b.label));
}

// 'passive' / 'reaction' for abilities that never spend the hazard's actions, else null.
function itemKind(item) {
  const type = item.type === 'action' ? item.system?.actionType?.value : null;
  return type === 'passive' || type === 'reaction' ? type : null;
}

export function planToContext(plan, warnings, actor) {
  const items = [...(actor.items ?? [])]
    .filter((i) => i.type === 'action' || i.type === 'melee')
    .map((i) => ({ id: i.id, name: i.name, kind: itemKind(i) }));
  const routine = new Set(plan.routineItemIds ?? []);
  // One blank row to add another: a hazard has one counteract, rarely two.
  const blank = { spellUuid: null, name: '', rank: null, dc: null };
  return {
    plan: {
      ...plan,
      components: plan.components.map((c) => ({
        ...c,
        counteracts: [...(c.counteracts ?? []), blank],
      })),
    },
    // The last one stays: a hazard with no component could never be marked disabled.
    canRemoveComponent: plan.components.length > 1,
    limits: LIMITS,
    skills: skillOptions(),
    groups: [{ value: '', label: '—' }, ...GROUP_IDS.map((id) => ({ value: id, label: id }))],
    ranks: RANKS.map((r, value) => ({ value, label: `SF2E_HAZARDER.Rank.${r}` })),
    effects: [
      { value: '', label: 'SF2E_HAZARDER.Plan.EffectDisables' },
      ...Object.values(EFFECT).map((value) => ({ value, label: `SF2E_HAZARDER.Effect.${value}` })),
    ],
    warnings: warnings.map((w) => `SF2E_HAZARDER.Warnings.${w}`),
    items,
    // Every ability can be listed on the turn card, the trigger reaction included (off by default).
    routineItems: items.map((i) => ({
      ...i,
      kindLabel: i.kind ? `SF2E_HAZARDER.Plan.Kind.${i.kind}` : null,
      checked: routine.has(i.id),
    })),
  };
}

function parseIdList(value, fallback) {
  if (value === undefined) return [...(fallback ?? [])];
  if (Array.isArray(value)) return value.filter((v) => typeof v === 'string' && v);
  if (typeof value === 'string') return value ? [value] : [];
  return Object.entries(value ?? {})
    .filter(([, on]) => on === true || on === 'true' || on === 'on')
    .map(([id]) => id);
}

// A row without a name is dropped, which is also how the GM removes one.
function parseCounteracts(rows, prev, keepBlank) {
  if (rows === undefined) return prev ?? [];
  return list(rows)
    .map((row, i) => ({
      spellUuid: prev?.[i]?.spellUuid ?? null,
      name: String(row?.name ?? '').trim(),
      rank: int(row?.rank),
      dc: clampOrNull(int(row?.dc), 0, LIMITS.dc),
    }))
    .filter((c) => c.name || (keepBlank && (c.rank != null || c.dc != null)));
}

// Blank = successes count toward disabling the hazard; a missing field keeps the saved value.
function parseEffect(value, prev) {
  if (value === undefined) return prev ?? null;
  return Object.values(EFFECT).includes(value) ? value : null;
}

// 0 / blank = any rank may attempt; a missing field keeps the saved value.
function parseRank(value, prev) {
  if (value === undefined) return prev ?? null;
  const n = int(value);
  return n != null && n >= 1 ? Math.min(RANKS.length - 1, n) : null;
}

export const GROUP_IDS = ['A', 'B', 'C', 'D'];

// Options with the same letter earn their successes together; blank = on its own.
function parseGroup(value, prev) {
  if (value === undefined) return prev ?? null;
  const id = String(value ?? '')
    .trim()
    .toUpperCase();
  return GROUP_IDS.includes(id) ? id : null;
}

// A group is two or more options needing the same number between them.
function settleGroups(disables) {
  for (const d of disables) if (!countsToDisable(d)) d.group = null;
  for (const id of GROUP_IDS) {
    const members = disables.filter((d) => d.group === id);
    if (members.length < 2) members.forEach((d) => (d.group = null));
    else {
      const need = Math.max(...members.map((d) => d.successesNeeded));
      members.forEach((d) => (d.successesNeeded = need));
    }
  }
  return disables;
}

// Blank or < 1 turns "any combination" mode off; a missing field keeps the saved value.
function parseShared(value, prev) {
  if (value === undefined) return prev ?? null;
  const n = int(value);
  return n != null && n >= 1 ? Math.min(LIMITS.successes, n) : null;
}

/** Rows that have a DC or a label but no skill: saving would drop them. */
export function incompleteOptions(data) {
  return list(data.components).flatMap((c, component) =>
    list(c.disables).flatMap((d, disable) => {
      const typed = (v) => String(v ?? '').trim() !== '';
      return !typed(d.skill) && (typed(d.dc) || typed(d.label)) ? [{ component, disable }] : [];
    }),
  );
}

export function formToPlan(data, basePlan, { keepBlank = false } = {}) {
  const baseComps = new Map(basePlan.components.map((c) => [c.id, c]));
  const compRows = list(data.components);
  const compIds = compRows.filter((c) => c.id).map((c) => ({ id: c.id }));
  const components = compRows.map((c) => {
    const id = c.id || nextId('c', compIds);
    if (!c.id) compIds.push({ id });
    const prev = baseComps.get(id);
    const prevDisables = new Map((prev?.disables ?? []).map((d) => [d.id, d]));
    const rows = list(c.disables);
    const dIds = rows.filter((d) => d.id).map((d) => ({ id: d.id }));
    const disables = rows
      .filter((d) => keepBlank || (d.skill && String(d.skill).trim()))
      .map((d) => {
        const did = d.id || nextId('d', dIds);
        if (!d.id) dIds.push({ id: did });
        const skill = String(d.skill ?? '').trim();
        return {
          id: did,
          skill,
          dc: clampOrNull(int(d.dc), 0, LIMITS.dc),
          label: (d.label && String(d.label).trim()) || skill,
          traits: d.id ? (prevDisables.get(did)?.traits ?? []) : [],
          successesNeeded: clamp(int(d.successesNeeded) ?? 1, 1, LIMITS.successes),
          group: parseGroup(d.group, prevDisables.get(did)?.group),
          minRank: parseRank(d.minRank, prevDisables.get(did)?.minRank),
          effect: parseEffect(d.effect, prevDisables.get(did)?.effect),
        };
      });
    // While editing, a lone letter is a group still being built; settle it on save.
    if (!keepBlank) settleGroups(disables);
    return {
      id,
      name: (c.name && String(c.name).trim()) || prev?.name || (keepBlank ? '' : id),
      count: clamp(int(c.count) ?? 1, 1, LIMITS.count),
      actionsEach: clamp(int(c.actionsEach) ?? 0, 0, LIMITS.actions),
      actionsPerSuccess: clamp(int(c.actionsPerSuccess) ?? 0, 0, LIMITS.actions),
      sharedSuccesses: parseShared(c.sharedSuccesses, prev?.sharedSuccesses),
      disables,
      counteracts: parseCounteracts(c.counteracts, prev?.counteracts, keepBlank),
    };
  });
  // With no component there would be nothing to mark disabled.
  if (!keepBlank && !components.length) {
    components.push({
      id: 'c1',
      name: 'c1',
      count: 1,
      actionsEach: 0,
      actionsPerSuccess: 0,
      sharedSuccesses: null,
      disables: [],
      counteracts: [],
    });
  }
  return {
    ...structuredClone(basePlan),
    confirmed: true,
    actionsPerTurn: clampOrNull(int(data.actionsPerTurn), 0, LIMITS.actions),
    reactionItemId: data.reactionItemId || null,
    routineItemIds: parseIdList(data.routineItemIds, basePlan.routineItemIds),
    components,
  };
}
