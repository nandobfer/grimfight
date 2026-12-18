# 2D creature rig and atlas export (GRI-35, GRI-36, GRI-38, GRI-56, GRI-57, GRI-62, GRI-63, GRI-65, GRI-66, GRI-61, GRI-67, GRI-73, GRI-68, GRI-69, GRI-75, GRI-74, GRI-54, GRI-77, GRI-76, GRI-80, GRI-79)

Creatures can be animated offline with a reusable 2D rig and exported to a PNG + JSON atlas.
The game only plays the pre-rendered frames through `JsonAtlasCreatureVisualDefinition`. No
skeleton is computed during combat. The three pilots are Dranho (light caster), Iago (melee
swordsman) and the zombie (heavy monster, replacing an LPC sheet). The skeleton (GRI-38) is the
first creature migrated after the pilots, and the base of the skeleton family. Maximus (GRI-48) is
the first playable character to replace an LPC sheet; his guard keeps the shield and sword in idle.
Arthas (GRI-57) is the first rig with an attack that paints beyond its logical frame; Lalatina
(GRI-66) follows the same pattern. Dracula (GRI-62) is the first winged rig. Megumin (GRI-50) is
the first spellcaster with her own animation contract (one spellcast attack and a shoot-row
casting loop). Jadis (GRI-51), a frost caster in the look of the White Witch, reuses that contract
(both attacks play the spellcast row). Lizwan (GRI-52) replaces his LPC hood with an uncovered head
and a low white ponytail on its own `ponytail` bone (local to his rig, so the humanoid skeleton and
the other creatures are unchanged); his legacy LPC sheet and portrait stay for the reversal.
Vania (GRI-58) is the first crossbow shooter: both attacks play the LPC thrust row, and the atlas marks
the crossbow firing with its own muzzle flash while the bolt keeps flying from her origin.
Chichi (GRI-65) follows the same LPC path and fights barehanded, with a kung fu punch and kick.
Reno (GRI-61) is the first archer: a huge ice longbow on the `weapon` bone, and a class that
played a single attack row of its own 64x64 LPC sheet.
Banguela (GRI-59) reuses the spellcaster contract and is the first flying creature: a small dragon
on its own rig, always in the air. Helyna (GRI-56)
adds a human atlas and two quadruped form atlases (bear and jaguar).
Melo (GRI-67), an unarmed monk healer, reuses Megumin's spellcaster contract through the shared
`LpcSpellcasterCharacter` class: a two-handed blessing and a one-palm thrust of holy light, and a
prayer loop with a turning halo.
Jacrost (GRI-73), a frost caster, is the third character to replace a standard SVG sheet (after
Dranho and Iago) and the first whose `RIG_ATLAS_MIGRATIONS` entry alone reverts him for good.
Freud (GRI-68) is the first legacy attack sheet with a row per attack: his class plays two rows of
the 128x128 `freud_attacking.png`, and each rig attack keeps the frame count and impact of its row.
He fights at range, so his rig is empty-handed and both attacks conjure and throw a psychic dagger.
Fandral (GRI-69) replaces an SVG sheet with the black cat of the Druid of the Flame, on the shared
quadruped rig of Helyna's forms, and is the first rig with animated flames (see "Fandral on the
quadruped rig").
Statikk (GRI-55) has the same two-row contract on his 128x128 `statikk_attacking.png`; he is a
swordsman, so his two rig attacks swing a golden longsword and paint golden slash arcs past the frame.
Robilton (GRI-75), an arcane archer, replaces his standard SVG sheet with a bow carried in a bone of
each hand (`bowL`/`bowR`, the hand each view of `robilton.svg` uses). His poses reuse Reno's bow
handling, now shared in `assets-src/creatures/rig/bowHold.ts` (two-bone reach and weapon aim); the
extraction left Reno's atlas and portrait pixel-identical (`pnpm atlas:creatures --check`). His
channel loop keeps the seven frames of the legacy casting row, and his class sets its rate from the
frame count of the clip it plays (`robiltonCastingFrameRate`), so one loop lasts the whole channel
with either visual.
Melisandre (GRI-74), a fire sorceress, replaces a standard SVG sheet like Jacrost, with the look of
the red priestess of Game of Thrones (owner decision, plan v2): slender adult build, stern face, auburn
hair, crimson gown, ruby choker and wine-dark cloak; a fireball gathered and thrown in her first
attack, the ruby flaring while flames leave her palms in the second, and flames that flicker in three
phases (`withFlamePhases` in her skin).
Grok (GRI-54), the berserker, replaces a standard LPC sheet like Maximus and Rukia: a stocky bare-chested
rig with a mohawk and a hatchet in each hand (owner decision: the legacy sheet's knife and swept lock
were dropped), a hooking cut and a double overhead chop on the LPC thrust and slash timing, and a
fury flex as the added casting loop; the Berserker tint applies to the atlas sprite.
Clover (GRI-77), a bare-chested greatsword warrior, replaces a standard SVG sheet: the greatsword is
scaled so every swing, including the overhead chop in profile, stays inside the 64x64 frame (no draw
margins), and his channel plants the blade on a red ground crack.
Saulo (GRI-78), a toxic runner, replaces his standard SVG sheet with an atlas written next to it. He
never performs basic attacks and chases the farthest enemy on foot, so the walking loop carries the
asymmetric, reservoir-heavy hunched posture in all four directions. His torso carries a glowing green
reservoir, valve and hose, and a green vapor in three deterministic phases lives in the `fx` layer.
Toxic Overdrive keeps its existing movement behavior: the class stays on `walking` while casting, and
the atlas `casting` clip is available for the preview. The legacy SVG's attack and casting rows are
blank; the atlas still keeps the standard SVG timing and impact frames for every action.
Silvia (GRI-76), a chain-wielding tank, replaces her standard SVG sheet the same way as Jacrost: her
casting poses put both fists on the points her class launches the Chains of the Matriarch from.
Nala (GRI-80), the naga archer, replaces a standard SVG sheet like Ragnaros: a legless rig whose
waist pours into a serpent coil in the three steps of `nala.svg`, an adult and lithe huntress (rule
"Face and maturity"), a charged shot and a canted shot with the venom burst on the impact, and the
venom orb of her cast, which keeps the seven frames of the legacy row because the class plays it at
its own rate.
Edno (GRI-85) uses `rigAtlasVisualOrSvg("edno")` so removing his migration restores `edno.svg`
and `edno.webp` together. The debug menu makes the same choice for a single page load.
Sorita (GRI-84) replaces `sorita.svg` through `rigAtlasVisualOrSvg`. Her proportional humanoid rig
keeps the short silver bob, rose and wine leather, gold trim, dagger and hovering dice. The blade
follows the near hand in profile and the screen-right hand in front and back views. The gold sigil,
six and sparks are pose art; `SoritaDiceFx` still shows the actual roll. Loaded Dice plays all seven
casting ticks at its own rate when uninterrupted. See [the comparison](evidence/gri-84/README.md).
Rodolfo (GRI-83) uses the shared humanoid SVG clips and a right-handed `staffAt` grip. The crystal
stays attached to the wooden staff throughout; the other palm releases water. Fate Sorcery plays all
seven casting frames once at 14 fps while resolving its spell immediately. The golden dial and stars
belong to the pose, not the spell. `rigAtlasVisualOrSvg` restores his sheet if the migration is removed.

Slime (GRI-86) has no legacy file. `meta.legacy` contains only `layout: "procedural"`.
The exporter counts each generated RGBA texture and zero legacy download bytes. The runtime and
the comparison scene use `slimeProceduralVisual` with separate key prefixes. Removing the migration
restores that definition at registry boot. The gelatinous rig compresses around the feet, with
independent eye lag, striking lobe and spray. See [measurements and comparison](evidence/gri-86/README.md).

