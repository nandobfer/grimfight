# GRI-60: Frank migrated to the rig atlas, with a new portrait

Branch `feat/gri-60-migrar-frank-para-o-atlas-do-rig-2d-com`. The process is in
`docs/creature-rig.md` and the migration criteria in `docs/evidence/gri-36/README.md`.

The raw data comes from three sources:

- `frank-check.json`, written by `frank-check.mjs` (`run-in-docker.sh`). The script is adapted
  from the GRI-38 one, which stays untouched;
- `portraits-check.json`, written by `portraits-check.mjs` (adapted from GRI-87);
- the Frank row of `docs/evidence/gri-36/inventory.json`, written by `pnpm atlas:creatures`.

| Creature | Replaces | What it tests |
| --- | --- | --- |
| Frank | `characters/frank.png` (LPC layout, 832x3456) and `portraits/frank.webp` | First playable character to replace an LPC sheet (the atlas must not overwrite `frank.png`), and first class with an attack animation of its own (`attacking`, thrust row, impact on frame 6). Melee, mana locked, Life Drain on every third attack |

## What changed outside the art

- **Atlas paths.** A character atlas used to be `characters/<name>.{png,json}`, which would
  overwrite the LPC `frank.png`. One pure function, `rigAtlasPaths(migration)`
  (`CreatureVisualMigration.ts`), gives `characters/frank-rig.{png,json}` to the exporter
  (`characterPaths("frank", "lpc", { attacks })`), to the game (`JsonAtlasCreatureVisualDefinition`,
  through `migratedCreatureVisual`) and to the tests. Dranho, Iago and the monsters keep their paths.
- **Attack contract.** The exporter only writes the five standard actions. Frank's class played an
  `attacking` animation of its own, so the row moved into the standard contract:
  - `FRANK_ATTACK_ROW` / `FRANK_ATTACK_ROWS` (`src/game/creature/classes/FrankAttack.ts`, no
    dependencies) are the LPC thrust row with the class's impact frame, for both attacks;
  - the class no longer plays an `attacking` animation of its own: it picks `attacking1`/`attacking2`
    like the others, alternating them (`AttackVariant`) instead of drawing them, so the visual
    choice never consumes the gameplay RNG that also rolls the loot. On the legacy sheet, `extractAttackingAnimation` builds both from that row and sets
    each impact frame, so the legacy Frank still plays the same single strike;
  - the atlas has two strikes (a reaching grab with the near hand and a hook with the other fist).
    Both land at the row's impact moment: `lpcTimingReference(FRANK_ATTACK_ROWS)` makes the
    exporter refuse any other timing;
  - the atlas JSON names the rows in `meta.legacy.attacks`. The preview plays it in both legacy
    attack cells, and the inventory counts it once.
- **Registration.** `CharacterRegistry.register("frank", Frank, rigAtlasVisualOrDefault("frank"))`.
  Without the `RIG_ATLAS_MIGRATIONS` entry it falls back to the default LPC sheet.

This shape is the one Vania (GRI-58) already uses on `main`: `LpcAttackRows`, `rigAtlasPaths`,
`characterPaths(name, "lpc", { attacks })` and `meta.legacy.attacks`. The branch was merged with
`main` after the first evidence round; the atlas PNG is unchanged and only `meta.legacy` of
`frank-rig.json` changed (`attackRow` became `attacks`).

## 1. Comparison in the preview (5 actions x 4 directions, pause, frame by frame)

- `/preview/creature-frank` shows the legacy LPC sheet and the atlas side by side. The legacy
  attack cells play the thrust row the class plays (checked: every legacy attack cell starts on
  frame 52 + 13 x direction). The legacy casting cell shows "sem animação", as on the zombie.
- `/preview/creature-pilotos` now shows the five atlases: Dranho, Iago, Zombie, Skeleton and Frank.

| View | Compared animations (legacy + atlas) | Attack sprites on their impact frame after "Ir ao impacto" |
| --- | --- | --- |
| frank | 16 + 20 (no casting on LPC) | 16/16 (legacy and atlas both on 6/8) |
| pilotos | 0 + 100 | 40/40 |

