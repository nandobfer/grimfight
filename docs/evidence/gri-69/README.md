# GRI-69: Fandral migrated to the rig atlas, with a new portrait

Branch `feat/gri-69-migrar-fandral-para-o-atlas-do-rig-2d-co`. The process is in
`docs/creature-rig.md` (section "Fandral on the quadruped rig"), and the migration criteria are in
`docs/evidence/gri-36/README.md`.

All the measurements below were taken on the atlas of **plan version 3**: the black cat with animated
flames on the shared quadruped rig, after integrating `origin/main` 1.48.0 (Melo, Freud, Rokmora,
Ragnaros, Yue and Jacrost, on top of Frank, Reno, Banguela, Rukia, Ymir and Helyna with her forms).

The raw data comes from three sources:

- `fandral-check.json`, written by `fandral-check.mjs` (`run-in-docker.sh`). The script is adapted
  from the GRI-65 one, which stays untouched. Its sections come from two runs on the same committed
  files, listed in `fandral-check.json` → `runs` (see "Runs");
- the Fandral row of `docs/evidence/gri-36/inventory.json`, written by `pnpm atlas:creatures`. Its
  `loadTime` comes from `docs/evidence/gri-36/load-times.json`;
- `fandral-portrait-sizes.png` and `fandral-portrait-4x.png`, written by
  `pnpm atlas:creatures --sheet`.

| Creature | Replaces | What it tests |
| --- | --- | --- |
| Fandral | `characters/fandral.svg` (standard SVG layout, 576x1280) | A creature on the shared quadruped rig replacing an **SVG** sheet: the black cat of the Druid of the Flame, with animated flames. A melee assassin whose ability (Flame Slash) pounces onto the target and rakes the grid around it |

## Black cat with animated flames on the quadruped rig (plan version 3)

The first version kept the black cat of `fandral.svg` on a rig of its own. In the preview, the owner
found it unacceptable and asked for Fandral to follow Helyna's cat and bear: he is a Druid of the
Flame (World of Warcraft), so his form is a cat with fire. Version 2 rebuilt him on the shared
quadruped rig, with a body of fire. In the preview of version 2, the owner asked for two more
changes: the flames should move, and the fur should be dark, black. Version 3 does both.

**Scope of the new identity:** it is the whole visual of Fandral, who has no other form. The black fur
and the fire eyes, claws and rune come from `fandral.svg`; the silhouette (a big cat standing on four
legs instead of a small sitting cat) and the moving flames are new:

- the side-by-side preview shows both cats next to each other on purpose;
- the debug-menu reversal brings back `fandral.svg` and `portraits/fandral.webp` exactly. Both files
  are untouched.

- **Rig:** `proportionedQuadrupedRig("quadruped-fandral", FANDRAL_PROPORTIONS)`, the bones of
  `QUADRUPED_RIG` with the proportions of a lean big cat: a little longer and taller than the jaguar,
  as narrow. The feet pivot is `QUADRUPED_FEET` (the shadow center of every creature).
- **Poses:** the shared library `quadrupedActionPoses` (diagonal trot, claw swipe, bite, raised roar
  and the planted paws), drawn at `FANDRAL_SCALE` from the feet like the jaguar, and six breath poses
  for the idle loop built with the same helpers. His scale and hitbox in the game do not change.
- **Fur** (`assets-src/creatures/fandral/parts/{defs,front,back,side}.svg`): the jaguar's anatomy
  (`druid_cat`) as the model of volumes, painted with the fur of `fandral.svg`:
  - blue-black, lit from above (`#303449`, `#121622`, `#06070d`), with a blue sheen along the back
    and the head so he reads on the dark arena;
  - a darker belly and legs;
  - the ember rune of the legacy sheet on the flank;
  - fire eyes (the legacy eye gradient) in dark sockets;
  - glowing claws.

  The outline is the legacy `#05060a`.
- **Flames** (`parts/flames.svg`): the crest along the spine, the mane, the ears, the tail flame (in
  the front view, where the rig draws no tail, it licks up behind the back) and the four paws, in the
  fire of `fandral.svg` (`#fff4a3`, `#f97316`, `#b91c1c`). Each flame is a part of its own in three
  phases (see "Animated flames" below).
