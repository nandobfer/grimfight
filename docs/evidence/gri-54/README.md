# GRI-54: Grok migrated to the rig atlas, with a new portrait

Branch `feat/gri-54-migrar-grok-para-o-atlas-do-rig-2d-com-p`. The process is in
`docs/creature-rig.md` and the migration criteria in `docs/evidence/gri-36/README.md`.

The raw data comes from two sources:

- `grok-check.json`, written by `grok-check.mjs` (`run-in-docker.sh`, Playwright 1.65.1, headless
  Chromium 159 with software WebGL). The script is adapted from the GRI-63 one (Rukia): the Frozen
  Blades section is replaced by a Berserker check, and the load probe writes the rows of
  `docs/evidence/gri-36/load-times.json` (as GRI-68 does);
- the `grok` row of `docs/evidence/gri-36/inventory.json`, written by `pnpm atlas:creatures`.

| Creature | Replaces | What it tests |
| --- | --- | --- |
| Grok (`Barbarian`) | `characters/grok.png` (standard LPC layout, 832x3456) and `portraits/grok.webp` | Melee berserker on the standard LPC rows (thrust and slash, default impact frame) whose passive tints the sprite red |

Nothing new was needed in the pipeline: Grok follows the Maximus and Rukia path.

- Exporter entry: `characterPaths("grok", "lpc")`, at the end of `CREATURE_RIGS`.
- Atlas: `characters/grok-rig.{png,json}`, next to the LPC sheet, which stays.
- Timing: `LPC_TIMING_REFERENCE`.
- No `drawMargins`: the hatchet strikes fit in the 64x64 frame (the exporter refuses any visible
  pixel on the frame border, and `GrokRig.test.ts` keeps both hatchet heads inside it).
- Game: `{ name: "grok", kind: "character", legacy: "lpc" }` at the end of `RIG_ATLAS_MIGRATIONS`, and
  the registration `rigAtlasVisualOrDefault("grok")`. The issue text named `migratedCreatureVisual`,
  but the guide's rule for a creature whose legacy visual is the registry default is
  `rigAtlasVisualOrDefault`, so removing the entry reverts him for good without touching the
  registry (plan decision D1).

## Identity (skin `assets-src/creatures/grok/`)

**Owner decision (17/12/2026, plan v2, after the first preview).** The first version copied the
sheet: a short knife in the right hand and a golden lock swept over one side. The owner asked for two
hatchets and a barbarian mohawk instead. So the rig has an identity of its own on these two points,
for his only form (Grok has no other forms). The difference with the LPC sheet is intended:

| | Legacy LPC (`grok.png`, kept) | Rig atlas |
| --- | --- | --- |
| Weapon | short knife in the right hand | a hatchet in each hand: short wooden haft with a leather wrap, steel head with a bearded blade facing out |
| Hair | shaved head with a golden lock swept to one side | mohawk: shaved sides with a light stubble shadow, a tall spiked crest from the brow to the nape |

The preview keeps both identities side by side on purpose. The legacy sheet and portrait are
untouched, and the reversal plays them exactly.

The rest comes from `grok.png`, with the palette sampled from it:

- skin `#f9d5ba` / `#e4a47c` / `#cc8665`;
- hair (now the mohawk) `#ffe67d` / `#fccf56` / `#e09e2b` / `#ac5d1f`: the same golden colour
  (plan decision D4);
- shorts `#9a6f37` / `#75502d` / `#4b2b13`;
- eyes `#57cee4`;
- contour `#271920`.

What the rig keeps from the sheet:

- pale bare skin and a stocky bare torso;
- blue eyes;
- baggy brown shorts with a dark rope belt;
- bare feet;
- the pale sweep of the slash. Seen from behind (the up row) the chop swings the hatchets out past
  the shoulders and the sweep is drawn over him beside the head, so the blades and the trail stay
  visible on the impact frame (review round 1, F1).

