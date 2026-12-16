# GRI-35: Dranho from the 2D rig (PNG + JSON atlas)

Branch `feat/gri-35-produzir-um-rig-2d-reutilizavel-e-export`. The process is documented in
`docs/creature-rig.md`.

Owner decisions (15/12/2026):

- **D1:** atlas at 1x, 64x64 frames, rendered with 4x supersampling.
- **D2:** the game loads the atlas for Dranho; `dranho.svg` stays in `public/` only for the
  `/preview` comparison.
- **D3:** keep Dranho's identity (purple robe and hood, gold runes, arcane glow on the hands).

## 1. Generated from the sources and loaded without manual changes

- `pnpm atlas:creatures` writes `public/assets/spritesheets/characters/dranho.{png,json}` and
  `inventory.json`. `pnpm atlas:creatures --check` regenerates the atlas in memory and matches
  the committed files ("committed creature atlases match the generator").
- The exporter fails on any of these problems:
  - clips whose timing differs from the current SVG (attack impact fraction, loop length);
  - a pose that moves the ground contact off the feet pivot;
  - visible art outside the 64x64 frame. The posed bounds of every visible part are checked
    with no distance limit, so a part moved any distance out of the frame is reported by name
    instead of silently lost. A box that only crosses the edge is confirmed on the part's own
    posed raster, so a rotated part that fits is not rejected. The raster, drawn with a one-frame margin, also catches stray
    pixels and contour;
  - a visible pixel touching the 64x64 frame border;
  - invalid packing.
- `__tests__/creature-visual/DranhoAtlas.test.ts` checks the committed atlas:
  - the 5 actions × 4 directions, with every referenced frame present;
  - `idle_down_0` listed first;
  - a 64x64 `sourceSize` with the trim inside it and away from the border;
  - no overlaps in the page;
  - RGBA, transparent outside the frame rectangles;
  - `meta.feet` equal to the shadow center of `dranho.svg`, and `meta.origin` equal to the origin
    `Creature` sets;
  - the same ground row in every idle, attack and channel frame (no origin jumps);
  - impact metadata and loop lengths equal to the current visual;
  - loading through `JsonAtlasCreatureVisualDefinition` (animations, frame rates, impact frames).

## 2. Side by side in /preview

`/preview/creature-dranho` shows the current SVG and the new atlas next to each other in each
cell, for idle, walking, attacking1, attacking2 and casting in up, left, down and right.

- **Controls:**
  - 1x zoom (real scale: one canvas pixel per CSS pixel), 2x and 4x (nearest);
  - play/pause and previous/next frame, chosen explicitly by circular index (back from the
    first frame goes to the last);
  - "Alinhar no início" puts every pair on frame 1, and "Ir ao impacto" puts both sides on
    their impact frame. Attacks preview at attack speed 1 (frames per second = frame count, as
    in the game) and loops keep their own rate, so each pair stays in the same phase while
    playing;
  - guides: origin cross, feet line, 64x64 frame and trim rectangle;
  - a frame counter per sprite, flagged "impacto" on the impact frame.
- **Captures:**
  - `preview-compare-1x.webp`, `preview-compare-2x.webp` and `preview-compare-4x.webp`;
  - `preview-compare-stepped.webp`: paused, after stepping frame by frame;
  - `preview-compare-impact.webp`: both sides of every attack on their impact frame.
- `battle-check.mjs` checks the 20 + 20 compared animations (all frames present in their
  textures). It also checks, in Phaser, that stepping advances the paused animations
  (`battle-after.json` → `preview.stepped`) and the pair navigation (`preview.navigation`):
  - after realigning, both sides of attacking1, attacking2 and walking are on 1;
  - going back from 1 wraps to the last frame on both sides (8/8, 6/6, 9/9);
  - "Ir ao impacto" shows attacking1 on 5/5 and attacking2 on 4/4.

## 3. Battle: movement, attacks and channel

`battle-check.mjs` runs on the Vite dev server inside `mcr.microsoft.com/playwright:v1.65.1-noble`
(`run-in-docker.sh`):

- **before:** `main` at `c3f0ad3`, SVG visual;
- **after:** this branch.

