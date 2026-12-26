/*!
 * SF2e Hazarder
 * 2026 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */
import { DIALOG_CLASSES, MODULE_ID } from '../constants.js';
import { stripHtml } from '../parser/inline.js';
import { pointAt } from './pointAt.js';
import { hpIsPerPart } from '../services/hpStage.js';
import { triggerText } from './routineParts.js';

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The hazard's other abilities that `item`'s text names ("…exposing the creature to the haunt's
 * burn knowledge effect"): the rules a reader needs next, which otherwise only show on the
 * hazard's own turn. Strikes are handled by `referencedStrikes`.
 */
export function referencedAbilities(actor, item) {
  const text = stripHtml(item?.system?.description?.value).toLowerCase();
  if (!text) return [];
  return [...(actor?.items ?? [])].filter((other) => {
    if (other.id === item.id || other.type !== 'action') return false;
    if (other.system?.actionType?.value === 'reaction') return false;
    const name = String(other.name ?? '')
      .trim()
      .toLowerCase();
    return name.length >= 4 && new RegExp(`\\b${escapeRegExp(name)}\\b`).test(text);
  });
}

const slugify = (s) =>
  String(s ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/**
 * What a Strike that hits brings with it: its attack effects ("Grab") and the abilities its text
 * names, as the hazard's own items.
 */
export function strikeFollowUps(actor, item) {
  const slugs = new Set(item?.system?.attackEffects?.value ?? []);
  const effects = [...(actor?.items ?? [])].filter(
    (other) =>
      other.id !== item?.id &&
      other.type === 'action' &&
      slugs.has(other.slug ?? slugify(other.name)),
  );
  const named = referencedAbilities(actor, item).filter((a) => !effects.includes(a));
  return [...effects, ...named];
}

/**
 * The Strikes `item`'s text calls for ("…making a spear Strike against the triggering creature").
 * A named Strike wins; "a Strike" with no name means the hazard's only one.
 */
export function referencedStrikes(actor, item) {
  const text = stripHtml(item?.system?.description?.value).toLowerCase();
  if (!text) return [];
  const strikes = [...(actor?.items ?? [])].filter((i) => i.type === 'melee');
  const named = strikes.filter((s) => {
    const name = String(s.name ?? '')
      .trim()
      .toLowerCase();
    return name.length >= 3 && new RegExp(`\\b${escapeRegExp(name)}\\b`).test(text);
  });
  if (named.length) return named;
  return strikes.length === 1 && /\bstrikes?\b/.test(text) ? strikes : [];
}

/** A GM-only card with attack and damage buttons, as on the hazard's turn card. */
async function postStrikeCard(tokenDoc, item, strikes) {
  const data = strikes
    .map((s) => {
      const strike = tokenDoc.actor?.system?.actions?.find((a) => a.item?.id === s.id);
      if (!strike) return null;
      return {
        id: s.id,
        name: s.name,
        variants: (strike.variants ?? []).map((v, index) => ({ index, label: v.label })),
        hasDamage: typeof strike.damage === 'function',
      };
    })
    .filter(Boolean);
  if (!data.length) return null;
  const content = await foundry.applications.handlebars.renderTemplate(
    `modules/${MODULE_ID}/templates/reaction-strikes.hbs`,
    {
      title: game.i18n.format('SF2E_HAZARDER.Trigger.Strikes', { reaction: item.name }),
      tokenUuid: tokenDoc.uuid,
      strikes: data,
    },
  );
  return ChatMessage.create({
    content,
    whisper: game.users.filter((u) => u.isGM).map((u) => u.id),
    speaker: ChatMessage.getSpeaker({ token: tokenDoc }),
    flags: { [MODULE_ID]: { kind: 'reaction-strikes' } },
  });
}

const NOT_TARGETS = new Set(['hazard', 'loot', 'party', 'vehicle']);

/**
 * Creature tokens the GM may aim a hazard's Strike at: `{ id, name }`, most likely first (`by`, the
 * token of whoever set the hazard off, then whoever the GM has targeted, then player characters,
 * then others in the fight). Empty when the hazard is not on the scene being viewed, where nothing
 * can be targeted.
 */
export function strikeTargetChoices(tokenDoc, { by = null } = {}) {
  const scene = globalThis.canvas?.scene;
  if (!scene || tokenDoc.parent?.id !== scene.id) return [];
  const targeted = new Set([...(game.user.targets ?? [])].map((t) => t.id));
  const fighting = new Set([...(game.combat?.combatants ?? [])].map((c) => c.tokenId));
  const rank = (t) => {
    // Before the GM's own target, which may be left over from an earlier Strike.
    if (t.id === by) return 0;
    if (targeted.has(t.id)) return 1;
    if (t.actor.type === 'character') return 2;
    return fighting.has(t.id) ? 3 : 4;
  };
  return [...scene.tokens]
    .filter((t) => t.id !== tokenDoc.id && t.actor && !NOT_TARGETS.has(t.actor.type))
    .map((t) => ({ id: t.id, name: t.name, rank: rank(t) }))
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name))
    .map(({ id, name }) => ({ id, name }));
}

