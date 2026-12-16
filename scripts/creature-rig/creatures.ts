/** Creatures exported by `pnpm atlas:creatures`: rig, skin, timing reference and output paths. */
import { DRANHO_SKIN } from "../../assets-src/creatures/dranho/dranho.skin.ts"
import { HUMANOID_FEET, HUMANOID_RIG } from "../../assets-src/creatures/rig/humanoid.ts"
import { HUMANOID_POSES } from "../../assets-src/creatures/rig/poses.ts"
import { IAGO_POSES, IAGO_RIG, IAGO_SKIN } from "../../assets-src/creatures/iago/iago.skin.ts"
import { ZOMBIE_POSES, ZOMBIE_RIG, ZOMBIE_SKIN } from "../../assets-src/creatures/zombie/zombie.skin.ts"
import { SKELETON_POSES, SKELETON_RIG, SKELETON_SKIN } from "../../assets-src/creatures/skeleton/skeleton.skin.ts"
import { BANGUELA_HOVER, BANGUELA_POSES, BANGUELA_RIG, BANGUELA_SKIN } from "../../assets-src/creatures/banguela/banguela.skin.ts"
import { legacyVisualPath, rigAtlasPaths, rigPortraitPath } from "../../src/game/creature/visual/CreatureVisualMigration.ts"
import type { LpcAnimationSet } from "../../src/game/creature/visual/LpcSpritesheetLayout.ts"
import type { FlyingLocomotion } from "./airborne.ts"
import type { AtlasLegacyVisual } from "./atlasJson.ts"
import type { ClipTimingReference } from "./clips.ts"
import { TIMING_REFERENCES, timingReference } from "./reference.ts"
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
    /** Always in the air (GRI-59): the shadow stays on the feet pivot and the body above it. Absent: on its feet. */
    locomotion?: FlyingLocomotion
    initialFrame: string
}

export const RIG_SUPERSAMPLE = 4
const CREATURE_ORIGIN: Point = { x: 0.5, y: 0.75 }
const INITIAL_FRAME = "idle_down_0"

/**
 * Output and legacy paths of a character atlas, at the paths the game loads (`rigAtlasPaths`): next
 * to its `<name>.svg`, or as `<name>-rig.{png,json}` beside a legacy LPC `<name>.png`. An LPC class
 * that plays its own rows (`animationSet`) keeps their timing.
 */
function characterPaths(
    name: string,
    layout: "svg" | "lpc" = "svg",
    animationSet?: LpcAnimationSet
): Pick<CreatureRigEntry, "texturePath" | "atlasPath" | "portraitPath" | "legacy" | "timing"> {
    const migration = { name, kind: "character", legacy: layout } as const
    return {
        ...rigAtlasPaths(migration),
        // Same path the game resolves; the legacy `portraits/<name>.webp` stays for the reversal.
        portraitPath: rigPortraitPath(name),
        legacy: { path: legacyVisualPath(migration), layout, ...(animationSet ? { animationSet } : {}) },
        timing: timingReference(layout, animationSet),
    }
}

/**
 * Output and legacy paths of a monster atlas. Legacy monsters are LPC PNGs named `<name>.png`, so
 * the atlas is written as `<name>-rig.{png,json}` and the old sheet stays available for reversal.
 */
function monsterPaths(name: string): Pick<CreatureRigEntry, "texturePath" | "atlasPath" | "legacy" | "timing"> {
    const migration = { name, kind: "monster", legacy: "lpc" } as const
    return {
        ...rigAtlasPaths(migration),
        legacy: { path: legacyVisualPath(migration), layout: "lpc" },
        timing: TIMING_REFERENCES.lpc,
    }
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
        name: "banguela",
        kind: "character",
        rig: BANGUELA_RIG,
        skin: BANGUELA_SKIN,
        poses: BANGUELA_POSES,
        skinDir: "assets-src/creatures/banguela",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // First LPC character: the atlas sits beside banguela.png and keeps the rows its class plays.
        ...characterPaths("banguela", "lpc", "lpc-spellcaster"),
        // A small dragon, always flying.
        locomotion: BANGUELA_HOVER,
        initialFrame: INITIAL_FRAME,
    },
]
