# GRI-59: Banguela migrated to the rig atlas, as a small flying dragon, with a portrait from the rig

Branch `feat/gri-59-migrar-banguela-para-o-atlas-do-rig-2d-c`. Banguela is the first **LPC character**
migrated, the first whose class plays its own LPC rows, and (plan v2, owner request after the first
preview) the first **flying creature**: a dragonling that hovers, flies and spits fireballs, always in the
air. The process is in `docs/creature-rig.md` ("Flying creatures"). The atlas exports the five standard
actions and, with the atlas, the class draws `attacking1`/`attacking2` like the other characters. With
the legacy sheet (reversal) it plays its spellcast `attacking` again, exactly as before.

| Item | Path |
| --- | --- |
| Rig | `assets-src/creatures/rig/dragon.ts` (`DRAGON_RIG`: `root`/`shadow` on the ground, body on `hover`, two-segment wings, three-segment tail, `fxMouth`) |
| Skin, parts, poses and clips | `assets-src/creatures/banguela/` (`banguela.skin.ts`, `parts/{defs,fx,front,back,side}.svg`) |
| Ground rule (flight) | `scripts/creature-rig/airborne.ts`, entry `locomotion: BANGUELA_HOVER` in `scripts/creature-rig/creatures.ts` |
| Atlas (generated) | `public/assets/spritesheets/characters/banguela-rig.{png,json}` (the legacy `banguela.png` stays untouched) |
| Portrait (generated) | `public/assets/portraits/banguela-rig.webp` (legacy `banguela.webp` stays) |
| Class rows (one source) | `LPC_SPELLCAST_ATTACK`, `LPC_SHOOT_CAST`, `lpcPlayedRow` in `src/game/creature/visual/LpcSpritesheetLayout.ts` |
| Paths (one source) | `rigAtlasPaths`, `legacyVisualPath` in `src/game/creature/visual/CreatureVisualMigration.ts` |
| Inventory | `docs/evidence/gri-36/inventory.json` (row `banguela`) |
| Evidence scripts | `banguela-check.mjs` (adapted from GRI-38), `portraits-check.mjs` (adapted from GRI-87), `run-in-docker.sh` |

## 1. Export, flight and timing

```sh
pnpm atlas:creatures --sheet /tmp/opencode/banguela   # contact sheets and portrait sheets
pnpm atlas:creatures                                  # atlas, portrait and inventory
pnpm atlas:creatures --check                          # "committed creature atlases and portraits match the generator"
```

The other atlases and portraits did not change, and `banguela.png` / `banguela.webp` were not touched.

**Flight.** The shadow stays on the feet pivot shared by every creature (32, 56), so position, depth
order, hitbox and the feet anchor of scale changes are the same as before. The whole body hangs from
`hover` and stays at least `BANGUELA_HOVER.minClearance` pixels above the feet line in every frame of
every direction; the exporter measures each rendered frame (`airborneProblems`) and refuses to write the
atlas otherwise. Each wing beat lifts the body on the downstroke and shrinks the shadow.

The timing reference is the class, not the default LPC layout (`LPC_SPELLCASTER_TIMING_REFERENCE`,
chosen by `meta.legacy.animationSet: "lpc-spellcaster"`):

| Action | Current (banguela.png as the class plays it) | Atlas |
| --- | --- | --- |
| idle | LPC idle row | hovering: one wing beat, 4 poses at 6 fps, same loop |
| walking | LPC walk row | flying forward: 9 poses at 10 fps, nose down, legs and tail streaming |
| attacking1 / attacking2 | the class plays only `attacking`: spellcast row, 6 frames, impact on frame 6 | 18 ticks, impact on tick 16: the same fraction of the attack (and both last `1 / attack speed`) |
| casting | shooting row, 13 frames at 14 fps | 5 poses, 13 ticks at 14 fps: same loop, wings held wide, fire in the mouth, embers circling |

- `attacking1` (quick spit): he draws the head back, fire swells in the mouth, then he snaps forward and
  spits the fireball, with a flash at the mouth on the impact.
- `attacking2` (heavy spit): a wing beat lifts him, he swells his chest and rears up, then dives the head
  and spits a bigger fireball.
- Anticipation: 15 ticks before each impact; follow-through: 2 ticks after the impact tick.

Contact sheet (1x enlarged 2x, nearest): `banguela-sheet-2x.webp`.

## 2. Preview (`/preview/creature-banguela` and `/preview/creature-pilotos`)

Captures at 1x, 2x, after frame stepping and on the impact: `preview-banguela-{1x,2x,stepped,impact}.webp`,
`preview-pilotos-{1x,2x,impact}.webp`. With the guides on, the feet line passes through the shadow and the
dragon flies above it in every cell.

- The "atual" column shows the rows the class really plays: the spellcast attack (6 frames, impact on 6)
  in both attack rows and the shooting row (13 frames) as casting. 20 legacy + 20 atlas animations.
- Stepping advances every pair (`2/6 · 4/18`, `3/6 · 5/18`, ...); "Ir ao impacto" puts the 16 attack
  sprites on their impact frames (16/16).
- `/preview/creature-pilotos`: Dranho, Iago, Zombie, Skeleton and Banguela, 100 atlas animations, 40/40
  attack sprites on their impact.

## 3. In combat

`banguela-check.mjs`, Playwright 1.65.1 with headless Chromium (SwiftShader), Vite dev server of this
branch (`banguela-check.json`):

- **Units:** two Banguelas with Dranho, Iago, Megumin and Arthas against skeletons, zombies, an Armored
  Skeleton and a Skeleton Archer. Banguela is created on `idle_down_0`, 64x64, origin 0.5/0.75, body
  `64x64@0,0` (the same as before), one texture (`1402x202`) and 20 animation definitions; more units
  add no texture and no animation.