The script also checks that every compared animation has all of its frames, that stepping moves
the paused animations and that realigning puts every sprite back on frame 1.

**Captures:** `preview-frank-1x.webp` (real scale), `preview-frank-2x.webp`,
`preview-frank-impact.webp` (2x, on the impact), `preview-frank-stepped.webp`,
`preview-pilotos-1x.webp` and `preview-pilotos-impact.webp`. The pilots view stops at 2x: five
atlases at 4x are too heavy for the software renderer of the check.

**Artistic reading at game size (1x and 2x):**

| | Frank |
| --- | --- |
| Identity | Pale yellow-green skin, a tall flat-topped head with a thin black crown of hair and a stitched forehead, iron bolts sticking out on both sides of the neck, ice-blue eyes under a heavy brow and a dark green-blue contour (`#101925`). The palette is sampled from `frank.png`. He wears torn, bloody morgue clothes: a dirty pale linen shirt with a ragged hem, ripped open over the stitched chest (a diagonal rip across the back), ragged short sleeves above the elbow, dark blue-grey trousers with a rope belt, torn off at mid-shin, and dark red blood splats with drips. The outfit is drawn inside the body parts, so every clip and direction wears it; the pale shirt and dark trousers keep him apart from the zombie's brown rag and purple-grey pants |
| Weight transfer | Heavy and upright, which contrasts with the hunched zombie: a stomping walk with locked knees, a strong hip sway and stiff arms. In the strikes the pelvis moves back on the wind-up and forward on the hit, with a stepping leg (`plantFeet`) |
| Anticipation | Grab: the near arm draws back for 4 ticks (2 + 2) before it lunges. Hook: the other fist coils behind the shoulder with the guard up, also for 4 ticks |
| Impact | A cyan-white jolt at the hand (the drained life), then a follow-through with the arm still extended and a recovery. Facing away (up), the jolt sits on the raised striking hand beside the head and is drawn over the body, so both up impacts show it (`preview-frank-impact.webp`) |
| Readability at 1x | Head, bolts and arms read in every direction. In the front view the strikes go toward the camera, so the arm crosses the chest and the jolt marks the hit |
| Feet | No limb goes below the feet line (checked on every frame by `PilotAtlases.test.ts`) |

**Known limits of the art:**

- The legacy LPC head is bigger in proportion; the atlas head is a little smaller so the arms and
  bolts fit the 64x64 frame with the contour.
- The legacy LPC idle (frame 286) has only two frames and stands lower in the frame, as on the
  zombie and the skeleton (`LEGACY_LPC_FEET_ROW` 61 against the rig pivot 56).
- The casting loop is new (the LPC sheet has no casting row), like on the zombie: fists raised and
  sparks between the bolts. Frank's mana is locked, so the game never plays it today.

## 2. Fights with migrated and legacy creatures

The script runs on the Vite dev server inside `mcr.microsoft.com/playwright:v1.65.1-noble`, and the
creatures are built through the game registries: Frank x2, Dranho, Iago, Arthas and Fandral against
Skeleton x2, Zombie, Armored Skeleton (LPC) and Skeleton Necromancer (LPC).

| Check | Result |
| --- | --- |
| Texture / initial frame | Frank: his own key `frank` on `idle_down_0`, page 1074x208 |
| Sprite size and origin | 64x64, origin 0.5, 0.75 for every unit |
| Arcade body | Frank: exactly 64x64 @0,0 when created and in every frame of the fight |
| Depth | Frank is drawn at the depth of his grid row in 63/63 samples |
| Animations played | idle, walking, attacking1 and attacking2. No missing-frame or texture warning |
| Repeated units | 1 texture and 20 animation definitions for each migrated creature. Adding Frank, Iago, Dranho, Skeleton and Zombie adds nothing |
| Frank attacking1 / attacking2 (controlled, his attack speed) | 800 ms / 800 ms (expected 800 ms). landAttack fires once each, on frame 6/8 at 500 ms, the frame the legacy class used |
| Life Drain | Measured in the fight (state `fighting`): Frank is placed one cell from a skeleton (in attack range) with half his health and attacks it three times through the game's attack path. Only hits whose attacker is this Frank are recorded; the other fighters keep hitting the skeleton normally. Each attack lands exactly one basic hit of his, on the impact frame 6 (skeleton 150 -> 135 -> 121 -> 106). On the third one the drain follows on the same frame: the skeleton loses health (106 -> 89), the real `onHitFx` call creates an active, visible `PoisonHit` on the skeleton's position, the damage number `18` appears on it, and Frank is healed (250 -> 268). The script keeps the instance created inside the drain's own `takeDamage` call, so a later hit from another fighter cannot replace it. No texture or animation added. `life-drain.webp` is rendered from that exact state (Frank on frame 6, that same `PoisonHit` still active and visible) before the simulation resumes |