- **Effects** (`parts/fx.svg`, through the `fxSource` option of `quadrupedSkin`):
  - fire claws on the swipe;
  - a fire bite;
  - the ring of fire of his casting, as in `fandral.svg`;
  - the same contact shadow as the other quadrupeds.

  Helyna's forms keep the shared `../rig/quadrupedFx.svg`. Their atlases did not change (`pnpm
  atlas:creatures --check`, and they are absent from the diff).
- **Kit:** in every frame of every clip and view, the cat keeps his fur parts (body, head with the
  fire eyes, paws with the claws, tail) and every flame, each in exactly one phase.

### Animated flames

The atlas only holds pre-rendered frames, so a moving flame is a flame drawn differently in each
frame. Each flame has three phases (`a`, `b`, `c`): the same base for each flame tongue, with a
different height, lean and tips. Each phase is a part bound to a pose effect (`flameA`, `flameB`,
`flameC`). `withFlamePhases` (in the skin) gives every frame of every clip its own pose variant with
one phase lit:

- consecutive frames never share a phase, the wrap of a loop included;
- a pose held for several ticks becomes as many frames with the phase changing, so the flames never
  freeze;
- the ticks and the impact frame do not change;
- tongues next to each other and the four paws start on different shapes, so they do not move in
  step.

**Clips (same frame counts and impact frames as `fandral.svg`, except the finer idle):**

| Clip | Legacy frames | Atlas frames | Impact (legacy / atlas) | Content |
| --- | --- | --- | --- | --- |
| idle | 2 (3 fps, 667 ms) | 6 (9 fps, 667 ms) | — | breath up and down, the tail swaying, the flames flickering |
| walking | 9 | 9 | — | diagonal trot of the shared library |
| attacking1 | 8 | 8 | 5 / 5 | rest, rear up (2 ticks), wind up, **fire claws** (swipe), follow-through (2 ticks), rest |
| attacking2 | 6 | 6 | 4 / 4 | crouch (2 ticks), pounce, **fire bite**, follow-through, rest |
| casting | 7 | 7 | — | raised roar with the ring of fire growing and fading |

The idle loop keeps the length of the legacy row in 6 frames instead of 2 (plan v3, D4), so the
flames change three times per breath instead of twice. Walking and casting play at the legacy row
rates (`svgSpritesheetFrameRate`). `FandralRig.test.ts` checks this table against
`SvgSpritesheetLayout`, and the flames: one phase per flame in every frame, a new phase on every
frame, all three phases in every clip. The tail whip of the legacy second attack is the bite of the
cat library (plan v2, D3).

## 1. Comparison in the preview (5 actions x 4 directions, pause, frame by frame)

- `/preview/creature-fandral` shows `fandral.svg` and the atlas side by side, 20 cells on each side.
- `/preview/creature-pilotos` shows every rig atlas of the served manifest, Fandral included with
  his 20 action/direction cells. The script reads the expected list from the manifest, as in GRI-65.

| View | Compared animations (legacy + atlas) | Attack sprites on their impact frame after "Ir ao impacto" |
| --- | --- | --- |
| fandral | 20 + 20 | 16/16 |
| pilotos | 0 + 640 (32 atlases x 20; Fandral: 20 of 20 cells) | 256/256 |

The script also checks three more things: every compared animation has all of its frames, stepping
moves the paused animations, and realigning puts every sprite back on frame 1.

Captures:

- `preview-fandral-1x.webp` (real scale), `preview-fandral-2x.webp` and `preview-fandral-4x.webp`;
- `preview-fandral-impact.webp` (2x, every attack cell on its impact frame);
- `preview-fandral-stepped.webp` (paused and stepped);
- `preview-pilotos-1x-{1,2}.webp`, `preview-pilotos-2x-{1,2,3,4}.webp`, `preview-pilotos-stepped-{1,2,3,4}.webp`
  and `preview-pilotos-impact-{1,2,3,4}.webp`. The pilots grid is 26656 px wide at 1x and 51232 px at
  2x, and WebP holds at most 16383 px a side, so each capture is published as vertical slices of
  16000 px that join edge to edge.

**The whole grid in every capture (review round 1 of plan v2).** The compare grid is the spacer
inside the scroll container. Its canvas only covers the visible region, and its camera scrolls with
the container (`src/preview/PreviewPhaserCanvas.tsx`). The earlier capture walked the canvas
(`canvas.width` x `canvas.height`) and recorded its parts in canvas coordinates. For the pilots grid
at 2x, that is one viewport: `preview-pilotos-2x.webp` showed only a stretch of the catalog, without
Fandral, while the report still said `covered: true`.

The capture now works on the grid itself:

- it walks the spacer in its own (world) coordinates, scrolling the container (and the page) over
  it;
- it clips each part to the canvas where the camera draws it;
- it records the offset of each part in the grid.

The window is 4600 px wide. With 4300 px, the right 183 px of the 4096 px scroll container fell
outside the window, after the preview sidebar, so the last columns of a grid scrolled to its end were
never captured. Each capture also records the visible size of the container and of the canvas
(`viewportFit`). The canvas covered the container in every capture. The fill pass after the grid walk
may add one part per part of the walk: with 32 atlases the 2x pilots grid is 13 viewports wide, and
the former fixed bound of 12 left the last column of the bottom band out.

The script fails in three cases:

- a sampled grid point is outside every part;
- the canvas does not cover the visible part of the container;
- the scene does not have Fandral's 20 atlas sprites inside the captured grid.

`stitch-captures.mjs` joins the parts into the committed `.webp` files at the grid size. It also
checks, in each published image, that every one of Fandral's 20 sprite boxes is drawn (enough pixels
differ from the box background), and fails otherwise. `fandral-check.json` → `preview.stitched`
records the grid size, the parts, the published files, how far the content reaches and
`fandralCellsDrawn` (20/20 in all nine captures). A capture that fails also goes into the report's
`problems` (prefixed `stitch: `) and sets its `ok` to false; a new stitching replaces the `stitch: `
problems of the previous one (`__tests__/evidence/FandralStitchCaptures.test.ts`).

**Artistic reading at game size (1x and 2x):**

| | Fandral |
| --- | --- |
| Identity | The black cat of the Druid of the Flame: the blue-black fur of `fandral.svg` with a sheen on the back and head, the ember rune on the flank, fire eyes in dark sockets, glowing claws, and flames on the spine, the neck, the ears, the tail tip and the four paws. Outline `#05060a` |
| Flames | Animated in every clip: one of three phases per flame and per frame, a new phase on every frame. Standing still, the idle loop changes them three times per breath |
| Silhouette | The jaguar's anatomy, a little longer and taller: a big cat standing on four legs in profile, a broad face from the front, the rump and tail from the back. At 1x the black body reads by the sheen of its back and its outline, and the flames break the silhouette |
| Weight | Light and quick, like the jaguar: diagonal trot with a long stride and a loose tail |
| Anticipation | Claw: 2 ticks rearing up on the hind legs, then the wind-up with the paw raised. Bite: 2 ticks crouched, then the pounce |
| Impact | Claw: the fore paw strikes with the fire claws on the target side, then a 2-tick follow-through. Bite: the head lunges with the fire bite. From the back, both effects land beyond the head |
| Casting loop | Raised roar, with the ring of fire growing and fading around the cat |
| Feet | No paw, flame or effect goes below the feet line in any frame (`PilotAtlases.test.ts`). Idle and casting frames share one ground row |

