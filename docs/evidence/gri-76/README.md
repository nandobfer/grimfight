# GRI-76: Silvia migrated to the rig atlas, with a new portrait

Branch `feat/gri-76-migrar-silvia-para-o-atlas-do-rig-2d-com`. The process is in
`docs/creature-rig.md` and the migration criteria in `docs/evidence/gri-36/README.md`.

The raw data comes from:

- `silvia-check.json`, written by `silvia-check.mjs` (`run-in-docker.sh`, Playwright 1.65.1,
  headless Chromium 159 on SwiftShader, Vite dev server of this branch). It holds the preview, load,
  attack, mixed fight, Chains of the Matriarch, history portrait and reversal checks. The script is
  adapted from the GRI-71 one (Ragnaros), which stays untouched;
- the silvia rows of `docs/evidence/gri-36/inventory.json` and `load-times.json`, written by
  `pnpm atlas:creatures` (the load times come from `silvia-check.json#loadRows`);
- `contact-sheet-2x.webp`, `legacy-vs-atlas-2x.webp` (silvia.svg on the left, the atlas on the
  right, same grid), `portrait-rig-4x.webp` and `portrait-sizes.webp`, from
  `pnpm atlas:creatures --only silvia --sheet <dir>`.

| Creature | Replaces | What it tests |
| --- | --- | --- |
| Silvia | `characters/silvia.svg` (SVG layout, 576x1280) and `portraits/silvia.webp` | A front-line tank whose spell (the Chains of the Matriarch) is drawn by the class from fixed points beside her: the rig must put her fists there, and the class plays the casting loop at its own rate |

## Decisions

- **Attack choice (owner, planning):** Silvia alternates `attacking1` and `attacking2` per unit
  (`AttackVariant`) with the atlas **and** with `silvia.svg`, as Ragnaros, Yue and Jacrost do. The
  base choice drew the variant from `Phaser.Math.RND`, which also rolls the loot. Switching the
  visual never shifts the run's draws. Compared with the code before this change, one draw per
  attack is no longer consumed, so a run's loot sequence differs from older builds (not between the
  two visuals). `Character.ts` is unchanged.
- **Art direction (owner, plan v2):** the first version copied the shapes of `silvia.svg` (a huge
  oval head with no neck, flat polygons, a smiling dot face) and read as a child, out of the rig's
  standard. The art was redrawn from scratch. The inspiration is the **chain matriarch**: a veteran
  jailer and guardian, a mature adult woman (around forty), robust, firm and stern.
  `silvia.svg` is now only the identity reference (palette, kit, effects), never the shapes:
  - **Build:** adult proportions, about 3.6 heads tall, with a visible neck and broad tank shoulders.
    The head is about as wide as Melisandre's and Lalatina's.
  - **Face:** level brows lowering to the center, dark eyes without highlights, a shadowed nose and
    a thin straight mouth, with no smile.
  - **Hair:** very dark purple (`#2b0f3d`), parted and pulled back into a thick ponytail. In the
    back view the back of the head is a darker shade, so it never merges with the tunic.
  - **Clothes:** a dark violet tunic and laced corset (`#4c1d72` to `#15091f`) with the `#8b5cf6`
    trim, a leather belt with an iron buckle, black pants and dark leather boots. The boots replace
    the bare feet of `silvia.svg`, as the owner's art direction asked.
  - **Finish:** curves, gradients and one shade per volume, lit from the upper left, like the parts
    of Melisandre and Lalatina.
  - **Comparison:** `standard-comparison-4x.webp` shows Silvia, Melisandre, Lalatina and Maximus in
    `idle`, facing down, left and up.
- **Face review (Face and maturity):** the face was reviewed at 4x in the three views and in the
  portrait at 64, 48, 35, 30 and 20 px. A first pass had brows and eyes blurred into one dark band.
  Brows, eyes and mouth were then put on whole pixels, with a row of skin between brows and eyes.
  `SilviaRig.test.ts` checks that the face and hair parts of every view have no white or near-white
  colour, and that the head with its hair is narrower than her shoulders, measured with the
  exporter's own part bounds. The test also checks that she stands more than three heads tall.
- **Kit (memory on equipment per clip):** every legacy row carries the ponytail and the cuffs with a
  hanging chain. In the rig they become the kit of every frame: ponytail, head, hair, tunic, belt
  and tails, both legs and boots, both arms, an iron bracer on each forearm (with a chain coiled over
  it) and the chain hanging from each fist. They are body parts with no effect, so no pose can hide
  them. `SilviaRig.test.ts` checks them by part name, and the case fails if a bracer is taken off a
  frame (checked by mutation).
- **Chains on the cuffs:** `silvia.svg` hangs five links from each wrist, down to about row 60,
  below the feet line. The rig hangs four smaller links so the chain ends above the line in every
  frame (`PilotAtlases.test.ts`).
