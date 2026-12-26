/*!
 * SF2e Hazarder
 * 2026 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */
import { DEGREE, EFFECT, STATE_VERSION, STATUS } from '../constants.js';

export const instanceKey = (componentId, index) => `${componentId}:${index}`;
const keyOf = (inst) => instanceKey(inst.componentId, inst.index);
const clone = (v) => structuredClone(v);
const needOf = (disable) => disable.successesNeeded ?? 1;
const findComponent = (plan, componentId) => plan.components.find((c) => c.id === componentId);
const findDisable = (plan, componentId, disableId) =>
  findComponent(plan, componentId)?.disables.find((d) => d.id === disableId);

/** Whether successes on `disable` can disable the hazard, rather than only hold it off. */
export const countsToDisable = (disable) =>
  ![EFFECT.ONE_ROUND, EFFECT.ONE_TARGET, EFFECT.OTHER].includes(disable.effect);

/**
 * The instances that are pieces of the hazard itself. One whose checks all do something else, such
 * as the doors of the room, is not a piece that can be broken, unless there is nothing else.
 */
export function ownParts(state, plan) {
  const aside = new Set(
    (plan?.components ?? [])
      .filter((c) => c.disables?.length && c.disables.every((d) => d.effect === EFFECT.OTHER))
      .map((c) => c.id),
  );
  const own = state.instances.filter((i) => !aside.has(i.componentId));
  return own.length ? own : state.instances;
}

/** A part a player has held off until the hazard's turn ends. */
export const isHeldOff = (component, inst) =>
  !inst.disabled &&
  component.disables.some(
    (d) => d.effect === EFFECT.ONE_ROUND && (inst.progress?.[d.id] ?? 0) >= needOf(d),
  );

/** Successes needed in "any combination" mode, or null when each option counts on its own. */
export const sharedNeed = (component) => {
  const n = component?.sharedSuccesses;
  return Number.isInteger(n) && n > 0 ? n : null;
};

/**
 * The options that earn successes together with `disable`, and how many they need between them:
 * every option in "any combination" mode, the options sharing its `group`, or just itself. One that
 * cannot disable the hazard is on its own, and never complete unless it works toward something else.
 */
export function poolOf(component, disable) {
  if (disable.effect === EFFECT.OTHER) return { members: [disable], need: needOf(disable) };
  if (!countsToDisable(disable)) return { members: [disable], need: Infinity };
  const shared = sharedNeed(component);
  if (shared != null) return { members: component.disables.filter(countsToDisable), need: shared };
  if (!disable.group) return { members: [disable], need: needOf(disable) };
  return {
    members: component.disables.filter((d) => d.group === disable.group && countsToDisable(d)),
    need: needOf(disable),
  };
}

export const poolTotal = (members, progress) =>
  members.reduce((sum, d) => sum + (progress?.[d.id] ?? 0), 0);

/** Highest progress `disableId` may hold on an instance with this `progress`. */
export function optionCap(component, progress, disableId) {
  const disable = component.disables.find((d) => d.id === disableId);
  if (!disable) return 1;
  const { members, need } = poolOf(component, disable);
  return (progress?.[disableId] ?? 0) + Math.max(0, need - poolTotal(members, progress));
}

/** Whether `progress` disables an instance of `component`. */
export function meetsDisable(component, progress) {
  return (component.disables ?? []).filter(countsToDisable).some((d) => {
    const { members, need } = poolOf(component, d);
    return poolTotal(members, progress) >= need;
  });
}

function freshProgress(component) {
  return Object.fromEntries((component.disables ?? []).map((d) => [d.id, 0]));
}

function buildInstances(plan) {
  const out = [];
  for (const c of plan.components ?? []) {
    for (let index = 0; index < (c.count ?? 1); index++) {
      out.push({ componentId: c.id, index, progress: freshProgress(c), disabled: false });
    }
  }
  return out;
}