// The target Hazarder set last. Still being targeted afterwards makes it a leftover, not a choice.
let aimedId = null;

/** Make `token` (a canvas token) the user's only target: the system reads a roll's target from there. */
export function aimAt(token) {
  for (const other of [...(game.user.targets ?? [])]) {
    if (other.id !== token.id) other.setTarget(false, { releaseOthers: false });
  }
  token.setTarget(true, { releaseOthers: true });
  aimedId = token.id;
}

/**
 * Before a hazard's Strike: who is it aimed at? A target the GM picked by hand stands. Otherwise
 * the GM picks one here; creatures in `attacked` (token ids, already attacked this turn) are
 * listed last and marked. Resolves to false when the GM backs out, true when the roll may go on.
 */
export async function aimStrike(tokenDoc, strikeName, { attacked = new Set() } = {}) {
  const current = [...(game.user.targets ?? [])];
  const byHand = current.length && !(current.length === 1 && current[0].id === aimedId);
  if (byHand) return true;
  const all = strikeTargetChoices(tokenDoc);
  if (!all.length) return true;
  const fresh = all.filter((t) => !attacked.has(t.id));
  // Start on someone new; if the last target is the only one left unattacked, on them.
  const leftover = fresh.filter((t) => t.id === aimedId && fresh.length > 1);
  const choices = [
    ...fresh.filter((t) => !leftover.includes(t)),
    ...leftover,
    ...all.filter((t) => attacked.has(t.id)),
  ];
  const esc = foundry.utils.escapeHTML;
  const mark = game.i18n.localize('SF2E_HAZARDER.Turn.AlreadyAttacked');
  const options = choices
    .map(
      (t) =>
        `<option value="${esc(t.id)}">${esc(t.name)}${attacked.has(t.id) ? ` — ${mark}` : ''}</option>`,
    )
    .join('');
  const picked = await foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.format('SF2E_HAZARDER.Turn.AimTitle', { strike: strikeName }) },
    classes: [...DIALOG_CLASSES],
    content: `<div class="form-group"><label class="sf-label">${game.i18n.localize('SF2E_HAZARDER.Trigger.Target')}</label><span class="sf-select"><select name="target" autofocus>${options}</select><i class="fa-solid fa-chevron-down" inert></i></span></div>`,
    rejectClose: false,
    buttons: [
      {
        action: 'roll',
        label: game.i18n.localize('SF2E_HAZARDER.Trigger.RollStrike'),
        icon: 'fa-solid fa-dice-d20',
        class: 'sf-btn is-primary',
        default: true,
        callback: (_event, button) => button.form.elements.target.value,
      },
      { action: 'cancel', label: game.i18n.localize('Cancel'), class: 'sf-btn' },
    ],
  });
  const token = picked && picked !== 'cancel' ? canvas.tokens?.get(picked) : null;
  if (!token) return false;
  aimAt(token);
  return true;
}

/**
 * "…makes a spear Strike against the triggering creature": the GM picks that creature and the
 * Strike is rolled against it. Resolves to false when there is nobody to pick or the GM defers.
 */
