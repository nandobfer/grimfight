# GRI-65: Chichi migrated to the rig atlas, with a new portrait

Branch `feat/gri-65-migrar-chichi-para-o-atlas-do-rig-2d-com`. The process is in
`docs/creature-rig.md` and the migration criteria in `docs/evidence/gri-36/README.md`.

The raw data comes from three sources:

- `chichi-check.json`, written by `chichi-check.mjs` (`run-in-docker.sh`). The script is adapted
  from the GRI-38 one, which stays untouched;
- the Chichi row of `docs/evidence/gri-36/inventory.json`, written by `pnpm atlas:creatures`;
- `chichi-portrait-sizes.png` and `chichi-portrait-4x.png`, written by
  `pnpm atlas:creatures --sheet`.

| Creature | Replaces | What it tests |
| --- | --- | --- |
| Chichi | `characters/chichi.png` (LPC layout, 832x3456) | First **character** migrated from an LPC sheet: the atlas needs its own output next to the legacy PNG. Unarmed melee fighter whose ability summons a translucent copy of herself (Ki Clone) |

## Character atlas next to an LPC sheet

Character atlases used to be written to `characters/<name>.{png,json}`, which would overwrite
`characters/chichi.png`, the sheet the reversal plays. `rigAtlasPaths`
(`CreatureVisualMigration.ts`) now resolves the paths of every migrated creature from its
`RIG_ATLAS_MIGRATIONS` entry. A character that replaced an LPC sheet writes
`characters/<name>-rig.{png,json}`. The exporter (`lpcCharacterPaths`), the game
(`JsonAtlasCreatureVisualDefinition.migrated`) and the tests use the same function. Dranho and Iago
keep their paths: `--check` stays green for every earlier atlas, byte for byte.

The preview lists the `chichi-rig` atlas under its `meta.creature`, so the route stays
`/preview/creature-chichi` (`separateRenamedRigAtlases` in `vite/assetPreviewManifest.mjs`).

## 1. Comparison in the preview (5 actions x 4 directions, pause, frame by frame)

- `/preview/creature-chichi` shows the legacy LPC sheet and the atlas side by side. The legacy
  casting cell shows "sem animação", as on the zombie and the skeleton.
- `/preview/creature-pilotos` now shows five atlases: Chichi, Dranho, Iago, Skeleton and Zombie.

| View | Compared animations (legacy + atlas) | Attack sprites on their impact frame after "Ir ao impacto" |
| --- | --- | --- |
| chichi | 16 + 20 (no casting on LPC) | 16/16 |
| pilotos | 0 + 100 | 40/40 |

The script also checks three more things: every compared animation has all of its frames,
stepping moves the paused animations, and realigning puts every sprite back on frame 1.

**Captures:**

- `preview-chichi-1x.webp` (real scale), `preview-chichi-2x.webp` and
  `preview-chichi-impact.webp` (2x, on the impact);
- `preview-pilotos-1x.webp` and `preview-pilotos-stepped.webp`.

**Artistic reading at game size (1x and 2x):**

| | Chichi |
| --- | --- |
| Identity | Long blonde hair that turns rose toward the tips and covers her back, big blue eyes, a short white tunic with grey shading and a grey sash, bare arms and legs, cream shoes, plum contour (`#2d061b`). The palette is sampled from `chichi.png` |
| Weight transfer | Light and nimble, which contrasts with the heavy zombie and the dry skeleton. Martial guard with the fists before the chest. In the strikes the pelvis moves back on the wind-up and forward on the strike, with a lunging leg and planted feet |
| Anticipation | Palm strike (thrust row): the palm draws back to the hip, with the torso turned, for 2 ticks. Punch (slash row): the fist rises over the head for 2 ticks |
| Impact | Palm: a jade ki burst at the palm (hold 2), then a follow-through with a fading burst. Punch: a jade ki streak with speed lines at the fist, then recovery to guard |
| Casting loop | Meditation: palms joined before the chest around a jade ki orb, a ki ring turning and pulsing around her. The LPC sheet has no casting row; the loop keeps the standard cycle |
| Readability at 1x | Hair, tunic and limbs read in every direction. The arms carry a thin skin-dark edge, so they stay visible over the tunic and the hair |
| Feet | No limb goes below the feet line (checked by `PilotAtlases.test.ts` on every frame) |

**Known limits of the art:**

- The legacy LPC idle (frame 286) shows a single pose with no guard. The atlas idle breathes in
  guard in the four directions.
- In the front view the palm and the punch go toward the camera, so they read by their ki burst
  more than by the arm.
