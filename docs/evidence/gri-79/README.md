# GRI-79: Lucio migrated to the rig atlas, with a portrait from the rig

Branch `feat/gri-79-migrar-lucio-para-o-atlas-do-rig-2d-com`. Lucio is migrated from his standard SVG
sheet (`lucio.svg`, like Yue, Ragnaros and Melisandre). The process is in `docs/creature-rig.md` and the
migration criteria in `docs/evidence/gri-36/README.md`.

| Item | Path |
| --- | --- |
| Rig | `LUCIO_RIG = armedRig(proportionedHumanoidRig("humanoid-lucio", LUCIO_PROPORTIONS), "handR")` in `assets-src/creatures/lucio/lucio.skin.ts` |
| Skin, parts, poses and clips | `assets-src/creatures/lucio/` (`lucio.skin.ts`, `parts/{defs,fx,front,back,side}.svg`) |
| Staff pose (shared with Megumin and Yue) | `assets-src/creatures/rig/staff.ts` (`staffAt`), imported, not copied |
| Atlas (generated) | `public/assets/spritesheets/characters/lucio.{png,json}` (the legacy `lucio.svg` stays untouched) |
| Portrait (generated) | `public/assets/portraits/lucio-rig.webp` (legacy `lucio.webp` stays) |
| Migration and registry | `{ name: "lucio", kind: "character", legacy: "svg" }` at the end of `RIG_ATLAS_MIGRATIONS`; `rigAtlasVisualOrSvg("lucio")` in `CharacterRegistry` |
| Attack choice | `Lucio.getAttackingAnimation` alternates per unit with `attackVariantAt` (plan v1, decision 1); `Character` is unchanged |
| Inventory and load times | `docs/evidence/gri-36/inventory.json` (row `lucio`, with `loadTime`), `docs/evidence/gri-36/load-times.json` (entry `lucio`) |
| Evidence scripts | `lucio-check.mjs` (`lucio-check.json`), `portraits-check.mjs` (`portraits-check.json`), `run-in-docker.sh` |

`lucio-check.json` retains the preview and atlas load measurements from review round 1. Review round 2
repeats the affected sections and `portraits-check.json` with `GF_ONLY=battle,cost GF_COST_SECONDS=45`.
Review round 3 refreshes `battle` alone to measure both splash outlines. The JSON records each collection time.
Results: `ok: true` with 0 problems, and
"portraits check passed".

The run happened on the branch with GRI-77 (Clover) and GRI-90 (Arthas with Frostmourne) integrated.
The atlas it measured has the hashes of the committed `lucio.png` and `lucio.json`.

## Identity (owner feedback of GRI-74: no cute face, no boxy shapes)

Lucio keeps the palette and kit of `lucio.svg` but not its big round friendly skull. He follows his
inspiration, a gaunt plague lich, under the "Face and maturity" rule of `docs/creature-rig.md`.

- **Build:** `LUCIO_PROPORTIONS = { shoulder: -0.5, hip: -1, headDrop: -3, headForward: -1, arm: 4 }`.
  - Narrower shoulders and hips, and long arms in wide sleeves.
  - The head sits higher, and a little forward in profile.
  - Ground contact and pivot stay at (32, 56), the center of `lucio-shadow`.
- **Face:**
  - a narrow skull deep in a tall pointed hood with the purple rim of the legacy;
  - sunken, slanted sockets with a green ember and no white highlight;
  - sharp cheekbones and a straight row of teeth, with no curved mouth.

  Reviewed at 4x in every view (`contact-sheet-2x.webp`, `preview-lucio-4x.webp`) and in the portrait
  (`portrait-rig-4x.webp`, `portrait-sizes.webp`). `LucioRig.test.ts` checks that the skull has no white
  fill and has the ember.
- **Shapes:** all cloth is built from curves and flows.
  - The robe widens to a tattered, pointed hem.
  - The sleeves open in bells with tattered cuffs.
  - The hands have long bony fingers.
  - The staff shaft is slightly crooked, and its hooked head curls around the orb.
  - The feet never show: only dark tatters of the hem move with them.
- **Kit, the same in every clip and view:** the staff with its green orb (checked by part name in
  `LucioRig.test.ts`).
  - The magic (`lucio-magic-1/2/3` of the legacy) is three effect parts on the staff (`weapon` bone),
    only in the attacks and the casting.
  - It grows to the largest step on each impact.
  - In the casting it grows and fades back (1 → 2 → 3 → 2 → 1), like the legacy row.
