# 2D creature rig and atlas export (GRI-35, GRI-36, GRI-38, GRI-59)

Creatures can be animated offline with a reusable 2D rig and exported to a PNG + JSON atlas.
The game only plays the pre-rendered frames through `JsonAtlasCreatureVisualDefinition`. No
skeleton is computed during combat. The three pilots are Dranho (light caster), Iago (melee
swordsman) and the zombie (heavy monster, replacing an LPC sheet). The skeleton (GRI-38) is the
first creature migrated after the pilots, and the base of the skeleton family.

| Item | Path |
| --- | --- |
| Rig engine (pure, Node + Vitest) | `scripts/creature-rig/` (`types`, `skeleton`, `compose`, `outline`, `clips`, `atlasJson`, `reference`, `creatures`, `portrait`, `airborne`) |
| Exporter | `scripts/build-creature-atlases.ts` |
| Humanoid rig and pose library | `assets-src/creatures/rig/humanoid.ts`, `assets-src/creatures/rig/poses.ts` |
| Flying dragon rig | `assets-src/creatures/rig/dragon.ts` (see "Flying creatures") |
| Skins, art, poses and clips | `assets-src/creatures/<name>/<name>.skin.ts`, `assets-src/creatures/<name>/parts/*.svg` (dranho, iago, zombie, skeleton, banguela) |
| Skeleton family base | `assets-src/creatures/skeleton/skeletonFamily.ts` (see "Skeleton family") |
| Generated atlases (committed) | `public/assets/spritesheets/characters/{dranho,iago}.{png,json}`, `public/assets/spritesheets/characters/banguela-rig.{png,json}`, `public/assets/spritesheets/monsters/{zombie,skeleton}-rig.{png,json}` |
| Generated portraits (committed) | `public/assets/portraits/{dranho,iago,banguela}-rig.webp` (GRI-87, GRI-59) |
| Migration list and reversal | `src/game/creature/visual/CreatureVisualMigration.ts`, `migratedCreatureVisual.ts`, `CreatureVisualSwitch.ts` |
| Size inventory and evidence | `docs/evidence/gri-36/` (the inventory of every rigged creature; Dranho alone: `docs/evidence/gri-35/`; portraits: `docs/evidence/gri-87/`; Skeleton: `docs/evidence/gri-38/`; Banguela: `docs/evidence/gri-59/`) |

`assets-src/` is outside the Docker context and the build, so the sources never ship.

## Commands

```sh
pnpm atlas:creatures                          # regenerate every rigged creature, the character portraits and the inventory
pnpm atlas:creatures --only dranho            # one creature and its portrait (inventory untouched)
pnpm atlas:creatures --check                  # regenerate in memory and compare with the committed PNG/JSON/WebP
pnpm atlas:creatures --sheet /tmp/opencode/x  # also write contact sheets (1x and 4x nearest) and portrait sheets to inspect the art
```

`CREATURE_ATLAS_PUBLIC_DIR` redirects the output and the files `--check` compares (the exporter tests
use a temporary directory). A redirected export never writes `docs/evidence/gri-36/inventory.json`,
which measures the committed assets. `sharp` (devDependency) rasterizes the SVG. Node 24+ runs the TypeScript directly, so the rig
sources use only erasable syntax: no `enum` and no parameter properties.

## Style guide (stylized fantasy, real game scale)

These rules are set for reading the creature at the real 64x64 scale of the game.

- **Perspective:** stylized 3/4 top-down. `down` shows the front, `up` the back and `left` the
  profile. `right` is always the pixel mirror of `left`.
- **Proportion:** about 3 heads tall, with a large head or hood so the face reads at 1x. The
  feet touch the ground on the shadow center of the standard SVG creatures (32, 56).
- **Silhouette:** one strong shape per creature (Dranho: pointed hood, robe flaring toward the
  hem, flared sleeves). Limbs stay readable against the body in every action.
- **Contour:** the exporter adds a 1 px contour in the palette's outline color around the
  silhouette (`body` parts). Effects (`fx`) and the shadow get no contour, so halos stay soft.
- **Palette:** few hues, each with light, mid and dark values. Light comes from the upper left,
  with gradients from light to dark. Dranho keeps his identity (owner decision D3, 15/12/2026):
  purple robe and hood, gold runes and trim, arcane glow on the hands. The GRI-36 pilots also keep
  theirs. Iago has the navy haori, cream inner robe, red sash, dark hakama, high ponytail and
  katana of `iago.svg`. The zombie has the pale dead skin, red wounds and torn rags of
  `zombie.png`.
