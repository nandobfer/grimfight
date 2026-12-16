# Creature Visual Assets

## Features

### JSON Atlas Character Visuals
Playable characters can use either the existing fixed-grid spritesheet format or a JSON atlas visual definition. The default character registration still loads `spritesheets/characters/<name>.png` as a 64px-wide spritesheet, so existing characters do not need migration.

Atlas characters register an explicit visual definition that loads `spritesheets/characters/<name>.png` plus `spritesheets/characters/<name>.json`. The atlas JSON must expose `frames`, optional `meta.framerate`, and an `animations` object whose keys follow `<action>_<direction>`, such as `idle_down`, `walking_left`, `attacking_right`, `attacking1_up`, `attacking2_down`, or `casting_left`.

The atlas animation metadata is converted to the same Phaser animation keys used by the combat code: `<character>-<action>-<direction>`. This keeps movement, idle, attack, drag ghosts, and ability code compatible with both asset formats.

An atlas may also carry a `clips` block per animation. The definition then plays each animation at its own clip rate (falling back to the atlas-wide rate) and hands the attack impact frame of each action to the creature, which uses it to time `landAttack`. Every direction of an action must agree on the impact frame. Held poses are already expanded into repeated frame names, so attack timing (scaled by attack speed) keeps the impact at the same fraction of the animation. Atlas URLs carry the build asset version like the spritesheet URLs. Atlas characters must register a full-size `initialFrame` (the rig exporter writes `idle_down_0` first), because the Arcade body is sized from the frame the sprite is created with.

### Rigged Creatures (Offline 2D Rig)
Creatures can be animated with the reusable 2D rig in `scripts/creature-rig/` and `assets-src/creatures/` (humanoid skeleton, pose library, per-creature skin of modular SVG parts) and exported by `pnpm atlas:creatures` to the JSON atlas format above (`docs/creature-rig.md`). The game only plays the pre-rendered frames; no skeleton runs in combat. The exporter refuses clips that change the timing of the visual being replaced (loop length, attack impact fraction), poses that move the feet pivot, and drawings cut by the frame border. Dranho is the first rigged creature; his former SVG stays in `public/` only for the side-by-side preview.

### SVG Spritesheet Character Visuals
Playable characters can also register an explicit SVG spritesheet visual definition for the geometric creature format documented in `docs/svg-spritesheets.md`. These assets live under `spritesheets/characters/<name>.svg` and are loaded as fixed-size Phaser spritesheets, not as named atlases.

The SVG adapter keeps the document layout rules centralized in the visual layer. It extracts `idle`, `walking`, `attacking1`, `attacking2`, and `casting` in the documented direction order and converts them to the same Phaser animation keys used by combat: `<character>-<action>-<direction>`.

The SVG adapter also sets per-action attack impact frames for the standard attack variants. This lets `attacking1` and `attacking2` land on different visual beats while preserving the existing single-frame fallback for PNG spritesheets and custom class overrides.

Characters using the standard SVG adapter should use the base attack animation selection unless they intentionally need a custom alias. If a class returns an attack action such as `attacking`, that alias must be created explicitly by its visual definition.

### Monster Visuals
Monsters share the same `CreatureVisualRegistry` used by playable characters because `Monster` extends `Creature`. `MonsterRegistry.register` installs a default PNG visual under `spritesheets/monsters/<name>.png`, and callers can pass an explicit visual definition to opt into another format.

SVG monster assets use `SvgSpritesheetCreatureVisualDefinition.monster(name)`, which loads `spritesheets/monsters/<name>.svg` using the same geometric creature contract from `docs/svg-spritesheets.md`. The monster SVG helper also creates an `attacking` alias from the standard first attack animation so existing monster classes that request `getAttackingAnimation() === "attacking"` can use SVG assets without needing a separate monster visual registry.

### Shared Animation Definitions
Every creature visual format (PNG and SVG spritesheets, JSON atlas, procedural textures and `RagnarokMonster` paired directions) registers its animations through `CreatureAnimationLibrary`, once per visual, action and direction, in the game-wide animation manager. Copies of a visual (store units, summons, slime clones) share those definitions and keep their own playback state (progress, speed and events). Special variants must use their own identifier so their keys never collide; registering an existing key with a different configuration throws.

### SVG Effect And Projectile Visuals
FX and projectile SVG spritesheets use a separate visual registry from creatures because their animation layout is linear rather than directional. `EffectVisualRegistry` owns preload for registered effect assets, and `SvgSpritesheetEffectVisualDefinition` centralizes the `docs/svg-fx.md` contract.

Registered FX sprites are picked up by `FxSprite.initAnimation()` through the sprite texture key. Registered projectile sprites can be played by `Projectile` through its optional visual settings, while existing PNG and image-sequence particles continue to use their legacy manual animation paths.