- **Staff placement:**
  - screen-right in the front and back views;
  - in profile it stands ahead of him, behind the hood, held by the far hand, as `lucio-left` draws it.
- **Profile face:** `lucio.svg` draws the profile skull looking backwards while the staff and the magic
  point forward. The rig turns the skull to look where he walks.
- **Back view:** the legacy back view shows a translucent skull over the hood. That shape is not kept:
  from behind, the hood covers the head.

These differences are the new identity. The preview keeps both visuals side by side, and the reversal
plays the SVG exactly (section 5).

## 1. Export and timing

```sh
pnpm atlas:creatures --sheet /tmp/opencode/lucio   # contact sheets and portrait sheets
pnpm atlas:creatures                               # atlas, portrait and inventory
pnpm atlas:creatures --check                       # "committed creature atlases and portraits match the generator"
```

The timing reference is `SVG_TIMING_REFERENCE`. Each clip keeps the frame count and the impact frame of
`lucio.svg`:

| Action | `lucio.svg` | Atlas |
| --- | --- | --- |
| idle | 2 frames (0.667 s) | 2 poses x 2 ticks at 6 fps (0.667 s) |
| walking | 9 frames | 9 poses at 10 fps |
| attacking1 | 8 frames, impact on 5 | 8 ticks (`ready, gather, charge, draw, release, follow, settle, recover`), impact on 5 |
| attacking2 | 6 frames, impact on 4 | 6 ticks (`ready, gather, charge, release, follow, recover`), impact on 4 |
| casting | 7 frames | 7 poses, one per frame, no hold |

- **Anticipation and impact:**
  - each attack rears back and gathers the glow for 3 ticks (2 in the second attack, plus the ready tick);
  - he leans in and swings the staff at the target on the impact tick, with the largest glow;
  - follow-through and settle ticks come after.
- **Casting duration:** the class plays `lucio-casting-<direction>` at 14 fps with `repeat: 0`. That
  takes 7 frames / 14 fps = 0.5 s with the SVG and with the atlas, because the atlas casting has the 7
  frames of the SVG row and no holds.
  - `LucioRig.test.ts` and `LucioRigAtlas.test.ts` check this.
  - `docs/creature-rig.md` ("Timing reference per legacy layout") documents it.
- **Feet:** nothing goes below the feet line in any frame (`PilotAtlases.test.ts`). The idle and
  casting frames stand on one ground row.
- **Margins:** no draw margins. Every frame, magic included, fits the 64x64 frame.

Contact sheet (1x enlarged 2x, nearest): `contact-sheet-2x.webp`.

## 2. Preview (`/preview/creature-lucio` and `/preview/creature-pilotos`)

Captures:
- `preview-lucio-{1x,2x,4x,stepped,impact}.webp`;
- `preview-pilotos-{1x,2x,impact}.webp`;
- `preview-pilotos-lucio-{1x,2x,impact}.webp` (his cells in the pilots view).

| View | Compared animations (legacy + atlas) | Attack sprites on their impact after "Ir ao impacto" |
| --- | --- | --- |
| lucio | 20 + 20 (five actions × four directions on both sides) | 16/16 |
| pilotos | 0 + 760 (every atlas, Clover and Lucio included) | 304/304 |

Stepping advances every pair (`3/8 · 3/8`, `4/8 · 4/8`, …). Every compared animation has all of its
frames.

## 3. In combat

The script builds the units through the game registries, inside the Playwright container (headless
Chromium, SwiftShader), on the Vite dev server of this branch.

