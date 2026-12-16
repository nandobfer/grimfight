/** Creatures exported by `pnpm atlas:creatures`: rig, skin, timing reference and output paths. */
import { DRANHO_SKIN } from "../../assets-src/creatures/dranho/dranho.skin.ts"
import { HUMANOID_FEET, HUMANOID_RIG } from "../../assets-src/creatures/rig/humanoid.ts"
import { HUMANOID_POSES } from "../../assets-src/creatures/rig/poses.ts"
import { IAGO_POSES, IAGO_RIG, IAGO_SKIN } from "../../assets-src/creatures/iago/iago.skin.ts"
import { ZOMBIE_POSES, ZOMBIE_RIG, ZOMBIE_SKIN } from "../../assets-src/creatures/zombie/zombie.skin.ts"
import { SKELETON_POSES, SKELETON_RIG, SKELETON_SKIN } from "../../assets-src/creatures/skeleton/skeleton.skin.ts"
import { RENO_POSES, RENO_RIG, RENO_SKIN } from "../../assets-src/creatures/reno/reno.skin.ts"
import { rigAtlasPaths, rigPortraitPath, type LegacyVisualLayout } from "../../src/game/creature/visual/CreatureVisualMigration.ts"
import { legacyClassAttack } from "../../src/game/creature/visual/LegacyClassAttacks.ts"
import type { AtlasLegacyVisual } from "./atlasJson.ts"
import type { ClipTimingReference } from "./clips.ts"
import { legacyClassAttackTimingReference, TIMING_REFERENCES } from "./reference.ts"
import type { Point, PoseLibrary, RigDef, SkinDef } from "./types.ts"

/** Which game factory loads the atlas: `JsonAtlasCreatureVisualDefinition.character` or `.monster`. */
export type CreatureRigKind = "character" | "monster"

export interface CreatureRigEntry {
    name: string
    kind: CreatureRigKind
    rig: RigDef
    skin: SkinDef
    poses: PoseLibrary
    /** Directory of the skin sources, relative to the repository root. */
    skinDir: string
    /** Ground contact every frame must keep (feet pivot). */
    feet: Point
    /** Sprite origin the game sets on creatures (`Creature` uses 0.5, 0.75). */
    origin: Point
    /** Output paths relative to public/assets. */
    texturePath: string
    atlasPath: string
    /** Rig portrait (characters only, relative to public/assets); monsters have none. */
    portraitPath?: string
    /** Visual being replaced: the side-by-side preview, the size comparison and the reversal use it. */
    legacy: AtlasLegacyVisual
    /** Timing the clips must keep (loop lengths and impact moments of the legacy visual). */
    timing: ClipTimingReference
    initialFrame: string
}

export const RIG_SUPERSAMPLE = 4
const CREATURE_ORIGIN: Point = { x: 0.5, y: 0.75 }
const INITIAL_FRAME = "idle_down_0"

type EntryPaths = Pick<CreatureRigEntry, "texturePath" | "atlasPath" | "portraitPath" | "legacy" | "timing">

/**
 * Output and legacy paths of a rig atlas, from the same rule the game loads it with (`rigAtlasPaths`):
 * a character replacing an SVG writes `characters/<name>.{png,json}`; a legacy PNG sheet (LPC
 * characters and monsters) keeps `<name>.png` for the reversal and the atlas is `<name>-rig.{png,json}`.
 * A class with a legacy attack of its own (`LegacyClassAttacks`) lands both rig attacks at its moment.
 */
function rigEntryPaths(name: string, kind: CreatureRigKind, layout: LegacyVisualLayout): EntryPaths {
    const paths = rigAtlasPaths({ name, kind, legacy: layout })
    const attack = legacyClassAttack(name)
    const base = TIMING_REFERENCES[layout]
    return {
        texturePath: paths.texturePath,
        atlasPath: paths.atlasPath,
        // Characters only: the same path the game resolves; the legacy `portraits/<name>.webp` stays for the reversal.
        ...(kind === "character" ? { portraitPath: rigPortraitPath(name) } : {}),
        legacy: { path: paths.legacyPath, layout, ...(attack ? { attack } : {}) },
        timing: attack ? legacyClassAttackTimingReference(base, attack) : base,
    }
}

const characterPaths = (name: string, layout: LegacyVisualLayout = "svg") => rigEntryPaths(name, "character", layout)
const monsterPaths = (name: string) => rigEntryPaths(name, "monster", "lpc")

export const CREATURE_RIGS: readonly CreatureRigEntry[] = [
    {
        name: "dranho",
        kind: "character",
        rig: HUMANOID_RIG,
        skin: DRANHO_SKIN,
        poses: HUMANOID_POSES,
        skinDir: "assets-src/creatures/dranho",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...characterPaths("dranho"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "iago",
        kind: "character",
        rig: IAGO_RIG,
        skin: IAGO_SKIN,
        poses: IAGO_POSES,
        skinDir: "assets-src/creatures/iago",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...characterPaths("iago"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "zombie",
        kind: "monster",
        rig: ZOMBIE_RIG,
        skin: ZOMBIE_SKIN,
        poses: ZOMBIE_POSES,
        skinDir: "assets-src/creatures/zombie",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...monsterPaths("zombie"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "skeleton",
        kind: "monster",
        rig: SKELETON_RIG,
        skin: SKELETON_SKIN,
        poses: SKELETON_POSES,
        skinDir: "assets-src/creatures/skeleton",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...monsterPaths("skeleton"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "reno",
        kind: "character",
        rig: RENO_RIG,
        skin: RENO_SKIN,
        poses: RENO_POSES,
        skinDir: "assets-src/creatures/reno",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...characterPaths("reno", "lpc"),
        initialFrame: INITIAL_FRAME,
    },
]
