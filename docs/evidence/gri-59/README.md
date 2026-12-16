# GRI-59: Banguela migrated to the rig atlas, with a portrait from the rig

Branch `feat/gri-59-migrar-banguela-para-o-atlas-do-rig-2d-c`. Banguela is the first **LPC
character** migrated, and the first whose class plays its own LPC rows. The process is in
`docs/creature-rig.md`. Owner decision (planning): the atlas exports the five standard actions and,
with the atlas, the class draws `attacking1`/`attacking2` like the other characters. With the legacy
sheet (reversal) it plays its spellcast `attacking` again, exactly as before.

| Item | Path |
| --- | --- |
| Rig, parts, poses and clips | `assets-src/creatures/banguela/` (`banguela.skin.ts`, `parts/{defs,fx,front,back,side}.svg`); wings and tail from `wingedRig` (`assets-src/creatures/rig/humanoid.ts`) |
| Atlas (generated) | `public/assets/spritesheets/characters/banguela-rig.{png,json}` (the legacy `banguela.png` stays untouched) |
| Portrait (generated) | `public/assets/portraits/banguela-rig.webp` (legacy `banguela.webp` stays) |
| Class rows (one source) | `LPC_SPELLCAST_ATTACK`, `LPC_SHOOT_CAST`, `lpcPlayedRow` in `src/game/creature/visual/LpcSpritesheetLayout.ts` |
| Paths (one source) | `rigAtlasPaths`, `legacyVisualPath` in `src/game/creature/visual/CreatureVisualMigration.ts` |
| Inventory | `docs/evidence/gri-36/inventory.json` (row `banguela`) |
| Evidence scripts | `banguela-check.mjs` (adapted from GRI-38), `portraits-check.mjs` (adapted from GRI-87), `run-in-docker.sh` |

## 1. Export and timing

```sh
pnpm atlas:creatures --sheet /tmp/opencode/banguela   # contact sheets and portrait sheets
pnpm atlas:creatures                                  # atlas, portrait and inventory
pnpm atlas:creatures --check                          # "committed creature atlases and portraits match the generator"
```

The other atlases and portraits did not change (`--check` green over all of them).

The reference is the class, not the default LPC layout (`LPC_SPELLCASTER_TIMING_REFERENCE`, chosen by
`meta.legacy.animationSet: "lpc-spellcaster"`):

| Action | Current (banguela.png as the class plays it) | Atlas |
| --- | --- | --- |
| idle | LPC idle row | 2 poses, 4 ticks at 6 fps: same loop |
| walking | LPC walk row | 9 poses at 10 fps, soles kept flat: same loop |
| attacking1 / attacking2 | the class plays only `attacking`: spellcast row, 6 frames, impact on frame 6 | 18 ticks, impact on tick 16: the same fraction of the attack (and both last `1 / attack speed`) |
| casting | shooting row, 13 frames at 14 fps | 5 poses, 13 ticks at 14 fps: same loop |

- `attacking1`: fire gathers in the near hand, he rears back (wings rising) and hurls it; burst at
  the impact, then a follow-through.
- `attacking2`: he draws breath (head up, wings spread), lunges and breathes fire; the jet lasts
  into the follow-through.
- Anticipation: 15 ticks before each impact; follow-through: 2 ticks after the impact tick.
- Nothing below the feet line in any frame; idle and casting stand on the same ground row
  (`PilotAtlases.test.ts`).

Contact sheet (1x enlarged 2x, nearest): `banguela-sheet-2x.webp`.

## 2. Preview (`/preview/creature-banguela` and `/preview/creature-pilotos`)

Captures at 1x, 2x, after frame stepping and on the impact: `preview-banguela-{1x,2x,stepped,impact}.webp`,
`preview-pilotos-{1x,2x,impact}.webp`.

- The "atual" column shows the rows the class really plays: the spellcast attack (6 frames, impact
  on 6) in both attack rows and the shooting row (13 frames) as casting. 20 legacy + 20 atlas
  animations, no missing frame.
- Stepping advances every pair (`2/6 · 4/18`, `3/6 · 5/18`, ...); "Ir ao impacto" puts the 16 attack
  sprites on their impact frames (16/16); both visuals of a pair reach the impact together (attacks
  preview at attack speed 1).
- `/preview/creature-pilotos` lists Dranho, Iago, Zombie, Skeleton and Banguela: 100 atlas
  animations, 40/40 attack sprites on their impact.