- In the back view the long hair covers most of the arms during the strikes, as on the LPC sheet.

## 2. Fights with migrated and legacy creatures

The script runs on the Vite dev server inside `mcr.microsoft.com/playwright:v1.65.1-noble`. The
creatures are built through the game registries:

- Chichi, Dranho, Iago, Arthas, Fandral and Zairon against Skeleton x3, Zombie, Armored Skeleton
  (LPC) and Skeleton Necromancer (LPC);
- the fight runs with `Game.headlessStep` (15.3 s of game time until the round ended).

| Check | Result |
| --- | --- |
| Texture / initial frame | Chichi: her own key `chichi` on `idle_down_0` (page 818x205) |
| Sprite size and origin | 64x64, origin 0.5, 0.75 for every unit |
| Arcade body | Chichi: exactly 64x64 @0,0 when created and in every frame of the fight, the geometry of the legacy creatures |
| Depth | Chichi is drawn at the depth of her grid row in 30/30 samples |
| Animations played | Chichi: idle, walking, attacking1 and attacking2 in the four directions. No missing-frame or texture warning |
| Repeated units | 1 texture and 20 animation definitions for each migrated creature. Adding Chichi, Iago, Dranho, Skeleton x2 and Zombie adds nothing |
| Chichi attacking1 / attacking2 (controlled, attack speed 1) | 1000 ms / 1000 ms (expected 1000 ms). `landAttack` fires once each: on frame 5/8 at 500 ms and on frame 5/6 at 667 ms, the same frames as the LPC sheet |
| Ki Clone, front / middle / back | Another `chichi` on texture `chichi`, frame `idle_down_0`, 64x64, origin 0.5, 0.75, body 64x64 @0,0, on the minion group, **alpha 0.4** at the cast and half a second later. Its leaves FX starts on the clone (0 px). Middle: the Ki Orb (`WindRazor`) leaves from the clone (0 px). Back: the clone channels Renewing Mist on the wounded ally. Three casts add no texture and no animation definition (1 / 20 before and after) |

**Ki Clone opacity fix.** `Chichi.makeClone` used to call `setAlpha(0.4)` before `clone.reset()`,
and `Creature.reset` restores full opacity. The clone was therefore opaque, with the LPC sheet as
well. The alpha is now set after the reset. `ChichiRigAtlas.test.ts` covers this in the three
placements.

Capture: `battle-chichi.webp`. It is taken 2.5 s into the round, while the scene is still in
`fighting` (checked before and after the capture). On screen are Chichi and her translucent Ki
Clone among the leaves, next to the atlas skeletons and zombie and the LPC Armored Skeleton and
Skeleton Necromancer.

Vitest repeats these checks on the Phaser stub:

- in `__tests__/game-creatures/ChichiRigAtlas.test.ts`:
  - Chichi is registered on her own `-rig` atlas, and the legacy sheet is never preloaded;
  - the Ki Clone in every placement is a translucent Chichi with the same animation definitions;
  - repeated Chichis and clones add nothing;
  - the reversal plays the LPC rows again, with no casting row;
- in `__tests__/game-creatures/ChichiMigrationRemoval.test.ts`: with the Chichi entry removed from
  `RIG_ATLAS_MIGRATIONS`, the character registry still loads through its normal path. Chichi is
  then on her default LPC sheet, and the other migrated characters keep their atlas;
- in `PilotAtlases.test.ts`:
  - every exported atlas is written where `rigAtlasPaths` says the game loads it, never over its
    legacy file;
  - the timing, feet, frames and inventory checks cover the Chichi atlas;
- in `PilotsCombatFlow.test.ts`: impact once on the declared frame, and shared definitions.

## 3. Memory, frames, download and load time

| Creature | Legacy page (RGBA) | Atlas page (RGBA) | Ratio | Legacy download | Atlas download (PNG + JSON) | Frames played (atlas) | Unique frames | Load time, median of 7 (legacy -> atlas) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Chichi | 832x3456 = 11,232 KiB | 818x205 = 655 KiB | 0.058 | 229,629 B | 227,785 B (PNG 180,133) | 136 | 108 | 780 ms -> 812 ms |

**Reading:**

- **Memory:** texture memory drops by 94.2% (11.2 MiB to 0.65 MiB).
- **Download:** about the same as the LPC sheet (1.8 KB less), and under the 300 KB budget of the
  migration criteria.
- **Frames:** the LPC sheet plays 100 frames (no casting row). The atlas plays 136 frames from 108
  unique rectangles.
