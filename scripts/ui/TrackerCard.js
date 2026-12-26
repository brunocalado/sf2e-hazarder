/*!
 * SF2e Hazarder
 * 2026 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */
import { MODULE_ID, RANKS } from '../constants.js';
import { enforceRanks } from '../services/HazardRunner.js';
import { buildTag } from '../services/RollMatcher.js';
import {
  getOrCreateState,
  getOrDraftPlan,
  getTrackerMessageId,
  setTrackerMessageId,
} from '../stores/hazardStore.js';
import { renderHazardInfo } from './HazardInfo.js';
import { buildTrackerView, skillLabel } from './trackerView.js';

const TEMPLATE = `modules/${MODULE_ID}/templates/tracker-card.hbs`;

/** Whether the GM is keeping this hazard from the players: its token, or its place in an encounter, is hidden. */
export function isHiddenHazard(tokenDoc) {
  return (
    !!tokenDoc.hidden ||
    game.combats.some((c) => c.combatants.some((x) => x.token === tokenDoc && x.hidden))
  );
}

/**
 * Who reads the hazard's tracker, as a message's `whisper`. A hidden hazard's is whispered to the GMs
 * rather than held back (they still need its progress and its buttons) or taken out on the player's
 * client (an empty message says that something is there).
 */
const audience = (tokenDoc) =>
  isHiddenHazard(tokenDoc) ? game.users.filter((u) => u.isGM).map((u) => u.id) : [];

export async function renderTrackerContent(tokenDoc) {
  const { plan } = getOrDraftPlan(tokenDoc.actor);
  const state = getOrCreateState(tokenDoc, plan);
  const view = buildTrackerView({ name: tokenDoc.name, plan, state, isGM: game.user.isGM });
  return foundry.applications.handlebars.renderTemplate(TEMPLATE, {
    ...view,
    tokenUuid: tokenDoc.uuid,
    // GM-only block (stripped for players on render), re-rendered when the hazard's HP changes.
    infoHtml: await renderHazardInfo(tokenDoc.actor, { liveHp: true }),
  });
}

/** Re-render the hazard's tracker if it has one in chat; never posts a new one. */
export async function refreshTracker(tokenDoc) {
  const existing = game.messages.get(getTrackerMessageId(tokenDoc) ?? '');
  if (!existing) return null;
  const content = await renderTrackerContent(tokenDoc);
  await existing.update({ content, whisper: audience(tokenDoc) });
  return existing;
}

/**
 * Whether a message was posted a moment ago. Core animates a new message's notification for 100 ms
 * and then looks its element up in the log: one deleted in between is an uncaught error in the
 * console. A tracker this new is still within sight, so it is updated where it is.
 */
export const justPosted = (message, now = Date.now()) => Math.abs(now - message.timestamp) < 1000;

/**
 * Show the hazard's current progress on its tracker, posting one if it has none. With `bump`, a
 * tracker that is no longer the last message is replaced by a fresh one at the bottom of the log
 * rather than updated where it sits, out of sight.
 */
export async function upsertTracker(tokenDoc, { bump = false } = {}) {
  const content = await renderTrackerContent(tokenDoc);
  const existing = game.messages.get(getTrackerMessageId(tokenDoc) ?? '');
  const buried =
    bump &&
    existing &&
    !justPosted(existing) &&
    game.messages.contents.at(-1)?.id !== existing.id;
  if (existing && !buried) {
    await existing.update({ content, whisper: audience(tokenDoc) });
    return existing;
  }
  if (buried) await existing.delete();
  const msg = await ChatMessage.create({
    content,
    whisper: audience(tokenDoc),
    speaker: ChatMessage.getSpeaker({ token: tokenDoc }),
    flags: { [MODULE_ID]: { kind: 'tracker', tokenUuid: tokenDoc.uuid } },
  });
  await setTrackerMessageId(tokenDoc, msg.id);
  return msg;
}