## 3. In combat

`banguela-check.mjs`, Playwright 1.65.1 with headless Chromium 159 (SwiftShader), Vite dev server
of this branch (`banguela-check.json`):

- **Units:** two Banguelas with Dranho, Iago, Megumin and Arthas against skeletons, zombies, an
  Armored Skeleton and a Skeleton Archer. Banguela is created on `idle_down_0`, 64x64, origin
  0.5/0.75, body `64x64@0,0` (the same as before), one texture (`1212x202`) and 20 animation
  definitions. Adding two more Banguelas, an Iago, a skeleton and a zombie adds no texture and no
  animation to any migrated creature.
- **Attacks through the game's own path:** across 60 draws the class chooses `attacking1` and
  `attacking2`. Six attacks: each lands exactly once on frame 16 of 18, lasts 1000 ms at attack
  speed 1 (as before), and the `Fireball` leaves Banguela's position toward the target.
- **Flaming Orbs:** the cast prepares the orbs around Banguela (`fx-torch`), each with its own launch
  timer, and fires nothing at once. Each launch is tied to the timer that made it (and to the orb
  captured with that timer), never matched by position. The game is then stepped frame by frame and
  every launch is stamped with the game time since the cast: each orb fires exactly one fireball,
  from its own exact position, on the frame that crosses its own delay, never earlier and at most
  one frame later (orb 0 programmed for 570.2 ms fired at 583.3 ms, orb 1 for 325.4 ms at 333.3 ms),
  aimed at Banguela's current target. No orb is left and Banguela's resources stay at 1 texture / 20
  animations.
- **Fight:** 18.5 s of game stepped deterministically; Banguela plays idle, walking and both attacks;
  body always `64x64@0,0`; drawn at the depth of its grid row in 68 of 68 samples.
  `battle-banguela.webp` is a frame taken while fighting, with atlas and legacy units on the field.

## 4. Memory, frames, download and load time

| | Current (`banguela.png`) | Atlas (`banguela-rig`) |
| --- | --- | --- |
| Texture page | 832x3456 RGBA = 11,232 KiB | 1212x202 RGBA = 956 KiB (8.5%) |
| Frames played (4 directions) | 120 (idle 2, walk 9, attack 6, cast 13) | 248 played, 116 named, 108 unique |
| Download | 282,162 B (PNG) | 287,926 B (PNG 237,300 + JSON 50,626), under the ~300 KB budget |
| Load in the running game (7 runs, median) | 1708.6 ms | 1402.4 ms (atlas + JSON) |

Load samples vary widely under the software renderer (390 to 2,420 ms for both).

**Cost in battle:** 6 Banguelas against 3 skeletons, 20 s per visual, damage and abilities off and no
fireball launched (so only the sprites change between the runs). The headless software renderer
drew about one frame per second with either visual (frame interval median 1,029 ms with the atlas,
1,052 ms with the legacy sheet; step median 9.7 / 3.8 ms). Both samples (18 and 19 frames) stay
under the 60-frame threshold, so the script records them as open problems instead of a valid
comparison. A 75 s sample was no better (26 and 33 frames). The GRI-36 criterion 7 (measure on a desktop
browser with a GPU) stays **open**.

## 5. Reversal through the debug menu

The switch lists `banguela (LPC)`. The script saves a run with Banguela, Iago and Dranho, switches
Banguela alone to the legacy visual, then back:

| Step | Floor / gold / lives | Team | Textures (dranho, iago, zombie, skeleton, banguela) | Banguela attacks with |
| --- | --- | --- | --- | --- |
| Before | 1 / 1 / 10 | banguela, dranho, iago | 1004x230, 842x273, 830x241, 1229x152, 1212x202 | attacking1 / attacking2 |
| Legacy (after reload) | same | same ids and levels | same, Banguela **832x3456** | `attacking` (spellcast row) |
| Back to atlas | same | same | as before; legacy key removed | attacking1 / attacking2 |

The run keys and the hydrated run did not change in either direction (`reversal-legacy.webp`,
`reversal-atlas.webp`). Removing the entry from `RIG_ATLAS_MIGRATIONS` reverts Banguela for good:
it is registered with `rigAtlasVisualOrDefault`, which then installs the default LPC sheet.

## 6. Portrait