- **Attacks through the game's own path:** the class draws `attacking1` and `attacking2`. Six attacks:
  each lands exactly once on frame 16 of 18, lasts 1000 ms at attack speed 1 (as before), and the
  `Fireball` leaves Banguela's position toward the target.
- **Flaming Orbs:** each launch is tied to the timer (and orb) that made it and stamped with the game
  time: orb 0 programmed for 893.9 ms fired at 900 ms, orb 1 for 499.8 ms at 500 ms, both from their own
  position and at Banguela's current target. No orb is left.
- **Fight:** 19.5 s of game stepped deterministically; Banguela flies (walking), hovers and plays both
  attacks; body always `64x64@0,0`; drawn at the depth of its grid row in 75 of 75 samples.
  `battle-banguela.webp` is a frame taken while fighting.

## 4. Memory, frames, download and load time

| | Current (`banguela.png`) | Atlas (`banguela-rig`) |
| --- | --- | --- |
| Texture page | 832x3456 RGBA = 11,232 KiB | 1402x202 RGBA = 1,106 KiB (9.8%) |
| Frames played (4 directions) | 120 (idle 2, walk 9, attack 6, cast 13) | 248 played, 112 unique |
| Download | 282,162 B (PNG) | 252,203 B (PNG 200,275 + JSON 51,928), under the ~300 KB budget |
| Load in the running game (7 runs, median) | 2,009.9 ms | 1,798.9 ms (atlas + JSON) |

Load samples vary widely under the software renderer (870 to 3,070 ms for both).

**Cost in battle:** 6 Banguelas against 3 skeletons, 20 s per visual, damage and abilities off. The
headless software renderer drew one frame every one to two seconds with either visual (11 and 17 frames),
under the 60-frame threshold, so the script records both samples as open problems instead of a valid
comparison. The GRI-36 criterion 7 (measure on a desktop browser with a GPU) stays **open**.

## 5. Reversal through the debug menu

The script saves a run with Banguela, Iago and Dranho, switches Banguela alone to the legacy visual, then
back:

| Step | Floor / gold / lives | Team | Banguela texture |
| --- | --- | --- | --- |
| Before | 1 / 1 / 10 | banguela, dranho, iago | 1402x202 (atlas) |
| Legacy (after reload) | same | same ids and levels | **832x3456** (LPC, standing humanoid as before) |
| Back to atlas | same | same | 1402x202; legacy key removed |

The other textures never changed (`reversal-legacy.webp`, `reversal-atlas.webp`). Removing the entry from
`RIG_ATLAS_MIGRATIONS` reverts Banguela for good (`rigAtlasVisualOrDefault`), with the suite green
(`BanguelaMigrationRemoval.test.ts`).

## 6. Portrait

Exported from the rig: `idle_2` (wings at the bottom of the beat) in the front view, crop 32 px at 16,13
(`BANGUELA_SKIN.portrait`): horns, big amber eyes, muzzle and chest, with the wings outside the corners.
64x64 lossless WebP, transparent background, 1 px contour `#040510`.

- `banguela-portrait-sizes.png`: legacy (top) and rig (bottom) portraits at 64, 48, 35, 30 and 20 px
  and in the round 48 px avatar of the record history.
- `banguela-portrait-4x.png`: the rig portrait at 4x.
- `portraits-check.mjs` (`portraits-check.json`): with the atlas the trait tooltip and the record
  history show `banguela-rig.webp` (`atlas-*.webp`); with the legacy visual they show `banguela.webp`
  while Iago keeps `iago-rig.webp` (`legacy-*.webp`); back to the atlas, `restored-traits.webp`. No
  problem reported.

## 7. Tests

- `__tests__/creature-rig/Airborne.test.ts`: the ground rule on synthetic frames (body measured by its
  opaque pixels, shadow not body; flying frame accepted at the clearance; too low rejected with the
  frame and the missing pixels; shadow off the pivot or missing rejected; walking creatures keep the
  feet line rule), Banguela as the only flying creature, and the real exporter in an isolated root
  refusing Banguela asked to fly higher than his art, writing nothing.
- `__tests__/creature-visual/PilotAtlases.test.ts`: the ground checks now go by locomotion and use the
  exporter's measures; for Banguela, every committed frame (rebuilt at its place in the 64x64 frame)
  flies with its shadow on the pivot.
- `__tests__/creature-visual/BanguelaRigAtlas.test.ts`: declared flying with the skin clearance over the
  shared feet pivot; no `plantFeet`; every body bone of every pose the clips play stays above the
  clearance line through the real rig chain; plus the paths, rows, timing and preview cases of v1.
- Unchanged and green: `PilotsCombatFlow`, `BanguelaMigrationRemoval`, `RigPortrait*`, `previewCompare`,
  `CreatureVisualMigration`.
- Mutations checked (red, then restored green):
  - exporter without the ground rule check: the exporter flight test fails;
  - a larger `minClearance` than the art: the committed-atlas flight test fails.
- `pnpm test`: 177 files, 2,487 tests passed (7 skipped). With the `banguela` entry deleted from
  `RIG_ATLAS_MIGRATIONS` the suite stays green. `pnpm atlas:creatures --check` green.

## How to reproduce

```sh
pnpm atlas:creatures --check
pnpm test
docker run --rm --ipc=host -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <out>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-59/run-in-docker.sh
# GF_ONLY=preview|load|battle|cost runs one section; GF_SKIP_PORTRAITS=1 skips portraits-check.mjs
```

`banguela-check.json` is one full run of `banguela-check.mjs`; `portraits-check.json` comes from a second
container run of the same commit with `GF_ONLY=none` (the first container was killed after the atlas
portrait captures).