| Item | Path |
| --- | --- |
| Rig engine (pure, Node + Vitest) | `scripts/creature-rig/` (`types`, `skeleton`, `compose`, `outline`, `clips`, `atlasJson`, `reference`, `creatures`, `portrait`, `airborne`) |
| Exporter | `scripts/build-creature-atlases.ts` |
| Humanoid rig and pose library | `assets-src/creatures/rig/humanoid.ts`, `assets-src/creatures/rig/poses.ts`, `assets-src/creatures/rig/bowHold.ts` (archers: arm reach and bow aim) |
| Flying dragon rig | `assets-src/creatures/rig/dragon.ts` (see "Flying creatures") |
| Gelatinous rig and skin | `assets-src/creatures/rig/gelatinous.ts`, `assets-src/creatures/slime/slime.skin.ts`, `assets-src/creatures/slime/parts/*.svg` |
| Slime atlas | `public/assets/spritesheets/monsters/slime-rig.{png,json}` |
| Skeleton Assassin skin | `assets-src/creatures/skeleton_assassin/skeleton_assassin.skin.ts`, `assets-src/creatures/skeleton_assassin/parts/*.svg` |
| Skeleton Assassin atlas | `public/assets/spritesheets/monsters/skeleton_assassin-rig.{png,json}` |
| Quadruped rig and pose library | `assets-src/creatures/rig/quadruped.ts`, `assets-src/creatures/rig/quadrupedPoses.ts` |
| Skins, art, poses and clips | `assets-src/creatures/<name>/<name>.skin.ts`, `assets-src/creatures/<name>/parts/*.svg` (dranho, iago, jadis, zombie, skeleton, demonic, arthas, lalatina, maximus, mordred, dracula, megumin, zairon, lizwan, vania, chichi, reno, banguela, frank, rukia, helyna, druid_bear, druid_cat, jacrost, melo, freud, fandral, statikk, robilton, melisandre, grok, clover, saulo, silvia, nala, maricuri, edno, lucio, antonio, sorita) |
| Skeleton family base | `assets-src/creatures/skeleton/skeletonFamily.ts` (see "Skeleton family") |
| Armored Skeleton skin, atlas and evidence | `assets-src/creatures/armored_skeleton/armored_skeleton.skin.ts`, `public/assets/spritesheets/monsters/armored_skeleton-rig.{png,json}`, [GRI-39](evidence/gri-39/README.md) |
| Legacy attack sheets | `src/game/creature/visual/LegacyAttackSheets.ts` (see "Attacks that extend past the logical frame") |
| Generated atlases (committed) | `public/assets/spritesheets/characters/{dranho,iago,jadis-rig,arthas-rig,lalatina-rig,maximus-rig,mordred-rig,dracula-rig,megumin-rig,zairon-rig,lizwan-rig,vania-rig,chichi-rig,reno-rig,banguela-rig,frank-rig,rukia-rig,helyna-rig,druid_bear-rig,druid_cat-rig,jacrost,melo-rig,freud-rig,fandral,statikk-rig,robilton,melisandre,grok-rig,clover,saulo,silvia,nala,maricuri,edno,lucio,antonio,sorita}.{png,json}`, `public/assets/spritesheets/monsters/{zombie,skeleton,demonic}-rig.{png,json}` |
| Generated portraits (committed) | `public/assets/portraits/{dranho,iago,jadis,arthas,lalatina,maximus,mordred,dracula,megumin,zairon,lizwan,vania,chichi,reno,banguela,frank,rukia,helyna,jacrost,melo,freud,fandral,statikk,robilton,melisandre,grok,clover,saulo,silvia,nala,maricuri,edno,lucio,antonio,sorita}-rig.webp` (GRI-87, GRI-58, GRI-59, GRI-60, GRI-56, GRI-73, GRI-67, GRI-68, GRI-69, GRI-55, GRI-75, GRI-74, GRI-54, GRI-77, GRI-78, GRI-76, GRI-80, GRI-82, GRI-85, GRI-79, GRI-81, GRI-84) |
| Migration list and reversal | `src/game/creature/visual/CreatureVisualMigration.ts`, `migratedCreatureVisual.ts`, `CreatureVisualSwitch.ts` |
| Size inventory and evidence | `docs/evidence/gri-36/` (the inventory of every rigged creature; Dranho alone: `docs/evidence/gri-35/`; portraits: `docs/evidence/gri-87/`; Skeleton: `docs/evidence/gri-38/`; Arthas: `docs/evidence/gri-57/` (Frostmourne: `docs/evidence/gri-90/`); Lalatina: `docs/evidence/gri-66/`; Dracula: `docs/evidence/gri-62/`; Megumin: `docs/evidence/gri-50/`; Jadis: `docs/evidence/gri-51/`; Lizwan: `docs/evidence/gri-52/`; Vania: `docs/evidence/gri-58/`; Chichi: `docs/evidence/gri-65/`; Reno: `docs/evidence/gri-61/`; Banguela: `docs/evidence/gri-59/`; Frank: `docs/evidence/gri-60/`; Rukia: `docs/evidence/gri-63/`; Helyna: `docs/evidence/gri-56/`; Jacrost: `docs/evidence/gri-73/`; Melo: `docs/evidence/gri-67/`; Freud: `docs/evidence/gri-68/`; Fandral: `docs/evidence/gri-69/`; Statikk: `docs/evidence/gri-55/`; Robilton: `docs/evidence/gri-75/`; Melisandre: `docs/evidence/gri-74/`; Grok: `docs/evidence/gri-54/`; Clover: `docs/evidence/gri-77/`; Silvia: `docs/evidence/gri-76/`; Nala: `docs/evidence/gri-80/`; Maricuri: `docs/evidence/gri-82/`; Lucio: `docs/evidence/gri-79/`) |
| Saulo evidence | `docs/evidence/gri-78/` |
| Edno evidence | `docs/evidence/gri-85/` |
| Sorita evidence | `docs/evidence/gri-84/` |
| Rodolfo skin, atlas, portrait and evidence | `assets-src/creatures/rodolfo/rodolfo.skin.ts`, `public/assets/spritesheets/characters/rodolfo.{png,json}`, `public/assets/portraits/rodolfo-rig.webp`, `docs/evidence/gri-83/` |

`assets-src/` is outside the Docker context and the build, so the sources never ship.

## Commands

```sh
pnpm atlas:creatures                          # regenerate every rigged creature, the character portraits and the inventory
pnpm atlas:creatures --only dranho            # one creature and its portrait (inventory untouched)
pnpm atlas:creatures --check                  # regenerate in memory and compare with the committed PNG/JSON/WebP
pnpm atlas:creatures --sheet /tmp/opencode/x  # also write contact sheets (1x and 4x nearest) and portrait sheets to inspect the art
```

`CREATURE_ATLAS_PUBLIC_DIR` redirects the output and the files `--check` compares (the exporter tests
use a temporary directory). A redirected export never writes `docs/evidence/gri-36/inventory.json`,
which measures the committed assets. `sharp` (devDependency) rasterizes the SVG. Node 24+ runs the TypeScript directly, so the rig
sources use only erasable syntax: no `enum` and no parameter properties.

## Style guide (stylized fantasy, real game scale)

These rules are set for reading the creature at the real 64x64 scale of the game.

- **Perspective:** stylized 3/4 top-down. `down` shows the front, `up` the back and `left` the
  profile. `right` is always the pixel mirror of `left`.
- **Proportion:** about 3 heads tall, with a large head or hood so the face reads at 1x. The
  feet touch the ground on the shadow center of the standard SVG creatures (32, 56). A sheet with
  another shadow center keeps it: `jacrost.svg` stands at (32, 58), so `JACROST_RIG` is the humanoid
  rig lowered by 2 px, its part art moves with it and its entry declares `JACROST_FEET`.
- **Silhouette:** one strong shape per creature (Dranho: pointed hood, robe flaring toward the
  hem, flared sleeves). Limbs stay readable against the body in every action.
- **Contour:** the exporter adds a 1 px contour in the palette's outline color around the
  silhouette (`body` parts). Effects (`fx`) and the shadow get no contour, so halos stay soft.
- **Palette:** few hues, each with light, mid and dark values. Light comes from the upper left,
  with gradients from light to dark. Dranho keeps his identity (owner decision D3, 15/12/2026):
  purple robe and hood, gold runes and trim, arcane glow on the hands. The GRI-36 pilots also keep
  theirs. Iago has the navy haori, cream inner robe, red sash, dark hakama, high ponytail and
  katana of `iago.svg`. The zombie has the pale dead skin, red wounds and torn rags of
  `zombie.png`. Dracula keeps the silver spiky hair, pale skin, blue eyes, black coat over a red
  vest, red cape and black bat wings of `dracula.png`. Rokmora (GRI-70) keeps the grey stone body
  with dark cracks, big round head, long rust beard, brown-grey trousers and the gnarled staff with
  a forked head and a violet crystal of `rokmora.svg`, plus the violet star ring of its casting.
  Yue (GRI-72) keeps the brown skin, pink
  fringe and curly side buns, green robe with a light green collar, brown belt pouches, brown boots
  and wooden staff with a pink orb of `yue.svg`; her pose magic is pink (spark on the strikes, ring
  and star while channeling).
  Jacrost keeps the spiky white hair, pale
  skin, pearl-white tunic with blue-grey shading and open sleeves, gold belt, brown shoes and cyan
  frost magic of `jacrost.svg`, including the cyan casting shadow of his attacks and channel.
  Ragnaros (GRI-71) keeps the angular basalt head with a crown of flame horns, the basalt torso
  cracked with lava around a magma core, the shoulder flames, the magma fists and the lava hammer
  Sulfuras of `ragnaros.svg`.
  Grok (GRI-54) keeps the pale bare skin and stocky bare torso, the blue eyes, the golden hair
  colour, the baggy brown shorts with a dark rope belt, the bare feet and the pale slash sweep of
  `grok.png`. On the owner's request his rig has its own weapon and hair: a hatchet in each hand and
  a barbarian mohawk (shaved sides, spiked crest from brow to nape) instead of the knife and the
  swept lock of the sheet.
  Robilton (GRI-75) keeps the grey hair and beard, peach face, purple leather coat with the dark
  chest plate, violet trim and diamond rune, dark legs, and the dark wood bow with a lavender string
  and violet arrow rest of `robilton.svg`, carried on screen right from the front and on screen left
  from behind and in profile; his arcane arrows and the small, medium and large charges come from it.
  Melisandre (GRI-74) does not copy `melisandre.svg`: she follows her inspiration, the red priestess
  of Game of Thrones (owner decision, plan v2). Slender adult build (`MELISANDRE_RIG`: narrower
  shoulders and hips, longer neck and arms), porcelain skin, a stern face, long straight auburn hair
  parted in the middle, a crimson gown with a narrow deep neckline, bell sleeves and a long flowing
  skirt, a ruby choker and a wine-dark cloak; her fire keeps the poses of the legacy rows (casting
  shadow, fireball, ruby flare, flames).
  Clover (GRI-77) keeps the copper skin with drawn muscles, the dark red hair, the black trousers
  with leather foot wraps and the black greatsword with a red vein of `clover.svg`, plus the dark
  slash of his strikes and the red ground crack of his channel.
  Saulo (GRI-78) keeps the adult bald head with pale skin, dark respirator mask and smoked lenses,
  graphite and black suit, glowing green reservoir with valve and hose, and translucent green vapor
  of `saulo.svg` and his portrait. The cylinder rides the torso; the hose stays connected through
  the leaning walk and all actions. The vapor lives in the `fx` layer in three deterministic phases
  (`mistA`, `mistB`, `mistC`), never drawing from the gameplay RNG.
  Silvia (GRI-76) does not copy the shapes of `silvia.svg`: she follows her inspiration, the chain
  matriarch, a veteran jailer (owner decision, plan v2). She has an adult, robust build
  (`SILVIA_RIG`: broad shoulders, a visible neck, longer arms) and a stern face. Her very dark purple
  hair is pulled back into a thick ponytail. She wears a dark violet tunic and laced corset with a
  purple trim, a leather belt, black pants and dark leather boots. Each forearm has an iron bracer
  with a chain coiled over it, and a chain hangs from each fist. From `silvia.svg` she keeps the
  palette, the kit and the violet pose magic: the chain whip and its impact flash, and the growing
  orb and sparks while channeling.
  Nala (GRI-80) keeps the green scaled skin, the pale belly scutes, the yellow serpent eyes, the
  black hair with the high ponytail, the dark green leather top with its band, the serpent coil she
  glides on, the wooden bow and the venom burst and orb of `nala.svg`. Her build and face follow
  "Face and maturity" instead of the chibi head of the sheet: an adult huntress (`NALA_RIG`: narrow
  shoulders, raised head on a long neck, long arms), a narrow face with slanted brows, almond eyes
  with slit pupils and no highlights, and a straight mouth.
  Maricuri (GRI-82) is a slender adult alchemist with green hair, brass goggles, a long white
  coat and a belt of poison vials. Her small vial is held during the wind-up, then replaced by a
  hand flash on impact. The large flask leaves on the first casting tick. Only the hand effects
  are baked into her rig; the class draws flight, priming, detonation and the lingering cloud.
  `MARICURI_RELEASE_POINTS` samples the hand effect centers by atlas frame, before trimming.
  When changing release poses, check the samples against `handL` with `MaricuriRig.test.ts`.
  Edno (GRI-85) is an adult shield bearer with dark swept hair, green eyes, a moss tunic and
  leather boots. His gold-rimmed kite shield is his weapon: the edge flash and the rune on its
  green gem follow the same wrist in all three views. Both bashes share the draw and coil, then
  the short jab rises while the heavier strike drives forward. The seven SVG casting ticks play
  once at the class rate; the projectile barrier remains a separate `EdnoSpectralShield`.
  See `assets-src/creatures/edno/edno.skin.ts`, `characters/edno.{png,json}`,
  `portraits/edno-rig.webp` and [the comparison and reversal](evidence/gri-85/README.md).
  Lucio (GRI-79) keeps the palette and kit of `lucio.svg` (bone skull, dark green hood with a purple
  rim, long green robe with a purple sash and collar that hides his feet, dark green sleeves with bone
  hands, the black hooked staff with a green orb rimmed in purple, and the green and purple magic
  that grows in three steps on the upper staff through his attacks and casting), but not its round,
  friendly face: he follows his inspiration, a gaunt plague lich (`LUCIO_RIG`: narrower shoulders and
  hips, the head higher and a little forward, long arms), with a narrow skull deep in a tall pointed
  hood, sunken slanted sockets with a green ember and no highlight, a straight row of teeth, long bony
  fingers, and flowing cloth with tattered pointed hems instead of boxy shapes.
