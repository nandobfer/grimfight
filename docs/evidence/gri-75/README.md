# GRI-75: Robilton migrated to the rig atlas, with a new portrait

Branch `feat/gri-75-migrar-robilton-para-o-atlas-do-rig-2d-c`. The process is in
`docs/creature-rig.md` and the migration criteria in `docs/evidence/gri-36/README.md`.

The raw data comes from three sources:

- `robilton-check.json`, written by `robilton-check.mjs` (`run-in-docker.sh`), joined by
  `merge-sections.mjs` from three runs, one per section (`GF_ONLY=preview`, `GF_ONLY=load`,
  `GF_ONLY=battle`): one browser through all three sections runs out of memory with the 33 atlases of
  the branch. The script is adapted from the GRI-73 one, which stays untouched; its preview captures
  are taken in parts over the scrolled grid and joined by `stitch-captures.mjs` (both taken from the
  GRI-69 check), which writes `preview.stitched` (also in `stitched.json`);
- `robilton-check-cost.json`, from a dedicated run of the cost and reversal section
  (`GF_ONLY=cost GF_COST_SECONDS=100`);
- the robilton row of `docs/evidence/gri-36/inventory.json`, written by `pnpm atlas:creatures` (its
  `loadTime` comes from `docs/evidence/gri-36/load-times.json`).

| Creature | Replaces | What it tests |
| --- | --- | --- |
| Robilton | `characters/robilton.svg` (standard SVG layout, 576x1280) and `portraits/robilton.webp` | A character replacing a standard SVG sheet (atlas written as `characters/robilton.{png,json}`, next to the SVG) and the first rig archer with a bow in each hand (`bowL`/`bowR`). Ranged arcane archer: a gravity arrow on every attack and the Neutron Star, a channel whose clip runs at a rate of its own |

## Decisions (plan v1)

- **D1, attack choice:** `Robilton.getAttackingAnimation` alternates `attacking1`/`attacking2` per unit
  (`attackVariantAt`), with either visual, without drawing from the gameplay RNG (as Jacrost, Yue and
  Ragnaros). `Character.ts` is unchanged. A run with Robilton draws one random number less per attack;
  saves do not store the generator, so nothing to migrate.
- **D2, registration:** `rigAtlasVisualOrSvg("robilton")`. With the entry it is the atlas, or the SVG
  when the debug menu chose it; without it the SVG comes back and the registry keeps loading.
- **D3, channel rate:** the atlas casting loop plays exactly the seven frames of the legacy casting row
  (a, b, c, d, d, c, b), and `Robilton.playCastingAnimation` no longer assumes seven: it reads the frame
  count of the clip it plays and passes `robiltonCastingFrameRate(frames, castDuration)` in the `play`
  config of that unit (the shared `Animation` is never changed). One loop lasts the whole channel with
  either visual; the channel itself is still timed by its tween.