**Two weapons.** The shared humanoid rig has one `weapon` bone (`armedRig`). Grok's skin adds a
`weaponL` bone on the left hand with `dualArmedRig`, local to his rig, like Lizwan's ponytail. The
right hatchet rides `weapon` (on `handR`) and the left one `weaponL` (on `handL`), each gripped at its
hand. The shared rig is unchanged, and `pnpm atlas:creatures --check` stays green for the other 32
creatures after the change: only Grok's PNG, JSON and portrait changed.

**The kit.** Both hatchets and the mohawk are in every frame of every clip, idle included
(`GrokRig.test.ts`).

**Feet line.** The walk bobs the pelvis down on each contact and swings the legs. Its poses go through
the same `plantFeet` and `groundLegs` as the attacks, so no sole, heel or contour pixel goes below
the feet line (row 56) in any frame; the stride is unchanged (review round 1 of plan v2, F1).
`GrokRig.test.ts` measures every committed atlas frame with the exporter's own `lowestOpaqueRow`
(the translucent shadow aside) and also checks that the hooking cut's impact frame shows its spark
in the four directions, on the composed pixels. Both cases fail on the previous atlas.

**Strikes** (plan decision D5):

- `attacking1` (thrust timing) is a hooking cut with the right hatchet: the arm cocks back and up, then
  swings across in front of him with a spark on the hatchet head. The left hatchet stays on guard.
  Seen from behind, the hook swings out past the right shoulder and the spark is drawn over him, so
  the hatchet head and its spark stay clear of the head on the impact frame (review round 1 of plan
  v2, F2).
- `attacking2` (slash timing) is a double overhead chop: both hatchets rise over his head and come
  down together in the pale sweep.

In profile, the near (left) arm and its hatchet are in front of the body, and the far (right) arm and
hatchet are behind it.

The casting loop is new, because the LPC layout has no casting row. It is a fury flex (both arms
flexed with the hatchets raised, chest out) with a red glow pulsing around him (plan decision D3). It
exists for the preview only: Berserker is passive and the class never plays `casting`.

`contact-sheet-2x.webp` is every frame of the atlas (exporter contact sheet, `--sheet`).

## 1. Comparison in the preview (5 actions x 4 directions, pause, frame by frame)

- `/preview/creature-grok` shows the legacy LPC sheet and the atlas side by side, with these captures:
  - `preview-grok-1x.webp`: real scale, aligned on frame 1;
  - `preview-grok-2x.webp`;
  - `preview-grok-impact.webp`: "Ir ao impacto".
