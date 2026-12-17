# GRI-69: Fandral migrated to the rig atlas, with a new portrait

Branch `feat/gri-69-migrar-fandral-para-o-atlas-do-rig-2d-co`. The process is in
`docs/creature-rig.md` (section "Feline rig of Fandral"), and the migration criteria are in
`docs/evidence/gri-36/README.md`.

All the measurements below were taken **after integrating `origin/main` 1.42.0** (Frank, Reno,
Banguela, Rukia, Ymir and Helyna with her forms), on the final atlas.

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
| Fandral | `characters/fandral.svg` (standard SVG layout, 576x1280) | A quadruped replacing an **SVG** sheet: a black fire cat whose rig, poses and ground compensation live in his own skin. A melee assassin whose ability (Flame Slash) pounces onto the target and rakes the grid around it |

## Feline rig

Fandral is a cat on four paws, so the humanoid pose helpers (`walkPose`, `idlePose`, `plantFeet`)
do not apply. `assets-src/creatures/fandral/fandral.skin.ts` declares its own rig (`FANDRAL_RIG`):
body halves, head, a two-bone tail and four legs with paws. Nothing else in the rig engine or the
other skins changed.

Helyna (GRI-56) brought the shared quadruped rig (`assets-src/creatures/rig/quadruped.ts`) to `main`
while this migration ran. Fandral keeps his own rig: its views reproduce the sitting cat of
`fandral.svg` (front paws near, hind paws behind the body), which the shared rig does not draw.
Moving him to the shared rig would be a separate change.

- **Art:** the parts in `assets-src/creatures/fandral/parts/` are the legacy art of `fandral.svg`
  itself (the same paths, gradients, flames, eyes and ember rune). They sit inside `translate(0 2)`,
  so the paws stand on the feet line (y 56, the shadow center); the legacy cat floated 3 px above its
  shadow. Three placements changed:
  - the toe flames now end on the soles instead of below them;
  - the near paws of the profile are 1 px higher;
  - the claw trail of the back view sits above the ears (see "Back view of the claw").
- **Ground:** `plantPaws(pose, support)` is the single ground compensation, and every pose goes
  through it. Each support paw goes back to its rest height in every view, and the leg above it
  moves, never the paw. The paws left out of `support` keep their own offset and angle: the raking
  paw of the claw and the lifted pair of the trot. `FANDRAL_POSE_SUPPORT` lists the support paws of
  each pose.
- **Kit:** in every frame of every clip, the cat keeps the four paw flames, the tail flame, the fire
  eyes (front and side views) and the ember rune. The claw trail, the tail sweep, the step flames and
  the fire ring are pose effects, shown where the legacy frames show them.

**Clips (same frame counts and impact frames as `fandral.svg`):**

| Clip | Legacy frames | Atlas frames | Impact (legacy / atlas) | Content |
| --- | --- | --- | --- | --- |
| idle | 2 | 2 | — | breath: body, head and tail 1 px up, paws on the ground |
| walking | 9 | 9 | — | diagonal trot (near fore + far hind, then the other pair), step flames on the lifted paws, swinging tail |
| attacking1 | 8 | 8 | 5 / 5 | crouch on the haunches (2 ticks), reach with the near fore paw raised (2 ticks), **fire claw** (paw extended, legacy trail), follow-through, breath, rest |
| attacking2 | 6 | 6 | 4 / 4 | rest, coil (the tail winds away), wind, **tail whip** (legacy sweep), follow-through with the fading sweep, rest |
| casting | 7 | 7 | — | the legacy fire ring: none, ring, ring, larger ring, ring, none, rest |

The loops play at the legacy row rates (`svgSpritesheetFrameRate`): idle 3 fps, walking 10, casting 8.
`FandralRig.test.ts` checks this table against `SvgSpritesheetLayout`.

### Back view of the claw (review round 1)