Vitest repeats these checks on the Phaser stub:

- `__tests__/game-creatures/FrankRigAtlas.test.ts`: the row reuses the LPC thrust row and lands
  later than the LPC default; the class picks `attacking1`/`attacking2`; the atlas impacts land
  once; the Life Drain fires on every third landed attack; the legacy sheet plays the thrust row in
  both attacks with the class's impact frame; a saved Frank comes back identical with either visual;
- `__tests__/game-creatures/FrankMigrationRemoval.test.ts`: with the entry removed, the character
  registry still loads and Frank is on his LPC sheet, thrust row and old portrait, while the other
  migrated characters keep their atlas;
- `PilotsCombatFlow.test.ts` and `CreatureAnimationSharing.test.ts` (Frank joins through
  `RIG_ATLAS_MIGRATIONS`): impact once on the declared frame, shared definitions, repeats add nothing.

Capture: `battle-frank.webp`, taken 2.5 s into the round while the scene is still in `fighting`.

## 3. Memory, frames, download and load time

| Creature | Legacy page (RGBA) | Atlas page (RGBA) | Ratio | Legacy download | Atlas download (PNG + JSON) | Frames played (atlas) | Unique frames | Load time, median of 7 (legacy -> atlas) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Frank | 832x3456 = 11,232 KiB | 1074x208 = 873 KiB | 0.078 | 237,613 B | 271,014 B (PNG 221,626) | 144 | 112 | 996 ms -> 1414 ms |

The inventory (`docs/evidence/gri-36/inventory.json`, row `frank`) holds these numbers.

**Reading:**

- **Memory:** texture memory drops by about 92% (11.2 MiB to 0.87 MiB).
- **Download:** it grows by about 33 KB (the torn, bloody clothes added detail), and the atlas stays
  under the 300 KB budget of the migration criteria.
- **Frames:** the legacy class plays 76 frames (idle, walking and the thrust row once, no casting).
  The atlas plays 144 frames from 112 unique rectangles.
- **Load time:** measured as in GRI-36/GRI-38 (the game's own definition in a probe scene,
  cache-busting URLs, a sample counts only once the creature can animate). The atlas makes two
  requests (PNG and JSON). On this shared, software-rendered machine the difference changes sign
  and size between runs (one run had the atlas slightly faster, this one about 400 ms slower under
  a load average above 20). The samples are in `frank-check.json` → `load`.

### Cost in battle

The fixed fight is run once with the atlas and once with the legacy sheet, switched through the
debug menu: 6 Franks against 3 Skeletons, damage disabled, and only consecutive frames in `fighting`
with the whole roster alive count.

The machine running the checks is shared, and on a busy run the 20 s window of GRI-38 gave fewer
frames than the 60 the script asks for, so the cost runs with a 240 s window
(`GF_COST_SECONDS=240`, `frank-check.json` → `cost`, no problems).

On this round the playwright container was killed from outside several times mid-run (exit 137,
with other branches checking on the same daemon), so the evidence ran in two containers on the
same commit: `GF_ONLY=preview,load,battle` and `GF_ONLY=cost` (cost and reversal), then
`GF_SKIP_FRANK=1` for the portraits. `frank-check.json` joins the first two (`runs` lists both
timestamps); both had no problems.

