# GRI-61: Reno migrated to the rig atlas, with a new portrait

Branch `feat/gri-61-migrar-reno-para-o-atlas-do-rig-2d-com-p`. The process is in
`docs/creature-rig.md` and the migration criteria in `docs/evidence/gri-36/README.md`.

The raw data comes from three sources:

- `reno-check.json`, written by `reno-check.mjs` (`run-in-docker.sh`). It holds the preview, load,
  battle and reversal checks. The script is adapted from the GRI-38 one, which stays untouched;
- `reno-check-cost.json`, from a dedicated run of the cost and reversal section
  (`GF_ONLY=cost GF_COST_SECONDS=100`). The 20 s samples of the full run were too short on this
  software renderer to reach the 60 contiguous frames the script requires;
- the reno row of `docs/evidence/gri-36/inventory.json`, written by `pnpm atlas:creatures`.

| Creature | Replaces | What it tests |
| --- | --- | --- |
| Reno | `characters/reno.png` (LPC layout, 832x3456) and `portraits/reno.webp` | The first character replacing an LPC sheet (atlas written as `characters/reno-rig.{png,json}`), and the first class with a legacy attack of its own (a single `attacking`, thrust row, impact on frame 6). Ranged attacker with locked mana: Frozen Fingers fires an ice shard on every attack and a big one on every fifth |

## Owner decisions

- **D1, attacks:** the atlas has the five standard actions. With the atlas, Reno alternates
  `attacking1` (ice jab) and `attacking2` (finger flick that throws frost shards) like the other
  creatures. Both land at the moment of the legacy punch (5/8 of the attack). With the legacy
  visual, the class plays the single `attacking` again (`LegacyClassAttacks.ts`).
- **D2, identity:** the rig follows the walk and thrust rows of `reno.png`, the ones the old
  portrait also shows. That means spiky silver hair, tan skin, cyan eyes, an ice-white tank top over
  a slate band, a dark belt, big ice gloves and white-blue trousers and boots. **The legacy idle
  rows (frame 286) diverge:** Reno is shirtless in every direction and holds a bow facing down (see
  the `idle` row of `preview-reno-2x.webp`). The atlas does not copy them and keeps the outfit of
  the other rows, with no bow.

## 1. Comparison in the preview (5 actions x 4 directions, pause, frame by frame)

- `/preview/creature-reno` shows the legacy LPC sheet and the atlas side by side. In both attack
  rows, the legacy side plays what the class really played: the thrust row (52), 8 frames,
  "impacto" on 6/8. This comes from `meta.legacy.attack` through the manifest and `compareSources`.
  The legacy casting cell shows "sem animação", as on the zombie.
- `/preview/creature-pilotos` now shows the five atlases: Dranho, Iago, Zombie, Skeleton and Reno.

| View | Compared animations (legacy + atlas) | Attack sprites on their impact frame after "Ir ao impacto" |
| --- | --- | --- |
| reno | 16 + 20 (no casting on LPC) | 16/16 (legacy 6/8, atlas 11/16) |
| pilotos | 0 + 100 | 40/40 |

The script also checks three more things:

- every compared animation has all of its frames;
- stepping moves the paused animations;
- realigning puts every sprite back on frame 1.

**Captures:**

- `preview-reno-1x.webp` (real scale), `preview-reno-2x.webp`, `preview-reno-stepped.webp` and
  `preview-reno-impact.webp` (2x, on the impact);
- `preview-pilotos-{1x,2x}.webp`, `preview-pilotos-stepped.webp` and
  `preview-pilotos-impact.webp`;
- `contact-sheet-1x.webp`: every pose of the atlas at 1x (rows: action and direction).

**Artistic reading at game size (1x and 2x):**

| | Reno |
| --- | --- |
| Identity | Large spiky silver hair (the silhouette), tan skin, cyan eyes under stern brows, ice-white tank top with a slate band, dark belt with a grey buckle, big ice gloves, white-blue trousers and boots. Palette sampled from `reno.png`, contour `#1a0d18` |
| Weight transfer | Light and athletic: a springy walk with a strong arm swing. In both attacks the pelvis moves back on the wind-up and forward on the strike, with a stepping leg (`plantFeet`) |
| Anticipation | Jab: weight and fist pull back for 6 ticks (pull 3 + coil 3), then 3 ticks advancing. Flick: the glove rises behind the head for 6 ticks (wind-up 3 + gather 3), then 3 ticks of swing. Each attack has 16 ticks, with the impact on the 11th |
| Impact | Jab: a frost burst at the fist for 3 ticks, then a 2-tick follow-through with the arm still extended. Flick: frost shards thrown from the fingers, then recovery to guard |
| Readability at 1x | Hair, gloves and top read in every direction; the gloves glow faintly in idle and walk |
| Feet | No limb goes below the feet line (`PilotAtlases.test.ts`, every frame). The walk keeps the boot soles flat with `plantFeet` |

