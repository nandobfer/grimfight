# 2D creature rig and atlas export

Remulo's atlas includes `gel_<visual>_<direction>_<phase>` frames sampled from playable casting clips, including form variants. The exporter converts the donor pixels to translucent turquoise while preserving the frame geometry. These extra frames do not change the original clips. A donor rig change can require regenerating Remulo as well.

`assets-src/creatures/uriel/uriel.skin.ts` extends the humanoid rig with six wing joints and a shared two-handed weapon. The same front resting pose supplies the portrait. Regenerate with `pnpm atlas:creatures --only uriel` and compare with `--check`.

**Godric (GRI-268).** `godric` and `godric_fervor` share the same pose library, frame names, pivot and attack timings. Export both after editing the two-handed grip. The lit sword and trails follow the blade bone. Runtime swaps textures on animation start and frame changes without restarting the attack. [Sheets and recordings](evidence/gri-268/README.md).

### Cássio

`assets-src/creatures/cassio/` shares Vania's hand joints, walk and crossbow release. Its own hood, veil, stole, rosary and ceremonial knife are drawn in the three rig views. The casting clip extends the knife arm independently of the bow. The portrait uses the front idle pose. See [GRI-269](evidence/gri-269/README.md).

### Dragon’s Lair

The kobolds use the expedition skeleton. `rig/lair.ts` extends it for the drake and elder dragon, with independent wing, tail and jaw joints. Leg bones follow the root so breathing does not move the feet. The casting clip drives separate ember layers by frame index. Check the silhouette and floor contact in `PilotAtlases` after exporting.

The A13 expedition rig combines directional parts for `celestial_sentinel`, `solar_construct`, `abyssal_crawler`, `void_watcher`, `seraph` and `devourer`. The crawler shares the articulated leg cycle. The two bosses use paired animated appendages. Both modes play the same atlases.

`assets-src/creatures/rig/expedition.ts` builds the ice elemental, glacial guardian, forest wolf, forest spider and ancient ent from their individual `parts.svg` files. The side view faces left; the exporter mirrors it for right. The shared clip clock and the ground pivot are checked by `PilotAtlases.test.ts`.

The rig is the sole source of creature sprites and portraits. Author vector parts, skeletons, poses and clips offline. The browser plays exported frames; it does not solve the skeleton. See the generated [inventory](evidence/gri-36/inventory.json) for the current roster, files and sizes.

## Adding a creature

Before drawing, inspect Godric (GRI-268, commit `52a00a9b`): `assets-src/creatures/godric/godric.skin.ts`, `parts.svg` and `docs/evidence/gri-268/`. Before delivery, compare the portrait and the front, back and side views at 1× and 4× in idle, walking, both attacks and casting. Check weapon contact through windup, impact and recovery.

1. Register its class and its stable texture key in the corresponding registry and `src/game/creature/visual/CreatureRigCatalog.ts`. Choose the actual filename stem explicitly. List each transformation under its owner and declare its `formOf`. Summons and split clones reuse their registered species.
2. Add the skin, parts and poses in `assets-src/creatures/` and an entry in `scripts/creature-rig/creatures.ts`. Reuse the closest anatomy. Keep the same equipment across actions. A character gets a portrait; a monster or transformation does not.
3. Set the timing profile and record the independent playback contract in `scripts/creature-rig/reference.ts`: ticks, fps and one-based impact for each action. Keep per-unit attack selection independent of geometry. Do not change the sequence of gameplay random draws.
4. Export, check the inventory, test and inspect `/preview/creature-<name>` at game scale and enlarged. Check all directions, release and recovery, feet, hitbox and the round portrait. `/preview/creature-pilotos` compares rigs.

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
- **Proportion:** Godric is the primary artistic reference for new characters. Keep the shoulder line visible around the head, with enough room for the torso, articulated arms and grounded boots. Adapt the anatomy to the character's species, age and personality. The
  feet touch the ground on the shadow center of the standard rig (32, 56). A custom pivot is supported: Jacrost stands at (32, 58), so `JACROST_RIG` is the humanoid
  rig lowered by 2 px, its part art moves with it and its entry declares `JACROST_FEET`.
