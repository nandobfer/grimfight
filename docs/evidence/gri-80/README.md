# GRI-80: Nala migrated to the rig atlas, with a new portrait

Branch `feat/gri-80-migrar-nala-para-o-atlas-do-rig-2d-com-p`. The process is in
`docs/creature-rig.md` and the migration criteria in `docs/evidence/gri-36/README.md`.

The raw data comes from:

- `nala-check.json`, written by `nala-check.mjs` (`run-in-docker.sh`, Playwright 1.65.1, headless
  Chromium on SwiftShader, Vite dev server of this branch). It holds the preview, load, attack,
  cast, mixed fight, Serpent Volley, history portrait and reversal checks. The script is adapted from
  the GRI-71 one (Ragnaros), which stays untouched;
- the nala rows of `docs/evidence/gri-36/inventory.json` (written by `pnpm atlas:creatures`) and
  `load-times.json` (from `nala-check.json#loadRows`, with the SHA-256 of the committed atlas);
- `contact-sheet-2x.webp`, `portrait-rig-4x.webp` and `portrait-sizes.webp`, from
  `pnpm atlas:creatures --only nala --sheet <dir>`.

| Creature | Replaces | What it tests |
| --- | --- | --- |
| Nala | `characters/nala.svg` (SVG layout, 576x1280) and `portraits/nala.webp` | The second creature **without legs** (a naga archer gliding on a serpent coil), a bow held and drawn by two-bone reach, and a class that plays its casting clip at its own rate |

## Decisions

- **Attack choice (owner, planning):** Nala alternates `attacking1` and `attacking2` per unit
  (`AttackVariant`) with the atlas **and** with `nala.svg`, as Yue, Ragnaros and Jacrost do. The base
  choice drew the variant from `Phaser.Math.RND`, which also rolls the loot; switching the visual now
  never shifts the run's draws. Compared with the code before this change, one draw per attack is no
  longer consumed, so a run's loot sequence differs from older builds (not between the two visuals).
  `Character.ts` is unchanged.
- **Identity, kept from `nala.svg`:** green scaled skin with pale belly scutes, yellow serpent eyes,
  black hair with a high ponytail (on the opposite side in each view, as in the sheet), the dark
  green leather top with its band, the serpent coil in its three steps, the wooden bow, the venom
  burst on the shot and the venom orb of the cast.
- **Face and maturity (owner rule, GRI-74; owner reminder on this task: no square shapes, no smiling
  face):** the sheet's chibi head (16 px wide, as tall as the torso) is not copied. Nala is an adult,
  lithe huntress: `NALA_RIG` narrows the shoulders, raises the head on a long neck and lengthens the
  arms; a narrow face with a pointed chin, dark brows slanting to the center, almond yellow eyes with
  slit pupils and no highlights, and a straight mouth. Every body part is drawn with curves (the
  torso narrows to the waist, the serpent body pours from the hips into the coil in an S); the face
  was reviewed at 4x in the three views and in the portrait (`portrait-rig-4x.webp`).
- **Legs:** none, as Ragnaros (GRI-71). The leg bones stay in the skeleton (feet pivot, origin and
  Arcade body are the shared ones) but carry no part. The serpent body (`hips`) hangs from the pelvis
  and the coil is one of three parts (`tailA/B/C`, one per pose, as the legacy rows alternate
  neutral, step a and step b). In the back view the tail tip rises behind her; in the side view the
  body trails back with a hump to the tail tip.
- **Feet line:** the legacy coil goes about two pixels below the feet line (row ~58); the rig's coil
  rests on it. The rest and channel breaths lift only the body, so the coil keeps one ground row in
  idle and casting (no origin jump).
- **Bow:** on the `weapon` bone of the `R` hand (screen right in front, as in the sheet). Every pose is
  built by `archer` (after Reno, local to the skin, nothing extracted): the bow hand reaches its grip,
  the bow turns to its world angle and the draw hand reaches the nock of the string state shown.
