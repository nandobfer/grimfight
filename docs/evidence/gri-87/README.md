# GRI-87: Dranho portrait exported from the rig

Branch `feat/gri-87-exportar-do-rig-o-portrait-do-dranho`. The process is in
`docs/creature-rig.md`, "Portraits". Owner decision (16/12/2026): the export covers every rigged
character, so Iago gets his rig portrait in this change too; GRI-88 reviews and fine-tunes it.

## 1. Export

```sh
pnpm atlas:creatures --sheet /tmp/opencode/gri-87   # atlases, portraits and inspection sheets
pnpm atlas:creatures                                # writes portraits/{dranho,iago}-rig.webp
pnpm atlas:creatures --check                        # "committed creature atlases and portraits match the generator"
```

The atlases (PNG, JSON) and `docs/evidence/gri-36/inventory.json` did not change.

| Character | Pose (view) | Crop (frame pixels) | Scale over the sprite | Source of the crop |
| --- | --- | --- | --- | --- |
| Dranho | `idle_0` (front) | 34 px at 15,6 | about 1.9x | default (1 px above the hood, down toward the pelvis, centered on the head) |
| Iago | `idle_0` (front) | 35 px at 15,8 | about 1.8x | `IAGO_SKIN.portrait.crop`: the default crop (31 px at 17,9) paints both bottom corners with the haori sleeves, which the round avatar would cut |

Both portraits are 64x64 lossless WebP with a transparent background and the 1 px contour of the
atlas (`#1e123f` for Dranho). The corners are transparent (checked by the exporter and by
`__tests__/creature-rig/RigPortrait.test.ts`).

## 2. Old × new at 64x64 and at the UI sizes

`<name>-portrait-sizes.png`: first row the legacy portrait (`portraits/<name>.webp`), second row the
rig portrait; 64, 48, 35, 30 and 20 px (lanczos) and the round 48 px avatar of the record history,
over the avatar background (`primary.main`). `<name>-portrait-4x.png`: the rig portrait at 4x
(nearest) over a checkerboard.

- `dranho-portrait-sizes.png`, `dranho-portrait-4x.png`: purple hood, gold cord, face and palette of
  the atlas; the face stays centered and readable down to 20 px.
- `iago-portrait-sizes.png`, `iago-portrait-4x.png`: ponytail, navy haori, cream collar and red sash.

## 3. In the game and the reversal through the debug menu

`portraits-check.mjs` (`run-in-docker.sh`, Playwright 1.65.1, Vite dev server of this branch,
headless Chromium) produced `portraits-check.json` and the captures:

1. New run; the debug menu spawns Dranho and Iago; a saved record with Dranho, Iago and Rodolfo fills
   the record history.
2. **Atlas (default):**
   - `atlas-traits.webp`: Arcanist tooltip (30 px avatars), Dranho with `portraits/dranho-rig.webp`;
   - `atlas-history.webp`: record history (round 48 px): `dranho-rig.webp`, `iago-rig.webp` and the usual
     `rodolfo.webp` (character without a rig);
   - `atlas-hud.webp`: the whole screen; the shop keeps the usual portraits.
3. **Legacy:** debug menu, "dranho (SVG)" on, "aplicar e recarregar", "Continuar". The stored choice
   is `["dranho"]`:
   - `legacy-traits.webp`, `legacy-history.webp`: Dranho is back to `portraits/dranho.webp`, while
     Iago (still on the atlas) keeps `iago-rig.webp`;
   - `legacy-hud.webp`: the whole screen, with the switch on in the debug menu.
4. **Back to the atlas:** the switch is turned off again. `restored-traits.webp` shows
   `dranho-rig.webp` again.

Every portrait the page requested answered 200 or 304 (`requested` in the JSON), and the check
reported no problems.

## 4. Tests

- `__tests__/creature-rig/RigPortrait.test.ts`:
  - synthetic rig: size, transparent corners, contour, determinism, default crop rule, pose and crop
    overrides, portrait-only parts, corner refusal and the lossless WebP round trip;
  - real data: each rigged character's committed portrait equals the render.
- `__tests__/creature-visual/CreatureVisualMigration.test.ts`:
  - path choice (atlas, legacy, not migrated, monster, empty name);
  - coherence with `CREATURE_RIGS` and the files in `public/`;
  - `CharacterAvatar` source contract.
- `__tests__/creature-rig/RigPortraitExporter.test.ts`: one self-contained test runs the real exporter
  into a temporary directory (`CREATURE_ATLAS_PUBLIC_DIR`), from an isolated root with a copy of the
  inventory. It writes the portraits and their sheets and leaves the inventory untouched; `--check` accepts the result and rejects a
  missing portrait or one with different pixels.
- `CreatureVisualMigration.test.ts` also covers another tab changing the stored choice between the
  registration of the sprites and the first avatar: both keep the page-load choice.
- Mutations checked (red, then restored):
  - `checkPortrait` call or portrait write removed from the exporter: the exporter test fails;
  - inventory written by a redirected export: the exporter test fails, and only the fixture copy of
    the inventory is written (the worktree file stays unchanged);
  - avatar default back to a fresh storage read: the two-tab test fails;
  - `-rig` suffix changed in `rigPortraitPath`: the path, coherence and committed-portrait tests fail;
  - contour removed from `renderRigPortrait`: the contour and committed-portrait tests fail.
