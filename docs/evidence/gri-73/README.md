# GRI-73: Jacrost migrated to the rig atlas, with a new portrait

Branch `feat/gri-73-migrar-jacrost-para-o-atlas-do-rig-2d-co`. The process is in
`docs/creature-rig.md` and the migration criteria in `docs/evidence/gri-36/README.md`.

The raw data comes from three sources:

- `jacrost-check.json`, written by `jacrost-check.mjs` (`run-in-docker.sh`, `GF_ONLY=preview,load,battle`).
  The script is adapted from the GRI-61 one, which stays untouched;
- `jacrost-check-cost.json`, from a dedicated run of the cost and reversal section
  (`GF_ONLY=cost GF_COST_SECONDS=100`);
- the jacrost row of `docs/evidence/gri-36/inventory.json`, written by `pnpm atlas:creatures` (its
  `loadTime` comes from `docs/evidence/gri-36/load-times.json`).

| Creature | Replaces | What it tests |
| --- | --- | --- |
| Jacrost | `characters/jacrost.svg` (standard SVG layout, 576x1280) and `portraits/jacrost.webp` | The third character replacing a standard SVG sheet (atlas written as `characters/jacrost.{png,json}`, next to the SVG), and the first whose `RIG_ATLAS_MIGRATIONS` entry alone reverts him for good. Ranged frost caster: a `Snowball` on every attack and Protective Frost (shield on the allies, Freeze on the enemies, midway through a storm that sweeps the board) |

## Owner decisions (plan v1)

- **D1, registration:** `rigAtlasVisualOrDefault("jacrost") ?? SvgSpritesheetCreatureVisualDefinition.character("jacrost")`.
  With the entry, it is the same as `migratedCreatureVisual` (atlas, or the SVG when the debug menu
  chose it). Without it, the SVG comes back and the registry keeps loading: `migratedCreatureVisual`
  would throw there and stop the whole catalog.
- **D2, attack choice:** `Jacrost.getAttackingAnimation` alternates `attacking1`/`attacking2` per unit
  (`attackVariantAt`), with either visual, without drawing from the gameplay RNG. Compared with the
  previous version, a run with Jacrost draws one random number less per attack; saves do not store
  the generator, so nothing to migrate.
- **D3, poses:** the generic humanoid clips (SVG timing) with Jacrost's own frost layered on them.

## Identity and timing

Kit taken from `jacrost.svg` and kept in every clip and view (the legacy sheet has no weapon and no
gear that comes and goes between clips): spiky white hair with the two side spikes, pale peach skin,
navy eyes, pearl-white tunic shaded in blue-grey with open triangular sleeves, gold belt (darker from
behind), blue-grey legs and brown shoes. Frost effects of the legacy rows: the cyan casting shadow
(`shadow-cast`) under every attack and the channel, a bolt gathered at the chest and thrown in the
first strike, a large orb raised over the head and brought down as an ice star in the second, and an
orb growing over the raised hands in the channel.

**Ground row:** the shadow of `jacrost.svg` sits at (32, 58), 2 px lower than the other standard SVG
creatures (56). The atlas keeps it: `JACROST_RIG` is the humanoid rig lowered by
`JACROST_GROUND_DROP`, the part art moves with it (`translate(0 2)` on each part) and the exporter
entry declares `JACROST_FEET` (`meta.feet` 32, 58). The preview shows both visuals on the same
yellow feet line.

| Clip | Legacy frames (SVG) | Atlas frames (ticks) | Impact (1-based) legacy → atlas |
| --- | --- | --- | --- |
| idle | 2 | 4 (2 poses x 2), same 0.67 s loop | — |
| walking | 9 | 9 | — |
| attacking1 | 8 | 8 | 5 → 5 |
| attacking2 | 6 | 6 | 4 → 4 |
| casting | 7 | 7 | — |

Anticipation and follow-through: `attacking1` has ready, wind-up (2 ticks) and charge before the
strike (held 2 ticks), then follow and recover; `attacking2` has ready, gather and raise (orb over
the head) before the release (held 2 ticks), then recover. Nothing goes below the feet line
(`PilotAtlases.test.ts`, every frame).

## 1. Comparison in the preview (5 actions x 4 directions, pause, frame by frame)

- `/preview/creature-jacrost` shows the SVG and the atlas side by side in the five actions and four
  directions: 20 + 20 animations, all frames present; stepping moved the paused animations
  (2/8 → 7/8); realign put every sprite on frame 1; "Ir ao impacto" put 16/16 attack sprites on
  their impact frame.
- `/preview/creature-pilotos` shows the 21 atlases (420 animations, 168/168 attack sprites on
  their impact frame), Jacrost among them.