- **Effects:** they belong to the creature only when they are part of the pose (hand glow,
  channel halo, gathered bolt). Gameplay FX stay in the game (`src/game/fx`, `Projectile`).

## Model

- **Rig (`RigDef`):** bones with parents, plus one joint (pivot) per bone and view (`front`,
  `back`, `side`), in frame pixels of the rest pose. The `root` bone is the ground contact.
  The humanoid rig has pelvis, torso and head; upper arm, forearm and hand on both sides; thigh,
  shin and foot on both sides; and the effect bones `fxAura`, `fxHand` and `shadow`.
- **Pose:** a rotation (degrees, clockwise on screen), an offset and a scale per bone, shared by
  every view, plus per-view additions. A pose can also set effect intensities (`glow`, `aura`,
  `orb`, `burst`). Forward kinematics: `world(bone) = world(parent) · T(joint − parentJoint +
  offset) · R(rot) · S(scale)`.
- **Skin (`SkinDef`):** binds each SVG part (a `<g id>` in `parts/*.svg`, drawn over the rest
  pose of its view) to a bone. Each part has a layer (`body`, `fx` or `shadow`) and an optional
  effect; each view has its own draw order (back to front).
- **Clip:** an action (`idle`, `walking`, `attacking1`, `attacking2` or `casting`), a frame rate
  and a list of `{ pose, hold, impact }`. `hold` is the duration of the pose in ticks.
  `impact` marks the pose on which the attack lands.

## What the exporter does

1. It validates the clips against the visual they replace. The reference is the entry's
   `timing`: the SVG or LPC layout (see "Timing reference per legacy layout"):
   - one clip per action;
   - exactly one impact in each attack, landing at the same fraction of the animation;
   - loop length (idle, walking, casting) within one tick of the current one;
   - every `hold` a finite positive integer (an invalid hold is reported and never expanded).
2. For every clip, direction and distinct pose:
   - it checks that the root stays on the feet pivot;
   - it composes the frame SVG (`<use>` of each part with its bone matrix), with a one-frame
     margin on every side (`scripts/creature-rig/render.ts`);
   - it rasterizes it at 4x and reduces it to frame pixels;
   - it renders the `body` layer separately and paints the 1 px contour around it;
   - it fails if any visible part paints outside the 64x64 frame. Each part's rest-pose bounds
     (strokes and effects included) are measured once from its own render and transformed by its
     bone matrix. A box entirely outside the frame is a lost part, reported by name however far it
     went. A box crossing the edge is confirmed on the part's own posed raster, which covers the
     whole box, so the transparent corners of a rotated box never block a frame that fits. The raster
     with margin also catches pixels (and the contour) outside the frame. A part with no art
     near the frame at rest is rejected because it cannot be bounded;
   - it crops the 64x64 frame and mirrors `left` into `right`;
   - it fails if a visible pixel touches the frame border (a cut drawing).
3. It trims transparent borders, merges identical frames and packs one page. The trim and pack
   helpers are shared with the fire atlases in `scripts/fire-atlas/`.
4. It writes the PNG, then the JSON (TexturePacker JSON Hash), then the inventory.

## Atlas JSON contract

- **`frames`:** `<action>_<direction>_<pose index>`, every one with `sourceSize` 64x64 (the
  Arcade body is sized from it). `idle_down_0` is listed first and is the `initialFrame`.
- **`animations`:** `<action>_<direction>` holds the played frame names. Holds are already
  expanded into repeated names, so every frame lasts `1 / frameRate` and attack timing (which
  Phaser scales by attack speed) keeps the impact at the same fraction.
- **`clips`:** for each animation, `frameRate`, `impactFrame` (1-based Phaser index; attacks
  only), `holds`, `direction` and `mirroredFrom` (on `right`).
- **`meta`:**
  - `size`, `frameSize` and `supersample`;
  - `origin`: the creature origin 0.5, 0.75;
  - `feet`: the ground contact pixel;
  - `source` and `uniqueFrames`.

`JsonAtlasCreatureVisualDefinition` creates every animation at its clip rate and sets the
attack impact frames on the creature (`setAttackAnimationImpactFrame`). Atlases without `clips`
keep working (atlas-wide `meta.framerate`).