**Known limits of the art:** a black cat on the dark arena relies on the blue sheen of the back and
head and on the flames to stand out. The flicker is three phases per flame: at game speed it must read
as burning, not as blinking. The owner's review at game speed in the preview is still the final
check.

## 2. Fights with migrated and legacy creatures

The script runs on the Vite dev server inside `mcr.microsoft.com/playwright:v1.65.1-noble`. The
creatures are built through the game registries:

- Fandral, Dranho, Iago, Chichi and Helyna (atlases) and Yue (legacy sheet), against Skeleton x3,
  Zombie, Armored Skeleton (LPC) and Skeleton Necromancer (LPC);
- the fight runs with `Game.headlessStep` (11.1 s of game time until the round ended).

| Check | Result |
| --- | --- |
| Texture / initial frame | Fandral: his own key `fandral` on `idle_down_0` at creation (page 706x410). The frame is read right when the unit is created: the idle loop now plays at 9 fps, so a later read already found it on `idle_down_1` |
| Sprite size and origin | 64x64, origin 0.5, 0.75 for every unit |
| Arcade body | Fandral: exactly 64x64 @0,0 when created and in every frame of the fight, the geometry of the legacy creatures |
| Depth | Fandral is drawn at the depth of his grid row in 22/22 samples |
| Animations played | Fandral: idle, walking, attacking1 and attacking2. No missing-frame or texture warning |
| Repeated units | 1 texture and 20 animation definitions for each migrated creature checked (Dranho, Iago, Zombie, Skeleton, Chichi, Fandral). More copies add nothing |
| Fandral attacking1 / attacking2 (controlled) | 883 ms / 883 ms (expected 870 ms, within the 2-step tolerance). `landAttack` fires once each, on frame 5/8 and on frame 4/6, the same frames as `fandral.svg` |
| Flame Slash, in range | Through the normal combat flow: Fandral fills his mana and the game casts. One slash is drawn on 3 cells, with the target inside them. **At the impact, the claws on screen are centered 5 px / 2 px (x / y) from the centre of the slashed cells, here the target's own cell (cells of 70x66 px)**. **Timing on the real sweep tween (conclusive):** 21 updates; 10 before the impact progress (0.48) with the target unhurt, the last at 0.459; the impact fired by update 10, the first to reach the threshold, at 0.545, 1950 ms into a 3781 ms sweep (tweens at a tenth of their speed). It hits the target and its neighbour. **The target takes the real damage: 112 -> 80 health.** The same impact shows **one fire damage number "32" at the target** and asks the scene for **one fire hit effect on the target, at its exact position**. The graphic is drawn above Fandral and destroyed at the end of the sweep, and Fandral stops casting |
| Flame Slash, pounce | Cast from afar: Fandral pounces 211 px, then draws one slash on 3 cells with the target inside them. The claws are 5 px / 1 px from their centre at the impact. Timing (conclusive): 20 updates; 9 before the threshold with the target unhurt, the last at 0.436; the impact fired by update 9, the first to reach it, at 0.523, 1856 ms into a 3704 ms sweep. It takes the target from 478 to 465 health, shows one fire damage number "13" at the target and plays one fire hit effect at the target's position. The graphic is cleaned and the cast ends |
| Resources | The two casts add no texture and no animation definition (1 / 20 before and after) |