Captures: `preview-jacrost-{1x,2x,4x}.webp`, `preview-jacrost-stepped.webp`,
`preview-jacrost-impact.webp` and `preview-pilotos-1x.webp`. Headless SwiftShader draws only the left
1,820 px of the 4,096 px wide pilots canvas, so the pilots capture is cropped to that area (Jacrost is
the ninth column); at 2x Jacrost falls outside it, so the pilots view keeps only the 1x capture and
its counts. `contact-sheet-1x.webp` holds every pose of the atlas at 1x.

## 2. Fights with migrated and legacy creatures

Vite dev server inside `mcr.microsoft.com/playwright:v1.65.1-noble`; creatures built through the game
registries: Jacrost x2, Dranho, Iago, Arthas (LPC) and Fandral (LPC) against Skeleton x2, Zombie,
Armored Skeleton (LPC) and Slime (procedural), stepped with `Game.headlessStep`.

| Check | Result |
| --- | --- |
| Texture / initial frame | Jacrost: his own key `jacrost` on `idle_down_0`, page 1036x226 |
| Sprite size and origin | 64x64, origin 0.5, 0.75 for every unit |
| Arcade body | 64x64 @0,0 when created and in every frame of the fight |
| Depth | drawn at the depth of his grid row in 80/80 samples |
| Repeated units | 1 texture and 20 animation definitions per migrated creature; adding Jacrost, Iago, Dranho, Skeleton and Zombie adds nothing |
| Errors | no missing-frame, texture or HTTP error |

**Attacks and Protective Frost in a real round** (`jacrost-check.json` → `battle.attacks`): one atlas
Jacrost and Iago against a skeleton and a zombie with a large health pool. Nothing on Jacrost is
replaced; the script only watches. While stepping, `Date.now()` follows the stepped clock: Phaser's
tweens read the wall clock, which SwiftShader stretches by the render time.

| Attack | Strike | Landed (state, frame/impact) | Snowball leaves from | Jacrost at | Hit |
| --- | --- | --- | --- | --- | --- |
| 1 | attacking1 | fighting, 5/5 | 383, 531 | 383, 531 | cold, −8 |
| 2 | attacking2 | fighting, 4/4 | 383, 531 | 383, 531 | cold, −11 |
| 3 | attacking1 | fighting, 5/5 | 383, 531 | 383, 531 | cold, −8 |
| 4 | attacking2 | fighting, 4/4 | 383, 531 | 383, 531 | cold, −8 |

Protective Frost: cast in `fighting` (step 103); the storm lands 900 ms later, midway through its
sweep (step 157): Jacrost's shield 0 → 23 and Iago's 0 → 25, skeleton and zombie frozen. The class
plays no casting loop during the storm (it never did with the SVG either); the atlas casting clip
serves the preview.

Capture: `battle-jacrost.webp`, taken while the round is in `fighting`, with the two atlas Jacrosts
next to Dranho, Iago, the atlas skeletons and zombie, and the LPC Arthas, Fandral and Armored Skeleton.

## 3. Memory, frames, download and load time

| Creature | Legacy page (RGBA) | Atlas page (RGBA) | Ratio | Legacy download | Atlas download (PNG + JSON) | Frames (legacy / atlas played) | Unique frames | Load time, median of 7 (legacy → atlas) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Jacrost | 576x1280 = 2,880 KiB | 1036x226 = 915 KiB | 0.318 | 57,787 B | 265,603 B (PNG 217,994) | 128 / 136 | 112 | 1,289 ms → 1,192 ms |

- **Memory:** texture memory drops by 68% (the SVG is rasterized at the full 576x1280 page).
- **Download:** it grows by about 208 KB (the SVG is vector text); the atlas stays under the ~300 KB
  budget of the migration criteria.
- **Frames:** the SVG plays 128 frames (2 + 9 + 8 + 6 + 7 in 4 directions); the atlas plays 136 (idle
  holds 2 poses for 2 ticks each, at the same loop length) from 112 unique rectangles.
- **Load time:** measured as in GRI-36, through the game's own definition in a probe scene with
  cache-busting URLs. The samples are noisy on this machine (legacy 0.69 to 1.88 s, atlas 0.80 to
  1.47 s); the atlas makes two requests (PNG and JSON), the SVG one, which the browser rasterizes.

### Cost in battle

6 Jacrosts against Skeleton x3, 100 s per scenario, damage disabled, snowballs not fired
(projectiles cost the same with both visuals); only consecutive frames in `fighting` with the whole
roster alive count.

| Scenario | Measured frames (one contiguous segment) | Step + render CPU median / p95 | Frame interval median / p95 |
| --- | --- | --- | --- |
| Jacrost x6, atlas | 96 | 4.8 / 87.5 ms | 1,013 / 1,580 ms |
| Jacrost x6, legacy | 101 | 5.2 / 77.0 ms | 972 / 1,416 ms |