- **Two distinct shots:** in `nala.svg` both attacks repeat the same draw pose. The atlas plays a
  standing charged shot (`attacking1`: nock, half draw, full draw, release) and a quick canted shot
  (`attacking2`: cant, snap, full draw, release), each with the venom burst on its impact.
- **Registration:** `rigAtlasVisualOrSvg("nala")`, so removing the `RIG_ATLAS_MIGRATIONS` entry is the
  whole reversal (`NalaMigrationRemoval.test.ts`).

### Clip contract (frames of nala.svg kept tick by tick)

| Clip | Legacy frames | Atlas ticks | Impact (1-based) | Poses |
| --- | --- | --- | --- | --- |
| idle | 2 | 2 | - | rest, breath (body 1 px up) |
| walking | 9 | 9 | - | step a, rest, step b, rest, step a up, rest, step b up, rest, step a |
| attacking1 | 8 | 8 | 5 (legacy 5) | rest, nock, half draw, full draw, release (impact), follow-through, breath, rest |
| attacking2 | 6 | 6 | 4 (legacy 4) | cant, snap, full draw, release (impact), follow-through, rest |
| casting | 7 | 7 | - | rest, orb a, orb b, orb b (body 1 px up), orb a, breath, rest |

Each attack has three ticks of anticipation before the impact and a follow-through after it. The
kit (bow, head, ponytail, torso, hips, both hands) is drawn in every frame of every clip, with
exactly one coil and one string state (`NalaRig.test.ts`).

**Casting with the class's own rate:** `Nala.playCastingAnimation` plays the casting clip once at a
fixed rate, which replaces the clip's rate. The atlas casting clip keeps the 7 frames of the legacy
row in every direction, so the cast lasts the same on screen: measured out of combat, 500 ms with the
atlas and 500 ms with `nala.svg` (7 frames at the class rate, `nala-check.json#cast`).
`NalaRigAtlas.test.ts` checks the frame count in every direction and the play config with both
visuals.

## 1. Comparison in the preview (5 actions x 4 directions, pause, frame by frame)

`preview-nala-1x.webp`, `preview-nala-2x.webp`, `preview-nala-impact.webp`,
`preview-pilotos-{1x,2x,impact}.webp` and `contact-sheet-2x.webp`.

| View | Compared animations (legacy + atlas) | Attack sprites on their impact frame after "Ir ao impacto" |
| --- | --- | --- |
| nala | 20 + 20 | 16/16 (legacy 5/8 and 4/6, atlas 5/8 and 4/6) |
| pilotos | 740 sprites (Nala: 20) | captured after "Ir ao impacto" (`preview-pilotos-impact.webp`) |

"Alinhar no início" pauses every sprite on frame 1, and "Próximo quadro" moves them.

## 2. Fights with migrated and legacy creatures

`battle-nala.webp`: two Nalas next to Iago (atlas) and Silvia (SVG), against a zombie, a skeleton
(atlases) and a slime (legacy).

- A second Nala adds no texture and no animation (1 texture, 20 animations).
- Created on `idle_down_0`, the 64x64 body at no offset from the sprite and the origin (0.5, 0.75)
  in every step of the fight. Depth and geometry do not change during an attack.
- Isolated attacks: `attacking1` fires its arrow once on frame 5 and `attacking2` once on frame 4,
  each in 1 s / attack speed.
- Mixed fight through the normal round flow (AI targeting): both shots complete, each firing once on
  its configured impact (`attacking1` 4 completed, `attacking2` 3 completed; the interrupted ones were
  cut by her cast or by the end of the check, never before a legitimate reason).
- **Arrows (review round 1, F2):** the script records every projectile Nala adds to the scene's
  projectile group and the frame of the attack she is playing. Every completed attack releases exactly
  one arrow, on its impact frame, and none before it; no arrow leaves outside an attack. Her arrows
  landed 9 times in the fight (193 damage, through the basic attack source).
  `NalaRigAtlas.test.ts` checks the same in both visuals in active combat: no arrow before the
  impact frame, exactly one on it, and it wounds the isolated target (checked by mutation: with two
  arrows or none the case fails).
