# GRI-62: Dracula migrated to the rig atlas, with a new portrait

Branch `feat/gri-62-migrar-dracula-para-o-atlas-do-rig-2d-co`. The process is in
`docs/creature-rig.md` and the migration criteria in `docs/evidence/gri-36/README.md`.

The raw data comes from three sources:

- `dracula-check.json`, written by `dracula-check.mjs` (`run-in-docker.sh`). The script is adapted
  from the GRI-38 and GRI-87 ones, which stay untouched;
- the Dracula row of `docs/evidence/gri-36/inventory.json`, written by `pnpm atlas:creatures`.
  The exporter keeps a single inventory for every rigged creature;
- `dracula-portrait-4x.png` and `dracula-portrait-sizes.png`, written by
  `pnpm atlas:creatures --sheet`.

| Creature | Replaces | What it tests |
| --- | --- | --- |
| Dracula | `characters/dracula.png` (LPC layout, 832x3456) and `portraits/dracula.webp` | First **character** that replaces an LPC sheet, and the first winged rig. Agile melee fighter whose ability reinforces his next attack |

## Where the atlas goes

Until now a character atlas was written as `characters/<name>.{png,json}`, next to its SVG sheet.
For Dracula that path would have overwritten `characters/dracula.png`, the legacy sheet the reversal
plays. An LPC character now gets `characters/<name>-rig.{png,json}`, like the monsters.

One pure function decides the path: `rigAtlasPaths(name, kind, legacy)` in
`CreatureVisualMigration.ts`. The exporter, the game factory (`JsonAtlasCreatureVisualDefinition`)
and `migratedCreatureVisual` all read it. Dranho and Iago keep their paths, and `--check` shows their
files did not change.

The preview manifest names `dracula-rig.*` after the atlas `meta.creature`
(`groupCharacterCreatureFiles`). So `/preview/creature-dracula` exists, and there is no
`creature-dracula-rig`.

## 1. Comparison in the preview (5 actions x 4 directions, pause, frame by frame)

- `/preview/creature-dracula` shows the legacy LPC sheet and the atlas side by side. The four legacy
  casting cells show "sem animação", as on the zombie and the skeleton.
- `/preview/creature-pilotos` now shows the five atlases: Dranho, Iago, Zombie, Skeleton and Dracula.

| View | Compared animations (legacy + atlas) | "sem animação" cells | Attack sprites on their impact frame after "Ir ao impacto" |
| --- | --- | --- | --- |
| dracula | 16 + 20 (no casting on LPC) | 4 | 16/16 |
| pilotos | 0 + 100 | — | 40/40 |

The script also checks three more things:

- every compared animation has all of its frames;
- stepping moves the paused animations;
- realigning puts every sprite back on frame 1.

**Captures:**

- `preview-dracula-1x.webp` (real scale), `preview-dracula-2x.webp`, `preview-dracula-stepped.webp`
  and `preview-dracula-impact.webp` (2x, on the impact);
- `preview-pilotos-{1x,2x}.webp`, `preview-pilotos-stepped.webp` and `preview-pilotos-impact.webp`.

**Artistic reading at game size (1x and 2x):**

| | Dracula |
| --- | --- |
| Identity | Kept from `dracula.png`: silver spiky hair, pale skin, blue eyes and fangs, pointed ears, a long black coat open on a red vest, and a high pointed collar. From the back: a red cape over the coat with a jagged hem. Black bat wings with grey finger bones, rooted on the shoulder blades. The palette is sampled from the sheet, with the `#080a0a` contour |
| Weight transfer | Light and upright, in contrast with the zombie and the skeleton. Long strides with a forward lean and little bounce. The wings breathe in the idle and beat twice per walk cycle. In the attacks the pelvis moves back on the wind-up and forward on the strike, with a stepping leg and planted feet |
| Anticipation | Claw thrust (`attacking1`, the attack the class plays): the claw pulls back and the wings open, for 2 ticks. Claw rake (`attacking2`): the claw rises behind the head and the wings open, for 2 ticks |
| Impact | Thrust: a red and white stab burst at the claw, held for 2 ticks, then a follow-through with the burst fading. Rake: three red claw rakes, the wings swept down, then recovery to guard. In the back view (`up`) both effects sit at the raised claw beside the head and are drawn last, so neither the hair nor the wings hide them (review round 1) |
| Channel | New loop (LPC has no casting row): hands raised with the palms up, wings half open, and a turning blood aura with drops |
| Readability at 1x | Hair, red vest, wings and claws read in all four directions |
| Feet | No limb goes below the feet line (`PilotAtlases.test.ts` checks every frame) |

