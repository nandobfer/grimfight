/** Creatures exported by `pnpm atlas:creatures`: rig, skin and output paths. */
import { DRANHO_SKIN } from "../../assets-src/creatures/dranho/dranho.skin.ts"
import { HUMANOID_FEET, HUMANOID_RIG } from "../../assets-src/creatures/rig/humanoid.ts"
import { HUMANOID_POSES } from "../../assets-src/creatures/rig/poses.ts"
import type { Point, PoseLibrary, RigDef, SkinDef } from "./types.ts"

export interface CreatureRigEntry {
    name: string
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
    /** Visual being replaced, kept for the side-by-side preview and the size comparison. */
    legacySvgPath: string
    initialFrame: string
}

export const RIG_SUPERSAMPLE = 4

export const CREATURE_RIGS: readonly CreatureRigEntry[] = [
    {
        name: "dranho",
        rig: HUMANOID_RIG,
        skin: DRANHO_SKIN,
        poses: HUMANOID_POSES,
        skinDir: "assets-src/creatures/dranho",
        feet: HUMANOID_FEET,
        origin: { x: 0.5, y: 0.75 },
        texturePath: "spritesheets/characters/dranho.png",
        atlasPath: "spritesheets/characters/dranho.json",
        legacySvgPath: "spritesheets/characters/dranho.svg",
        initialFrame: "idle_down_0",
    },
]