**Shared bow handling.** Robilton's poses use the two-bone reach and the weapon aim Reno's skin had
inline, now in `assets-src/creatures/rig/bowHold.ts`. Reno's skin calls the shared module in the same
order of operations. Proof: `pnpm atlas:creatures --check --only reno` right after the extraction
("committed creature atlases and portraits match the generator"), then the full export, which left
every other committed atlas and portrait byte-identical (`git status` lists only Robilton's files),
and `pnpm atlas:creatures --check` green at the end.

The branch integrates `origin/main` up to GRI-55 (Statikk, merged second; catalog, migration list, load times and guide keep both, Robilton after Statikk, inventory regenerated with 34 atlases, version 1.52.0). The captures and measurements below were taken before that last merge, with 33 atlases in the manifest. Earlier, it integrated up to GRI-69 (Fandral): the catalog, the migration list, the load
times and the guide keep every entry of the base, Robilton is added after Fandral, and the version goes
from 1.50.2 (base) to 1.51.0. The inventory and all the evidence here were regenerated after that merge
and again after the review of round 1 (back-view bow, captures of the pilots grid, Neutron Star FX
and history avatar).

## Identity and timing

Kit taken from `robilton.svg` and kept in every clip and view (the legacy sheet draws the same gear in
every row): grey hair cap and grey beard (`#b7b7b7`, `#c7c7c7`), peach face with dark eyes and grey
brows, the purple leather coat (`robilton-leather-front`/`-back` gradients) with the dark chest plate
edged in violet and the diamond rune, dark legs and shoes, and the dark wood bow (`robilton-bow-wood`)
with a lavender string and the violet arrow rest. Head, beard, hair and coat paths are the legacy ones;
the coat is split at the belt line into torso and skirt. The bow is carried where the legacy sheet
carries it: on screen right facing the camera, on screen left from behind and ahead of him in profile.
From behind, the shots and the channel keep the bow on his left and drawn over the coat (review round
1): it is canted toward the target, beside his head, so its whole curve stays readable at 1x and 2x as
the upright bow of the legacy `attack-up` and `cast-up` rows does, and the released arrow and the
charges rise over his left shoulder.
Magic of the legacy rows: the arcane arrow with its glowing tip, the medium charge at the arrow on the
impact, the spark of the second idle frame, and the small, medium and large charges plus the wider
casting shadow in the channel. `ROBILTON_KIT` (coat, head, hair, bow) is body art, never bound to an
effect, so no frame can drop it.

Feet line: `robilton.svg` draws its shadow at (32, 56), the standard row, so the entry uses
`HUMANOID_FEET`. In the legacy front impact the arrow and charge run below the feet (the tip reaches
y≈59); the atlas keeps the flying arrow and its charge above the feet line in every direction
(`robiltonShotTip`, tested, and `PilotAtlases.test.ts` on every frame).

| Clip | Legacy frames (SVG) | Atlas frames (ticks) | Impact (1-based) legacy → atlas |
| --- | --- | --- | --- |
| idle | 2 | 4 (2 poses x 2), same 0.67 s loop | — |
| walking | 9 | 9 | — |
| attacking1 | 8 | 8 | 5 → 5 |
| attacking2 | 6 | 6 | 4 → 4 |
| casting | 7 | 7 (4 poses: a, b, c, d, d, c, b) | — |

Anticipation and follow-through: `attacking1` raises the bow with the arrow appearing (half
transparent, as the legacy `attack-*-a`), nocks, half draws and fully draws (three ticks before the
impact), releases (the arrow flies on with the medium charge at its tip, held two ticks), follows
through and lowers the bow. `attacking2` cants the bow, snaps the string back and draws fully (three
ticks), releases (two ticks) and recovers. Weight goes back while drawing and forward on the release,
with the soles kept flat (`plantFeet`).

## 1. Comparison in the preview (5 actions x 4 directions, pause, frame by frame)

- `/preview/creature-robilton` shows the SVG and the atlas side by side in the five actions and four
  directions: 20 + 20 animations, all frames present; stepping moved the paused animations
  (3/8 → 4/8 → …); realign put every sprite on frame 1; "Ir ao impacto" put 16/16 attack sprites on
  their impact frame.
- `/preview/creature-pilotos` shows the 33 atlases of the preview manifest (660 animations, 264/264
  attack sprites on their impact frame), Robilton among them.
- The expected sources come from the preview's own manifest (`findPreviewAsset` + `compareSources`),
  and Robilton's sources (`preview-compare-legacy-robilton` and `preview-compare-atlas-robilton` in his
  view, the atlas among the pilots) must be among them by name.

Captures (review round 1, taken as in the GRI-69 check): the grid is scrolled and captured in parts
(`captureCanvas`), every sprite paused on the same frame, and `stitch-captures.mjs` joins the parts.
Each capture records Robilton's 20 atlas cells in grid coordinates; the parts must cover every grid
pixel and every one of his cells, and the stitched image must show each cell drawn (enough pixels
different from its background). `stitched.json` (and `preview.stitched`) records 20/20 drawn cells in
every capture, the pilots ones included:

