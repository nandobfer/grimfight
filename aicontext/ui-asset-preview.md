# UI Asset Preview

## Features

### Preview Route
The React app exposes a development-oriented `/preview` route for visual inspection of local public assets without starting the main game scene. The route accepts an optional selected asset in the canonical compact form `/preview/<type>-<name>`, where `type` is `creature`, `portrait`, or `fx`. It also accepts `/preview/<type>/<name>` when loading directly so older links and ad hoc examples can still initialize the same selection.

The preview page owns its URL state through browser history. Selecting an item in the sidebar updates the path to the compact route, and browser back/forward rehydrates the selected asset from the URL.

### Asset Manifest
Previewable assets are discovered at Vite dev/build time by a virtual manifest module. The manifest scans public creature SVG spritesheets, portrait images, and FX SVG spritesheets, then exposes their public asset paths to the React preview UI. Creature files are grouped by name: a creature also gets an `atlas` entry when both `<name>.png` and `<name>.json` exist and the JSON is a creature atlas (it has `animations`); lone legacy JSON or PNG files are not atlases. The monster directory only contributes rig atlases (`<name>-rig.{png,json}`): each one is listed under the creature named in its `meta.creature`, paired with the legacy LPC sheet named in its `meta.legacy`. The legacy monster sheets alone are not listed. In the character directory, a character that replaced an LPC sheet has its atlas as `<name>-rig.{png,json}` and is listed under the creature named in its `meta.creature` (GRI-60). Every creature with an atlas carries its `legacy` visual (path and layout, `svg` or `lpc`, plus the attack sheet or the LPC rows (`attacks`) its class plays, when it has them), read from `meta.legacy`. This keeps the preview list aligned with files under `public/assets` without moving visual assets into `src` or hardcoding filenames in React components.

### Rendering Contract
Rig atlases with a `-rig` suffix, including LPC characters such as Laherce, appear under `meta.creature`. When `meta.legacy.attacks` is present, both LPC attack cells use those rows and their impact marker. The other LPC cells follow the shared layout, including the missing casting cell, unless `meta.legacy.casting` names the row the class extracts as casting (the spellcasters Megumin, Jadis and Banguela: the shoot row): the casting cell then shows that row. The manifest keeps `casting` only when it is well formed and keeps the attack rows either way.

Creature SVG spritesheets are rendered in an isolated Phaser instance created only for the preview page. The preview loads the selected SVG as a fixed-frame spritesheet and displays every standard creature action/direction animation simultaneously in a labeled grid.

Creatures with a rig atlas open in comparison mode: each action/direction cell shows the legacy visual (SVG or LPC spritesheet, its frame ranges read from the shared layout modules) and the atlas side by side, both anchored on the creature origin. An action the legacy layout does not have (casting on LPC sheets) shows an empty frame marked as missing, and the controls keep working. When the legacy visual names `attacks`, the legacy attack cells play those rows with their impact frame, the rows the class really plays. The pilots view `/preview/creature-pilotos` (listed after the creatures when at least two have an atlas) shows every rig atlas side by side in each cell, with the same controls, to compare weight, anticipation, impact and readability between creatures at game size. Attacks preview at attack speed 1 (as the game plays them, frame rate = frame count) and loops keep their own rate, so each pair stays in phase. React controls drive a small playback controller (no game EventBus): play/pause, previous/next frame (stepping pauses and selects the target frame by circular index), realign every pair on the first frame or on its impact frame, zoom 1x (real scale, one canvas pixel per CSS pixel, no smoothing), 2x or 4x, and guides (origin cross, feet line, 64x64 frame, atlas trim). Each sprite shows its frame counter and flags the attack impact frame. Changing the zoom rebuilds the isolated preview game; the scene unsubscribes from the controller on shutdown.

When `meta.legacy.attacks` declares custom LPC attack rows (Demonic), the comparison reads those rows and their impact markers in place of the default LPC attacks. The two sides still use the same frame controls, and the legacy casting cell remains empty.

Portrait previews render as a static image because portraits are already final still assets.

A character atlas can use `<name>-rig` files and is listed under `meta.creature`. If `meta.legacy.attack` names another sheet, the preview loads it for both attack rows with its own frame size, origin and impact index. The comparison reserves space for the larger legacy sheet and atlas `drawArea` at the selected zoom while retaining the logical frame guides.

FX SVG spritesheets are rendered in the same isolated Phaser preview path as a single looping animation, following the linear FX spritesheet contract.

The preview Phaser game is destroyed when the selected animated asset changes or when the React component unmounts, so it does not share state, scenes, listeners, timers, or textures with the main Grim Fight runtime.