- **Silhouette:** one strong shape per creature (Dranho: pointed hood, robe flaring toward the
  hem, flared sleeves). Limbs stay readable against the body in every action.
- **Contour:** the exporter adds a 1 px contour in the palette's outline color around the
  silhouette (`body` parts). Effects (`fx`) and the shadow get no contour, so halos stay soft.
- **Palette:** few hues, each with light, mid and dark values. Light comes from the upper left,
  with gradients from light to dark. Dranho keeps his identity (owner decision D3, 15/12/2026):
  purple robe and hood, gold runes and trim, arcane glow on the hands. The GRI-36 pilots also keep
  theirs. Iago has the navy haori, cream inner robe, red sash, dark hakama, high ponytail and
  katana of Iago. The zombie has the pale dead skin, red wounds and torn rags of
  Zombie. Dracula keeps the silver spiky hair, pale skin, blue eyes, black coat over a red
  vest, red cape and black bat wings of Dracula. Rokmora (GRI-70) keeps the grey stone body
  with dark cracks, big round head, long rust beard, brown-grey trousers and the gnarled staff with
  a forked head and a violet crystal of Rokmora, plus the violet star ring of its casting.
  Yue (GRI-72) keeps the brown skin, pink
  fringe and curly side buns, green robe with a light green collar, brown belt pouches, brown boots
  and wooden staff with a pink orb of Yue; her pose magic is pink (spark on the strikes, ring
  and star while channeling).
  Jacrost keeps the spiky white hair, pale
  skin, pearl-white tunic with blue-grey shading and open sleeves, gold belt, brown shoes and cyan
  frost magic of Jacrost, including the cyan casting shadow of his attacks and channel.
  Ragnaros (GRI-71) keeps the angular basalt head with a crown of flame horns, the basalt torso
  cracked with lava around a magma core, the shoulder flames, the magma fists and the lava hammer
  Sulfuras of Ragnaros.
  Grok (GRI-54) keeps the pale bare skin and stocky bare torso, the blue eyes, the golden hair
  colour, the baggy brown shorts with a dark rope belt, the bare feet and the pale slash sweep of
  Grok. On the owner's request his rig has its own weapon and hair: a hatchet in each hand and
  a barbarian mohawk (shaved sides, spiked crest from brow to nape) instead of the knife and the
  swept lock of the sheet.
  Robilton (GRI-75) keeps the grey hair and beard, peach face, purple leather coat with the dark
  chest plate, violet trim and diamond rune, dark legs, and the dark wood bow with a lavender string
  and violet arrow rest of Robilton, carried on screen right from the front and on screen left
  from behind and in profile; his arcane arrows and the small, medium and large charges come from it.
  Melisandre (GRI-74) does not copy Melisandre: she follows her inspiration, the red priestess
  of Game of Thrones (owner decision, plan v2). Slender adult build (`MELISANDRE_RIG`: narrower
  shoulders and hips, longer neck and arms), porcelain skin, a stern face, long straight auburn hair
  parted in the middle, a crimson gown with a narrow deep neckline, bell sleeves and a long flowing
  skirt, a ruby choker and a wine-dark cloak; her fire keeps the poses of the clips (casting
  shadow, fireball, ruby flare, flames).
  Clover (GRI-77) keeps the copper skin with drawn muscles, the dark red hair, the black trousers
  with leather foot wraps and the black greatsword with a red vein of Clover, plus the dark
  slash of his strikes and the red ground crack of his channel.
  Saulo (GRI-78) keeps the adult bald head with pale skin, dark respirator mask and smoked lenses,
  graphite and black suit, glowing green reservoir with valve and hose, and translucent green vapor
  of Saulo and his portrait. The cylinder rides the torso; the hose stays connected through
  the leaning walk and all actions. The vapor lives in the `fx` layer in three deterministic phases
  (`mistA`, `mistB`, `mistC`), never drawing from the gameplay RNG.
  Silvia (GRI-76) does not copy the shapes of Silvia: she follows her inspiration, the chain
  matriarch, a veteran jailer (owner decision, plan v2). She has an adult, robust build
  (`SILVIA_RIG`: broad shoulders, a visible neck, longer arms) and a stern face. Her very dark purple
  hair is pulled back into a thick ponytail. She wears a dark violet tunic and laced corset with a
  purple trim, a leather belt, black pants and dark leather boots. Each forearm has an iron bracer
  with a chain coiled over it, and a chain hangs from each fist. From Silvia she keeps the
  palette, the kit and the violet pose magic: the chain whip and its impact flash, and the growing
  orb and sparks while channeling.
  Nala (GRI-80) keeps the green scaled skin, the pale belly scutes, the yellow serpent eyes, the
  black hair with the high ponytail, the dark green leather top with its band, the serpent coil she
  glides on, the wooden bow and the venom burst and orb of Nala. Her build and face follow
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
  the short jab rises while the heavier strike drives forward. The seven casting ticks play
  once at the class rate; the projectile barrier remains a separate `EdnoSpectralShield`.
  See `assets-src/creatures/edno/edno.skin.ts`, `characters/edno.{png,json}`,
  `portraits/edno-rig.webp` and [the comparison and reversal](evidence/gri-85/README.md).
  Lucio (GRI-79) keeps the palette and kit of Lucio (bone skull, dark green hood with a purple
  rim, long green robe with a purple sash and collar that hides his feet, dark green sleeves with bone
  hands, the black hooked staff with a green orb rimmed in purple, and the green and purple magic
  that grows in three steps on the upper staff through his attacks and casting), but not its round,
  friendly face: he follows his inspiration, a gaunt plague lich (`LUCIO_RIG`: narrower shoulders and
  hips, the head higher and a little forward, long arms), with a narrow skull deep in a tall pointed
  hood, sunken slanted sockets with a green ember and no highlight, a straight row of teeth, long bony
  fingers, and flowing cloth with tattered pointed hems instead of boxy shapes.
