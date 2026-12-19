# Fire atlases (GRI-24)

The historical CraftPix `fx-torch` atlas remains on disk. GRI-172 removed the fixed arena torches and GRI-127 migrated the last consumer, so `Preloader` skips it. Banguela's preparation, Fireball, FireHit and Explosion use [FX Rig](fx-rig.md). The following describes the original GRI-24 baseline, retained for reproduction.

| Item | Path |
| --- | --- |
| Original frames (never loaded, not in `dist`, not in the Docker context) | `assets-src/particles/fx1/` (with `License.txt`) |
| Manifest (single source of truth, Phaser-free) | `src/game/fx/FireTextures.ts` |
| Generator | `scripts/build-fire-atlases.ts` (pure helpers in `scripts/fire-atlas/`; `trim.ts` and `pack.ts` are also used by the creature rig exporter, see `docs/creature-rig.md`) |
| Generated atlases (committed) | `public/assets/particles/fire/{fireball,firehit,torch}.{png,json}` |
| Inventory before/after | `docs/evidence/gri-24/inventory.json` |

## Commands

```sh
pnpm atlas:fire           # regenerate the atlases and the inventory
pnpm atlas:fire --check   # regenerate in memory and compare with the committed files (pixels + JSON)
```

`sharp` is a devDependency used only by the generator; the Docker build does not run it.
Node 24+ runs the TypeScript script directly.

## What the generator does

For every sequence in `FIRE_SEQUENCES`:

1. Reads only the frames the animation plays (`frameCount`, from index 0) from `sourceDir`.
2. Resizes each **whole** frame to `sourceSize × textureScale` (lanczos3, premultiplied
   alpha). `textureScale = displayScale × FIRE_ATLAS_OVERSAMPLE`: the atlas keeps some extra
   resolution over the on-screen size for rotation and sub-pixel positions. Resizing before
   trimming gives every frame the same source size, so trimming cannot introduce jitter.
3. Trims transparent borders (alpha > 0 bounds, integer pixels; an empty frame becomes 1×1).
4. Merges identical trimmed frames (same pixels → same rectangle; frame names and count unchanged).
5. Packs a single page with shelf packing and a transparent padding, trying every page width up
   to the page limit and keeping the smallest total area.
6. Writes the PNG first and then the TexturePacker *JSON Hash* (`frame`, `trimmed`,
   `spriteSourceSize`, `sourceSize`, `meta`), which Phaser reads with `load.atlas`.
7. Writes the inventory and fails if the sum of `page width × page height × 4` reaches the
   budget in `scripts/fire-atlas/budget.ts`.

## How the game compensates

- `Preloader` loads one atlas per entry of `FIRE_SEQUENCE_LIST`.
- Sprites use `fireSpriteScale(sequence, displayScale?)`, computed per axis from the generated
  source size, so the apparent size equals the original frame at its original scale.
- Phaser places trimmed frames inside their source size, so origin (`FireEffect` is anchored at
  its base), rotation and `width`/`height` (Fireball hitbox) are unchanged.
- Animation keys, frame counts, frame rates and repeat come from the manifest.

## Adding or changing a sequence

1. Put the original frames under `assets-src/`.
2. Add/adjust the entry in `FIRE_SEQUENCES` (frames used, frame rate, original size, display scale).
3. Run `pnpm atlas:fire`, commit the PNG/JSON and the inventory.
4. In the class, use the atlas key, `fireFirstFrame`, `fireFrameNames` and `fireSpriteScale`
   (or `setApparentScale` for the torch) instead of `setScale` with the original value.
5. Run `pnpm test` (`__tests__/game-fx/FireAtlases.test.ts` checks budget, frames, trims, packing
   and compensation).

## Validating

- `node docs/evidence/gri-24/compare.mjs`: per frame, original vs atlas at the in-game size
  (mean channel difference, alpha bounding box, centroid offset and frame-to-frame jitter) plus
  side-by-side sheets.
- `docs/evidence/gri-24/game-check.mjs` (Playwright, see `run-in-docker.sh`): loads the game,
  fails on missing frames, duplicated keys, failed requests or legacy per-frame keys, and
  records live sprite sizes/origins/hitboxes, the texture inventory and the performance monitor.
  Its controlled shot (fixed start and target, fixed physics steps) must hit the expected target,
  keep the body on the sprite and, with `GF_COMPARE_WITH`, match the run recorded before the change.
- `docs/evidence/gri-24/preview-check.mjs`: normal game flow only (no `/src` imports), for the dev
  server or a published preview: each atlas PNG/JSON served once, page size and frame names as in
  the manifest, no request to the original frames, no load errors or duplicated keys. It also
  fights a real round (two Megumin spawned through the debug menu, mana kept empty so only Fireballs deal fire damage, advanced with
  `Game.headlessStep`) and requires a FireHit on the enemy creature struck by a Fireball onHit, in the same step (wall impacts never count), and every manifest
  animation registered in Phaser with exactly the expected frames, all present in the texture.
