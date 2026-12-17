# GRI-63: Rukia migrated to the rig atlas, with a new portrait

Branch `feat/gri-63-migrar-rukia-para-o-atlas-do-rig-2d-com`. The process is in
`docs/creature-rig.md` and the migration criteria in `docs/evidence/gri-36/README.md`.

The raw data comes from two sources:

- `rukia-check.json`, written by `rukia-check.mjs` (`run-in-docker.sh`), adapted from the GRI-36,
  GRI-38 and GRI-87 scripts;
- the `rukia` row of `docs/evidence/gri-36/inventory.json`, written by `pnpm atlas:creatures`.

| Creature | Replaces | What it tests |
| --- | --- | --- |
| Rukia | `characters/rukia.png` (LPC layout, 832x3456) and `portraits/rukia.webp` | First **character** migrated from an LPC sheet. Agile melee fighter whose Frozen Blades moves her with a chain of tweens |

## First LPC character: where the atlas goes

Until now a character atlas was written to `characters/<name>.{png,json}`, next to its SVG sheet.
For Rukia that path is her LPC sheet, which has to stay for the reversal. One rule now gives every
path: `rigAtlasPaths({ name, kind, legacy })` in `src/game/creature/visual/CreatureVisualMigration.ts`.
The exporter, the game (`JsonAtlasCreatureVisualDefinition.rigAtlas`, used by `migratedCreatureVisual`)
and the tests all read it.

| Kind and legacy | Atlas | Legacy (kept) |
| --- | --- | --- |
| Character, SVG legacy (Dranho, Iago) | `characters/<name>.{png,json}` (unchanged) | `characters/<name>.svg` |
| Character, LPC legacy (Rukia) | `characters/<name>-rig.{png,json}` (new) | `characters/<name>.png` |
| Monster (Zombie, Skeleton) | `monsters/<name>-rig.{png,json}` (unchanged) | `monsters/<name>.png` |

`pnpm atlas:creatures --check` stayed green for the four creatures already migrated before Rukia was
added. The preview manifest (`vite/assetPreviewManifest.mjs`) lists a `-rig` atlas of the character
folder under the name in its `meta.creature`, with the legacy visual of `meta.legacy`. Without that
change, the atlas would show up as a creature called `rukia-rig`.

## 1. Comparison in the preview (5 actions x 4 directions, pause, frame by frame)

- `/preview/creature-rukia` shows the legacy LPC sheet and the atlas side by side. The legacy casting
  cell shows "sem animação", as on the zombie.
- `/preview/creature-pilotos` shows every rig atlas side by side: 18 in this run (Arthas, Chichi,
  Demonic, Dracula, Dranho, Iago, Jadis, Laherce, Lalatina, Lizwan, Maximus, Megumin, Mordred, Rukia,
  Skeleton, Vania, Zairon and Zombie).

| View | Compared animations (legacy + atlas) | Attack sprites on their impact frame after "Ir ao impacto" |
| --- | --- | --- |
| rukia | 16 + 20 (no casting on LPC) | 8/8 legacy (frame 5) and 8/8 atlas (frame 5, from the atlas `clips`) |
| pilotos | 0 + 360 (20 of them Rukia) | — |

The script also checks that every compared animation has all of its frames, that the paused
animations step and that realigning puts every sprite back on frame 1.

**Captures:**

- `preview-rukia-1x.webp`, `preview-rukia-2x.webp` and `preview-rukia-impact.webp` (2x, on the impact);
- `preview-pilotos-1x.webp`, `preview-pilotos-2x.webp` and `preview-pilotos-impact.webp`.

**Artistic reading at game size (1x and 2x):**