| Scenario | Measured frames (one contiguous segment) | Step + render CPU median / p95 | Frame interval median / p95 |
| --- | --- | --- | --- |
| Frank x6, atlas | 251 | 4.1 / 67 ms | 892 / 1709 ms |
| Frank x6, legacy | 174 | 4.8 / 66.3 ms | 1287 / 2323 ms |

Environment: headless Chromium 159 with WebGL on SwiftShader (software), AMD EPYC 9355P, 8 CPUs,
viewport 1600x1000, on a machine shared with other checks. As in GRI-36 and GRI-38, the frame
interval reflects software rasterization and the load of the machine, not the creatures. Criterion
7 of GRI-36 stays **open**: measure the cost on a desktop browser with a GPU.

## 4. Returning to the old visual without touching saves

The debug menu switch "visual anterior (pilotos do rig)" now lists `frank (LPC)`. The script
switches Frank alone to his legacy sheet and then back:

| Step | Floor / gold / lives | Team | Textures (dranho, iago, zombie, skeleton, frank) | Run keys |
| --- | --- | --- | --- | --- |
| Before the switch | 1 / 1 / 10 | dranho, frank, iago | 1004x230, 842x273, 830x241, 1229x152, 1074x208 | — |
| Legacy Frank (after reload) | 1 / 1 / 10 | same ids and levels | 1004x230, 842x273, 830x241, 1229x152, **832x3456** | identical |
| Back to atlas (after reload) | 1 / 1 / 10 | same | 1004x230, 842x273, 830x241, 1229x152, 1074x208 | identical; legacy key removed |

Only Frank changes visual; the other migrated creatures keep their atlas. Captures:
`reversal-legacy.webp` and `reversal-atlas.webp`.

**Reverting for good:** remove `{ name: "frank", ... }` from `RIG_ATLAS_MIGRATIONS`, and nothing
else. `rigAtlasVisualOrDefault("frank")` then registers the default LPC sheet; the class still
plays the thrust row with its impact frame, and the avatar shows `portraits/frank.webp`.
`FrankMigrationRemoval.test.ts` covers this path. `characters/frank.png` and `portraits/frank.webp`
never left `public/`.

## 5. Portrait

`portraits/frank-rig.webp` (64x64, transparent background, 1 px contour, lossless WebP) is exported
by `pnpm atlas:creatures` from the same rig, from the first idle pose (`idle_0`) in the front view,
with no portrait pose of its own. The resting arms hang along the body, so the round avatar keeps
head, shoulders and chest (the torn shirt with the open rip and the blood splat on the shoulder); the skin only sets a crop (`{ x: 13, y: 8, size: 38 }`), because the
broad shoulders painted the bottom corners of the default crop, which the round avatar cuts.

- `frank-portrait-4x.png`: the rig portrait at 4x over a checkerboard.
- `frank-portrait-sizes.png`: the legacy portrait (top; the legacy file is 34x34) and the rig
  portrait (bottom) at 64, 48, 35, 30 and 20 px and in the round 48 px avatar of the record history.
  Head, bolts and eyes stay readable down to 20 px.

`portraits-check.mjs` spawns Frank and Iago and fills the record history with Frank, Iago and
Rodolfo, then switches Frank to the legacy visual and back (result: no problems):

| Visual | Trait tooltip (30 px) / HUD | Record history (round 48 px) |
| --- | --- | --- |
| Atlas | `frank-rig.webp` (`atlas-traits.webp`, `atlas-hud.webp`) | `frank-rig.webp`, `iago-rig.webp`, `rodolfo.webp` (`atlas-history.webp`) |
| Legacy (debug menu) | `frank.webp` (`legacy-traits.webp`, `legacy-hud.webp`) | `frank.webp`, `iago-rig.webp`, `rodolfo.webp` (`legacy-history.webp`) |
| Back to atlas | `frank-rig.webp` (`restored-traits.webp`) | — |

## How to reproduce

```sh
pnpm atlas:creatures --check
pnpm test
docker run --rm --ipc=host -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <out>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-60/run-in-docker.sh
# GF_ONLY=preview|load|battle|cost runs one section of frank-check.mjs (debugging);
# GF_SKIP_FRANK=1 or GF_SKIP_PORTRAITS=1 skips one script
```
