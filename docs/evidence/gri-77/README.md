# GRI-77: Clover migrated to the rig atlas, with a new portrait

Branch `feat/gri-77-migrar-clover-para-o-atlas-do-rig-2d-com`. The process is in
`docs/creature-rig.md` and the migration criteria in `docs/evidence/gri-36/README.md`.

The raw data comes from:

- `clover-check.json`, written by `clover-check.mjs` (`run-in-docker.sh`, Playwright 1.65.1,
  headless Chromium on SwiftShader, Vite dev server of this branch). It holds the preview, load,
  attack, mixed fight, Dark Cleave, casting duration, history portrait and reversal checks. The
  script is adapted from the GRI-71 one (Ragnaros), which stays untouched;
- the clover rows of `docs/evidence/gri-36/inventory.json` and `load-times.json`, written by
  `pnpm atlas:creatures` (the load times come from `clover-check.json#loadRows`);
- `contact-sheet-2x.webp`, `legacy-vs-atlas-2x.webp`, `portrait-rig-4x.webp` and
  `portrait-sizes.webp`, from `pnpm atlas:creatures --only clover --sheet <dir>` (the
  legacy-vs-atlas page puts `clover.svg` on the left and the atlas contact sheet on the right).

| Item | Path |
| --- | --- |
| Rig | `armedRig(proportionedHumanoidRig("humanoid-clover", { shoulder: 1.5, arm: 0.5 }), "handR")` in `assets-src/creatures/clover/clover.skin.ts` |
| Skin, parts, poses and clips | `assets-src/creatures/clover/` (`clover.skin.ts`, `parts/{defs,fx,front,back,side}.svg`) |
| Atlas (generated) | `public/assets/spritesheets/characters/clover.{png,json}` (the legacy `clover.svg` stays untouched) |
| Portrait (generated) | `public/assets/portraits/clover-rig.webp` (legacy `clover.webp` stays) |
| Migration and registry | `{ name: "clover", kind: "character", legacy: "svg" }` in `RIG_ATLAS_MIGRATIONS`; `rigAtlasVisualOrSvg("clover")` in `CharacterRegistry` |
| Tests | `__tests__/creature-rig/CloverRig.test.ts`, `__tests__/game-creatures/CloverRigAtlas.test.ts`, `__tests__/game-creatures/CloverMigrationRemoval.test.ts`, `__tests__/creature-visual/PilotAtlases.test.ts` (covers the new entry) |

## Decisions

- **Attack choice (D1):** Clover alternates `attacking1` and `attacking2` per unit (`AttackVariant`)
  with the atlas **and** with `clover.svg`, like Ragnaros, Yue and Jacrost. The base choice drew the
  variant from `Phaser.Math.RND`, which also rolls the loot. Switching the visual never shifts the
  run's draws. Compared with the code before this change, one draw per attack is no longer consumed,
  so a run's loot sequence differs from older builds (not between the two visuals).
  `Character.getAttackingAnimation` and `Creature.getAttackingAnimation` are unchanged.
- **Identity:** kept from `clover.svg`: copper skin gradient with drawn muscles, dark red hair with
  a lighter lock, black trousers with leather foot wraps, the black greatsword (red-to-black blade
  gradient, red vein, dark guard and handle), the dark slash of the strikes and the red ground crack
  of the channel. The gradients and the sword shapes are the legacy ones.
- **Greatsword in the frame (D2):** the legacy blade is about 60 px long and `clover.svg` simply cuts it
  at the frame edge. The rig scales the legacy sword shapes (factor 0.58) so every pose, including the
  overhead chop and the horizontal sweep in profile, stays inside the 64x64 frame: there is no
  `drawMargins`. In profile the blade is shortened a little (`sy`) on the impact ticks so its tip stays
  inside the frame and above the feet line.
- **Sword hand:** the `R` hand, on screen right in the front and back views as in the legacy sheet,
  and the far hand in profile, drawn over the body (the legacy profile draws the blade in front).
- **Feet pivot:** (32, 56), the shared pivot, which is the shadow center of `clover.svg`.
- **Portrait (D3, review round 1):** the first `idle` pose (`idle_0`) in the front view, as the task
  asks, with no portrait pose of its own. The default crop puts the broad shoulders, the hands and the
  greatsword in the corners (the exporter refuses painted corners), so the skin sets
  `skin.portrait.crop = { x: 12, y: 9, size: 38 }`: head, shoulders and chest, the blade beside him,
  with the four corners transparent.