/**
 * Whether `actor` may attempt a disable option (`{ skill, minRank }`): it needs the statistic and,
 * while proficiency is enforced, the rank. `reason` is 'no-statistic' or 'rank-too-low'.
 */
export function disableEligibility(actor, option) {
  const statistic =
    typeof actor?.getStatistic === 'function' ? actor.getStatistic(option.skill) : null;
  if (!statistic) return { ok: false, reason: 'no-statistic', statistic: null, rank: null };
  const rank = Number.isInteger(statistic.rank) ? statistic.rank : null;
  if (enforceRanks() && option.minRank && rank != null && rank < option.minRank) {
    return { ok: false, reason: 'rank-too-low', statistic, rank };
  }
  return { ok: true, reason: null, statistic, rank };
}

// The checks being rolled on this client, dialog included. The system has no guard of its own, and
// with its roll dialog off a second click would be a second check.
const rolling = new Set();

/**
 * Rolls a disable option, tagged so the result is applied to that hazard. Rolls as `actor` when
 * given, else the controlled token's actor or the user's character. `rollParams` are passed on to
 * the system's statistic roll (e.g. `{ event }`, `{ skipDialog: true }`). Resolves to the roll, or null
 * when nothing was rolled.
 */
export async function rollDisable({ tokenUuid, instanceKey, disableId, actor, rollParams }) {
  const key = `${tokenUuid}|${instanceKey}|${disableId}`;
  if (rolling.has(key)) return null;
  rolling.add(key);
  try {
    const tokenDoc = await fromUuid(tokenUuid);
    if (!tokenDoc?.actor) {
      ui.notifications.warn(game.i18n.localize('SF2E_HAZARDER.Errors.TokenGone'));
      return null;
    }
    const { plan } = getOrDraftPlan(tokenDoc.actor);
    const [componentId, index] = instanceKey.split(':');
    const disable = plan.components
      .find((c) => c.id === componentId)
      ?.disables.find((d) => d.id === disableId);
    if (!disable) return null;
    // A GM often has the hazard itself selected: it is never the one rolling.
    const controlled = canvas.tokens?.controlled
      ?.map((t) => t.actor)
      .find((a) => a && a.type !== 'hazard' && typeof a.getStatistic === 'function');
    const roller = actor ?? controlled ?? game.user.character ?? null;
    if (!roller) {
      ui.notifications.warn(game.i18n.localize('SF2E_HAZARDER.Tracker.NoActor'));
      return null;
    }
    const { ok, reason, statistic } = disableEligibility(roller, disable);
    if (!ok) {
      ui.notifications.warn(
        reason === 'no-statistic'
          ? game.i18n.format('SF2E_HAZARDER.Tracker.NoStatistic', {
              actor: roller.name,
              skill: skillLabel(disable.skill),
            })
          : game.i18n.format('SF2E_HAZARDER.Tracker.RankTooLow', {
              actor: roller.name,
              rank: game.i18n.localize(`SF2E_HAZARDER.Rank.${RANKS[disable.minRank]}`),
              skill: skillLabel(disable.skill),
            }),
      );
      return null;
    }
    const tag = buildTag(tokenDoc.id, componentId, Number(index), disableId, tokenDoc.parent?.id);
    return (
      (await statistic.roll({ ...rollParams, ...buildDisableRollParams(disable, tag) })) ?? null
    );
  } finally {
    rolling.delete(key);
  }
}

/**
 * Mirrors the system's inline-check handler: every trait (including `action:<slug>`) becomes a roll
 * option, and only plain traits are passed as check traits. The DC goes without the option's label: the
 * chat card would show the label in place of "DC" ("magic conduit 25").
 */
export function buildDisableRollParams(disable, tag) {
  const traits = disable.traits ?? [];
  return {
    dc: disable.dc != null ? { value: disable.dc } : undefined,
    extraRollOptions: [...traits, tag],
    traits: traits.filter((t) => !t.includes(':')),
  };
}