In the first round, the back-view trail sat on the back of the head, drawn behind the body and the
head as in the legacy. The impact frame of `attacking1 up` (5/8) only showed small fragments at its
sides. The trail is now raised above the ears (`parts/back.svg`, `b-slash`), still behind the cat
(he faces away), so the impact and the follow-through read past the silhouette:

- the impact frame and the pose library are unchanged;
- nothing goes below the feet line or past the frame (`pnpm atlas:creatures` and `PilotAtlases.test.ts`);
- the 1x, 2x and 4x contact sheets and `preview-fandral-impact.webp` (cell `attacking1 up`, 5/8)
  were checked.

The atlas page grew from 976x214 to 976x217.

## 1. Comparison in the preview (5 actions x 4 directions, pause, frame by frame)

- `/preview/creature-fandral` shows `fandral.svg` and the atlas side by side, 20 cells on each side.
- `/preview/creature-pilotos` shows every rig atlas of the served manifest, Fandral included with
  his 20 action/direction cells. The script reads the expected list from the manifest, as in GRI-65.

| View | Compared animations (legacy + atlas) | Attack sprites on their impact frame after "Ir ao impacto" |
| --- | --- | --- |
| fandral | 20 + 20 | 16/16 |
| pilotos | 0 + 520 (26 atlases x 20; Fandral: 20 of 20 cells) | 208/208 |

The script also checks three more things: every compared animation has all of its frames, stepping
moves the paused animations, and realigning puts every sprite back on frame 1. Every capture covers
the whole canvas: `fandral-check.json` → `preview.stitched` shows the drawn content reaching the
last column in all nine captures.

Captures:

- `preview-fandral-1x.webp` (real scale), `preview-fandral-2x.webp` and `preview-fandral-4x.webp`;
- `preview-fandral-impact.webp` (2x, every attack cell on its impact frame);
- `preview-fandral-stepped.webp` (paused and stepped);
- `preview-pilotos-1x.webp`, `preview-pilotos-2x.webp`, `preview-pilotos-stepped.webp` and
  `preview-pilotos-impact.webp`.

**Whole canvas in every capture (script fix).** With the catalog at this size, the compare canvas
reaches its 4096 px cap. The GRI-65 capture left part of the canvas out of every part:

- in a 2200x1100 window, the bottom-right corner;
- in a taller window, the last rows of the 2x pilots grid. Those rows need the page itself
  scrolled, because the preview main area grows with its scroll container.

`fandral-check.mjs` now does four things:

- uses a 4300x1700 window;
- places each canvas point twice before its screenshot (the preview may move its scroll back);
- scrolls the page as well as the container;
- adds a bounded fill pass for any region the grid walk missed.

The script still fails if a sampled canvas point is outside every part. `stitch-captures.mjs` joins
the parts into the committed `.webp` files.

**Artistic reading at game size (1x and 2x):**

| | Fandral |
| --- | --- |
| Identity | Black cat with lit fur (`#303449` to `#06070d`), pointed ears, fire eyes, an ember rune on the flank, flames on the four paws and a flaming tail tip. This is the art of `fandral.svg`, with the 1 px contour (`#05060a`) of the rig |
| Silhouette | Sitting cat facing the camera, back with the tail curling out, profile on four paws with the tail up: the same shapes as the legacy views. `right` is now the mirror of `left`, so the tail flame leans the mirrored way (the legacy right view drew it rotated by hand) |
| Weight | Light and quick, which contrasts with the heavy zombie and the upright humanoids. The trot moves the paws in diagonal pairs, with a light body bob |
| Anticipation | Claw: 2 ticks crouched back on the haunches, then 2 ticks reaching with the raised paw. Tail whip: the tail coils away from the target, then winds further (2 ticks) |
| Impact | Claw: the near fore paw extended with the legacy fire trail, then a follow-through with the fading trail. From the back, the trail flashes above the ears. Tail whip: the tail lashes through with the legacy sweep, then a follow-through with the fading sweep. In profile the sweep is pushed out from behind the head, so it reads |
| Casting loop | The legacy fire ring growing and fading around the cat |
| Feet | No paw, flame or effect goes below the feet line in any frame (`PilotAtlases.test.ts`). Idle and casting frames share one ground row |