- **Casting launch frame (review round 1):** `Clover.castAbility` launches Dark Cleave as the casting
  starts, from his chest (`CLOVER_DARK_CLEAVE_ORIGIN_LIFT` above his feet). The first casting tick holds
  the greatsword upright in front of him, centered, in the front and back views (as the `cast-ready`
  frames of `clover.svg`), so the blade crosses the point the projectile leaves from.
  `CloverRig.test.ts` measures the posed blade against that point in both views (checked by mutation:
  the previous side hold turns it red). The launch moment and the casting length are unchanged.

### Clip contract (frames of clover.svg kept tick by tick)

| Clip | Legacy frames | Atlas ticks | Impact (1-based) | Atlas poses |
| --- | --- | --- | --- | --- |
| idle | 2 | 2 | - | rest, rest (breath) |
| walking | 9 | 9 | - | stride, rest, other stride, rest... (the rest ticks are the idle poses, as in the legacy rows) |
| attacking1 | 8 | 8 | 5 (legacy 5) | lift, wind-up over the shoulder, raise, swing, chop (slash), follow-through, recover, rest |
| attacking2 | 6 | 6 | 4 (legacy 4) | coil, draw, swing, sweep (slash), follow-through, recover |
| casting | 7 | 7 | - | raise, raise high, drive, planted (crack) x2, pull out, rest |

- Each attack has at least two ticks of anticipation before the impact and a follow-through after it.
- The kit (greatsword, head, hair, torso, both arms, trousers) is drawn in every frame of every clip
  and view (`CloverRig.test.ts`, by part name).
- The dark slash shows only on the impact tick (full) and the follow-through (fading); the ground
  crack only on the two planted ticks of the channel, on the ground line of each view (shadow bone).
- **Casting with its own rate:** `Clover` plays `clover-casting-<direction>` with its own frame rate
  and no repeat, so its time on screen is the tick count. The casting clip keeps the 7 legacy ticks
  (tested in `CloverRig.test.ts` and `CloverRigAtlas.test.ts`, checked by mutation: removing one tick
  turns them red).

## 1. Comparison in the preview (5 actions x 4 directions, pause, frame by frame)

`preview-clover-1x.webp`, `preview-clover-2x.webp`, `preview-clover-impact.webp`,
`preview-pilotos-{1x,2x,impact}.webp`, plus `legacy-vs-atlas-2x.webp` (whole sheets) and
`contact-sheet-2x.webp`.

| View | Compared animations (legacy + atlas) | Attack sprites on their impact frame after "Ir ao impacto" |
| --- | --- | --- |
| clover | 20 + 20 | 16/16 (legacy 5/8 and 4/6, atlas 5/8 and 4/6) |
| pilotos | 0 + 740 (37 atlases, Clover: 20) | captured after "Ir ao impacto" (`preview-pilotos-impact.webp`) |

"Alinhar no início" pauses every sprite on frame 1, and "Próximo quadro" moves them.

## 2. Fights with migrated and legacy creatures

`battle-clover.webp`: two Clovers next to Iago (atlas) and Fandral (legacy), against a zombie, a
skeleton (atlases) and a slime (legacy).

- A second Clover adds no texture and no animation (1 texture, 20 animations).
- Created on `idle_down_0`, the 64x64 body at no offset from the sprite and the origin (0.5, 0.75)
  in every step of the fight. Depth and geometry do not change during an attack.
- Isolated attacks: `attacking1` lands once on frame 5 and `attacking2` once on frame 4, each in
  1 s / attack speed.
- Mixed fight through the normal round flow (AI targeting and casting): both attacks complete, each
  landing once on its configured impact (2 + 1 completed). The one interrupted `attacking2` passed
  the script's check: cut before its impact only for a legitimate reason (target gone, cast or end of
  the round).
- **Dark Cleave:** cast by the AI in the fight, the blade leaves at (0, -18) from the sprite position
  (the chest), while the casting clip plays.
- **Casting duration:** one cast from idle on a fixed 60 FPS clock, with each visual: 7 frames, 500 ms
  casting (30 steps) and the blade at (0, -18) with the atlas **and** with `clover.svg`.
