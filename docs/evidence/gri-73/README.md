# GRI-73: Jacrost migrated to the rig atlas, with a new portrait

Branch `feat/gri-73-migrar-jacrost-para-o-atlas-do-rig-2d-co`. The process is in
`docs/creature-rig.md` and the migration criteria in `docs/evidence/gri-36/README.md`.

The raw data comes from three sources:

- `jacrost-check.json`, written by `jacrost-check.mjs` (`run-in-docker.sh`), from three runs, one per
  section (`GF_ONLY=preview`, `GF_ONLY=load`, `GF_ONLY=battle`; their times are under `runs`): with the
  26 atlases of main, one browser through all three sections runs out of memory on this machine.
  The script is adapted from the GRI-61 one, which stays untouched;
- `jacrost-check-cost.json`, from a dedicated run of the cost and reversal section
  (`GF_ONLY=cost GF_COST_SECONDS=100`);
- the jacrost row of `docs/evidence/gri-36/inventory.json`, written by `pnpm atlas:creatures` (its
  `loadTime` comes from `docs/evidence/gri-36/load-times.json`).

| Creature | Replaces | What it tests |
| --- | --- | --- |
| Jacrost | `characters/jacrost.svg` (standard SVG layout, 576x1280) and `portraits/jacrost.webp` | The third character replacing a standard SVG sheet (atlas written as `characters/jacrost.{png,json}`, next to the SVG), and the first whose `RIG_ATLAS_MIGRATIONS` entry alone reverts him for good. Ranged frost caster: a `Snowball` on every attack and Protective Frost (shield on the allies, Freeze on the enemies, midway through a storm that sweeps the board) |

## Owner decisions (plan v1)

- **D1, registration:** `rigAtlasVisualOrSvg("jacrost")`, the shared registry form that GRI-70 added
  for a character that replaced an SVG sheet (Rokmora). It first held as `rigAtlasVisualOrDefault("jacrost")
  ?? SvgSpritesheetCreatureVisualDefinition.character("jacrost")`; the merge with the base swapped it
  for the shared helper, with the same behavior. With the entry, it is the same as
  `migratedCreatureVisual` (atlas, or the SVG when the debug menu chose it). Without it, the SVG comes
  back and the registry keeps loading: `migratedCreatureVisual` would throw there and stop the whole
  catalog.
- **D2, attack choice:** `Jacrost.getAttackingAnimation` alternates `attacking1`/`attacking2` per unit
  (`attackVariantAt`), with either visual, without drawing from the gameplay RNG. Compared with the
  previous version, a run with Jacrost draws one random number less per attack; saves do not store
  the generator, so nothing to migrate.
- **D3, poses:** the generic humanoid clips (SVG timing) with Jacrost's own frost layered on them.

The branch integrates `origin/main` up to GRI-56 (Helyna), GRI-63 (Rukia), GRI-64 (Ymir), GRI-70 (Rokmora) and GRI-72 (Yue): the
catalog, the migration list and the guide keep every entry of the base, Jacrost is added next to them,
and the version goes from 1.44.0 (base) to 1.45.0. The atlas, the inventory and all the evidence
here were regenerated after that merge.

## Identity and timing

Kit taken from `jacrost.svg` and kept in every clip and view (the legacy sheet has no weapon and no
gear that comes and goes between clips): spiky white hair with the two side spikes, pale peach skin,
navy eyes, pearl-white tunic shaded in blue-grey with open triangular sleeves, gold belt (darker from
behind), blue-grey legs and brown shoes. Frost effects of the legacy rows: the cyan casting shadow
(`shadow-cast`) under every attack and the channel, a bolt gathered at the chest and thrown in the
first strike (with the frost beam toward the target on the impact frame, in each direction: down
in front, up from behind, ahead in profile), a large orb raised over the head and brought down as an ice star in the second, and an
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
strike, then the strike held one more tick without the beam (as in the legacy row, where the beam of
frame 5 gives way to the ball alone on frame 6), follow and recover; `attacking2` has ready, gather and raise (orb over
the head) before the release (held 2 ticks), then recover. Nothing goes below the feet line
(`PilotAtlases.test.ts`, every frame).

## 1. Comparison in the preview (5 actions x 4 directions, pause, frame by frame)

- `/preview/creature-jacrost` shows the SVG and the atlas side by side in the five actions and four
  directions: 20 + 20 animations, all frames present; stepping moved the paused animations
  (2/8 → 7/8); realign put every sprite on frame 1; "Ir ao impacto" put 16/16 attack sprites on
  their impact frame.
- `/preview/creature-pilotos` shows the 26 atlases of the preview manifest (520 animations,
  208/208 attack sprites on their impact frame), Jacrost among them.
