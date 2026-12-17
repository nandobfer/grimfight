# GRI-71: Ragnaros migrated to the rig atlas, with a new portrait

Branch `feat/gri-71-migrar-ragnaros-para-o-atlas-do-rig-2d-c`. The process is in
`docs/creature-rig.md` and the migration criteria in `docs/evidence/gri-36/README.md`.

The raw data comes from:

- `ragnaros-check.json`, written by `ragnaros-check.mjs` (`run-in-docker.sh`, Playwright 1.65.1,
  headless Chromium on SwiftShader, Vite dev server of this branch). It holds the preview, load,
  attack, mixed fight, Lava Retaliation, history portrait and reversal checks. The script is adapted
  from the GRI-63 one (Rukia), which stays untouched;
- the ragnaros rows of `docs/evidence/gri-36/inventory.json` and `load-times.json`, written by
  `pnpm atlas:creatures` (the load times come from `ragnaros-check.json#loadRows`);
- `contact-sheet-2x.webp`, `legacy-vs-atlas-2x.webp`, `portrait-rig-4x.webp` and
  `portrait-sizes.webp`, from `pnpm atlas:creatures --only ragnaros --sheet <dir>`.

| Creature | Replaces | What it tests |
| --- | --- | --- |
| Ragnaros | `characters/ragnaros.svg` (SVG layout, 576x1280) and `portraits/ragnaros.webp` | The first creature **without legs**: a lava colossus whose lower body is a column of lava. Front-liner with locked mana; Lava Retaliation erupts in a cone at whoever damages him |

## Decisions

- **Attack choice (owner, planning):** Ragnaros alternates `attacking1` and `attacking2` per unit
  (`AttackVariant`) with the atlas **and** with `ragnaros.svg`. The base choice drew the variant
  from `Phaser.Math.RND`, which also rolls the loot. Switching the visual never shifts the run's
  draws. Compared with the code before this change, one draw per attack is no longer consumed, so
  a run's loot sequence differs from older builds (not between the two visuals).
- **Identity:** kept from `ragnaros.svg`. The torso, head, horns, shoulder flames and the three lava
  flows are the legacy shapes, scaled into the frame by `transform` (`assets-src/creatures/ragnaros/parts/`).
  That covers the angular basalt head with a crown of flame horns and yellow eyes, the basalt torso
  cracked with lava around a magma core, the magma fists and the lava hammer Sulfuras.
- **Fitting the frame:** the legacy art did not fit 64x64. The horns touch row 0, the hammer is cut
  by the right edge in the idle frames, and the lava column goes down to row ~61, below the feet
  line. The rig scales the figure (horns from row ~5, column base on the feet line) and the hammer
  (about 23 px wide instead of 46). There is no `drawMargins`: every action stays in the logical
  frame.
- **Legs:** none. The leg bones stay in the skeleton (feet pivot, origin and Arcade body are the
  shared ones) but carry no part. The column hangs from the pelvis in three flows (`tailA/B/C`, one
  per pose, as the legacy rows alternate `lava-tail-a/b/c`). The lava pool under it is a translucent
  `shadow` part.
- **Hammer hand:** the `R` hand. That puts it on screen right in the front and back views, as in the
  legacy sheet. In the side view the far hand holds it in front of the body.
- **Feet pivot:** (32, 56), the shared pivot. `ragnaros.svg` draws its shadow one row lower (cy 57)
  than the standard SVG creatures. `PilotAtlases.test.ts` now accepts the legacy shadow center within
  the ground tolerance (1 px) of the pivot instead of the exact row.
- **Registration:** `rigAtlasVisualOrDefault("ragnaros") ?? SvgSpritesheetCreatureVisualDefinition.character("ragnaros")`,
  so removing the `RIG_ATLAS_MIGRATIONS` entry is the whole reversal (`RagnarosMigrationRemoval.test.ts`).

### Clip contract (frames of ragnaros.svg kept tick by tick)

| Clip | Legacy frames | Atlas ticks | Impact (1-based) | Distinct poses |
| --- | --- | --- | --- | --- |
| idle | 2 | 2 | - | 2 |
| walking | 9 | 9 | - | 4 new + the 2 idle poses (stride, rest, stride, rest, the strides lifted 1 px) |
| attacking1 | 8 | 8 | 5 (legacy 5) | ready, wind-up, raise x2, slam (impact), follow-through, recover, settle |
| attacking2 | 6 | 6 | 4 (legacy 4) | coil, draw x2, sweep (impact), follow-through, recover |
| casting | 7 | 7 | - | eruption a, b, c, c (body 1 px up), b, a, idle |

Each attack has at least two ticks of anticipation before the impact and a follow-through after it.
The kit (hammer, head with horns, shoulder flames, torso, both fists) is drawn in every frame of
every clip, and exactly one lava flow (`RagnarosRig.test.ts`).

## 1. Comparison in the preview (5 actions x 4 directions, pause, frame by frame)

`preview-ragnaros-1x.webp`, `preview-ragnaros-2x.webp`, `preview-ragnaros-impact.webp`,
`preview-pilotos-{1x,2x,impact}.webp`, plus `legacy-vs-atlas-2x.webp` (whole sheets) and
`contact-sheet-2x.webp`.

| View | Compared animations (legacy + atlas) | Attack sprites on their impact frame after "Ir ao impacto" |
| --- | --- | --- |
| ragnaros | 20 + 20 | 16/16 (legacy 5/8 and 4/6, atlas 5/8 and 4/6) |
| pilotos | 0 + 440 (Ragnaros: 20) | captured after "Ir ao impacto" (`preview-pilotos-impact.webp`) |