Exported from the rig: `idle_0` in the front view, crop 34 px at 15,12 (`BANGUELA_SKIN.portrait.crop`:
the default crop ends at the chest, where the folded wings and the claws paint both bottom corners).
64x64 lossless WebP, transparent background, 1 px contour `#040510`, transparent corners.

- `banguela-portrait-sizes.png`: legacy (top) and rig (bottom) portraits at 64, 48, 35, 30 and 20
  px and in the round 48 px avatar of the record history. Horns, amber eyes, fangs and wings read
  down to 20 px.
- `banguela-portrait-4x.png`: the rig portrait at 4x.
- `portraits-check.mjs` (`portraits-check.json`): with the atlas the trait tooltip (30 px) and the
  record history (48 px round) show `banguela-rig.webp` (`atlas-traits.webp`, `atlas-history.webp`,
  `atlas-hud.webp`); after switching Banguela to the legacy visual they show `banguela.webp` while
  Iago keeps `iago-rig.webp` (`legacy-*.webp`); back to the atlas, `restored-traits.webp`. Every
  portrait request answered 200/304; no problem reported.

## 7. Tests

- `__tests__/creature-visual/BanguelaRigAtlas.test.ts`: atlas and legacy paths per kind and layout,
  exporter paths equal to the game paths for every migration, the rows the class extracts (source
  contract), the class timing reference (accepted clips; rejected impact or casting loop; against the
  default LPC reference), anticipation and follow-through, the committed atlas impacts and
  `meta.legacy`, the preview rows and the manifest grouping of `banguela-rig`.
- `__tests__/creature-visual/PilotAtlases.test.ts`: covers the new entry automatically and now loads
  every atlas through `JsonAtlasCreatureVisualDefinition.rig` (the game factory).
- `__tests__/game-creatures/PilotsCombatFlow.test.ts`: Banguela in the shared roster; with the atlas
  only `attacking1`/`attacking2`, each landing once; the Fireball leaves Banguela with either
  visual; with the legacy sheet the spellcast `attacking` and shooting `casting` come back under the
  same keys; a saved Banguela is identical with either visual.
- `__tests__/support/creatureWorld.ts` serves the atlas JSON from `rigAtlasPaths`, like the
  Preloader.
- `__tests__/game-creatures/BanguelaMigrationRemoval.test.ts`: removes only the entry from the real
  list and loads the production registry and portrait selector (no replaced function): LPC sheet and
  own rows back, legacy portrait from `characterPortraitPath` (the avatar's selector), the rest of
  the catalog intact. Mutation checked: a selector that keeps the rig portrait for Banguela without
  his entry turns it red.
- Mutations checked (red, then restored green):
  - LPC character atlas back to `<name>.{png,json}`: 6 failures;
  - spellcaster reference impact replaced by the default LPC one: 5 failures;
  - `getAttackingAnimation` ignoring the legacy `attacking`: 1 failure.
- `pnpm test`: 176 files, 2,478 tests passed (1 skipped); with the `banguela` entry deleted, 2,472
  passed (5 skipped: the atlas combat cases). `pnpm atlas:creatures --check` green.

## How to reproduce

```sh
pnpm atlas:creatures --check
pnpm test
docker run --rm --ipc=host -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <out>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-59/run-in-docker.sh
# GF_ONLY=preview|load|battle|cost runs one section; GF_SKIP_PORTRAITS=1 skips portraits-check.mjs
```

`banguela-check.json` merges three runs: preview and load from a full run, battle from
`GF_ONLY=battle` (each orb's launch tied to its own timer and checked on the game clock), cost and reversal from
`GF_ONLY=battle,cost`. The game code did not change between them; only the checks of the script did.

## Reverting for good

Removing the `banguela` entry from `RIG_ATLAS_MIGRATIONS` is the whole reversal, with the suite
green: `__tests__/game-creatures/BanguelaMigrationRemoval.test.ts` loads the registry and the avatar
with a list that lacks the entry (Banguela back on `banguela.png` with his spellcast `attacking` and
shooting `casting`, legacy portrait, the other migrated creatures still on their atlas). The atlas
checks read the exporter catalog (`CREATURE_RIGS`), not the migration list, so they keep validating
the committed atlas; the atlas-only combat cases run while the entry exists. Checked by deleting the
entry and running `pnpm test`: every test passed (the Banguela atlas combat cases were skipped).