// Instances of components with no option that disables them cannot be disabled by checks, so they do not
// count toward "all disabled" — unless no component has any, in which case every instance counts.
function allDisabled(state, plan) {
  const disableable = new Set(
    (plan?.components ?? []).filter((c) => c.disables?.some(countsToDisable)).map((c) => c.id),
  );
  const counted = disableable.size
    ? state.instances.filter((i) => disableable.has(i.componentId))
    : ownParts(state, plan);
  return counted.length > 0 && counted.every((i) => i.disabled);
}

// Mutates and returns `state`: status is derived from the instance flags.
function normalize(state, plan) {
  if (allDisabled(state, plan)) state.status = STATUS.DISABLED;
  else if (state.status === STATUS.DISABLED) state.status = STATUS.ACTIVE;
  return state;
}

export function createInitialState(plan) {
  return {
    version: STATE_VERSION,
    status: STATUS.ARMED,
    instances: buildInstances(plan),
    history: [],
    // Written out, not left absent: saving state merges into the token flag, so a reset must
    // overwrite the old values.
    triggerPosted: false,
    // The first damage since it was armed: what that did ('ok', 'broken' or 'destroyed') while the
    // GM is being asked whether it sets the hazard off, then 'asked'.
    hit: null,
  };
}

export function syncStateToPlan(state, plan) {
  const next = clone(state);
  const old = new Map(state.instances.map((i) => [keyOf(i), i]));
  next.instances = buildInstances(plan).map((fresh) => {
    const prev = old.get(keyOf(fresh));
    if (!prev) return fresh;
    const progress = { ...fresh.progress };
    const comp = findComponent(plan, fresh.componentId);
    for (const d of comp?.disables ?? []) {
      progress[d.id] = Math.min(
        optionCap(comp, { ...progress, [d.id]: 0 }, d.id),
        prev.progress?.[d.id] ?? 0,
      );
    }
    // A plan that now asks for no more than what was earned disables the part.
    return { ...fresh, progress, disabled: prev.disabled || meetsDisable(comp, progress) };
  });
  return normalize(next, plan);
}

export function activate(state) {
  if (state.status === STATUS.DISABLED) return state;
  return { ...clone(state), status: STATUS.ACTIVE };
}

/** The encounter is over for this hazard: one that was only Active because of it is Armed again. */
export function standDown(state) {
  if (state.status !== STATUS.ACTIVE) return state;
  return { ...clone(state), status: STATUS.ARMED };
}

/**
 * The hazard's turn is over: successes that only held until then are gone. Not a history entry, so
 * "undo last" still means the last check. Returns the same state when there was nothing to clear.
 */
export function endTurn(state, plan) {
  const next = clone(state);
  let changed = false;
  for (const inst of next.instances) {
    if (inst.disabled) continue;
    for (const d of findComponent(plan, inst.componentId)?.disables ?? []) {
      if (d.effect !== EFFECT.WITHIN_ROUND && d.effect !== EFFECT.ONE_ROUND) continue;
      if (!inst.progress[d.id]) continue;
      inst.progress[d.id] = 0;
      changed = true;
    }
  }
  return changed ? next : state;
}

// Reverts one history entry in place. `plan` is needed to recompute disabled flags.
function revertEntry(state, plan, entry) {
  if (entry.snapshot) {
    state.instances = clone(entry.snapshot.instances);
    state.status = entry.snapshot.status;
    if ('triggerPosted' in entry.snapshot) state.triggerPosted = entry.snapshot.triggerPosted;
    if ('hit' in entry.snapshot) state.hit = entry.snapshot.hit;
    return;
  }
  const inst = state.instances.find((i) => keyOf(i) === entry.instanceKey);
  if (inst) {
    if (entry.kind === 'result') {
      if (entry.delta)
        inst.progress[entry.disableId] = Math.max(
          0,
          (inst.progress[entry.disableId] ?? 0) - entry.delta,
        );
      if (entry.disabledSet) {
        if (!meetsDisable(findComponent(plan, inst.componentId), inst.progress))
          inst.disabled = false;
      }
    } else {
      if (entry.disableId && entry.progressDelta) {
        inst.progress[entry.disableId] = Math.max(
          0,
          (inst.progress[entry.disableId] ?? 0) - entry.progressDelta,
        );
      }
      if (entry.progressBefore) inst.progress = clone(entry.progressBefore);
      if (entry.disabledChange) inst.disabled = entry.disabledChange.from;
    }
  }
  if (entry.statusChange && state.status === entry.statusChange.to)
    state.status = entry.statusChange.from;
}