- The expected sources come from the preview's own manifest (`findPreviewAsset` + `compareSources`,
  imported from the running preview), not from a list in the script: every source must show the five
  actions in the four directions once each, the view must show exactly those sources, and Jacrost's
  sources (`preview-compare-legacy-jacrost` and `preview-compare-atlas-jacrost` in his view, the atlas
  among the pilots) must be among them by name.

Captures: `preview-jacrost-{1x,2x,4x}.webp`, `preview-jacrost-stepped.webp`,
`preview-jacrost-impact.webp` and `preview-pilotos-1x.webp`. On the impact frame of `attacking1` both
columns show the beam leaving toward the target; the atlas beam is shorter than the legacy one, which
runs to the edge of the 64x64 cell: the atlas keeps it inside the frame and fading above the feet line
in the front view. Headless SwiftShader draws only the left 1,820 px of the 4,096 px wide pilots canvas,
so the pilots capture is cropped to that area; with 26 atlases Jacrost falls outside it, and the
pilots view is proven by the per-source checks above. `contact-sheet-1x.webp` holds every pose of the
atlas at 1x.

## 2. Fights with migrated and legacy creatures

Vite dev server inside `mcr.microsoft.com/playwright:v1.65.1-noble`; creatures built through the game
registries: Jacrost x2, Dranho, Iago, Arthas (LPC) and Fandral (LPC) against Skeleton x2, Zombie,
Armored Skeleton (LPC) and Slime (procedural), stepped with `Game.headlessStep`.

| Check | Result |
| --- | --- |
| Texture / initial frame | Jacrost: his own key `jacrost` on `idle_down_0`, page 724x336 |
| Sprite size and origin | 64x64, origin 0.5, 0.75 for every unit |
| Arcade body | 64x64 @0,0 when created and in every frame of the fight |
| Depth | drawn at the depth of his grid row in 66/66 samples |
| Repeated units | 1 texture and 20 animation definitions per migrated creature; adding Jacrost, Iago, Dranho, Skeleton and Zombie adds nothing |
| Errors | no missing-frame, texture or HTTP error |

**Attacks and Protective Frost in a real round** (`jacrost-check.json` → `battle.attacks`): one atlas
Jacrost and Iago against a skeleton and a zombie with a large health pool. Nothing on Jacrost is
replaced; the script only watches. While stepping, `Date.now()` follows the stepped clock: Phaser's
tweens read the wall clock, which SwiftShader stretches by the render time.

| Attack | Strike | Landed (state, frame/impact) | Snowball leaves from | Jacrost at | Hit |
| --- | --- | --- | --- | --- | --- |
| 1 | attacking1 | fighting, 5/5 | 383, 531 | 383, 531 | cold, −11 |
| 2 | attacking2 | fighting, 4/4 | 383, 531 | 383, 531 | cold, −10 |
| 3 | attacking1 | fighting, 5/5 | 383, 531 | 383, 531 | cold, −10 |
| 4 | attacking2 | fighting, 4/4 | 383, 531 | 383, 531 | cold, −12 |

Protective Frost (`battle.attacks.storms`):

| Check | Result |
| --- | --- |
| Cast | in `fighting`, step 107 |
| Storm lands | step 161, 900 ms after the cast, in `fighting` |
| Impact phase | the storm's own sweep tween (the counter tween `castAbility` added, told apart from the other units' tweens) stands at value 0.5 and progress 0.5 of its 1,800 ms: midway. The script fails outside a window around the middle, on the tween and on the elapsed time |
| Shields | Jacrost 0 → 26 at (383, 531), Iago 0 → 20 at (422.8, 436.9) |
| Shield FX | two `magic_shield` sprites built by the storm, at (383, 531) and (422.8, 436.9): one on each ally (the script requires one per ally, within 1 px) |
| Freeze | skeleton and zombie frozen |

The class
plays no casting loop during the storm (it never did with the SVG either); the atlas casting clip
serves the preview.

Capture: `battle-jacrost.webp`, taken while the round is in `fighting`, with the two atlas Jacrosts
next to Dranho, Iago, the atlas skeletons and zombie, and the LPC Arthas, Fandral and Armored Skeleton.

## 3. Memory, frames, download and load time

| Creature | Legacy page (RGBA) | Atlas page (RGBA) | Ratio | Legacy download | Atlas download (PNG + JSON) | Frames (legacy / atlas played) | Unique frames | Load time, median of 7 (legacy → atlas) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Jacrost | 576x1280 = 2,880 KiB | 724x336 = 950 KiB | 0.330 | 57,787 B | 287,917 B (PNG 238,885) | 128 / 136 | 116 | 414 ms → 195 ms |

- **Memory:** texture memory drops by 67% (the SVG is rasterized at the full 576x1280 page).
- **Download:** it grows by about 230 KB (the SVG is vector text); the atlas stays under the ~300 KB
  budget of the migration criteria.