- **Rig:** `SILVIA_RIG = proportionedHumanoidRig("humanoid-silvia", SILVIA_PROPORTIONS)`, with
  `SILVIA_PROPORTIONS = { shoulder: 1, headDrop: -1.5, arm: 1 }`. That gives one more pixel of
  shoulder half-width (a tank's shoulders), the head 1.5 px higher over a visible neck, and 1 px
  longer arms. The hips stay those of the base rig. The feet pivot, origin and Arcade body are the
  shared ones, with no `drawMargins`. The test fails if the head goes back to the base height
  (checked by mutation).
- **Chains of the Matriarch:** the class still draws both chains from the same points
  (`SILVIA_HAND_OFFSETS`, moved unchanged to `SilviaChains.ts`). The casting poses put both fists
  on those points in every direction: beside the shoulders in the front and back views, thrust
  ahead in profile (leaning into the spell). `SilviaRig.test.ts` measures each fist with the
  exporter's skeleton against the points, within 3 px, on every casting frame and direction (it
  fails when a fist leaves its point, checked by mutation).
- **Casting cadence:** the class plays `silvia-casting-<direction>` at `SILVIA_CASTING_FRAME_RATE`
  (12, unchanged) with `repeat: -1`. The atlas clip has the 7 frames of the legacy row, so the loop
  lasts as long as before.
- **Impact facing away (review round 1):** the back view draws the whip, its flash and the sparks
  of the double strike after the body, the head and the ponytail. Her arms reach up past her head
  there, and `silvia.svg` also draws the up impact over the head. The flash sits on the whip tip
  above her head and the sparks on both ends of the whip. `SilviaRig.test.ts` checks the draw order
  and, on the committed atlas, that the impact frame facing away shows at least half as many bright
  violet pixels as the other directions. Both cases fail with the old order (checked by mutation).
- **Registration:** `rigAtlasVisualOrSvg("silvia")`, the shared resolver of the SVG characters, so
  removing the `RIG_ATLAS_MIGRATIONS` entry is the whole reversal (`SilviaMigrationRemoval.test.ts`).

### Clip contract (frames of silvia.svg kept tick by tick)

| Clip | Legacy frames | Atlas ticks | Impact (1-based) | Poses |
| --- | --- | --- | --- | --- |
| idle | 2 | 2 | - | rest, breath (torso 1 px up) |
| walking | 9 | 9 | - | 9 phases of the generic walk, heavy style, near arm forward |
| attacking1 | 8 | 8 | 5 (legacy 5) | rest, wind-up, wind-up higher, swing (whip), impact (whip + flash), follow-through, recover, breath |
| attacking2 | 6 | 6 | 4 (legacy 4) | rest, both arms back, draw (whip), lash with both chains (whip, sparks, flash), follow-through, breath |
| casting | 7 | 7 | - | rise, a, b, c (sparks), b, a, rise: the violet orb grows and shrinks, fists on the chain points |

The legacy casting row starts and ends on idle frames and lifts the body 1 px on its fifth frame.
The atlas keeps the fists on the chain points on all seven frames (the spell loops over the whole
clip) and reuses the `b` pose there, which keeps the page within the budget.

## 1. Comparison in the preview (5 actions x 4 directions, pause, frame by frame)

`preview-silvia-1x.webp`, `preview-silvia-2x.webp`, `preview-silvia-impact.webp`,
`preview-pilotos-{1x,2x,impact}.webp`, plus `legacy-vs-atlas-2x.webp` and `contact-sheet-2x.webp`.

| View | Compared animations (legacy + atlas) | Attack sprites on their impact frame after "Ir ao impacto" |
| --- | --- | --- |
| silvia | 20 + 20 | 16/16 (legacy 5/8 and 4/6, atlas 5/8 and 4/6) |
| pilotos | 0 + 640 (Silvia: 20) | captured after "Ir ao impacto" (`preview-pilotos-impact.webp`) |

"Alinhar no início" pauses every sprite on frame 1, and "Próximo quadro" moves them.

## 2. Fights with migrated and legacy creatures

`battle-silvia.webp`: two Silvias next to Iago (atlas) and Fandral (legacy), against a zombie, a
skeleton (atlases) and a slime (legacy).

- A second Silvia adds no texture and no animation (1 texture, 20 animations).
- Created on `idle_down_0`, the 64x64 body at no offset from the sprite and the origin (0.5, 0.75)
  in every step of the fight. Depth and geometry do not change during an attack.
- Isolated attacks: `attacking1` lands once on frame 5 and `attacking2` once on frame 4, each in
  1 s / attack speed.
- Mixed fight through the normal round flow (AI targeting): both attacks complete, each landing
  once on its configured impact.
- **Chains of the Matriarch:** two casts in the fight (mana refilled once both attacks were seen).
  Each one plays `silvia-casting-right` at 12 frames per second, 7 frames, looping; the sprite
  shows `casting_right_0` when the chains leave. Both chain hitboxes start exactly on the class
  points, (17, -14) and (17, -24) from the sprite, where the casting pose holds her fists. The first
  cast hit and pulled its target; the check stops right after the second cast starts.