| Check | Result |
| --- | --- |
| Roster | Lucio ×2, Dranho, Iago and Arthas (atlas), Silvia (SVG), against skeletons and a zombie (atlas), an Armored Skeleton (LPC) and a Slime (procedural) |
| Created unit | texture `lucio` (706x299 atlas page), frame `idle_down_0`, sprite 64x64, origin 0.5, 0.75, body `64x64@0,0` |
| Repeated units | 1 texture and 20 animation definitions; more Lucios add nothing |
| Fight (14.4 s of game time, stepped at 60 FPS) | body always `64x64@0,0`; drawn at the depth of its grid row in 56 of 56 samples (`battle-lucio.webp`, taken while fighting, with atlas and legacy units on screen) |
| Attacks (one Lucio and Iago against an isolated skeleton, in `fighting`; nothing on Lucio replaced) | `attacking2, attacking1, attacking2, attacking1`; each lands on its configured impact frame (4 and 5) and fires exactly one poison bubble. Read after the real launch: the bubble is in flight, its start point and position are (x, y − 16) of Lucio, and its body velocity points at the angle it was aimed (±1°) |
| Poison Nova | cast in `fighting`; its 12 bubbles leave together on the cast step. Read after the real `fireAtAngle`: each is in flight from (x, y − 16), its velocity points at its own launch angle (±1°), and the 12 directions are evenly spaced around the full circle (every 30°). `lucio-casting-<facing>` is played by name with `frameRate: 14`, `repeat: 0` |
| Poison Nova on a target (`battle.attacks.novaHit`: Lucio alone, basic attacks off, one skeleton) | The 270° bubble hits at (383, 420) on step 41 and disappears. The first splash drawing on step 43 has its ring at (383, 420), alpha 56 at impact and 12 drops. A second bubble hits on step 47. The poison pulses on steps 42 and 48 remove 32 and 15 health, with damage text and one animated PoisonHit each at the skeleton's position. |
| Casting on screen, atlas vs SVG (same stepped fight with each visual) | identical: 7 frames at 71.43 ms per frame (a 500 ms clip) with both. In both, the class's next attack replaces it on the step after the cast (`lucio-casting-up` → `lucio-attacking2-up`) |

The probe advances the splash tween and replays the first drawing from the new Graphics buffer on a
transparent canvas. It checks a painted impact pixel, the ring center and the world coordinates of all
12 green drops (without counting shadows or highlights). Each pulse must return a playing, visible
`PoisonHit` in the scene with the poison texture at the skeleton's coordinates.

For each stroke separately, the probe compares pixels immediately before and after `stroke()` outside
the central 10 px radius. Each quadrant needs at least four pixels with an alpha increase of 8/255 or
more. The first ellipse contributed [330, 330, 320, 320] pixels and the circle [261, 261, 264, 266].
With both splash line alphas set to zero in a temporary copy of `PoisonBubble.ts`, Playwright failed
both checks (zero in all quadrants), despite center alpha 56 and 12 drops. Restoring the original passed.

`castAbility` clears `casting` right after launching the bubbles, so the next attack replaces the casting
clip at once. This happens with the legacy SVG as well. The migration keeps that behavior and does not
change it.

## 4. Memory, frames, download and load time

| | Current (`lucio.svg`) | Atlas (`lucio`) |
| --- | --- | --- |
| Texture page | 576x1280 RGBA = 2,880 KiB | 706x299 RGBA = 824.6 KiB (29%) |
| Frames | 128 rasterized SVG cells | 136 played, 88 unique |
| Download | 37,573 B (SVG) | 264,433 B (PNG 212,708 + JSON 51,725), under the ~300 KB budget |
| Load in the running game (7 runs, median) | 299.9 ms | 104.0 ms (atlas + JSON) |

The load samples are those of `lucio-check.json#load`, taken through the game's own visual definition in
a probe scene, with cache-busting URLs. The measured files have the hashes of the committed `lucio.png`
and `lucio.json`, and the samples are copied into `load-times.json`.

The download grows from a 38 KB SVG to a 264 KB atlas, while the texture memory drops by 71%.

**Cost in battle:** 6 Lucios against 3 skeletons, 45 s per visual, with the poison bubbles not fired.

| Visual | Contiguous frames | Median step | p95 step | Frame interval |
| --- | --- | --- | --- | --- |
| Atlas | 256 | 1.1 ms | 1.9 ms | 179 ms |
| SVG | 267 | 1.1 ms | 1.8 ms | 177 ms |

The software renderer runs at about 5 frames per second, so this is not a valid frame-time comparison.
A longest segment below 60 contiguous frames fails the run and produces no median or p95.
The GRI-36 criterion 7 (measure on a desktop browser with a GPU) stays **open**.

## 5. Reversal through the debug menu

The script saves a run with Lucio, Iago and Dranho, switches Lucio alone to the legacy visual, then back:

| Step | Floor / gold / lives | Team | `lucio` texture | Portrait |
| --- | --- | --- | --- | --- |
| Before the switch | 1 / 1 / 10 | Lucio, Iago, Dranho | 706x299 (atlas) | `lucio-rig.webp` |
| Legacy Lucio (after reload) | same | identical | **576x1280** (SVG) | `lucio.webp` |
| Back to atlas (after reload) | same | identical | 706x299 | `lucio-rig.webp` |

- The run keys and the hydrated run do not change.
- Dranho, Iago, the zombie and the skeleton keep their atlases throughout.
- Captures: `reversal-legacy.webp`, `reversal-atlas.webp`.