- The cell counts match: 16 legacy (4 actions x 4 directions; the legacy casting cell shows "sem
  animação", as on the zombie) and 20 atlas.
- On the impact, 8 legacy and 8 atlas attack cells sit on their impact frame (frame 5 on both).
- Pause and "Próximo quadro" are checked by the script: every sprite is paused on frame 1, then at
  least one is on frame 2.
- `/preview/creature-pilotos` shows the 33 rig atlases side by side (Fandral, GRI-69, included
  after the merge of `origin/main`), Grok included (20 sprites).
  Captures: `preview-pilotos-1x.webp`, `preview-pilotos-2x.webp` and `preview-pilotos-impact.webp`.

## 2. Timing (`pnpm atlas:creatures` validates the clips against `LPC_TIMING_REFERENCE`)

| Clip | Legacy LPC | Atlas |
| --- | --- | --- |
| idle | row 286, 2 frames at 3 fps (loop 0.67 s) | 2 poses held 2 ticks at 6 fps (same loop) |
| walking | row 104, 9 frames at 10 fps | 9 poses at 10 fps |
| attacking1 (thrust) | row 52, 8 frames, impact on frame 5 | 8 ticks (holds 1,2,1,2,1,1), impact on tick 5: 4 ticks of anticipation, impact held 2, then follow-through and recovery |
| attacking2 (slash) | row 156, 6 frames, impact on frame 5 | 6 ticks (holds 1,2,1,1,1), impact on tick 5: 4 ticks of anticipation, then the follow-through |
| casting | none | 7 poses at 8 fps (standard loop) |

In the game, each strike was played alone with the real loop (`attacks` in `grok-check.json`):

- both variants hit exactly once, on frame 5, the impact frame the atlas sets;
- each lasted 883 ms against the expected 870 ms (1 / attack speed, one 60 Hz tick of rounding);
- the body offset, the 64x64 body and frame size, the origin (0.5, 0.75) and the depth never changed.

`GrokRigAtlas.test.ts` locks the same contract: frame count and impact tick of each rig strike equal
the LPC row it replaces.

Each strike was then played again in a running round with the real `landAttack` (`strikes` in
`grok-check.json`, review round 1, F2):

- the other units keep updating, but their running attacks were ended and they could not attack or
  cast, so every damage the zombie took came from Grok (`taken`);
- the zombie's health was recorded on every frame: it dropped once per strike, on frame 5, by the
  damage dealt (28 and 36 in this run);
- the damage text appeared over the zombie with that number (2 px to the side, 18 px above, where
  `showDamageText` places it);
- the hit FX were on the zombie: `Game.onHitFx` with the zombie as target (normal hit), and exactly
  one `blood` burst handed to the scene's shared emitter pool (`ParticleBurstPool.burst`) at the
  zombie's position, with particles (review round 2, F2: the check reads what reaches the emitter,
  not the target's position).

The wrappers only record and call through. Mutation check: with `Creature.onNormalHit` bursting
12 px to the side, the run fails on `attacking1: burst {"style":"blood","dx":12,...}`; restored, it
passes.

## 3. Combat next to old and migrated creatures (`battle-grok.webp`)

The team is two Groks, Iago (migrated) and Statikk (legacy), against the zombie and the skeleton
(migrated) and a slime (legacy). In a real round:

- the second Grok added no texture and no animation: 1 texture, 20 animations before and after;
- the initial frame is `idle_down_0` on the 991x223 page;
- both variants completed with their impact on the configured frame, with no interrupted attack;
- at every step the body stayed at 0,0 from the sprite, with origin 0.5, 0.75 and the 64x64 body;
- at every step on the grid, Grok was drawn at the depth of his grid row, as GRI-36 checks the
  pilots (the row at the end of the step, or the one he started it on while crossing a boundary).
  Row 0 counts as a grid row, as in `Creature.updateDepth`; only a point off the grid is set apart.
  The crossing step also accepts the row he left, so the fight runs until a later step starts and
  ends on the new row with that row's depth (`fight.depth.confirmedAfterChange`). This run: 167
  samples on rows 3 and 4, one change (4 to 3), steps 21 to 25 drawn at depth 3, no mismatch
  (review rounds 1 and 2 of plan v2, F3). Break test: with `updateDepth` frozen on Grok's first
  row, the run fails with "no step after the row change confirms the depth of the new row";
- the console showed no missing texture, frame or animation.

`casts` counts the calls to `castAbility` during that fight. It is recorded but not asserted:
Grok's max mana is 0 and his ability does nothing, which is the class behavior unchanged by this
migration.

## 4. Berserker on the atlas (`berserker-tint.webp`, `berserker-tint-closeup.webp`)

The check ran one frame of the real `update`:

- at full health: no tint;
- with his health set low: tinted `0xff0000` and the attack speed multiplier raised;
- in both states the texture stays `grok`, the frame 64x64, the origin 0.5, 0.75 and the body 64x64.

The red Grok stays readable next to the untinted Grok, as with the LPC sheet. The tint multiplies
every color, so the whole silhouette turns red, as before.

## 5. Reversal (`reversal-atlas.webp`, `reversal-legacy.webp`, `history-atlas.webp`, `history-legacy.webp`)

The script used the debug menu switch "grok (LPC)", then "aplicar e recarregar" and "Continuar":

- the Grok texture went from 991x223 to 832x3456 and back;
- the stored choice was `["grok"]` and then empty;
- team DTOs, floor, gold, lives, bench and store were identical before, with the legacy visual and
  back.

The record history avatar (48 px, round) showed `portraits/grok-rig.webp` with the atlas and
`portraits/grok.webp` with the legacy visual.

Removing the entry from `RIG_ATLAS_MIGRATIONS` reverts him for good.
`GrokMigrationRemoval.test.ts` loads the real migration module without that line:

- the registry still loads;
- Grok is on his default LPC sheet with his old portrait;
- every other migrated character keeps its atlas.

## 6. Inventory (`docs/evidence/gri-36/inventory.json`, row `grok`)

| | Legacy LPC | Atlas |
| --- | --- | --- |
| Page | 832x3456 | 991x223 |
| RGBA memory | 11232 KiB | 863.3 KiB (7.7%) |
| Download | 253199 B (PNG) | 263083 B (PNG 215597 + JSON 47486), within the ~300 KB budget |
| Frames | 100 used of the LPC rows | 136 played, 116 named, 96 unique |
| Load (median of 7, `load-times.json`) | 310 ms | 294 ms |

The load row records the SHA-256 of the measured PNG and JSON, the same bytes as the committed
files (`RigLoadTimes.test.ts`). The absolute times depend on the host load at measurement time:
the samples of this run spread from 198 to 354 ms for the atlas and from 87 to 365 ms for the
legacy sheet. The hatchets made every frame wider, so the download grew from 231635 B
(knife version) to 263083 B and the atlas is a little larger than the legacy PNG; it stays within the budget, and its
RGBA memory is still under a tenth of the legacy page.

## 7. Portrait (`grok-portrait-4x.png`, `grok-portrait-sizes.png`)

- Exported by the rig portrait exporter: `idle_0`, front view, 1 px contour, transparent lossless
  WebP, in `public/assets/portraits/grok-rig.webp`.
- The crop is 34 px at 15,5 (`GROK_SKIN.portrait.crop`): it starts higher so the mohawk crest stays
  whole, and it is narrow enough that the shoulders and the hands with the hatchets leave the bottom
  corners clear (the exporter refuses painted corners).
- `grok-portrait-sizes.png` shows the legacy portrait (top) and the rig portrait (bottom) at 64, 48,
  35, 30 and 20 px and in the round 48 px avatar. The face, the blue eyes and the mohawk stay readable
  down to 20 px.
- The legacy `portraits/grok.webp` stays in `public/` for the reversal.

## Commands

```sh
pnpm atlas:creatures --sheet /tmp/opencode/grok   # contact and portrait sheets
pnpm atlas:creatures                              # atlas, portrait and inventory
pnpm atlas:creatures --check                      # "committed creature atlases and portraits match the generator"
pnpm vitest run __tests__/creature-rig/GrokRig.test.ts __tests__/game-creatures/GrokRigAtlas.test.ts __tests__/game-creatures/GrokMigrationRemoval.test.ts
pnpm test
docker run --rm --ipc=host --network none -v "$PWD":/work -v <playwright 1.65.1>:/pw -v <out>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-54/run-in-docker.sh
```

Mutation checks of the Vitest cases, each red and then restored green:

- a `Barbarian` override returning a fixed `attacking1` fails "draws the attack variant the same way
  with either visual";
- removing the `setTint` call fails the Berserker case;
- removing `b-hatchet-l` from the back draw order fails the kit cases of `GrokRig.test.ts` (6 of 9);
- the atlas exported before the walk and back-hook fixes fails the feet-line and spark cases of
  `GrokRig.test.ts`.

## Open items

- GRI-36 criterion 7 (measure the cost in a desktop browser with a GPU before migrating more than a
  few creatures) is still open. Every measurement here is headless Chromium with software WebGL.
- The art review at 1x and 2x is in the captures above. The final judgment of the art (identity,
  weight, readability of the red tint, the hatchets and the mohawk) is the owner's, in the running
  preview.