- **Load time:** it is measured the same way as in GRI-36 and GRI-38. This run happened while the
  host was loaded by other jobs (load average about 30). The absolute times are therefore much
  higher than in GRI-38, and the 7 samples vary from 170 to 1,210 ms. The atlas makes two requests
  (PNG and JSON), and its median is 32 ms above the single LPC PNG, within that noise. The samples
  are in `chichi-check.json` → `load`.

### Cost in battle

The fixed fight is run once with the atlas and once with the legacy sheet, switched through the
debug menu:

- 6 Chichis against Skeleton x3;
- damage disabled;
- only consecutive frames in `fighting` with the whole roster alive count.

| Scenario | Measured frames (one contiguous segment) | Step + render CPU median / p95 | Frame interval median / p95 |
| --- | --- | --- | --- |
| Chichi x6, atlas | 128 | 2.9 / 56.6 ms | 682 / 1205 ms |
| Chichi x6, legacy | 104 | 3.4 / 75.5 ms | 800 / 1402 ms |

The first full run sampled 20 s per scenario while the host load average was about 30, so the
software renderer drew about 1 frame per second. Neither scenario reached the 60-frame minimum
(21 and 32 frames). The cost and reversal sections were run again alone with a 90 s window
(`GF_ONLY=cost`, `GF_COST_SECONDS=90`). Both runs are recorded in `chichi-check.json` →
`costRun`.

**Environment:**

- headless Chromium 159 with WebGL on SwiftShader (software);
- AMD EPYC 9355P, 8 CPUs, shared with other jobs;
- viewport 1600x1000.

As in GRI-36 and GRI-38, the frame interval reflects software rasterization on a loaded host, not
the creatures. The CPU cost is in the same range for both formats. Criterion 7 of GRI-36 stays
**open**: measure the cost on a desktop browser with a GPU.

## 4. Returning to the old visual without touching saves

The debug menu switch "visual anterior (pilotos do rig)" now lists `chichi (LPC)`. The script
switches Chichi alone to her legacy sheet and then back, with Chichi, Iago and Dranho on the
saved team:

| Step | Floor / gold / lives | Team | Textures (dranho, iago, zombie, skeleton, chichi) | Chichi portrait | Run keys |
| --- | --- | --- | --- | --- | --- |
| Before the switch | 1 / 1 / 10 | chichi, dranho, iago | 1004x230, 842x273, 830x241, 1229x152, 818x205 | `portraits/chichi-rig.webp` | — |
| Legacy Chichi (after reload) | 1 / 1 / 10 | same ids and levels | 1004x230, 842x273, 830x241, 1229x152, **832x3456** | **`portraits/chichi.webp`** | identical |
| Back to atlas (after reload) | 1 / 1 / 10 | same | 1004x230, 842x273, 830x241, 1229x152, 818x205 | `portraits/chichi-rig.webp` | identical; legacy key removed |

Only Chichi changes visual, and her portrait follows the sprite (the avatars read
`characterPortraitPath` from the same page-load choice as the registries). The other migrated
creatures keep their atlas. Captures: `reversal-legacy.webp` and `reversal-atlas.webp`.

**Reverting for good:** remove `{ name: "chichi", ... }` from `RIG_ATLAS_MIGRATIONS`, and
nothing else. The registry registers Chichi through `rigAtlasVisualOrDefault("chichi")`, which
falls back to the default LPC sheet when the entry is gone. `ChichiMigrationRemoval.test.ts`
covers this path. `characters/chichi.png` and `portraits/chichi.webp` never left `public/`.

## 5. Portrait

`portraits/chichi-rig.webp` is exported from the same rig, by the exporter of GRI-87:

- 64x64, transparent background, 1 px contour, lossless WebP;
- first pose of `idle` in the `front` view, with the default crop (29 px at 18,12: head, hair,
  shoulders and chest). The long hair stays inside the round avatar, so the skin needs no custom
  crop.

`chichi-portrait-sizes.png` shows the legacy portrait above and the rig portrait below, at 64, 48,
35, 30 and 20 px and in the round 48 px avatar of the record history. The face, blue eyes and
blonde hair stay centered and readable down to 20 px, and nothing important sits in the corners.
`chichi-portrait-4x.png` is the 4x nearest view over a checkerboard.

## How to reproduce

```sh
pnpm atlas:creatures --check
pnpm test
docker run --rm --ipc=host -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <out>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-65/run-in-docker.sh
# GF_ONLY=preview|load|battle|cost runs one section; GF_COST_SECONDS sets the cost window (default 20)
```