**Known limits of the art:**

- In the front view, the claw trail is drawn over the cat. The legacy drew it behind the body,
  where the body hid it, and the impact must be visible.
- The legacy tail sweep sits on the head side in profile (the target side); this is kept.

## 2. Fights with migrated and legacy creatures

The script runs on the Vite dev server inside `mcr.microsoft.com/playwright:v1.65.1-noble`. The
creatures are built through the game registries:

- Fandral, Dranho, Iago, Chichi and Helyna (atlases) and Yue (legacy sheet), against Skeleton x3,
  Zombie, Armored Skeleton (LPC) and Skeleton Necromancer (LPC);
- the fight runs with `Game.headlessStep` (17.8 s of game time until the round ended).

| Check | Result |
| --- | --- |
| Texture / initial frame | Fandral: his own key `fandral` on `idle_down_0` (page 976x217) |
| Sprite size and origin | 64x64, origin 0.5, 0.75 for every unit |
| Arcade body | Fandral: exactly 64x64 @0,0 when created and in every frame of the fight, the geometry of the legacy creatures |
| Depth | Fandral is drawn at the depth of his grid row in 34/34 samples |
| Animations played | Fandral: idle, walking, attacking1 and attacking2. No missing-frame or texture warning |
| Repeated units | 1 texture and 20 animation definitions for each migrated creature checked (Dranho, Iago, Zombie, Skeleton, Chichi, Fandral). More copies add nothing |
| Fandral attacking1 / attacking2 (controlled) | 883 ms / 883 ms (expected 870 ms, within the 2-step tolerance). `landAttack` fires once each, on frame 5/8 and on frame 4/6, the same frames as `fandral.svg` |
| Flame Slash, in range | Through the normal combat flow: Fandral fills his mana and the game casts. One slash is drawn on 3 cells, with the target inside them. **At the impact, the claws on screen (216 stroke points) are centered 5 px / 19 px (x / y) from the center of the target's grid cell (cells of 70x66 px)**. One impact, during the sweep (501 ms after the drawing, sweep 501 ms), hits the target and its neighbour. **The target takes the real damage: 126 -> 79 health.** The same impact shows **one fire damage number "47" at the target** (263.5, 338.5 for a target at 261.5, 356.5: the jitter of the number, 18 px above) and asks the scene for **one fire hit effect on the target, at its exact position**. The graphic is drawn above Fandral and destroyed at the end of the sweep, and Fandral stops casting |
| Flame Slash, pounce | Cast about 360 px from the target: Fandral pounces 359 px, then draws one slash with the target inside it. The claws are 16 px / 5 px from the target's cell center at the impact. One impact (412 ms after the drawing, sweep 412 ms) takes the target from 127 to 97 health, shows one fire damage number "30" at the target and plays one fire hit effect at the target's position. The graphic is cleaned and the cast ends |
| Resources | The two casts add no texture and no animation definition (1 / 20 before and after) |

The Flame Slash check runs on the real game loop, because the slash and the pounce are tweens and
headless steps do not advance tweens. It records the strokes the slash graphic actually draws
(`lineBetween`, reset by each `clear`). At the impact, it compares the centre of the strokes with the
grid cell the target stood on when the slash was cast. The claws stay on those cells, even if the
target walks on during a slow sweep. The script also records three things around the hit:

- the target's health right before and after;
- every hit effect the scene is asked to play (`onHitFx`) during the hit;
- every damage number the hit makes visible. These are read right after the hit, before their float
  tween moves them.

During the check every other unit ignores damage, so nobody dies, and the target takes only
Fandral's hits. That is also why the neighbours in the slash show no number. The script fails if
any of these holds:

- the target takes no damage;
- the impact shows no damage number at the target (within 2.5 px, 18 px above it), shows more than
  one, or shows a number other than the health the target lost;
- the impact does not play exactly one fire hit effect on the target at its position;
- the claws are half a cell or more from the target's cell;
- the impact does not land exactly once during the sweep.

Capture: `battle-fandral.webp`. It was taken 2.5 s into the round, while the scene was still in
`fighting` (checked before and after). On screen: Fandral, the atlas pilots, Chichi and Helyna, next
to the legacy Yue and the LPC Armored Skeleton.

Vitest repeats these checks on the Phaser stub:

- in `__tests__/creature-rig/FandralRig.test.ts` (pure):
  - the feet pivot and the `head` bone;
  - frame counts, impact frames and loop timing equal to `SvgSpritesheetLayout`;
  - the kit in every frame and view;
  - the claw trail only on attacking1 and the sweep only on attacking2;
  - support paws exactly on the ground and the other paws lifted, in every pose and view;
  - `plantPaws` puts sunk paws back through the legs, and the striking paw keeps its exact
    placement and angle. Removing `plantPaws` from the poses turns the support-paw test red
    (checked by mutation);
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
| Fandral | 576x1280 = 2,880 KiB | 976x217 = 827 KiB | 0.287 | 41,959 B | 187,096 B (PNG 138,297) | 128 | 82 | 716 ms -> 381 ms |

**Measured files.** `fandral-check.json` → `assets.sha256` holds the SHA-256 of the committed atlas
PNG and JSON, of `fandral.svg` and of both portraits. Both runs measured the same files. Each load
row records the hash of the bytes the dev server served, and the script fails if those differ from
the committed files.

**Reading:**

- **Memory:** texture memory drops by 71% (2.8 MiB to 0.8 MiB). The SVG sheet is rasterized at its
  full 576x1280 size.
- **Download:** the atlas is 187 KB, under the ~300 KB budget of the migration criteria. It is 4.5
  times the SVG, because the SVG is vector text of a few reusable shapes, while the atlas is a raster
  of 82 distinct frames.
- **Frames:** both visuals play 128 frames (2 + 9 + 8 + 6 + 7 per direction). The atlas packs them
  into 82 unique rectangles.
- **Load time:** measured as in GRI-65 (7 cache-busted loads through the game's own visual
  definition). The medians are 716 ms (SVG, which the browser rasterizes) and 381 ms (atlas, two
  requests); the samples vary with the host load, from 121 to 899 ms. They are in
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
| Fandral x6, atlas | 267 | 2.1 / 50.4 ms | 401 / 791 ms |
| Fandral x6, legacy | 289 | 1.6 / 51.4 ms | 392 / 605 ms |

Each scenario is sampled for 120 s (`GF_COST_SECONDS=120`). The software renderer drew about 2.5
frames per second on the shared host. As in GRI-36, GRI-38 and GRI-65, the frame interval reflects
software rasterization, not the creatures, and the CPU cost is in the same range for both formats.
**Criterion 7 of GRI-36 stays open:** measure the cost on a desktop browser with a GPU.

## 4. Returning to the old visual without touching saves

The debug menu switch "visual anterior (pilotos do rig)" lists `fandral (SVG)`. The script switches
Fandral alone to `fandral.svg` and then back, with Fandral, Iago and Dranho on the saved team:

| Step | Floor / gold / lives | Team | Textures (dranho, iago, zombie, skeleton, maximus, mordred, chichi, fandral) | Fandral portrait | Run keys |
| --- | --- | --- | --- | --- | --- |
| Before the switch | 1 / 1 / 10 | dranho, fandral, iago | 1004x230, 842x273, 830x241, 1229x152, 716x253, 418x469, 547x312, 976x217 | `portraits/fandral-rig.webp` | — |
| Legacy Fandral (after reload) | 1 / 1 / 10 | same ids and levels | same, Fandral **576x1280** | **`portraits/fandral.webp`** | identical |
| Back to atlas (after reload) | 1 / 1 / 10 | same | 1004x230, 842x273, 830x241, 1229x152, 716x253, 418x469, 547x312, 976x217 | `portraits/fandral-rig.webp` | identical; legacy key removed |