- **Face and maturity (owner feedback, GRI-74):** do not default to a cute face. A big round head,
  big eyes with white highlights, a smiling mouth or blushed cheeks make every character look like a
  child. Before drawing, name the character's inspiration (when it has one) and match its age, build
  and expression to it: adults get adult proportions (a variant of the rig through
  `proportionedHumanoidRig` when the generic one reads childish) and an expression that fits the
  personality (a stern priestess has level brows slanting to the center, narrow eyes and a straight
  mouth). Review the face at 4x in every view and the portrait at the UI sizes before exporting.
- **Drawing from an SVG sheet (owner feedback, GRI-76):** the legacy SVG is a reference for
  identity (palette, kit, overall silhouette and effects), never for shapes. Do not copy its
  polygons, its ovals or its big head into the parts: they read as flat geometric blocks next to the
  rest of the cast. Draw the parts in the rig's finish (curves, gradients, one shade per volume, as
  in Melisandre and Lalatina) and compare them at 4x with those creatures before exporting.
- **Effects:** they belong to the creature only when they are part of the pose (hand glow,
  channel halo, gathered bolt). Gameplay FX stay in the game (`src/game/fx`, `Projectile`).

## Model

- **Rig (`RigDef`):** bones with parents, plus one joint (pivot) per bone and view (`front`,
  `back`, `side`), in frame pixels of the rest pose. The `root` bone is the ground contact.
  The humanoid rig has pelvis, torso and head; upper arm, forearm and hand on both sides; thigh,
  shin and foot on both sides; and the effect bones `fxAura`, `fxHand` and `shadow`.
- **Pose:** a rotation (degrees, clockwise on screen), an offset and a scale per bone, shared by
  every view, plus per-view additions. A pose can also set effect intensities (`glow`, `aura`,
  `orb`, `burst`). Forward kinematics: `world(bone) = world(parent) · T(joint − parentJoint +
  offset) · R(rot) · S(scale)`.
- **Skin (`SkinDef`):** binds each SVG part (a `<g id>` in `parts/*.svg`, drawn over the rest
  pose of its view) to a bone. Each part has a layer (`body`, `fx` or `shadow`) and an optional
  effect; each view has its own draw order (back to front).
- **Clip:** an action (`idle`, `walking`, `attacking1`, `attacking2` or `casting`), a frame rate
  and a list of `{ pose, hold, impact }`. `hold` is the duration of the pose in ticks.
  `impact` marks the pose on which the attack lands.

## What the exporter does

1. It validates the clips against the visual they replace. The reference is the entry's
   `timing`: the SVG or LPC layout (see "Timing reference per legacy layout"):
   - one clip per action;
   - exactly one impact in each attack, landing at the same fraction of the animation;
   - loop length (idle, walking, casting) within one tick of the current one;
   - every `hold` a finite positive integer (an invalid hold is reported and never expanded).
2. For every clip, direction and distinct pose:
   - it checks that the root stays on the feet pivot;
   - it composes the frame SVG (`<use>` of each part with its bone matrix), with a one-frame
     margin on every side (`scripts/creature-rig/render.ts`);
   - it rasterizes it at 4x and reduces it to frame pixels;
   - it renders the `body` layer separately and paints the 1 px contour around it;
    - it fails if any visible part paints outside the drawing area (64x64 by default). Each part's rest-pose bounds
     (strokes and effects included) are measured once from its own render and transformed by its
     bone matrix. A box entirely outside the frame is a lost part, reported by name however far it
     went. A box crossing the edge is confirmed on the part's own posed raster, which covers the
     whole box, so the transparent corners of a rotated box never block a frame that fits. The raster
     with margin also catches pixels (and the contour) outside the frame. A part with no art
     near the frame at rest is rejected because it cannot be bounded;
    - it crops the drawing area and mirrors `left` into `right`;
    - it fails if a visible pixel touches the drawing-area border (a cut drawing).
3. It trims transparent borders, merges identical frames and packs one page. The trim and pack
   helpers are shared with the fire atlases in `scripts/fire-atlas/`.
4. It writes the PNG, then the JSON (TexturePacker JSON Hash), then the inventory. The browser
   load times measured by each migration's evidence are kept in
   `docs/evidence/gri-36/load-times.json`; the exporter copies them into the inventory rows
   (`loadTime`), so a regeneration never drops them.

## Atlas JSON contract

- **`frames`:** `<action>_<direction>_<pose index>`, every one with `sourceSize` 64x64 (the
  Arcade body is sized from it). `idle_down_0` is listed first and is the `initialFrame`.
- **`animations`:** `<action>_<direction>` holds the played frame names. Holds are already
  expanded into repeated names, so every frame lasts `1 / frameRate` and attack timing (which
  Phaser scales by attack speed) keeps the impact at the same fraction.
- **`clips`:** for each animation, `frameRate`, `impactFrame` (1-based Phaser index; attacks
   only), `holds`, `direction` and `mirroredFrom` (on `right`). An overflowing clip includes
   `drawArea` in logical frame coordinates.
- **`meta`:**
  - `size`, `frameSize` and `supersample`;
  - `origin`: the creature origin 0.5, 0.75;
  - `feet`: the ground contact pixel;
  - `source` and `uniqueFrames`.

`JsonAtlasCreatureVisualDefinition` creates every animation at its clip rate and sets the
attack impact frames on the creature (`setAttackAnimationImpactFrame`). Atlases without `clips`
keep working (atlas-wide `meta.framerate`).

The JSON also names its creature and the visual it replaced, for the preview and the reversal:
`meta.creature` and `meta.legacy` (`{ path, layout, attack?, attacks? }`, path relative to
`public/assets`, layout `svg` or `lpc`). `meta.legacy.attack` optionally describes the separate
sheet actually used by the legacy attack (relative path, frame size and rows, origin, impact
frame), plus `rows` when the class plays each attack from its own row of that sheet (Freud:
`attacking1` and `attacking2`, each with `startingFrame`, `usedFramesPerRow` and `impactFrame`). The
optional `attacks` field declares the LPC rows the class plays, with `startingFrame`,
`usedFramesPerRow` and the 1-based `impactFrame` for each attack. The preview uses either one for
the legacy side of the comparison.

## Variations: proportions, weapons and movement (GRI-36)

The humanoid rig is reused for creatures of other builds and weights without touching the
skeleton or the poses other creatures were exported with.

