# GRI-72: Yue migrated to the rig atlas, with a portrait from the rig

Branch `feat/gri-72-migrar-yue-para-o-atlas-do-rig-2d-com-po`. Yue is migrated from her standard SVG
sheet (`yue.svg`, like Dranho and Iago). The process is in `docs/creature-rig.md` and the migration
criteria in `docs/evidence/gri-36/README.md`.

| Item | Path |
| --- | --- |
| Rig | `armedRig(proportionedHumanoidRig("humanoid-yue", …), "handR")` in `assets-src/creatures/yue/yue.skin.ts` |
| Skin, parts, poses and clips | `assets-src/creatures/yue/` (`yue.skin.ts`, `parts/{defs,fx,front,back,side}.svg`) |
| Staff pose (shared with Megumin) | `assets-src/creatures/rig/staff.ts` (`staffAt`, `STAFF_CHAINS`, `chainRotation`) |
| Atlas (generated) | `public/assets/spritesheets/characters/yue.{png,json}` (the legacy `yue.svg` stays untouched) |
| Portrait (generated) | `public/assets/portraits/yue-rig.webp` (legacy `yue.webp` stays) |
| Migration and registry | `{ name: "yue", kind: "character", legacy: "svg" }` in `RIG_ATLAS_MIGRATIONS`; `rigAtlasVisualOrDefault("yue") ?? SvgSpritesheetCreatureVisualDefinition.character("yue")` in `CharacterRegistry` |
| Inventory and load times | `docs/evidence/gri-36/inventory.json` (row `yue`, with `loadTime`), `docs/evidence/gri-36/load-times.json` (entry `yue`) |
| Evidence scripts | `yue-check.mjs` (`yue-check.json`), `portraits-check.mjs` (`portraits-check.json`), `run-in-docker.sh` |

All the numbers below come from `yue-check.json` and `portraits-check.json` (one container run of
`run-in-docker.sh`: `ok: true`, 0 problems; portraits: "portraits check passed").

## 1. Export and timing

```sh
pnpm atlas:creatures --sheet /tmp/opencode/yue   # contact sheets and portrait sheets
pnpm atlas:creatures                             # atlas, portrait and inventory
pnpm atlas:creatures --check                     # "committed creature atlases and portraits match the generator"
```

Timing reference: `SVG_TIMING_REFERENCE` (as Dranho and Iago). Each clip keeps the frame count and the
impact frame of `yue.svg`:

| Action | `yue.svg` | Atlas |
| --- | --- | --- |
| idle | 2 frames at 3 fps (0.667 s) | 2 poses × 2 ticks at 6 fps (0.667 s) |
| walking | 9 frames at 10 fps | 9 poses at 10 fps |
| attacking1 | 8 frames, impact on 5 | 8 ticks (`ready, windup×2, charge, strike×2, follow, recover`), impact on 5 |
| attacking2 | 6 frames, impact on 4 | 6 ticks (`ready, gather, prep, release×2, recover`), impact on 4 |
| casting | 7 frames at 8 fps | 7 poses at 8 fps |

- **Kit:** the staff is in every frame of every clip and view (checked by part name in
  `YueRig.test.ts`). The pink ring and star appear only in casting, the pink spark only on the impacts
  (pose effects), as in `yue.svg`.
- **attacking1 (staff blow):** the staff rises over her shoulder for 2 ticks, cocks for 1, comes down
  across the target with a pink spark (2 ticks), then follows through.
- **attacking2 (staff thrust):** she pulls the staff back level at her shoulder (2 ticks), drives the
  orb at the target with a short lunge and the spark (2 ticks), then recovers.
- **Profile carry:** idle and walking carry the staff low and trailing behind in profile, as `yue.svg`
  draws it in the left and right directions.
- **Feet:** nothing goes below the feet line in any frame (`PilotAtlases.test.ts`).

Contact sheet (1x enlarged 2x, nearest): `yue-sheet-2x.webp`.

## 2. Preview (`/preview/creature-yue` and `/preview/creature-pilotos`)

Captures: `preview-yue-{1x,2x,4x,stepped,impact}.webp`, `preview-pilotos-{1x,2x,impact}.webp`.