| | Rukia |
| --- | --- |
| Identity | Silver bob down to the jaw with a swept fringe, pale skin and cyan eyes (from `rukia.png`: `#ffffff`/`#d8dcdc`/`#b8bbbc`/`#8b9498` hair, `#f9d5ba`/`#e4a47c` skin, `#00cfdf` eyes), dressed in a **black kimono and hakama with ice-blue details** (plan v2): a crossed V collar in ice blue over a light under-collar, an ice-blue obi with its knot at the right hip (a bow at the back), wide sleeves with ice-blue cuffs, pleated hakama with an ice-blue hem, black tabi with ice-blue sandal straps. An ice gem (cyan) sits on her right cuff; the short blade has a black grip with ice-blue diamonds and a dark guard. Kimono black `#3a4152`/`#1f2430`/`#0f1218` (blue-tinted so the cloth stays apart from the `#0c0e10` outline), ice blue `#c8f4fb`/`#7fe8f2`/`#2b9fc0` |
| Hands | As on the LPC sheet, the blade is in her left hand: screen-right in the front view, screen-left in the back view, the near hand in profile. The gem cuff is on the other arm. The blade parts are bound to the hand bone of each view, so no `armedRig` was needed |
| Gem cuff in profile | In the side view the far upper arm stays behind the body, but the far sleeve end and hand are drawn over the torso: the ice-blue cuff and the cyan gem stay visible in the left and right directions (walking, attacks, casting). The right direction is the mirror of the left one, so both show it |
| Weight transfer | Light and quick: short, springy steps with a small bounce and a forward lean. In the attacks the pelvis shifts back on the wind-up and forward on the strike, with a stepping lunge and planted feet (`plantFeet`) |
| Anticipation | Thrust (attacking1, LPC thrust row): the blade is drawn back by the hip for 2 ticks, then coiled for 1 tick. Slash (attacking2, LPC slash row): the blade rises over the shoulder for 2 ticks, then cocks for 1 tick |
| Impact | Thrust: a lunge with a pale streak and an ice sparkle at the point, held for 2 ticks, then a follow-through with the arm still extended. Slash: the blade sweeps across with the pale crescent of the LPC slash row, then follows through |
| Casting (new loop) | Low guard while the cold gathers on the blade and frost crystals turn around her (Frozen Blades). The game does not play it yet (Rukia never played a casting animation); it completes the contract of the five actions, as on the zombie |
| Readability at 1x | Hair, face, eyes and blade read in every direction; the ice-blue collar, obi, cuffs and hems keep the black kimono apart from the dark arena floor |
| Feet | No limb goes below the feet line (checked by `PilotAtlases.test.ts` on every frame) |

**Known limits of the art:**

- The outfit differs from the legacy sheet on purpose: the LPC sheet wears a black suit with leather
  plates, the atlas the kimono asked for in plan v2. The preview comparison shows that difference.
- The legacy LPC idle (frame 286) shows the body without clothes in the up, left and right
  directions; only down is dressed. The atlas uses the dressed Rukia in every direction (decision 1
  of the plan).
- The cold glow on the blade appears only in the casting loop (decision 2 of the plan); the attacks
  keep the base palette.
- In the front view the thrust goes toward the camera, so it reads by its streak more than by the arm.

## 2. Fights with migrated and legacy creatures

The script runs on the Vite dev server inside `mcr.microsoft.com/playwright:v1.65.1-noble`. The
creatures are built through the game registries: Rukia x2, Iago (atlas) and Fandral (legacy) against
Zombie and Skeleton (atlas) and Slime (legacy).

| Check | Result |
| --- | --- |
| Texture / initial frame | Rukia: her own key `rukia` (667x311 atlas page, the kimono atlas) on `idle_down_0` |
| Repeated units | 1 texture and 20 animation definitions; the second Rukia adds nothing |
| attacking1 / attacking2 (controlled, attack speed 1.5) | 667 ms / 667 ms (expected 667 ms). `landAttack` fires once each, on frame 5, as the atlas declares |
| Geometry during attacks | Sprite 64x64, origin 0.5, 0.75, Arcade body 64x64 at offset 0,0 and the same depth on every step |
| Mixed fight (round flow, fixed 60 FPS clock, until both attacks and a cast were seen; 23.4 s of game time) | attacking1 x1 and attacking2 x1 completed, none interrupted, each landing once on its declared frame. One natural Frozen Blades cast. Every step: body offset `0,0` against the sprite, origin 0.5, 0.75, body 64x64 (the script requires exactly these values) |
| Frozen Blades, every frame of the chain (one cast isolated in the running round, real frames, 19 frames) | Texture `rukia`, frame size 64x64, origin 0.5, 0.75; the Arcade body is `0,0` with a 64x64 body (source and on screen) at rest and on every frame of the chain (the script compares each frame with that geometry); 0 animations added |
| Depth during the dashes | Always the depth her own update left: 13 frames on the row of her final position and 6 one step behind, because the tween moves her after that update (as with any visual and any tweened creature); never any other depth. On grid row 0, `Creature.updateDepth` keeps the previous depth (it skips row 0), so the script compares with the depth that update actually left, not with the row |
| Deaths during the cast | None. Health is refilled every frame and a lethal hit would be recorded and undone: `Creature.die` lowers the depth by one row, which an earlier run showed as a depth off the grid row (`frozenBlades.preventedDeaths` is empty in this run) |

