# GRI-74: Melisandre migrated to the rig atlas, with a new portrait

Branch `feat/gri-74-migrar-melisandre-para-o-atlas-do-rig-2d`. The process is in
`docs/creature-rig.md` and the migration criteria in `docs/evidence/gri-36/README.md`.

The raw data comes from three sources:

- `melisandre-check.json`, written by `melisandre-check.mjs` (`run-in-docker.sh`), from three runs, one
  per section (`GF_ONLY=preview`, `GF_ONLY=load`, `GF_ONLY=battle`; their times are under `runs`). The
  script is adapted from the GRI-73 one, which stays untouched;
- `melisandre-check-cost.json`, from a dedicated run of the cost and reversal section
  (`GF_ONLY=cost GF_COST_SECONDS=100`);
- the melisandre row of `docs/evidence/gri-36/inventory.json`, written by `pnpm atlas:creatures` (its
  `loadTime` comes from `docs/evidence/gri-36/load-times.json`).

| Creature | Replaces | What it tests |
| --- | --- | --- |
| Melisandre | `characters/melisandre.svg` (standard SVG layout, 576x1280) and `portraits/melisandre.webp` | A character replacing a standard SVG sheet (atlas written as `characters/melisandre.{png,json}`, next to the SVG), reverted for good by her `RIG_ATLAS_MIGRATIONS` entry alone. Ranged fire support: a `Fireball` on every attack and Fire Empowerment (attack speed and bonus fire damage, with a fire aura, on the allies with the lowest health) |

## Owner decisions (plan v1)

- **D1, registration:** `rigAtlasVisualOrSvg("melisandre")`, the shared registry form for a character that
  replaced an SVG sheet (Rokmora, Yue, Jacrost, Ragnaros), instead of the `migratedCreatureVisual` the task
  named. With the entry it is the same (atlas, or the SVG when the debug menu chose it); without it the
  SVG comes back and the registry keeps loading, where `migratedCreatureVisual` would throw and stop the
  whole catalog.
- **D2, attack choice:** `Melisandre.getAttackingAnimation` alternates `attacking1`/`attacking2` per unit
  (`attackVariantAt`), with either visual, without drawing from the gameplay RNG. `Character` and
  `Creature` are untouched. Compared with the previous version, a run with Melisandre draws one random
  number less per attack; saves do not store the generator, so nothing to migrate.
- **D3, poses:** the generic humanoid clips (SVG timing) with her fire layered on them and a walk style of
  her own (short gliding stride, hip sway).
- **D4, casting:** Fire Empowerment is instant (`castAbility` sets and clears `casting` in the same call)
  and never played the casting loop, with the SVG either; that stays. The atlas casting clip serves the
  preview.

## Identity and timing

Kit taken from `melisandre.svg` and kept in every clip and view (the legacy sheet has no weapon and no
gear that comes and goes between clips): black cloak open over a long red dress (deep neckline in
front, slit over the near leg in profile), high red collar with the ruby at the throat, red sleeves over
bare forearms, long dark hair parted in the middle (covering the head and falling down the back from
behind), pale skin, dark eyes and red lips, small dark shoes under the hem. Fire of the legacy rows: the
casting shadow under every attack and the channel (warmed red here), the fireball gathered and thrown in
the first attack (with a streak toward the target on the impact frame: down in front, up from behind,
ahead in profile) and the faint flame it leaves; the ruby flare with the arms opened wide in the second
attack, where flames leave her palms on the impact; a fireball growing and burning down over her raised
hands in the channel, with a turning halo of flames.

**Ground row:** the shadow of `melisandre.svg` sits at (32, 56), the standard row, so the rig is the
plain humanoid rig on `HUMANOID_FEET`. The dress hem and the cloak end above the feet line in every frame
(`PilotAtlases.test.ts`); the shoes peek under the hem, so the walk keeps `plantFeet`.

**Portrait crop:** the cloak flares toward the bottom corners of the default crop, so the skin sets a
wider 36 px square at 14,10 (`skin.portrait.crop`), as Jacrost does.