The JSON also names its creature and the visual it replaced, for the preview and the reversal:
`meta.creature` and `meta.legacy` (`{ path, layout }`, path relative to `public/assets`, layout
`svg` or `lpc`).

## Variations: proportions, weapons and movement (GRI-36)

The humanoid rig is reused for creatures of other builds and weights without touching the
skeleton or the poses other creatures were exported with.

- **Proportions:** `proportionedHumanoidRig(name, proportions)` derives the joints. The options
  are `shoulder`, `shoulderDrop`, `hip`, `headDrop`, `headForward` and `arm`, in frame pixels.
  Ground contact, pelvis and torso never move, so the feet pivot stays on `HUMANOID_FEET`. Iago
  has slightly wider shoulders. The zombie has dropped shoulders, long arms and a head pushed
  forward.
- **Weapons:** `armedRig(rig, hand)` adds a `weapon` bone whose joint is the grip (the hand
  joint). The weapon follows the arm and can still turn at the wrist. It is a separate rig, so
  creatures without a weapon keep their exact skeleton.
- **Movement styles:** `walkPose(index, count, style)` takes a `WalkStyle` (stride, knee, bob,
  lean, arm swing, hip sway, foot lift). `DEFAULT_WALK_STYLE` is Dranho's walk.
  `idlePose(breath, glow, arms)` takes the resting arms.
- **Composition:** `layerPoses(...)` stacks poses: rotations and offsets add, scales multiply and
  later effects win. A creature adds its posture on top of a generic pose. The zombie hunch and
  Iago's sword grip are built this way.
- **Planted feet:** `plantFeet(pose)` turns each foot back by its leg's rotation in the side view.
  Lunges then keep the soles on the ground. Flying creatures are the exception (next section).

## Flying creatures (GRI-59)

A creature that is always in the air keeps the ground contact every creature shares, so the game
places it, sorts its depth and sizes its body exactly like the others. Only its body leaves the
ground:

- **Rig:** `DRAGON_RIG` (`assets-src/creatures/rig/dragon.ts`), a small winged dragon. `root` and
  `shadow` stay on `HUMANOID_FEET`; every body bone hangs from `hover`, whose rest joints are already
  in the air. Wings have two segments (`wingL`/`wingTipL`, `wingR`/`wingTipR`), the tail three; the
  fire leaves the mouth at `fxMouth` (child of `head`, the bone the portrait follows).
- **Poses:** a wing beat lifts the body on the downstroke and lowers it on the upstroke, and the
  shadow shrinks as the body rises. Idle is hovering, walking is flying forward; attacks and the
  channel happen in the air. No `plantFeet`: the hind legs hang.
- **Locomotion:** the exporter entry declares `locomotion: { kind: "flying", minClearance }` (the
  clearance comes from the skin). Without it, a creature walks.
- **Ground rule of every frame** (`scripts/creature-rig/airborne.ts`, used by the exporter and the
  atlas tests): a walking creature has no body pixel (alpha at least `OPAQUE_ALPHA`) below its feet
  line; a flying creature keeps its lowest body pixel `minClearance` above that line and its
  translucent shadow centered on the feet pivot. A frame that breaks the rule stops the export with
  the frame name and the missing pixels, and nothing is written.

Banguela is the first flying creature: a dragonling that spits fireballs.

## Skeleton family (GRI-38)

Skeleton, Armored Skeleton, Skeleton Archer, Assassin, Necromancer, Drainer, Pyromancer and
Cryomancer share the same LPC body with different gear. `assets-src/creatures/skeleton/skeletonFamily.ts`
holds what they share:

- `SKELETON_RIG`, the humanoid rig with skeleton proportions and no weapon bone;
- the bone parts in `assets-src/creatures/skeleton/parts/` (`defs`, `fx`, `front`, `back`,
  `side`): skull, rib cage over a dark hollow, spine, pelvis and limbs, plus the shadow and the
  bone dust of the channel loop;
- `SKELETON_PALETTE` and `SKELETON_OUTLINE`, sampled from `skeleton.png`;
- `skeletonPosture` and `skeleton(...)`, a stooped posture that every pose layers on;
- `skeletonIdle`, `skeletonWalk` (`SKELETON_WALK_STYLE`, short dry steps and a rattling skull) and
  `skeletonCast`, collected by `skeletonLoopPoses()`;
