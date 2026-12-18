# GRI-36: rig pipeline pilots (Dranho, Iago, Zombie)

> **Historical report — revision `0434387f`.** The debug switch, migration list and rollback
> steps below apply only to that checkout. For current validation use [GRI-106](../gri-106/README.md).
> The shared `inventory.json` now describes the current rigs; use the historical revision for the pilot inventory.

Branch `feat/gri-36-validar-o-pipeline-de-sprites-com-um-com`. The process is in
`docs/creature-rig.md`. The raw data is in `pilots-check.json`, produced by `pilots-check.mjs`
(`run-in-docker.sh`), and `inventory.json`, produced by `pnpm atlas:creatures`.

Owner decisions (15/12/2026):

- **D1:** Iago is the melee pilot.
- **D2:** the zombie is the monster pilot.
- **D3:** the work starts from `main`, with GRI-35 merged.
- **D4:** the return to the old visual is a switch in the debug menu, saved in `localStorage`,
  that reloads the page.

| Pilot | Replaces | What it tests |
| --- | --- | --- |
| Dranho | `characters/dranho.svg` (SVG layout) | Light caster with a floating robe and a channel (GRI-35) |
| Iago | `characters/iago.svg` (SVG layout) | Medium-weight swordsman: `weapon` bone in the hand, slightly wider shoulders, athletic walk, attacks with weight transfer |
| Zombie | `monsters/zombie.png` (LPC layout, 832x3456) | Heavy, hunched monster: dropped shoulders, long arms, head pushed forward, a walk that drags one foot. First monster atlas and first replacement of a non-SVG sheet |

## 1. Comparison in the preview (5 actions x 4 directions, pause, frame by frame)

- **Comparison view:** `/preview/creature-dranho`, `/preview/creature-iago` and
  `/preview/creature-zombie` show the legacy visual and the atlas side by side in every cell.
- **Pilots view:** `/preview/creature-pilotos` shows the three atlases side by side.
- **Controls:** the same in both views:
  - zoom 1x (real scale), 2x and 4x;
  - play/pause and previous/next frame;
  - "Alinhar no início" and "Ir ao impacto";
  - guides: origin, feet, 64x64 frame and trim;
  - a frame counter that flags the impact frame.
- **Zombie legacy:** the LPC sheet has no casting row, so that cell shows the old side as "sem
  animação" and the controls keep working.

| View | Compared animations (legacy + atlas) | Attack sprites on their impact frame after "Ir ao impacto" |
| --- | --- | --- |
| dranho | 20 + 20 | 16/16 |
| iago | 20 + 20 | 16/16 |
| zombie | 16 + 20 (no casting on LPC) | 16/16 |
| pilotos | 0 + 60 | 24/24 |

The script checks that every compared animation has all its frames in its texture. It also checks
that stepping moves the paused animations and that realigning puts every sprite on frame 1.

**Captures:**

- `preview-<pilot>-1x.webp` (real scale) and `preview-<pilot>-impact.webp` (2x, on the impact);
- `preview-pilotos-{1x,2x,4x}.webp`;
- `preview-pilotos-stepped.webp` (paused after stepping);
- `preview-pilotos-impact.webp`.

**Artistic reading at game size (1x and 2x):**

| | Dranho | Iago | Zombie |
| --- | --- | --- | --- |
| Weight transfer | light: a small torso bob, a robe that floats | medium: the pelvis moves back on the wind-up and forward on the strike, with a stepping leg | heavy: strong hip sway and bounce, a dragged foot, the body falls into the attack |
| Anticipation | hands gather the bolt (2 ticks) | blade cocked high (2-tick wind-up + cock) before the cut; draw and coil before the thrust | arms rear up (2 ticks) before the rake; the head draws back before the bite |
| Impact | orb / rune flash | slash arc, or thrust burst at the blade, with a short follow-through | three-claw rake, or a red bite burst |
| Readability at 1x | hood and robe silhouette; purple palette | ponytail, haori and katana read in every direction; the blade stays above the feet line | hunch and outstretched arms read from the front and the side |

