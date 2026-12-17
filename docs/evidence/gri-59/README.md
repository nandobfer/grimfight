# GRI-59: Banguela migrated to the rig atlas, as a small flying dragon, with a portrait from the rig

Branch `feat/gri-59-migrar-banguela-para-o-atlas-do-rig-2d-c`, integrated with `origin/main` (GRI-46 to
GRI-66). Banguela is migrated from his LPC sheet and (plan v2, owner request after the first preview) is
the first **flying creature**: a dragonling that hovers, flies and spits fireballs, always in the air. The
process is in `docs/creature-rig.md` ("Flying creatures"). His legacy class plays the same rows as
Megumin and Jadis, so he uses their **spellcaster contract** (`LpcSpellcasterLayout.ts`,
`spellcasterCharacterPaths`). With the atlas he alternates `attacking1`/`attacking2` per unit, like
`Mage`, without drawing gameplay random numbers; with the legacy sheet (reversal) he plays his single
spellcast `attacking` again.

| Item | Path |
| --- | --- |
| Rig | `assets-src/creatures/rig/dragon.ts` (`DRAGON_RIG`: `root`/`shadow` on the ground, body on `hover`, two-segment wings, three-segment tail, `fxMouth`) |
| Skin, parts, poses and clips | `assets-src/creatures/banguela/` (`banguela.skin.ts`, `parts/{defs,fx,front,back,side}.svg`) |
| Ground rule (flight) | `scripts/creature-rig/airborne.ts`, entry `locomotion: BANGUELA_HOVER` in `scripts/creature-rig/creatures.ts` |
| Legacy rows (shared contract) | `LPC_SPELLCASTER_ANIMATIONS`, `LPC_SPELLCASTER_ATTACK_ROWS`, `LPC_SPELLCASTER_CASTING` in `src/game/creature/visual/LpcSpellcasterLayout.ts`; atlas `meta.legacy.attacks` and `meta.legacy.casting` |
| Atlas (generated) | `public/assets/spritesheets/characters/banguela-rig.{png,json}` (the legacy `banguela.png` stays untouched) |
| Portrait (generated) | `public/assets/portraits/banguela-rig.webp` (legacy `banguela.webp` stays) |
| Paths (one source) | `rigAtlasPaths` in `src/game/creature/visual/CreatureVisualMigration.ts` |
| Inventory | `docs/evidence/gri-36/inventory.json` (row `banguela`) |
| Evidence scripts | `banguela-check.mjs`, `portraits-check.mjs`, `run-in-docker.sh` |

## 1. Export, flight and timing

```sh
pnpm atlas:creatures --sheet /tmp/opencode/banguela   # contact sheets and portrait sheets
pnpm atlas:creatures                                  # atlas, portrait and inventory
pnpm atlas:creatures --check                          # "committed creature atlases and portraits match the generator"
```

`banguela.png` / `banguela.webp` were not touched. The other atlases kept their PNGs; the Megumin and Jadis
JSONs gained `meta.legacy.casting` (the shoot row their classes extract as casting), so the preview can
show it.

**Flight.** The shadow stays on the feet pivot shared by every creature (32, 56), so position, depth
order, hitbox and the feet anchor of scale changes are the same as before. The whole body hangs from
`hover` and stays at least `BANGUELA_HOVER.minClearance` pixels above the feet line in every frame of
every direction; the exporter measures each rendered frame (`airborneProblems`) and refuses to write the
atlas otherwise. Each wing beat lifts the body on the downstroke and shrinks the shadow.