- **Face and maturity (owner feedback, GRI-74):** study Godric's brow, eye shapes, cheek shadows and defined jaw. Reject unintended childlike proportions. A big round head,
  big eyes with white highlights, a smiling mouth or blushed cheeks make every character look like a
  child. Before drawing, name the character's inspiration (when it has one) and match its age, build
  and expression to it: adults get adult proportions (a variant of the rig through
  `proportionedHumanoidRig` when the generic one reads childish) and an expression that fits the
  personality (a stern priestess has level brows slanting to the center, narrow eyes and a straight
  mouth). Review the face at 4x in every view and the portrait at the UI sizes before exporting.
- **Drawing parts:** study Godric's edge highlights, dark contact shadows, layered cloth and metallic gradients. Give gloves a clear grip and articulate sleeves around the elbow.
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

1. It checks each action against the timing profile, validates integral positive holds and verifies the expanded frame counts, rates and impact indices against `RIG_PLAYBACK` in all four directions.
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
4. It writes the PNG, JSON and character portrait and updates the inventory on a complete export.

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

`meta.creature` identifies the entry and `meta.formOf` identifies the owner of a transformation. The preview pairs JSON and PNG by stem.

## Variations: proportions, weapons and movement (GRI-36)

Follow Godric's approach to custom anatomy: place the weapon grip for each pose, then solve the arms to meet it. Keep the timing contract independent of the pose library.

The humanoid rig is reused for creatures of other builds and weights without touching the
skeleton or the poses other creatures were exported with.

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

### Animated flames

Uriel uses the `radiance` pose weight for the halo, armor and halberd. Each overlay follows its original bone, while the six wing highlights are painted directly on their feather groups. Keep the attack holds and cast contact independent of these layers. Export the portrait with the atlas.