export function applyResult(state, plan, r) {
  const next = clone(state);
  let reverted = false;
  if (r.isReroll) {
    const idx = next.history.findLastIndex(
      (h) =>
        h.kind === 'result' &&
        h.instanceKey === r.instanceKey &&
        h.actorUuid === r.actorUuid &&
        h.disableId === r.disableId,
    );
    if (idx !== -1) {
      const [entry] = next.history.splice(idx, 1);
      revertEntry(next, plan, entry);
      normalize(next, plan);
      reverted = true;
    }
  }
  const base = reverted ? next : state;
  const inst = next.instances.find((i) => keyOf(i) === r.instanceKey);
  if (!inst)
    return {
      state: base,
      events: [{ type: 'ignored', reason: 'unknown-instance', instanceKey: r.instanceKey }],
    };
  if (inst.disabled) {
    return {
      state: base,
      events: [{ type: 'ignored', reason: 'instance-disabled', instanceKey: r.instanceKey }],
    };
  }
  const disable = findDisable(plan, inst.componentId, r.disableId);
  if (!disable)
    return {
      state: base,
      events: [{ type: 'ignored', reason: 'unknown-disable', instanceKey: r.instanceKey }],
    };

  // An under-ranked roller may not attempt this option at all: the check counts for nothing.
  if (disable.minRank && r.rank != null && r.rank < disable.minRank) {
    return {
      state: base,
      events: [
        {
          type: 'ignored',
          reason: 'rank-too-low',
          instanceKey: r.instanceKey,
          disableId: r.disableId,
          minRank: disable.minRank,
          rank: r.rank,
        },
      ],
    };
  }

  const prevStatus = next.status;
  const events = [];
  let delta = 0;
  let disabledSet = false;
  if (r.degree === DEGREE.CRIT_FAIL) {
    if (next.status === STATUS.ARMED || next.status === STATUS.RESET)
      next.status = STATUS.TRIGGERED;
    events.push({ type: 'hazardTriggered', instanceKey: r.instanceKey });
  } else {
    let add = r.degree === DEGREE.CRIT_SUCCESS ? 2 : r.degree === DEGREE.SUCCESS ? 1 : 0;
    // A critical success does not free a second creature.
    if (disable.effect === EFFECT.ONE_TARGET) add = Math.min(1, add);
    const component = findComponent(plan, inst.componentId);
    const before = inst.progress[r.disableId] ?? 0;
    const after = Math.min(optionCap(component, inst.progress, r.disableId), before + add);
    inst.progress[r.disableId] = after;
    delta = after - before;
    events.push({
      type: 'progress',
      instanceKey: r.instanceKey,
      disableId: r.disableId,
      value: after,
    });
    // Only a result that added something: a failure never disables a part.
    if (delta > 0 && meetsDisable(component, inst.progress)) {
      inst.disabled = true;
      disabledSet = true;
      events.push({ type: 'instanceDisabled', instanceKey: r.instanceKey });
    }
  }
  normalize(next, plan);
  if (next.status === STATUS.DISABLED && prevStatus !== STATUS.DISABLED)
    events.push({ type: 'hazardDisabled' });
  next.history.push({
    kind: 'result',
    instanceKey: r.instanceKey,
    disableId: r.disableId,
    delta,
    disabledSet,
    statusChange: next.status !== prevStatus ? { from: prevStatus, to: next.status } : null,
    actorUuid: r.actorUuid,
    messageId: r.messageId,
    userId: r.userId,
    at: r.at,
  });
  return { state: next, events };
}