async function rollReactionStrike(tokenDoc, item, strikes, { by } = {}) {
  const usable = strikes
    .map((s) => ({
      id: s.id,
      name: s.name,
      strike: tokenDoc.actor?.system?.actions?.find((a) => a.item?.id === s.id),
    }))
    .filter((s) => s.strike);
  const targets = strikeTargetChoices(tokenDoc, { by });
  if (!usable.length || !targets.length) return false;

  const esc = foundry.utils.escapeHTML;
  const options = (list) =>
    list.map((o) => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('');
  const field = (key, name, list) =>
    `<div class="form-group"><label class="sf-label">${game.i18n.localize(key)}</label><span class="sf-select"><select name="${name}">${options(list)}</select><i class="fa-solid fa-chevron-down" inert></i></span></div>`;
  const names = { reaction: item.name, strike: usable.map((s) => s.name).join(' / ') };
  const picked = await foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.format('SF2E_HAZARDER.Trigger.StrikeTitle', names) },
    classes: [...DIALOG_CLASSES],
    content:
      `<p>${game.i18n.format('SF2E_HAZARDER.Trigger.StrikeBody', { strike: esc(names.strike) })}</p>` +
      (usable.length > 1 ? field('SF2E_HAZARDER.Trigger.StrikeChoice', 'strike', usable) : '') +
      field('SF2E_HAZARDER.Trigger.Target', 'target', targets),
    rejectClose: false,
    buttons: [
      {
        action: 'roll',
        label: game.i18n.localize('SF2E_HAZARDER.Trigger.RollStrike'),
        icon: 'fa-solid fa-dice-d20',
        class: 'sf-btn is-primary',
        default: true,
        callback: (_event, button) => ({
          target: button.form.elements.target.value,
          strike: button.form.elements.strike?.value ?? usable[0].id,
        }),
      },
      {
        action: 'later',
        label: game.i18n.localize('SF2E_HAZARDER.Trigger.LaterStrike'),
        class: 'sf-btn',
      },
    ],
  });
  const token = picked?.target ? canvas.tokens?.get(picked.target) : null;
  if (!token) return false;
  aimAt(token);
  const chosen = usable.find((s) => s.id === picked.strike) ?? usable[0];
  await chosen.strike.variants?.[0]?.roll({});
  return true;
}

/**
 * Posts a reaction, then what it needs to be resolved: each ability its text names, and the
 * Strike it calls for. The GM picks the Strike's target and it is rolled; if they defer, or the
 * target can't be picked here, a card with the Strike's buttons is posted to use later. `by` is the
 * token of whoever set the hazard off, when that is known.
 */
export async function postReaction(tokenDoc, item, { by } = {}) {
  const actor = tokenDoc.actor;
  await item.toMessage();
  for (const ability of referencedAbilities(actor, item)) await ability.toMessage();
  const strikes = referencedStrikes(actor, item);
  if (!strikes.length) return;
  if (!(await rollReactionStrike(tokenDoc, item, strikes, { by }))) {
    await postStrikeCard(tokenDoc, item, strikes);
  }
}

/**
 * The hazard should not go off as things stand: does the GM want its reaction posted anyway? `why`
 * is 'Stale' (the roll that triggered it no longer counts), 'Disabled' or 'Again' (it already went
 * off and was not reset). `resetText` is shown when given.
 */
export async function confirmAnyway(tokenDoc, why, resetText = '') {
  const { escapeHTML } = foundry.utils;
  const body = game.i18n.format(`SF2E_HAZARDER.Anyway.${why}Body`, {
    name: escapeHTML(tokenDoc.name),
  });
  return !!(await foundry.applications.api.DialogV2.confirm({
    window: { title: game.i18n.format('SF2E_HAZARDER.Anyway.Title', { name: tokenDoc.name }) },
    classes: [...DIALOG_CLASSES],
    content: `<p>${body}</p>${resetText ? `<p>${escapeHTML(resetText)}</p>` : ''}`,
    yes: {
      label: game.i18n.localize('SF2E_HAZARDER.Anyway.Post'),
      icon: '',
      class: 'sf-btn is-primary',
    },
    no: { label: game.i18n.localize('SF2E_HAZARDER.Dialog.NotNow'), icon: '', class: 'sf-btn' },
  }));
}

/**
 * After a critical failure. `stands` tells whether that roll still counts, and is asked once the GM
 * has answered: the roll can be rerolled or undone while the prompt is open. `again` says that the
 * reaction was already posted since the last reset, and `by` is the token of whoever rolled.
 * Resolves to whether it was posted now.
 */