The atlas only holds pre-rendered frames, so a flame that moves is a flame drawn differently in each
frame. The engine already has what that needs: a part bound to an `effect` is drawn only while the
pose gives that effect a value above 0.

Another creature with fire, water or smoke can reuse the pattern: parts in phases bound to effects,
and one function that lights them per frame.

## Skeleton family (GRI-38)

A variant skin lives in `assets-src/creatures/<variant>/`. Reuse the family skeleton and layer equipment on its bones. Keep the same kit in every view, including idle. Each species registers its own texture and playback contract.

### Attacks that extend past the logical frame (GRI-57)

Use the same 64×64 rig and feet pivot. For an attack whose art extends farther, declare a
`drawMargins` entry for that action in `CREATURE_RIGS`. Arthas uses a margin of 64 px on every
side for `attacking1` and `attacking2`: a 192×192 drawing area centered on the logical frame.
Idle and walking keep the ordinary drawing area. Casting does too, with one exception decided by
the owner (GRI-90, D2): Arthas raises Frostmourne over his head in his casting loop, so his
`casting` has the same 64 px margin. Lalatina, Freud and other wide attacks keep casting
inside the frame.

Author parts and poses in logical frame coordinates. The exporter checks the composed raster
including its outline and the transformed visible parts against the extended area, and mirrors
the entire area. It packs just the trimmed pixels. In the atlas, `sourceSize` stays 64×64;
`spriteSourceSize.x/y` are relative to the logical frame and may be negative. Phaser draws those
trimmed pixels at their offset. The sprite origin, initial frame, feet pivot and Arcade body stay
the same through the whole clip. Don't scale the attack down or add origin/body-offset hooks to
the atlas path. Verify the attack in combat under the renderer and graphics settings used by the
game, including creature glow, and verify that nothing visible drops below the feet line.

### Shapeshifting and quadrupeds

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

Compare with Godric's portrait at actual UI sizes. Frame the face, shoulders, upper armor and identifying equipment together. Adjust the crop to the individual silhouette.

The export lives in `scripts/creature-rig/portrait.ts` and runs for every `CREATURE_RIGS` entry with
a `portraitPath` (the character path helpers set it to `portraits/<name>-rig.webp`, the same path the game
resolves with `characterPortraitPath`). The exporter logs the pose and crop of each portrait.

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
  contradict the sprite. They are
  listed in `skin.portrait.parts` (front view, `head` bone, `body` or `fx` layer), with their art
  in the skin sources, and drawn after the view's draw order.
- **Output:** `CharacterAvatar` uses the catalog path `portraits/<name>-rig.webp`.
  Monsters have no portrait: only characters use `CharacterAvatar`.
- **Review:** look at the portrait at 64x64 and at the UI sizes: 48, 35, 30 and 20 px, plus the
  circular avatar of the record history, which cuts the corners. The face stays centered and
  readable, and nothing important sits in the corners.

## Scale changes on the feet line

The atlas JSON declares the feet row (`meta.feet`); the game hands it to the creature
(`setVisualFeetRow`). A visual scale change, such as the skeleton's Slam, keeps the feet on the
ground through `Creature.anchorScaleOnFeet`. The origin follows the scale and the body offset
compensates it, so the position, the body and the hitbox stay where they would be without the
anchoring (`src/game/creature/visual/FeetAnchor.ts`).


## Trono Infernal e Necrópole · GRI-187

Bruto Infernal, Espectro, Arquidemônio e Lich usam peças por espécie em `assets-src/creatures/` e a anatomia de expedição. Verifique o apoio e a margem dos chifres, da cauda e das almas orbitais em todas as direções após `pnpm atlas:creatures`.

## Luna

Luna usa uma anatomia própria em `luna/luna.skin.ts`, peças comuns em `luna/body.svg` e equipamentos por forma. As mangas ligam ombro, cotovelo e empunhadura. O encaixe da flecha segue a mão que puxa a corda. Ao mudar as lâminas ou poses, atualize as pontas por vista e grave `trailSvg(lunarRig("luna_warrior").poses)` em `luna_warrior/trails.svg` antes da exportação. O retrato vem da Sacerdotisa.

