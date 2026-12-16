# GRI-38: Skeleton migrated to the rig atlas

Branch `feat/gri-38-migrar-skeleton-para-o-atlas-do-rig-2d`. The process is in
`docs/creature-rig.md` and the migration criteria in `docs/evidence/gri-36/README.md`.

The raw data comes from two sources:

- `skeleton-check.json`, written by `skeleton-check.mjs` (`run-in-docker.sh`). The script is
  adapted from the GRI-36 one, which stays untouched;
- the skeleton row of `docs/evidence/gri-36/inventory.json`, written by `pnpm atlas:creatures`.
  The exporter keeps a single inventory for every rigged creature.

| Creature | Replaces | What it tests |
| --- | --- | --- |
| Skeleton | `monsters/skeleton.png` (LPC layout, 832x3456) | Basic melee monster that is also summoned (Zairon with a tint, Skeleton Necromancer). First creature of the skeleton family on the rig. Its Slam animates the creature's scale |

## Skeleton family base

Skeleton, Armored Skeleton, Skeleton Archer, Assassin, Necromancer, Drainer, Pyromancer and
Cryomancer share one LPC body. `assets-src/creatures/skeleton/skeletonFamily.ts` holds what they
share, so the variants (GRI-39 to GRI-45) reuse it:

- the rig (`SKELETON_RIG`);
- the bone parts (`parts/{defs,front,back,side,fx}.svg`);
- the palette sampled from `skeleton.png`;
- the posture and the idle, walk and channel poses;
- the loop clips on the LPC timing.

A variant adds its gear through:

- `skeletonDrawOrder(view, { behind, torso, head, front })`;
- `skeletonFamilySources("sibling")`;
- its own attack poses layered over `skeleton(...)`;
- `armedRig(SKELETON_RIG, hand)` when it holds a weapon.

The Skeleton itself is unarmed, so it keeps the rig without the `weapon` bone. Only the skeleton is
migrated here: the variants extend the `Skeleton` class but pass their own texture key, so they keep
their LPC sheets. This is checked in Vitest and in the fight.

## 1. Comparison in the preview (5 actions x 4 directions, pause, frame by frame)

- `/preview/creature-skeleton` shows the legacy LPC sheet and the atlas side by side. The legacy
  casting cell shows "sem animação", as on the zombie.
- `/preview/creature-pilotos` now shows the four atlases: Dranho, Iago, Zombie and Skeleton.

| View | Compared animations (legacy + atlas) | Attack sprites on their impact frame after "Ir ao impacto" |
| --- | --- | --- |
| skeleton | 16 + 20 (no casting on LPC) | 16/16 |
| pilotos | 0 + 80 | 32/32 |

The script also checks three more things:

- every compared animation has all of its frames;
- stepping moves the paused animations;
- realigning puts every sprite back on frame 1.

**Captures:**

- `preview-skeleton-1x.webp` (real scale) and `preview-skeleton-impact.webp` (2x, on the impact);
- `preview-pilotos-{1x,2x}.webp`, `preview-pilotos-stepped.webp` and
  `preview-pilotos-impact.webp`.

**Artistic reading at game size (1x and 2x):**

| | Skeleton |
| --- | --- |
| Identity | Bare and unarmed. Big skull with black eye sockets, a nose hole and a row of teeth, a dark rib cage hollow with cream ribs, a spine and a pelvis. The palette is sampled from `skeleton.png`: cream and white bone, rosy-beige mid tones, violet-grey shading and the `#1d131e` contour |
| Weight transfer | Light to medium, which contrasts with the heavy zombie. Upright and slightly stooped, with short dry steps, a stiff bounce, little hip sway and a skull that rattles on every contact. In the attacks the pelvis moves back on the wind-up and forward on the strike, with a stepping leg |
| Anticipation | Jab (thrust row): the arm and rib cage pull back for 2 ticks. Swipe (slash row): the claw rises behind the skull for 2 ticks |
| Impact | Jab: a white crack burst at the fist, then a follow-through with the arm still extended. Swipe: a white claw arc with a dark violet edge, then recovery to guard |
| Readability at 1x | Skull, ribs and limbs read in every direction. The idle is complete in the four directions |
| Feet | No limb goes below the feet line (checked by `PilotAtlases.test.ts` on every frame) |

**Known limits of the art:**

- The legacy LPC idle (frame 286) shows only the skull in three directions, as on the zombie. The
  atlas replaces that defect with a full idle.
- The atlas skeleton is a little slimmer than the LPC one.
- In the front view the jab goes toward the camera, so it reads by its burst more than by the arm.

## 2. Fights with migrated and legacy creatures

The script runs on the Vite dev server inside `mcr.microsoft.com/playwright:v1.65.1-noble`. The
creatures are built through the game registries:

- Dranho, Iago, Arthas, Fandral and Zairon against Skeleton x3, Zombie, Armored Skeleton (LPC)
  and Skeleton Necromancer (LPC);
- the fight runs with `Game.headlessStep` (25 s of game time).