**Known limits of the art:**

- The atlas Reno is a little shorter than the LPC one: the rig stands on the feet row of the other
  atlases (56), and the LPC figure reaches lower in its frame.
- In the front and back views the jab goes toward or away from the camera, so it reads by its
  burst more than by the arm.
- The flick's shards are small at 1x; the impact reads mostly by the arm swing.

## 2. Fights with migrated and legacy creatures

The script runs on the Vite dev server inside `mcr.microsoft.com/playwright:v1.65.1-noble`. The
creatures are built through the game registries:

- Reno x2, Dranho, Iago, Arthas (LPC) and Fandral (LPC) against Skeleton x2, Zombie, Armored
  Skeleton (LPC) and Slime (procedural);
- the fight runs with `Game.headlessStep` (12.6 s of game time, until the round ended).

| Check | Result |
| --- | --- |
| Texture / initial frame | Reno: his own key `reno` on `idle_down_0`, page 1488x170 |
| Sprite size and origin | 64x64, origin 0.5, 0.75 for every unit |
| Arcade body | Reno: exactly 64x64 @0,0 when created and in every frame of the fight, the geometry of the legacy creatures |
| Depth | Reno is drawn at the depth of his grid row in 50/50 samples |
| Animations played | Reno: idle, attacking1 and attacking2. No missing-frame or texture warning |
| Repeated units | 1 texture and 20 animation definitions for each migrated creature. Adding Reno, Iago, Dranho, Skeleton and Zombie adds nothing |
| Attacks through the game's attack path (attack speed locked at the base) | 5 attacks in a row, alternating attacking1/attacking2: each lasts 1333 ms (expected 1333 ms). landAttack fires once each, on frame 11/16 at 833 ms (5/8 of the attack, the moment of the legacy punch) |
| Frozen Fingers | The real `landAttack` runs (no stub): each attack fires one `IceShard` (`ice1`) from Reno's exact position (383, 536), at that impact frame. The fifth attack fires the big shard (scale 0.75, against 0.15) |

Vitest repeats these checks on the Phaser stub:

- `__tests__/game-creatures/RenoRigAtlas.test.ts`:
  - with the atlas, each random draw reaches its own attack (`attacking1`, `attacking2`) through
    `startAttack`, which listens on that attack's impact frame. landAttack fires once, on the
    impact frame declared by the atlas;
  - the legacy `attacking` is never created with the atlas;
  - repeated units add nothing;
  - the legacy visual plays the single punch again (row, frames and impact of the contract, with
    no `attacking1` or `casting`);
  - the portrait follows the visual;
  - a saved Reno comes back identical with either visual;
- `__tests__/game-creatures/RenoMigrationRemoval.test.ts`: with the reno entry removed from
  `RIG_ATLAS_MIGRATIONS`, the character registry loads through its normal path. Reno is then on his
  default LPC sheet with the single punch, and the other migrated characters keep their atlas;
- `PilotsCombatFlow.test.ts` and `PilotAtlases.test.ts` now cover Reno too: impact once on the
  declared frame, shared definitions, committed PNG + JSON, preload path `reno-rig.png`, and both
  attacks landing at the class attack's moment.

Capture: `battle-reno.webp`. It is taken 2.5 s into the round, while the scene is still in
`fighting` (checked before and after the capture). On screen are the two atlas Renos next to Dranho, Iago, the atlas skeletons and zombie, and the LPC
Arthas, Fandral and Armored Skeleton.

## 3. Memory, frames, download and load time

| Creature | Legacy page (RGBA) | Atlas page (RGBA) | Ratio | Legacy download | Atlas download (PNG + JSON) | Frames (legacy played / atlas played) | Unique frames | Load time, median of 7 (legacy -> atlas) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Reno | 832x3456 = 11,232 KiB | 1488x170 = 988 KiB | 0.088 | 268,490 B | 277,383 B (PNG 223,549) | 76 / 208 | 124 | 2,717 ms -> 1,795 ms |

**Reading:**

- **Memory:** texture memory drops by 91.2% (11.2 MiB to 1.0 MiB).
- **Download:** it grows by 9 KB (+3.3%), and the atlas stays under the ~300 KB budget of the
  migration criteria.
- **Frames:** the legacy class plays 76 frames: idle 2 + walk 9 + its single attack 8, in 4
  directions, with no casting row. `legacyPage` counts the class attack in place of the layout's
  attack rows. The atlas plays 208 frames, from 124 unique rectangles: each attack is 16 ticks
  long, and the atlas adds a second attack and casting.
