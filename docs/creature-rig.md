# 2D creature rig and atlas export (GRI-35)

Creatures can be animated offline with a reusable 2D rig and exported to a PNG + JSON atlas.
The game only plays the pre-rendered frames through `JsonAtlasCreatureVisualDefinition`. No
skeleton is computed during combat. Dranho is the first creature made this way.

| Item | Path |
| --- | --- |
| Rig engine (pure, Node + Vitest) | `scripts/creature-rig/` (`types`, `skeleton`, `compose`, `outline`, `clips`, `atlasJson`, `reference`, `creatures`) |
| Exporter | `scripts/build-creature-atlases.ts` |
| Humanoid rig and pose library | `assets-src/creatures/rig/humanoid.ts`, `assets-src/creatures/rig/poses.ts` |
| Dranho skin and art | `assets-src/creatures/dranho/dranho.skin.ts`, `assets-src/creatures/dranho/parts/*.svg` |
| Generated atlas (committed) | `public/assets/spritesheets/characters/dranho.{png,json}` |
| Size inventory and battle evidence | `docs/evidence/gri-35/` |

`assets-src/` is outside the Docker context and the build, so the sources never ship.

## Commands

```sh
pnpm atlas:creatures                          # regenerate every rigged creature and the inventory
pnpm atlas:creatures --only dranho            # one creature (inventory untouched)
pnpm atlas:creatures --check                  # regenerate in memory and compare with the committed PNG/JSON
pnpm atlas:creatures --sheet /tmp/opencode/x  # also write contact sheets (1x and 4x nearest) to inspect the art
```

`sharp` (devDependency) rasterizes the SVG. Node 24+ runs the TypeScript directly, so the rig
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
  purple robe and hood, gold runes and trim, arcane glow on the hands.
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

1. It validates the clips against the visual they replace. The reference is
   `SvgSpritesheetLayout.ts`, read through `scripts/creature-rig/reference.ts`:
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

## Adding the next creature

1. Create `assets-src/creatures/<name>/parts/*.svg`. Draw one `<g id>` per part and view over the
   humanoid rest pose (see the Dranho files for the joints), plus the gradients.
2. Create `<name>.skin.ts`: parts, draw order per view, outline, palette and clips. Reuse
   `HUMANOID_CLIPS` or write clips with the same timing rules.
3. Add the creature to `CREATURE_RIGS` in `scripts/creature-rig/creatures.ts`.
4. Run `pnpm atlas:creatures --sheet /tmp/opencode/<name>`, inspect the sheets, then run
   `pnpm atlas:creatures` and commit the PNG, the JSON and the inventory.
5. Register it with `JsonAtlasCreatureVisualDefinition.character("<name>", "idle_down_0")`.
6. Compare it in `/preview/creature-<name>`, then run `pnpm test`.
