# GRI-64: Ymir migrated to the rig atlas as a frost giant, with a new portrait

Branch `feat/gri-64-migrar-ymir-para-o-atlas-do-rig-2d-com-p`. The process is in
`docs/creature-rig.md` (section "Ymir, the frost giant") and the migration criteria in
`docs/evidence/gri-36/README.md`.

The raw data comes from two sources:

- `ymir-check.json`, written by `ymir-check.mjs` (`run-in-docker.sh`). The script is adapted from
  the GRI-38 and GRI-87 ones, which stay untouched;
- the Ymir row of `docs/evidence/gri-36/inventory.json`, written by `pnpm atlas:creatures`.

| Creature | Replaces | What it tests |
| --- | --- | --- |
| Ymir | `characters/ymir.png` (LPC layout, 832x3456) | A character replacing an LPC sheet with a deliberately new identity (frost giant). Melee tank whose Freezing Nova draws a ring from his position and grants a shield |

## Identity: a frost giant, not the legacy werewolf

The first version (plan v1) copied the werewolf of `ymir.png` (snout, pointed ears, spiky mane), as
the original acceptance criterion asked ("silhouette, palette and equipment of the current visual
recognizable"). After testing the preview, the user replaced that criterion: the feedback that
opened **plan v2** reads *"o ymir está bem esquisito, precisamos refazer sua identidade visual. Ele
deve ser, na verdade, um gigante de gelo"*, and plan v2 (approved on the workbench, see
`opex_mesa_list_plan_versions`: version 2, `aprovada: true`) redraws him as a frost giant. So the
identity **diverges on purpose** from the legacy sheet: the side-by-side preview shows two
different identities by design. The legacy sheet still gives the timing (LPC rows) and stays in
`public/` for the reversal, which brings the werewolf back exactly.

## Where the atlas goes

`characters/ymir.png` is the LPC sheet the reversal plays again, so the atlas is
`characters/ymir-rig.{png,json}`. The paths come from `rigAtlasPaths` in
`src/game/creature/visual/CreatureVisualMigration.ts` (the `main` implementation, integrated by
merge), shared by the exporter (`characterPaths("ymir", "lpc")`) and the game. The preview manifest
groups `ymir-rig.json` under `meta.creature`, so the comparison opens at `/preview/creature-ymir`.

## 1. Comparison in the preview (5 actions x 4 directions, pause, frame by frame)

- `/preview/creature-ymir` shows the legacy LPC sheet and the atlas side by side. The four legacy
  casting cells show "sem animação" (4 labels counted).
- `/preview/creature-pilotos` shows every rig atlas of the preview manifest (13 on this branch).
  The script derives the expected count from the creatures the view shows (20 animations each), so
  atlases added by the base later do not break it, and checks that Ymir appears once, with one
  animation per action and direction.

| View | Compared animations (legacy + atlas) | Attack sprites on their impact frame after "Ir ao impacto" |
| --- | --- | --- |
| ymir | 16 + 20 (no casting on LPC) | 16/16 |
| pilotos | 0 + 260 | 104/104 |

**Captures:** `preview-ymir-{1x,2x,stepped,impact}.webp` and
`preview-pilotos-{1x,2x,stepped,impact}.webp`.

**Artistic reading at game size (1x and 2x):**