- **Chains against an isolated target (review round 1):** `chains-isolated.webp`. One Silvia and
  one skeleton in an active round (`fighting`), the ability cast through the class. Both chains
  start on the class points for her facing. The check records the strokes the chain Graphics really
  emits (review round 2): the path built with `moveTo`/`lineTo` counts only once `strokePath` runs on
  it. There are 150 such strokes before the hit. Each starts on a launch point and is continuous,
  with no gap over 16 px between its points. The head of each chain closes from 190 px to 44 px from
  the target before the hit. The chains hit once with the ability's dark damage, and the target
  loses 89 health. A single damage text with that value appears over the target.
- **The pull, held target (plan v2, review round 1):** once the round is active, both creatures are
  held in place (`moveLocked`), so only the pull can move the target. Until the hit, the target does
  not move at all (0 px). The class starts exactly one pull tween on it, toward the destination
  `getSilviaPullDestination` gives for where the target stood and Silvia's facing, (383, 492). The
  tween completes, and the target ends on that point, having started 156 px away from it. The tween
  manager runs on the wall clock, so once the pull starts every step also lets a real frame pass.
  The check fails if the pull tween is not created ("no single pull tween on the target", checked
  by mutation in `Silvia.pullTargetToFront`, then restored), goes elsewhere, or does not complete.
- **Basic attacks against an isolated target (plan v2, review round 1):** `attacks-isolated.webp`.
  One Silvia and one held skeleton in front of her, in an active round, mana kept empty so she
  never casts. Both strikes run through the real path (animation frame, `landAttack`,
  `takeDamage`). Every step records the target's health and her animation frame.
  - `attacking1` lands once, on frame 5 (its impact), for 22 damage.
  - `attacking2` lands once, on frame 4 (its impact), for 22 damage.
  - In both, the health is unchanged on every step before the impact frame (41 steps). It drops on
    that frame and stays there until the strike ends.
  - One damage text with the health lost appears over the target.
  - The check fails if the damage stops reaching the target ("not exactly one hit", checked by
    mutation in `CreatureCombat.landAttack`, then restored).
- **Interrupted strikes in the mixed fight:** a strike restarted on a new target (taunt or
  retarget) never lands on the old one. The check now counts that as a legitimate interruption,
  and every interruption records why it happened.

## 3. Memory, frames, download and load time

| | silvia.svg | Atlas |
| --- | --- | --- |
| Texture (RGBA) | 576x1280 = 2,880 KiB | 1081x214 = 904 KiB (0.31x) |
| Frames | 128 played | 128 played, 128 named, 100 unique |
| Download | 39 KB (SVG) | 271 KB (PNG 219 KB + JSON 52 KB), within the ~300 KB budget |
| Load (median of 7, probe scene) | 492 ms | 413 ms |

The load time is measured on a software renderer against the dev server, so only the comparison
between the two visuals is meaningful (the plan v2 run was on a busier machine than the earlier
ones, which raised both numbers). The download is larger than the SVG's, but the texture
memory is much smaller: the SVG is rasterized at full size.

## 4. Returning to the old visual and portrait without touching saves

`reversal-atlas.webp`, `reversal-legacy.webp`. The debug menu switch "silvia (SVG)" reloads with
`silvia.svg` (texture 576x1280), and the run continues: same team DTOs, floor, gold, lives, bench and
store. Switching back restores the atlas (1081x214) and clears the choice. Removing the entry from
`RIG_ATLAS_MIGRATIONS` reverts for good with no other edit, and every other migrated character
keeps its atlas (`SilviaMigrationRemoval.test.ts`).

## 5. Portrait: old × new at the UI sizes

`portrait-rig-4x.webp`, `portrait-sizes.webp` (old above, new below at 64, 48, 35, 30 and 20 px
and in the round 48 px avatar), `history-atlas.webp` and `history-legacy.webp` (record history,
`portraits/silvia-rig.webp` with the atlas, `portraits/silvia.webp` with the legacy visual).

The portrait is the first `idle` pose in the front view, the frame the atlas shows (review round 1:
no dedicated pose). The default crop put the arms of her broad shoulders in the bottom corners,
which the round avatar cuts. The skin therefore sets only the crop. With the plan v2 proportions it
is `skin.portrait.crop`, 34 px at 15, 8, the same framing as Lalatina's. It shows the head, the neck,
the shoulders and the chest with the belt, and no corner is painted.

## Pending

- The art review on a desktop browser with a GPU (GRI-36 criterion 7 is still open). This covers
  readability at 1x, how the strike syncs with the flash, the idle↔walk transition and how the
  chains leave her fists in the four directions. Every capture here comes from SwiftShader.
- The chains on her fists are shorter than in `silvia.svg` (they ended below the feet line there).
  The owner should judge whether they still read as her signature at 1x.
- The owner should review the plan v2 art in the preview (`/preview/creature-silvia`). The other
  migrations that came from an SVG (Jacrost, Yue, Rokmora, Robilton, Ragnaros, Dranho and Iago) are
  out of this task, by owner decision.

## How to reproduce

```sh
pnpm atlas:creatures --only silvia --sheet /tmp/opencode/silvia-v2   # sheets and portrait sheets
pnpm atlas:creatures && pnpm atlas:creatures --check
docker run --rm --ipc=host -v "$PWD":/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <out>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-76/run-in-docker.sh
pnpm test
```