Known limits of the art:

- At 1x the zombie's side head reads a bit large.
- Iago's channel pose covers part of his face in the front view.
- The legacy LPC zombie's "idle" row (frame 286) shows only a head in three directions (rows 22,
  23 and 25 end at y 34-35). The atlas replaces that defect with a full idle.

## 2. Fights with pilots and legacy creatures

The script runs on the Vite dev server inside `mcr.microsoft.com/playwright:v1.65.1-noble`. The
creatures are built through the game registries:

- Dranho, Iago x2, Arthas and Fandral (legacy) against Zombie x3, Skeleton x2 and Slime (legacy);
- the fight then runs with `Game.headlessStep` (25 s of game time, all of it in `fighting`).

| Check | Result |
| --- | --- |
| Texture / initial frame | pilots: their own key (`dranho`, `iago`, `zombie`) on `idle_down_0`; legacy creatures keep their sheets |
| Sprite size and origin | 64x64, origin 0.5, 0.75 for every unit (pilots and legacy) |
| Arcade body | pilots: exactly 64x64 @0,0, the geometry of the legacy creatures, when created and in every frame of the fight; any other geometry fails the check (Arthas and Slime change by their own rules: summon and splits) |
| Depth | sampled every 30 steps; every unit is drawn at the depth of its grid row (`Creature.updateDepth`), or of the row it left when crossing a boundary in that step. Pilots: dranho 18/18, iago 78/78, zombie 112/112 samples; the same rule holds for Arthas, Fandral, Skeleton and Slime. A pilot sample off its row fails the check. Row 0 is counted apart, because the game keeps the previous depth there |
| Animations played | idle, walking, attacking1 and attacking2 for Iago and the zombie; casting (channel) for Dranho; legacy creatures play theirs; no missing-frame or texture warning |
| Repeated units | 1 texture and 20 animation definitions per pilot. Adding more copies (Dranho x2, Iago x3, Zombie x5) adds no texture and no definition |
| Iago attacking1 / attacking2 (controlled, attack speed 1.2) | 833 ms / 850 ms (expected 833 ms); landAttack once, on frame 5/8 at 417 ms and on frame 4/6 at 433 ms |
| Zombie attacking1 / attacking2 (controlled, attack speed 0.5) | 2017 ms / 2000 ms (expected 2000 ms); landAttack once, on frame 5/8 at 1017 ms and on frame 5/6 at 1333 ms: the same frames as the LPC sheet |

Vitest repeats these checks on the Phaser stub (`__tests__/game-creatures/PilotsCombatFlow.test.ts`):

- impact once, on the declared frame;
- shared definitions when units repeat;
- a boss zombie grows without new animations;
- the legacy visual of each pilot;
- a saved Iago comes back identical with either visual.

Capture: `battle-pilots.webp`.

**Feet:** the zombie atlas stands on the standard feet pivot (32, 56), like every SVG creature.
The legacy LPC zombie stood with its feet at row 61 and was 47 px tall. The atlas zombie is about
41 px tall, on the same shadow line as the other rig creatures. Hitbox, origin and body are
unchanged.

## 3. Memory, frames, load time and cost in battle

| Creature | Legacy page (RGBA) | Atlas page (RGBA) | Ratio | Legacy download | Atlas download (PNG + JSON) | Frames played (atlas) | Unique frames | Load time, median of 7 (legacy -> atlas) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Dranho | 576x1280 = 2880 KiB | 1004x230 = 902 KiB | 0.313 | 39,989 B | 251,919 B | 136 | 112 | 207 ms -> 198 ms |
| Iago | 576x1280 = 2880 KiB | 842x273 = 898 KiB | 0.312 | 46,206 B | 274,847 B | 136 | 108 | 229 ms -> 209 ms |
| Zombie | 832x3456 = 11,232 KiB | 830x241 = 781 KiB | 0.070 | 157,543 B | 249,038 B | 136 | 112 | 207 ms -> 210 ms |