- **Proportions:** `proportionedHumanoidRig(name, proportions)` derives the joints. The options
  are `shoulder`, `shoulderDrop`, `hip`, `headDrop`, `headForward` and `arm`, in frame pixels.
  Ground contact, pelvis and torso never move, so the feet pivot stays on `HUMANOID_FEET`. Iago
  has slightly wider shoulders. The zombie has dropped shoulders, long arms and a head pushed
  forward.
- **Weapons:** `armedRig(rig, hand)` adds a `weapon` bone whose joint is the grip (the hand
  joint). The weapon follows the arm and can still turn at the wrist. It is a separate rig, so
  creatures without a weapon keep their exact skeleton. Iago holds a katana. Reno (GRI-61) holds a
  huge ice longbow, almost his height, in the near hand. Rokmora (GRI-70) holds his staff in the `R`
  hand: screen-right in front and back, as in `rokmora.svg`. In profile that is the far hand, so the
  staff arm is drawn over the body (as the legacy profile draws both arms) and the resting staff leans
  back over the shoulder, clear of the face. A heavy build (`shoulder: 2`, `hip: 1`, `arm: 1.5`), a
  slow walk with the staff as a walking stick, and a staff slam and a jab foreshortened along the
  line of sight in the front and back views. Seen from behind, the slam comes down from overhead to
  hit the ground just ahead, beside the hip. The slam dust stays on the ground (`root` bone), where
  the staff head lands in each view; the jab flash is on the staff head.
- **A weapon in each hand (Grok, GRI-54):** `armedRig` adds one `weapon` bone only. A creature that
  wields two weapons adds a second bone in its own skin, without touching `armedRig`:
  `dualArmedRig` (`grok.skin.ts`) takes `armedRig(rig, "handR")` and adds `weaponL`, a child of
  `handL` jointed at its grip in every view. Each weapon turns at its own wrist. Every other creature
  keeps its exact skeleton (`--check` stays green), and `GrokRig.test.ts` checks that both hatchets
  are in every frame of every clip, gripped by their fists.
- **Staff (Megumin, Yue):** `staffAt(pose, tilt, hand)` (`assets-src/creatures/rig/staff.ts`) turns
  the `weapon` bone so the staff stands at a fixed screen angle per view whatever the arm does. It is
  the one copy of that chain math: Megumin holds her staff in the near hand (`handL`), Yue (GRI-72) in
  the right hand (`handR`: screen-right in the front and back views as in `yue.svg`, the far hand in
  profile, with the staff drawn over the robe). In profile Yue carries it low and trailing behind
  while idle and walking, as `yue.svg` does.
- **Two-bone reach:** `reachArm(rig, pose, view, side, target)` and
  `aimWeapon(rig, pose, view, weapon, hand, angle)` (`assets-src/creatures/rig/bowHold.ts`, shared by
  the archers and Arthas) land a hand on a frame point and turn a weapon bone to a world angle. They
  are the one copy of that math: Arthas (GRI-90) uses them as they are, with no copy of his own.
- **Two-handed sword (Arthas, GRI-90):** `arthas.skin.ts` builds every pose with `frostmourne`: the
  main hand (`handL`, the grip by the guard) reaches its grip point, the blade turns to its world
  angle, and the second hand (`handR`) reaches the grip toward the pommel. Grip points and angles
  are given over the torso's rest frame, so the hold follows the breath, the walk and the lean.
  `ARTHAS_SWORD` holds the grip, the point and the outline of the art. Facing the camera the blade is
  drawn behind the head (raised, it rises behind it) and the hands over it. The frost trails of the
  strikes follow the path of the point, with the blade's reach as their radius.
- **Bow (Reno):** `reno.skin.ts` builds every pose with `archer`:
  - the bow hand reaches a grip point (a two-bone reach, `rig/bowHold.ts`);
  - the bow turns to a world angle whatever the arm does;
  - the draw hand reaches the nock point of the string state.

  The string states (`rest`, `half`, `full`) and the nocked arrow are parts on the `weapon` bone,
  switched by pose effects (`stringRest`/`stringHalf`/`stringFull`, `arrowRest`/`arrowHalf`/
  `arrowFull`), since a bone cannot stretch. Each pose shows exactly one string. The bow part is
  never bound to an effect. `RENO_BOW` holds the tips and nock points of the art, and
  `RenoBow.test.ts` measures the tips in every frame with the exporter's own chain
  (`solveSkeleton` + `partMatrix`). The shot leaves from the release point the skin draws
  (`renoReleasePoint`); the game reads it from `RenoBowShot.ts`, and the test keeps both equal.
- **Atlas budget with a large weapon:** a long weapon makes every frame bigger. Reno keeps PNG +
  JSON within the download budget in two ways. Some clip ticks share a pose: one guard pose opens
  and closes both shots. Other loops have fewer distinct poses held longer, with the same loop
  length: the walk has 6 poses over its 9 ticks, and the casting loop has 4 over its 7.
- **Wings:** `wingedRig(rig, joints)` adds `wingL` and `wingR` as children of the torso, at the
  shoulder-blade joints declared for each view. Demonic opens and folds them independently of the
  torso; unwinged variants keep their existing bones.
- **Movement styles:** `walkPose(index, count, style)` takes a `WalkStyle` (stride, knee, bob,
  lean, arm swing, hip sway, foot lift). `DEFAULT_WALK_STYLE` is Dranho's walk.
  `idlePose(breath, glow, arms)` takes the resting arms.
- **Composition:** `layerPoses(...)` stacks poses: rotations and offsets add, scales multiply and
  later effects win. A creature adds its posture on top of a generic pose. The zombie hunch and
  Iago's sword grip are built this way.
- **Planted feet:** `plantFeet(pose)` turns each foot back by its leg's rotation in the side view.
  Lunges then keep the soles on the ground. A kick plants only the standing foot, so the kicking
  sole keeps its own angle toward the target: Chichi's side kick uses `plantSupportFoot(pose, side)`
  from her skin, with the same rule on one leg.
- **Wings (GRI-62):** `wingedRig(rig, roots?)` adds `wingL` and `wingR`, children of the `torso`,
  rooted on the shoulder blades (`HUMANOID_WING_ROOTS`: either side of the spine in the front and
  back views, behind the shoulders in the side view, where `L` is the near wing). The wings follow
  the body and flap on their own (rotation and scale around the root). Like `armedRig`, it is a
  separate rig: creatures without wings keep their exact skeleton. Dracula uses it.
- **No legs (GRI-71):** Ragnaros keeps the humanoid rig (so the feet pivot, origin and Arcade body
  are the shared ones) but binds no part to the leg bones. His lower body is a column of lava bound
  to the `pelvis`, in three flows switched by pose effects (`tailA`, `tailB`, `tailC`, exactly one
  per pose), like the alternating lava rows of `ragnaros.svg`. The column ends on the feet line; the
  lava pool under it is a `shadow` part, translucent, so the ground rule does not count it. No
  `plantFeet`: there are no soles. His walk and channel loops follow the legacy rows tick by tick
  with few distinct poses (the rest ticks reuse the idle poses, as the SVG rows do), which keeps the
  atlas within the download budget.
  Nala (GRI-80), the naga archer, follows the same pattern: her waist pours into a serpent body on
  the `pelvis` (`hips`, always drawn) and a coil on the ground in the three steps of `nala.svg`
  (`tailA`, `tailB`, `tailC`, one per pose). In the back view the tail tip rises behind her, and in
  the side view the body trails back with a hump to the tail tip. The legacy coil went about two
  pixels below the feet line; the rig's coil stays on it.

## Flying creatures (GRI-59)

A creature that is always in the air keeps the ground contact every creature shares, so the game
places it, sorts its depth and sizes its body exactly like the others. Only its body leaves the
ground:

- **Rig:** `DRAGON_RIG` (`assets-src/creatures/rig/dragon.ts`), a small winged dragon. `root` and
  `shadow` stay on `HUMANOID_FEET`; every body bone hangs from `hover`, whose rest joints are already
  in the air. Wings have two segments (`wingL`/`wingTipL`, `wingR`/`wingTipR`), the tail three; the
  fire leaves the mouth at `fxMouth` (child of `head`, the bone the portrait follows).
- **Poses:** a wing beat lifts the body on the downstroke and lowers it on the upstroke, and the
  shadow shrinks as the body rises. Idle is hovering, walking is flying forward; attacks and the
  channel happen in the air. No `plantFeet`: the hind legs hang.
- **Locomotion:** the exporter entry declares `locomotion: { kind: "flying", minClearance }` (the
  clearance comes from the skin). Without it, a creature walks.
- **Ground rule of every frame** (`scripts/creature-rig/airborne.ts`, used by the exporter and the
  atlas tests): a flying creature keeps its lowest body pixel (alpha at least `OPAQUE_ALPHA`; the
  translucent shadow is not body) `minClearance` above the feet line and its shadow centered on the
  feet pivot. A frame that breaks the rule stops the export with the frame name and the missing
  pixels, and nothing is written.

Banguela is the first flying creature: a dragonling that spits fireballs.

## Fandral on the quadruped rig (GRI-69)

Fandral is the black cat of `fandral.svg` as the Druid of the Flame: a big black cat with burning
flames on his spine, neck, ears, tail and paws. He stands on the shared quadruped rig of Helyna's
forms, with the same pose library and the jaguar's anatomy as the model for his parts. His
silhouette is new on purpose (a standing big cat instead of the small sitting cat): `fandral.svg`
stays in `public/` for the side-by-side preview and the reversal.

- **Rig:** `proportionedQuadrupedRig("quadruped-fandral", FANDRAL_PROPORTIONS)`, a lean big cat a
  little longer and taller than the jaguar. The bones are those of `QUADRUPED_RIG`, so every pose of
  the library applies, and the feet pivot is `QUADRUPED_FEET`.
