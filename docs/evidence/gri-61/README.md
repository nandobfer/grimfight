# GRI-61: Reno migrated to the rig atlas, with a new portrait

Branch `feat/gri-61-migrar-reno-para-o-atlas-do-rig-2d-com-p`. The process is in
`docs/creature-rig.md` and the migration criteria in `docs/evidence/gri-36/README.md`.

The raw data comes from three sources:

- `reno-check.json`, written by `reno-check.mjs` (`run-in-docker.sh`, `GF_ONLY=preview,load,battle`).
  It holds the preview, load and battle checks. The script is adapted from the GRI-38 one, which
  stays untouched;
- `reno-check-cost.json`, from a dedicated run of the cost and reversal section
  (`GF_ONLY=cost GF_COST_SECONDS=100`). On this software renderer, 20 s samples are too short to
  reach the 60 contiguous frames the script requires;
- both runs were redone after the review fixes (portrait from the first idle pose, attack choice
  without the gameplay RNG, shard launched from the bow's release point). `reno-check.json` comes
  from the branch with `origin/main` integrated up to GRI-65 (Chichi). `reno-check-cost.json`
  comes from the same code with `origin/main` up to GRI-52 (Lizwan). Vania and Chichi, merged
  afterwards, change neither Reno nor his cost scenario. Every capture comes from these two runs;
- the reno row of `docs/evidence/gri-36/inventory.json`, written by `pnpm atlas:creatures`.

| Creature | Replaces | What it tests |
| --- | --- | --- |
| Reno | `characters/reno.png` (LPC layout, 832x3456) and `portraits/reno.webp` | The first character replacing an LPC sheet (atlas written as `characters/reno-rig.{png,json}`), and the first class with a legacy attack of its own (a single `attacking`, thrust row, impact on frame 6). Ranged attacker with locked mana: Frozen Fingers fires an ice shard on every attack and a big one on every fifth |

## Owner decisions

- **D1, attacks:** the atlas has the five standard actions. With the atlas, Reno plays
  `attacking1` and `attacking2` in turn, one per attack, and both are bow shots (plan v2). The
  choice never draws from the gameplay RNG, so switching the visual does not shift the run's
  random draws (loot). Both release at the moment of the legacy punch (5/8 of the attack). With
  the legacy visual, the class plays the single `attacking` again (`LegacyClassAttacks.ts`, passed
  to the exporter and the preview as both LPC attack rows, the contract Demonic's shooting row
  uses).
- **D2, identity (revised in plan v2):** after testing the preview, the owner asked for a weapon:
  "reno está sem arma. Desenhe um arco longo de gelo, bem grande mesmo". Reno now carries a
  **huge ice longbow**, about 47 px from crystal tip to crystal tip, almost his own height. He holds
  it in the near hand, in every action and direction and in the portrait. The rest follows the walk
  and thrust rows of `reno.png`, the ones the old portrait also shows. That means spiky silver hair,
  tan skin, cyan eyes, an ice-white tank top over a slate band, a dark belt, ice gloves, and
  white-blue trousers and boots. The legacy idle rows (frame 286) show him shirtless, holding a bow
  facing down; see the `idle` row of `preview-reno-2x.webp`. The atlas keeps the outfit of the other
  rows, and the same bow in every clip, so the kit never changes between animations.

## 1. Comparison in the preview (5 actions x 4 directions, pause, frame by frame)

- `/preview/creature-reno` shows the legacy LPC sheet and the atlas side by side. In both attack
  rows, the legacy side plays what the class really played: the thrust row (52), 8 frames,
  "impacto" on 6/8. This comes from `meta.legacy.attacks` through the manifest and `compareSources`.
  The legacy casting cell shows "sem animação", as on the zombie.
- `/preview/creature-pilotos` now shows the seventeen atlases on main plus Reno's.

| View | Compared animations (legacy + atlas) | Attack sprites on their impact frame after "Ir ao impacto" |
| --- | --- | --- |
| reno | 16 + 20 (no casting on LPC) | 16/16 (legacy 6/8, atlas 11/16) |
| pilotos | 0 + 360 | 144/144 |

The script also checks three more things:

- every compared animation has all of its frames;
- stepping moves the paused animations. It is checked on the reno view: with eighteen atlases, each
  SwiftShader frame of the pilots view takes seconds and its stepping never ends in this run;
- realigning puts every sprite back on frame 1.

**Captures:**

- `preview-reno-1x.webp` (real scale), `preview-reno-2x.webp`, `preview-reno-stepped.webp` and
  `preview-reno-impact.webp` (2x, on the release);
- `preview-pilotos-{1x,2x}.webp` (4x needs a framebuffer larger than SwiftShader allocates) and
  `preview-pilotos-impact.webp`;
- `contact-sheet-1x.webp`: every pose of the atlas at 1x (rows: action and direction).

**Artistic reading at game size (1x and 2x):**

| | Reno |
| --- | --- |
| Identity | Large spiky silver hair, tan skin, cyan eyes, ice-white tank top with a slate band, dark belt, ice gloves, white-blue trousers and boots. The ice longbow is recurved, pale ice with a darker belly line, shards set along the limbs, crystal tips and a dark wrapped grip, outlined like the body (`#1a0d18`). It is the tallest element of the silhouette next to the hair. Palette sampled from `reno.png` |
| Bow handling | Idle and walk: the bow stands upright at his side, grip at shoulder height, so the long bow clears the ground. Charged shot: the bow raised to aim, then nock, half draw, full draw to the cheek (side) or across the chest (front/back), and release. Quick shot: the bow canted forward, then a short, fast draw. Casting: the bow held flat before the belt by both hands, inside the frost halo |
| Anticipation | Each shot has 16 ticks, with the release on the 11th: guard (1 tick), arrow nocked (3), half draw (3), full draw and aim (3) |
| Impact | Charged shot: string back to rest, arrow gone, a frost flash in front of the bow (3 ticks), then the bow rings (2 ticks) and returns to guard. Quick shot: a volley of shards leaves the bow, then follow-through and guard |
| Weight transfer | The body settles back during the draw and lunges forward on the release, with flat soles (`plantFeet`) |
| Readability at 1x | The bow, hair and top read in every direction; the string and the nocked arrow read in the side views |
| Feet | No limb goes below the feet line (`PilotAtlases.test.ts`, every frame). Both bow tips stay at least 2 px above the feet line and away from the frame border in every frame and direction (`RenoBow.test.ts`) |

**Known limits of the art:**

- The atlas Reno is a little shorter than the LPC one: the rig stands on the feet row of the other
  atlases (56), and the LPC figure reaches lower in its frame.
- In the front and back views he shoots toward or away from the camera. The shot reads by the
  upright bow, the draw across the chest and the release flash. In those views the draw hand
  cannot reach the string at rest, so on the nock frame it rests near the string.
- To keep the atlas within the download budget with the long bow, some clip ticks share a pose.
  The walk has 6 distinct poses over its 9 ticks, the casting loop 4 over its 7, and one guard
  pose opens and closes both shots. Loop lengths and impact moments are unchanged (checked by the
  exporter).

## 2. Fights with migrated and legacy creatures

The script runs on the Vite dev server inside `mcr.microsoft.com/playwright:v1.65.1-noble`. The
creatures are built through the game registries:

- Reno x2, Dranho, Iago, Arthas (LPC) and Fandral (LPC) against Skeleton x2, Zombie, Armored
  Skeleton (LPC) and Slime (procedural);
- the fight runs with `Game.headlessStep` (13.8 s of game time, until the round ended).

| Check | Result |
| --- | --- |
| Texture / initial frame | Reno: his own key `reno` on `idle_down_0`, page 1236x172 |
| Sprite size and origin | 64x64, origin 0.5, 0.75 for every unit |
| Arcade body | Reno: exactly 64x64 @0,0 when created and in every frame of the fight, the geometry of the legacy creatures |
| Depth | Reno is drawn at the depth of his grid row in 54/54 samples |
| Animations played | Reno: idle, attacking1 and attacking2. No missing-frame or texture warning |
| Repeated units | 1 texture and 20 animation definitions for each migrated creature. Adding Reno, Iago, Dranho, Skeleton and Zombie adds nothing |
| Attack choice | 5 attacks in a row play attacking1, attacking2, attacking1, attacking2, attacking1: the shots take turns, with no draw from the gameplay RNG |
| Release frame | Each shot releases on frame 11 of 16, the impact frame the atlas declares (5/8 of the attack, the moment of the legacy punch) |
| Frozen Fingers in a real round | See the table below |

**Frozen Fingers in a real round (`reno-check.json` → `battle.attacks`).** Previous versions of
this evidence ran five attacks between rounds. A shard launched outside `fighting` is discarded
before it flies, so they only proved that the shard was built and scaled. This run puts one atlas
Reno against one skeleton in a round started like the player does. Nothing on Reno is replaced:
the attack choice, `landAttack`, `IceShard`, its flight and its hit all run for real. The script
only watches. It keeps Reno alive and gives the skeleton a large health pool, so the same target
takes all five hits. The skeleton walks toward Reno (he shoots up, toward it):

| Attack | Shot | Released (state, frame) | Shard after launch (Reno at 383, 536) | Bow release point | Flight | Hit on the skeleton | Damage text next to it |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | attacking1 | fighting, 11/16 | 368.9, 517.3 | 368.9, 517.3 | 100 px, through the target | normal, health 10,000,000 → 9,999,955 | 45 |
| 2 | attacking2 | fighting, 11/16 | 372.1, 522.9 | 372.1, 522.9 | 50 px, 54 → 15 px from the target | normal, −53 | 52 |
| 3 | attacking1 | fighting, 11/16 | 368.9, 517.3 | 368.9, 517.3 | 17 px | normal, −44 | 45 |
| 4 | attacking2 | fighting, 11/16 | 372.1, 522.9 | 372.1, 522.9 | 25 px | normal, −96 | 96 |
| 5 | attacking1 | fighting, 11/16 | 368.9, 517.3 | 368.9, 517.3 | 13 px | **cold** (the big shot's own hit), −118 | 118 |

Reading:

- **Launch:** the shard leaves from the bow's release point for that shot and direction
  (`RenoBowShot.ts`). The position is read after `fire` set it, not where the shard was built.
- **Big shard:** the fifth shard is the big one (scale 0.75, against 0.15). Its hit is the cold
  damage of Frozen Fingers (attack damage plus ability power), not a normal hit.
- **Hits and text:** every hit lowers the skeleton's health. The damage text appears next to the
  target in the same step. It shows the damage before rounding, so it can differ from the health
  lost by one point.
- **Flight distance:** it is short when the skeleton has already closed in.
- **Directions:** this round only covers shots to the top of the screen. For every shot and all
  four directions, `RenoBow.test.ts` checks the table against the release point the skin draws.
  `RenoRigAtlas.test.ts` checks the shard's position after `fire` in each direction.

Vitest repeats these checks on the Phaser stub:

- `__tests__/game-creatures/RenoRigAtlas.test.ts`:
  - with the atlas, the two shots take turns without calling the gameplay RNG (`weightedPick` is
    never called). `startAttack` listens on the impact frame of the shot it chose, and landAttack
    fires once, on the impact frame declared by the atlas;
  - Frozen Fingers runs the real `landAttack` with a recording `IceShard`:
    - each attack launches one shard;
    - the shard sits at the bow's release point after `fire`, for left, right, down and up;
    - the fifth shard is bigger and has its own hit;
    - with the legacy visual, the shard still leaves from the sprite origin;
  - mutation proofs: if `fire` is called without the release point, or the choice goes back to
    `super.getAttackingAnimation()`, cases turn red;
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
  attacks landing at the class attack's moment;
- `__tests__/creature-visual/RenoBow.test.ts` (plan v2) covers the bow:
  - the bow part (bone `weapon`, never bound to an effect) is in the draw order of every view, so
    every frame of every clip and the portrait carry it;
  - each pose shows exactly one string state, and an arrow only on that string;
  - the arrow is drawn at full draw on the frame before the release, and is gone on the impact
    frame, with the string back at rest;
  - both tips stay 2 px above the feet line and inside the frame in every frame and direction. The
    test measures them with the exporter's chain (`solveSkeleton` + `partMatrix`, mirrored for
    `right`);
  - the bow is half again as long as his height from the ground to the head joint;
  - the release point the game uses (`RenoBowShot.ts`) matches the one the skin draws
    (`renoReleasePoint`), for both shots and all four directions. Moving one release offset turns
    the case red;
  - the portrait comes from the first idle pose (`idle_0`), with no dedicated pose.
  - Mutation proofs: lowering the walking bow 2 px turns the tips case red; binding the bow part
    to an effect turns the kit case red.

Capture: `battle-reno.webp`. It is taken 2.5 s into the round, while the scene is still in
`fighting` (checked before and after the capture). On screen are the two atlas Renos with their
bows, next to Dranho, Iago, the atlas skeletons and zombie, and the LPC Arthas, Fandral and
Armored Skeleton.

## 3. Memory, frames, download and load time

| Creature | Legacy page (RGBA) | Atlas page (RGBA) | Ratio | Legacy download | Atlas download (PNG + JSON) | Frames (legacy played / atlas played) | Unique frames | Load time, median of 7 (legacy -> atlas) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Reno | 832x3456 = 11,232 KiB | 1236x172 = 830 KiB | 0.074 | 268,490 B | 291,545 B (PNG 245,998) | 76 / 208 | 92 | 466 ms -> 591 ms |

**Reading:**

- **Memory:** texture memory drops by 92.5% (11.2 MiB to 0.8 MiB).
- **Download:** it grows by 23 KB (+8.6%), and the atlas stays under the ~300 KB budget of the
  migration criteria.
  - The long bow makes every frame larger. The first export with the bow, still with 128 distinct
    frames, came to 381 KB.
  - Sharing poses brought it under the budget (step 2.7 of the plan; see "Known limits of the art").
  - The bow keeps its size.
- **Frames:** the legacy class plays 76 frames: idle 2 + walk 9 + its single attack 8, in 4
  directions, with no casting row. `legacyPage` counts the class attack in place of the layout's
  attack rows. The atlas plays 208 frames, from 92 unique rectangles: each attack is 16 ticks
  long, and the atlas adds a second attack and casting.
- **Load time:** it is measured as in GRI-36 and GRI-38: the game's own definition runs in a probe
  scene, with cache-busting URLs, and a sample counts only once the creature can animate. The run is
  noisy on this machine: legacy samples range from 0.26 s to 0.59 s and atlas samples from 0.31 s
  to 0.70 s. The atlas makes two requests (PNG and JSON); the legacy visual makes one. The samples are in
  `reno-check.json` → `load`. The comparison has to be repeated on the desktop target.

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
| Reno x6, atlas | 83 | 5.6 / 77.9 ms | 1,179 / 1,928 ms |
| Reno x6, legacy | 83 | 4.2 / 93.0 ms | 1,086 / 2,087 ms |

**Environment:**

- headless Chromium 159 with WebGL on SwiftShader (software);
- AMD EPYC 9355P, 8 CPUs;
- viewport 1600x1000.

The frame interval reflects software rasterization on a loaded machine, not the creatures. The
CPU medians of the two formats differ by about 1.4 ms, and the p95 of the atlas is lower. Both are
within the noise of this machine, which now also serves the seventeen other atlases of main; no format is
slower in a way this run can show. Criterion 7 of GRI-36 stays **open**: measure the cost on a desktop browser with a GPU.

## 4. Returning to the old visual and portrait without touching saves

The debug menu switch "visual anterior (pilotos do rig)" now lists `reno (LPC)`. The script
switches Reno alone to his legacy visual, then back (`reno-check-cost.json` → `reversal`):

| Step | Floor / gold / lives | Team | Textures (dranho, iago, zombie, skeleton, reno) | Reno portrait | Run keys |
| --- | --- | --- | --- | --- | --- |
| Before the switch | 1 / 1 / 10 | reno, iago, dranho | 1004x230, 842x273, 830x241, 1229x152, 1236x172 | `portraits/reno-rig.webp` | — |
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

- the first `idle` pose (`idle_0`), `front` view, as the task and `docs/creature-rig.md` require
  (review round 1, F5: the dedicated `portrait` pose was removed). In that pose the bow stands
  upright beside him, with its upper limb and crystal tip next to his face;
- 36 px crop at 11,4 (`skin.portrait.crop`): hair, head, shoulders, chest and the upper bow limb.
  The free hand of the idle pose sits a little closer to the body so the right corner stays clear.
  The lower limb leaves through the bottom edge, away from the corners that the round avatar cuts
  (the exporter refuses a painted corner);
- 1 px contour, transparent background, lossless WebP at `portraits/reno-rig.webp`.

`--check` compares its pixels with the generator.

- `portrait-sizes.webp` (regenerated from the current `reno-rig.webp`): old portrait (top row) and
  new portrait (bottom row) at 64, 48, 35, 30 and 20 px over the avatar background. The last tile is the round 48 px avatar of the record history,
  which cuts the corners.
- `portrait-rig-4x.webp`: the current portrait at 4x (nearest) over a checkerboard.
- `contact-sheet-1x.webp`: regenerated from the current atlas.

**Reading:** the new portrait keeps the identity of the atlas: the silver spikes, the tan face with
cyan eyes, the ice-white top, and the ice bow curving up beside the face. The face stays centered
and readable down to 20 px. Nothing important sits in the corners, so the round avatar keeps the
hair, the face and the bow limb whole. The old portrait (a large hair mass with the face hidden)
reads less well at 30 and 20 px.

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