- **Frames:** the SVG plays 128 frames (2 + 9 + 8 + 6 + 7 in 4 directions); the atlas plays 136 (idle
  holds 2 poses for 2 ticks each, at the same loop length) from 116 unique rectangles.
- **Load time:** measured as in GRI-36, through the game's own definition in a probe scene with
  cache-busting URLs. The samples are noisy on this machine (legacy 0.26 to 0.51 s, atlas 0.01 to
  0.46 s; the fastest atlas sample is likely served from a browser cache despite the cache-busting
  query); the atlas makes two requests (PNG and JSON), the SVG one, which the browser rasterizes.

### Cost in battle

6 Jacrosts against Skeleton x3, 100 s per scenario, damage disabled, snowballs not fired
(projectiles cost the same with both visuals); only consecutive frames in `fighting` with the whole
roster alive count.

| Scenario | Measured frames (one contiguous segment) | Step + render CPU median / p95 | Frame interval median / p95 |
| --- | --- | --- | --- |
| Jacrost x6, atlas | 311 | 1.4 / 9.6 ms | 308 / 479 ms |
| Jacrost x6, legacy | 479 | 1.2 / 4.4 ms | 194 / 311 ms |

Environment: headless Chromium 159 with WebGL on SwiftShader (software), AMD EPYC 9355P, 8 CPUs,
viewport 1600x1000. The frame interval reflects software rasterization, not the creatures; the CPU
medians differ by 0.2 ms. In this run the atlas frame interval and CPU p95 are higher than the
legacy ones; the previous runs of this branch (the atlas before the beam split) measured them equal
or lower, so this run does not show a stable difference on SwiftShader, and the p95 is not conclusive
here. Criterion 7 of GRI-36 stays **open**: measure the cost on a desktop browser with a GPU.

## 4. Returning to the old visual and portrait without touching saves

The debug menu switch "visual anterior (pilotos do rig)" now lists `jacrost (SVG)`. The script
switches Jacrost alone to his legacy visual, then back (`jacrost-check-cost.json` → `reversal`):

| Step | Floor / gold / lives | Team | Textures (dranho, iago, zombie, skeleton, jacrost) | Jacrost portrait | Run keys |
| --- | --- | --- | --- | --- | --- |
| Before the switch | 1 / 1 / 10 | jacrost, iago, dranho | 1004x230, 842x273, 830x241, 1229x152, 724x336 | `portraits/jacrost-rig.webp` | — |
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
  turns it red); each attack lands once on its impact frame; the frost beam part exists and is drawn
  in every view, and only the impact pose of `attacking1` turns it on; the portrait follows the visual; the
  skin draws the same kit in every view; the legacy SVG plays its own rows and impact frames; a saved
  Jacrost comes back identical with either visual.
- `__tests__/game-creatures/JacrostMigrationRemoval.test.ts`: reverting for good (section 4). The
  entry is taken out of the real `RIG_ATLAS_MIGRATIONS`, so the real `characterPortraitPath` (the one
  `CharacterAvatar` calls), `rigAtlasMigration` and `creatureVisualChoice` run unchanged. Mutation:
  making `characterPortraitPath` ask `creatureVisualChoice` before checking the migration turns the
  portrait case red.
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

# One run per section, each in its own new directory under a directory created for this collection
# only (`mktemp -d`), so no file of an earlier collection can be published: every run writes
# jacrost-check.json, and one browser through preview, load and battle runs out of memory with the
# 26 atlases of main. `set -e` stops at the first failing command (directory or container), before
# anything is joined or copied.
set -e
RUN=$(mktemp -d /tmp/opencode/gri73-evidence-XXXXXX)
run_section() {  # run_section <section> [extra docker args...]
  section=$1; shift
  mkdir "$RUN/$section" || return 1
  docker run --rm --ipc=host -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw \
    -v "$RUN/$section":/out -e GF_ONLY=$section "$@" \
    mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-73/run-in-docker.sh || return 1
}
run_section preview
run_section load
run_section battle
run_section cost -e GF_COST_SECONDS=100

# Published files: the three first runs joined into jacrost-check.json, the cost run as is.
node docs/evidence/gri-73/merge-sections.mjs "$RUN/preview" "$RUN/load" "$RUN/battle"
cp "$RUN/cost/jacrost-check.json" docs/evidence/gri-73/jacrost-check-cost.json
```

After a new load run, copy its medians, time and atlas hashes (`load` → `files`) into the jacrost row
of `docs/evidence/gri-36/load-times.json` and run `pnpm atlas:creatures`, which copies them into the
inventory (`RigLoadTimes.test.ts` checks that both match the committed atlas).