- **Dark Cleave in a real round (review round 1):** one Clover against one isolated skeleton straight
  above him, nothing on Clover stubbed. `cleave-exit.webp` is the paused frame the blade leaves on:
  `casting_up_0` (frame 1 of `clover-casting-up`), the blade at (0, -18) from his sprite, where the
  greatsword is held. The round then runs to the first hit (`cleave-hit.webp`, 25 steps later): the
  skeleton loses health, with exactly one damage text with the health it lost, at its position.
  Dark Cleave has no separate hit FX on the target (its `dark` damage type has no branch in
  `Game.onHitFx`, so that call draws nothing; review round 2): what the player sees at the impact is
  the blade itself. As the hit lands, the `clover-dark-cleave` sprite is active, visible, opaque, at full
  scale, on the scene's display list and 17 px from the target's hit point (within the cleave's hit
  radius plus one step of travel).
- **The blade on the rendered hit frame (review round 3):** with the scene paused on the frame of the
  first hit, the canvas is read twice in the same frame, as the game draws it and with the blade sprite
  hidden; every differing pixel is the blade's. It draws 933 canvas pixels inside its own bounds and 792
  inside the skeleton's bounds (the check asks for at least 50 and more than 0). Mutation probe:
  `GF_MUTATE=hide-blade-after-hit` hides the blade right after the target's damage row returns, as a
  broken `DarkCleave.onHit` would. The run fails with 0 pixels in both regions while the state read
  during the damage row still says `visible: true`
  (`clover-check-mutation-hidden-blade.json`).
- **Depth (review round 1):** every step of the mixed fight on the grid is drawn at the depth of
  Clover's grid row (310 of 310 samples, the crossing step accepting the row he left). He crosses from
  row 4 to row 3, and five whole steps after the crossing are drawn at the new row's depth.

## 3. Memory, frames, download and load time

| | clover.svg | Atlas |
| --- | --- | --- |
| Texture (RGBA) | 576x1280 = 2,880 KiB | 928x221 = 801 KiB (0.28x) |
| Frames | 128 played | 128 played, 128 named, 84 unique |
| Download | 45 KB (SVG) | 228 KB (PNG 176 KB + JSON 52 KB) |
| Load (median of 7, probe scene) | 251 ms | 178 ms |

The download is within the ~300 KB budget. The load time is measured on a software renderer against
the dev server, so only the comparison between the two visuals is meaningful.

## 4. Returning to the old visual and portrait without touching saves

`reversal-atlas.webp`, `reversal-legacy.webp`. The debug menu switch "clover (SVG)" reloads with
`clover.svg` (texture 576x1280), and the run continues: same team DTOs, floor, gold, lives, bench and
store. Switching back clears the choice. Removing the entry from
`RIG_ATLAS_MIGRATIONS` reverts for good with no other edit, and every other migrated character
keeps its atlas (`CloverMigrationRemoval.test.ts`). The switch back restores the atlas (928x221).

## 5. Portrait: old × new at the UI sizes

`portrait-rig-4x.webp`, `portrait-sizes.webp` (old above, new below at 64, 48, 35, 30 and 20 px
and in the round 48 px avatar), `history-atlas.webp` and `history-legacy.webp` (record history,
`portraits/clover-rig.webp` with the atlas, `portraits/clover.webp` with the legacy visual).

## Pending

- The art review on a desktop browser with a GPU (GRI-36 criterion 7 is still open). This covers
  readability at 1x, how the strike syncs with the impact, and the idle↔walk transition. Every
  capture here comes from SwiftShader.
- The atlas figure and its greatsword are smaller than the legacy ones: the legacy art overflowed
  its frame (a stockier body and a blade cut by the frame edge), while the rig keeps the whole sword
  inside it. The owner should judge whether the greatsword still reads as heavy enough at 1x.

## How to reproduce

```sh
pnpm atlas:creatures --only clover --sheet /tmp/opencode/clover   # sheets and portrait sheets
pnpm atlas:creatures && pnpm atlas:creatures --check
docker run --rm --ipc=host -v "$PWD":/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <out>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-77/run-in-docker.sh
# mutation probe (must fail): add -e GF_MUTATE=hide-blade-after-hit to the docker run above
pnpm test
```
