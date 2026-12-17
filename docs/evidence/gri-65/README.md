# GRI-65: Chichi migrated to the rig atlas, with a new portrait

Branch `feat/gri-65-migrar-chichi-para-o-atlas-do-rig-2d-com`. The process is in
`docs/creature-rig.md` and the migration criteria in `docs/evidence/gri-36/README.md`.

The raw data comes from three sources:

- `chichi-check.json`, written by `chichi-check.mjs` (`run-in-docker.sh`). The script is adapted
  from the GRI-38 one, which stays untouched;
- the Chichi row of `docs/evidence/gri-36/inventory.json`, written by `pnpm atlas:creatures`. Its
  `loadTime` comes from `docs/evidence/gri-36/load-times.json` (see section 3);
- `chichi-portrait-sizes.png` and `chichi-portrait-4x.png`, written by
  `pnpm atlas:creatures --sheet`.

| Creature | Replaces | What it tests |
| --- | --- | --- |
| Chichi | `characters/chichi.png` (LPC layout, 832x3456) | First **character** migrated from an LPC sheet: the atlas needs its own output next to the legacy PNG. Unarmed melee fighter whose ability summons a translucent copy of herself (Ki Clone) |

## Character atlas next to an LPC sheet

Character atlases used to be written to `characters/<name>.{png,json}`, which would overwrite
`characters/chichi.png`, the sheet the reversal plays. Chichi follows the LPC character path that
Maximus (GRI-48) and Mordred (GRI-47) brought to `main`: `rigAtlasPaths`
(`CreatureVisualMigration.ts`) resolves `characters/<name>-rig.{png,json}` from her
`RIG_ATLAS_MIGRATIONS` entry, and the exporter (`characterPaths("chichi", "lpc")`), the game
(`JsonAtlasCreatureVisualDefinition.fromMigration`) and the tests use the same function. The three
LPC characters stay in the migration list, the exporter and the preview side by side; the other
atlases keep their paths (`--check` stays green, byte for byte).

An exported atlas stays valid when its creature is reverted for good (entry removed from
`RIG_ATLAS_MIGRATIONS`). Its paths come from the exporter entry itself (`exportedRigMigration`), so
the atlas stays in the preview. The tests check every active migration against its exported atlas
(`__tests__/support/rigCatalog.ts`). They also check the catalog with each entry removed, and with
the Chichi entry actually removed (`ChichiMigrationRemoval.test.ts`).

The preview lists the `chichi-rig` atlas under its `meta.creature`, so the route stays
`/preview/creature-chichi` (`groupCreatureFiles` in `vite/assetPreviewManifest.mjs`).

## 1. Comparison in the preview (5 actions x 4 directions, pause, frame by frame)

- `/preview/creature-chichi` shows the legacy LPC sheet and the atlas side by side. The legacy
  casting cell shows "sem animação", as on the zombie and the skeleton.
- `/preview/creature-pilotos` shows every rig atlas of the served manifest. After the merges with
  `origin/main` that is ten: Chichi, Demonic, Dracula, Dranho, Iago, Maximus, Megumin, Mordred,
  Skeleton and Zombie. The script reads the expected list from the manifest the route uses
  (`findPreviewAsset("creature", "pilotos")`, as `docs/evidence/gri-36/pilots-check.mjs` does), so it
  follows the catalog. It requires Chichi in that list and the 20 action/direction cells of every
  listed creature, Chichi's included, and reports a creature drawn but not listed.

| View | Compared animations (legacy + atlas) | Attack sprites on their impact frame after "Ir ao impacto" |
| --- | --- | --- |
| chichi | 16 + 20 (no casting on LPC) | 16/16 |
| pilotos | 0 + 200 (10 atlases x 20; Chichi: 20 of 20 cells) | 80/80 |

The script also checks three more things: every compared animation has all of its frames,
stepping moves the paused animations, and realigning puts every sprite back on frame 1.

**Captures:**

- `preview-chichi-1x.webp` (real scale), `preview-chichi-2x.webp` and
  `preview-chichi-impact.webp` (2x, on the impact);
- `preview-pilotos-1x.webp` (real scale, the ten atlases in the four directions),
  `preview-pilotos-stepped.webp` and `preview-pilotos-impact.webp` (2x). With ten atlases the
  pilots view is captured at 1x and 2x only: at 4x its canvas passes the framebuffer size of the
  headless software renderer (SwiftShader), which fails with "Incomplete Attachment".

