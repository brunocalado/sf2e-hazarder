# SF2e Hazarder wiki

How to run Starfinder 2e hazards with SF2e Hazarder, from the first fight to fixing a plan by hand. For a short description of the module, its installation and its API, see the [README](../README.md).

## Contents

- [Install](#install)
- [Before you start](#before-you-start)
- [Your first hazard, step by step](#your-first-hazard-step-by-step)
- [The hazard's turn](#the-hazards-turn)
- [The disable tracker](#the-disable-tracker)
- [For players](#for-players)
- [Which rolls are counted](#which-rolls-are-counted)
- [Reactions](#reactions)
- [Damaging a hazard](#damaging-a-hazard)
- [Hazards outside combat](#hazards-outside-combat)
- [The hazard plan](#the-hazard-plan)
- [Plan examples](#plan-examples)
- [Settings](#settings)
- [Troubleshooting](#troubleshooting)

## Install

You need Foundry VTT v14 (build 14.371 or later) and the Starfinder 2e system 1.7.2 or later. The [SF2e Toolkit](https://github.com/brunocalado/sf2e-toolkit) module is required as well: it holds the look shared by the SF2e modules.

1. In Foundry's setup screen, open **Add-on Modules** and click **Install Module**.
2. Paste this manifest link:

   ```
   https://github.com/brunocalado/sf2e-hazarder/releases/latest/download/module.json
   ```

3. Launch your world, open **Manage Modules** and enable **SF2e Hazarder**.

Turn PF2e Hazarder off if you have it. Both modules would track the same hazards and count every roll, and SF2e Hazarder warns the GM when both are active.

## Before you start

Three words come up through this page:

- The plan is what the module understood from the hazard's text: how many actions it has, what parts it is made of, and how it is disabled. It belongs to the actor, so every token of that hazard uses the same plan.
- The progress is how far the party has got: successes earned, parts disabled, status. It belongs to the token, so two tokens of the same hazard are tracked separately. A copied token, or a token in a duplicated scene, starts with no progress.
- The active GM is the one GM whose client saves the progress. With two GMs connected, Foundry picks one of them, and the other sees a warning when they click a button that changes the hazard.

## Your first hazard, step by step

1. Drag a complex hazard from the compendium to the scene and add its token to the encounter.
2. If the module is unsure about something in the hazard's text, it asks whether you want to review the plan. Say yes, check the fields named in the warnings, and click **Save plan**. If you are not asked, the plan is ready to use.
3. Roll initiative and start the encounter. The disable tracker appears in chat for everyone.
4. The module asks whether to post the hazard's reaction, because a complex hazard uses it when it is triggered. Click **Post reaction** if it applies.
5. On the hazard's turn, a card that only GMs see shows its actions, Strikes and abilities. Run the turn from there.
6. On their turns, the players roll the disable checks from the tracker. The results are added up for you.
7. When the hazard is disabled, you get a notification and its turns are skipped.

## The hazard's turn

The turn card is whispered to the GMs when the hazard's turn starts. The card from its previous turn is folded. Click a card's header to fold or unfold it. The header also has two buttons: the **i** opens the hazard's sheet, and the screwdriver and wrench bring the disable tracker to the bottom of the chat.

![The laser turret's turn card, with its actions left, stats, routine and Strike buttons](images/turn-card.webp)

### Actions

The action glyphs at the top are the actions the hazard has this turn. The ones it lost to disabled parts are faded, at the end of the row, and cannot be used.

Actions are spent as you use the card:

| What you do                                                | Actions spent                                                                                 |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Roll a Strike                                              | 1                                                                                             |
| Roll an area attack (Area Fire or Auto-Fire)               | 2                                                                                             |
| Post an ability to chat                                    | The ability's cost                                                                            |
| Post a save from the routine text                          | 1, or 1 for each creature you have targeted when the routine gives each action its own target |
| Post a save from inside an ability                         | None, because posting the ability has one                                                     |
| Post a reaction or passive ability, roll damage, or reroll | None                                                                                          |

When there are not enough actions left, the buttons lock. To correct the count, click a glyph: it spends the actions up to that one. Click the last spent glyph to get it back. The same glyphs are under the hazard's name in the combat tracker, where only GMs see them, and they work the same way.

### Strikes

Each Strike has a button for every attack in its multiple attack penalty, plus **Damage** and **Critical**.

If you already targeted a creature, the Strike is rolled against it. If not, the module asks for a target, and creatures the hazard has already attacked this turn are at the end of the list. Area attacks do not ask.

The roll then shows on the turn card with the target and the outcome. A hit has a **Roll damage** or **Roll critical damage** button, which targets the creature that was hit. If the Strike has an effect such as Grab, or its text names another of the hazard's abilities, a button for it follows. Saves the creatures make against the hazard are listed in the same place.

### Abilities and saves

Unfold an ability to read its text. The speech bubble posts it to chat and the **i** button opens its item sheet. Passive abilities and reactions are listed after the actions, and a reaction shows its trigger next to its name.

A save button with a crosshair posts the save to chat for the players to roll.

### End of the turn

Some routines say that the hazard does something at the end of its turn. The turn card shows that sentence with a button for each ability it names. When you advance the turn, the module posts the abilities you have not posted yet. If the hazard is hidden, it reminds you instead. You can turn this off in the settings.

### Stats

The **Stats** block has the hazard's AC, saves, Hardness, HP, Broken Threshold (BT), immunities, weaknesses and resistances. Inside it, **Details** has the level, traits, Stealth, description, disable text and reset text. The block stays open or closed the way you last left it. Only GMs see it.

## The disable tracker

![The laser turret's disable tracker, with buttons to roll Computers, Crafting or Thievery against their DCs](images/disable-tracker.webp)

The tracker is a public chat card with one line for each way to disable the hazard. The GM sees:

- the hazard's status and the actions it has left;
- each check with its skill, DC and minimum proficiency;
- one square for each success needed, filled as they are earned;
- a shared total, when several skills count together;
- any spell that counteracts the hazard, with its rank and DC.

A hidden hazard's tracker is for the GMs only. It appears for the players when you reveal the hazard: its token and, if it is in an encounter, its line in the combat tracker.

When the encounter moves to a turn that is not a hazard's, the tracker is posted again at the bottom of the chat if more than a few messages have covered it. It also moves down each time a result is counted.

### How results count

| Result           | What happens                                             |
| ---------------- | -------------------------------------------------------- |
| Critical success | Counts as two successes                                  |
| Success          | Counts as one success                                    |
| Failure          | Nothing                                                  |
| Critical failure | No success is lost, and you are asked about the reaction |

A reroll of the same check, with a Hero Point for example, replaces the result it rerolled.

Three kinds of success never disable the hazard: those that hold it off for one round, those that end it for one creature or vehicle, and those that do something else, such as unlocking a door. The tracker counts them so you can see them, and marks the option for the GM. While a part is held off for a round, the tracker says so under it, and the hazard's turn card says so to the GM.

### GM buttons

The buttons are icons. Hover one to see its name.

| Button               | What it does                                                                                                                |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Square next to check | Adds a success by hand. On a full row, it empties the row                                                                   |
| Speech bubble        | Posts that check to chat as a normal check anyone can click                                                                 |
| Hammer               | Marks the hazard, or one part of it, as destroyed or disabled. Click again to restore                                       |
| **Undo last**        | Takes back the last result, manual change or reset. It says so when there is nothing to take back                           |
| **Reset hazard**     | Clears all progress and arms the hazard again, or leaves it active if it is still in a running encounter, after you confirm |
| **Edit plan**        | Opens the plan window                                                                                                       |

Counteract checks are not rolled or counted by the module. Resolve the spell as usual, then click the hammer if it worked.

### Status

A hazard is armed until something sets it off, triggered when it goes off outside an encounter, active while it is in a running encounter, and disabled when every part of it is disabled. When the encounter ends, or the hazard is removed from it, an active hazard is armed again and keeps its progress: checks clicked on its tracker still count, checks rolled elsewhere do not. A reset hazard is armed again, or active if it is still in a running encounter.

## For players

When a hazard is in play, its tracker is in the chat. To try to disable it:

1. Select your token. With no token selected, your assigned character is used.
2. Click the check you want to try on the tracker.
3. Roll as usual. Your result is added to the hazard.

An option with **Trained**, **Expert**, **Master** or **Legendary** beside it needs at least that proficiency rank. If your character does not have it, you get a message and nothing is rolled.

You see how many successes the party has earned, but not how many are needed or how many actions the hazard has. You see the DCs only if the GM's system settings show them.

## Which rolls are counted

The simplest way is to click the check on the tracker, because the module then knows which hazard and option it is for. Other rolls count too, such as a check in a journal or a check the GM posted to chat, when all of this is true:

- it uses the skill (or Perception, or saving throw) and the DC of one of the disable options;
- the player who rolled it owns the character;
- the character has the minimum rank, unless you turned that rule off;
- the hazard is in the encounter, or it is triggered or active on the scene the active GM is viewing.

If the roll fits more than one hazard, part or option, the message shows the GM a button for each under **Apply to hazard…**. Pointing at a button pings that hazard's token on your screen. Click the right one.

If the active GM was not connected when the check was rolled, the message shows them an **Apply to hazard…** button later.

## Reactions

The plan has one reaction, the one that starts the hazard. A few hazards, such as Electric Fence, are set off by a free action with a trigger instead, and it is used the same way. The module offers it:

- when the encounter starts, or when the hazard joins an encounter already running. This happens once until the hazard is reset, and a setting makes it always post or never post;
- each time someone critically fails a disable check;
- the first time damage reaches the hazard while it is armed. See [Damaging a hazard](#damaging-a-hazard).

The question after a critical failure tells you when the reaction was already posted since the last reset. If the roll is rerolled or undone, or the hazard is disabled, before you answer, **Post reaction** asks you once more and posts nothing until you confirm.

When a reaction is posted, the abilities its text names are posted with it. If it calls for a Strike, choose the target and click **Roll Strike**. After a critical failure, the list starts with the character who failed. If you click **Later**, you get a card with the Strike's buttons to use when you are ready.

The hazard's other reactions are on the turn card. So is a free action that starts the hazard, because it can happen again during the fight.

## Damaging a hazard

The tracker follows the hazard's HP. When damage takes it to its Broken Threshold or to 0 HP, the module asks whether that disables it. If the hazard was damaged before it had a tracker, it asks when the tracker is posted. Click **Mark disabled** if it does. Whether a broken hazard stops working depends on the hazard, so the answer is yours.

When more than one part is still working, the question has a list: choose the whole hazard or the one part that was broken or destroyed, a single turret for example. If the hazard's HP are for each part, as in "6 HP each", the list starts on a part, and after you mark it the HP go back to full for the next one. You can also click the hammer on a part at any time.

### Does the hit set it off?

Hitting a hazard usually sets it off, but that is your call. The first time an armed hazard takes damage, the module asks you, with the hazard's reaction and its trigger. If the hazard has more than one, choose which. **Set it off** triggers the hazard and posts the reaction, as the lightning bolt does. **Leave it armed** changes nothing.

- It is asked once until the hazard is reset. A hazard that resets itself immediately is asked about again after it goes off.
- If the same hit also broke the hazard or destroyed one of its parts, the question above comes first, and this one tells you what the hit did. Nothing more is asked if you mark the hazard disabled.
- Damage that destroys the hazard in one blow asks nothing. Neither do healing, temporary HP, a new maximum HP, or damage that Hardness stops.
- A hazard that already went off is not asked about, nor is a complex one in a running encounter.
- A hazard you never tracked counts as armed, and the module tracks it from that hit on.

Only the active GM sees the question. If the page is reloaded before you answer, it comes back. You can turn it off in the settings.

## Hazards outside combat

Open the token HUD of a hazard (right-click its token). GMs have two extra buttons:

- The lightning bolt triggers the hazard and posts its reaction. For a simple hazard this is usually all you need.
- The screwdriver and wrench post the disable tracker. The hazard stays armed, so the party can work on it before it goes off.

The lightning bolt asks first when the hazard is disabled, or when it already went off and was not reset since, and shows what its text says about resetting. Click **Post anyway** to go on. A hazard whose text says it resets immediately or automatically is not asked about a second time.

While a hazard is armed outside combat, only checks clicked on its tracker are counted. After it is triggered, matching checks from elsewhere count as well.

Successes that last one round are cleared when the hazard's turn ends in an encounter. Outside combat there is no turn to end, so clear them with the squares or **Undo last**.

## The hazard plan

You only need this section when the module asks you to review a plan, when the tracker does not match the hazard's text, or when you made your own hazard.

![The Hazard Plan window, with the actions per turn, the hazard's component and its three disable options](images/hazard-plan.webp)

There are three ways to open the plan:

- click **Hazard Plan** in the header of the hazard's sheet;
- click the pencil on the disable tracker;
- run `game.modules.get('sf2e-hazarder').api.openPlan(actor)` in a macro, with the hazard's actor.

The plan is read from the hazard's text each time until you save it. A saved plan is used as it is, even if you change the text later. Saving also updates the hazard's tokens on the scene, keeps the successes already earned where they still fit, and makes those tokens active if they were already being tracked.

A plan can have up to 20 components, 20 actions per turn and 20 successes for each option. DCs go from 0 to 100.

### General fields

| Field                      | Meaning                                                          |
| -------------------------- | ---------------------------------------------------------------- |
| **Actions per turn**       | How many actions the hazard has. Blank means no action count     |
| **Reaction**               | The reaction offered when the hazard is triggered                |
| **Shown on the turn card** | Which Strikes and abilities are listed on the hazard's turn card |

### Components

A component is a kind of part. Most hazards have one component with a count of 1, which is the hazard itself. A hazard made of four identical duplicates has one component with a count of 4. If the parts have different checks, add a component for each kind.

| Field                                  | Meaning                                                                     |
| -------------------------------------- | --------------------------------------------------------------------------- |
| **Count**                              | How many parts of this kind there are                                       |
| **Actions lost per disabled instance** | Actions the hazard loses for each part that is disabled                     |
| **Actions lost per success**           | Actions the hazard loses for each success, before the part is disabled      |
| **Successes in any combination**       | One total shared by every option. Blank means each option counts on its own |

The hazard is disabled when all its parts are. A part with no checks that can disable it is not needed for that, unless no part has any. A part whose checks all do something else, such as the doors of a room, is also left out of the questions about hit points.

### Disable options

Each row is one check.

| Column            | Meaning                                                                                               |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| **Skill**         | The skill. Pick from the list, or type a Lore the way the system names it, such as `engineering-lore` |
| **DC**            | The DC. With no DC a roll has no result, so you add its successes by hand                             |
| **Label**         | Extra text shown on the tracker, such as the battle station in a starship hazard                      |
| **Min. rank**     | The lowest proficiency rank that can try                                                              |
| Double check icon | Successes needed                                                                                      |
| Crossed arrows    | Success group. Options with the same letter earn their successes together                             |
| **On a success**  | What a success does                                                                                   |

The choices in **On a success** are:

| Choice                                  | Effect                                                                  |
| --------------------------------------- | ----------------------------------------------------------------------- |
| **Disables it**                         | The success counts toward disabling the hazard. This is the normal case |
| **Disables it, if done in one round**   | It counts, but it is lost when the hazard's turn ends                   |
| **Holds it off for one round**          | It is cleared when the hazard's turn ends and never disables the hazard |
| **Ends it for one creature or vehicle** | It never disables the hazard                                            |
| **Does something else**                 | It counts up to the successes needed and never disables the hazard      |

A success group needs at least two options. If they ask for different numbers of successes, the highest is used for all of them. When **Successes in any combination** has a number, the groups and the number on each row are ignored.

### Counteract

Write the spell, its rank and the DC. There is always one empty row to add another. To remove one, clear its name.

### Parser warnings

These appear at the top of the plan window before it is saved.

| Warning                                           | What to do                                                                         |
| ------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Could not find "(N actions)" in the routine       | Fill in **Actions per turn**. Leave it blank if the hazard really has none         |
| No inline checks found in the disable text        | Add the disable options, or leave it if the hazard cannot be disabled with a check |
| Successes needed guessed from wording             | Compare the number of successes on each row with the text                          |
| Some disable options share one success total      | Compare **Successes in any combination** and the group letters with the text       |
| Found a named component but not how many          | Fill in **Count**                                                                  |
| This haunt needs one success per battle station   | Change **Successes in any combination** to the number of stations on the ship      |
| The text allows other skills                      | Add an option for each skill or Lore your party can use                            |
| Some checks may only protect or free one creature | Set **On a success** to **Ends it for one creature or vehicle** for those checks   |
| The parser failed                                 | Fill in the plan by hand                                                           |

## Plan examples

These are read correctly by the module already. They show how a text becomes a plan.

| Hazard                | How its plan is written                                                                                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shadowy Duplicates    | 4 actions, one component with a count of 4, and 1 action lost per disabled instance                                                                                                         |
| Laser Web             | One component with a count of 6, the sensors. Acrobatics is set to **Ends it for one creature or vehicle**                                                                                  |
| Missy Moon Mannequins | 9 actions, one component with a count of 3 and 3 actions lost for each, disabled with Religion, and a second component, the doors, with 3 Thievery successes set to **Does something else** |
| Exploding Panels      | 3 actions, 1 action lost per success, and 3 successes in any combination                                                                                                                    |
| Micro Black Hole      | 1 action, and every option set to **Holds it off for one round**                                                                                                                            |
| Collapsing Structure  | 1 action, 3 successes in any combination, and every option set to **Disables it, if done in one round**                                                                                     |

## Settings

They are in **Game Settings**, **Configure Settings**, **SF2e Hazarder**. All of them are for the whole world, except debug logging, which each user sets for themselves.

| Setting                                           | Default    | What it does                                                                             |
| ------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------- |
| **Public hazard turn card**                       | Off        | Also posts a short public message when the hazard acts                                   |
| **Skip disabled hazards**                         | On         | Passes the turn of a disabled hazard. Going back to it by hand still works               |
| **Remove disabled hazards from combat**           | Off        | Takes the hazard out of the encounter when all its parts are disabled                    |
| **Hazard's reaction when it enters an encounter** | Ask the GM | Asks, always posts, or never posts the reaction                                          |
| **Ask when damage may set a hazard off**          | On         | Asks whether an armed hazard goes off the first time it takes damage                     |
| **Enforce proficiency requirements**              | On         | A character below the minimum rank cannot try the check, and their rolls are not counted |
| **Use end-of-turn abilities automatically**       | On         | Posts what the routine does at the end of the hazard's turn                              |
| **Debug logging**                                 | Off        | Writes to the browser console why an action was or was not spent                         |

## Troubleshooting

### A disable check was not counted

Go through the list in [Which rolls are counted](#which-rolls-are-counted). The usual causes are a DC that is not the one in the plan, a character below the minimum rank, and a hazard that is still armed outside combat. You can always click a square on the tracker to add the success by hand.

### The hazard has no action glyphs

Its plan has no number of actions. Open the plan and fill in **Actions per turn**.

### An action was not spent, or was spent by mistake

Click the glyphs on the turn card or in the combat tracker to correct it. Rolls made from the hazard's sheet count too, but only on the hazard's own turn.

### The tracker says there are no disable options

The module found no checks in the hazard's text. Open the plan and add them. Some hazards have none, and the hammer is then the way to mark them disabled.

### "Only the active GM can change hazard state"

Two GMs are connected and the other one is the active GM. Ask them to click the button.

### The tracker is far up in the chat

Click the screwdriver and wrench in the header of the turn card, or the same button in the token HUD.

### The hazard was disabled by mistake

Click **Undo last** on the tracker, or the button that replaced the hammer to restore the part. If the hazard was removed from the encounter, add its token again.