| Clip | Legacy frames (SVG) | Atlas frames (ticks) | Impact (1-based) legacy → atlas |
| --- | --- | --- | --- |
| idle | 2 | 4 (2 poses x 2), same loop | — |
| walking | 9 | 9 | — |
| attacking1 | 8 | 8 | 5 → 5 |
| attacking2 | 6 | 6 | 4 → 4 |
| casting | 7 | 7 | — |

Anticipation and follow-through: `attacking1` has ready, wind-up (2 ticks) and charge before the throw,
then the throw held one more tick without the streak, the follow with the lingering flame and the
recover; `attacking2` has ready, gather and the wide-open prep (ruby lit, palms catching fire) before the
release (held 2 ticks), then recover. Nothing goes below the feet line (`PilotAtlases.test.ts`, every
frame).

## 1. Comparison in the preview (5 actions x 4 directions, pause, frame by frame)

- `/preview/creature-melisandre` shows the SVG and the atlas side by side in the five actions and four
  directions: 20 + 20 animations, all frames present; stepping moved the paused animations
  (3/8 → 8/8); realign put every sprite on frame 1; "Ir ao impacto" put 16/16 attack sprites on their
  impact frame.
- `/preview/creature-pilotos` shows the 32 atlases of the preview manifest (640 animations, 256/256
  attack sprites on their impact frame), Melisandre among them.
- The expected sources come from the preview's own manifest (`findPreviewAsset` + `compareSources`,
  imported from the running preview): every source shows the five actions in the four directions once
  each, the view shows exactly those sources, and `preview-compare-legacy-melisandre` and
  `preview-compare-atlas-melisandre` (and the atlas among the pilots) are among them by name.

Captures: `preview-melisandre-{1x,2x,4x}.webp`, `preview-melisandre-stepped.webp`,
`preview-melisandre-impact.webp` and `preview-pilotos-{1x,2x,impact}.webp`. Headless SwiftShader draws
only part of the wide pilots canvas, so the pilots view is proven by the per-source checks above.
`contact-sheet-1x.webp` holds every pose of the atlas at 1x.

## 2. Fights with migrated and legacy creatures

Vite dev server inside `mcr.microsoft.com/playwright:v1.65.1-noble`; creatures built through the game
registries: Melisandre x2, Dranho, Iago, Arthas (LPC) and Fandral (LPC) against Skeleton x2, Zombie,
Armored Skeleton (LPC) and Slime (procedural), stepped with `Game.headlessStep`.

| Check | Result |
| --- | --- |
| Texture / initial frame | Melisandre: her own key `melisandre` on `idle_down_0`, page 680x376 |
| Sprite size and origin | 64x64, origin 0.5, 0.75 for every unit |
| Arcade body | 64x64 @0,0 when created and in every frame of the fight |
| Depth | drawn at the depth of her grid row in 50/50 samples |
| Repeated units | 1 texture and 20 animation definitions per migrated creature; adding Melisandre, Iago, Dranho, Skeleton and Zombie adds nothing |
| Errors | no missing-frame, texture or HTTP error |

**Attacks and Fire Empowerment in a real round** (`melisandre-check.json` → `battle.attacks`): one atlas
Melisandre and a wounded Iago against a skeleton and a zombie with a large health pool. Nothing on
Melisandre is replaced; the script only watches.

| Attack | Animation | Landed (state, frame/impact) | Fireball leaves from | Melisandre at | Hit |
| --- | --- | --- | --- | --- | --- |
| 1 | attacking1 | fighting, 5/5 | 383, 531 | 383, 531 | fire, −17 |
| 2 | attacking2 | fighting, 4/4 | 383, 531 | 383, 531 | fire, −11 |
| 3 | attacking1 | fighting, 5/5 | 383, 531 | 383, 531 | fire, −19 |
| 4 | attacking2 | fighting, 4/4 | 383, 531 | 383, 531 | fire, −9 |

Fire Empowerment (`battle.attacks.casts`, `battle.attacks.auraDepths`):

| Check | Result |
| --- | --- |
| Cast | in `fighting`, step 234, from Melisandre's position; she is not left casting after the instant cast |
| Allies | Melisandre and Iago (the most wounded) empowered, each with its attack speed raised |
| Fire auras | two built by the cast, one per newly empowered ally; every sample draws each aura right above its ally (ally depth + 2), so it follows the ally as it moves |