| View | Compared animations (legacy + atlas) | Attack sprites on their impact after "Ir ao impacto" |
| --- | --- | --- |
| yue | 20 + 20 (five actions × four directions on both sides) | 16/16 (attacking1 on 5/8, attacking2 on 4/6, both sides) |
| pilotos | 0 + 440 (22 atlases, Yue included) | 176/176 |

Stepping advances every pair (`2/8 · 2/8`, `3/8 · 3/8`, …); "Alinhar no início" puts every sprite
back on frame 1, paused. Every compared animation has all of its frames.

## 3. In combat

The script builds the units through the game registries, inside the Playwright container (headless
Chromium, SwiftShader), on the Vite dev server of this branch.

| Check | Result |
| --- | --- |
| Roster | Yue ×2, Dranho and Iago (atlas), Arthas (LPC) and Fandral (SVG) against skeletons and a zombie (atlas), an Armored Skeleton and a Slime (legacy) |
| Created unit | texture `yue` (851x265 atlas page), frame `idle_down_0`, sprite 64x64, origin 0.5, 0.75, body `64x64@0,0` |
| Repeated units | 1 texture and 20 animation definitions; three more Yues add nothing |
| Fight (17.1 s of game time, stepped at 60 FPS) | body always `64x64@0,0`; drawn at the depth of its grid row in 68 of 68 samples (`battle-yue.webp`) |
| Attacks (one Yue against a controlled skeleton, in `fighting`) | `attacking1, attacking2, attacking1, attacking2, attacking1, attacking2`: each lands on its configured impact frame (5 and 4) and fires exactly one Fireball |
| Fireball | leaves Yue's position (0 px), in `fighting`, at the attack target, and closes in on it step after step |
| Fire Ray (five casts in that round) | the ray's tween lasts the Fire Ray duration (250 ms; 267 ms of game time at 60 FPS steps) and the damage lands when it is complete (tween value 1), taking health from the target |
| Fire Ray drawing | every stroked line starts at Yue's chest (`y - 18`, within 1 px), ends on the line toward the target's chest and grows until it reaches it; the light follows the ray tip on every frame (48 lines and 32 light moves per cast) |

The ray is watched where it is drawn: the script wraps the graphic the cast creates
(`strokeLineShape`) and the light it acquires (`setPosition`), and checks every recorded point.
Mutation runs (`GF_MUTATE`, same script): `ray-hidden` (no line drawn) and `ray-offset` (ray drawn 6 px
off Yue) both fail the run (`GF_ONLY=battle`): "fire ray 1: 0 lines drawn" and "fire ray 1: line from
{"x":389,…}, Yue's chest at {"x":383,…}".

Phaser's tween manager reads the wall clock; the stepped loop gives it the fixed step during the
measurement, so the Fire Ray runs on game time like the rest (the headless renderer is too slow for a
real-time run).

## 4. Memory, frames, download and load time

| | Current (`yue.svg`) | Atlas (`yue`) |
| --- | --- | --- |
| Texture page | 576x1280 RGBA = 2,880 KiB | 851x265 RGBA = 880.9 KiB (31%) |
| Frames | 128 rasterized SVG cells | 136 played, 108 unique |
| Download | 40,938 B (SVG) | 290,928 B (PNG 243,328 + JSON), under the ~300 KB budget |
| Load in the running game (7 runs, median) | 1,314.9 ms | 987.4 ms (atlas + JSON) |

The load samples are those of `yue-check.json#load` (the game's own visual definition in a probe scene,
cache-busting URLs); the files measured have the hashes of the committed `yue.png` and `yue.json`. They
are copied into `load-times.json`, so a regeneration of the inventory keeps them.

The download grows (an SVG of 41 KB is replaced by an atlas of 291 KB) while the texture memory drops by
69%: the SVG is rasterized at full size (576x1280) in the browser, the atlas page is 851x265.

**Cost in battle:** 6 Yues against 3 skeletons, 20 s per visual. The headless software renderer drew too
few frames with either visual (28 and 34), under the 60-frame threshold, so the script records both
samples as `openProblems`, not as a valid comparison. The GRI-36 criterion 7 (measure on a desktop
browser with a GPU) stays **open**.

