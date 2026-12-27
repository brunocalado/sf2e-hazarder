# SF2e Hazarder

A complex hazard in Starfinder 2e has a turn, a routine, a number of actions, and two or three ways to be disabled that may need several successes each. Someone at the table has to keep count of all of it, usually on paper.

SF2e Hazarder keeps count in Foundry VTT. It reads the hazard's routine and disable text, posts a card with the actions the hazard has left when its turn comes, and gives the players a card where they roll the disable checks. Each result is added to the right hazard, and the hazard stops acting when it is disabled.

![A laser turret's turn on a cargo deck, with its card in chat showing three actions left, its stats and its Strike buttons](docs/images/hazard-turn.webp)

[![Buy Me a Coffee](https://img.shields.io/badge/Buy_Me_a_Coffee-Donate-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/mestredigital) [![More Modules](https://img.shields.io/badge/Foundry%20VTT-More%20Modules-red?style=for-the-badge&logo=gamepad)](https://mestredigital.online/pages/projetos-en)

**[Read the user guide](docs/WIKI.md)**

## What it does

The module reads the hazard's routine and disable text and turns it into a plan: how many actions it has, what parts it is made of, which skills and DCs disable it, and how many successes each one needs. You are asked to review the plan only when something in the text was unclear, and you can edit it at any time.

On the hazard's turn, the GM gets a card with its routine, Strikes, abilities, saves and defenses, so the hazard's sheet can stay closed. Using an action spends it, and the buttons lock when there are none left. The hazard has fewer actions as its parts are disabled. A Strike asks for its target, and the card then shows the outcome and a button for the damage.

The players get a disable tracker, a public card in chat where they click a check and roll it. Successes are added up, a critical success counts as two, and a reroll replaces the result it rerolled. A matching check rolled elsewhere counts too, and the GM picks the hazard when more than one fits. Players see the successes they have earned, but not how many are needed. DCs are shown or hidden by the system's own metagame setting.

![The laser turret's disable tracker, with buttons to roll Computers, Crafting or Thievery against their DCs](docs/images/disable-tracker.webp)

Some hazards can only be held off for a round, or ended for one creature at a time. Those successes are shown on the tracker, but they do not disable the hazard.

The module also asks the GM about the moments that are easy to forget:

- whether to post the hazard's reaction, when it enters an encounter or when someone critically fails a disable check;
- whether an armed hazard goes off, the first time damage reaches it;
- whether the hazard is disabled, when damage breaks or destroys it.

What the routine does at the end of the hazard's turn is posted when the turn passes. A disabled hazard has its turn skipped, and it can also be removed from combat.

## Quick start

1. Add a complex hazard to an encounter. Review the plan if you are asked to.
2. Start the encounter. The disable tracker appears in chat for everyone.
3. Run the hazard's turn from the card you get, and let the players roll from the tracker on theirs.

To open the plan later, click **Hazard Plan** in the header of the hazard's sheet, or run `game.modules.get('sf2e-hazarder').api.openPlan(actor)`.

Outside combat, the token HUD of a hazard has two GM buttons. One triggers it and posts its reaction. The other posts its disable tracker while the hazard stays armed.

The [user guide](docs/WIKI.md) explains each card and button, every field of the plan, which rolls are counted, and what to do when something is not.

## Settings

| Setting                                                                                                           | Scope  | Default |
| ----------------------------------------------------------------------------------------------------------------- | ------ | ------- |
| Public hazard turn card: also post a short public card on the hazard's turn                                       | world  | off     |
| Skip disabled hazards: advance past a disabled hazard's turn                                                      | world  | on      |
| Remove disabled hazards from combat, once every part is disabled                                                  | world  | off     |
| Hazard's reaction when it enters an encounter: ask the GM, always post it, or never                               | world  | ask     |
| Ask when damage may set a hazard off: the first time an armed hazard takes damage                                 | world  | on      |
| Enforce proficiency requirements: an option marked "(master)" needs that rank                                     | world  | on      |
| Use end-of-turn abilities automatically: post what the routine does "at the end of its turn" when the turn passes | world  | on      |
| Debug logging                                                                                                     | client | off     |

## Installation

It needs Foundry VTT v14 (build 14.371 or later) and the Starfinder 2e system 1.7.2 or later. It also requires the [SF2e Toolkit](https://github.com/brunocalado/sf2e-toolkit) module, which holds the look shared by the SF2e modules. Use this manifest link:

```
https://github.com/brunocalado/sf2e-hazarder/releases/latest/download/module.json
```

## Coming from PF2e Hazarder

This is another module, and it starts empty. The plans and progress that PF2e Hazarder saved are still in your world, untouched, but SF2e Hazarder does not read them. Do not run both at once: each would track the same hazards and count every roll.

## Feedback

If you find a bug, or a hazard whose text is read wrongly, [open an issue](https://github.com/brunocalado/sf2e-hazarder/issues) with the name of the hazard. The [changelog](CHANGELOG.md) lists what changed in each version.

## API for other modules

`game.modules.get('sf2e-hazarder').api`:

- `hazards()`: the hazards being tracked (in combat, or active on the viewed scene). Each is `{ tokenUuid, tokenId, name, status, disabled, options }`, and each open disable option is `{ instanceKey, instanceLabel, disableId, skill, label, dc, minRank, traits, have, effect, successesLeft, pooledWith }`. `dc` is null for players when the system hides DCs. A hazard the GM has hidden is left out for players. `pooledWith` lists the other options whose successes count toward the same total. `effect` is `null` when successes count toward disabling the hazard, `'within-round'` when they are lost as its turn ends, and `'one-round'`, `'one-target'` or `'other'` when they never disable it, in which case `successesLeft` is null.
- `hazard(tokenDoc)`: the same for one token, or `null` if it isn't a tracked hazard.
- `canAttempt(actor, option)`: `{ ok, reason, rank }`; `reason` is `'no-statistic'` or `'rank-too-low'`.
- `rollDisable({ tokenUuid, instanceKey, disableId, actor, rollParams })`: rolls the option as `actor`; the result is applied to the hazard automatically. `rollParams` go to the system's roll (`{ event }`, `{ skipDialog: true }`).
- `openPlan(actor)`: opens the hazard's plan window.
- `startHazard(tokenDoc)`: starts tracking the hazard and posts its disable tracker. Only the active GM's client can do it. Any other gets a warning and `null`.

Hazard state lives on the token (`flags.sf2e-hazarder.state`): an `updateToken` hook with that flag changed means the answers above have changed.

## License and credits

SF2e Hazarder is a modified fork of [PF2e Hazarder](https://github.com/roi007leaf/pf2e-hazarder) by RoiLeaf, made in December 2026 from version 0.1.10. The original design and most of the code are RoiLeaf's work.

Both modules are licensed under the GNU General Public License version 3 (GPL-3.0). See [LICENSE](LICENSE). The ORC License and Paizo's Community Use Policy below cover only the Paizo material the module uses: the hazard rules it automates and the Paizo names and terms it mentions. They do not apply to the code.

The module ships no fonts, art or sounds. [docs/ASSETS.md](docs/ASSETS.md) says where what you see comes from.

The hazards themselves are read from the Starfinder 2e system installed in your world. The rules for running them come from the Starfinder books listed here and are used under the ORC License.

ORC Notice: This product is licensed under the ORC License located at the Library of Congress at TX 9-307-067 and available online at various locations including [paizo.com/orclicense](https://paizo.com/orclicense), [azoralaw.com/orclicense](https://azoralaw.com/orclicense), and others. All warranties are disclaimed as set forth therein.

*Starfinder GM Core* © 2025 Paizo Inc. Authors: Jessica Catalan, Thurston Hillman, Jenny Jarzabski, Mike Kimmel, and Dustin Knight.

*Starfinder Tech Core* © 2026 Paizo Inc. Authors: James Abendroth, Alexander Augunas, Kate Baker, James Beck, Vishesh Bhartiya, Harry Bigle, Joseph Blomquist, Tineke Bolleman, Jessica Catalan, Brite Cheney, John Curtin, Alison Cybe, Kim Frandsen, Sasha Laranoa Harving, Dustin Knight, Derry Luttrell, Mahpiya, Randal Meyer, Solomon St. John, Tony Saunders, Abbey Schnell, Sam W Tennyson, Aras Yazgan.

SF2e Hazarder uses trademarks and/or copyrights owned by Paizo Inc., used under Paizo's Community Use Policy ([paizo.com/licenses/communityuse](https://paizo.com/licenses/communityuse)). We are expressly prohibited from charging you to use or access this content. SF2e Hazarder is not published, endorsed, or specifically approved by Paizo. For more information about Paizo Inc. and Paizo products, visit [paizo.com](https://paizo.com).

To contact the author, open an issue at [github.com/brunocalado/sf2e-hazarder](https://github.com/brunocalado/sf2e-hazarder/issues).

## 🧰 My Starfinder 2e Modules

| Module | Description |
| :--- | :--- |
| 🧑‍🚀 [**Character Builder**](https://github.com/brunocalado/sf2e-builder) | Creates a character in one window, from ancestry to equipment, and plans levels 2 to 20. |
| ⚔️ [**Combater**](https://github.com/brunocalado/sf2e-combater) | Counts actions and reactions, suggests full turns, and records what the party knows about each enemy. |
| ☢️ [**Hazarder**](https://github.com/brunocalado/sf2e-hazarder) | Runs hazards: their turns, their actions, and the checks that disable them. |
| 📜 [**Quick Rules**](https://github.com/brunocalado/sf2e-quickrules) | One search for every rule, condition, action, trait, spell and item. |
| 🚀 [**Starship Battle**](https://github.com/brunocalado/sf2e-sbattle) | Tactical starship combat, with the crew at their stations and a sensor map. |
| 🎲 [**Stellar Rolls**](https://github.com/brunocalado/sf2e-stellar-rolls) | The GM asks for a check, and everyone watches the dice land on a 3D table made from the map. |
| 🛒 [**Store**](https://github.com/brunocalado/sf2e-store) | A shop window where players search, buy and sell the official equipment. |
| 🐾 [**Summons**](https://github.com/brunocalado/sf2e-summons) | Puts summoned creatures on the map and removes them when the spell ends. |
| 🎨 [**Toolkit**](https://github.com/brunocalado/sf2e-toolkit) | The look shared by these modules. It does nothing alone; the others require it. |
| 👁️ [**Visioner**](https://github.com/brunocalado/sf2e-visioner) | Tracks who can see whom, and how much cover each target has. |