The Flame Slash check runs on the real game loop, because the slash and the pounce are tweens and
headless steps do not advance tweens. It records the strokes the slash graphic actually draws
(`lineBetween`, reset by each `clear`). At the impact, it compares the centre of the strokes with the
centre of the slashed cells. Those cells are the target's cell (at the cast) and its neighbours
across Fandral's facing, clipped to the grid, and the target must lie inside them. At a grid edge
only two cells remain, so their centre is half a cell off the target's own cell. One run cast the
pounce on a target in the first column: the claws sat on the two slashed cells, 38 px from the
target's cell centre, which the previous reference reported as a problem. The offset from the
target's cell is still recorded. The claws stay on those cells even if the target walks on during a
slow sweep. The script also records three things around the hit:

- the target's health right before and after;
- every hit effect the scene is asked to play (`onHitFx`) during the hit;
- every damage number the hit makes visible. These are read right after the hit, before their float
  tween moves them.

**Impact timing (review rounds 1 and 2 of plan v3).** The game fires the impact in two ways: from the
first update of the sweep tween whose progress reaches `FANDRAL_FLAME_SLASH_IMPACT_PROGRESS`, or from
the completion of the tween if no update got there (a fallback). The earlier samples could not tell
them apart: on the slow host the first update came at the end of the sweep. The script now wraps the
real sweep tween (`tweens.addCounter` during the cast) and records:

- every update, with its index, its progress and the target's health when it starts;
- the callback that fired the impact (`update` or `complete`), the index of that update and its
  progress.

During these checks the tweens run at a tenth of their speed, so a sweep spans enough rendered
frames. Progress, not time, decides the impact, so the outcome does not change. `flameSlashTiming.mjs`
classifies each cast (the page imports it, and `__tests__/evidence/FandralFlameSlashTiming.test.ts`
tests it):

- **conclusive:** at least one update before the impact progress with the target not yet hurt, then
  the impact fired by **the first update that reaches that progress**, at most
  `FLAME_SLASH_MAX_OVERSHOOT` past it, before the sweep completes;
- **late:** an update reached the impact progress and the impact fired on a later update, or only on
  completion. With updates at 0.40, 0.55 and 0.98, an impact on 0.98 is late. The case fails at once;
- **inconclusive:** no unhurt update before the impact progress, or a first eligible update that
  skipped most of the sweep. The cast is tried again, up to three times, and the case fails if it
  stays inconclusive.

Both cases were conclusive at the first cast (table above). The previous case's burn may still tick
on the target, so each slash starts with its target at full health. The creatures the impact finds
are read before it lands.

