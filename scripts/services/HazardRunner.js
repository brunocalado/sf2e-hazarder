/*!
 * SF2e Hazarder
 * 2026 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */
import { MODULE_ID, OUTCOME_TO_DEGREE, RANKS, STATUS } from '../constants.js';
import * as Engine from './RulesEngine.js';
import { hpIsPerPart, hpStage, stageWorsened } from './hpStage.js';
import { extractCheck, fitsDisable, matchCheck, parseTag } from './RollMatcher.js';
import { partLabel, skillLabel } from '../ui/trackerView.js';

// Saving throws count too: a few hazards are disabled with one ("@Check[will|dc:28] to refuse to listen").
export const CHECK_TYPES = new Set(['skill-check', 'perception-check', 'saving-throw']);

/**
 * The hazards an untagged check could be for: the encounter's, and the live ones on the viewed
 * scene. `withDisabled` adds that scene's disabled ones, which a rerolled check may have disabled.
 */
export function defaultCandidates(store, { withDisabled = false } = {}) {
  const seen = new Map();
  const add = (tokenDoc) => {
    if (!tokenDoc?.actor || tokenDoc.actor.type !== 'hazard' || seen.has(tokenDoc.id)) return;
    const { plan } = store.getOrDraftPlan(tokenDoc.actor);
    seen.set(tokenDoc.id, {
      tokenId: tokenDoc.id,
      sceneId: tokenDoc.parent?.id ?? null,
      tokenDoc,
      plan,
      state: store.getOrCreateState(tokenDoc, plan),
    });
  };
  for (const c of game.combat?.combatants ?? []) add(c.token);
  const wanted = [STATUS.ACTIVE, STATUS.TRIGGERED];
  if (withDisabled) wanted.push(STATUS.DISABLED);
  for (const t of canvas.scene?.tokens ?? []) {
    if (wanted.includes(t.getFlag(MODULE_ID, 'state')?.status)) add(t);
  }
  return [...seen.values()];
}

/** Any encounter, not only the one being viewed: a GM can have several going. */
function inRunningEncounter(tokenDoc) {
  return game.combats.some((c) => c.started && c.combatants.some((x) => x.token === tokenDoc));
}

/** Whether disable options' minimum proficiency ranks are enforced (world setting, default on). */
export function enforceRanks() {
  return game.settings.get(MODULE_ID, 'enforceProficiency') !== false;
}

/** The rolling actor's rank in the checked statistic, or null when unknown or not enforced. */
export function rankFromMessage(message, statistic) {
  if (!statistic || !enforceRanks()) return null;
  const rank = message.actor?.getStatistic?.(statistic)?.rank;
  return Number.isInteger(rank) ? rank : null;
}

// "resets after 1 minute" and "resets automatically after 1 minute" both leave time to be asked in.
const RESETS_ITSELF = /\bresets? (?:immediately|automatically)\b(?! after)/i;

/** Whether the hazard's own text says it is ready to go off again at once. */
export const resetsItself = (resetText) => RESETS_ITSELF.test(resetText ?? '');

/** Someone really rolled this, with a character that is theirs to roll. */
export function isOwnCheck(message) {
  return (
    !!message.isCheckRoll &&
    (!!message.author?.isGM || !!message.actor?.testUserPermission(message.author, 'OWNER'))
  );
}

export class HazardRunner {
  constructor({ getCandidates, resolveToken, store, ui, isWriter, now }) {
    this.getCandidates = getCandidates;
    this.resolveToken = resolveToken;
    this.store = store;
    this.ui = ui;
    this.isWriter = isWriter;
    this.now = now;
  }

  #queues = new Map();

  #enqueue(tokenDoc, fn) {
    const id = tokenDoc.id;
    const prev = this.#queues.get(id) ?? Promise.resolve();
    const run = prev.catch(() => {}).then(fn);
    const tail = run.catch(() => {});
    this.#queues.set(id, tail);
    tail.then(() => {
      if (this.#queues.get(id) === tail) this.#queues.delete(id);
    });
    return run;
  }