**Whole canvas in every capture.** A compare canvas wider or taller than its scroll container is
only painted where it is visible: a plain screenshot of the 1x pilots canvas (3232 px wide) stopped
at about x = 1845, before the `down` and `right` directions. `chichi-check.mjs` (`captureCanvas`)
now scrolls the preview over the canvas and captures each visible region as a part, with its
canvas offset, and fails if any canvas pixel is left out of every part.
The parts take several hundred milliseconds, so every capture is taken with the preview paused
on one frame: the zoom captures press "Alinhar no início" first (every sprite paused on frame 1)
and resume afterwards; the stepped and impact captures are already paused. The script fails if a
sprite is still playing, or changes frame, between the first and the last part.
`stitch-captures.mjs` joins the parts into the committed images and measures where the drawn
content ends (`chichi-check.json` → `preview.stitched`): the last column of the canvas in every
capture (1x pilots: 3231 of 3232 px; 2x pilots: 5791 of 5792 px).

**Artistic reading at game size (1x and 2x):**

| | Chichi |
| --- | --- |
| Identity | Long blonde hair that turns rose toward the tips and covers her back, big blue eyes, a short white tunic with grey shading and a grey sash, bare arms and legs, cream shoes, plum contour (`#2d061b`). The palette is sampled from `chichi.png` |
| Weight transfer | Light and nimble, which contrasts with the heavy zombie and the dry skeleton. Martial guard with the fists before the chest. Kung fu strikes (plan v2): the punch drives from a low horse stance with both soles planted; the kick leans the body back over the standing leg, which alone stays planted (`plantSupportFoot`) so the kicking sole turns to the target |
| Anticipation | Straight punch (thrust row): horse stance, the punching fist chambered at the waist and the other hand forward in guard, for 2 ticks; then the hip turns. Side kick (slash row): the near knee chambers up to the hip, for 2 ticks; then the leg starts to extend |
| Impact | Punch: the arm fully extended toward the target with a jade ki streak at the fist (hold 2) while the guard hand returns to the waist, then the fist goes back to the waist and she recovers to guard. Kick (side view): the leg extended horizontally, sole to the target, with a jade ki burst on the sole, then the foot returns to the ground. Toward the camera or away from it, the kick is foreshortened and angled out so the leg clears the tunic and the hair, with the burst on the sole drawn over everything. Seen from the back (`up`), the punch lands beyond her head: the streak rises above the hair |
| Casting loop | Meditation: palms joined before the chest around a jade ki orb, a ki ring turning and pulsing around her. The LPC sheet has no casting row; the loop keeps the standard cycle |
| Readability at 1x | Hair, tunic and limbs read in every direction. The arms carry a thin skin-dark edge, so they stay visible over the tunic and the hair |
| Feet | No limb goes below the feet line (checked by `PilotAtlases.test.ts` on every frame) |

**Known limits of the art:**

- The legacy LPC idle (frame 286) shows a single pose with no guard. The atlas idle breathes in
  guard in the four directions.
- In the front view the punch goes toward the camera, so it reads by its ki streak more than by
  the arm; the kick reads by the leg angled out and the burst on the sole.
- In the back view the long hair covers most of the arms during the punch, as on the LPC sheet;
  the ki streak above the head carries the impact there.

## 2. Fights with migrated and legacy creatures

The script runs on the Vite dev server inside `mcr.microsoft.com/playwright:v1.65.1-noble`. The
creatures are built through the game registries:

- Chichi, Dranho, Iago, Arthas, Fandral and Zairon against Skeleton x3, Zombie, Armored Skeleton
  (LPC) and Skeleton Necromancer (LPC);
- the fight runs with `Game.headlessStep` (7.6 s of game time until the round ended).