During the check the allies ignore damage and the enemies take only Fandral's hits, so the units
stay on the field. During a slowed sweep the game may retarget Fandral to another enemy, and the
impact must then hurt that one. The script fails if any of these holds:

- the target takes no damage;
- the impact shows no damage number at the target (within 2.5 px, 18 px above it), shows more than
  one, or shows a number other than the health the target lost;
- the impact does not play exactly one fire hit effect on the target at its position;
- the target is outside the slashed cells, or the claws are half a cell or more from their centre;
- the impact does not land exactly once during the sweep;
- the impact timing is late, or stays inconclusive after three casts.

Capture: `battle-fandral.webp`. It was taken 2.5 s into the round, while the scene was still in
`fighting` (checked before and after). On screen: Fandral, the atlas pilots, Chichi and Helyna, next
to the legacy Yue and the LPC Armored Skeleton.

Vitest repeats these checks on the Phaser stub:

- in `__tests__/creature-rig/FandralRig.test.ts` (pure):
  - the bones of the shared quadruped rig, the feet pivot `QUADRUPED_FEET` and the `head` bone;
  - frame counts, impact frames and loop timing equal to `SvgSpritesheetLayout`;
  - the kit in every frame and view (the tail flame inside `f-rump` from the front);
  - his own fire effects (`parts/fx.svg`, not the shared ones);
  - the fire claws only on attacking1, the fire bite only on attacking2 and the ring only while
    casting;
  - the figure at `FANDRAL_SCALE` in every pose;
  - level pads on every paw in the side view (the shared `plantPaws`). Removing `plantPaws` from the
    quadruped library turns this test red (checked by mutation);
- in `__tests__/creature-rig/QuadrupedRig.test.ts`: the same pivot in every pose of every creature
  on the quadruped rig, Fandral included;
- in `__tests__/game-creatures/FandralRigAtlas.test.ts`:
  - Fandral is registered on his atlas, and `fandral.svg` is never preloaded with it;
  - repeated Fandrals share one texture and one set of definitions;
  - the Flame Slash runs for real in a fighting arena with a real grid geometry. At mid-sweep the
    recorded claw strokes are centered on the target's cell. At the impact progress the zombie
    target loses health, exactly once. The same impact shows one fire damage number at the target,
    with the health it lost, and plays one fire hit effect on the target at its position. The rest
    of the sweep and its end do nothing more. Four mutations turn it red (checked):
    - removing the damage call in `Fandral.hitFlameSlashBounds`;
    - drawing the claws shifted away from the target;
    - removing the damage number in `CreatureCombat.takeDamage`;
    - shifting the hit effect away from the target;
  - the slash cleans its graphic, tween and listeners when the round changes;
  - the legacy choice plays the SVG rows again under the same keys;
- in `__tests__/game-creatures/FandralMigrationRemoval.test.ts`: with the Fandral entry removed from
  `RIG_ATLAS_MIGRATIONS`:
  - the character registry still loads, and Fandral is on `fandral.svg`;
  - his atlas stays exported for the preview;
  - every other migrated character keeps the atlas of each of its textures: its own, and for Helyna
    her bear and jaguar forms inside her shapeshift visual;
- in `__tests__/creature-visual/CreatureVisualMigration.test.ts`:
  - Fandral's atlas paths are checked from an explicit entry;
  - his portrait is checked with and without his entry in the list (the entry is removed and
    restored inside the test);
  - removing the entry for good therefore leaves the suite green with no other edit;
- in `PilotAtlases.test.ts` and `PilotsCombatFlow.test.ts`: the generic checks over every exported
  atlas (frames, feet, ground row, timing, mirror, memory, loader, impact frame and shared
  definitions) include Fandral.

## 3. Memory, frames, download and load time

| Creature | Legacy page (RGBA) | Atlas page (RGBA) | Ratio | Legacy download | Atlas download (PNG + JSON) | Frames played (atlas) | Unique frames | Load time, median of 7 (legacy -> atlas) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Fandral | 576x1280 = 2,880 KiB | 706x410 = 1,131 KiB | 0.393 | 41,959 B | 351,544 B (PNG 293,996) | 144 (legacy 128) | 132 | 245 ms -> 205 ms |

**Measured files.** `fandral-check.json` → `assets.sha256` holds the SHA-256 of the committed atlas
PNG and JSON, of `fandral.svg` and of both portraits. Both runs measured the same files. Each load
row records the hash of the bytes the dev server served, and the script fails if those differ from
the committed files.

