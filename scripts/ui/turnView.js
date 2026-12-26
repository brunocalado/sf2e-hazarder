/*!
 * SF2e Hazarder
 * 2026 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */
import { actionsRemaining, disabledCount, isHeldOff } from '../services/RulesEngine.js';
import { partLabel } from './trackerView.js';

// These traits carry the rarity's dot; common has none.
const RARITIES = new Set(['uncommon', 'rare', 'unique']);

const humanise = (slug) =>
  String(slug)
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

function traitLabel(slug) {
  const key = globalThis.CONFIG?.PF2E?.actionTraits?.[slug];
  return key ? game.i18n.localize(key) : humanise(slug);
}

function saveLabel(statistic) {
  const key = globalThis.CONFIG?.PF2E?.saves?.[statistic];
  return key ? game.i18n.localize(key) : humanise(statistic);
}

// Null when no part is held off. `parts` names them when the hazard has more than one.
function heldOffView(state, plan) {
  const names = state.instances.flatMap((inst) => {
    const c = plan.components.find((x) => x.id === inst.componentId);
    if (!c || !isHeldOff(c, inst)) return [];
    return [partLabel(c, inst.index)];
  });
  if (!names.length) return null;
  return { parts: state.instances.length > 1 ? names.join(', ') : null };
}

export function buildTurnView({
  name,
  plan,
  state,
  routineHtml,
  outcomesHtml = null,
  traits = [],
  saves = [],
  round = null,
  items,
}) {
  const total = plan.actionsPerTurn ?? 0;
  const remaining = actionsRemaining(state, plan) ?? 0;
  const disabled = disabledCount(state);
  const byId = new Map(items.map((i) => [i.id, i]));
  const routineEmpty = !String(routineHtml ?? '').trim();
  // Abilities that cost actions first, then passive ones, then reactions; plan order within each.
  const rank = (i) => (i.reaction ? 2 : i.passive ? 1 : 0);
  const routine = (plan.routineItemIds ?? [])
    .map((id) => byId.get(id))
    .filter(Boolean)
    .map((item, order) => ({ item, order }))
    .sort((a, b) => rank(a.item) - rank(b.item) || a.order - b.order)
    .map(({ item }) => item);
  return {
    title: game.i18n.format('SF2E_HAZARDER.Turn.Title', { name }),
    roundLabel: round != null ? game.i18n.format('SF2E_HAZARDER.Turn.Round', { round }) : null,
    total,
    remaining,
    // Actions lost to disabled components come last and can't be spent.
    pips: Array.from({ length: total }, (_, index) => ({ index, lost: index >= remaining })),
    disabledNote: disabled
      ? game.i18n.format('SF2E_HAZARDER.Turn.DisabledNote', { count: disabled })
      : null,
    heldOff: heldOffView(state, plan),
    traits: traits.map((slug) => ({
      slug,
      label: traitLabel(slug),
      ...(RARITIES.has(slug) && { rarity: true }),
    })),
    routineHtml,
    outcomesHtml,
    saves: saves.map((s) => ({
      raw: s.raw,
      label: saveLabel(s.statistic),
      dc: s.dc,
      basic: s.basic,
    })),
    strikes: routine
      .filter((i) => i.strike)
      .map((i) => ({
        id: i.id,
        name: i.name,
        variants: i.strike.variants.map((label, index) => ({ index, label })),
        cost: i.strike.cost ?? 1,
        hasDamage: i.strike.hasDamage,
      })),
    routineEmpty,
    items: routine
      .filter((i) => !i.strike)
      .map((i) => ({
        id: i.id,
        name: i.name,
        cost: i.cost ?? null,
        // Passive abilities and reactions are listed for reference: they never spend actions.
        passive: !!i.passive,
        reaction: !!i.reaction,
        // What sets a reaction off, shown without unfolding it.
        trigger: i.trigger ?? null,
        actionCost: /^[1-3]$/.test(String(i.cost ?? '')) ? Number(i.cost) : 0,
        descriptionHtml: i.descriptionHtml ?? null,
        // With no routine text, the actions are the routine: show them expanded.
        open: routineEmpty,
        saves: (i.saves ?? []).map((sv, index) => ({
          index,
          label: saveLabel(sv.statistic),
          dc: sv.dc,
          basic: sv.basic,
        })),
      })),
  };
}
