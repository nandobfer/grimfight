# GRI-64: Ymir migrated to the rig atlas, with a new portrait

Branch `feat/gri-64-migrar-ymir-para-o-atlas-do-rig-2d-com-p`. The process is in
`docs/creature-rig.md` and the migration criteria in `docs/evidence/gri-36/README.md`.

The raw data comes from two sources:

- `ymir-check.json`, written by `ymir-check.mjs` (`run-in-docker.sh`). The script is adapted from
  the GRI-38 and GRI-87 ones, which stay untouched;
- the Ymir row of `docs/evidence/gri-36/inventory.json`, written by `pnpm atlas:creatures`.

| Creature | Replaces | What it tests |
| --- | --- | --- |
| Ymir | `characters/ymir.png` (LPC layout, 832x3456) | First **character** that replaces an LPC sheet: the atlas can't take `characters/ymir.png`, which stays for the reversal. Melee tank whose Freezing Nova draws a ring from his position and grants a shield |

## Where the atlas goes

`characters/ymir.png` is the LPC sheet the reversal plays again, so the atlas is
`characters/ymir-rig.{png,json}`, like the monsters. One pure function,
`rigAtlasPaths(name, kind, legacy)` (`src/game/creature/visual/CreatureVisualMigration.ts`), gives
the paths to the exporter (`characterPaths(name, "lpc")`) and to the game
(`JsonAtlasCreatureVisualDefinition.character(name, frame, "lpc")`, called by
`migratedCreatureVisual` with the entry's layout). Dranho and Iago keep their paths:
`pnpm atlas:creatures --check` stayed green before Ymir was added. The preview manifest groups
`ymir-rig.json` under the creature named in its `meta.creature`, so the comparison opens at
`/preview/creature-ymir`.

## 1. Comparison in the preview (5 actions x 4 directions, pause, frame by frame)

- `/preview/creature-ymir` shows the legacy LPC sheet and the atlas side by side. The four legacy
  casting cells show "sem animação", as on the zombie (4 labels counted).
- `/preview/creature-pilotos` now shows the five atlases: Dranho, Iago, Zombie, Skeleton and Ymir.

| View | Compared animations (legacy + atlas) | Attack sprites on their impact frame after "Ir ao impacto" |
| --- | --- | --- |
| ymir | 16 + 20 (no casting on LPC) | 16/16 |
| pilotos | 0 + 100 | 40/40 |

Every compared animation has all of its frames; stepping moves the paused animations; realigning
puts every sprite back on frame 1.

**Captures:** `preview-ymir-{1x,2x,stepped,impact}.webp` and
`preview-pilotos-{1x,2x,stepped,impact}.webp`.

**Artistic reading at game size (1x and 2x):**

| | Ymir |
| --- | --- |
| Identity | Frost werewolf: icy blue-white fur with slate-blue shading, a spiky mane flaring around the face, pointed ears with dark insides, amber eyes, a dark nose and muzzle with fangs, a bare muscular chest (pecs and abs), black trousers with a ragged hem, big clawed fists and clawed bare feet. No weapon. Palette sampled from `ymir.png` (`#c8e8e8`, `#a9c9ca`, `#748da4`, `#586b90`, trousers `#2a3034`, eyes `#ffbf17`, contour `#16171b`) |
| Weight transfer | Heavy brawler: broad shoulders, long arms hanging away from the body, a forward lean. The stomp has a wide stride and a strong bounce with flat soles (`plantFeet`). In the attacks the pelvis goes back on the wind-up and forward on the strike, with a stepping leg |
| Anticipation | Hook (thrust row): the fist cocks back and the body leans back for 2 ticks, then a lunge tick. Rake (slash row): both claws rise over the mane for 2 ticks, then a lunge tick |
| Impact | Hook: an ice burst at the fist (in front of the chest from the front), then a follow-through with the arm still out. Rake: three icy claw arcs, then recovery to guard. Seen from behind (`up`), both effects sit above the mane and are drawn over it, ringed in deep blue (review round 1), so the impact frame reads as in the other directions |
| Casting | The Freezing Nova channel: arms spread wide, chest up, a turning ring of frost and frost on the hands (pose effects only; the gameplay ring stays in `Ymir.ts`) |
| Readability at 1x | Mane, ears, eyes and black trousers read in every direction; the idle is complete in the four directions |
| Feet | No limb goes below the feet line (checked by `PilotAtlases.test.ts` on every frame) |

**Known limits of the art:**

- The atlas Ymir is a little larger and more softly shaded than the LPC one, whose pixel art has
  harder slate shadows and a mane that flares more sideways.
- In the side view the wind-up arms go behind the body or the head, so those poses read by the
  lean more than by the arm.
- The LPC feet row is lower (61) than the rig pivot (56), as on the other LPC migrations (GRI-36).

## 2. Fights with migrated and legacy creatures

The script runs on the Vite dev server inside `mcr.microsoft.com/playwright:v1.65.1-noble`. The
creatures are built through the game registries: Ymir, Dranho, Iago, Arthas and Fandral against
Skeleton x2, Zombie, Armored Skeleton (LPC) and Slime.

| Check | Result |
| --- | --- |
| Texture / initial frame | Ymir: his own key `ymir` on `idle_down_0` |
| Sprite size and origin | 64x64, origin 0.5, 0.75 for every unit |
| Arcade body | Ymir: exactly 64x64 @0,0 when created and in every frame of the fight (20.6 s of game time) |
| Depth | Ymir drawn at the depth of his grid row in 41/41 samples |
| Animations played | idle, walking, attacking1 and attacking2; no missing-frame or texture warning |
| Repeated units | 1 texture and 20 animation definitions for every migrated creature. Adding Ymir x2, Iago, Dranho, Skeleton and Zombie adds nothing |
| Ymir attacking1 / attacking2 (controlled, attack speed 1) | 1000 ms / 1000 ms (expected 1000 ms). `landAttack` fires once each: on frame 5/8 at 500 ms and on frame 5/6 at 667 ms, the same frames as the LPC sheet |
| Freezing Nova (cast during a round) | Ymir channels (`casting` and `moveLocked`) while the ring grows; all 13 ring draws are centered on him and drawn above him. It freezes the enemies it reaches (zombie at 89 px, skeletons and armored skeleton at 112 and 165 px) and not the slime out of reach. At the end the shield FX appears on his position, once, after the channel; one shield grant; he is free again. Texture `ymir` throughout, 0 textures and 0 animation definitions added |

`battle-ymir.webp` is taken while the scene is still in `fighting` (checked before and after the
capture), with Ymir next to the atlas skeletons and zombie and the legacy characters and monsters.

Vitest repeats these checks on the Phaser stub (`__tests__/game-creatures/YmirRigAtlas.test.ts`):
the registered atlas and its `-rig` paths; repeated units add no definition; the Freezing Nova
freezes only the enemies it reaches, releases `casting`/`moveLocked` and adds no animation (a second
cast adds nothing at all); the portrait follows the choice; the reversal plays the LPC rows again.
`PilotsCombatFlow.test.ts` puts Ymir in the shared roster and checks the impact once on the declared
frame.

## 3. Memory, frames, download and load time

| Creature | Legacy page (RGBA) | Atlas page (RGBA) | Ratio | Legacy download | Atlas download (PNG + JSON) | Frames played (atlas) | Unique frames | Load time, median of 7 (legacy -> atlas) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ymir | 832x3456 = 11,232 KiB | 580x415 = 940 KiB | 0.084 | 169,690 B | 291,208 B (PNG 243,565) | 136 | 112 | 1,734 ms -> 1,281 ms |

**Reading:**

- **Memory:** texture memory drops by 91.6% (11.2 MiB to 0.9 MiB).
- **Download:** it grows by 122 KB, and the atlas stays under the ~300 KB budget of the migration
  criteria.
- **Frames:** the LPC sheet plays 100 frames (no casting row). The atlas plays 136 frames from 112
  unique rectangles.
- **Load time:** measured as in GRI-38 (the game's own definition in a probe scene, cache-busting
  URLs, a sample counts only once the creature can animate). The machine was heavily loaded during
  this run (other agents' browsers; load average above 50 on 8 CPUs), so the absolute values are
  much higher than in GRI-38 and only the comparison in the same run is meaningful. The samples are
  in `ymir-check.json` → `load`.

### Cost in battle

The fixed fight is run once with the atlas and once with the legacy sheet, switched through the
debug menu: 6 Ymirs against 3 skeletons, 240 s per scenario, damage disabled, only consecutive
frames in `fighting` with the whole roster alive count.

| Scenario | Measured frames (one contiguous segment) | Step + render CPU median / p95 | Frame interval median / p95 |
| --- | --- | --- | --- |
| Ymir x6, atlas | 202 | 5.5 / 70.6 ms | 1023 / 2599 ms |
| Ymir x6, legacy | 225 | 4.1 / 63.7 ms | 1005 / 2163 ms |

Environment: headless Chromium 159 with WebGL on SwiftShader (software), AMD EPYC 9355P, 8 CPUs,
viewport 1600x1000, on a machine saturated by other runs. The frame interval reflects that load
and the software rasterization, not the creatures; this is why the scenario ran 240 s (the default
20 s gave too few frames). The median CPU cost is of the same order for both formats. Criterion 7 of GRI-36 stays **open**: measure the cost on a desktop
browser with a GPU.

## 4. Returning to the old visual without touching saves

The debug menu switch "visual anterior (pilotos do rig)" now lists `ymir (LPC)`. The script
switches Ymir alone to his legacy sheet and then back:

| Step | Floor / gold / lives | Team | Textures (dranho, iago, zombie, skeleton, ymir) | Run keys |
| --- | --- | --- | --- | --- |
| Before the switch | 1 / 1 / 10 | dranho, iago, ymir | 1004x230, 842x273, 830x241, 1229x152, 580x415 | — |
| Legacy Ymir (after reload) | 1 / 1 / 10 | same ids and levels | 1004x230, 842x273, 830x241, 1229x152, **832x3456** | identical |
| Back to atlas (after reload) | 1 / 1 / 10 | same | 1004x230, 842x273, 830x241, 1229x152, 580x415 | identical; legacy key removed |

Only Ymir changes visual; the other migrated creatures keep their atlas. Captures:
`reversal-legacy.webp` and `reversal-atlas.webp`.

**Reverting for good:** remove `{ name: "ymir", ... }` from `RIG_ATLAS_MIGRATIONS`, and nothing
else. The registry registers Ymir through `rigAtlasVisualOrDefault("ymir")`, which falls back to the
default LPC sheet when the entry is gone (`migratedCreatureVisual` would throw there).
`YmirMigrationRemoval.test.ts` covers this path. `characters/ymir.png` and `portraits/ymir.webp`
never left `public/`.

## 5. Portrait exported from the rig

```sh
pnpm atlas:creatures                                 # writes portraits/ymir-rig.webp with the atlas
pnpm atlas:creatures --check                         # "committed creature atlases and portraits match the generator"
pnpm atlas:creatures --sheet /tmp/opencode/ymir      # ymir-portrait-4x.png and ymir-portrait-sizes.png
```

| Character | Pose (view) | Crop (frame pixels) | Source of the crop |
| --- | --- | --- | --- |
| Ymir | `idle_0` (front), the first idle pose as the task asks | 40 px at 12,8 | `YMIR_SKIN.portrait.crop`: the default crop (head to chest) cuts through his wide shoulders and paints both bottom corners, which the exporter refuses. 40 px at 12,8 is the tightest square that leaves them empty (36 and 38 px still paint them): the whole mane, both shoulders, the chest and the fists |

`portraits/ymir-rig.webp`: 64x64 lossless WebP (4,156 B), transparent background, the atlas 1 px
contour (`#16171b`), transparent corners. Same parts, palette and face as the atlas, by construction.
The legacy `portraits/ymir.webp` (34x34) stays for the reversal.

- `ymir-portrait-sizes.png`: legacy portrait above, rig portrait below, at 64, 48, 35, 30 and 20 px
  and in the round 48 px avatar. Mane, ears, amber eyes and dark muzzle stay readable down to 20 px;
  nothing important sits in the corners cut by the round avatar.
- `ymir-portrait-4x.png`: the rig portrait at 4x over a checkerboard.

In the game (`ymir-check.mjs`, section portraits):

| Where | Atlas visual | Legacy visual (debug menu) |
| --- | --- | --- |
| Trait tooltip (30 px) | `portraits/ymir-rig.webp` (`atlas-traits.webp`) | `portraits/ymir.webp` (`legacy-traits.webp`) |
| HUD | `atlas-hud.webp` | `legacy-hud.webp` |
| Record history, round 48 px avatar | `portraits/ymir-rig.webp` next to `iago-rig.webp` and `rodolfo.webp` (`atlas-history.webp`) | `portraits/ymir.webp` (`legacy-history.webp`) |
| Back to atlas | `portraits/ymir-rig.webp` again (`restored-traits.webp`) | — |

## How to reproduce

```sh
pnpm atlas:creatures --check
pnpm test
docker run --rm --ipc=host -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <out>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-64/run-in-docker.sh
# GF_ONLY=preview|load|battle|cost|portraits runs a subset; GF_COST_SECONDS sets the cost window (-e on docker run)
```

`ymir-check.json` merges two runs of the same script (`runs` in the JSON), both on this branch
after the review round 1 (back-view effects, portrait from `idle_0`). The machine was saturated by
other runs (about one rendered frame per second). The first full run covered preview, load and
battle; in it the legacy cost segment got 56 of the 60 frames it needs and a debug menu click timed
out in the portraits section. The script then got longer page timeouts, and the second run
(`GF_ONLY=cost,portraits`, `GF_COST_SECONDS=240`) replaced the cost, reversal and portraits sections
with no problems. The script also waits for the whole Freezing Nova (its tween can take tens of
seconds of real time at that frame rate).