- `skeletonLoopClips()`: idle, walking and casting on the LPC timing.

A variant skin lives in `assets-src/creatures/<variant>/`. It composes the base this way:

- **Sources:** `skeletonFamilySources("sibling")` (`../skeleton/parts/*.svg`) plus its own gear
  file. The gear part ids must not collide with the family ids (`f-`, `b-` and `s-` plus the bone
  names, and the `sk-` definitions).
- **Parts:** `skeletonBoneParts(view)` plus its gear and strike parts.
- **Draw order:** `skeletonDrawOrder(view, { behind, torso, head, front })` puts the gear behind
  the body, over the torso, over the skull or in front of everything.
- **Poses:** its attack poses are layered over `skeleton(...)`, with `plantFeet` on lunges.
- **Rig:** `armedRig(SKELETON_RIG, hand)` when it holds a weapon (bow, dagger, staff).

The Skeleton (`skeleton.skin.ts`) is the unarmed member: a jab (LPC thrust row) and an overhead
claw swipe (LPC slash row), both landing on frame 5.

## Timing reference per legacy layout

The clips keep the timing of the visual they replace. `CreatureRigEntry.timing` comes from
`scripts/creature-rig/reference.ts`:

- **`SVG_TIMING_REFERENCE`:** read from `SvgSpritesheetLayout.ts`, the standard SVG creatures.
- **`LPC_TIMING_REFERENCE`:** read from `LpcSpritesheetLayout.ts`, the legacy LPC sheets with 13
  frames per row. Their attacks land on the creature default impact frame, so the second attack
  lands later in the animation than on the SVG creatures. LPC sheets have no casting row, so the
  new casting loop keeps the standard SVG cycle.
- **`LPC_SPELLCASTER_TIMING_REFERENCE`:** LPC classes that play their own rows instead of the
  standard ones (`animationSet: "lpc-spellcaster"`, Banguela). Their only attack is the spellcast
  row (`LPC_SPELLCAST_ATTACK`) and their channel the shooting row (`LPC_SHOOT_CAST`), both in
  `LpcSpritesheetLayout.ts` and extracted from there by the class. The atlas keeps the five
  standard actions: both attacks land when the spellcast attack lands, and casting keeps the loop
  of the shooting row. `timingReference(layout, animationSet)` picks the reference.

The game, the preview and the exporter read the same layout modules. The atlas JSON names the
rows the class played in `meta.legacy.animationSet`, so `/preview` shows those rows in the
"atual" column and the inventory counts the frames the class really played.

### A class contract on top of the atlas (Banguela)

`Banguela.extractAttackingAnimation()` only runs with the legacy LPC sheet: it creates `attacking`
and `casting` from its own rows and sets their impact frame. With the atlas it never runs, and
`getAttackingAnimation()` falls back to the standard `attacking1`/`attacking2` draw. The choice
comes from the shared animations that exist for its visual (`attacking` exists only with the
legacy sheet), not from a field: the visual creates its animations inside the `Creature`
constructor, before subclass fields are initialized.

## Character and monster atlases

| Kind | Atlas (written by the exporter) | Legacy visual (kept for the reversal) | Game factory |
| --- | --- | --- | --- |
| Character (SVG legacy) | `spritesheets/characters/<name>.{png,json}` | `spritesheets/characters/<name>.svg` | `JsonAtlasCreatureVisualDefinition.rig` |
| Character (LPC legacy) | `spritesheets/characters/<name>-rig.{png,json}` | `spritesheets/characters/<name>.png` | `JsonAtlasCreatureVisualDefinition.rig` |
| Monster | `spritesheets/monsters/<name>-rig.{png,json}` | `spritesheets/monsters/<name>.png` (LPC) | `JsonAtlasCreatureVisualDefinition.rig` |

`rigAtlasPaths(migration)` and `legacyVisualPath(migration)` (`CreatureVisualMigration.ts`) are the
only source of these paths: the game factory, `characterPaths`/`monsterPaths` and the tests use
them, so an LPC sheet is never overwritten by its atlas. `/preview` lists a `<name>-rig` atlas
under the creature named in its `meta.creature`.

The texture key is always the creature name, so the atlas and the legacy visual are
interchangeable. Only one of them is registered per page load.

## Adding the next creature (gradual migration)