Timing reference: `LPC_SPELLCASTER_TIMING_REFERENCE` (Megumin's, GRI-50):

| Action | Current (banguela.png as the class plays it) | Atlas |
| --- | --- | --- |
| idle | LPC idle row | hovering: one wing beat (starting at its bottom), 4 poses at 6 fps, same loop |
| walking | LPC walk row | flying forward: 9 poses at 10 fps, nose down, legs and tail streaming |
| attacking1 / attacking2 | the class plays only `attacking`: spellcast row, 6 frames, impact on frame 6 | 18 ticks, impact on tick 16: the same fraction of the attack (and both last `1 / attack speed`) |
| casting | shoot row, 13 frames | 5 poses, 13 ticks at 14 fps: same loop, wings held wide, fire in the mouth, embers circling |

- `attacking1` (quick spit): he draws the head back, fire swells in the mouth, then he snaps forward and
  spits the fireball, with a flash at the mouth on the impact.
- `attacking2` (heavy spit): a wing beat lifts him, he swells his chest and rears up, then dives the head
  and spits a bigger fireball.

Contact sheet (1x enlarged 2x, nearest): `banguela-sheet-2x.webp`.

## 2. Preview (`/preview/creature-banguela` and `/preview/creature-pilotos`)

Captures: `preview-banguela-{1x,2x,stepped,impact}.webp`, `preview-pilotos-{1x,2x,impact}.webp` (the
pilots view now holds every migrated creature and is captured at 1x and 2x).

- The "atual" column shows the rows the class plays, read from the atlas `meta.legacy`: the spellcast
  attack (6 frames, impact on 6) in both attack rows, and **the shoot row (13 frames) in the casting
  row** (`meta.legacy.casting`; before, that cell was empty). 20 legacy + 20 atlas animations.
- Stepping advances every pair (`2/6 · 4/18`, `3/6 · 5/18`, ...); "Ir ao impacto" puts the 16 attack
  sprites on their impact frames (16/16). The feet line passes through the shadow and the dragon flies
  above it in every cell.
- `/preview/creature-pilotos`: 300 atlas animations (the 15 creatures migrated when the evidence ran,
  before Lizwan and Vania reached `main`), 120/120 attack sprites on their impact. The script derives
  the expected count from `RIG_ATLAS_MIGRATIONS`.

## 3. In combat

`banguela-check.mjs`, Playwright 1.65.1 with headless Chromium (SwiftShader), Vite dev server of this
branch (`banguela-check.json`):

- **Units:** two Banguelas with Dranho, Iago, Megumin and Arthas against skeletons, zombies, an Armored
  Skeleton and a Skeleton Archer. Banguela is created on `idle_down_0`, 64x64, origin 0.5/0.75, body
  `64x64@0,0`, one texture and 20 animation definitions; more units add no texture and no animation.
- **Fight:** 18.6 s of game stepped deterministically; Banguela flies, hovers and attacks; body always
  `64x64@0,0`; drawn at the depth of its grid row in 72 of 72 samples (`battle-banguela.webp`).
- **Controlled combat, inside a real round** (one Banguela against one zombie that cannot die; the
  round is started and `fighting` confirmed before anything is measured, since `Projectile.fireAtAngle`
  discards projectiles launched in any other state):
  - Attacks: the game's own AI attacks; the variants alternate `attacking1, attacking2, ...`; each lands
    on frame 16 of 18 and lasts 983 ms for 1000 ms expected (within two frames). Every Fireball is
    launched in `fighting` from Banguela's position and is followed for a few steps: it leaves that point
    toward the target. Six hits from Banguela, each taking health from the target (28, 27, 23, 22, 21 and 28)
    and the hit FX (the target's blood burst) at the target.
  - Damage numbers: during each `takeDamage` call the script records the pooled damage-number
    container that changes state in that call. Each hit emits exactly one number, equal to its own
    rounded damage and at the target's position, so a number still floating from an earlier hit
    cannot pass for the current one.
  - Flaming Orbs: two orbs, programmed for 771.4 and 842.5 ms, fire at 783.3 and 850 ms of game time
    (each on the frame that crosses its own delay), from their own position, in `fighting`, toward the
    current target; two hits (23 and 21), each emitting its own damage number at the target, with fire
    hit FX; no orb left.

## 4. Memory, frames, download and load time

| | Current (`banguela.png`) | Atlas (`banguela-rig`) |
| --- | --- | --- |
| Texture page | 832x3456 RGBA = 11,232 KiB | 1402x202 RGBA = 1,106 KiB (9.8%) |
| Download | 282,162 B (PNG) | 252,538 B (PNG 200,275 + JSON 52,263), under the ~300 KB budget |
| Load in the running game (7 runs, median) | 1,592.7 ms | 1,434.8 ms (atlas + JSON) |

**Cost in battle:** 6 Banguelas against 3 skeletons, 20 s per visual. The headless software renderer
drew too few frames with either visual (16 and 15), under the 60-frame threshold, so the script records
both samples as open problems instead of a valid comparison. The GRI-36 criterion 7 (measure on a desktop
browser with a GPU) stays **open**.

## 5. Reversal through the debug menu

The script saves a run with Banguela, Iago and Dranho, switches Banguela alone to the legacy visual, then
back: floor, gold, lives and team stay the same; Banguela's texture goes from 1402x202 (atlas) to
832x3456 (LPC) and back, the other textures never change (`reversal-legacy.webp`, `reversal-atlas.webp`).
Removing the entry from `RIG_ATLAS_MIGRATIONS` reverts him for good (`rigAtlasVisualOrDefault`).

## 6. Portrait

Exported from the rig's **first idle pose** (`idle_0`, front view; the idle loop starts at the bottom of
the wing beat, so the wings are away from the head), crop 32 px at 16,13: horns, big amber eyes, muzzle
and chest, with the wings outside the corners. 64x64 lossless WebP, transparent background.

- `banguela-portrait-sizes.png`: legacy (top) and rig (bottom) portraits at 64, 48, 35, 30 and 20 px
  and in the round 48 px avatar of the record history. `banguela-portrait-4x.png`: the rig portrait at 4x.
- `portraits-check.mjs` (`portraits-check.json`): with the atlas the trait tooltip and the record history
  show `banguela-rig.webp` (`atlas-*.webp`); with the legacy visual `banguela.webp` (`legacy-*.webp`);
  back to the atlas, `restored-traits.webp`. No problem reported.

## 7. Tests

- `__tests__/creature-rig/Airborne.test.ts`: the ground rule on synthetic frames and the real exporter in
  an isolated root refusing Banguela asked to fly higher than his art, writing nothing.
- `__tests__/creature-visual/PilotAtlases.test.ts`: ground checks by locomotion; every committed
  Banguela frame flies with its shadow on the pivot.
- Legacy rows: Banguela and Megumin (`Mage`) apply them through the one shared
  `Character.extractLpcSpellcasterAnimations`; `BanguelaRigAtlas.test.ts` asserts the legacy visual goes
  through it (a copy of the extraction in the class turns it red).
- `__tests__/creature-visual/BanguelaFlight.test.ts`: the shared spellcaster contract (entry equal to
  Megumin's rows, timing reference, `-rig` paths); the class reads `LPC_SPELLCASTER_ANIMATIONS`; clips
  accepted against the spellcaster reference and rejected against the default LPC one; the rows carried
  from the exporter's JSON through the manifest grouping and `compareSources` to
  `legacyAnimationFrames` (attacks and casting); Megumin and Jadis atlases carry the casting row; flight
  through the real rig chain; no `plantFeet`; portrait from the first idle pose.
- `__tests__/game-creatures/BanguelaRigAtlas.test.ts` (as Megumin's): with the atlas `attacking1,
  attacking2, attacking1`, with the legacy sheet `attacking` twice, one Fireball at each impact, and
  `Phaser.Math.RND` never called; once removed from `RIG_ATLAS_MIGRATIONS`, the default LPC sheet and
  the legacy portrait through the production selector.
- `__tests__/preview/previewCompare.test.ts`: Megumin's casting row and a malformed casting row dropped.
- Mutations checked (red, then restored green): exporter without the flight check; a clearance larger
  than the art; `getAttackingAnimation` drawing from `super` (the shared random generator).
- `pnpm test` (after integrating `main` with Lizwan and Vania): 198 files, 2,841 tests passed (19
  skipped). `pnpm atlas:creatures --check` green.

## How to reproduce

```sh
pnpm atlas:creatures --check
pnpm test
docker run --rm --ipc=host -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <out>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-59/run-in-docker.sh
# GF_ONLY=preview|load|battle|cost runs one section (none: only the portraits); GF_SKIP_PORTRAITS=1 skips them
```

`banguela-check.json` merges the preview of a `GF_ONLY=preview` run and the battle of a `GF_ONLY=battle`
run (review round 2) with the other sections of a full run; `portraits-check.json` comes from its own container run (`GF_ONLY=none`).