| Check | Result |
| --- | --- |
| Texture / initial frame | Skeleton: its own key `skeleton` on `idle_down_0`. Armored Skeleton and Skeleton Necromancer keep their own LPC sheets |
| Sprite size and origin | 64x64, origin 0.5, 0.75 for every unit |
| Arcade body | Skeleton: exactly 64x64 @0,0 when created and in every frame of the fight, the geometry of the legacy creatures. The boss skeleton is left out of this check, because its body grows with its scale |
| Depth | Every unit is drawn at the depth of its grid row: skeleton 46/46, zombie 33/33, armored_skeleton 49/49 and skeleton_necromancer 22/22 samples |
| Animations played | Skeleton: idle, walking, attacking1 and attacking2. No missing-frame or texture warning |
| Repeated units | 1 texture and 20 animation definitions for each migrated creature. Adding Skeleton x2, Zombie, Iago and Dranho adds nothing |
| Skeleton attacking1 / attacking2 (controlled, attack speed 1) | 1000 ms / 1000 ms (expected 1000 ms). landAttack fires once each: on frame 5/8 at 500 ms and on frame 5/6 at 667 ms, the same frames as the LPC sheet |
| Slam | The scale tween grows the sprite from 1 to 1.25 and back. Texture `skeleton` throughout, 0 animations added (sampled on real frames: tweens do not advance in a headless step) |
| Feet during the Slam | The sprite scales around its origin (y = 48), so the feet line moves down at the peak: 2 px with the atlas (feet on row 56) against 3.25 px with the LPC sheet (feet on row 61). The atlas moves the feet less than the legacy visual. The Slam itself is unchanged |
| Summons by Zairon | 3 skeletons on texture `skeleton`, frame `idle_down_0`, tinted `0x6645aa`, body 64x64 |
| Summons by the Skeleton Necromancer | 2 skeletons on texture `skeleton`. The summoner keeps its LPC sheet |
| Boss skeleton | Scale 1.68 on the same texture and frame. Slam, summons and boss together add no texture and no animation definition (1 / 20 before and after) |

Vitest repeats these checks on the Phaser stub:

- in `__tests__/game-creatures/SkeletonRigAtlas.test.ts`:
  - the variants keep their sheets;
  - Zairon's tinted summons and the Skeleton Necromancer's summons add no texture or animation;
  - the Slam tween adds no animation;
  - the boss skeleton adds no animation;
  - the reversal to the LPC rows works;
- in `PilotsCombatFlow.test.ts`:
  - impact once, on the declared frame;
  - shared definitions;
  - boss growth for every migrated monster.

Capture: `battle-skeleton.webp`.

## 3. Memory, frames, download and load time

| Creature | Legacy page (RGBA) | Atlas page (RGBA) | Ratio | Legacy download | Atlas download (PNG + JSON) | Frames played (atlas) | Unique frames | Load time, median of 7 (legacy -> atlas) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Skeleton | 832x3456 = 11,232 KiB | 1229x152 = 730 KiB | 0.065 | 141,741 B | 235,501 B (PNG 187,849) | 136 | 112 | 207 ms -> 303 ms |

**Reading:**

- **Memory:** texture memory drops by 93.5% (11.2 MiB to 0.7 MiB).
- **Download:** it grows by 94 KB, and the atlas stays under the 300 KB budget of the migration
  criteria.
- **Frames:** the LPC sheet plays 100 frames (no casting row). The atlas plays 136 frames from 112
  unique rectangles.
- **Load time:** it is measured the same way as in GRI-36, with the game's own definition in a
  probe scene, cache-busting URLs and a sample that counts only once the creature can animate. The
  atlas makes two requests (PNG and JSON). In this software-rendered environment it took about
  100 ms more than the single LPC PNG. The samples are in `skeleton-check.json` → `load`.

### Cost in battle

The fixed fight is run once with the atlas and once with the legacy sheet, switched through the
debug menu:

- 6 skeletons against Arthas x2 and Fandral;
- 20 s per scenario, with damage disabled;
- only consecutive frames in `fighting` with the whole roster alive count.

| Scenario | Measured frames (one contiguous segment) | Step + render CPU median / p95 | Frame interval median / p95 |
| --- | --- | --- | --- |
| Skeleton x6, atlas | 93 | 1.3 / 5.2 ms | 204 / 299 ms |
| Skeleton x6, legacy | 75 | 1.2 / 9.3 ms | 266 / 349 ms |

**Environment:**

- headless Chromium 159 with WebGL on SwiftShader (software);
- AMD EPYC 9355P, 8 CPUs;
- viewport 1600x1000.

As in GRI-36, the frame interval reflects software rasterization, not the creatures. The CPU cost
is the same for both formats. Criterion 7 of GRI-36 stays **open**: measure the cost on a desktop
browser with a GPU.

## 4. Returning to the old visual without touching saves

The debug menu switch "visual anterior (pilotos do rig)" now lists `skeleton (LPC)`. The script
switches the skeleton alone to its legacy sheet and then back:

| Step | Floor / gold / lives | Team | Textures (dranho, iago, zombie, skeleton) | Run keys |
| --- | --- | --- | --- | --- |
| Before the switch | 1 / 1 / 10 | dranho, iago | 1004x230, 842x273, 830x241, 1229x152 | — |
| Legacy skeleton (after reload) | 1 / 1 / 10 | same ids and levels | 1004x230, 842x273, 830x241, **832x3456** | identical |
| Back to atlas (after reload) | 1 / 1 / 10 | same | 1004x230, 842x273, 830x241, 1229x152 | identical; legacy key removed |

Only the skeleton changes visual; the other migrated creatures keep their atlas. Captures:
`reversal-legacy.webp` and `reversal-atlas.webp`.

**Reverting for good:** remove `{ name: "skeleton", ... }` from `RIG_ATLAS_MIGRATIONS` and
register `MonsterRegistry.register("skeleton", Skeleton)` again, which uses the default LPC sheet.
`monsters/skeleton.png` never left `public/`.

## How to reproduce

```sh
pnpm atlas:creatures --check
pnpm test
docker run --rm --ipc=host -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <out>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-38/run-in-docker.sh
# GF_ONLY=preview|load|battle|cost runs one section (debugging)
```
