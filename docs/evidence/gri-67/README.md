# GRI-67: Melo migrated to the rig atlas, with a new portrait

Branch `feat/gri-67-migrar-melo-para-o-atlas-do-rig-2d-com-p`. The process is in
`docs/creature-rig.md` and the migration criteria in `docs/evidence/gri-36/README.md`.

The raw data comes from three sources:

- `melo-check.json`, written by `melo-check.mjs` (`run-in-docker.sh`). The script is adapted from
  the GRI-65 one (`docs/evidence/gri-65/chichi-check.mjs`, left untouched);
- the Melo row of `docs/evidence/gri-36/inventory.json`, written by `pnpm atlas:creatures`. Its
  `loadTime` comes from `docs/evidence/gri-36/load-times.json` (section 3);
- `melo-portrait-sizes.png` and `melo-portrait-4x.png`, written by `pnpm atlas:creatures --sheet`.

| Creature | Replaces | What it tests |
| --- | --- | --- |
| Melo | `characters/melo.png` (LPC layout, 832x3456) | Second LPC spellcaster after Megumin: one spellcast attack and the shoot row as casting. Unarmed monk healer whose ability heals the three allies with the lowest health share (Healing Prayer) |

## Shared spellcaster contract

Melo's class used to override `getAttackingAnimation` (always `attacking`) and
`extractAttackingAnimation` with the same rows as Megumin's `Mage`. Both classes now extend
`LpcSpellcasterCharacter` (`src/game/creature/character/`), the single owner of that contract:

- legacy LPC sheet: the spellcast row is extracted as `attacking` (with its impact frame) and the
  shoot row as `casting` (`LPC_SPELLCASTER_ANIMATIONS`); the class plays `attacking`;
- rig atlas: `attacking1` and `attacking2` alternate per unit, without `Phaser.Math.RND`, and the
  atlas sets their impact frames.

The exporter entry is `spellcasterCharacterPaths("melo")`: atlas in `characters/melo-rig.{png,json}`,
legacy LPC sheet kept, timing `LPC_SPELLCASTER_TIMING_REFERENCE`. The legacy side of the atlas JSON
declares the rows the class uses: `meta.legacy.attacks` (spellcast row for both attacks) and, since
this change, `meta.legacy.casting` (the shoot row, `LPC_SPELLCASTER_CASTING`). The manifest keeps a
well-formed `casting` and drops only a malformed one, and the preview plays it on the legacy side
(`legacyAnimationFrames`). The same helper writes it for Megumin and Jadis, so their JSON gained the
field too (PNG unchanged).

### Timing (from the committed atlas JSON)

