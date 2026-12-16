/** Creatures exported by `pnpm atlas:creatures`: rig, skin, timing reference and output paths. */
import { DRANHO_SKIN } from "../../assets-src/creatures/dranho/dranho.skin.ts"
import { HUMANOID_FEET, HUMANOID_RIG } from "../../assets-src/creatures/rig/humanoid.ts"
import { HUMANOID_POSES } from "../../assets-src/creatures/rig/poses.ts"
import { IAGO_POSES, IAGO_RIG, IAGO_SKIN } from "../../assets-src/creatures/iago/iago.skin.ts"
import { ZOMBIE_POSES, ZOMBIE_RIG, ZOMBIE_SKIN } from "../../assets-src/creatures/zombie/zombie.skin.ts"
import { LIZWAN_POSES, LIZWAN_RIG, LIZWAN_SKIN } from "../../assets-src/creatures/lizwan/lizwan.skin.ts"
import { rigAtlasPaths, rigPortraitPath, type LegacyVisualLayout } from "../../src/game/creature/visual/CreatureVisualMigration.ts"
import type { AtlasLegacyVisual } from "./atlasJson.ts"
import type { ClipTimingReference } from "./clips.ts"
import { TIMING_REFERENCES } from "./reference.ts"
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

type EntryPaths = Pick<CreatureRigEntry, "texturePath" | "atlasPath" | "legacy" | "timing">

/** Output, legacy and timing of an atlas: the same paths the game factories read (`rigAtlasPaths`). */
function atlasPaths(kind: CreatureRigKind, layout: LegacyVisualLayout, name: string): EntryPaths {
    const paths = rigAtlasPaths(kind, layout, name)
    return {
        texturePath: paths.texturePath,
        atlasPath: paths.atlasPath,
        legacy: { path: paths.legacyPath, layout },
        timing: TIMING_REFERENCES[layout],
    }
}

/**
 * Output and legacy paths of a character atlas: `characters/<name>.{png,json}` next to `<name>.svg`,
 * or `characters/<name>-rig.{png,json}` when it replaces an LPC sheet (`<name>.png` stays for the
 * reversal, as with the monsters).
 */
function characterPaths(name: string, layout: LegacyVisualLayout = "svg"): EntryPaths & Pick<CreatureRigEntry, "portraitPath"> {
    return {
        ...atlasPaths("character", layout, name),
        // Same path the game resolves; the legacy `portraits/<name>.webp` stays for the reversal.
        portraitPath: rigPortraitPath(name),
    }
}

/**
 * Output and legacy paths of a monster atlas. Legacy monsters are LPC PNGs named `<name>.png`, so
 * the atlas is written as `<name>-rig.{png,json}` and the old sheet stays available for reversal.
 */
function monsterPaths(name: string): EntryPaths {
    return atlasPaths("monster", "lpc", name)
}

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
        name: "lizwan",
        kind: "character",
        rig: LIZWAN_RIG,
        skin: LIZWAN_SKIN,
        poses: LIZWAN_POSES,
        skinDir: "assets-src/creatures/lizwan",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...characterPaths("lizwan", "lpc"),
        initialFrame: INITIAL_FRAME,
    },
]
