# Creature Visual Assets

## Features

### JSON Atlas Character Visuals
Playable characters can use either the existing fixed-grid spritesheet format or a JSON atlas visual definition. The default character registration still loads `spritesheets/characters/<name>.png` as a 64px-wide spritesheet, so existing characters do not need migration.

Atlas characters register an explicit visual definition that loads `spritesheets/characters/<name>.png` plus `spritesheets/characters/<name>.json`. The atlas JSON must expose `frames`, optional `meta.framerate`, and an `animations` object whose keys follow `<action>_<direction>`, such as `idle_down`, `walking_left`, `attacking_right`, `attacking1_up`, `attacking2_down`, or `casting_left`.

The atlas animation metadata is converted to the same Phaser animation keys used by the combat code: `<character>-<action>-<direction>`. This keeps movement, idle, attack, drag ghosts, and ability code compatible with both asset formats.

An atlas may also carry a `clips` block per animation. The definition then plays each animation at its own clip rate (falling back to the atlas-wide rate) and hands the attack impact frame of each action to the creature, which uses it to time `landAttack`. Every direction of an action must agree on the impact frame. Held poses are already expanded into repeated frame names, so attack timing (scaled by attack speed) keeps the impact at the same fraction of the animation. Atlas URLs carry the build asset version like the spritesheet URLs. Atlas characters must register a full-size `initialFrame` (the rig exporter writes `idle_down_0` first), because the Arcade body is sized from the frame the sprite is created with.

### Rigged Creatures (Offline 2D Rig)
Creatures can be animated with the reusable 2D rig in `scripts/creature-rig/` and `assets-src/creatures/` (humanoid skeleton, pose library, per-creature skin of modular SVG parts) and exported by `pnpm atlas:creatures` to the JSON atlas format above (`docs/creature-rig.md`). The game only plays the pre-rendered frames; no skeleton runs in combat. The exporter refuses clips that change the timing of the visual being replaced (loop length, attack impact fraction), poses that move the feet pivot, and drawings cut by the frame border. The pilots are Dranho, Iago and the zombie. Their legacy visuals stay in `public/` for the side-by-side preview and the reversal.

The timing the clips must keep comes from the layout of the visual they replace. It is the standard SVG layout (`SvgSpritesheetLayout`), or the legacy LPC layout (`LpcSpritesheetLayout`, also used by the default monster and character spritesheets). The rig is reused with variations: proportions, a weapon bone held in a hand, walk styles and layered poses. Creatures with a weapon or other proportions never change the skeleton of the others.

The game (`JsonAtlasCreatureVisualDefinition.migrated`), the exporter and the tests resolve paths through `rigAtlasPaths` (`CreatureVisualMigration.ts`). A character replacing an SVG sheet keeps `spritesheets/characters/<name>.{png,json}`. A monster or an LPC character such as Mordred exports `<name>-rig.{png,json}` in the respective directory, leaving the LPC PNG available for reversal. The `/preview` manifest puts the new atlas on the creature's existing route using `meta.creature` and reads the old visual from `meta.legacy`.

`Creature.teleportTo` updates draw depth immediately; every board row counts, the first one (row 0) included, and only a position off the grid keeps the last depth. Mordred's Shadow Step also turns him toward the target from the new position, and `Creature.faceCurrentDirection` turns the animation playing at that moment (walk or strike) to the new facing on the same frame, so the pose shown when the damage lands already looks at the target. A strike in progress keeps its speed, its single pending impact and its end, and the turn carries Phaser's frame clock over (the time already spent on the frame, also when the turn happens inside an `animationupdate`), so the impact and the end land at the same game time as without the teleport.

Mordred registers through `migratedCreatureVisualIfListed`: once his `RIG_ATLAS_MIGRATIONS` entry is removed (reverted for good), the registry falls back to the default LPC character sheet and `characterPortraitPath` to the legacy portrait, and the rest of the catalogue loads as before.

### Migration And Reversal Of Rigged Creatures
The creatures that play a rig atlas are listed in `RIG_ATLAS_MIGRATIONS` (`src/game/creature/visual/CreatureVisualMigration.ts`, no Phaser), each with its kind (character or monster) and legacy layout. Character and monster registries register them through `migratedCreatureVisual(name)`, which returns the atlas definition, or the legacy SVG or LPC definition when the player chose the legacy visual. The choice is read once, when each creature is registered. Both definitions use the creature name as texture key, and only one is registered per page load.