- `preview-robilton-{1x,2x,4x,stepped,impact}.webp`: his own view, whole;
- `preview-pilotos-1x-{1,2}.webp`, `preview-pilotos-2x-{1..4}.webp` and
  `preview-pilotos-impact-{1..4}.webp`: the whole pilots grid (27,488 px wide at 1x, 52,832 px at 2x)
  in vertical slices that join edge to edge (WebP holds at most 16,383 px a side);
- `*-robilton.webp`: Robilton's 20 cells cut from each stitched image and laid out as a mosaic (rows
  idle, walking, attacking1, attacking2, casting; columns up, left, down, right), so his cells in the
  pilots grid at 1x, at 2x and on the impact frame read at a glance.

`contact-sheet-1x.webp` holds every frame of the atlas at 1x.

## 2. Fights with migrated and legacy creatures

Vite dev server inside `mcr.microsoft.com/playwright:v1.65.1-noble`; creatures built through the game
registries: Robilton x2, Dranho, Iago, Jacrost, Arthas (LPC) and Fandral (LPC) against Skeleton x2,
Zombie, Armored Skeleton (LPC) and Slime (procedural), stepped with `Game.headlessStep`.

| Check | Result |
| --- | --- |
| Texture / initial frame | Robilton: his own key `robilton` on `idle_down_0`, page 1354x168 |
| Sprite size and origin | 64x64, origin 0.5, 0.75 for every unit |
| Arcade body | 64x64 @0,0 when created and in every frame of the fight |
| Depth | drawn at the depth of his grid row in 96/96 samples |
| Repeated units | 1 texture and 20 animation definitions per migrated creature; adding Robilton, Iago, Dranho, Jacrost, Skeleton and Zombie adds nothing |
| Errors | no missing-frame, texture or HTTP error |

**Attacks and the Neutron Star in a real round** (`robilton-check.json` → `battle.attacks`): one atlas
Robilton and Iago against a skeleton and a zombie with a large health pool. Nothing on Robilton is
replaced; the script only watches, and fills his mana after the fourth attack so the cast comes without
waiting for the regeneration. At that moment it also sets the two monsters back to their starting row
and holds them there: by then they stand next to Robilton, and at that range the star explodes on the
step after it leaves, before its first draw, so the flight FX could not be observed. While stepping, `Date.now()` follows the stepped clock (Phaser's tweens
read the wall clock, which SwiftShader stretches by the render time).

| Attack | Shot | Landed (state, frame/impact) | Arrow hitbox leaves from | Robilton at |
| --- | --- | --- | --- | --- |
| 1 | attacking1 | fighting, 5/5 | 383, 520 | 383, 536 |
| 2 | attacking2 | fighting, 4/4 | 383, 520 | 383, 536 |
| 3 | attacking1 | fighting, 5/5 | 383, 520 | 383, 536 |
| 4 | attacking2 | fighting, 4/4 | 383, 520 | 383, 536 |

The arrow leaves 16 px above his feet, as with the legacy visual, and every one of the four hits lowered
the target's health.

Neutron Star (`battle.attacks.casts`, `releases`, `detonations`, `blackHoles`, `channelDraws`,
`starDraws`):