- **Depth (review round 1, F3):** every step of the fight and of a row crossing, the depth is the
  grid row she stands on. In the crossing, still in the fight, the skeleton waits in a far corner and
  Nala's reach is shortened for that walk only, so she glides from row 4 to row 1. On the step she
  enters a row, the depth is still the previous row (`updateDepth` runs in her update, before that
  step's movement, as for every creature); from the next step on it is the new row.
- **Serpent Volley (review round 1, F1):** every serpent leaves from Nala's chest, exactly
  `NALA_SERPENT_SPAWN_RISE` pixels above her position (now a constant of `NalaSerpents.ts`, used by
  the class), and each volley creates exactly `NALA_SERPENT_COUNT` serpents (5), in the fight and in
  the isolated volley. In the isolated volley (one skeleton left on the board, her arrows held back) the
  first bite wounds it (750 to 705 health, a poison bite of 14), its damage number shows over it, the
  venom Dot of the ability is on it and the venom splash is drawn where the serpent overlapped its
  body (within the serpent's hitbox radius plus one step of travel). The rise is checked against
  references independent of the constant (review round 2): the script pins the legacy 12 px of the
  plan, and `NalaRig.test.ts` checks that the spawn point falls on her chest in the rig (between the
  shoulder joints and the waist joint, in every view); with the constant at 40 px both fail. The cast plays
  `nala-casting-<direction>` with 7 frames, once, at the class rate. In combat the class releases the
  cast at once, so her next attack can cut the casting animation (the first volley's was cut after one
  frame by an attack); this is the existing behavior of the class and the same with `nala.svg`.

## 3. Memory, frames, download and load time

| | nala.svg | Atlas |
| --- | --- | --- |
| Texture (RGBA) | 576x1280 = 2,880 KiB | 1090x160 = 681 KiB (0.24x) |
| Frames | 128 played | 128 played, 128 named, 76 unique |
| Download | 35 KB (SVG) | 181 KB (PNG 129 KB + JSON 52 KB) |
| Load (median of 7, probe scene) | 317 ms | 122 ms |

The atlas is within the ~300 KB budget. The load time is measured on a software renderer against the
dev server, so only the comparison between the two visuals is meaningful.

## 4. Returning to the old visual and portrait without touching saves

`reversal-atlas.webp`, `reversal-legacy.webp`. The debug menu switch "nala (SVG)" reloads with
`nala.svg` (texture 576x1280), and the run continues: same team DTOs, floor, gold, lives, bench and
store. Switching back restores the atlas (1090x160) and clears the choice. Removing the entry from
`RIG_ATLAS_MIGRATIONS` reverts for good with no other edit, and every other migrated character keeps
its atlas (`NalaMigrationRemoval.test.ts`).

## 5. Portrait: old × new at the UI sizes

`portrait-rig-4x.webp`, `portrait-sizes.webp` (old above, new below at 64, 48, 35, 30 and 20 px and
in the round 48 px avatar), `history-atlas.webp` and `history-legacy.webp`. The portrait is the first
idle pose in the front view with the default crop (29 px at 18, 11). In the record history the
rendered `<img>` was read after decoding: `portraits/nala-rig.webp` with the atlas and
`portraits/nala.webp` with the legacy visual, both complete, 64x64 natural and 48x48 rendered, with
different SHA-256 of the bytes served (`nala-check.json#portrait`).

## Pending

- The art review on a desktop browser with a GPU (GRI-36 criterion 7 is still open): readability at
  1x, how the shot syncs with the arrow, and the idle↔walk transition. Every capture here comes from
  SwiftShader.
- The front-view shot aims at the camera: the bow is held level at the chest and the burst shows in
  front of her waist. The owner should judge it at 1x.

## How to reproduce

```sh
pnpm atlas:creatures --only nala --sheet /tmp/opencode/nala   # sheets and portrait sheets
pnpm atlas:creatures && pnpm atlas:creatures --check
docker run --rm --ipc=host -v "$PWD":/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <out>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-80/run-in-docker.sh
pnpm test
```