Only Fandral changes visual, and his portrait follows the sprite. The other migrated creatures keep
their atlas. Captures: `reversal-legacy.webp` and `reversal-atlas.webp`.

**Avatar in the run history** (`RecordItem`, `CharacterAvatar` in the level badge, 48 px):

| Option | Image file shown | Loaded | Bytes served |
| --- | --- | --- | --- |
| Legacy | `/assets/portraits/fandral.webp` | yes, 64x64 natural, 48x48 rendered | same SHA-256 as the committed file |
| Atlas | `/assets/portraits/fandral-rig.webp` | yes, 64x64 natural, 48x48 rendered | same SHA-256 as the committed file |

Captures of the circular avatar: `history-avatar-legacy.webp` and `history-avatar-atlas.webp`.

**Reverting for good:** remove `{ name: "fandral", ... }` from `RIG_ATLAS_MIGRATIONS`, and nothing
else. The registry registers Fandral with
`rigAtlasVisualOrDefault("fandral") ?? SvgSpritesheetCreatureVisualDefinition.character("fandral")`.
Without the entry, that call returns the SVG sheet instead of throwing, so the rest of the catalog
keeps loading. `FandralMigrationRemoval.test.ts` covers this path. The Fandral cases of
`CreatureVisualMigration.test.ts` pass in both states. `characters/fandral.svg` and
`portraits/fandral.webp` never left `public/`.

## 5. Portrait

`portraits/fandral-rig.webp` is exported from the same rig by the GRI-87 exporter:

- 64x64, transparent background, 1 px contour, lossless WebP;
- first pose of `idle` in the `front` view (the cat's face with its fire eyes);
- crop `{ x: 14, y: 7, size: 36 }` set in the skin. The default crop cut the ear tips at the top
  edge; this one keeps both ears and the face whole, with the tail flame at the right edge, as in
  the legacy portrait. No corner is painted.

`fandral-portrait-sizes.png` shows the legacy portrait above and the rig portrait below, at 64, 48,
35, 30 and 20 px and in the round 48 px avatar. The face, the fire eyes and the ears stay readable
down to 20 px, and nothing important sits in the corners. `fandral-portrait-4x.png` is the 4x nearest
view over a checkerboard.

## Runs

The host also runs the evidence of other tasks, and a long single run was killed from outside
(exit 137) in the first round. The evidence therefore runs in parts on the same committed files
(identical `assets.sha256`). In review round 2, the `battle` section was run again with the hit
feedback checks, and it replaces the battle section of the first run:

| Section | Run | Result |
| --- | --- | --- |
| `preview`, `load` | `GF_ONLY=preview,load,battle` (battle section replaced) | no problem |
| `battle` | `GF_ONLY=battle` | no problem |
| `cost`, `reversal` | `GF_ONLY=cost`, `GF_COST_SECONDS=120` | no problem |

## Open items

- Criterion 7 of GRI-36 (cost on a desktop browser with a GPU).
- The owner's visual review at game speed on a real browser, still pending:
  - the timing of the claw and the whip against their impact;
  - the paw contact while trotting;
  - the change of look between idle and walking.

  The headless captures show the paused frames.

## How to reproduce

```sh
pnpm atlas:creatures --check
pnpm test
docker run --rm --ipc=host -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <out>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-69/run-in-docker.sh
node docs/evidence/gri-69/stitch-captures.mjs <out> docs/evidence/gri-69   # preview captures in parts -> .webp
# GF_ONLY=preview|load|battle|cost runs one section; GF_COST_SECONDS sets the cost window (default 20)
```