| Check | Result |
| --- | --- |
| Cast | in `fighting`, step 205, facing up |
| Clip | `robilton-casting-up`, played by name, `repeat: -1` |
| Channel clip | 7 frames at 142.86 ms per frame: one loop = 1,000 ms |
| Channel tween | one counter tween of 1,000 ms (`calculateRobiltonCastDuration` at his attack speed: 1,000 ms) |
| Frames seen while channeling | 1 → 7, then back to 1 on the step the star leaves: exactly one loop |
| Release | in `fighting`, step 266, 1,017 ms after the cast (one 60 fps step after the tween) |
| Star hitbox leaves from | 383, 512, with Robilton at 383, 536: 24 px above his feet, as with the legacy visual |
| Channel FX (drawn) | the channel star drawn on 60 steps, from step 207 to step 266 (the release step), centered on Robilton 24 px above his feet in every draw (383, 512 with him at 383, 536), at full size (progress 1) on its last draw, never after the release; its Graphics active, visible, opaque, on the scene and above Robilton |
| Star FX (drawn) | the flying star first drawn on step 267, the step after it leaves, at 385.2, 501.9 in scene coordinates, one step of flight from its start (383, 512); then drawn on its hitbox in each of its 16 draws until step 282, the step before it explodes; same Graphics checks, its transform at the origin (0, 0, no rotation, scale 1) |
| Explosion and black hole | step 283, in `fighting`, the black hole at the explosion point (384, 307.2) |

The FX rows come from the draws themselves: the script wraps `drawChannelStar` and
`drawNeutronProjectile` and records the circles each call puts on its Graphics, so a star drawn off its
hitbox, missing, hidden or still drawn after the release fails the run, not only a misplaced hitbox.
The centers are compared in scene coordinates (review round 2): each local point `fillCircle` receives
goes through the Graphics' world transform (`getWorldTransformMatrix`, so position, rotation, scale and
any parent container count), and the transform is recorded with each draw. Mutation check:
`GF_MUTATE_FX=1` moves only the star's Graphics 32 px to the right (`setPosition(32, 0)`), leaving the
`fillCircle` arguments unchanged; that run fails with "the flying star is first drawn at 417.2, 501.9,
it left from 383, 512" and "flying star drawn off its hitbox in 16 draws"
(`robilton-check-fx-mutation.json`), and the evidence run without it is green.

The same loop length holds with the legacy SVG: its casting row also has seven frames, and the
`RobiltonRigAtlas.test.ts` cases cast through the real ability path with the atlas, with the SVG and with
clips of other frame counts.

Capture: `battle-robilton.webp`, taken while the round is in `fighting`, with the two atlas Robiltons
next to Dranho, Iago, Jacrost, the atlas skeletons and zombie, and the LPC Arthas, Fandral and Armored
Skeleton.

## 3. Memory, frames, download and load time

| Creature | Legacy page (RGBA) | Atlas page (RGBA) | Ratio | Legacy download | Atlas download (PNG + JSON) | Frames (legacy / atlas played) | Unique frames | Load time, median of 7 (legacy → atlas) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Robilton | 576x1280 = 2,880 KiB | 1354x168 = 889 KiB | 0.309 | 36,937 B | 249,949 B (PNG 201,040) | 128 / 136 | 108 | 229 ms → 292 ms |

- **Memory:** texture memory drops by 69% (the SVG is rasterized at the full 576x1280 page).
- **Download:** it grows by about 213 KB (the SVG is vector text); the atlas stays under the ~300 KB
  budget of the migration criteria.
- **Frames:** the SVG plays 128 frames (2 + 9 + 8 + 6 + 7 in 4 directions); the atlas plays 136 (idle
  holds 2 poses for 2 ticks each, at the same loop length) from 108 unique rectangles.
- **Load time:** measured as in GRI-36, through the game's own definition in a probe scene with
  cache-busting URLs; the atlas makes two requests (PNG and JSON), the SVG one, which the browser
  rasterizes. The samples are noisy on this machine and the order of the medians flips between runs:
  this run measured legacy 180 to 368 ms and atlas 93 to 373 ms (median 229 → 292 ms); the two runs
  before it measured 214 → 200 ms and 297 → 236 ms. No stable difference on SwiftShader.

### Cost in battle

6 Robiltons against Skeleton x3, 100 s per scenario, damage disabled, gravity arrows not fired (their
hitboxes and graphics cost the same with both visuals); only consecutive frames in `fighting` with the
whole roster alive count.