export async function showTriggered(
  tokenDoc,
  plan,
  { stands = () => true, again = false, by = null } = {},
) {
  pointAt(tokenDoc);
  const name = tokenDoc.name;
  const item = plan.reactionItemId ? tokenDoc.actor?.items.get(plan.reactionItemId) : null;
  const { DialogV2 } = foundry.applications.api;
  const title = game.i18n.format('SF2E_HAZARDER.Triggered.Title', { name });
  if (!item) {
    // Nothing to post: inform the GM without offering a reaction.
    await DialogV2.prompt({
      window: { title },
      classes: [...DIALOG_CLASSES],
      content: `<p>${game.i18n.localize('SF2E_HAZARDER.Triggered.NoReaction')}</p>`,
      ok: { label: game.i18n.localize('SF2E_HAZARDER.Dialog.Close'), icon: '', class: 'sf-btn' },
    });
    return false;
  }
  const fire = await DialogV2.confirm({
    window: { title },
    classes: [...DIALOG_CLASSES],
    content:
      `<p>${game.i18n.localize('SF2E_HAZARDER.Triggered.Body')}</p>` +
      (again ? `<p>${game.i18n.localize('SF2E_HAZARDER.Triggered.Again')}</p>` : ''),
    yes: {
      label: game.i18n.localize('SF2E_HAZARDER.Triggered.Fire'),
      icon: '',
      class: 'sf-btn is-primary',
    },
    no: { label: game.i18n.localize('SF2E_HAZARDER.Dialog.NotNow'), icon: '', class: 'sf-btn' },
  });
  if (!fire) return false;
  if (!stands() && !(await confirmAnyway(tokenDoc, 'Stale'))) return false;
  await postReaction(tokenDoc, item, { by });
  return true;
}

/**
 * A hazard joined the encounter: triggering it is what started its part in the fight, so its
 * reaction comes first. Asks the GM unless `ask` is false. Resolves to whether it was posted.
 */
export async function offerTriggerReaction(tokenDoc, plan, { ask = true } = {}) {
  const item = plan.reactionItemId ? tokenDoc.actor?.items.get(plan.reactionItemId) : null;
  if (!item) return false;
  if (ask) {
    pointAt(tokenDoc);
    const data = {
      name: foundry.utils.escapeHTML(tokenDoc.name),
      reaction: foundry.utils.escapeHTML(item.name),
    };
    const fire = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.format('SF2E_HAZARDER.Trigger.Title', { name: tokenDoc.name }) },
      classes: [...DIALOG_CLASSES],
      content: `<p>${game.i18n.format('SF2E_HAZARDER.Trigger.Body', data)}</p>`,
      yes: {
        label: game.i18n.localize('SF2E_HAZARDER.Triggered.Fire'),
        icon: '',
        class: 'sf-btn is-primary',
      },
      no: { label: game.i18n.localize('SF2E_HAZARDER.Dialog.NotNow'), icon: '', class: 'sf-btn' },
    });
    if (!fire) return false;
  }
  await postReaction(tokenDoc, item);
  return true;
}

/** What can set the hazard off: `{ id, name, trigger }`, the plan's own reaction first. */
function triggerChoices(actor, plan) {
  const kind = (i) => i.system?.actionType?.value;
  return [...(actor?.items ?? [])]
    .filter((i) => i.type === 'action')
    .map((i) => ({ item: i, trigger: triggerText(i.system?.description?.value) }))
    .filter(
      ({ item, trigger }) =>
        item.id === plan.reactionItemId ||
        kind(item) === 'reaction' ||
        (kind(item) === 'free' && trigger),
    )
    .map(({ item, trigger }) => ({ id: item.id, name: item.name, trigger }))
    .sort((a, b) => (b.id === plan.reactionItemId) - (a.id === plan.reactionItemId));
}

/**
 * An armed hazard took damage: does that set it off? `stage` is the line that hit took the hit
 * points across ('broken' or 'destroyed', else 'ok'), `ofPart` whether they are one part's, and
 * `hidden` whether the players do not know of the hazard. Resolves to `{ itemId }`, the reaction to
 * post (null when it has none), or to null when the hazard stays armed.
 */