The class plays no casting loop for this instant cast (it never did with the SVG either); the atlas
casting clip serves the preview.

Capture: `battle-melisandre.webp`, taken while the round is in `fighting`, with the two atlas Melisandres
next to Dranho, Iago, the atlas skeletons and zombie, and the LPC Arthas, Fandral and Armored Skeleton.

## 3. Memory, frames, download and load time

| Creature | Legacy page (RGBA) | Atlas page (RGBA) | Ratio | Legacy download | Atlas download (PNG + JSON) | Frames (legacy / atlas played) | Unique frames | Load time, median of 7 (legacy → atlas) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Melisandre | 576x1280 = 2,880 KiB | 680x376 = 999 KiB | 0.347 | 50,120 B | 261,437 B (PNG 212,392) | 128 / 136 | 120 | 226 ms → 229 ms |

- **Memory:** texture memory drops by 65% (the SVG is rasterized at the full 576x1280 page).
- **Download:** it grows by about 211 KB (the SVG is vector text); the atlas stays under the ~300 KB
  budget of the migration criteria.
- **Frames:** the SVG plays 128 frames (2 + 9 + 8 + 6 + 7 in 4 directions); the atlas plays 136 (idle
  holds 2 poses for 2 ticks each, at the same loop length) from 120 unique rectangles.
- **Load time:** measured as in GRI-36, through the game's own definition in a probe scene with
  cache-busting URLs. The samples are noisy on this machine (legacy 128 to 310 ms, atlas 210 to 403 ms);
  the medians are about the same. The atlas makes two requests (PNG and JSON), the SVG one, which the
  browser rasterizes.

### Cost in battle

6 Melisandres against Skeleton x3, 100 s per scenario, damage disabled, fireballs not fired (projectiles
cost the same with both visuals); only consecutive frames in `fighting` with the whole roster alive
count.

| Scenario | Measured frames (one contiguous segment) | Step + render CPU median / p95 | Frame interval median / p95 |
| --- | --- | --- | --- |
| Melisandre x6, atlas | 551 | 1.3 / 4.7 ms | 184 / 225 ms |
| Melisandre x6, legacy | 365 | 1.5 / 11.6 ms | 269 / 402 ms |

Environment: headless Chromium 159 with WebGL on SwiftShader (software), AMD EPYC 9355P, 8 CPUs,
viewport 1600x1000. The frame interval reflects software rasterization, not the creatures. In this run
the atlas is cheaper on every metric, but earlier migrations measured on SwiftShader swung both ways, so
this is not conclusive. Criterion 7 of GRI-36 stays **open**: measure the cost on a desktop browser with
a GPU.

## 4. Returning to the old visual and portrait without touching saves

The debug menu switch "visual anterior (pilotos do rig)" now lists `melisandre (SVG)`. The script
switches Melisandre alone to her legacy visual, then back (`melisandre-check-cost.json` → `reversal`):

| Step | Floor / gold / lives | Team | Textures (dranho, iago, zombie, skeleton, melisandre) | Melisandre portrait | Run keys |
| --- | --- | --- | --- | --- | --- |
| Before the switch | 1 / 1 / 10 | melisandre, iago, dranho | 1004x230, 842x273, 830x241, 1229x152, 680x376 | `portraits/melisandre-rig.webp` | — |
| Legacy Melisandre (after reload) | 1 / 1 / 10 | same ids and levels | same, Melisandre **576x1280** | `portraits/melisandre.webp` | identical |
| Back to atlas (after reload) | 1 / 1 / 10 | same | same as before | `portraits/melisandre-rig.webp` | identical; legacy key removed |

Only Melisandre changes visual; the other migrated creatures keep their atlas. Captures:
`reversal-legacy.webp` and `reversal-atlas.webp`.

**Reverting for good:** remove `{ name: "melisandre", ... }` from `RIG_ATLAS_MIGRATIONS`, and nothing
else (D1). `MelisandreMigrationRemoval.test.ts` loads the registry with the entry removed: Melisandre is
on her SVG with its rows and impact frames, her portrait is `portraits/melisandre.webp`, and the other
migrated characters keep their atlas. `characters/melisandre.svg` and `portraits/melisandre.webp` never
left `public/`.

## 5. Portrait: old × new at the UI sizes