| Scenario | Measured frames (one contiguous segment) | Step + render CPU median / p95 | Frame interval median / p95 |
| --- | --- | --- | --- |
| Robilton x6, atlas | 365 | 1.5 / 6.3 ms | 269 / 429 ms |
| Robilton x6, legacy | 373 | 1.3 / 7.5 ms | 267 / 401 ms |

Environment: headless Chromium 159 with WebGL on SwiftShader (software), AMD EPYC 9355P, 8 CPUs,
viewport 1600x1000. The frame interval reflects software rasterization, not the creatures; the CPU
medians differ by 0.2 ms and the p95 goes either way between runs (earlier runs: atlas 203 / 311 ms vs
legacy 199 / 303 ms, and 274 / 383 ms vs 227 / 325 ms), so the SwiftShader samples show no stable
difference and the p95 is not conclusive. Criterion 7 of GRI-36 stays
**open**: measure the cost on a desktop browser with a GPU.

## 4. Returning to the old visual and portrait without touching saves

The debug menu switch "visual anterior (pilotos do rig)" now lists `robilton (SVG)`. The script
switches Robilton alone to his legacy visual, then back (`robilton-check-cost.json` → `reversal`):

| Step | Floor / gold / lives | Team | Textures (dranho, iago, jacrost, zombie, skeleton, robilton) | Robilton portrait | Run keys |
| --- | --- | --- | --- | --- | --- |
| Before the switch | 1 / 1 / 10 | robilton, iago, dranho | 1004x230, 842x273, 724x336, 830x241, 1229x152, 1354x168 | `portraits/robilton-rig.webp` | — |
| Legacy Robilton (after reload) | 1 / 1 / 10 | same ids and levels | same, Robilton **576x1280** | `portraits/robilton.webp` | identical |
| Back to atlas (after reload) | 1 / 1 / 10 | same | same as before | `portraits/robilton-rig.webp` | identical; legacy key removed |

Only Robilton changes visual; the other migrated creatures keep their atlas. Captures:
`reversal-legacy.webp` and `reversal-atlas.webp`.

**History avatar (review round 1):** a finished run with this team is added to the record history
(`gamerecords`, outside the run keys), and after each reload the script opens "Histórico" from the
main menu and reads Robilton's circular avatar as `RecordItem` renders it (`CharacterAvatar`): the file
the `<img>` loaded, whether it decoded, and the hash of the served bytes against the committed file.

| Moment | Avatar loads | Decoded | Shown at | Capture |
| --- | --- | --- | --- | --- |
| Atlas, before the switch (plain reload) | `/assets/portraits/robilton-rig.webp` | 64x64 | 48x48 | `history-avatar-atlas-before.webp` |
| Legacy (after the switch) | `/assets/portraits/robilton.webp` | 64x64 | 48x48 | `history-avatar-legacy.webp` |
| Back to atlas | `/assets/portraits/robilton-rig.webp` | 64x64 | 48x48 | `history-avatar-atlas.webp` |

The served bytes match the committed portraits in the three moments (`reversal.historyAvatar`).

**Reverting for good:** remove `{ name: "robilton", ... }` from `RIG_ATLAS_MIGRATIONS`, and nothing
else (D2). `RobiltonMigrationRemoval.test.ts` loads the registry with the entry removed: Robilton is on
his SVG with its rows and impact frames, his portrait is `portraits/robilton.webp`, and the other
migrated characters keep their atlas. `characters/robilton.svg` and `portraits/robilton.webp` never
left `public/`.

## 5. Portrait: old × new at the UI sizes

Exported from the same rig (`pnpm atlas:creatures`, GRI-87): the first `idle` pose (`idle_0`), `front`
view, the default crop (32 px at 16,8), 1 px contour, transparent background, lossless WebP at
`portraits/robilton-rig.webp`. `--check` compares its pixels with the generator.