**Reverting for good:** remove `{ name: "lucio", ... }` from `RIG_ATLAS_MIGRATIONS`, and nothing else.
- The registry falls back to `SvgSpritesheetCreatureVisualDefinition.character("lucio")`.
- `characterPortraitPath` falls back to `portraits/lucio.webp` (`LucioMigrationRemoval.test.ts`).
- `lucio.svg` and `lucio.webp` never left `public/`.

## 6. Portrait

Exported from the rig's first idle pose (`idle_0`, front view) with `skin.portrait.crop`, a 34 px square
at 15,3 centered on the head. Four fully transparent rows separate the hood outline from the top edge
of the 64 px WebP. The crop ends at y = 37, past halfway from the shoulders to the waist.
`LucioRig.test.ts` checks chest coverage, top clearance and the four corners of the rendered portrait. The
staff passes along the right edge, and the four corners stay transparent for the round avatar.

The file is a 64x64 lossless WebP with a transparent background and a 1 px contour.

- `portrait-sizes.webp` shows the legacy portrait (top) and the rig portrait (bottom) at 64, 48, 35, 30
  and 20 px, and in the round 48 px avatar of the record history.
- `portrait-rig-4x.webp` shows the rig portrait at 4x.
- `portraits-check.json` records which portrait the UI shows:

  | Visual | Trait tooltip (30 px) | Record history and HUD |
  | --- | --- | --- |
  | Atlas | `lucio-rig.webp` (`atlas-traits.webp`) | `lucio-rig.webp` (`atlas-history.webp`, `atlas-hud.webp`) |
  | Legacy | `lucio.webp` (`legacy-traits.webp`) | `lucio.webp` (`legacy-history.webp`, `legacy-hud.webp`) |
  | Back to the atlas | `lucio-rig.webp` (`restored-traits.webp`) | — |

## 7. Tests

- **`__tests__/creature-rig/LucioRig.test.ts`:**
  - entry, paths and portrait;
  - the rig built through `proportionedHumanoidRig`;
  - clips accepted against the SVG timing;
  - attack frame counts and impact frames equal to `lucio.svg`, with anticipation and follow-through;
  - the casting with the SVG frame count and no hold;
  - loop lengths, parts and draw order;
  - the staff in every frame;
  - the magic only in attacks and casting, at its peak on each impact;
  - the ground contact;
  - the shared staff helper imported;
  - a skull without a white highlight.
- **`__tests__/game-creatures/LucioRigAtlas.test.ts`:**
  - atlas by default; the legacy choice plays the SVG and the old portrait;
  - with either visual: `attacking1, attacking2, attacking1`, one poison bubble at each impact, and no
    `Phaser.Math.RND` draw;
  - repeated units add no animation;
  - the Poison Nova plays `lucio-casting-<facing>` by name, at the 14 fps of the legacy class, lasting
    the frames of `lucio.svg`'s casting row at that rate with both visuals; its bubbles leave from
    (x, y − 16) toward evenly spaced directions around the full circle.
- **`__tests__/game-creatures/LucioMigrationRemoval.test.ts`:** without the entry the registry still
  loads, Lucio plays his SVG with its timing and old portrait, and the other migrated characters keep
  their atlas.
- **`__tests__/creature-visual/PilotAtlases.test.ts`:** covers the new entry (the feet check reads
  `lucio-shadow`).
- **Mutations** (each run red, then restored to green):
  - `getAttackingAnimation` back to `super`;
  - the registry with `migratedCreatureVisual` instead of the SVG fallback (the suite fails to load);
  - a hold in the casting;
  - the casting played at 10 fps instead of 14 (review round 1);
  - the impact of `attacking1` moved one tick later.
- **Full suite:** `pnpm test`, on the base with GRI-77 (Clover) and GRI-90 integrated: 3,641 tests passed, 40 skipped (review round 1). `pnpm
  atlas:creatures --check` is green, and no other creature's atlas or portrait changed.

## Open items

- Criterion 7 of GRI-36: measure the battle cost on a desktop browser with a GPU.
- Visual review by the owner in the preview: the new identity (gaunt lich), the readability of the
  attacks, and the portrait at 20 px.

## How to reproduce

```sh
pnpm atlas:creatures --check
pnpm test
docker run --rm --ipc=host -e GF_COST_SECONDS=30 -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <out>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-79/run-in-docker.sh
# GF_ONLY=preview|load|battle|cost runs sections (none: only the portraits); GF_SKIP_PORTRAITS=1 skips them
```