export async function confirmHitTrigger(
  tokenDoc,
  plan,
  { stage = 'ok', ofPart = false, hidden = false } = {},
) {
  pointAt(tokenDoc);
  const esc = foundry.utils.escapeHTML;
  const text = (key, data = {}) => game.i18n.format(`SF2E_HAZARDER.Hit.${key}`, data);
  const choices = triggerChoices(tokenDoc.actor, plan);
  const lines = [`<p>${text('Body', { name: esc(tokenDoc.name) })}</p>`];
  if (stage === 'destroyed') lines.push(`<p>${text('DestroyedPart')}</p>`);
  else if (stage === 'broken') lines.push(`<p>${text(ofPart ? 'BrokenPart' : 'Broken')}</p>`);
  if (choices.length > 1) {
    const options = choices.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`);
    lines.push(
      `<div class="form-group"><label class="sf-label">${text('Which')}</label><span class="sf-select"><select name="reaction">${options.join('')}</select><i class="fa-solid fa-chevron-down" inert></i></span></div>`,
    );
  }
  for (const { name, trigger } of choices) {
    const data = { reaction: esc(name), trigger: esc(trigger ?? '') };
    lines.push(`<p>${text(trigger ? 'Reaction' : 'ReactionOnly', data)}</p>`);
  }
  if (!choices.length) lines.push(`<p>${text('NoReaction')}</p>`);
  if (tokenDoc.actor?.isComplex) lines.push(`<p class="sf-hint">${text('Initiative')}</p>`);
  if (hidden && choices.length) lines.push(`<p class="sf-hint">${text('Hidden')}</p>`);
  const answer = await foundry.applications.api.DialogV2.confirm({
    window: { title: text('Title', { name: tokenDoc.name }) },
    classes: [...DIALOG_CLASSES],
    content: lines.join(''),
    yes: {
      label: text('Yes'),
      icon: '',
      class: 'sf-btn is-primary',
      callback: (_event, button) => ({
        itemId: button.form.elements.reaction?.value ?? choices[0]?.id ?? null,
      }),
    },
    no: { label: text('No'), icon: '', class: 'sf-btn' },
  });
  return answer || null;
}

/**
 * Which part the damage was to. It starts on a part when the hit points are one part's, and on the
 * whole hazard otherwise; either way the GM may pick any.
 */
function partField(parts, perPart) {
  const esc = foundry.utils.escapeHTML;
  const options = [
    { key: 'all', label: game.i18n.localize('SF2E_HAZARDER.Hp.Whole') },
    ...parts,
  ].map(
    ({ key, label }, i) =>
      `<option value="${esc(key)}"${i === (perPart ? 1 : 0) ? ' selected' : ''}>${esc(label)}</option>`,
  );
  const note = perPart
    ? `<p class="sf-hint">${game.i18n.localize('SF2E_HAZARDER.Hp.PartNote')}</p>`
    : '';
  return `<div class="form-group"><label class="sf-label">${game.i18n.localize('SF2E_HAZARDER.Hp.Which')}</label><span class="sf-select"><select name="part">${options.join('')}</select><i class="fa-solid fa-chevron-down" inert></i></span></div>${note}`;
}

/**
 * Damage took the hazard to its Broken Threshold or to 0 HP: does that disable it? With more than
 * one of its `parts` (`{ key, label }`) still open, it also asks which. Resolves to 'all', to the
 * key of a part, or to null when the hazard goes on as it was.
 */
export async function confirmHpDisable(tokenDoc, stage, parts = []) {
  pointAt(tokenDoc);
  const hp = tokenDoc.actor?.system?.attributes?.hp ?? {};
  const data = {
    name: foundry.utils.escapeHTML(tokenDoc.name),
    hp: hp.value ?? 0,
    threshold: hp.brokenThreshold ?? Math.floor((hp.max ?? 0) / 2),
  };
  const key = stage === 'destroyed' ? 'Destroyed' : 'Broken';
  const answer = await foundry.applications.api.DialogV2.confirm({
    window: { title: game.i18n.format(`SF2E_HAZARDER.Hp.${key}Title`, { name: tokenDoc.name }) },
    classes: [...DIALOG_CLASSES],
    content:
      `<p>${game.i18n.format(`SF2E_HAZARDER.Hp.${key}Body`, data)}</p>` +
      (parts.length > 1 ? partField(parts, hpIsPerPart(hp)) : ''),
    yes: {
      label: game.i18n.localize('SF2E_HAZARDER.Hp.Disable'),
      icon: '',
      class: 'sf-btn is-primary',
      callback: (_event, button) => button.form.elements.part?.value ?? 'all',
    },
    no: { label: game.i18n.localize('SF2E_HAZARDER.Hp.Leave'), icon: '', class: 'sf-btn' },
  });
  return answer || null;
}
