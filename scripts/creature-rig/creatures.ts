/** Creatures exported by `pnpm atlas:creatures`: rig, skin, timing reference and output paths. */
import { DRANHO_SKIN } from "../../assets-src/creatures/dranho/dranho.skin.ts"
import { HUMANOID_FEET, HUMANOID_RIG } from "../../assets-src/creatures/rig/humanoid.ts"
import { HUMANOID_POSES } from "../../assets-src/creatures/rig/poses.ts"
import { IAGO_POSES, IAGO_RIG, IAGO_SKIN } from "../../assets-src/creatures/iago/iago.skin.ts"
import { ZOMBIE_POSES, ZOMBIE_RIG, ZOMBIE_SKIN } from "../../assets-src/creatures/zombie/zombie.skin.ts"
import { SKELETON_POSES, SKELETON_RIG, SKELETON_SKIN } from "../../assets-src/creatures/skeleton/skeleton.skin.ts"
import { CHICHI_POSES, CHICHI_RIG, CHICHI_SKIN } from "../../assets-src/creatures/chichi/chichi.skin.ts"
import { rigAtlasPaths, rigPortraitPath, type RigAtlasKind, type RigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration.ts"
import type { AtlasLegacyVisual } from "./atlasJson.ts"
import type { ClipTimingReference } from "./clips.ts"
import { TIMING_REFERENCES, type LegacyLayout } from "./reference.ts"
import type { Point, PoseLibrary, RigDef, SkinDef } from "./types.ts"

/** Character or monster: the same kinds as `RIG_ATLAS_MIGRATIONS`. */
export type CreatureRigKind = RigAtlasKind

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
 * Output and legacy paths of a migrated creature, from the same `rigAtlasPaths` the game loads, so
 * the atlas never overwrites the legacy file kept for the reversal. Characters also get the rig
 * portrait (the legacy `portraits/<name>.webp` stays for the reversal); monsters have none.
 */
function migrationPaths(name: string, kind: RigAtlasKind, legacy: LegacyLayout): EntryPaths {
    const paths = rigAtlasPaths({ name, kind, legacy })
    return {
        texturePath: paths.texturePath,
        atlasPath: paths.atlasPath,
        ...(kind === "character" ? { portraitPath: rigPortraitPath(name) } : {}),
        legacy: { path: paths.legacyPath, layout: legacy },
        timing: TIMING_REFERENCES[legacy],
    }
}

/**
 * The migration an exported atlas was written for (name, kind and replaced layout), read from the
 * entry itself. An atlas stays exported (and in the preview) when its creature is removed from
 * `RIG_ATLAS_MIGRATIONS` to revert it in the game, so its paths never depend on that list.
 */
export function exportedRigMigration(entry: Pick<CreatureRigEntry, "name" | "kind" | "legacy">): RigAtlasMigration {
    return { name: entry.name, kind: entry.kind, legacy: entry.legacy.layout }
}

/** Character replacing an SVG sheet: `characters/<name>.{png,json}` next to `<name>.svg`. */
const characterPaths = (name: string) => migrationPaths(name, "character", "svg")
/** Character replacing an LPC sheet: `characters/<name>-rig.{png,json}` next to `<name>.png`. */
const lpcCharacterPaths = (name: string) => migrationPaths(name, "character", "lpc")
/** Monster replacing an LPC sheet: `monsters/<name>-rig.{png,json}` next to `<name>.png`. */
const monsterPaths = (name: string) => migrationPaths(name, "monster", "lpc")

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
        name: "chichi",
        kind: "character",
        rig: CHICHI_RIG,
        skin: CHICHI_SKIN,
        poses: CHICHI_POSES,
        skinDir: "assets-src/creatures/chichi",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...lpcCharacterPaths("chichi"),
        initialFrame: INITIAL_FRAME,
    },
]