export function override(state, plan, { instanceKey: key, disableId, progress, disabled }) {
  const inst0 = state.instances.find((i) => keyOf(i) === key);
  if (!inst0)
    return { state, events: [{ type: 'ignored', reason: 'unknown-instance', instanceKey: key }] };
  const disable =
    disableId !== undefined ? findDisable(plan, inst0.componentId, disableId) : undefined;
  if (disableId !== undefined && !disable) {
    return { state, events: [{ type: 'ignored', reason: 'unknown-disable', instanceKey: key }] };
  }
  const next = clone(state);
  const inst = next.instances.find((i) => keyOf(i) === key);
  const prevStatus = next.status;
  const entry = {
    kind: 'override',
    instanceKey: key,
    disableId: disableId ?? null,
    progressDelta: 0,
    disabledChange: null,
    statusChange: null,
  };
  let target = disabled;
  if (disable && progress !== undefined) {
    const component = findComponent(plan, inst.componentId);
    const before = inst.progress[disableId] ?? 0;
    const after = Math.min(optionCap(component, inst.progress, disableId), Math.max(0, progress));
    inst.progress[disableId] = after;
    entry.progressDelta = after - before;
    if (target === undefined && meetsDisable(component, inst.progress)) target = true;
  }
  if (target !== undefined && target !== inst.disabled) {
    entry.disabledChange = { from: inst.disabled, to: target };
    inst.disabled = target;
    // Restored after its successes disabled it: they go too, or the part would be disabled again the
    // next time its state is read, and no check could ever finish it.
    const component = findComponent(plan, inst.componentId);
    if (!target && meetsDisable(component, inst.progress)) {
      entry.progressBefore = { ...inst.progress };
      inst.progress = freshProgress(component);
    }
  }
  normalize(next, plan);
  if (next.status !== prevStatus) entry.statusChange = { from: prevStatus, to: next.status };
  const events = [];
  if (next.status === STATUS.DISABLED && prevStatus !== STATUS.DISABLED)
    events.push({ type: 'hazardDisabled' });
  next.history.push(entry);
  return { state: next, events };
}

export function undo(state, plan) {
  if (!state.history.length) return state;
  const next = clone(state);
  revertEntry(next, plan, next.history.pop());
  return normalize(next, plan);
}

/** Every part at once, as one change: one history entry holding what was there before. */
export function disableAll(state, plan) {
  if (state.instances.every((i) => i.disabled)) return { state, events: [] };
  const next = clone(state);
  const prevStatus = next.status;
  for (const inst of next.instances) inst.disabled = true;
  normalize(next, plan);
  next.history.push({
    kind: 'disable-all',
    snapshot: { instances: clone(state.instances), status: state.status },
  });
  const events =
    next.status === STATUS.DISABLED && prevStatus !== STATUS.DISABLED
      ? [{ type: 'hazardDisabled' }]
      : [];
  return { state: next, events };
}

export function reset(state, plan) {
  const next = createInitialState(plan);
  next.history = [
    ...clone(state.history),
    {
      kind: 'reset',
      snapshot: {
        instances: clone(state.instances),
        status: state.status,
        // A boolean even when unset: the state is merged into its flag, so a missing key would
        // leave the old value there.
        triggerPosted: !!state.triggerPosted,
        hit: state.hit ? 'asked' : null,
      },
    },
  ];
  return next;
}

export function disabledCount(state) {
  return state.instances.filter((i) => i.disabled).length;
}

export function actionsRemaining(state, plan) {
  if (plan.actionsPerTurn == null) return null;
  if (state.status === STATUS.DISABLED) return 0;
  let lost = 0;
  for (const inst of state.instances) {
    const component = findComponent(plan, inst.componentId);
    const successes = poolTotal((component?.disables ?? []).filter(countsToDisable), inst.progress);
    // Counted from successes, not as so many parts of the hazard: players would see "part 1, 2, 3"
    // of a single object, and a critical success would count once.
    const bySuccess = (component?.actionsPerSuccess ?? 0) * successes;
    // The larger of the two: disabling a part never gives back what its successes took.
    lost += inst.disabled ? Math.max(bySuccess, component?.actionsEach ?? 0) : bySuccess;
  }
  return Math.max(0, plan.actionsPerTurn - lost);
}