  /**
   * Save a change, with the status the encounter asks for. A part put back by Restore, Undo or a
   * reroll makes a disabled hazard Active, and Undo can bring back a status from before the
   * encounter began or ended.
   */
  async #save(tokenDoc, before, next) {
    let state = next;
    if (inRunningEncounter(tokenDoc)) state = Engine.activate(next);
    // One already Active outside an encounter was started through the API: it stays so.
    else if (before.status !== STATUS.ACTIVE) state = Engine.standDown(next);
    await this.store.setState(tokenDoc, state);
  }

  /** The plan's disable option a match points at, or null when the hazard has no such part or option. */
  findDisable({ tokenId, sceneId, instanceKey, disableId }) {
    const actor = this.resolveToken(tokenId, sceneId)?.actor;
    if (actor?.type !== 'hazard') return null;
    const [componentId, index] = instanceKey.split(':');
    const comp = this.store.getOrDraftPlan(actor).plan.components.find((c) => c.id === componentId);
    if (!comp || !(Number(index) < comp.count)) return null;
    return comp.disables.find((d) => d.id === disableId) ?? null;
  }

  /**
   * The part an untagged reroll's first roll was applied to: the last result by the same roller for
   * an option the check fits. That part may be disabled now, so it is not among the open ones.
   */
  #rerolled(message, check) {
    const actorUuid = message.speaker?.actor ?? null;
    let found = null;
    for (const { tokenId, sceneId, plan, state } of this.getCandidates({ withDisabled: true })) {
      const entry = state.history?.findLast((h) => {
        if (h.kind !== 'result' || h.actorUuid !== actorUuid) return false;
        const disable = plan.components
          .find((c) => c.id === h.instanceKey.split(':')[0])
          ?.disables.find((d) => d.id === h.disableId);
        return !!disable && fitsDisable(check, disable);
      });
      if (entry && (!found || entry.at >= found.entry.at)) found = { tokenId, sceneId, entry };
    }
    if (!found) return null;
    const { tokenId, sceneId = null, entry } = found;
    return { tokenId, sceneId, instanceKey: entry.instanceKey, disableId: entry.disableId };
  }

  /**
   * Which disable options a chat message is a check for. A message's flags are written by whoever
   * posts it, so the tag only says which option was meant: the message must still be a roll of what
   * that option asks for ('refused' when it isn't, 'missing' when the hazard is gone).
   */
  matchMessage(message) {
    const none = { kind: 'none', matches: [] };
    const context = message.flags?.sf2e?.context;
    if (!context || !CHECK_TYPES.has(context.type) || !isOwnCheck(message)) return none;
    const check = extractCheck(context);
    const tag = parseTag(check.options);
    if (!tag) {
      const again = context.isReroll ? this.#rerolled(message, check) : null;
      return again ? { kind: 'unique', matches: [again] } : matchCheck(check, this.getCandidates());
    }
    if (!this.resolveToken(tag.tokenId, tag.sceneId)) return { kind: 'missing', matches: [tag] };
    // Not looked up among the candidates: a tracker posted outside combat is for an armed hazard.
    const disable = this.findDisable(tag);
    return { kind: disable && fitsDisable(check, disable) ? 'tagged' : 'refused', matches: [tag] };
  }

  async handleCheckMessage(message) {
    try {
      return await this.#handleCheckMessage(message);
    } catch (err) {
      console.error(`${MODULE_ID} |`, err);
      return { kind: 'error', applied: false };
    }
  }

  async #handleCheckMessage(message) {
    const skipped = { kind: 'skipped', applied: false };
    if (!this.isWriter()) return skipped;
    if (message.flags?.[MODULE_ID]?.applied) return skipped;
    const context = message.flags?.sf2e?.context;
    if (!context || !CHECK_TYPES.has(context.type)) return skipped;
    // Taken as written, not recomputed from the roll: a player who could edit the outcome from the
    // console could edit the roll, its DC and its adjustments in the same message.
    const degree = OUTCOME_TO_DEGREE[context.outcome];
    if (degree === undefined) return skipped;

    const result = this.matchMessage(message);
    if (result.kind === 'refused') {
      this.#warnRefused(message, result.matches[0]);
      return { kind: 'refused', applied: false };
    }
    if (result.kind === 'missing') {
      this.ui.warn?.(
        game.i18n.format('SF2E_HAZARDER.Match.Missing', { actor: message.actor?.name ?? '?' }),
      );
      return { kind: 'missing', applied: false };
    }
    if (result.kind === 'ambiguous') {
      await message.setFlag(MODULE_ID, 'candidates', result.matches);
      return { kind: 'ambiguous', applied: false };
    }
    if (result.kind === 'none') return { kind: 'none', applied: false };
    const [m] = result.matches;
    const tokenDoc = this.resolveToken(m.tokenId, m.sceneId);
    if (!tokenDoc) return { kind: result.kind, applied: false };
    const events = await this.apply(tokenDoc, {
      instanceKey: m.instanceKey,
      disableId: m.disableId,
      degree,
      actorUuid: message.speaker?.actor ?? null,
      tokenId: message.speaker?.token ?? null,
      messageId: message.id,
      userId: message.author?.id ?? null,
      isReroll: !!context.isReroll,
      rank: rankFromMessage(message, extractCheck(context).statistic),
      actorName: message.actor?.name ?? null,
    });
    if (events.every((e) => e.type === 'ignored')) return { kind: result.kind, applied: false };
    await this.markApplied(message);
    return { kind: result.kind, applied: true };
  }

  /** Mark a check message as counted. */
  async markApplied(message) {
    // A reroll deletes the message it replaces, which may happen while its result is being saved.
    if (game.messages.has(message.id)) await message.setFlag(MODULE_ID, 'applied', true);
  }

  async apply(tokenDoc, r) {
    const { events, plan } = await this.#enqueue(tokenDoc, async () => {
      const { plan } = this.store.getOrDraftPlan(tokenDoc.actor);
      const state = this.store.getOrCreateState(tokenDoc, plan);
      if (
        r.messageId &&
        !r.isReroll &&
        state.history?.some((h) => h.kind === 'result' && h.messageId === r.messageId)
      ) {
        return {
          events: [{ type: 'ignored', reason: 'duplicate-message', instanceKey: r.instanceKey }],
          plan,
        };
      }
      const { state: next, events } = Engine.applyResult(state, plan, { ...r, at: this.now() });
      if (events.every((e) => e.type === 'ignored')) {
        this.#warnRank(events, plan, r);
        this.#warnDisabled(events, tokenDoc, r);
        return { events, plan };
      }
      await this.#save(tokenDoc, state, next);
      await this.#afterEvents(tokenDoc, events);
      // A roll just pushed the tracker up the log: bring it back down with the new progress.
      await this.ui.upsertTracker(tokenDoc, { bump: true });
      return { events, plan };
    });
    if (events.some((e) => e.type === 'hazardTriggered')) this.#promptTriggered(tokenDoc, plan, r);
    return events;
  }

  /** Whether that message's critical failure still counts, on a hazard that can still go off. */
  #triggerStands(tokenDoc, messageId) {
    const state = this.store.getState(tokenDoc);
    if (!state || state.status === STATUS.DISABLED) return false;
    // A reroll or an undo takes the entry of the roll it replaces out of the history.
    return (
      !messageId || state.history.some((h) => h.kind === 'result' && h.messageId === messageId)
    );
  }

  // Not awaited: the prompt must not hold up the roll that caused it.
  #promptTriggered(tokenDoc, plan, r) {
    const again = !!this.store.getState(tokenDoc)?.triggerPosted && !resetsItself(plan.resetText);
    const stands = () => this.#triggerStands(tokenDoc, r.messageId);
    Promise.resolve()
      .then(() => this.ui.showTriggered(tokenDoc, plan, { stands, again, by: r.tokenId }))
      .then((posted) => posted && this.#markTriggerPosted(tokenDoc))
      .catch((err) => console.error(`${MODULE_ID} |`, err));
  }

  #markTriggerPosted(tokenDoc) {
    return this.#enqueue(tokenDoc, async () => {
      const { plan } = this.store.getOrDraftPlan(tokenDoc.actor);
      const state = this.store.getOrCreateState(tokenDoc, plan);
      await this.store.setState(tokenDoc, { ...state, triggerPosted: true });
    });
  }

  /**
   * A hazard entering an encounter has just been triggered: offer the reaction that goes with it,
   * once per arming (a reset re-arms it). World setting: ask, always post, or never. A hidden
   * hazard's is always asked about: posting it tells the players the hazard is there.
   */
  async offerTriggerReaction(tokenDoc) {
    if (!this.isWriter()) return false;
    const mode = game.settings.get(MODULE_ID, 'triggerReaction') ?? 'ask';
    if (mode === 'never') return false;
    const { plan } = this.store.getOrDraftPlan(tokenDoc.actor);
    if (!plan.reactionItemId) return false;
    const state = this.store.getOrCreateState(tokenDoc, plan);
    if (state.triggerPosted || state.status === STATUS.DISABLED) return false;
    const ask = mode !== 'always' || !!this.ui.isHidden?.(tokenDoc);
    const posted = await this.ui.offerTriggerReaction(tokenDoc, plan, { ask });
    if (posted) await this.#markTriggerPosted(tokenDoc);
    return !!posted;
  }

  #warnRefused(message, { tokenId, sceneId }) {
    this.ui.warn?.(
      game.i18n.format('SF2E_HAZARDER.Match.Refused', {
        actor: message.actor?.name ?? '?',
        hazard: this.resolveToken(tokenId, sceneId)?.name ?? '?',
      }),
    );
  }

  #warnDisabled(events, tokenDoc, r) {
    if (!events.some((e) => e.reason === 'instance-disabled')) return;
    this.ui.warn?.(
      game.i18n.format('SF2E_HAZARDER.Match.AlreadyDisabled', {
        actor: r.actorName ?? '?',
        hazard: tokenDoc.name,
      }),
    );
  }

  #warnRank(events, plan, r) {
    const e = events.find((ev) => ev.reason === 'rank-too-low');
    if (!e) return;
    const disable = plan.components
      .find((c) => c.id === e.instanceKey.split(':')[0])
      ?.disables.find((d) => d.id === e.disableId);
    this.ui.warn?.(
      game.i18n.format('SF2E_HAZARDER.Tracker.RankTooLowRolled', {
        actor: r.actorName ?? '?',
        rank: game.i18n.localize(`SF2E_HAZARDER.Rank.${RANKS[e.minRank]}`),
        skill: disable ? skillLabel(disable.skill) : '',
      }),
    );
  }

  async #afterEvents(tokenDoc, events) {
    for (const e of events) {
      if (e.type !== 'hazardDisabled') continue;
      this.ui.notify(game.i18n.format('SF2E_HAZARDER.Disabled', { name: tokenDoc.name }));
      if (game.settings.get(MODULE_ID, 'removeDisabledFromCombat')) {
        // Every encounter it is in: the GM may be looking at another one.
        for (const combat of game.combats) {
          const ids = combat.combatants.filter((c) => c.token === tokenDoc).map((c) => c.id);
          if (ids.length) await combat.deleteEmbeddedDocuments('Combatant', ids);
        }
      }
    }
  }

  async startHazard(tokenDoc) {
    const state = await this.#enqueue(tokenDoc, async () => {
      const { plan } = this.store.getOrDraftPlan(tokenDoc.actor);
      const next = Engine.activate(this.store.getOrCreateState(tokenDoc, plan));
      await this.store.setState(tokenDoc, next);
      await this.ui.upsertTracker(tokenDoc);
      return next;
    });
    this.#lookAtHp(tokenDoc);
    return state;
  }

  /**
   * Bring the state and the tracker up to date with the plan. A hazard is Active only while its
   * encounter runs, so outside one this leaves the status alone.
   */
  async resume(tokenDoc) {
    await this.#enqueue(tokenDoc, async () => {
      const { plan } = this.store.getOrDraftPlan(tokenDoc.actor);
      const state = this.store.getOrCreateState(tokenDoc, plan);
      await this.store.setState(
        tokenDoc,
        inRunningEncounter(tokenDoc) ? Engine.activate(state) : state,
      );
      await this.ui.upsertTracker(tokenDoc);
    });
    this.#lookAtHp(tokenDoc);
  }

  /**
   * The hazard's encounter ended, or it left it. Progress stays. Armed and not Triggered, because
   * any roll of the right skill and DC on the scene counts for a triggered hazard.
   */
  async leaveEncounter(tokenDoc) {
    return this.#enqueue(tokenDoc, async () => {
      const state = this.store.getState(tokenDoc);
      if (!state || inRunningEncounter(tokenDoc)) return;
      const next = Engine.standDown(state);
      if (next === state) return;
      await this.store.setState(tokenDoc, next);
      await this.ui.refreshTracker?.(tokenDoc);
    });
  }

  /** The hazard's turn is over: forget the successes that only lasted until now. */
  async endTurn(tokenDoc) {
    return this.#enqueue(tokenDoc, async () => {
      const { plan } = this.store.getOrDraftPlan(tokenDoc.actor);
      const state = this.store.getOrCreateState(tokenDoc, plan);
      const next = Engine.endTurn(state, plan);
      if (next === state) return;
      await this.store.setState(tokenDoc, next);
      await this.ui.refreshTracker?.(tokenDoc);
    });
  }

  async undo(tokenDoc) {
    return this.#enqueue(tokenDoc, async () => {
      const { plan } = this.store.getOrDraftPlan(tokenDoc.actor);
      const state = this.store.getOrCreateState(tokenDoc, plan);
      const next = Engine.undo(state, plan);
      // The same state back means the history is empty.
      if (next === state) {
        this.ui.notify(
          game.i18n.format('SF2E_HAZARDER.Tracker.NothingToUndo', { name: tokenDoc.name }),
        );
        return;
      }
      await this.#save(tokenDoc, state, next);
      await this.ui.upsertTracker(tokenDoc);
    });
  }

  async reset(tokenDoc) {
    return this.#enqueue(tokenDoc, async () => {
      const { plan } = this.store.getOrDraftPlan(tokenDoc.actor);
      const next = Engine.reset(this.store.getOrCreateState(tokenDoc, plan), plan);
      // Still in the fight: Armed, its tracker would no longer be brought down the log.
      await this.store.setState(
        tokenDoc,
        inRunningEncounter(tokenDoc) ? Engine.activate(next) : next,
      );
      await this.ui.upsertTracker(tokenDoc);
    });
  }

  /** GM marks one part destroyed or disabled outright (or puts it back). */
  async toggleDisabled(tokenDoc, instanceKey) {
    await this.#markPart(tokenDoc, instanceKey);
  }

  /**
   * Set a part's disabled mark, or turn it over when `disabled` is not given. Resolves to whether
   * the hazard has that part.
   */
  async #markPart(tokenDoc, instanceKey, disabled) {
    return this.#enqueue(tokenDoc, async () => {
      const { plan } = this.store.getOrDraftPlan(tokenDoc.actor);
      const state = this.store.getOrCreateState(tokenDoc, plan);
      const inst = state.instances.find(
        (i) => Engine.instanceKey(i.componentId, i.index) === instanceKey,
      );
      if (!inst) return false;
      if (inst.disabled === disabled) return true;
      const { state: next, events } = Engine.override(state, plan, {
        instanceKey,
        disabled: !inst.disabled,
      });
      await this.#save(tokenDoc, state, next);
      await this.#afterEvents(tokenDoc, events);
      await this.ui.upsertTracker(tokenDoc);
      return true;
    });
  }

  /**
   * One part was broken or destroyed. When the actor's hit points are one part's, they go back to
   * full: the next part is whole. Kept on the actor and not per part, which would take a stored
   * shape and an interface of its own for the few hazards that need it.
   */
  async #disablePart(tokenDoc, instanceKey) {
    if (!(await this.#markPart(tokenDoc, instanceKey, true))) return;
    const { hp } = tokenDoc.actor.system.attributes;
    if (!hpIsPerPart(hp) || this.store.getState(tokenDoc)?.status === STATUS.DISABLED) return;
    await tokenDoc.actor.update({ 'system.attributes.hp.value': hp.max });
  }

  /** The parts not disabled yet, as the hit point question lists them. */
  #openParts(tokenDoc) {
    const { plan } = this.store.getOrDraftPlan(tokenDoc.actor);
    return Engine.ownParts(this.store.getOrCreateState(tokenDoc, plan), plan)
      .filter((i) => !i.disabled)
      .map((i) => ({
        key: Engine.instanceKey(i.componentId, i.index),
        label: partLabel(
          plan.components.find((c) => c.id === i.componentId),
          i.index,
        ),
      }));
  }

  /** Every part at once: the hazard as a whole was broken or destroyed. */
  async disableAll(tokenDoc) {
    return this.#enqueue(tokenDoc, async () => {
      const { plan } = this.store.getOrDraftPlan(tokenDoc.actor);
      const before = this.store.getOrCreateState(tokenDoc, plan);
      const { state, events } = Engine.disableAll(before, plan);
      if (state === before) return;
      await this.store.setState(tokenDoc, state);
      await this.#afterEvents(tokenDoc, events);
      await this.ui.upsertTracker(tokenDoc);
    });
  }

  /**
   * Outside an encounter: put the disable tracker in chat without setting the hazard off. It stays
   * armed; a critical failure on a check still triggers it.
   */
  async showTracker(tokenDoc) {
    await this.#enqueue(tokenDoc, async () => {
      const { plan } = this.store.getOrDraftPlan(tokenDoc.actor);
      await this.store.setState(tokenDoc, this.store.getOrCreateState(tokenDoc, plan));
      // Asked for by hand: one already in chat is brought down to where the GM is looking.
      await this.ui.upsertTracker(tokenDoc, { bump: true });
    });
    this.#lookAtHp(tokenDoc);
  }

  /**
   * The hazard was revealed or hidden: bring the tracker it has, if any, down to where the players
   * look, for whoever may read it now.
   */
  async showAgain(tokenDoc) {
    return this.#enqueue(tokenDoc, async () => {
      // Looked up in the queue: a token and its combatant revealed together come here twice, and
      // the second time the first may be halfway through replacing the message.
      if (!game.messages.has(this.store.getTrackerMessageId(tokenDoc) ?? '')) return;
      await this.ui.upsertTracker(tokenDoc, { bump: true });
    });
  }

  /**
   * The GM sets the hazard off by hand (someone walked into it): it becomes triggered and its
   * reaction is posted, with whatever that reaction needs. A simple hazard is nothing more. One
   * that is disabled, or already went off and was not reset, asks first: whether it goes off again
   * is the GM's to say, so it is never refused. `itemId` is the reaction to post in place of the
   * plan's.
   */
  async trigger(tokenDoc, { itemId } = {}) {
    if (!this.isWriter()) return false;
    const reactionOf = (plan) => (itemId === undefined ? plan.reactionItemId : itemId);
    const why = this.#whyAsk(tokenDoc, reactionOf);
    // Not in the queue: an open question must not hold back the checks that come in meanwhile.
    if (why) {
      const { resetText } = this.store.getOrDraftPlan(tokenDoc.actor).plan;
      if (!(await this.ui.confirmAnyway(tokenDoc, why, resetText))) return false;
    }
    const { plan } = await this.#enqueue(tokenDoc, async () => {
      const { plan } = this.store.getOrDraftPlan(tokenDoc.actor);
      const state = this.store.getOrCreateState(tokenDoc, plan);
      const armed = state.status === STATUS.ARMED || state.status === STATUS.RESET;
      await this.store.setState(tokenDoc, {
        ...state,
        status: armed ? STATUS.TRIGGERED : state.status,
        // Now, not once the reaction is resolved: its Strike dialog can stay open for a while, and
        // a second click meanwhile has to be asked about too.
        triggerPosted: state.triggerPosted || !!reactionOf(plan),
      });
      await this.ui.refreshTracker?.(tokenDoc);
      return { plan: { ...plan, reactionItemId: reactionOf(plan) } };
    });
    if (!plan.reactionItemId) {
      this.ui.warn?.(game.i18n.format('SF2E_HAZARDER.Hud.NoReaction', { name: tokenDoc.name }));
      return false;
    }
    return !!(await this.ui.offerTriggerReaction(tokenDoc, plan, { ask: false }));
  }

  /** What the GM has to confirm before the hazard is set off by hand, or null when nothing. */
  #whyAsk(tokenDoc, reactionOf) {
    const { plan } = this.store.getOrDraftPlan(tokenDoc.actor);
    if (!reactionOf(plan)) return null;
    const state = this.store.getOrCreateState(tokenDoc, plan);
    if (state.status === STATUS.DISABLED) return 'Disabled';
    return state.triggerPosted && !resetsItself(plan.resetText) ? 'Again' : null;
  }

  // The hit point question being asked for each hazard, by token id.
  #hpChecks = new Map();

  /**
   * The hazard took damage or was repaired: refresh its tracker's hit points, and when damage
   * takes it to its Broken Threshold or to 0, ask the GM whether that disables it. `before` is the
   * hit points it had, given only for damage: an armed hazard may go off because of it, which is
   * asked last. Resolves to whether it was.
   */
  async handleHpChange(tokenDoc, { before = null } = {}) {
    if (!this.isWriter() || !tokenDoc?.actor) return false;
    const hit = before != null && (await this.#noteHit(tokenDoc, before));
    if (!this.store.getState(tokenDoc)) return false;
    // Always: the hit points on the tracker are never older than the actor's.
    await this.ui.refreshTracker?.(tokenDoc);
    await this.#askAboutHp(tokenDoc);
    if (hit) await this.#askAboutHit(tokenDoc);
    return hit;
  }

  /**
   * Whether the hazard is still waiting to go off. A complex one in a running encounter is not: it
   * is already acting.
   */
  #isArmed(tokenDoc, plan, state) {
    if (state.status === STATUS.DISABLED) return false;
    if (state.status === STATUS.ACTIVE && tokenDoc.actor.isComplex) return false;
    const wentOff = state.status === STATUS.TRIGGERED || state.triggerPosted;
    return !wentOff || resetsItself(plan.resetText);
  }

  /**
   * The first damage since the hazard was armed, unless it destroyed it: saved before anything is
   * asked, so that a reload does not lose the question. A hazard nobody has tracked yet is armed
   * too, and is tracked from here on. Resolves to whether there is something to ask.
   */
  async #noteHit(tokenDoc, before) {
    if (game.settings.get(MODULE_ID, 'askOnDamage') === false) return false;
    return this.#enqueue(tokenDoc, async () => {
      const { plan } = this.store.getOrDraftPlan(tokenDoc.actor);
      const state = this.store.getOrCreateState(tokenDoc, plan);
      const { hp } = tokenDoc.actor.system.attributes;
      const stage = hpStage(hp);
      const others =
        hpIsPerPart(hp) && Engine.ownParts(state, plan).filter((i) => !i.disabled).length > 1;
      if (state.hit || (stage === 'destroyed' && !others)) return false;
      if (!this.#isArmed(tokenDoc, plan, state)) return false;
      const crossed = stageWorsened(hpStage({ ...hp, value: before }), stage);
      await this.store.setState(tokenDoc, { ...state, hit: crossed ? stage : 'ok' });
      return true;
    });
  }

  /**
   * Ask whether the damage noted by `#noteHit` sets the hazard off, after what the hit points
   * themselves ask: a hazard that this disabled, or that is at 0, does not go off.
   */
  async #askAboutHit(tokenDoc) {
    await this.#hpChecks.get(tokenDoc.id);
    const { plan } = this.store.getOrDraftPlan(tokenDoc.actor);
    const state = this.store.getOrCreateState(tokenDoc, plan);
    if (!state.hit || state.hit === 'asked') return;
    const { hp } = tokenDoc.actor.system.attributes;
    if (hpStage(hp) === 'destroyed' || !this.#isArmed(tokenDoc, plan, state)) {
      await this.#markHit(tokenDoc, null);
      return;
    }
    const answer = await this.ui.confirmHitTrigger(tokenDoc, plan, {
      stage: state.hit,
      ofPart: hpIsPerPart(hp) && Engine.ownParts(state, plan).length > 1,
      hidden: !!this.ui.isHidden?.(tokenDoc),
    });
    // One that resets itself is armed again as soon as it has gone off.
    await this.#markHit(tokenDoc, answer && resetsItself(plan.resetText) ? null : 'asked');
    if (answer) await this.trigger(tokenDoc, { itemId: answer.itemId });
  }

  #markHit(tokenDoc, hit) {
    return this.#enqueue(tokenDoc, async () => {
      const state = this.store.getState(tokenDoc);
      // Gone when the hazard was reset while the question was open: it is armed again.
      if (state?.hit) await this.store.setState(tokenDoc, { ...state, hit });
    });
  }

  /** The questions about damage that a reload closed before they were answered. */
  async askPending() {
    if (!this.isWriter()) return;
    for (const scene of game.scenes) {
      for (const tokenDoc of scene.tokens) {
        const hit = tokenDoc.getFlag(MODULE_ID, 'state')?.hit;
        if (!hit || hit === 'asked' || tokenDoc.actor?.type !== 'hazard') continue;
        await this.#askAboutHit(tokenDoc);
      }
    }
  }

  /**
   * Damage from before the hazard was tracked was not asked about: look now that it is. Not
   * awaited, as the question must not hold up the start of the encounter.
   */
  #lookAtHp(tokenDoc) {
    this.#askAboutHp(tokenDoc).catch((err) => console.error(`${MODULE_ID} |`, err));
  }

  /** Ask about each line the hit points crossed since the last look, which the token remembers. */
  async #askAboutHp(tokenDoc) {
    // A question is open for this hazard: it looks at the hit points again once answered.
    if (this.#hpChecks.has(tokenDoc.id)) return;
    const check = this.#checkHp(tokenDoc).finally(() => this.#hpChecks.delete(tokenDoc.id));
    this.#hpChecks.set(tokenDoc.id, check);
    await check;
  }

  async #checkHp(tokenDoc) {
    // Ends because each pass either finds the flag equal to the stage or makes it equal.
    for (;;) {
      const next = hpStage(tokenDoc.actor.system?.attributes?.hp);
      const prev = tokenDoc.getFlag(MODULE_ID, 'hpStage') ?? 'ok';
      if (next === prev) break;
      await tokenDoc.setFlag(MODULE_ID, 'hpStage', next);
      const disabled = this.store.getState(tokenDoc)?.status === STATUS.DISABLED;
      if (!stageWorsened(prev, next) || disabled) continue;
      const parts = this.#openParts(tokenDoc);
      const answer = await this.ui.confirmHpDisable(tokenDoc, next, parts);
      if (answer === 'all') await this.disableAll(tokenDoc);
      else if (answer) await this.#disablePart(tokenDoc, answer);
    }
  }

  async overridePip(tokenDoc, instanceKey, disableId) {
    return this.#enqueue(tokenDoc, async () => {
      const { plan } = this.store.getOrDraftPlan(tokenDoc.actor);
      const state = this.store.getOrCreateState(tokenDoc, plan);
      const inst = state.instances.find(
        (i) => Engine.instanceKey(i.componentId, i.index) === instanceKey,
      );
      const comp = plan.components.find((c) => c.id === inst?.componentId);
      const disable = comp?.disables.find((d) => d.id === disableId);
      if (!inst || !disable) return;
      // Marked destroyed by hand: only Restore brings it back, not a click on a circle.
      if (inst.disabled && !Engine.meetsDisable(comp, inst.progress)) return;
      // Click fills the next pip; clicking a full row (or a full shared pool) empties this option.
      const have = inst.progress[disableId] ?? 0;
      const progress = have >= Engine.optionCap(comp, inst.progress, disableId) ? 0 : have + 1;
      const disabled = Engine.meetsDisable(comp, { ...inst.progress, [disableId]: progress });
      const { state: next, events } = Engine.override(state, plan, {
        instanceKey,
        disableId,
        progress,
        disabled,
      });
      await this.#save(tokenDoc, state, next);
      await this.#afterEvents(tokenDoc, events);
      await this.ui.upsertTracker(tokenDoc);
    });
  }
}
