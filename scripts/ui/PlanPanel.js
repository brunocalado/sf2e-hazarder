/*!
 * SF2e Hazarder
 * 2026 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */
import { MODULE_ID, TOOLKIT_ID } from '../constants.js';
import { baseActor, getOrDraftPlan, setPlan } from '../stores/hazardStore.js';
import { formToPlan, incompleteOptions, planToContext } from './planForm.js';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class PlanPanel extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: 'hazarder-plan-{id}',
    classes: [MODULE_ID, TOOLKIT_ID, 'sf-window', 'themed', 'theme-dark', 'hazarder-plan'],
    tag: 'form',
    window: { resizable: true },
    position: { width: 680, height: 'auto' },
    // Core would close the window even when the handler refuses to save, so the handler closes it.
    form: { handler: PlanPanel.#onSubmit, closeOnSubmit: false },
    actions: {
      addComponent: PlanPanel.#addComponent,
      addDisable: PlanPanel.#addDisable,
      removeComponent: PlanPanel.#removeComponent,
      removeDisable: PlanPanel.#removeDisable,
      openSheet: PlanPanel.#openSheet,
    },
  };

  static PARTS = { form: { template: `modules/${MODULE_ID}/templates/plan-panel.hbs` } };

  // Base actor uuid → its window on this client: a second one would save over the first. Filled
  // before the first render, so two clicks in a row find it (core lists a window once rendered).
  static #open = new Map();

  /** Edit a hazard's plan. Resolves with the saved plan, or null when the window closes unsaved. */
  static open(actor) {
    const key = baseActor(actor).uuid;
    const existing = PlanPanel.#open.get(key);
    if (existing) {
      if (existing.rendered) existing.bringToFront();
      return new Promise((resolve) => existing.resolvers.push(resolve));
    }
    return new Promise((resolve) => {
      const panel = new PlanPanel({ actor, resolve });
      PlanPanel.#open.set(key, panel);
      panel.render(true);
    });
  }

  constructor({ actor, resolve, ...options }) {
    super(options);
    this.actor = baseActor(actor);
    this.resolvers = [resolve];
    const { plan, warnings } = getOrDraftPlan(actor);
    this.plan = plan;
    this.warnings = warnings;
    this.saved = null;
  }

  get title() {
    return game.i18n.format('SF2E_HAZARDER.Plan.Title', { name: this.actor.name });
  }

  /** Visible title-bar button that opens the hazard's sheet. */
  async _renderFrame(options) {
    const frame = await super._renderFrame(options);
    const header = frame.querySelector('.window-header');
    const anchor =
      header?.querySelector('[data-action="toggleControls"]') ??
      header?.querySelector('[data-action="close"]');
    if (anchor) {
      const label = game.i18n.localize('SF2E_HAZARDER.Plan.OpenSheet');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'header-control icon fa-solid fa-circle-info';
      button.dataset.action = 'openSheet';
      button.dataset.tooltip = label;
      button.setAttribute('aria-label', label);
      anchor.before(button);
    }
    return frame;
  }

  static #openSheet() {
    this.actor.sheet.render(true);
  }

  async _prepareContext() {
    return planToContext(this.plan, this.warnings, this.actor);
  }

  /** Fold current field values into this.plan, keeping blank rows so freshly added rows survive. */
  #foldForm() {
    const data = foundry.utils.expandObject(
      new foundry.applications.ux.FormDataExtended(this.element).object,
    );
    this.plan = {
      ...formToPlan(data, this.plan, { keepBlank: true }),
      confirmed: this.plan.confirmed,
    };
  }

  static async #onSubmit(event, form, formData) {
    const data = foundry.utils.expandObject(formData.object);
    if (incompleteOptions(data).length) {
      ui.notifications.warn('SF2E_HAZARDER.Plan.SkillRequired', { localize: true });
      return;
    }
    const plan = formToPlan(data, this.plan);
    await setPlan(this.actor, plan);
    this.saved = plan;
    await this.close({ submitted: true });
  }

  static #addComponent() {
    this.#foldForm();
    this.plan.components.push({
      id: foundry.utils.randomID(),
      name: '',
      count: 1,
      actionsEach: 0,
      actionsPerSuccess: 0,
      disables: [],
      counteracts: [],
    });
    this.render();
  }

  static #addDisable(event, target) {
    this.#foldForm();
    const comp = this.plan.components[Number(target.dataset.component)];
    comp.disables.push({
      // Never a number one above the highest: that can be the id of an option just deleted, whose
      // successes are still stored under it.
      id: foundry.utils.randomID(),
      skill: '',
      dc: null,
      label: '',
      traits: [],
      successesNeeded: 1,
      group: null,
      minRank: null,
      effect: null,
    });
    this.render();
  }

  static #removeComponent(event, target) {
    if (this.plan.components.length <= 1) return;
    this.#foldForm();
    this.plan.components.splice(Number(target.dataset.component), 1);
    this.render();
  }

  static #removeDisable(event, target) {
    this.#foldForm();
    const comp = this.plan.components[Number(target.dataset.component)];
    comp?.disables.splice(Number(target.dataset.disable), 1);
    this.render();
  }

  _onClose(options) {
    super._onClose(options);
    PlanPanel.#open.delete(this.actor.uuid);
    for (const resolve of this.resolvers) resolve(this.saved);
  }
}