In each run, Dranho is spawned from the debug menu, starts at the bottom edge and the fight is
advanced with `Game.headlessStep`.

| | Before (SVG) | After (atlas) |
| --- | --- | --- |
| Texture / initial frame | `dranho` 576x1280 spritesheet, frame index | `dranho` 1004x230 atlas, `idle_down_0` |
| Sprite size / origin | 64x64 / 0.5, 0.75 | 64x64 / 0.5, 0.75 |
| Arcade body (whole fight) | 64x64, offset 0,0 | 64x64, offset 0,0 |
| idle loop | 2 frames @ 3 fps = 667 ms | 4 frames @ 6 fps (2 poses held 2 ticks) = 667 ms |
| walking loop | 9 @ 10 fps = 900 ms | 9 @ 10 fps = 900 ms |
| casting loop (channel plays at 8 fps) | 7 @ 8 fps = 875 ms | 7 @ 8 fps = 875 ms |
| attacking1 impact | frame 5 of 8 → 0.5 of the attack | frame 5 of 8 → 0.5 |
| attacking2 impact | frame 4 of 6 → 0.5 of the attack | frame 4 of 6 → 0.5 |
| Played in combat | `dranho-walking-up`, `dranho-casting-up` | `dranho-walking-up`, `dranho-casting-up` |
| Channel damage ticks | 4 | 4 |
| Controlled attacking1 (attack speed 0.45) | 2233 ms; landAttack once, on frame 5/8 at 1117 ms (0.5) | 2233 ms; landAttack once, on frame 5/8 at 1117 ms (0.5) |
| Controlled attacking2 (attack speed 0.45) | 2233 ms; landAttack once, on frame 4/6 at 1117 ms (0.5) | 2233 ms; landAttack once, on frame 4/6 at 1117 ms (0.5) |

The attack animation duration is `frames / (frames × attack speed)`: it does not depend on the
frame count, so the attack cadence is unchanged and the impact lands at the same fraction.

Dranho never plays `attacking1`/`attacking2` in combat: his passive only walks and channels, and
`landAttack` does nothing. That is why the script adds a controlled attack scenario, before the
fight and with the passive untouched:

- it picks each variant and observes `landAttack` on that Dranho instance;
- it plays the attack through the game's own path (`startAttack` → `onAnimationFrame` →
  impact callback), at his real attack speed, stepping the game 1/60 s at a time;
- it fails unless the callback fires exactly once, on the configured frame, during that attack's
  animation, and the attack lasts `1000 / attack speed` ms (within two steps).

Before and after give the same duration, impact frame and impact moment
(`battle-*.json` → `game.attacks`).

Combat captures: `game-before-combat.webp` and `game-after-combat.webp`. Raw data:
`battle-before.json` and `battle-after.json`.

Note: some random encounters end the round (state `idle`) a few seconds after the start, before
Dranho reaches range. This happens on `main` too. The script then reports "never channeled", and
it was run again until a full approach plus channel was recorded, in both versions.

## Atlas size and RGBA area (inventory.json)

| | Page | RGBA in memory | Download |
| --- | --- | --- | --- |
| Current SVG | 576x1280 | 2,949,120 B (2880 KiB) | 39,989 B (SVG) |
| Rig atlas | 1004x230 | 923,680 B (902 KiB), 0.313× | 251,796 B (PNG 204,390 + JSON) |

- **Frames:** 136 frames played in 20 animations, 116 named frames and 112 unique rectangles.
- **Download:** the PNG is larger than the vector SVG to download, but it uses about a third of
  the texture memory (RGBA). Phaser rasterizes the SVG at its full 576x1280 page.

## How to reproduce

```sh
pnpm atlas:creatures --check
pnpm test
docker run --rm --ipc=host -v <branch>:/work -v <dir with node_modules/playwright>:/pw -v <out>:/out \
  -v <branch>/docs/evidence/gri-35:/gri35:ro -e GF_LABEL=after \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /gri35/run-in-docker.sh
# before: mount a main checkout at /work and add -e GF_LABEL=before -e GF_PREVIEW=0
```