| Check | Result |
| --- | --- |
| Texture / initial frame | Chichi: her own key `chichi` on `idle_down_0` (page 547x312) |
| Sprite size and origin | 64x64, origin 0.5, 0.75 for every unit |
| Arcade body | Chichi: exactly 64x64 @0,0 when created and in every frame of the fight, the geometry of the legacy creatures |
| Depth | Chichi is drawn at the depth of her grid row in 15/15 samples |
| Animations played | Chichi: idle, walking, attacking1 and attacking2 in the four directions. No missing-frame or texture warning |
| Repeated units | 1 texture and 20 animation definitions for each migrated creature. Adding Chichi, Iago, Dranho, Skeleton x2 and Zombie adds nothing |
| Chichi attacking1 / attacking2 (controlled, attack speed 1) | 1000 ms / 1000 ms (expected 1000 ms). `landAttack` fires once each: on frame 5/8 at 500 ms and on frame 5/6 at 667 ms, the same frames as the LPC sheet |
| Ki Clone, front / middle / back | Through the normal combat flow: Chichi fills her mana, the game casts, and the round keeps running. The clone is another `chichi` on texture `chichi`, frame `idle_down_0`, 64x64, origin 0.5, 0.75, body 64x64 @0,0, on the minion group. It stays at **alpha 0.4** on every step of its life and plays only Chichi animations. Its leaves FX appears on the clone at the cast (0 px). Three casts add no texture and no animation definition (1 / 20 before and after) |
| Ki Orb (middle) | Chichi's next attack lands 717 ms after the cast. On that impact step the game draws a random delay of 357.4 ms (captured on `Phaser.Math.FloatBetween` itself), and the timer receives exactly that value (`scheduleRoundCall`). The Ki Orb (`WindRazor`, owned by the clone) is launched 366.7 ms later, on the first simulation step at or after that delay, from where the clone stood at the impact (0 px). The check fails if the timer gets any value other than the draw, if the launch comes early, or if it comes more than one step (16.7 ms) late |
| Renewing Mist (back) | The clone channels on the wounded ally (Iago; always an ally of Chichi's team in every update, summoned minions included) from the first combat step after the cast (17 ms). Over 240 updates, both the source glow (first circle) and the start (`moveTo`) of all 18 beam strokes of each update are drawn from the clone (its feet origin, 18 px up), with 0 px of offset |

**Ki Clone opacity fix.** `Chichi.makeClone` used to call `setAlpha(0.4)` before `clone.reset()`,
and `Creature.reset` restores full opacity. The clone was therefore opaque, with the LPC sheet as
well. The alpha is now set after the reset. `ChichiRigAtlas.test.ts` covers this in the three
placements.

The script records these FX through the game's own classes (`WindRazor.fire`,
`RenewingMistChannel.updateBeamPosition`). During those checks the enemies take no damage and do
not cast. Headless steps do not advance tweens, so a skeleton Slam cast there would never finish
its scale tween. The first full run of this round let them cast, and the fight measured afterwards
saw grown skeleton bodies. The battle section was then run again alone; both runs are recorded in
`chichi-check.json` → `battleRun`.

Capture: `battle-chichi.webp`. It is taken 2.5 s into the round, while the scene is still in
`fighting` (checked before and after the capture). On screen are Chichi and her translucent Ki
Clone among the leaves, next to the atlas skeletons and zombie and the LPC Armored Skeleton and
Skeleton Necromancer.

Vitest repeats these checks on the Phaser stub:

- in `__tests__/game-creatures/ChichiRigAtlas.test.ts`:
  - Chichi is registered on her own `-rig` atlas, and the legacy sheet is never preloaded;
  - the Ki Clone in every placement is a translucent Chichi with the same animation definitions;
  - middle: the Ki Orb is created where the clone stands at Chichi's impact, then launched from
    there by the clone. The test controls the random draw: the timer must receive the value drawn
    right before it is scheduled, and the launch must come on the first step at or after it. A
    fixed 950 ms delay in `Chichi.dpsAttack` turns the test red (checked by mutation);
  - back: the clone channels Renewing Mist on the wounded ally, and every beam stroke starts above
    the clone;
  - repeated Chichis and clones add nothing;
  - the reversal plays the LPC rows again, with no casting row;
- in `__tests__/game-creatures/ChichiMigrationRemoval.test.ts`: with the Chichi entry removed from
  `RIG_ATLAS_MIGRATIONS`, the character registry still loads through its normal path. Chichi is
  then on her default LPC sheet, and the other migrated characters keep their atlas.
  `ChichiRigAtlas.test.ts` tests her atlas configuration through an explicit migration list, and
  the other suites derive from the active list. With the entry actually removed, the whole
  `pnpm test` stays green (checked in this round);
- in `PilotAtlases.test.ts`:
  - every exported atlas is written where `rigAtlasPaths` says the game loads it, never over its
    legacy file;
  - the timing, feet, frames and inventory checks cover the Chichi atlas;
- in `PilotsCombatFlow.test.ts`: impact once on the declared frame, and shared definitions.

## 3. Memory, frames, download and load time

| Creature | Legacy page (RGBA) | Atlas page (RGBA) | Ratio | Legacy download | Atlas download (PNG + JSON) | Frames played (atlas) | Unique frames | Load time, median of 7 (legacy -> atlas) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Chichi | 832x3456 = 11,232 KiB | 547x312 = 667 KiB | 0.059 | 229,629 B | 235,876 B (PNG 188,212) | 136 | 108 | 1,199 ms -> 1,000 ms |

**Measured files.** Load, cost and reversal were measured on the final atlas (kung fu strikes,
after the merge with `origin/main`). `chichi-check.json` → `assets.sha256` holds the SHA-256 of the
committed atlas PNG and JSON, of the legacy sheet and of both portraits. Each load row also records
the hash of the bytes the dev server served (`files`); the script fails if they differ from the
committed files or if the loaded page is not the committed atlas size (547x312).

**Reading:**