| | Ymir |
| --- | --- |
| Identity | Hunched frost giant filling the frame: pale glacier-blue skin with deep-blue shading and ice cracks, faceted ice crystals on the shoulders and down the spine, a small head under a crown of icicles, cyan glowing eyes under a heavy brow, a long frost-white beard and hair, a dark fur loincloth with a leather belt and an ice buckle, ice bracers, short thick legs and enormous fists. No weapon. Contour `#142338` |
| Silhouette | `YMIR_RIG`: very wide and dropped shoulders, head sunk between them and pushed forward in profile, long arms, wide stance. The crown reaches near the top of the frame |
| Weight transfer | Giant's stride (`YMIR_WALK_STYLE`): shorter heavy steps, strong bounce, forward lean, little arm swing, flat soles. In the attacks the pelvis goes back on the wind-up and forward on the strike, with a stepping leg |
| Anticipation | Punch (thrust row): the fist cocks back with the shoulder for 2 ticks, then a lunge tick. Hammer (slash row): both fists rise together over the crown for 2 ticks, then drop |
| Impact | Punch: ice shatters on the fist, then a follow-through. Hammer: the fists slam down in front of him, ice spikes burst from the ground and ice shatters on the fists. Seen from behind (`up`), both effects sit above the crown and are drawn over the head |
| Casting | Freezing Nova channel: arms flexed out, chest up, a turning ring of frost, glowing fists (pose effects only; the gameplay ring stays in `Ymir.ts`). `Ymir.castAbility` plays this clip in his facing when the nova starts; the LPC sheet has no casting row, so with the legacy visual nothing is played, as before. If mana fills mid-attack, the clip waits for the attack to end (the hit lands once with both visuals) and is decided at the end of his next frame update, after a retarget's idle replaced the attack, playing only while he is alive and the wave still expands (`YmirRigAtlas.test.ts`, review rounds 2 and 3; the browser scenario casts from a clean state) |
| Feet | No pixel goes below the feet line (`PilotAtlases.test.ts`). The ground spikes are bound to the `root` bone: on the `torso` they followed the hunched slam and sank 5 px below the ground, which the test caught |

**Known limits of the art:**

- In the side view the beard and the hair take most of the head; the face reads by the cyan eye,
  the brow and the nose.
- The portrait needs a 44 px crop: at any smaller square his arms paint the bottom corners (see 5).

## 2. Fights with migrated and legacy creatures

The script runs on the Vite dev server inside `mcr.microsoft.com/playwright:v1.65.1-noble`. Ymir,
Dranho, Iago, Arthas and Fandral fight Skeleton x2, Zombie, Armored Skeleton (LPC) and Slime.

| Check | Result |
| --- | --- |
| Texture / initial frame | Ymir: his own key `ymir` on `idle_down_0` |
| Sprite size and origin | 64x64, origin 0.5, 0.75 for every unit |
| Arcade body | Ymir: exactly 64x64 @0,0 when created and in every frame of the fight (25 s of game time) |
| Depth | Ymir drawn at the depth of his grid row in 41/41 samples |
| Repeated units | 1 texture and 20 animation definitions for each migrated creature in the fight (Dranho, Iago, Zombie, Skeleton, Arthas, Ymir). Adding Ymir x2, Iago, Dranho, Skeleton and Zombie adds nothing |
| Ymir attacking1 / attacking2 (controlled, attack speed 1) | 1000 ms / 1000 ms. `landAttack` fires once each: on frame 5/8 at 500 ms and on frame 5/6 at 667 ms, the same frames as the LPC sheet |
| Freezing Nova (cast during a round) | Ymir channels while the ring grows; all 13 ring draws are centered on him and drawn above him. It freezes the enemies it reaches (zombie at 89 px, skeletons and armored skeleton at 112 and 165 px), not the slime out of reach. At the end the shield FX appears on his position, once; one shield grant; he is free again. He plays `ymir-casting-<facing>` from the cast and no other animation while the wave expands. 0 textures and 0 animation definitions added |

`battle-ymir.webp` is taken while the scene is still in `fighting`.

## 3. Memory, frames, download and load time

| Creature | Legacy page (RGBA) | Atlas page (RGBA) | Ratio | Legacy download | Atlas download (PNG + JSON) | Frames played (atlas) | Unique frames | Load time, median of 7 (legacy -> atlas) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ymir | 832x3456 = 11,232 KiB | 734x361 = 1,035 KiB | 0.092 | 169,690 B | 312,159 B (PNG 264,533) | 136 | 112 | 1,096 ms -> 1,178 ms |

- **Memory:** texture memory drops by 90.8% (11.2 MiB to 1.0 MiB).
- **Download:** 312 KB, slightly above the ~300 KB guide of the migration criteria and below
  Megumin (317 KB). The giant fills most of the 64x64 frame in every pose, so each trimmed frame
  keeps more pixels than a slimmer creature's. Recorded here instead of shrinking the silhouette,
  which is what makes him read as a giant.