**Each dash of that cast** (`rukia-check.json` → `frozenBlades.dashes`). During the cast the other
units keep acting but cannot cast, and nobody dies. For every arrival (the tween's `move` event) the
script records:

- the animation and the frame shown, and the facing;
- Rukia's position against the dash point;
- the enemy struck and its position;
- for every hit: the damage dealt, the health the enemy lost and the damage number shown on it
  (`showDamageText`, read from its pooled containers);
- the calls to `Game.onHitFx` for those hits (type, position, frame, order against the arrival);
- **what is actually shown**, followed render by render:
  - the `ColdHit` sprite those hits add to the scene: its position, its animation and the first
    render in which the arena camera draws it (`willRender` and inside the camera view);
  - the particles the physical hit bursts through the shared emitter (blood, or bone on a
    skeleton): where they were emitted and the first render in which at least one of them passes
    the renderer's checks (alive, alpha and scale above zero, in view).

| Dash | Shown (animation, frame) | Facing | Enemy struck | Distance | Physical hit: health lost / number | Cold hit: health lost / number | `ColdHit` on screen | Hit particles on screen |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `rukia-attacking2-right`, `attacking2_right_1` | right | slime | 59 px | 30.08 / "30" | 4.21 / "4" | `cold-hit`, 0 px from the slime, render after the impact | 6 blood, emitted 0 px from the slime, render after the impact |
| 2 | `rukia-attacking2-right`, `attacking2_right_1` | right | slime | 72 px | 39.06 / "39" | 4.63 / "5" | `cold-hit`, 0 px, render after the impact | 6 blood, 0 px, render after the impact |
| 3 | `rukia-attacking2-right`, `attacking2_right_1` | right | slime | 46 px | 17.15 / "17" | 4.65 / "5" | `cold-hit`, 0 px, render after the impact | 6 blood, 0 px, render after the impact |
| 4 | `rukia-attacking2-right`, `attacking2_right_1` | right | slime | 49 px | 38.37 / "38" | 4.55 / "5" | `cold-hit`, 0 px, render after the impact | 6 blood, 0 px, render after the impact |
| 5 | `rukia-attacking2-right`, `attacking2_right_2` | right | slime | 83 px | 16.49 / "16" | 5.74 / "6" | `cold-hit`, 0 px, render after the impact | 6 blood, 0 px, render after the impact |
| back | `rukia-attacking2-right`, `attacking2_right_2` | right | — | — | — | — | — | — |

The enemies struck are picked at random, so the table changes from run to run. The script asserts:

- five striking dashes plus the dash back, which strikes nobody, and no ability hit outside the
  frame of its dash;
- Rukia on the dash point, within the reach of `randomPointAround` from the enemy struck;
- one physical and one cold hit on that enemy;
- every landed hit deals damage, takes that much health (without a shield) and shows exactly one
  damage number with that value next to the enemy. A splitting slime ignores a hit (no damage, no
  number, no FX): such a hit is recorded as ignored and must show nothing;
- the frame shown belongs to the animation shown, and its direction is her facing;
- the `onHitFx` calls come from the landed hits, in the same frame, after the arrival, on that enemy;
- one `ColdHit` sprite per landed cold hit, playing `cold-hit`, drawn within 1 px of the enemy
  struck and first drawn by the camera in the render right after the impact;
- one particle burst per landed physical hit, of the enemy's style (bone on a skeleton, blood
  otherwise), emitted within 1 px of the enemy struck and first drawn in the render right after the
  impact.

**Mutation runs** (`GF_MUTATE`, same script): `cold-scale-zero` keeps each `ColdHit` at scale 0 for
the render after its impact, and `particles-alpha-zero` keeps the burst at alpha 0 for that render;
both restore the real values after it. Both runs fail, with "ColdHit first shown 2 renders after the
impact" and "particles first shown 2 renders after the impact".

**Stability:** after the last change to the script, three normal runs in a row passed with no
problem, and so did a fourth one after integrating `origin/main` (Vania and Chichi). The tables,
`rukia-check.json` and every capture of this folder come from that fourth run, on the committed
atlas (667x311) and portrait (`rukia-rig.webp`, kimono).

The ability never changes the facing, so she keeps the direction and the animation she already
plays, as with the LPC sheet.

Captures: `battle-rukia.webp` (the fight) and `frozen-blades.webp`. The second one is the canvas
copied in the `postrender` of the frame of the second impact (the loop keeps running), so its
`ColdHit`, hit particles and damage numbers are on screen.

Vitest covers the same contract on the Phaser stub (`__tests__/game-creatures/RukiaRigAtlas.test.ts`):

- she loads `characters/rukia-rig.{png,json}`, never her LPC sheet;
- every animation comes from the committed atlas frames, and more Rukias add no animation;
- impact frames and feet row come from the JSON;
- missing atlas data fails with an explicit error;
- Frozen Blades dashes and strikes without changing texture, feet row or animations;
- the legacy choice plays the LPC rows again (no casting row) under the same keys;
- a saved Rukia comes back identical with either visual.

`__tests__/game-creatures/RukiaFrozenBladesHits.test.ts` drives the five dashes against one
controlled target (no split, no death): each dash adds exactly a physical and a cold hit, each takes
health, and each shows one damage number with that value on the target. Making the cold hit deal
nothing turns it red ("dash 1 cold: expected 0 to be greater than 0").