Total for the three pilots: 16,992 KiB of RGBA texture before, 2,581 KiB after (-85%). Downloads
grow from 243 KB to 776 KB.

**How each column was measured:**

- **Memory:** width x height x 4 of the loaded page, empty space included (`inventory.json`). An
  SVG is rasterized at its full 576x1280 size. The LPC sheet is loaded whole: 54 rows, of which
  the zombie plays 16.
- **Frames:**
  - the legacy SVGs play 128 frames;
  - the zombie's LPC plays 100 (no casting);
  - every atlas plays 136 (holds expanded) from 108 to 112 unique rectangles.
- **Load time:** each sample runs the `preload` of the game's own visual definition
  (`migratedCreatureVisual`, atlas or legacy) in a probe scene of the running game, with the
  Preloader's loader path, probe-prefixed keys and a cache-busting URL on every run.
  - For the atlas, `preload` loads the atlas and, a second time, its JSON as animation data
    (`loaderCalls`).
  - The sample ends on the loader `complete`. It only counts if the creature could animate: the
    texture exists and, for an atlas, the animation data is in the JSON cache. A load without
    that data fails the check.
  - The time covers the requests, the decode and the upload.
  - The samples are in `pilots-check.json` → `load`.

### Cost in battle

The same fixed fight is run once with the atlas and once with the legacy visual (switched through
the debug menu):

- 6 copies of the pilot against fixed opponents (for the zombie: 6 zombies against Arthas x2 and
  Fandral);
- 20 s per scenario, with damage disabled so the roster stays the same.

Only consecutive frames in `fighting` with the whole roster alive count (one function, one
condition, written in the JSON). The metrics come from the longest contiguous segment, never
from frames of different segments. A scenario whose longest segment has fewer than 60 frames
fails the check instead of reporting empty numbers.

| Scenario | Measured frames (one contiguous segment; reference frames, segments) | Step + render CPU median / p95 | Frame interval median / p95 |
| --- | --- | --- | --- |
| Dranho x6, atlas | 109 (109, 1) | 3.5 / 5.9 ms | 189 / 219 ms |
| Dranho x6, legacy | 109 (109, 1) | 3.4 / 5.0 ms | 188 / 214 ms |
| Iago x6, atlas | 122 (122, 1) | 1.1 / 1.5 ms | 170 / 200 ms |
| Iago x6, legacy | 119 (119, 1) | 1.1 / 1.7 ms | 179 / 199 ms |
| Zombie x6, atlas | 118 (118, 1) | 1.0 / 2.0 ms | 177 / 203 ms |
| Zombie x6, legacy | 114 (114, 1) | 1.1 / 2.3 ms | 179 / 222 ms |

**Environment:**

- headless Chromium 159 with WebGL on SwiftShader (software);
- AMD EPYC 9355P, 8 CPUs given to the container;
- viewport 1600x1000.

**Reading:**

- In this environment the frame interval (about 5 fps) is set by software rasterization, not by
  the creatures. The differences between atlas and legacy are inside the noise.
- The CPU of step + render is the same for both formats: one sprite and one frame per unit in
  both cases.
- The atlas needs fewer texture uploads and less memory. Its gain on a real GPU (texture memory,
  cache) is not measured here; this check stays **open**, to be repeated on a desktop browser with
  a GPU.

## 4. Returning to the old visual without touching saves (historical only)

**What the debug-menu switch does:**

- The switch is "visual anterior (pilotos do rig)", with one switch per pilot.
- It works only while the player can prepare (`Game.canPrepare`): not during a round, not in the
  idle frame before the outcome of the last battle is applied, and not during a soak or crowd
  session. The panel re-checks this after each round resolution, and the switch checks it again
  right before saving.