- **Poses:** `quadrupedActionPoses` (trot, claw swipe, bite, raised roar, the shared planted
  paws), drawn at `FANDRAL_SCALE` from the feet like the jaguar. The idle breath has six poses of
  its own, built with the same helpers (`quadrupedBreathPose`, `plantPaws`) and the same figure.
- **Fur** (`assets-src/creatures/fandral/parts/{defs,front,back,side}.svg`): the fur of
  `fandral.svg`, blue-black and lit from above, with a blue sheen along the back and the head so he
  reads on the dark arena; a darker belly and legs; the ember rune of the legacy sheet on the flank;
  fire eyes in dark sockets and glowing claws. The outline is the legacy `#05060a`.
- **Flames** (`parts/flames.svg`): see "Animated flames" below.
- **Effects:** `quadrupedSkin(name, outline, longTail, { fxSource })` takes the source of the shadow
  and effect parts. Fandral passes `parts/fx.svg`, with fire claws, a fire bite and the ring of fire
  of his casting. Helyna's forms keep the default `../rig/quadrupedFx.svg`.
- **Clips:** his own, at the frame counts, impact frames and row rates of `fandral.svg`:
  - idle: the 2-frame loop of the legacy row, with the same length, in 6 frames, so the flames
    change three times per breath;
  - walking 9;
  - attacking1 8, with the claw swipe landing on 5;
  - attacking2 6, with the bite landing on 4;
  - casting 7.
- **Portrait:** the face from the front view, in the first idle pose with its first flame phase. The
  rig has no `pelvis` bone for the default crop, so the skin sets `portrait.crop`.

### Animated flames

The atlas only holds pre-rendered frames, so a flame that moves is a flame drawn differently in each
frame. The engine already has what that needs: a part bound to an `effect` is drawn only while the
pose gives that effect a value above 0.

- Each flame (crest, mane, ears, tail flame, each paw) is a part of its own in the `fx` layer, on the
  bone of the fur part it burns on, and drawn right after it. It has three phases (`a`, `b`, `c`),
  bound to the effects `flameA`, `flameB` and `flameC`. The phases share the base of each flame
  tongue and change its height, lean and tips, so they flicker instead of blinking.
- `withFlamePhases(clips, poses)` (in the skin) is the only place that lights them. Each frame of
  each clip plays its own variant `<pose>@<phase>`, the pose plus one phase. Consecutive frames never
  share a phase, the loop's wrap included, and a pose held for several ticks becomes as many frames
  with the phase changing. The ticks and the impact frame do not change.
- Every played frame is unique, so the atlas grows. Fandral's is still far under the memory of the
  legacy sheet; its download is above the ~300 KB target, see `docs/evidence/gri-69/`.

Another creature with fire, water or smoke can reuse the pattern: parts in phases bound to effects,
and one function that lights them per frame.

## Skeleton family (GRI-38)

Skeleton, Armored Skeleton, Skeleton Archer, Assassin, Necromancer, Drainer, Pyromancer and
Cryomancer share the same LPC body with different gear. `assets-src/creatures/skeleton/skeletonFamily.ts`
holds what they share:

- `SKELETON_RIG`, the humanoid rig with skeleton proportions and no weapon bone;
- the bone parts in `assets-src/creatures/skeleton/parts/` (`defs`, `fx`, `front`, `back`,
  `side`): skull, rib cage over a dark hollow, spine, pelvis and limbs, plus the shadow and the
  bone dust of the channel loop;
- `SKELETON_PALETTE` and `SKELETON_OUTLINE`, sampled from `skeleton.png`;
- `skeletonPosture` and `skeleton(...)`, a stooped posture that every pose layers on;
- `skeletonIdle`, `skeletonWalk` (`SKELETON_WALK_STYLE`, short dry steps and a rattling skull) and
  `skeletonCast`, collected by `skeletonLoopPoses()`;
- `skeletonLoopClips()`: idle, walking and casting on the LPC timing.

A variant skin lives in `assets-src/creatures/<variant>/`. It composes the base this way:

- **Sources:** `skeletonFamilySources("sibling")` (`../skeleton/parts/*.svg`) plus its own gear
  file. The gear part ids must not collide with the family ids (`f-`, `b-` and `s-` plus the bone
  names, and the `sk-` definitions).
- **Parts:** `skeletonBoneParts(view)` plus its gear and strike parts.
- **Draw order:** `skeletonDrawOrder(view, { behind, torso, head, front })` puts the gear behind
  the body, over the torso, over the skull or in front of everything.
- **Poses:** its attack poses are layered over `skeleton(...)`, with `plantFeet` on lunges.
- **Rig:** `armedRig(SKELETON_RIG, hand)` when it holds a weapon (bow, dagger, staff).

The Skeleton (`skeleton.skin.ts`) is the unarmed member: a jab (LPC thrust row) and an overhead
claw swipe (LPC slash row), both landing on frame 5.

### Armored Skeleton (GRI-39)

The armored variant uses `armedRig(SKELETON_RIG, "handR")` and the Skeleton's clip sequence.
It supplies its own guard, thrust and cut poses. `aimWeapon` keeps the wooden shield upright and
turns the sword and its strike effects together. The plate, pauldron, greaves, shield and short
sword come from the walking and attack rows; even the incomplete LPC idle gets the full kit.
The atlas channel loop is for comparison. The instant Magic Shield still grants the shield and
locks mana until it breaks. Summons and bosses use the same texture and animations as normal
copies. Removing `armored_skeleton` from `RIG_ATLAS_MIGRATIONS` restores its original LPC sheet
through `rigAtlasVisualOrDefault`.

### Skeleton Archer (GRI-40)

| Source | Path |
|---|---|
| Skin, armed family rig and bow | `assets-src/creatures/skeleton_archer/skeleton_archer.skin.ts`, `parts/*.svg` |
| Atlas | `public/assets/spritesheets/monsters/skeleton_archer-rig.{png,json}` |
| Comparison and browser checks | [GRI-40](evidence/gri-40/README.md) |

The bow from the shoot row stays equipped even in idle and walk. The left hand carries it;
the right follows the string until release. Both shots share pickup, nocking and recovery.
The second cants the bow and leans into the release. Both use `LPC_SHOOT_ATTACK_ROWS`:
`extractLpcShootAnimations` applies that row to Skeleton Archer, Demonic and Laherce.
Skeleton Archer alternates per unit in both visuals. Only the atlas has the family casting
loop; Piercing Shot still launches immediately. Remove the migration entry to restore LPC.
The rig's bow flash marks the release. From launch the only visible projectile is
the original `Arrow` at its physical position in both visuals, even when a shield
intercepts it on the first Arcade step.

### Skeleton Cryomancer (GRI-45)

| Source | Path |
|---|---|
| Skin, poses and fitted clothing | `assets-src/creatures/skeleton_cryomancer/skeleton_cryomancer.skin.ts`, `parts/*.svg` |
| Atlas | `public/assets/spritesheets/monsters/skeleton_cryomancer-rig.{png,json}` |
| Comparison and browser checks | [GRI-45](evidence/gri-45/README.md) |

The hood, blue wrap, sleeves and boots come from the walk and spellcast rows, even in idle.
Both empty hands carry separate ice effects. The two gestures share the opening idle pose and
hold the charge before releasing on the last tick. `monsterPaths` receives `LPC_SPELLCASTER_ATTACK_ROWS`:
both `meta.legacy.attacks` point to the same row; there is no `meta.legacy.casting`.
Only the atlas has the family's channel loop. Frost Barrage does not wait for it.
`Skeleton.extractSkeletonSpellcast` applies the shared LPC row for the four skeleton casters.
Remove only the Cryomancer migration to restore its sheet through `rigAtlasVisualOrDefault`.

### Skeleton Assassin (GRI-41)

The Skeleton Assassin equips the same bones with a graphite hood, a belted coat,
boots and a dagger on `handR`. Its thrust and slash use the Skeleton clip timeline with
Assassin poses; their trails follow the weapon. The walk adjusts the pelvis from the lowest
sole corner in each view. Shadow Strike still hits on dash completion, independently of the
basic strikes and the fallback casting loop. See [browser evidence and reversal](evidence/gri-41/README.md).

### Skeleton Pyromancer (GRI-44)

| Asset | Location |
| --- | --- |
| Skin, gestures and flame phases | `assets-src/creatures/skeleton_pyromancer/skeleton_pyromancer.skin.ts`, `parts/*.svg` |
| Atlas | `public/assets/spritesheets/monsters/skeleton_pyromancer-rig.{png,json}` |
| Comparison and browser checks | [GRI-44](evidence/gri-44/README.md) |

The exposed horned skull, red mantle and dark clothing follow the Skeleton bones in all five actions.
`withFlamePhases` splits lit holds into deterministic hand FX without changing their duration.
Both gestures reference the single `LPC_SPELLCASTER_ATTACK_ROWS` spellcast. Doubling the ticks
and playback rate places release on 11/12 (the start of tick 11, equivalent to the start of 6/6)
and leaves one recovery tick. Only the atlas alternates gestures, per unit. `casting` is previewable
but does not gate Explosive Pumpkin. Remove just `skeleton_pyromancer` from `RIG_ATLAS_MIGRATIONS`
to restore the LPC sheet and the family's single `attacking` action.

### Skeleton Drainer (GRI-43)

| Source | Path |
|---|---|
| Skin, poses, black hood, violet mantle and soul effects | `assets-src/creatures/skeleton_drainer/skeleton_drainer.skin.ts`, `parts/{robes,souls}.svg` |
| Atlas | `public/assets/spritesheets/monsters/skeleton_drainer-rig.{png,json}` |
| Comparison, timings and combat | [GRI-43](evidence/gri-43/README.md) |