## 3. Memory, frames, download and load time

| Creature | Legacy page (RGBA) | Atlas page (RGBA) | Ratio | Legacy download | Atlas download (PNG + JSON) | Frames played (atlas) | Unique frames | Load time, median of 7 (legacy -> atlas) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Rukia | 832x3456 = 11,232 KiB | 667x311 = 810 KiB | 0.072 | 235,272 B | 257,442 B (PNG 209,806) | 136 | 108 | 814 ms -> 419 ms |

**Reading:**

- **Memory:** texture memory drops by 92.8% (11.2 MiB to 0.8 MiB).
- **Download:** 22.2 KB more than the LPC sheet (the kimono adds folds, hems and the ice-blue
  details), still under the 300 KB budget of the migration criteria. The values are those of
  `docs/evidence/gri-36/inventory.json`; the load probe of this run loaded the same 667x311 page.
- **Frames:** the LPC sheet plays 100 frames (no casting row). The atlas plays 136 frames from 108
  unique rectangles.
- **Load time:** measured as in GRI-36 and GRI-38 (the game's own definition in a probe scene,
  cache-busting URLs). The samples vary a lot in this software-rendered environment, which was
  shared with other runs (`rukia-check.json` → `load`). In this run the atlas median is 419 ms
  against 814 ms for the LPC sheet; other runs gave closer medians. They only show that the atlas loads in
  the same range as the LPC sheet.

Criterion 7 of GRI-36 stays **open**: measure the cost in battle on a desktop browser with a GPU.

## 4. Portrait

The portrait is exported from the same rig (`scripts/creature-rig/portrait.ts`): first `idle` pose,
`front` view, the skin's crop (30 px at 17,9: head, ice-blue collar and the top of the sleeves; the
computed crop, 29 px at 18,11, ended inside the wide kimono sleeves at its bottom corners, which the
round avatar would cut), 1 px contour, lossless
WebP with a transparent background, at `public/assets/portraits/rukia-rig.webp`. The legacy
`portraits/rukia.webp` stays for the reversal.

- `rukia-portrait-sizes.png`: legacy portrait above and rig portrait below, at 64, 48, 35, 30 and
  20 px and in the round 48 px avatar. The face, eyes, silver bob and ice-blue collar read down to
  20 px, and the corners stay clear for the round avatar.
- `rukia-portrait-4x.png`: the rig portrait at 4x (nearest).
- `history-atlas.webp` / `history-legacy.webp`: the record history avatar (round, 48 px) with the
  atlas (`portraits/rukia-rig.webp`, the kimono with the crossed ice-blue collar) and after switching
  to the legacy visual (`portraits/rukia.webp`), captured in the same run as the tables above.

## 5. Returning to the old visual without touching saves

The debug menu switch "visual anterior (pilotos do rig)" now lists `rukia (LPC)`. The script switches
Rukia to her legacy sheet and back:

| Step | Floor / gold / lives | Team, bench, store | `rukia` texture | Portrait |
| --- | --- | --- | --- | --- |
| Before the switch | 1 / 1 / 10 | — | 667x311 (atlas) | `rukia-rig.webp` |
| Legacy Rukia (after reload) | same | identical | **832x3456** (LPC) | `rukia.webp` |
| Back to atlas (after reload) | same | identical | 667x311 | — |

Captures: `reversal-atlas.webp` and `reversal-legacy.webp`.

**Reverting for good:** remove `{ name: "rukia", ... }` from `RIG_ATLAS_MIGRATIONS`, and nothing
else. The registry registers Rukia with `rigAtlasVisualOrDefault("rukia")`, which falls back to the
default LPC sheet when the entry is gone, and `characterPortraitPath` returns the legacy portrait.
`characters/rukia.png` and `portraits/rukia.webp` never left `public/`.

- `RukiaMigrationRemoval.test.ts` covers this path. It loads the real migration module from its
  own source without Rukia's line, so the lookups, the visual choice and the portrait choice are the
  real functions. The character registry then loads through it.
- The rest of the suite does not depend on her entry. An exported atlas may stay in `CREATURE_RIGS`
  without being active in the game; the tests require the opposite: every active migration has an
  exported atlas of the same kind and legacy layout. The Rukia-only suites run while she is listed.
- Removing the line for real and running `pnpm test` gives 201 files passed and 2 skipped (the
  Rukia atlas suite, plus the file the suite always skips), with no other change.

## How to reproduce

```sh
pnpm atlas:creatures --check
pnpm atlas:creatures --sheet /tmp/opencode/rukia   # contact sheets and portrait sheets
pnpm test
docker run --rm --ipc=host -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <out>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-63/run-in-docker.sh
```
