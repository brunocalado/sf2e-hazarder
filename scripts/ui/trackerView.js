/*!
 * SF2e Hazarder
 * 2026 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */
import { RANKS, STATUS } from '../constants.js';
import {
  actionsRemaining,
  countsToDisable,
  instanceKey,
  isHeldOff,
  optionCap,
  poolOf,
  poolTotal,
  sharedNeed,
} from '../services/RulesEngine.js';

// A status reads by its icon and the chip's pattern before its hue; amber is the current state only.
const STATUS_CHIPS = Object.freeze({
  [STATUS.ARMED]: { classes: 'is-dashed', icon: 'fa-solid fa-eye' },
  [STATUS.ACTIVE]: { classes: 'is-current', icon: 'fa-solid fa-bolt' },
  [STATUS.TRIGGERED]: {
    classes: 'is-bad is-filled',
    icon: 'fa-solid fa-triangle-exclamation',
  },
  [STATUS.DISABLED]: { classes: 'is-good', icon: 'fa-solid fa-check' },
  [STATUS.RESET]: { classes: 'is-sunk', icon: 'fa-solid fa-rotate-left' },
});

const humanise = (slug) =>
  String(slug)
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

/** How a part of a hazard is called: "Mannequin 2", or the component's name when there is one of it. */
export const partLabel = (component, index) =>
  component.count > 1 ? `${component.name} ${index + 1}` : component.name;

export function skillLabel(skill) {
  const configured = globalThis.CONFIG?.PF2E?.skills?.[skill]?.label;
  return configured ? game.i18n.localize(configured) : humanise(skill);
}

function extraLabel(label, skill, shownSkill) {
  if (!label) return null;
  const l = label.trim().toLowerCase();
  return l === skill.toLowerCase() || l === shownSkill.toLowerCase() ? null : label;
}

function buildActions(state, plan) {
  if (plan.actionsPerTurn == null) return null;
  const total = plan.actionsPerTurn;
  const remaining = actionsRemaining(state, plan);
  return {
    remaining,
    total,
    pips: Array.from({ length: total }, (_, i) => ({ spent: i >= remaining })),
  };
}

// Heads a group of options that earn successes together ("2 / 3 successes between Nature / Occultism").
function groupHead(component, disable, progress) {
  const { members, need } = poolOf(component, disable);
  const have = Math.min(need, poolTotal(members, progress));
  const skills = members.map((m) => skillLabel(m.skill)).join(' / ');
  return {
    have,
    need,
    text: game.i18n.format('SF2E_HAZARDER.Tracker.GroupTotal', { have, need, skills }),
    // Players are told what has been earned, not how much is needed.
    playerText: game.i18n.format(
      `SF2E_HAZARDER.Tracker.${have === 1 ? 'GroupSoFarOne' : 'GroupSoFar'}`,
      { have, skills },
    ),
  };
}

function sharedView(component, progress, need) {
  const have = Math.min(need, poolTotal(component.disables.filter(countsToDisable), progress));
  return {
    have,
    need,
    text: game.i18n.format('SF2E_HAZARDER.Tracker.AnyCombination', { have, need }),
    playerText: game.i18n.format(`SF2E_HAZARDER.Tracker.${have === 1 ? 'SoFarOne' : 'SoFar'}`, {
      have,
    }),
  };
}

export function buildTrackerView({ name, plan, state, isGM }) {
  // A hazard that is one thing gets its "destroyed" toggle in the footer; one with several parts
  // gets a toggle on each part.
  const solo = state.instances.length === 1 ? state.instances[0] : null;
  const components = plan.components.map((c) => {
    const shared = sharedNeed(c);
    const instances = state.instances
      .filter((i) => i.componentId === c.id)
      .map((inst) => ({
        key: instanceKey(c.id, inst.index),
        label: partLabel(c, inst.index),
        showLabel: c.count > 1,
        disabled: inst.disabled,
        heldOff: isHeldOff(c, inst),
        showToggle: !solo,
        hasRow: c.count > 1 || inst.disabled || !solo,
        // A header row that exists only for the GM's toggle is dropped for players.
        gmOnlyRow: !(c.count > 1 || inst.disabled),
        shared: shared != null ? sharedView(c, inst.progress, shared) : null,
        options: c.disables.map((d) => {
          const have = inst.progress?.[d.id] ?? 0;
          const counts = countsToDisable(d);
          const grouped = counts && shared == null && !!d.group;
          // Pooled: this option's own successes plus the slots still open to its pool.
          // Never complete: one more open slot, unless the hazard is already disabled.
          const open = have + (inst.disabled ? 0 : 1);
          const endless = poolOf(c, d).need === Infinity;
          const need = endless
            ? open
            : shared != null || grouped
              ? optionCap(c, inst.progress, d.id)
              : (d.successesNeeded ?? 1);
          const heads = grouped && poolOf(c, d).members[0].id === d.id;
          const shownSkill = skillLabel(d.skill);
          return {
            disableId: d.id,
            label: d.label,
            skill: d.skill,
            skillLabel: shownSkill,
            extraLabel: extraLabel(d.label, d.skill, shownSkill),
            dc: d.dc,
            dcText:
              d.dc != null ? game.i18n.format('SF2E_HAZARDER.Tracker.DC', { dc: d.dc }) : null,
            rankText: d.minRank
              ? game.i18n.localize(`SF2E_HAZARDER.Rank.${RANKS[d.minRank]}`)
              : null,
            effectText: d.effect ? game.i18n.localize(`SF2E_HAZARDER.Effect.${d.effect}`) : null,
            grouped,
            groupHead: heads ? groupHead(c, d, inst.progress) : null,
            have,
            need,
            progressText: endless ? String(have) : `${have} / ${need}`,
            pips: Array.from({ length: need }, (_, i) => ({ filled: i < have })),
          };
        }),
      }));
    return {
      name: c.name,
      showHeading: plan.components.length > 1,
      counteracts: (c.counteracts ?? []).map((ca) => ({
        uuid: ca.spellUuid ?? null,
        text: game.i18n.format('SF2E_HAZARDER.Tracker.Counteract', {
          spell: ca.name,
          rank: ca.rank ?? '?',
        }),
        // Apart from the text, so the card can hide it from players as it does every other DC.
        dcText: game.i18n.format('SF2E_HAZARDER.Tracker.DC', { dc: ca.dc ?? '?' }),
      })),
      instances,
    };
  });
  return {
    title: game.i18n.format('SF2E_HAZARDER.Tracker.Title', { name }),
    name,
    status: state.status,
    statusLabel: game.i18n.localize(`SF2E_HAZARDER.Status.${state.status}`),
    statusChip: STATUS_CHIPS[state.status],
    actions: buildActions(state, plan),
    empty: plan.components.every((c) => c.disables.length === 0),
    components,
    solo: solo ? { key: instanceKey(solo.componentId, solo.index), disabled: solo.disabled } : null,
    isGM,
  };
}