**Known limits of the art:**

- The legacy LPC idle (frame 286) shows Dracula without his coat, in a red shirt. The atlas keeps
  the full outfit in every action, as the plan decided.
- The atlas figure is smaller than the LPC one. It stands on the rig feet pivot (row 56, like every
  migrated creature) instead of row 61. Its wings span about 48 px instead of the whole 64 px frame,
  because the exporter refuses art touching the frame border.
- In the front view the thrust goes toward the camera, so it reads by its burst more than by the arm.

## 2. Fights with migrated and legacy creatures

The script runs on the Vite dev server inside `mcr.microsoft.com/playwright:v1.65.1-noble`. The
creatures are built through the game registries:

- Dracula, Dranho, Iago, Arthas and Fandral against Skeleton x2, Zombie, Armored Skeleton (LPC)
  and Slime;
- the fight runs with `Game.headlessStep` (up to 25 s of game time).

| Check | Result |
| --- | --- |
| Texture / initial frame | Dracula: his own key `dracula` on `idle_down_0` |
| Sprite size and origin | 64x64, origin 0.5, 0.75 for every unit |
| Arcade body | Dracula: exactly 64x64 @0,0 when created and in every frame of the fight, the geometry of the legacy creatures |
| Depth | Every unit is drawn at the depth of its grid row: Dracula 29/29 samples (Dranho 22/22, Iago 29/29, Skeleton 15/15, Zombie 19/19, Armored Skeleton 26/26, Slime 65/65) |
| Animations played | Dracula: idle, walking and attacking1 in all four directions. No missing-frame or texture warning |
| Repeated units | 1 texture and 20 animation definitions for each migrated creature. Adding Dracula x2, Iago, Dranho, Skeleton and Zombie adds nothing |
| Dracula attacking1 / attacking2 (controlled, attack speed 1) | 1000 ms / 1000 ms (expected 1000 ms). `landAttack` fires once each: on frame 5/8 at 500 ms and on frame 5/6 at 667 ms, the same frames as the LPC sheet |
| Blood Hunt (Caça Sangrenta) | Run in a real round (`fighting`, where damage applies), Dracula against the Zombie and the Armored Skeleton. Dracula targets the zombie. The ability switches him to the wounded Armored Skeleton (the lowest health). His next attack lands once, on `attacking1` impact frame 5, as **dark** damage on that target, reinforced by his ability power: its health drops (500 → 455). The attack after it is **normal** again (455 → 444). No texture or animation is added (1 / 20 before and after) |
| Hit effects of Blood Hunt | On each strike, at the impact frame: the damage number appears on the target (2 px horizontal jitter, 18 px above it, as `showDamageText` draws it), in the dark color (`0x6600aa`) for the reinforced strike. `Game.onHitFx` is called once per strike with the target position as its x/y arguments. The game draws no extra effect for `dark` damage (`onHitFx` has no case for it), as before the migration |

Capture: `battle-dracula.webp`. It is taken 2.5 s into the round, while the scene is still in
`fighting` (checked before and after the capture). On screen are the atlas Dracula, Skeletons, Zombie,
Dranho and Iago, next to the LPC Armored Skeleton, the Slime and the legacy characters.

Vitest repeats these checks on the Phaser stub:

- `__tests__/game-creatures/DraculaRigAtlas.test.ts`:
  - the registry loads `characters/dracula-rig.*`, never the LPC sheet;
  - every action and direction comes from the `dracula` texture;
  - repeated Draculas add no definition;
  - Blood Hunt retargets and lands its dark strike once, on the atlas impact frame, with
    `attackDamage + abilityPower`; the next strike is normal again;
  - the legacy choice plays the LPC rows (no casting row) under the same keys;
  - a saved Dracula comes back identical with either visual;
- `__tests__/game-creatures/PilotsCombatFlow.test.ts`: impact once on the declared frame and shared
  definitions, now for every migrated creature (Dracula included);
- `__tests__/creature-visual/PilotAtlases.test.ts`: the committed atlas loaded through
  `migratedCreatureVisual`, the path the registries use.

## 3. Memory, frames, download and load time

| Creature | Legacy page (RGBA) | Atlas page (RGBA) | Ratio | Legacy download | Atlas download (PNG + JSON) | Frames played (atlas) | Unique frames |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Dracula | 832x3456 = 11,232 KiB | 1760x158 = 1,086 KiB | 0.097 | 396,948 B | 296,224 B (PNG 248,626) | 136 | 112 |

**Reading:**

- **Memory:** texture memory drops by 90.3% (11.0 MiB to 1.1 MiB).
- **Download:** it drops by 101 KB. The atlas stays within the ~300 KB budget of the migration
  criteria, with no justification needed. The wings make the frames wider than the skeleton's, hence
  the larger page. The back-view effects were kept close to the claw so the atlas stays in budget.
- **Frames:** the LPC sheet plays 100 frames (no casting row). The atlas plays 136 frames from 112
  unique rectangles.
- **Load time:** measured the same way as in GRI-36/GRI-38, with the game's own definition in a probe
  scene, cache-busting URLs and a sample that counts only once the creature can animate. The legacy
  visual loads `characters/dracula.png`; the atlas loads `characters/dracula-rig.png` and its JSON.
  Median of 7: 1,514 ms (legacy) and 2,690 ms (atlas). The machine was heavily loaded during this
  run (other Playwright containers were running): the samples range from 898 to 2,684 ms and from
  1,493 to 2,992 ms. In the first round of measurements, on the same machine, the medians were
  788 ms (legacy) and 856 ms (atlas), with overlapping samples. These numbers measure the load on the
  machine more than the formats; the atlas makes two requests (PNG and JSON) instead of one. The
  samples are in `dracula-check.json` → `load`.

### Cost in battle

The fixed fight is run once with the atlas and once with the legacy sheet, switched through the
debug menu:

- 6 Draculas against Skeleton x3;
- 200 s per scenario (`GF_COST_SECONDS=200`), with damage disabled;
- only consecutive frames in `fighting` with the whole roster alive count.

The machine was heavily loaded (other Playwright containers running), so the frame rate was very
low. With the 20 s default the first run got 19 frames, and with 80 s the review run got 31 (atlas)
and 53 (legacy), all below the 60-frame minimum. The section was then run alone with 200 s
(`GF_ONLY=cost`); `dracula-check.json` keeps that run in `cost` and `costRun` and the 80 s attempt in
`costFirstAttempt`. That separate run repeated the reversal too, with the same result as below.

| Scenario | Measured frames (one contiguous segment) | Step + render CPU median / p95 | Frame interval median / p95 |
| --- | --- | --- | --- |
| Dracula x6, atlas | 124 | 6.7 / 75.0 ms | 1496 / 2718 ms |
| Dracula x6, legacy | 113 | 7.9 / 91.9 ms | 1688 / 2698 ms |

**Environment:**

- headless Chromium 159 with WebGL on SwiftShader (software);
- AMD EPYC 9355P, 8 CPUs;
- viewport 1600x1000.

As in GRI-36 and GRI-38, the frame interval reflects software rasterization and the machine load, not
the creatures. The step CPU cost is no worse with the atlas. Criterion 7 of GRI-36 stays **open**:
measure the cost on a desktop browser with a GPU.

## 4. Returning to the old visual without touching saves