- **Load time:** it is measured as in GRI-36 and GRI-38: the game's own definition runs in a probe
  scene, with cache-busting URLs, and a sample counts only once the creature can animate. This run
  is very noisy: the legacy samples go from 1.9 s to 5.1 s and the atlas samples from 0.1 s to
  2.6 s, on a busy machine. The atlas makes two requests (PNG and JSON); the legacy visual makes
  one. The samples are in `reno-check.json` → `load`. The comparison has to be repeated on the
  desktop target.

### Cost in battle

The fixed fight is run once with the atlas and once with the legacy sheet, switched through the
debug menu:

- 6 Renos against Skeleton x3;
- 100 s per scenario, with damage disabled;
- Reno's shards not fired: each `IceShard` carries a light, and lights dominate the frame on
  SwiftShader the same way for both visuals;
- only consecutive frames in `fighting` with the whole roster alive count.

| Scenario | Measured frames (one contiguous segment) | Step + render CPU median / p95 | Frame interval median / p95 |
| --- | --- | --- | --- |
| Reno x6, atlas | 74 | 6.5 / 85.4 ms | 1,192 / 2,516 ms |
| Reno x6, legacy | 83 | 4.9 / 66.9 ms | 1,192 / 1,688 ms |

**Environment:**

- headless Chromium 159 with WebGL on SwiftShader (software);
- AMD EPYC 9355P, 8 CPUs;
- viewport 1600x1000.

The frame interval reflects software rasterization on a loaded machine, not the creatures: both
formats have the same median interval. The CPU medians differ by 1.6 ms, within the noise of this
run. Criterion 7 of GRI-36 stays **open**: measure the cost on a desktop browser with a GPU.

## 4. Returning to the old visual and portrait without touching saves

The debug menu switch "visual anterior (pilotos do rig)" now lists `reno (LPC)`. The script
switches Reno alone to his legacy visual, then back (`reno-check-cost.json` → `reversal`; the full
run in `reno-check.json` gave the same result):

| Step | Floor / gold / lives | Team | Textures (dranho, iago, zombie, skeleton, reno) | Reno portrait | Run keys |
| --- | --- | --- | --- | --- | --- |
| Before the switch | 1 / 1 / 10 | reno, iago, dranho | 1004x230, 842x273, 830x241, 1229x152, 1488x170 | `portraits/reno-rig.webp` | — |
| Legacy Reno (after reload) | 1 / 1 / 10 | same ids and levels | same, Reno **832x3456** | `portraits/reno.webp` | identical |
| Back to atlas (after reload) | 1 / 1 / 10 | same | same as before | `portraits/reno-rig.webp` | identical; legacy key removed |

Only Reno changes visual; the other migrated creatures keep their atlas. The portrait follows the
same per-page choice as the sprite (`characterPortraitPath`). Captures: `reversal-legacy.webp`
(legacy Reno with the bow of the legacy idle on the board, and the old portrait in the shop) and
`reversal-atlas.webp`.

**Reverting for good:** remove `{ name: "reno", ... }` from `RIG_ATLAS_MIGRATIONS`, and nothing
else. The registry registers Reno through `rigAtlasVisualOrDefault("reno")`, which falls back to
the default LPC sheet when the entry is gone. The class then extracts its single punch again.
`RenoMigrationRemoval.test.ts` covers this path. `characters/reno.png` and `portraits/reno.webp`
never left `public/`.

## 5. Portrait: old × new at the UI sizes

The portrait is exported from the same rig (`pnpm atlas:creatures`, GRI-87):

- first `idle` pose, `front` view;
- 34 px crop at 15,6 (hair, head, shoulders and chest);
- 1 px contour, transparent background, lossless WebP at `portraits/reno-rig.webp`.

`--check` compares its pixels with the generator.

- `portrait-sizes.webp`: old portrait (top row) and new portrait (bottom row) at 64, 48, 35, 30 and
  20 px over the avatar background. The last tile is the round 48 px avatar of the record history,
  which cuts the corners.
- `portrait-rig-4x.webp`: the new portrait at 4x (nearest) over a checkerboard.

**Reading:** the new portrait keeps the identity of the atlas: the silver spikes, the tan face with
cyan eyes, and the ice-white top. The face stays centered and readable down to 20 px. Nothing
important sits in the corners, so the round avatar keeps hair and face whole. The old portrait (a
large hair mass with the face hidden) reads less well at 30 and 20 px.

## Pending

- Criterion 7 of GRI-36: the cost (and the load time) on a desktop browser with a GPU. Everything
  here ran on SwiftShader.
- The visual check of the preview, the fight and the avatars by the owner in the running preview
  (the captures above come from headless Chromium).

## How to reproduce

```sh
pnpm atlas:creatures --check
pnpm atlas:creatures --only reno --check --sheet /tmp/opencode/reno   # contact and portrait sheets
pnpm test
docker run --rm --ipc=host -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <out>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-61/run-in-docker.sh
# -e GF_ONLY=preview|load|battle|cost runs one section; -e GF_COST_SECONDS=100 lengthens the cost samples
```