| Clip | Legacy (LPC, Melo's class) | Atlas | Impact |
| --- | --- | --- | --- |
| idle | LPC idle row | 4 ticks (2 poses held 2), LPC loop length | — |
| walking | LPC walk row, 9 frames | 9 frames, LPC loop length | — |
| attacking1 | spellcast row, 6 frames, impact on 6 | 12 ticks, impact on 11 | both land at 5/6 of the attack |
| attacking2 | the same single spellcast attack | 12 ticks, impact on 11 | idem |
| casting | shoot row, 13 frames (extracted) | 7 poses over the shoot-row cycle | — |

## 1. Comparison in the preview (5 actions x 4 directions, pause, frame by frame)

- `/preview/creature-melo` shows the legacy LPC sheet and the atlas side by side: **20 legacy + 20
  atlas** animations (the legacy casting cells play the shoot row). On "Ir ao impacto", 16/16 attack
  sprites sit on their impact frame.
- The script checks the legacy frames against the contract, per direction, with the same helper as
  the game (`spritesheetDirectionFrames`, absolute sheet indices): both attacks play exactly the
  spellcast row and stop on its impact frame; casting plays exactly the shoot row at the rate the
  class extracts it (`melo-check.json` → `preview.melo.legacyRows`).
- `/preview/creature-pilotos` shows every rig atlas of the served manifest: 18 creatures x 20
  cells = 360 animations, Melo's 20 cells included; 144/144 attack sprites on impact.

**Captures:** `preview-melo-1x.webp` (real scale), `preview-melo-2x.webp`, `preview-melo-4x.webp`,
`preview-melo-stepped.webp`, `preview-melo-impact.webp` (2x, on the impact);
`preview-pilotos-1x.webp`, and at 2x `preview-pilotos-2x-{1,2}.webp`,
`preview-pilotos-stepped-{1,2}.webp`, `preview-pilotos-impact-{1,2}.webp`.

**Whole grid in every capture.** With 18 atlases the pilots grid (15008 px wide at 1x, 28832 px at
2x) is wider than the largest canvas (`PREVIEW_MAX_CANVAS_SIZE`): the canvas only covers the
visible region and follows the scroll container with its camera. `captureCanvas` therefore scrolls
the container over the grid one visible region at a time and captures each one with its grid
offset; it fails if any grid pixel is left out of every part (`stitched.json`: the drawn content
reaches the last column of every capture). The page clips the container, so for the capture only
the container is sized to the region the window shows. A 2x pilots capture is wider than the WebP
limit (16383 px), so `stitch-captures.mjs` writes it in two slices.

**Artistic reading at game size (1x and 2x):**

| | Melo |
| --- | --- |
| Identity | Big bald head with a short blond fringe around the back, blue eyes, charcoal-plum cassock with a shoulder mantle and two rows of gold buttons, bare shins and dark sandals with cream straps. Palette sampled from `melo.png`. No weapon |
| Kit | Cassock, mantle and sandals in every frame of every clip (no part bound to an effect; `MeloRigAtlas.test.ts`). The hand light and the halo are `fx` |
| Weight | Light healer: short contained steps, legs planted in every attack and in the prayer |
| Anticipation | attacking1 (blessing, the legacy spellcast): hands folded at the chest for 3 ticks, arms open, then rise while light gathers above the head. attacking2: the palm draws back to the chest for 3 ticks, gathering light |
| Impact | attacking1: arms high with a gold flash above the head, then the arms lower. attacking2: the arm thrust at the target with a flash on the palm, then recovery |
| Casting loop | Healing Prayer: palms joined before the chest, a gold halo turning and pulsing behind him |
| Feet | Nothing below the feet line (checked by `PilotAtlases.test.ts` on every frame) |

**Known limits:**

- The legacy LPC idle row of `melo.png` shows the unclothed base body (it is how the legacy sheet
  is drawn, and the legacy visual plays it in the game too). The atlas idle keeps the cassock.
- Seen from the side, the raised blessing arm passes in front of the face; the hand and the flash
  carry the impact there.

## 2. Fights with migrated and legacy creatures

The script runs on the Vite dev server inside `mcr.microsoft.com/playwright:v1.65.1-noble`. Roster:
Melo, Megumin (same class contract), Dranho, Iago, Banguela (LPC, the same rows, not migrated) and
Fandral (SVG) against Skeleton x3, Zombie, Armored Skeleton and Skeleton Necromancer (LPC).

| Check | Result |
| --- | --- |
| Texture / initial frame | Melo: his own key `melo` on `idle_down_0` (page 533x422) |
| Sprite size and origin | 64x64, origin 0.5, 0.75 for every unit |
| Arcade body | Melo: exactly 64x64 @0,0 in every frame of the fight |
| Depth | Melo is drawn at the depth of his grid row in 50/50 samples |
| Repeated units | 1 texture and 20 animation definitions per migrated creature; more Melos, Megumins, Iagos, Dranhos, skeletons and zombies add nothing |
| attacking1 / attacking2 (controlled, attack speed 1) | 2000 ms / 2000 ms (expected 2000 ms); `landAttack` fires once each, on frame 11/12 at 1667 ms |
| Melo's own attack choice | 4 attacks alternate `attacking1`/`attacking2`, no draw from `Phaser.Math.RND` during them, one Holybolt per attack, launched from Melo on the impact frame the atlas declares |
| Healing Prayer (normal combat flow) | Allies wounded to distinct shares; Melo's mana filled; the game casts on the next step. The three lowest shares (Dranho, Banguela, Iago) are healed, credited to Melo's Healing Prayer, and a HolyHeal appears on each of them on the cast step (0 px offset). Nothing is healed before the cast |

Capture: `battle-melo.webp`, taken during the round (`fighting`), with the Healing Prayer light on
three allies, the atlas skeletons and zombie and the LPC Armored Skeleton.

Vitest (`__tests__/game-creatures/MeloRigAtlas.test.ts`):

- Melo on his own `-rig` atlas, with `meta.legacy` declaring the spellcast and shoot rows;
- atlas: `attacking1`, `attacking2`, `attacking1`, one Holybolt on each impact; legacy: `attacking`
  twice on the spellcast row; no `Phaser.Math.RND` draw; repeated Melos add no animation;
- Healing Prayer with both visuals: the three lowest shares are healed (their health rises, the
  others keep theirs) and a HolyHeal is created at each of them;
- the same legacy choice gives sprite and portrait; with the entry removed from
  `RIG_ATLAS_MIGRATIONS` the registry still loads, Melo is on the default LPC sheet and the other
  migrated characters keep their atlas; a missing or malformed atlas cache fails explicitly;
- the kit slots in every view, never bound to an effect.

Mutations checked: `getAttackingAnimation` returning `attacking` again turns the atlas case red;
choosing the variant with `Phaser.Math.RND` turns it red; `CreatureCombat.heal` returning early
turns both Healing Prayer cases red. `previewCompare.test.ts` covers Melo's five legacy actions in
the four directions and a malformed `casting` row dropped alone.

## 3. Memory, frames, download and load time

| Creature | Legacy page (RGBA) | Atlas page (RGBA) | Ratio | Legacy download | Atlas download (PNG + JSON) | Frames played (atlas) | Unique frames | Load time, median of 7 (legacy -> atlas) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Melo | 832x3456 = 11,232 KiB | 533x422 = 878.6 KiB | 0.078 | 218,124 B | 266,788 B (PNG 216,235) | 176 | 116 | 317.4 ms -> 101.2 ms |

- **Memory:** texture memory drops by 92% (11.2 MiB to 0.86 MiB).
- **Download:** 48.7 KB more than the LPC sheet, under the ~300 KB budget of the migration criteria.
- **Frames:** the LPC class plays 68 frames (idle, walk and the spellcast row; it never plays the
  casting row it extracts). The atlas plays 176 frames from 116 unique rectangles.
- **Load time:** measured as in GRI-36/GRI-65 through the game's own visual definition in a probe
  scene, 7 samples each with cache-busting URLs (`melo-check.json` → `load`). The atlas makes two
  requests (PNG and JSON). The samples vary a lot (legacy 184–458 ms, atlas 12–207 ms) on a shared
  host. `load-times.json` keeps the medians with the SHA-256 of the measured atlas PNG and JSON; the
  exporter copies them into the inventory (`RigLoadTimes.test.ts`).

### Cost in battle

6 Melos against Skeleton x3, damage disabled, 60 s per scenario (`GF_COST_SECONDS=60`), only
consecutive frames in `fighting` with the whole roster alive:

| Scenario | Measured frames (one contiguous segment) | Step + render CPU median / p95 | Frame interval median / p95 |
| --- | --- | --- | --- |
| Melo x6, atlas | 177 | 1.6 / 8.4 ms | 311.7 / 495.8 ms |
| Melo x6, legacy | 203 | 1.5 / 7.3 ms | 293.7 / 415.3 ms |

Environment: headless Chromium 159 with WebGL on SwiftShader (software), AMD EPYC 9355P (8 CPUs,
shared), viewport 1600x1000. The frame interval reflects software rasterization on a loaded host.
The CPU cost is in the same range for both formats. Criterion 7 of GRI-36 stays **open**: measure
the cost on a desktop browser with a GPU.

## 4. Returning to the old visual without touching saves

The debug menu switch "visual anterior (pilotos do rig)" lists `melo (LPC)`. The script switches
Melo alone to his legacy sheet and back, with Melo, Iago and Dranho on the saved team:

| Step | Floor / gold / lives | Melo texture | Other migrated textures | Melo portrait | Run keys |
| --- | --- | --- | --- | --- | --- |
| Before the switch | 1 / 1 / 10 | 533x422 | dranho, iago, zombie, skeleton, maximus, mordred, megumin, chichi on their atlas | `portraits/melo-rig.webp` | — |
| Legacy Melo (after reload) | same | **832x3456** | unchanged | **`portraits/melo.webp`** | identical |
| Back to atlas (after reload) | same | 533x422 | unchanged | `portraits/melo-rig.webp` | identical; legacy key removed |

Captures: `reversal-legacy.webp` and `reversal-atlas.webp`.

**Avatar in the run history** (`RecordItem` → `CharacterAvatar`, 48 px, after each reload):

| Option | Image file shown | Loaded | Bytes served |
| --- | --- | --- | --- |
| Legacy | `/assets/portraits/melo.webp` | yes, 34x34 natural, 48x48 rendered | same SHA-256 as the committed file |
| Atlas | `/assets/portraits/melo-rig.webp` | yes, 64x64 natural, 48x48 rendered | same SHA-256 as the committed file |

Captures: `history-avatar-legacy.webp` and `history-avatar-atlas.webp`.

**Reverting for good:** remove `{ name: "melo", ... }` from `RIG_ATLAS_MIGRATIONS`, and nothing else.
The registry registers Melo through `rigAtlasVisualOrDefault("melo")`, which falls back to the
default LPC sheet. `characters/melo.png` and `portraits/melo.webp` never left `public/`.

## 5. Portrait

`portraits/melo-rig.webp` is exported from the same rig (GRI-87 exporter): 64x64, transparent
background, 1 px contour, lossless WebP, first `idle` pose in the `front` view. The wide shoulder
mantle painted the bottom corners of the default crop, so the skin sets `portrait.crop`
(34 px at 15,10: head, fringe, mantle and buttons).

`melo-portrait-sizes.png` shows the legacy portrait above and the rig portrait below at 64, 48, 35,
30 and 20 px and in the round 48 px avatar; `melo-portrait-4x.png` is the 4x nearest view over a
checkerboard. The bald head, blue eyes and gold buttons stay readable down to 20 px, and the
corners stay empty.

## How to reproduce

```sh
pnpm atlas:creatures --check
pnpm test
docker run --rm --ipc=host -e GF_COST_SECONDS=60 -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <out>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-67/run-in-docker.sh
node docs/evidence/gri-67/stitch-captures.mjs <out> docs/evidence/gri-67   # preview parts -> .webp
# GF_ONLY=preview|load|battle|cost runs one section; GF_PREVIEW_VIEWS=melo|pilotos one preview view
```