- It saves the team and the progress in one confirmed transition (`Game.saveRunBeforeReload` →
  `RunPersistence.persist`). It only writes `legacy-creature-visuals` and reloads the page when
  the whole run reached the storage. Otherwise the session stays, nothing is switched and the
  panel shows why.
- "Continuar" then resumes the same run.

**What the script checks:**

1. It switches the three pilots to legacy and then back to atlas.
2. On each switch, it compares the run keys (`progress`, `characters`, `bench`, `store`,
   `runjournal`) before and after the reload, and the hydrated run.

| Step | Floor / gold / lives | Team | Textures (dranho, iago, zombie) | Run keys |
| --- | --- | --- | --- | --- |
| Before the switch | 1 / 1 / 10 | dranho, iago | 1004x230, 842x273, 830x241 | — |
| Legacy (after reload) | 1 / 1 / 10 | dranho, iago (same ids and levels) | 576x1280, 576x1280, 832x3456 | identical |
| Back to atlas (after reload) | 1 / 1 / 10 | same | 1004x230, 842x273, 830x241 | identical; legacy key removed |

Captures: `reversal-legacy.webp` and `reversal-atlas.webp`.

**Why saves are not affected:**

- A saved character stores its name, id, level, items and positions, never its visual.
- The choice lives under a key of its own, outside the run keys.

**Reverting a creature for good:**

- remove it from `RIG_ATLAS_MIGRATIONS`;
- register its legacy visual again.

Its file never left `public/`, and the rest of the catalog is not affected (`docs/creature-rig.md`).

## Criteria for the gradual migration

1. **Order by gain.**
   - First, the legacy PNG sheets loaded whole (LPC monsters and characters, and the Ragnarok
     monsters): the zombie went from 11.2 MiB to 0.8 MiB of texture.
   - Then the SVG creatures: about 2.8 MiB to 0.9 MiB each, at the cost of a larger download.
2. **Download budget.** Accept the atlas when its PNG + JSON stays under about 300 KB per creature
   (the pilots: 249-275 KB). Otherwise review the duplicated poses (holds and identical frames are
   already merged) before migrating.
3. **Timing.**
   - `pnpm atlas:creatures` must accept the clips against the creature's legacy layout (SVG or
     LPC): same loop lengths, same impact moment, feet on the pivot, nothing cut.
   - `pnpm atlas:creatures --check` must stay green.
4. **Art review in `/preview/creature-<name>` at 1x and 2x.**
   - Silhouette and identity are recognizable in the four directions.
   - The anticipation lasts at least two ticks before the impact.
   - There is a visible impact effect, plus a follow-through.
   - The weight matches the creature (light, medium or heavy).
   - No limb or weapon goes below the feet line.
5. **One creature per change.**
   - Add one entry to `RIG_ATLAS_MIGRATIONS`, registered with `migratedCreatureVisual`.
   - Add its entry to `CREATURE_RIGS`.
   - `PilotAtlases.test.ts` then covers it automatically, and `pnpm test` must stay green.
6. **Reversal.** Check that the debug switch shows the legacy visual and that the run comes back
   unchanged. If the art is rejected, remove the entry and nothing else changes.
7. **Open check.** Measure the cost on a desktop browser with a GPU before migrating more than a
   few creatures, with the same scenario and the same frame filter.

## How to reproduce the historical run

Use a separate checkout of `0434387f` for both the Vite server and the commands below.
Mount that checkout as `/work`. The current tree archives the scripts as `.txt` and has no
rollback mode. See [GRI-106](../gri-106/README.md) for the current checks.

```sh
pnpm atlas:creatures --check
pnpm test
docker run --rm --ipc=host -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <out>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-36/run-in-docker.sh
# GF_ONLY=preview|load|battle|cost runs one section (debugging)
```