The Drainer wears the full spellcast outfit even in the incomplete LPC idle views. It shares
`Skeleton.extractSkeletonSpellcast` and `LPC_SPELLCASTER_ATTACK_ROWS` with the Cryomancer.
The two-handed release and one-handed sweep alternate per unit. Both launch Deathbolt from
the sprite origin on the last tick. `SkeletonDrainer.preUpdate` preserves the release on entry,
even after a long update. A later update in the second half of that same tick draws the opening
recovery pose without advancing or extending the animation. If that update crosses directly
into Life Drain, recovery covers just the first draw of the running casting loop. This also works for a single
shot followed by casting. Life Drain starts immediately; only the pose
waits for a pending shot. Reacquiring a target does not interrupt that shot or turn the
channel away from its original victim. The atlas loops `casting`; the LPC falls back to idle. Removing
the Drainer migration alone restores the original sheet via `rigAtlasVisualOrDefault`.

### Skeleton Necromancer (GRI-42)

| Source | Path |
|---|---|
| Skin, poses and clothing | `assets-src/creatures/skeleton_necromancer/skeleton_necromancer.skin.ts`, `parts/*.svg` |
| Atlas | `public/assets/spritesheets/monsters/skeleton_necromancer-rig.{png,json}` |
| Browser evidence | [GRI-42](evidence/gri-42/README.md) |

The hood, mantle, sleeves, robe and boots stay on the family bones throughout the loops.
`extractSkeletonSpellcast("variants")` maps both standard attack keys to the same spellcast row
as `monsterPaths` via `LPC_SPELLCASTER_ATTACK_ROWS`. The other skeleton casters keep one LPC key.
The Necromancer alternates locally on both visuals. Its hand wisps build up to the Deathbolt
release at the sprite origin. Summoning is immediate; the casting loop is only for atlas preview.
Removing its migration alone restores the original LPC through `rigAtlasVisualOrDefault`.

## Ymir, the frost giant (GRI-64)

`assets-src/creatures/ymir/` draws Ymir as the primordial frost giant. The identity diverges on
purpose from the werewolf of `characters/ymir.png` (the user asked for a frost giant after the
first version); the LPC sheet only gives the timing and stays for the reversal.

- **Silhouette:** `proportionedHumanoidRig` with very wide, dropped shoulders, a small head sunk
  between them and pushed forward in profile, long heavy arms and a wide stance (`YMIR_RIG`). The
  crown reaches near the top of the frame and the body fills its width; no `weapon` bone.
- **Look:** pale glacier-blue skin with deep-blue shading and ice cracks, faceted ice crystals on
  the shoulders and down the spine, a crown of icicles, cyan glowing eyes, a long frost-white
  beard and hair, a dark fur loincloth with an ice buckle, ice bracers and enormous fists.