The local choice lives under its own `localStorage` key, outside the run keys. The debug menu writes it through `switchCreatureVisuals` (`CreatureVisualSwitch.ts`). The switch is refused whenever the player cannot prepare (`Game.canPrepare`: during a round and in the idle frame before the outcome of the last battle is applied), during a soak or crowd session, and when nothing changed. Otherwise it saves the team and the progress in one batch (`RunPersistence.persist`). Only when that save reached the storage does it store the choice and reload the page. A failed write keeps the session, switches nothing and shows a message. After the reload, the run comes back through the normal saved-run hydration. Saves never hold the visual, so switching or reverting never migrates a save. To migrate one more creature, export its atlas and add it to the list. To revert it for good, remove it from the list and register its legacy visual again.

### Portraits Of Rigged Characters
A rigged character's portrait is exported by the same exporter as its atlas, from the same rig sources (`scripts/creature-rig/portrait.ts`): the first idle pose (or the skin's own portrait pose) in the front view, cropped to head, shoulders and chest around the head joint (or the skin's own crop), with the atlas contour and a transparent background. The exporter refuses an empty portrait and one that paints its corners. It is written next to the legacy portrait as `portraits/<name>-rig.webp`; the legacy file stays for the reversal. Monsters have no portrait. `CharacterAvatar` asks `characterPortraitPath` (`CreatureVisualMigration.ts`) for the file: the rig portrait while a migrated character plays its atlas, the legacy portrait when the legacy visual was chosen, and the usual portrait for every other character. The avatar and the registries share one choice per page load (`pageLegacyCreatureVisuals`), so the portrait always matches the registered sprite, even when another tab changes the stored choice before the next reload. `pnpm atlas:creatures --check` compares the committed portraits pixel by pixel.

### SVG Spritesheet Character Visuals
Playable characters can also register an explicit SVG spritesheet visual definition for the geometric creature format documented in `docs/svg-spritesheets.md`. These assets live under `spritesheets/characters/<name>.svg` and are loaded as fixed-size Phaser spritesheets, not as named atlases.

The SVG adapter keeps the document layout rules centralized in the visual layer. It extracts `idle`, `walking`, `attacking1`, `attacking2`, and `casting` in the documented direction order and converts them to the same Phaser animation keys used by combat: `<character>-<action>-<direction>`.

The SVG adapter also sets per-action attack impact frames for the standard attack variants. This lets `attacking1` and `attacking2` land on different visual beats while preserving the existing single-frame fallback for PNG spritesheets and custom class overrides.

Characters using the standard SVG adapter should use the base attack animation selection unless they intentionally need a custom alias. If a class returns an attack action such as `attacking`, that alias must be created explicitly by its visual definition.

### Monster Visuals
Monsters share the same `CreatureVisualRegistry` used by playable characters because `Monster` extends `Creature`. `MonsterRegistry.register` installs a default PNG visual under `spritesheets/monsters/<name>.png` (the LPC layout of `LpcSpritesheetLayout`), and callers can pass an explicit visual definition to opt into another format (procedural slime, the rig atlas of the zombie).

SVG monster assets use `SvgSpritesheetCreatureVisualDefinition.monster(name)`, which loads `spritesheets/monsters/<name>.svg` using the same geometric creature contract from `docs/svg-spritesheets.md`. The monster SVG helper also creates an `attacking` alias from the standard first attack animation so existing monster classes that request `getAttackingAnimation() === "attacking"` can use SVG assets without needing a separate monster visual registry.

### Shared Animation Definitions
Every creature visual format (PNG and SVG spritesheets, JSON atlas, procedural textures and `RagnarokMonster` paired directions) registers its animations through `CreatureAnimationLibrary`, once per visual, action and direction, in the game-wide animation manager. Copies of a visual (store units, summons, slime clones) share those definitions and keep their own playback state (progress, speed and events). Special variants must use their own identifier so their keys never collide; registering an existing key with a different configuration throws.

### SVG Effect And Projectile Visuals
FX and projectile SVG spritesheets use a separate visual registry from creatures because their animation layout is linear rather than directional. `EffectVisualRegistry` owns preload for registered effect assets, and `SvgSpritesheetEffectVisualDefinition` centralizes the `docs/svg-fx.md` contract.

Registered FX sprites are picked up by `FxSprite.initAnimation()` through the sprite texture key. Registered projectile sprites can be played by `Projectile` through its optional visual settings, while existing PNG and image-sequence particles continue to use their legacy manual animation paths.