- **Memory:** texture memory drops by 94% (11.2 MiB to 0.65 MiB).
- **Download:** 6.2 KB more than the LPC sheet, and under the 300 KB budget of the migration
  criteria.
- **Frames:** the LPC sheet plays 100 frames (no casting row). The atlas plays 136 frames from 108
  unique rectangles.
- **Load time:** it is measured the same way as in GRI-36 and GRI-38. This run happened while the
  host was loaded by other jobs (load average up to about 38). The absolute times are therefore much
  higher than in GRI-38, and the 7 samples vary from 415 to 2,383 ms. The atlas makes two requests
  (PNG and JSON), and its median is 198 ms below the single LPC PNG, within that noise. The samples
  are in `chichi-check.json` → `load`.
- **In the inventory:** the exporter cannot measure a browser load, so the medians are kept in
  `docs/evidence/gri-36/load-times.json`, with the runs, the date, the evidence section that holds
  the samples and the SHA-256 of the atlas PNG and JSON measured (`atlasSha256`). Every
  `pnpm atlas:creatures` copies them into the inventory row as `loadTime`
  (`scripts/creature-rig/loadTimes.ts`). `RigLoadTimes.test.ts` checks that the medians match the
  samples of the evidence, that the hashes match the committed atlas files and the files the
  evidence loaded, and that the committed inventory carries exactly that table. A new export of the
  atlas makes the row stale and the test red until it is measured again.

### Cost in battle

The fixed fight is run once with the atlas and once with the legacy sheet, switched through the
debug menu:

- 6 Chichis against Skeleton x3;
- damage disabled;
- only consecutive frames in `fighting` with the whole roster alive count.

| Scenario | Measured frames (one contiguous segment) | Step + render CPU median / p95 | Frame interval median / p95 |
| --- | --- | --- | --- |
| Chichi x6, atlas | 132 | 5.2 / 70.4 ms | 1028 / 2087 ms |
| Chichi x6, legacy | 193 | 3.0 / 61.8 ms | 694 / 1337 ms |

The host load average was about 30 (other jobs), so the software renderer drew about 1 frame per
second. Each scenario is sampled for 150 s (`GF_COST_SECONDS=150`) instead of 20 s, so it reaches
the 60-frame minimum. A first run with 90 s got 48 legacy frames while the load average was above
30 and was discarded (`chichi-check.json` → `finalAssetsRun`).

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

| Step | Floor / gold / lives | Team | Textures (dranho, iago, zombie, skeleton, maximus, mordred, chichi) | Chichi portrait | Run keys |
| --- | --- | --- | --- | --- | --- |
| Before the switch | 1 / 1 / 10 | chichi, dranho, iago | 1004x230, 842x273, 830x241, 1229x152, 716x253, 418x469, 547x312 | `portraits/chichi-rig.webp` | — |
| Legacy Chichi (after reload) | 1 / 1 / 10 | same ids and levels | 1004x230, 842x273, 830x241, 1229x152, 716x253, 418x469, **832x3456** | **`portraits/chichi.webp`** | identical |
| Back to atlas (after reload) | 1 / 1 / 10 | same | 1004x230, 842x273, 830x241, 1229x152, 716x253, 418x469, 547x312 | `portraits/chichi-rig.webp` | identical; legacy key removed |

Only Chichi changes visual, and her portrait follows the sprite. The other migrated creatures
(including Maximus and Mordred) keep their atlas. The atlas Chichi plays before the switch and after
it is the committed one (547x312, checked against the atlas JSON). Captures: `reversal-legacy.webp`
and `reversal-atlas.webp`.

**Avatar in the run history.** Before the switch the script adds a finished run with this team to
the history. After each reload it opens "Histórico" from the main menu, the "Runs" tab, and reads
Chichi's avatar as `RecordItem` renders it (`CharacterAvatar` in the level badge, 48 px):

| Option | Image file shown | Loaded | Bytes served |
| --- | --- | --- | --- |
| Legacy | `/assets/portraits/chichi.webp` | yes, 34x34 natural, 48x48 rendered | same SHA-256 as the committed file |
| Atlas | `/assets/portraits/chichi-rig.webp` | yes, 64x64 natural, 48x48 rendered | same SHA-256 as the committed file |

Captures of the circular avatar: `history-avatar-legacy.webp` and `history-avatar-atlas.webp`.
The face, eyes and hair stay inside the circle in both; the level badge sits on the top-right edge,
outside the face.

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
node docs/evidence/gri-65/stitch-captures.mjs <out> docs/evidence/gri-65   # preview captures in parts -> .webp
# GF_ONLY=preview|load|battle|cost runs one section; GF_COST_SECONDS sets the cost window (default 20,
# 150 for this evidence: docker run -e GF_COST_SECONDS=150 ...)
```