**Reading:**

- **Memory:** texture memory drops by 61% (2.8 MiB to 1.1 MiB). The SVG sheet is rasterized at its
  full 576x1280 size.
- **Download:** the atlas is 352 KB, **above the ~300 KB target** of the migration criteria (plan v3,
  D5). It is 8.4 times the SVG, for three reasons:
  - the SVG is vector text of a few reusable shapes;
  - the atlas is a raster of 132 distinct frames;
  - the animated flames make almost every played frame unique (92 unique frames before them, in
    version 2).

  Accepted as the GRI-36 criteria allow, with this justification: the flames that move were the
  owner's request, and they only exist as different pre-rendered frames. The memory, which is what
  the game keeps, stays far under the legacy sheet's.
- **Frames:** the legacy sheet plays 128 frames (2 + 9 + 8 + 6 + 7 per direction), the atlas 144
  (6 + 9 + 8 + 6 + 7: the finer idle loop). The atlas packs them into 132 unique rectangles.
- **Load time:** measured as in GRI-65 (7 cache-busted loads through the game's own visual
  definition). The medians are 245 ms (SVG, which the browser rasterizes) and 205 ms (atlas, two
  requests); the samples go from 155 to 280 ms with the host load. They are in
  `fandral-check.json` → `load`. They are copied to `docs/evidence/gri-36/load-times.json` and,
  through `pnpm atlas:creatures`, to the inventory row. `RigLoadTimes.test.ts` checks the medians and
  hashes.

### Cost in battle

The fixed fight is run once with the atlas and once with the legacy sheet, switched through the
debug menu:

- 6 Fandrals against Skeleton x3;
- damage disabled;
- only consecutive frames in `fighting` with the whole roster alive count.

| Scenario | Measured frames (one contiguous segment) | Step + render CPU median / p95 | Frame interval median / p95 |
| --- | --- | --- | --- |
| Fandral x6, atlas | 551 | 1.3 / 3.1 ms | 206 / 301 ms |
| Fandral x6, legacy | 248 | 1.6 / 55.1 ms | 420 / 778 ms |

Each scenario is sampled for 120 s (`GF_COST_SECONDS=120`). The software renderer drew about 2 to 5 frames
per second on the shared host. As in GRI-36, GRI-38 and GRI-65, the frame interval reflects software
rasterization, not the creatures, and the CPU cost is in the same range for both formats.
**Criterion 7 of GRI-36 stays open:** measure the cost on a desktop browser with a GPU.

## 4. Returning to the old visual without touching saves

The debug menu switch "visual anterior (pilotos do rig)" lists `fandral (SVG)`. The script switches
Fandral alone to `fandral.svg` and then back, with Fandral, Iago and Dranho on the saved team:

| Step | Floor / gold / lives | Team | Textures (dranho, iago, zombie, skeleton, maximus, mordred, chichi, fandral) | Fandral portrait | Run keys |
| --- | --- | --- | --- | --- | --- |
| Before the switch | 1 / 1 / 10 | dranho, fandral, iago | 1004x230, 842x273, 830x241, 1229x152, 716x253, 418x469, 547x312, 706x410 | `portraits/fandral-rig.webp` | — |
| Legacy Fandral (after reload) | 1 / 1 / 10 | same ids and levels | same, Fandral **576x1280** | **`portraits/fandral.webp`** | identical |
| Back to atlas (after reload) | 1 / 1 / 10 | same | 1004x230, 842x273, 830x241, 1229x152, 716x253, 418x469, 547x312, 706x410 | `portraits/fandral-rig.webp` | identical; legacy key removed |

Only Fandral changes visual, and his portrait follows the sprite. The other migrated creatures keep
their atlas. Captures: `reversal-legacy.webp` and `reversal-atlas.webp`.

**Avatar in the run history** (`RecordItem`, `CharacterAvatar` in the level badge, 48 px):

| Option | Image file shown | Loaded | Bytes served |
| --- | --- | --- | --- |
| Legacy | `/assets/portraits/fandral.webp` | yes, 64x64 natural, 48x48 rendered | same SHA-256 as the committed file |
| Atlas | `/assets/portraits/fandral-rig.webp` | yes, 64x64 natural, 48x48 rendered | same SHA-256 as the committed file |