## 5. Reversal through the debug menu

The script saves a run with Yue, Iago and Dranho, switches Yue alone to the legacy visual, then back:

| Step | Floor / gold / lives | Team | `yue` texture | Portrait |
| --- | --- | --- | --- | --- |
| Before the switch | 1 / 1 / 10 | Yue, Iago, Dranho | 851x265 (atlas) | `yue-rig.webp` |
| Legacy Yue (after reload) | same | identical | **576x1280** (SVG) | `yue.webp` |
| Back to atlas (after reload) | same | identical | 851x265 | `yue-rig.webp` |

Dranho, Iago, the zombie and the skeleton keep their atlases throughout. Captures: `reversal-legacy.webp`,
`reversal-atlas.webp`.

**Reverting for good:** remove `{ name: "yue", ... }` from `RIG_ATLAS_MIGRATIONS`, and nothing else. The
registry falls back to `SvgSpritesheetCreatureVisualDefinition.character("yue")` and
`characterPortraitPath` to `portraits/yue.webp` (`YueMigrationRemoval.test.ts`). `yue.svg` and
`yue.webp` never left `public/`.

## 6. Portrait

Exported from the rig's first idle pose (`idle_0`, front view), computed crop 29 px at 18,11: face,
fringe, both curly buns, collar and the top of the staff orb. 64x64 lossless WebP, transparent
background, 1 px contour.

- `yue-portrait-sizes.png`: legacy (top) and rig (bottom) portraits at 64, 48, 35, 30 and 20 px and in
  the round 48 px avatar of the record history. `yue-portrait-4x.png`: the rig portrait at 4x.
- `portraits-check.json`: with the atlas the trait tooltip (30 px) and the record history (48 px)
  show `yue-rig.webp` (`atlas-traits.webp`, `atlas-history.webp`, `atlas-hud.webp`); with the legacy
  visual, `yue.webp` (`legacy-*.webp`); back to the atlas, `restored-traits.webp`. No problem reported.

## 7. Attack choice

Yue alternates `attacking1`/`attacking2` per unit (`attackVariantAt`) with either visual, instead of
drawing the variant from `Phaser.Math.RND` (plan v1, owner decision: "Alternar por unidade"). Switching
visuals never changes the draws of the run: both visuals pick the same way.

## 8. Tests

- `__tests__/creature-rig/YueRig.test.ts`: entry and paths, clips accepted against the SVG timing,
  frame counts and impact frames equal to `yue.svg`, loop lengths, parts and draw order, the staff in
  every frame, the ground contact; the shared staff helper (either hand) and both skins importing it.
- `__tests__/game-creatures/YueRigAtlas.test.ts`: atlas by default, legacy choice plays the SVG and the
  old portrait; with either visual `attacking1, attacking2, attacking1`, one Fireball at each impact,
  no `Phaser.Math.RND` draw; repeated units add no animation.
- `__tests__/game-creatures/YueMigrationRemoval.test.ts`: without the entry the registry still loads,
  Yue plays her SVG with its timing and old portrait, the other migrated characters keep their atlas.
- `__tests__/creature-visual/PilotAtlases.test.ts`: covers the new entry (the feet check reads the plain
  `shadow` id of `yue.svg`).
- Mutations (red, then restored green): `getAttackingAnimation` back to `super`; the registry without
  the SVG fallback; the impact hold of `attacking1` changed.
- `pnpm test`: 214 files passed, 1 skipped (3,010 tests). `pnpm atlas:creatures --check` green (Megumin
  unchanged after the staff helper was shared).

## How to reproduce

```sh
pnpm atlas:creatures --check
pnpm test
docker run --rm --ipc=host -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <out>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-72/run-in-docker.sh
# GF_ONLY=preview|load|battle|cost runs one section (none: only the portraits); GF_SKIP_PORTRAITS=1 skips them;
# GF_MUTATE=ray-hidden|ray-offset breaks the Fire Ray drawing (the run must fail)
```