"Alinhar no início" pauses every sprite on frame 1, and "Próximo quadro" moves them.

## 2. Fights with migrated and legacy creatures

`battle-ragnaros.webp`: two Ragnaros next to Iago (atlas) and Fandral (legacy), against a zombie,
a skeleton (atlases) and a slime (legacy).

- A second Ragnaros adds no texture and no animation (1 texture, 20 animations).
- Created on `idle_down_0`, the 64x64 body at no offset from the sprite and the origin (0.5, 0.75)
  in every step of the fight. Depth and geometry do not change during an attack.
- Isolated attacks: `attacking1` lands once on frame 5 and `attacking2` once on frame 4, each in
  1 s / attack speed.
- Mixed fight through the normal round flow (AI targeting): both attacks complete, each landing
  once on its configured impact.
- **Lava Retaliation:** two eruptions in the fight, each emitting `cast` at the attacker (a
  skeleton). The script records every frame the cone tween draws, from the points
  handed to the graphic. Each cone graphic is tied to the eruption that created it, so a frame
  still drawn by an earlier cone never counts for a later one (review round 2). The first eruption
  drew 15 frames of its own (progress 0.02 to 0.46 when the fight check stopped), the second 3
  (from 0.03). No frame came from a graphic outside these eruptions. In every frame the first point (the origin) is at (0, -14) from the sprite
  position, on the chest. The outline points toward the attacker (0° off, the check allows 15°). The
  cone is drawn over the sprite (`depth + 9`). The class FX are unchanged; with the atlas the
  chest's magma core is at that point. `RagnarosRigAtlas.test.ts` checks the same thing in the
  test arena, with a diagonal attacker and the tween frames driven by hand: a cone drawn from
  another point or turned away from the attacker makes it fail (checked by mutation).
- **Impact splash facing away (up, review round 1):** the splash is drawn last in the back view
  and placed past the silhouette. For `attacking1` it sits above, beyond the head, where the hammer
  lands. For `attacking2` it sits on the left, where the sweep ends. It no longer hides behind the
  body on the impact and follow-through frames (`preview-ragnaros-impact.webp`, `attacking1 up`
  and `attacking2 up`).

## 3. Memory, frames, download and load time

| | ragnaros.svg | Atlas |
| --- | --- | --- |
| Texture (RGBA) | 576x1280 = 2,880 KiB | 644x336 = 845 KiB (0.29x) |
| Frames | 128 played | 128 played, 120 named, 76 unique |
| Download | 48 KB (SVG) | 305 KB (PNG 257 KB + JSON 49 KB) |
| Load (median of 7, probe scene) | 1,280 ms | 781 ms |

The load time is measured on a software renderer against the dev server, so only the comparison
between the two visuals is meaningful. The download is larger than the SVG's,
but the texture memory is much smaller: the SVG is rasterized at full size. To stay near the
budget, the walk and the channel follow the legacy rows with few distinct poses, as the SVG does.

**Justification for the ~300 KB budget:** the download is 5 KB over (305 KB). The visible back-view
splash added in review round 1 changed the packed page (1265x171 before, 644x336 now; same 76
unique frames, 845 KiB of texture memory). The PNG grew from 224 KB to 257 KB. The overshoot is
under 2% and the texture memory did not change.

## 4. Returning to the old visual and portrait without touching saves

`reversal-atlas.webp`, `reversal-legacy.webp`. The debug menu switch "ragnaros (SVG)" reloads with
`ragnaros.svg` (texture 576x1280), and the run continues: same team DTOs, floor, gold, lives, bench and
store. Switching back restores the atlas (644x336) and clears the choice. Removing the entry from
`RIG_ATLAS_MIGRATIONS` reverts for good with no other edit, and every other migrated character
keeps its atlas (`RagnarosMigrationRemoval.test.ts`).

## 5. Portrait: old × new at the UI sizes

`portrait-rig-4x.webp`, `portrait-sizes.webp` (old above, new below at 64, 48, 35, 30 and 20 px
and in the round 48 px avatar), `history-atlas.webp` and `history-legacy.webp` (record history,
`portraits/ragnaros-rig.webp` with the atlas, `portraits/ragnaros.webp` with the legacy visual).

The default crop put the fists of his broad shoulders in the bottom corners, which the round
avatar cuts. The skin therefore sets a portrait pose (`skin.portrait.pose = "portrait"`) with both
arms drawn in and Sulfuras tilted away from the face. The pose uses the same parts and palette as
the atlas. The crop is the computed one (34 px at 15, 6).

## Pending

- The art review on a desktop browser with a GPU (GRI-36 criterion 7 is still open). This covers
  readability at 1x, how the strike syncs with the impact, and the idle↔walk transition. Every
  capture here comes from SwiftShader.
- The atlas figure is smaller than the legacy one, because the legacy art overflowed its frame.
  The owner should judge whether the colossus still reads as heavy enough at 1x next to the others.

## How to reproduce

```sh
pnpm atlas:creatures --only ragnaros --sheet /tmp/opencode/ragnaros   # sheets and portrait sheets
pnpm atlas:creatures && pnpm atlas:creatures --check
docker run --rm --ipc=host -v "$PWD":/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <out>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-71/run-in-docker.sh
pnpm test
```