- **Movement:** a giant's stride (`YMIR_WALK_STYLE`, flat soles through `plantFeet`); a straight
  punch that shatters ice on the fist (LPC thrust row); a double-fist hammer raised over the crown
  and slammed down, raising ice spikes from the ground (LPC slash row); the Freezing Nova channel
  with the arms flexed out inside a ring of frost, which `Ymir.castAbility` plays when the nova
  starts (only when the animation exists: the LPC sheet has no casting row). When a full mana
  bar starts the nova mid-attack, the clip waits for the attack to end, so its impact still lands;
  it is decided at the end of his next frame update (after a retarget's idle, if any) and plays only
  if he is alive and the wave is still expanding.
- **Ground effects:** the ice spikes are bound to the `root` bone, so the hunched slam (which
  rotates the torso) never sinks them below the feet line. Seen from behind, both strike effects
  sit above the crown and are drawn over the head.
- **Portrait:** `idle_0` in the front view, like every rig portrait. His arms reach the bottom
  corners of any smaller square, so the skin sets a 44 px crop (`YMIR_SKIN.portrait.crop`).

## Statikk, the golden swordsman (GRI-55)

`assets-src/creatures/statikk/` keeps the identity of `characters/statikk.png` and
`statikk_attacking.png`, which stay for the reversal.

- **Silhouette and look:** the armed humanoid rig of Arthas (`armedRig`, shoulders one pixel wider).
  A huge spiky golden hair rising well above the head, dark brown skin, cyan eyes, a golden
  breastplate banded in bronze, golden pauldrons, grey chainmail sleeves and skirt, and golden
  gauntlets, greaves and boots.
- **Kit:** the golden longsword (`weapon` bone) in every clip: a blade of about 20 frame pixels with an 8 px guard, long enough to read at 1x. The legacy walk already carries it, and
  idle and casting take it from there, held low at the side.
- **Movement:** a light duelist's step (`walkStyle`). The walk keeps flat soles through `plantFeet`
  and lifts the pelvis by half the bob, as Laherce does, so the stepping boot never crosses the feet
  line; the attack poses are planted too. Each
  rig attack keeps the frame count and impact of its row (`STATIKK_ATTACK_SHEET.rows`). `attacking1`
  (6 ticks) is the long sweeping cut: the sword rises, winds back and sweeps across the front, leaving
  a wide golden arc. `attacking2` (5 ticks) is the short hooked crescent: the blade is pulled low,
  cocked behind the hip and whipped up in a curling golden crescent. Both arcs are `fx` parts on the
  `root` bone, inside the 64 px draw margins and above the feet line.
- **Casting:** the legacy sheet has none. The atlas loop (preview only, since Guinsoo's Rage is a
  passive) holds the sword across the body while static sparks crackle along the blade.
- **Portrait:** `idle0` in the front view with the default crop, which already takes in the hair.

## Timing reference per legacy layout

The clips keep the timing of the visual they replace. `CreatureRigEntry.timing` comes from
`scripts/creature-rig/reference.ts`:

- **`SVG_TIMING_REFERENCE`:** read from `SvgSpritesheetLayout.ts`, the standard SVG creatures.
  A class that plays its casting at a rate of its own (`Lucio.playCastingAnimation`, at 14 fps with
  no repeat, GRI-79) shows it for the clip's frame count at that rate: its atlas casting has exactly
  the frame count of the SVG row, one pose per frame and no `hold`, so it lasts on screen as long as
  the SVG one (the clip's own frame rate only serves the preview).
- **`LPC_TIMING_REFERENCE`:** read from `LpcSpritesheetLayout.ts`, the legacy LPC sheets with 13
  frames per row. Their attacks land on the creature default impact frame, so the second attack
  lands later in the animation than on the SVG creatures. The default LPC layout has no casting row, so the
  new casting loop keeps the standard SVG cycle.
- **`lpcTimingReference(attacks)`:** keeps the LPC loop lengths and takes the attack timing from
  the rows the class actually plays. Demonic uses the LPC shooting row for both legacy attacks.
  Its atlas plays two distinct throws at that row's impact moment; the added casting clip is for
  the preview, and the monster's ability still runs on its own timing. Vania (`VANIA_ATTACK_ROWS`)
  and Frank (`FRANK_ATTACK_ROWS`) play the thrust row for both legacy attacks, so their atlas
  attacks land on that row's sixth frame.
- **`LPC_SPELLCASTER_TIMING_REFERENCE`:** `lpcTimingReference` over the spellcast row Megumin plays
  for both attacks (`LpcSpellcasterLayout.ts`), with a casting loop that keeps the shoot-row cycle
  of her sheet. `Mage` alternates the two atlas attacks and plays the original single attack when
  the LPC visual is active. Jadis and Banguela (GRI-59) use the same contract
  (`spellcasterCharacterPaths`); `Banguela` alternates his atlas attacks the same way, without
  drawing gameplay random numbers.
- **`LpcSpellcasterCharacter` (GRI-67):** Melo (`spellcasterCharacterPaths("melo")`) has the same contract
  and uses the same reference. `Mage` and `Melo` extend `LpcSpellcasterCharacter`
  (`src/game/creature/character/`), which owns the attack choice and the legacy row extraction;
  the next LPC spellcaster extends it instead of overriding `getAttackingAnimation` and
  `extractAttackingAnimation` again.
- The spellcasters' atlas JSON also names the row the class extracts as casting
  (`meta.legacy.casting`, the shoot row), so the preview's legacy column shows it in the casting
  row instead of an empty frame.
- **Reno's own attack row (GRI-61):** Reno's class played a single `attacking` on its own 64x64
  LPC sheet: the thrust row, with a later impact than the default. `LegacyClassAttacks.ts` declares
  that row once and passes it as both attack rows (`RENO_LEGACY_ATTACK_ROWS`), the same contract as
  Demonic's shooting row. Both bow shots of the atlas release at its impact moment, and the preview
  shows it on both legacy attack rows. The class plays the same row with the legacy visual. Its
  sheet is 64x64, so the GRI-57 pattern for larger attack sheets does not apply.

The game, the preview and the exporter read the same layout modules (and the same attack row).

### A class with its own attack animation (GRI-60)

The exporter only writes the five standard actions. A legacy class that played an attack of its
own (an `attacking` animation from one row, picked by an override of `getAttackingAnimation`) is
migrated by moving that row into the standard contract first:

- the class stops returning its single `attacking` key and returns one of the two standard keys,
  `attacking1`/`attacking2`. Keep a `getAttackingAnimation` override that alternates them per
  creature with `attackVariantAt` (`src/game/creature/AttackVariant.ts`, as in `Frank.ts`): do not
  fall back to the base choice, which draws the variant from the shared gameplay RNG
  (`Phaser.Math.RND`) and would shift the loot rolls on every attack;
- its `extractAttackingAnimation` (called only by the legacy sheet) builds both actions from the
  row and sets each impact frame with `setAttackAnimationImpactFrame`, so the legacy visual still
  plays the same single strike;
- the atlas brings two strikes of its own (they may differ) that land at the row's impact moment.

The row lives in a dependency-free module (`FrankAttack.ts`, `FRANK_ATTACK_ROWS`) shared by the
class and the exporter, which passes it as `characterPaths(name, "lpc", { attacks })`: the atlas
clips keep its impact moment and `meta.legacy.attacks` names it for the preview and the inventory.

### Attacks that extend past the logical frame (GRI-57)

Use the same 64×64 rig and feet pivot. For an attack whose art extends farther, declare a
`drawMargins` entry for that action in `CREATURE_RIGS`. Arthas uses a margin of 64 px on every
side for `attacking1` and `attacking2`: a 192×192 drawing area centered on the logical frame.
Idle and walking keep the ordinary drawing area. Casting does too, with one exception decided by
the owner (GRI-90, D2): Arthas raises Frostmourne over his head in his casting loop, so his
`casting` has the same 64 px margin. Lalatina, Freud and the next large-sheet creatures keep casting
inside the frame.

Author parts and poses in logical frame coordinates. The exporter checks the composed raster
including its outline and the transformed visible parts against the extended area, and mirrors
the entire area. It packs just the trimmed pixels. In the atlas, `sourceSize` stays 64×64;
`spriteSourceSize.x/y` are relative to the logical frame and may be negative. Phaser draws those
trimmed pixels at their offset. The sprite origin, initial frame, feet pivot and Arcade body stay
the same through the whole clip. Don't scale the attack down or add origin/body-offset hooks to
the atlas path. Verify the attack in combat under the renderer and graphics settings used by the
game, including creature glow, and verify that nothing visible drops below the feet line.

#### Standard for legacy attack sheets larger than the frame (owner decision, 16/12/2026)

The GRI-57 solution is **the** pattern for every creature whose legacy class plays its attack
from a separate sheet with frames larger than 64x64 (it overrides `extractAttackingAnimation` with
its own texture, origin and body offset). Arthas (GRI-57), Lalatina (GRI-66), Freud (GRI-68) and
Statikk (GRI-55, `STATIKK_ATTACK_SHEET`, a row per attack like Freud's) follow it; the next ones must
follow it too. Do not
shrink the swing into 64x64, do not export a single `attacking` action and do not invent another
variant.

1. **Sheet:** describe it in `src/game/creature/visual/LegacyAttackSheets.ts` (texture key, path,
   frame size, action, frames, impact frame, origin and body offset) and add it to
   `LEGACY_ATTACK_SHEETS`. The game, the preview and the exporter read this one description. When
   the class plays each attack from its own row of the sheet (Freud: `attacking1` from frame 52,
   `attacking2` from frame 1), declare them in `rows`, each with its frames and impact frame; read a
   row through `legacyAttackRow(sheet, action)`, never from the top-level fields.
2. **Class:** override only `protected get legacyAttackSheet()` to return that sheet. `Character`
   does the rest: with the legacy visual it extracts the sheet, uses its impact frame and swaps
   origin and body offset while it plays (the listener leaves with the sprite); with the atlas it
   alternates `attacking1` and `attacking2` per unit and the atlas sets their impact frames. A sheet
   with `rows` extracts both attacks from their rows, each with its own impact frame, and alternates
   them per unit in the legacy visual too. The variant is chosen without the gameplay generator
   (`Phaser.Math.RND`), so switching visuals never shifts loot or any other roll of the run. Remove
   the old `getAttackingAnimation`/`extractAttackingAnimation` overrides.
3. **Loading:** remove the sheet from `Preloader`. `SpritesheetCreatureVisualDefinition.character`
   preloads it for the legacy visual only, so the atlas page never downloads it.
4. **Exporter entry:** `lpcCharacterPaths(name, SHEET)` (atlas in
   `characters/<name>-rig.{png,json}`, legacy LPC sheet kept, timing from
   `legacyAttackTimingReference`, so both rig attacks land at the sheet's impact fraction, or each
   at its own row's fraction with `rows`; the loops keep the LPC timing and the new casting loop the
   SVG cycle) and `drawMargins: { attacking1: 64, attacking2: 64 }` when the swing reaches past the
   frame.
5. **Art:** the five standard actions; the two attacks are variants of the legacy swing, with at
   least two ticks of anticipation, the impact and a follow-through, and nothing below the feet
   line. With `rows`, each rig attack keeps the frame count and impact frame of its row. Follow
   what the class does, not only what the old sheet painted: Freud fights at range, so his rig is
   empty-handed and both attacks conjure a psychic dagger on the hand and release it on the impact
   frame (when `SoulKnife` spawns), with no slash trail. His draw margins stay, by this standard,
   but the throw fits inside the frame.
6. **Comparison and inventory:** the atlas JSON declares the sheet under `meta.legacy.attack` (with
   its `rows` when present), so the preview shows the legacy attack each rig variant replaces, at
   its real scale and with its original anchor, and the inventory adds the sheet (every played row)
   to the legacy texture memory, download and frames.
7. **Reversal:** both legacy textures stay in `public/`. Removing the entry from
   `RIG_ATLAS_MIGRATIONS` brings back the LPC visual with its sheet (`migratedCreatureVisual`), with
   no other edit.

## Character and monster atlases

| Kind and legacy layout | Atlas (written by the exporter) | Legacy visual (kept for the reversal) |
| --- | --- | --- |
| Character, SVG | `spritesheets/characters/<name>.{png,json}` | `spritesheets/characters/<name>.svg` |
| Character or form, LPC | `spritesheets/characters/<name>-rig.{png,json}` | `spritesheets/characters/<name>.png` (+ separate attack sheet when used) |
| Monster, LPC | `spritesheets/monsters/<name>-rig.{png,json}` | `spritesheets/monsters/<name>.png` |

The exporter and `JsonAtlasCreatureVisualDefinition.fromMigration` resolve the paths through
`rigAtlasPaths`. The preview uses `meta.creature` to group the atlas under the creature's name,
and `meta.legacy` to find the original sheet. The texture key is always the creature name, so the atlas and the legacy visual are
interchangeable. Only one of them is registered per page load.

## Adding the next creature (gradual migration)

1. Create `assets-src/creatures/<name>/parts/*.svg`. Draw one `<g id>` per part and view over the
   rest pose of its rig (see the Dranho, Iago and zombie files for the joints), plus the
   gradients.
2. Create `<name>.skin.ts`. It holds the rig (a variation, if needed), the parts, the draw order
   per view, the outline, the palette, the poses and the clips. Reuse the generic poses and clips
   with a style, or write your own with the same timing rules.
3. Add the creature to `CREATURE_RIGS` in `scripts/creature-rig/creatures.ts`, with
   `characterPaths(name, layout)` (`"svg"` or `"lpc"`) or `monsterPaths(name)` (LPC). Pass the
   shared attack rows to `monsterPaths(name, { attacks })` or `characterPaths(name, "lpc", { attacks })`
   when the creature plays nonstandard LPC rows (see Demonic and Laherce, both on the shooting row).
   If the legacy class attacks from its own sheet larger than 64x64, follow
   "Standard for legacy attack sheets larger than the frame" (`LegacyAttackSheets`,
   `lpcCharacterPaths(name, sheet)`, `drawMargins` and the `legacyAttackSheet` getter on the class).
   A character's forms (Helyna's bear and jaguar) are entries with `formOf` and
   `migrationPaths(form, "character", "lpc")` (no portrait), listed in the migration's `forms`.
4. Run `pnpm atlas:creatures --sheet /tmp/opencode/<name>` and inspect the sheets. Then run
   `pnpm atlas:creatures` and commit the PNG, the JSON and the inventory. Finish with
   `pnpm atlas:creatures --check`.
5. Add `{ name, kind, legacy }` to `RIG_ATLAS_MIGRATIONS` in
   `src/game/creature/visual/CreatureVisualMigration.ts`. Register the creature with
   `migratedCreatureVisual("<name>")` in `CharacterRegistry` or `MonsterRegistry`, or with
   `rigAtlasVisualOrDefault("<name>")` when the legacy visual is the registry default (an LPC sheet),
   so that removing the entry reverts it for good. A character replacing an SVG sheet registers with
   `rigAtlasVisualOrSvg("<name>")` (Rokmora, GRI-70, Jacrost, GRI-73, Melisandre, GRI-74, Silvia, GRI-76, Nala, GRI-80, and Lucio, GRI-79): `migratedCreatureVisual`
   throws once the entry is gone, which would stop the whole registry.
6. Compare it in `/preview/creature-<name>` (legacy | atlas) and in `/preview/creature-pilotos`
   (every atlas side by side). Then run `pnpm test`.
7. Characters only: export the portrait from the same rig and review it at the UI sizes (see
   "Portraits"). A migrated character with its old portrait is not finished.

Migrate one creature per change, so each one can be reviewed and reverted on its own. The
migration criteria and the measurements of the pilots are in `docs/evidence/gri-36/README.md`.

### Shapeshifting and quadrupeds

Helyna has three atlas pages: `helyna-rig`, `druid_bear-rig` and `druid_cat-rig` (the jaguar).
`rigAtlasPaths` is shared by the exporter and the game so the original LPC PNGs stay available.
The two animals declare `formOf: "helyna"` in the exporter and atlas metadata. The preview shows
each page beside its own LPC sheet. Only Helyna exports a portrait.

`ShapeshiftCreatureVisualDefinition` loads the main visual and its form textures together. Each
form keeps its own animation keys and impact frames. The debug menu's Helyna switch selects a
single visual family for all three textures and her portrait on reload. Form names are never
saved as separate choices, and the run save format is unchanged.

The reusable quadruped rig has two spine sections, a neck and jaw, articulated forelegs and hind
legs, and a segmented tail. Author the side view facing left, the front view with the head and
forelegs closest to the camera, and the back view with the rump and tail closest. The ground pivot
is shared with the humanoids. `quadrupedPoses.ts` supplies the diagonal gait, paw alignment and
layered attack and roar poses; each animal tunes its own gait and the amount of lift and reach.
`quadrupedActionPoses` also takes a figure `scale` (applied to the `root` bone of every pose, so the
animal grows from the feet and paws, shadow and ground line stay put) and an `fxInset` that pulls the
claw and bite effects toward the body. Use the scale for an animal shown at 1x in the game that must
read larger without changing its in-game scale or hitbox (the jaguar, `DRUID_CAT_SCALE`); the bear
is drawn smaller instead and scaled by the game.

## Portraits

Every character has a portrait (`public/assets/portraits/<name>.webp`, 64x64). `CharacterAvatar`
shows it at 20 to 48 px: shop, bench, tavern, Recount and record history. Once a character plays a
rig atlas, its old portrait no longer matches it. For example, the old Dranho portrait has brown hair
and no hood, while the atlas Dranho wears the purple hood. So migrating a character also renews its
portrait.

### Recommendation: export the portrait from the rig (16/12/2026)

The portrait of a rigged character is rendered from the same rig sources as its atlas. It is not
drawn as a separate SVG (`docs/svg-portraits.md`) and not generated by an image model (Codex CLI or
any other).

Evaluation with Dranho, Iago and the zombie (16/12/2026):

| | Export from the rig | Codex CLI (`codex exec` with an attached image) |
| --- | --- | --- |
| Identity | Same parts, palette, face and weapon as the sprite, by construction | Faithful only when the rig render is attached as reference; it then redraws that render. From text alone it draws its own version of the character |
| Quality at 64x64 | Clean vector parts rendered at about 2x their sprite scale (crop of 24 to 34 frame pixels), with the same 1 px contour as the atlas | A little more finish: stronger outline, crisper eyes |
| At the UI sizes (20 to 48 px) | Readable | No visible difference from the rig export |
| Reproducible | Yes: deterministic, regenerated with the atlas and compared by `--check` | No: every run draws something different. Each image needs a manual review and has to be redone whenever the skin changes |
| Cost and dependencies | `sharp`, already used by the exporter, milliseconds per portrait | One model call per image (about 1 min), a 1254x1254 PNG to reduce, and a transparent background to verify |

Conclusion: export from the rig. Codex only adds a finish that does not show at the UI sizes, and it
loses determinism. It may still help offline as a visual reference while drawing a skin, but its
images never go into the repository.

### How the export works (implemented once, then reused; GRI-87)

The export lives in `scripts/creature-rig/portrait.ts` and runs for every `CREATURE_RIGS` entry with
a `portraitPath` (the character path helpers set it to `portraits/<name>-rig.webp`, the same path the game
resolves with `rigPortraitPath`). The exporter logs the pose and crop of each portrait.

- **Pose and view:** the first pose of the `idle` clip, in the `front` view (`down`). A skin may set
  its own portrait pose with the same parts and palette, for example a weapon raised next to the face
  (the highlight the portrait guide allows): `skin.portrait.pose`, a pose name of the creature's
  pose library.
- **Crop:** a square in frame pixels, centered on the `head` joint. It starts 1 px above the top of
  the silhouette and goes down to about 95% of the distance to the `pelvis` joint (head, shoulders
  and chest). The square is rounded to whole frame pixels. A skin may override it when its build
  needs it (hunch, large helmet or hood, wide weapon): `skin.portrait.crop = { x, y, size }`. Iago
  sets one because his wide haori sleeves reach the bottom corners of the default crop.
- **Render:**
  - compose the frame SVG with that square as `viewBox` (`composeFrameSvg`);
  - rasterize it at 4x and reduce it to 64x64 (lanczos);
  - paint the 1 px contour from the `body` layer (`outlineMask`, `applyOutline`);
  - shadow parts are left out; effects (`fx`) stay;
  - keep the background transparent (RGB zeroed where alpha is 0) and write lossless WebP;
  - refuse an empty portrait and one whose corners are painted (the round avatar cuts them).
    Then set a portrait crop or pose in the skin.
- **Extra detail:** the portrait may add parts that exist only in the portrait, such as eye
  highlights or face shading. They are drawn over the `head` bone with the skin palette and never
  contradict the sprite (`docs/svg-portraits.md`, "Consistencia com a Criatura"). They are
  listed in `skin.portrait.parts` (front view, `head` bone, `body` or `fx` layer), with their art
  in the skin sources, and drawn after the view's draw order.
- **Output and reversal:**
  - the rig portrait is written as `portraits/<name>-rig.webp`;
  - the legacy `portraits/<name>.webp` stays for the reversal, as the legacy sheet does;
  - `CharacterAvatar` takes the path from `characterPortraitPath` (`CreatureVisualMigration.ts`),
    which follows the migration choice (`RIG_ATLAS_MIGRATIONS` and the debug menu switch), so the
    legacy visual also shows the legacy portrait. The avatar and the registries share the same
    choice, read once per page load (`pageLegacyCreatureVisuals`): a change made in another tab
    reaches the sprite and the portrait together, on the next reload.
- **Commands:**
  - `pnpm atlas:creatures` also writes the portraits of the rigged characters;
  - `--check` also compares them, pixel by pixel after decoding (not the WebP bytes), and fails
    when one is missing;
  - `--sheet` adds `<name>-portrait-4x.png` (nearest, over a checkerboard) and
    `<name>-portrait-sizes.png` (legacy portrait above, rig portrait below, at 64, 48, 35, 30 and
    20 px and in the round 48 px avatar, over the avatar background).

  Monsters have no portrait: only characters use `CharacterAvatar`.
- **Review:** look at the portrait at 64x64 and at the UI sizes: 48, 35, 30 and 20 px, plus the
  circular avatar of the record history, which cuts the corners. The face stays centered and
  readable, and nothing important sits in the corners.

### Antonio (GRI-81)

The ant uses a proportioned humanoid with two hinged mandibles under `head`. His first strike
sweeps both claws; the second snaps the mandibles shut. The slash follows `fxHand` and the
venom and sparks follow the head. The seven casting frames play once at the rate selected by
`Antonio.playCastingAnimation`; eggs, healing and antlings still run immediately in combat.
The frontal idle crop includes the antennae. `rigAtlasVisualOrSvg` restores the SVG when the
migration is removed, and `characterPortraitPath` restores the old portrait with it.
See [the comparison and combat measurements](evidence/gri-81/README.md).

## Reverting a creature

- **Locally (comparison, debug):** in the debug menu, "visual anterior (pilotos do rig)" has one
  switch per migrated creature. The switches only work while the player can prepare
  (`Game.canPrepare`), which excludes the idle frame before the last battle's outcome is applied.
  They are also off while a soak or crowd session is running. Applying saves the team and the
  progress in one confirmed transition. Only when the run reached the storage does it write the
  choice under `legacy-creature-visuals` and reload the page; otherwise nothing is switched and
  the panel shows why. After the reload, "Continuar" resumes the same run. This
  key is outside the run keys. Saves never store the visual (only names, ids, levels, items and
  positions), so neither switching visuals nor reverting changes or migrates a save.
- **For good:** remove the creature from `RIG_ATLAS_MIGRATIONS` and register it with its legacy
  visual again (`SvgSpritesheetCreatureVisualDefinition.character(name)`, or the default LPC
  sheet for a monster). Its legacy file never left `public/`. The rest of the catalog is not
  affected. A character that replaced an SVG sheet and is registered with `rigAtlasVisualOrSvg(name)`
  (Rokmora, GRI-70, Yue, GRI-72, Jacrost, GRI-73, Fandral, GRI-69, Robilton, GRI-75, Melisandre,
  GRI-74, Clover, GRI-77, Saulo, GRI-78, Silvia, GRI-76, Nala, GRI-80, Maricuri, GRI-82,
  Edno, GRI-85, Lucio, GRI-79, and Antonio, GRI-81)
  registers its SVG sheet again on its own, so removing the entry is the whole
  reversal and the registry never throws. A creature registered with `rigAtlasVisualOrDefault(name)` (the skeleton, Dracula, Megumin, Vania, Chichi, Reno, Banguela, Frank, Rukia, Melo and Grok) falls
  back to the default sheet on its own, so removing the entry is the whole reversal. Dranho and Iago,
  registered with `migratedCreatureVisual`, still need that register call changed. An LPC character with
  a separate legacy attack sheet (Arthas, Lalatina) does the same: `migratedCreatureVisual` falls
  back to the LPC character definition, with its attack sheet, when the migration entry is removed,
  so the character register call can stay as is. A shapeshifting character (Helyna) is registered
  through `shapeshiftCharacterVisual(name, forms)`, which plays the full LPC visual (the character
  and every form sheet) when the entry is gone, with the legacy portrait. Characters whose legacy
  visual is an SVG sheet (Rokmora, Ragnaros, Melisandre, Clover, Saulo, Silvia, Nala, Maricuri, Edno, Lucio, Antonio) are registered through `rigAtlasVisualOrSvg(name)`:
  removing the entry is the whole reversal.

## Scale changes on the feet line

The atlas JSON declares the feet row (`meta.feet`); the game hands it to the creature
(`setVisualFeetRow`). A visual scale change, such as the skeleton's Slam, keeps the feet on the
ground through `Creature.anchorScaleOnFeet`. The origin follows the scale and the body offset
compensates it, so the position, the body and the hitbox stay where they would be without the
anchoring (`src/game/creature/visual/FeetAnchor.ts`). Legacy sheets declare no feet row and keep
scaling around the origin.