The debug menu switch "visual anterior (pilotos do rig)" now lists `dracula (LPC)`. The script
switches Dracula alone to his legacy sheet and then back:

| Step | Floor / gold / lives | Team | Textures (dranho, iago, zombie, skeleton, dracula) | Run keys |
| --- | --- | --- | --- | --- |
| Before the switch | 1 / 1 / 10 | dracula, dranho, iago | 1004x230, 842x273, 830x241, 1229x152, 1760x158 | — |
| Legacy Dracula (after reload) | 1 / 1 / 10 | same ids and levels | 1004x230, 842x273, 830x241, 1229x152, **832x3456** | identical |
| Back to atlas (after reload) | 1 / 1 / 10 | same | 1004x230, 842x273, 830x241, 1229x152, 1760x158 | identical; legacy key removed |

Only Dracula changes visual; the other migrated creatures keep their atlas. Captures:
`reversal-legacy.webp` and `reversal-atlas.webp`.

**Reverting for good:** remove `{ name: "dracula", ... }` from `RIG_ATLAS_MIGRATIONS`, and nothing
else. The registry registers Dracula through `rigAtlasVisualOrDefault("dracula")`, which falls back
to the default LPC sheet when the entry is gone. `DraculaMigrationRemoval.test.ts` covers this path:
the registry still loads, Dracula loads `characters/dracula.png` with the LPC rows, and every other
character stays registered. `characters/dracula.png` and `portraits/dracula.webp` never left
`public/`.

## 5. Portrait exported from the rig

`portraits/dracula-rig.webp` (64x64, transparent, 1 px contour, lossless WebP) is rendered by
`pnpm atlas:creatures` from the same rig. No SVG was drawn and no image model was used.

- **Pose:** `skin.portrait.pose = "portrait"`. It is the first idle pose, with the wings folded
  behind the shoulders and the arms a little closer to the body. With the wings open, the default
  crop paints its bottom corners, which the exporter refuses because the round avatar cuts them.
- **Crop:** the default one (30 px at 17,10): from just above the hair to the chest.
- **Identity:** the same parts and palette as the atlas: silver spikes, blue eyes, fangs, pointed
  ears, collar, black coat and red vest, and the wing tips behind the shoulders.

| Size | Reading |
| --- | --- |
| 64 / 48 px | Face, eyes, fangs, collar and red vest are clear |
| 35 / 30 px | Silver hair, blue eyes and the red vest read; the fangs blend in |
| 20 px | Silver head over a red and black chest: still recognizable as Dracula |
| Round 48 px avatar (record history) | Nothing important in the corners; the face stays centered |

`dracula-portrait-sizes.png` shows the legacy portrait (top) and the rig portrait (bottom) at 64, 48,
35, 30 and 20 px and in the round 48 px avatar. `dracula-portrait-4x.png` is the 4x nearest view.

**In the UI** (`dracula-check.json` → `portraits`):

| Capture | Atlas visual | Legacy visual (debug menu) |
| --- | --- | --- |
| Assassin trait tooltip, 30 px | `atlas-traits.webp`: `dracula-rig.webp` | `legacy-traits.webp`: `dracula.webp` |
| Screen (shop, bench, HUD) | `atlas-hud.webp` | `legacy-hud.webp` |
| Record history, round 48 px | `atlas-history.webp`: `dracula-rig.webp`, `iago-rig.webp`, `rodolfo.webp` | `legacy-history.webp`: `dracula.webp`, `iago-rig.webp`, `rodolfo.webp` |

Switching back to the atlas restores `dracula-rig.webp` (`restored-traits.webp`). Every portrait
loaded.

## How to reproduce

```sh
pnpm atlas:creatures --check
pnpm atlas:creatures --only dracula --sheet /tmp/opencode/dracula   # contact and portrait sheets
pnpm test
docker run --rm --ipc=host -e GF_COST_SECONDS=200 -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <out>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-62/run-in-docker.sh
# GF_ONLY=preview|load|battle|cost|portraits runs one section (debugging)
```