Captures of the circular avatar: `history-avatar-legacy.webp` and `history-avatar-atlas.webp`.

**Reverting for good:** remove `{ name: "fandral", ... }` from `RIG_ATLAS_MIGRATIONS`, and nothing
else. The registry registers Fandral with `rigAtlasVisualOrSvg("fandral")`, the shared helper of the
characters that replaced a standard SVG sheet (Rokmora, Yue, Jacrost).
Without the entry, that call returns the SVG sheet instead of throwing, so the rest of the catalog
keeps loading. `FandralMigrationRemoval.test.ts` covers this path. The Fandral cases of
`CreatureVisualMigration.test.ts` pass in both states. `characters/fandral.svg` and
`portraits/fandral.webp` never left `public/`.

## 5. Portrait

`portraits/fandral-rig.webp` is exported from the same rig by the GRI-87 exporter:

- 64x64, transparent background, 1 px contour, lossless WebP;
- first pose of `idle` in the `front` view, with its first flame phase: the black face with the fire
  eyes, the flame ears and the mane;
- crop `{ x: 18, y: 16, size: 28 }` set in the skin. The quadruped rig has no `pelvis` bone for the
  default crop. This one frames the face, the flame ears and the mane, and no corner is painted.

`fandral-portrait-sizes.png` shows the legacy portrait above and the rig portrait below, at 64, 48,
35, 30 and 20 px and in the round 48 px avatar. The fire eyes are a glowing ellipse in a dark socket
so they read on the black face; the face, the eyes and the flame ears stay readable down to 20 px.
`fandral-portrait-4x.png` is the 4x nearest view over a checkerboard.

## Runs

The host also runs the evidence of other tasks, and a long single run was killed from outside
(exit 137) in the first round. The evidence therefore runs in partial runs in the same output
directory, on the same committed files:

- each partial run (`GF_ONLY`) writes its own report, `fandral-check.<sections>.json`, so a later one
  never overwrites an earlier one;
- `merge-reports.mjs` joins them into `fandral-check.json` and lists each run under `runs`. It
  writes nothing and exits with 1 in three cases:
  - the reports measured other files (different `assets.sha256`);
  - a report ran a section twice;
  - any of the required sections (`preview`, `load`, `battle`, `cost`, `reversal`) is missing, for
    example when a run was killed before writing its report. It lists the missing sections.

  `__tests__/evidence/FandralMergeReports.test.ts` runs the script on temporary directories. It
  covers a merge without the cost report (exit code 1, `cost` and `reversal` named, no
  `fandral-check.json`), a complete merge, and reports of other files.

| Section | Run (report) | Result |
| --- | --- | --- |
| `cost`, `reversal` | `GF_ONLY=cost`, `GF_COST_SECONDS=120` (`fandral-check.cost.json`) | no problem |
| `load`, `battle` | `GF_ONLY=load,battle` (`fandral-check.load-battle.json`) | no problem |
| `preview` | `GF_ONLY=preview` (`fandral-check.preview.json`) | no problem |

## Open items

- Criterion 7 of GRI-36 (cost on a desktop browser with a GPU).
- The owner's visual review at game speed on a real browser, still pending:
  - the black cat of version 3 itself, on the dark arena;
  - the flicker of the flames (burning, not blinking), standing and moving;
  - the timing of the claw and the bite against their impact;
  - the paw contact while trotting;
  - the change of look between idle and walking.

  The headless captures show the paused frames.

## How to reproduce

```sh
pnpm atlas:creatures --check
pnpm test
# A full run writes fandral-check.json directly. A partial run (GF_ONLY=preview|load|battle|cost,
# comma-separated) writes fandral-check.<sections>.json; GF_COST_SECONDS sets the cost window (default 20).
docker run --rm --ipc=host -e GF_ONLY=preview,load,battle -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <out>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-69/run-in-docker.sh
docker run --rm --ipc=host -e GF_ONLY=cost -e GF_COST_SECONDS=120 -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <out>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-69/run-in-docker.sh
node docs/evidence/gri-69/merge-reports.mjs <out>                         # partial reports -> <out>/fandral-check.json (exit 1 if a section is missing or failed)
node docs/evidence/gri-69/stitch-captures.mjs <out> docs/evidence/gri-69  # preview parts -> .webp; results -> <out>/fandral-check.json -> preview.stitched
cp <out>/fandral-check.json docs/evidence/gri-69/fandral-check.json       # the published report, in the same format
```