1. Create `assets-src/creatures/<name>/parts/*.svg`. Draw one `<g id>` per part and view over the
   rest pose of its rig (see the Dranho, Iago and zombie files for the joints), plus the
   gradients.
2. Create `<name>.skin.ts`. It holds the rig (a variation, if needed), the parts, the draw order
   per view, the outline, the palette, the poses and the clips. Reuse the generic poses and clips
   with a style, or write your own with the same timing rules.
3. Add the creature to `CREATURE_RIGS` in `scripts/creature-rig/creatures.ts`, with
   `characterPaths(name, layout, animationSet?)` or `monsterPaths`. A class that extracts its own
   LPC rows needs an `animationSet` (see "Timing reference per legacy layout").
4. Run `pnpm atlas:creatures --sheet /tmp/opencode/<name>` and inspect the sheets. Then run
   `pnpm atlas:creatures` and commit the PNG, the JSON and the inventory. Finish with
   `pnpm atlas:creatures --check`.
5. Add `{ name, kind, legacy }` to `RIG_ATLAS_MIGRATIONS` in
   `src/game/creature/visual/CreatureVisualMigration.ts`. Register the creature with
   `migratedCreatureVisual("<name>")` or `rigAtlasVisualOrDefault("<name>")` (removing the entry
   then reverts it with no other edit) in `CharacterRegistry` or `MonsterRegistry`.
6. Compare it in `/preview/creature-<name>` (legacy | atlas) and in `/preview/creature-pilotos`
   (every atlas side by side). Then run `pnpm test`.
7. Characters only: export the portrait from the same rig and review it at the UI sizes (see
   "Portraits"). A migrated character with its old portrait is not finished.

Migrate one creature per change, so each one can be reviewed and reverted on its own. The
migration criteria and the measurements of the pilots are in `docs/evidence/gri-36/README.md`.

## Portraits

Every character has a portrait (`public/assets/portraits/<name>.webp`, 64x64). `CharacterAvatar`
shows it at 20 to 48 px: shop, bench, tavern, Recount and record history. Once a character plays a
rig atlas, its old portrait no longer matches it. For example, the old Dranho portrait has brown hair
and no hood, while the atlas Dranho wears the purple hood. So migrating a character also renews its
portrait.

### Recommendation: export the portrait from the rig (16/12/2026)

The portrait of a rigged character is rendered from the same rig sources as its atlas. It is not
drawn as a separate SVG (`docs/svg-portraits.md`) and not generated by an image model (Codex CLI or
any other).

Evaluation with Dranho, Iago and the zombie (16/12/2026):

| | Export from the rig | Codex CLI (`codex exec` with an attached image) |
| --- | --- | --- |
| Identity | Same parts, palette, face and weapon as the sprite, by construction | Faithful only when the rig render is attached as reference; it then redraws that render. From text alone it draws its own version of the character |
| Quality at 64x64 | Clean vector parts rendered at about 2x their sprite scale (crop of 24 to 34 frame pixels), with the same 1 px contour as the atlas | A little more finish: stronger outline, crisper eyes |
| At the UI sizes (20 to 48 px) | Readable | No visible difference from the rig export |
| Reproducible | Yes: deterministic, regenerated with the atlas and compared by `--check` | No: every run draws something different. Each image needs a manual review and has to be redone whenever the skin changes |
| Cost and dependencies | `sharp`, already used by the exporter, milliseconds per portrait | One model call per image (about 1 min), a 1254x1254 PNG to reduce, and a transparent background to verify |

Conclusion: export from the rig. Codex only adds a finish that does not show at the UI sizes, and it
loses determinism. It may still help offline as a visual reference while drawing a skin, but its
images never go into the repository.

### How the export works (implemented once, then reused; GRI-87)

The export lives in `scripts/creature-rig/portrait.ts` and runs for every `CREATURE_RIGS` entry with
a `portraitPath` (`characterPaths` sets it to `portraits/<name>-rig.webp`, the same path the game
resolves with `rigPortraitPath`). The exporter logs the pose and crop of each portrait.

- **Pose and view:** the first pose of the `idle` clip, in the `front` view (`down`). A skin may set
  its own portrait pose with the same parts and palette, for example a weapon raised next to the face
  (the highlight the portrait guide allows): `skin.portrait.pose`, a pose name of the creature's
  pose library.