Na Guerreira, `strikes` e `profile` descrevem guarda, transferência de peso e empunhaduras. `trails` interpola a translação do punho e a rotação da arma pelo arco curto entre poses. A ponta transformada delimita a fita, que afina e perde a cauda no acompanhamento. O corte descendente e o ascendente usam mãos diferentes; a abertura do Eclipse parte da pose cruzada e usa as duas. Confira a oclusão do braço distante de perfil e dos dois braços de costas. O setor na arena pertence ao FX Rig.

## Silvano (GRI-264)

Os rigs `silvano` e `pastor_raven` usam `assets-src/creatures/rig/expedition.ts`. O recorte do retrato do mestre fica na skin.

O corvo usa o contrato de voo do exportador em todas as poses: o corpo fica acima da linha de contato e a sombra permanece no pivô.

`pastor_bear` e `pastor_wolf` usam o esqueleto quadrúpede da Helyna com peças próprias em `parts/`. O urso reproduz a marcha da transformação e o lobo usa trote, focinho alongado e cauda segmentada. A escala é aplicada nas poses sobre o pivô dos pés. As margens também cobrem o focinho e a cauda durante repouso e caminhada; o quadro lógico e a escala física permanecem os mesmos.

## Neryssa — Maré da Vida (GRI-262)

`assets-src/creatures/neryssa/` usa as juntas superiores do humanoide e acrescenta cabelo, cauda, cajado e pérola. A onda integra a camada de sombra. A vista direita espelha a esquerda. A morte usa a pose de queda comum do jogo com dissipação aquática. O retrato vem da pose frontal.

## Bolor

`assets-src/creatures/bolor` usa a articulação do braço esquerdo como marreta. As poses de golpe e de conjuração admitem margem de desenho. Cabeça, colônia dorsal e tronco usam camadas distintas; o canal `bloom` acende o micélio. Retrato e atlas saem da mesma pele.

### Abel

A corrente liga o punho resolvido pelo esqueleto à esfera, com arco próprio para cada ataque e direção. A altura da esfera reserva espaço para as pontas e o contorno do mangual acima da linha dos pés. Depois de alterar as poses, execute `pnpm exec node scripts/creature-rig/abel-anchors.ts` e `pnpm atlas:creatures`. O primeiro comando calcula as posições locais por quadro para as camadas persistentes; o segundo gera o atlas e o portrait.

## Legião dos Caídos (GRI-266)

Maximus mantém o rig humanoide armado e os ataques originais. No clipe `casting`, a abertura reúne gládio e escudo, a pose intermediária sustenta a guarda e as poses finais apontam a espada. O controlador usa os quadros do atlas por direção. `pnpm atlas:creatures --only maximus --check --sheet docs/evidence/gri-266` confere o retrato e as poses. Ao alterar o rig, exporte também o conjunto completo para atualizar o inventário.

### Kirido — GRI-272

`assets-src/creatures/kirido/kirido.skin.ts` compartilha articulações, pés, chaves de quadro e cadência entre `kirido` e `kirido_dual`. Eclipse e Aurora têm articulações próprias. A troca preserva a fase do ataque; a transição e a defesa usam uma camada independente. Somente a forma principal gera o portrait. Veja a [comparação com Godric](evidence/gri-272/rig/comparison.png).

### Filomena (GRI-275)

As formas de Filomena usam o esqueleto articulado de aranha e peças próprias em `assets-src/creatures/filomena/`. O desenho da Rainha tem torso e cabelo direcionais. As formas usam a mesma sequência de nomes de quadro para preservar a fase na troca de textura. Apenas a forma inicial gera portrait.

## Serginho

As formas `serginho` e `serginho_assimilated` compartilham poses, nomes dos quadros e impactos. A troca de textura acompanha a animação atual. Veja a comparação com Godric em [GRI-273](evidence/gri-273/README.md).