- **Load time:** measured as in GRI-38 on a loaded machine; only the comparison in the same run is
  meaningful (samples in `ymir-check.json` → `load`).

### Cost in battle

The fixed fight (6 Ymirs against 3 skeletons, damage disabled) runs once with the atlas and once
with the legacy sheet, switched through the debug menu, 240 s per scenario.

| Scenario | Measured frames (one contiguous segment) | Step + render CPU median / p95 | Frame interval median / p95 |
| --- | --- | --- | --- |
| Ymir x6, atlas | 203 | 4.4 / 61.4 ms | 1116 / 1999 ms |
| Ymir x6, legacy | 197 | 5.1 / 67.5 ms | 1200 / 2224 ms |

Environment: headless Chromium 159 with WebGL on SwiftShader (software), AMD EPYC 9355P, 8 CPUs,
on a machine shared with other runs. Criterion 7 of GRI-36 stays **open**: measure the cost on a
desktop browser with a GPU.

## 4. Returning to the old visual without touching saves

The debug menu switch lists `ymir (LPC)`. The script switches Ymir alone to his legacy sheet and
back: floor, gold, lives, team ids and levels and every run key stay identical; only Ymir's texture
changes (734x361 → 832x3456 → 734x361); the other migrated creatures keep their atlas. Captures:
`reversal-legacy.webp` and `reversal-atlas.webp`.

**Reverting for good:** remove `{ name: "ymir", ... }` from `RIG_ATLAS_MIGRATIONS`. The registry
uses `rigAtlasVisualOrDefault("ymir")`, which falls back to the default LPC sheet
(`YmirMigrationRemoval.test.ts`). `characters/ymir.png` and `portraits/ymir.webp` never left
`public/`.

## 5. Portrait exported from the rig

```sh
pnpm atlas:creatures                                 # writes portraits/ymir-rig.webp with the atlas
pnpm atlas:creatures --check                         # "committed creature atlases and portraits match the generator"
pnpm atlas:creatures --sheet /tmp/opencode/ymir      # ymir-portrait-4x.png and ymir-portrait-sizes.png
```

| Character | Pose (view) | Crop (frame pixels) | Source of the crop |
| --- | --- | --- | --- |
| Ymir | `idle_0` (front) | 44 px at 10,7 | `YMIR_SKIN.portrait.crop`. The default crop (head to chest) and every square up to 42 px paint both bottom corners with his arms or fists, which the exporter refuses; 44 px is the smallest square with transparent corners: crown, face, beard, shoulder crystals, chest and fists |

`portraits/ymir-rig.webp`: 64x64 lossless WebP (4,762 B), transparent background and corners, the
atlas contour. The legacy `portraits/ymir.webp` (34x34) stays for the reversal.
`ymir-portrait-sizes.png` compares legacy and rig portraits at 64, 48, 35, 30 and 20 px and in the
round 48 px avatar: crown, white beard and cyan eyes stay readable down to 20 px.

In the game (`atlas-traits.webp`, `atlas-hud.webp`, `atlas-history.webp`): `portraits/ymir-rig.webp`
with the atlas; `portraits/ymir.webp` with the legacy visual (`legacy-*.webp`); the rig portrait
again after switching back (`restored-traits.webp`).

## How to reproduce

```sh
pnpm atlas:creatures --check
pnpm test
docker run --rm --ipc=host -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <out>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-64/run-in-docker.sh
# GF_ONLY=preview|load|battle|cost|portraits runs a subset; GF_COST_SECONDS sets the cost window (-e on docker run)
```

`ymir-check.json` merges four runs of the same script (`runs` in the JSON). A full run was killed by
the host (SIGKILL) during the portraits section, so the sections ran in parts: preview, load,
battle, cost and reversal; then portraits; then battle again, after limiting the shared-resource
check to the migrated creatures in the fight (the others build no animation until one is created);
then, after review round 1, preview and battle again (the casting clip during the nova, the pilots
count derived from the creatures shown). Load, cost and reversal come from the first run, portraits
from the second, preview and battle from the fourth. No problems remain.