Exported from the same rig (`pnpm atlas:creatures`, GRI-87): the first `idle` pose (`idle_0`), `front`
view, 36 px crop at 14,10, 1 px contour, transparent background, lossless WebP at
`portraits/melisandre-rig.webp`. `--check` compares its pixels with the generator.

- `portrait-sizes.webp`: old portrait (top row) and new portrait (bottom row) at 64, 48, 35, 30 and
  20 px over the avatar background, plus the round 48 px avatar of the record history.
- `portrait-rig-4x.webp`: the portrait at 4x (nearest) over a checkerboard.

**Reading:** the new portrait keeps the identity of the atlas: the long dark hair parted in the middle
framing a pale face with dark eyes and red lips, the red collar with the ruby and the deep neckline of
the red dress, the red sleeves and the black cloak behind the shoulders. The face stays centered and
readable down to 20 px, and the round avatar keeps the hair and the face whole.

## Tests

- `__tests__/game-creatures/MelisandreRigAtlas.test.ts`: paths and registration; `meta.creature`,
  `meta.legacy` and 64x64 source frames in every action and direction; frame counts and impact frames
  equal to `SvgSpritesheetLayout` (derived from the layout, no literals) and loops within one tick; the
  animations the game creates match the atlas; repeated units add nothing; attacks alternate per unit
  without calling the gameplay RNG, with the same sequence (and no draw) on either visual (mutation:
  going back to `super.getAttackingAnimation()` turns three cases red); each attack lands once on its
  impact frame with the `Fireball` leaving from her position; the kit slots are body parts drawn in every
  view and no pose of any clip hides them; the fireball streak is on the impact tick of `attacking1`
  only, after at least two ticks of anticipation; the ruby flare and the palm flames are on at the impact
  of `attacking2`; the portrait follows the visual; the legacy SVG plays its own rows and impact frames;
  a saved Melisandre comes back identical with either visual.
- `__tests__/game-creatures/MelisandreMigrationRemoval.test.ts`: reverting for good (section 4). The
  entry is taken out of the real `RIG_ATLAS_MIGRATIONS`, so the real `characterPortraitPath` (the one
  `CharacterAvatar` calls), `rigAtlasMigration` and `creatureVisualChoice` run unchanged. Mutation:
  making `characterPortraitPath` ask `creatureVisualChoice` before checking the migration turns the
  portrait case red.
- `PilotAtlases.test.ts` and `RigLoadTimes.test.ts` cover the committed PNG + JSON and the load time row.

## Pending

- Criterion 7 of GRI-36: the cost (and the load time) on a desktop browser with a GPU. Everything
  here ran on SwiftShader.
- The visual check of the preview, the fight and the avatars by the owner in the running preview
  (the captures above come from headless Chromium).

## How to reproduce

```sh
pnpm atlas:creatures --check
pnpm atlas:creatures --only melisandre --sheet /tmp/opencode/melisandre   # contact and portrait sheets
pnpm test

# One run per section, each in its own new directory under a directory created for this collection
# only (`mktemp -d`). `set -e` stops at the first failing command, before anything is joined or copied.
set -e
RUN=$(mktemp -d /tmp/opencode/gri74-evidence-XXXXXX)
run_section() {  # run_section <section> [extra docker args...]
  section=$1; shift
  mkdir "$RUN/$section" || return 1
  docker run --rm --ipc=host -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw \
    -v "$RUN/$section":/out -e GF_ONLY=$section "$@" \
    mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-74/run-in-docker.sh || return 1
}
run_section preview
run_section load
run_section battle
run_section cost -e GF_COST_SECONDS=100

# Published files: the three first runs joined into melisandre-check.json, the cost run as is.
node docs/evidence/gri-74/merge-sections.mjs "$RUN/preview" "$RUN/load" "$RUN/battle"
cp "$RUN/cost/melisandre-check.json" docs/evidence/gri-74/melisandre-check-cost.json
```

After a new load run, copy its medians, time and atlas hashes (`load` → `files`) into the melisandre
row of `docs/evidence/gri-36/load-times.json` and run `pnpm atlas:creatures`, which copies them into
the inventory (`RigLoadTimes.test.ts` checks that both match the committed atlas).