- **Crop:** a square in frame pixels, centered on the `head` joint. It starts 1 px above the top of
  the silhouette and goes down to about 95% of the distance to the `pelvis` joint (head, shoulders
  and chest). The square is rounded to whole frame pixels. A skin may override it when its build
  needs it (hunch, large helmet or hood, wide weapon): `skin.portrait.crop = { x, y, size }`. Iago
  sets one because his wide haori sleeves reach the bottom corners of the default crop.
- **Render:**
  - compose the frame SVG with that square as `viewBox` (`composeFrameSvg`);
  - rasterize it at 4x and reduce it to 64x64 (lanczos);
  - paint the 1 px contour from the `body` layer (`outlineMask`, `applyOutline`);
  - shadow parts are left out; effects (`fx`) stay;
  - keep the background transparent (RGB zeroed where alpha is 0) and write lossless WebP;
  - refuse an empty portrait and one whose corners are painted (the round avatar cuts them).
    Then set a portrait crop or pose in the skin.
- **Extra detail:** the portrait may add parts that exist only in the portrait, such as eye
  highlights or face shading. They are drawn over the `head` bone with the skin palette and never
  contradict the sprite (`docs/svg-portraits.md`, "Consistencia com a Criatura"). They are
  listed in `skin.portrait.parts` (front view, `head` bone, `body` or `fx` layer), with their art
  in the skin sources, and drawn after the view's draw order.
- **Output and reversal:**
  - the rig portrait is written as `portraits/<name>-rig.webp`;
  - the legacy `portraits/<name>.webp` stays for the reversal, as the legacy sheet does;
  - `CharacterAvatar` takes the path from `characterPortraitPath` (`CreatureVisualMigration.ts`),
    which follows the migration choice (`RIG_ATLAS_MIGRATIONS` and the debug menu switch), so the
    legacy visual also shows the legacy portrait. The avatar and the registries share the same
    choice, read once per page load (`pageLegacyCreatureVisuals`): a change made in another tab
    reaches the sprite and the portrait together, on the next reload.
- **Commands:**
  - `pnpm atlas:creatures` also writes the portraits of the rigged characters;
  - `--check` also compares them, pixel by pixel after decoding (not the WebP bytes), and fails
    when one is missing;
  - `--sheet` adds `<name>-portrait-4x.png` (nearest, over a checkerboard) and
    `<name>-portrait-sizes.png` (legacy portrait above, rig portrait below, at 64, 48, 35, 30 and
    20 px and in the round 48 px avatar, over the avatar background).

  Monsters have no portrait: only characters use `CharacterAvatar`.
- **Review:** look at the portrait at 64x64 and at the UI sizes: 48, 35, 30 and 20 px, plus the
  circular avatar of the record history, which cuts the corners. The face stays centered and
  readable, and nothing important sits in the corners.

## Reverting a creature

- **Locally (comparison, debug):** in the debug menu, "visual anterior (pilotos do rig)" has one
  switch per migrated creature. The switches only work while the player can prepare
  (`Game.canPrepare`), which excludes the idle frame before the last battle's outcome is applied.
  They are also off while a soak or crowd session is running. Applying saves the team and the
  progress in one confirmed transition. Only when the run reached the storage does it write the
  choice under `legacy-creature-visuals` and reload the page; otherwise nothing is switched and
  the panel shows why. After the reload, "Continuar" resumes the same run. This
  key is outside the run keys. Saves never store the visual (only names, ids, levels, items and
  positions), so neither switching visuals nor reverting changes or migrates a save.
- **For good:** remove the creature from `RIG_ATLAS_MIGRATIONS` and register it with its legacy
  visual again (`SvgSpritesheetCreatureVisualDefinition.character(name)`, or the default LPC
  sheet for a monster). Its legacy file never left `public/`. The rest of the catalog is not
  affected. A creature registered with `rigAtlasVisualOrDefault(name)` (the skeleton, Banguela) falls back to
  the default sheet on its own, so removing the entry is the whole reversal.

## Scale changes on the feet line

The atlas JSON declares the feet row (`meta.feet`); the game hands it to the creature
(`setVisualFeetRow`). A visual scale change, such as the skeleton's Slam, keeps the feet on the
ground through `Creature.anchorScaleOnFeet`. The origin follows the scale and the body offset
compensates it, so the position, the body and the hitbox stay where they would be without the
anchoring (`src/game/creature/visual/FeetAnchor.ts`). Legacy sheets declare no feet row and keep
scaling around the origin.