Environment: headless Chromium 159 with WebGL on SwiftShader (software), AMD EPYC 9355P, 8 CPUs,
viewport 1600x1000. The frame interval reflects software rasterization, not the creatures; the CPU
medians differ by 0.4 ms, within the noise of this machine. Criterion 7 of GRI-36 stays **open**:
measure the cost on a desktop browser with a GPU.

## 4. Returning to the old visual and portrait without touching saves

The debug menu switch "visual anterior (pilotos do rig)" now lists `jacrost (SVG)`. The script
switches Jacrost alone to his legacy visual, then back (`jacrost-check-cost.json` → `reversal`):

| Step | Floor / gold / lives | Team | Textures (dranho, iago, zombie, skeleton, jacrost) | Jacrost portrait | Run keys |
| --- | --- | --- | --- | --- | --- |
| Before the switch | 1 / 1 / 10 | jacrost, iago, dranho | 1004x230, 842x273, 830x241, 1229x152, 1036x226 | `portraits/jacrost-rig.webp` | — |
| Legacy Jacrost (after reload) | 1 / 1 / 10 | same ids and levels | same, Jacrost **576x1280** | `portraits/jacrost.webp` | identical |
| Back to atlas (after reload) | 1 / 1 / 10 | same | same as before | `portraits/jacrost-rig.webp` | identical; legacy key removed |

Only Jacrost changes visual; the other migrated creatures keep their atlas. Captures:
`reversal-legacy.webp` and `reversal-atlas.webp`.

**Reverting for good:** remove `{ name: "jacrost", ... }` from `RIG_ATLAS_MIGRATIONS`, and nothing
else (D1). `JacrostMigrationRemoval.test.ts` loads the registry with the entry removed: Jacrost is on
his SVG with its rows and impact frames, his portrait is `portraits/jacrost.webp`, and the other
migrated characters keep their atlas. `characters/jacrost.svg` and `portraits/jacrost.webp` never
left `public/`.

## 5. Portrait: old × new at the UI sizes

Exported from the same rig (`pnpm atlas:creatures`, GRI-87): the first `idle` pose (`idle_0`), `front`
view, 36 px crop at 14,9 (`skin.portrait.crop`: the open sleeves reach the bottom corners of the
default crop), 1 px contour, transparent background, lossless WebP at `portraits/jacrost-rig.webp`.
`--check` compares its pixels with the generator.

- `portrait-sizes.webp`: old portrait (top row) and new portrait (bottom row) at 64, 48, 35, 30 and
  20 px over the avatar background, plus the round 48 px avatar of the record history.
- `portrait-rig-4x.webp`: the portrait at 4x (nearest) over a checkerboard.

**Reading:** the new portrait keeps the identity of the atlas: white spikes, pale face with navy eyes,
the pearl tunic with its collar and the gold belt with buckle. The face stays centered and readable
down to 20 px, and the round avatar keeps the hair and the face whole. The old portrait draws him with
a smooth white cap instead of the spikes, which the sprite and the new portrait share.

## Tests

- `__tests__/game-creatures/JacrostRigAtlas.test.ts`: paths and registration; `meta.creature`,
  `meta.legacy` and 64x64 source frames in every action and direction; frame counts and impact frames
  equal to `SvgSpritesheetLayout` (derived from the layout, no literals) and loops within one tick;
  the animations the game creates match the atlas; repeated units add nothing; strikes alternate per
  unit without calling the gameplay RNG (mutation: going back to `super.getAttackingAnimation()`
  turns it red); each attack lands once on its impact frame; the portrait follows the visual; the
  skin draws the same kit in every view; the legacy SVG plays its own rows and impact frames; a saved
  Jacrost comes back identical with either visual.
- `__tests__/game-creatures/JacrostMigrationRemoval.test.ts`: reverting for good (section 4).
- `PilotAtlases.test.ts` covers the committed PNG + JSON. Its SVG feet check now also reads a shadow
  named just `shadow` (as in `jacrost.svg`).

## Pending

- Criterion 7 of GRI-36: the cost (and the load time) on a desktop browser with a GPU. Everything
  here ran on SwiftShader.
- The visual check of the preview, the fight and the avatars by the owner in the running preview
  (the captures above come from headless Chromium).

## How to reproduce

```sh
pnpm atlas:creatures --check
pnpm atlas:creatures --only jacrost --sheet /tmp/opencode/jacrost   # contact and portrait sheets
pnpm test
docker run --rm --ipc=host -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <out>:/out \
  -e GF_ONLY=preview,load,battle mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-73/run-in-docker.sh
# -e GF_ONLY=cost -e GF_COST_SECONDS=100 for the cost and reversal run (saved as jacrost-check-cost.json)
```