- `portrait-sizes.webp`: old portrait (top row) and new portrait (bottom row) at 64, 48, 35, 30 and
  20 px over the avatar background, plus the round 48 px avatar of the record history.
- `portrait-rig-4x.webp`: the portrait at 4x (nearest) over a checkerboard.

**Reading:** the new portrait keeps the identity of the atlas: grey hair cap and beard, peach face with
dark eyes, the purple coat with the chest plate and rune, and the upper limb of the bow with its violet
arrow rest beside the shoulder. The face stays centered and readable down to 20 px, and the round
avatar keeps the hair, the face and the beard whole.

## Tests

- `__tests__/game-creatures/RobiltonRigAtlas.test.ts`: paths and registration; `meta.creature`,
  `meta.legacy` and 64x64 source frames in every action and direction; frame counts and impact frames
  equal to `SvgSpritesheetLayout` (derived from the layout, no literals), loops within one tick and the
  casting loop with the legacy row's frame count; the animations the game creates match the atlas;
  repeated units add nothing; shots alternate per unit without calling the gameplay RNG; each attack
  lands once on its impact frame; the Neutron Star plays `robilton-casting-<direction>` by name and one
  loop lasts the channel tween, with the atlas, with the legacy SVG and with clips of other frame
  counts; the shot is released on the impact tick after at least two ticks with a nocked arrow; the
  channel grows the charge small, medium, large and back; the flying arrow stays inside the frame and
  above the feet line in every direction; the kit is body art in every view; the portrait follows the
  visual; a saved Robilton comes back identical with either visual.
  Mutations checked by hand: going back to `super.getAttackingAnimation()` turns the RNG case red;
  going back to the fixed `7` in the channel rate turns the "other frame count" case red.
- `__tests__/game-creatures/RobiltonMigrationRemoval.test.ts`: reverting for good (section 4), with the
  entry taken out of the real `RIG_ATLAS_MIGRATIONS`.
- `PilotAtlases.test.ts` and `RigLoadTimes.test.ts` cover the committed PNG + JSON and its load time.

## Pending

- Criterion 7 of GRI-36: the cost (and the load time) on a desktop browser with a GPU. Everything
  here ran on SwiftShader.
- The visual check of the preview, the fight and the avatars by the owner in the running preview
  (the captures above come from headless Chromium).

## How to reproduce

```sh
pnpm atlas:creatures --check
pnpm atlas:creatures --only robilton --sheet /tmp/opencode/robilton   # contact and portrait sheets
pnpm test

# One run per section, each in its own new directory under a directory created for this collection.
set -e
RUN=$(mktemp -d /tmp/opencode/gri75-evidence-XXXXXX)
run_section() {  # run_section <section> [extra docker args...]
  section=$1; shift
  mkdir "$RUN/$section" || return 1
  docker run --rm --ipc=host -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw \
    -v "$RUN/$section":/out -e GF_ONLY=$section "$@" \
    mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-75/run-in-docker.sh || return 1
}
run_section preview
run_section load
run_section battle
run_section cost -e GF_COST_SECONDS=100

# Join the preview parts (and check Robilton's cells are drawn) before merging the sections.
node docs/evidence/gri-75/stitch-captures.mjs "$RUN/preview"
cp "$RUN"/preview/*.webp "$RUN/preview/stitched.json" docs/evidence/gri-75/
node docs/evidence/gri-75/merge-sections.mjs "$RUN/preview" "$RUN/load" "$RUN/battle"
cp "$RUN/cost/robilton-check.json" docs/evidence/gri-75/robilton-check-cost.json
```

After a new load run, copy its medians, time and atlas hashes (`load` → `files`) into the robilton row
of `docs/evidence/gri-36/load-times.json` and run `pnpm atlas:creatures`, which copies them into the
inventory (`RigLoadTimes.test.ts` checks that both match the committed atlas).
