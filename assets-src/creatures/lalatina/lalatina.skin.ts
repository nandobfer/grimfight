import { armedRig, HUMANOID_RIG } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, idlePose, layerPoses, loopPulse, plantFeet, WALK_FRAMES, walkPose } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/**
 * Lalatina (GRI-66): golden paladin with a longsword in the screen-left hand and a kite shield on
 * the other arm. Same overflow pattern as Arthas (GRI-57): her two sword attacks paint wide golden
 * trails past the 64x64 frame, as the 192x192 `lalatina_attacking.png` did.
 */
export const LALATINA_RIG = armedRig(HUMANOID_RIG)

const limbs = {
    "boot-l": "footL", "boot-r": "footR", "shin-l": "shinL", "shin-r": "shinR",
    "thigh-l": "thighL", "thigh-r": "thighR", pelvis: "pelvis", torso: "torso",
    "upperarm-l": "upperArmL", "forearm-l": "lowerArmL", "hand-l": "handL",
    "upperarm-r": "upperArmR", "forearm-r": "lowerArmR", "hand-r": "handR",
    sword: "weapon", shield: "lowerArmR", cape: "torso", hair: "head",
}
const views = ["front", "back", "side"] as const
const parts: PartDef[] = views.flatMap((view): PartDef[] => {
    const prefix = view[0]
    const body = Object.entries(view === "back" ? limbs : { ...limbs, head: "head", "hair-back": "head" })
        .map(([name, bone]): PartDef => ({ id: `${prefix}-${name}`, bone, view, layer: "body" }))
    return [
        ...body,
        { id: `${prefix}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${prefix}-sweep`, bone: "root", view, layer: "fx", effect: "sweep" },
        { id: `${prefix}-cleave`, bone: "root", view, layer: "fx", effect: "cleave" },
        { id: `${prefix}-glint`, bone: "weapon", view, layer: "fx", effect: "glint" },
        { id: `${prefix}-halo`, bone: "lowerArmR", view, layer: "fx", effect: "halo" },
    ]
})

const legs = ["boot-r", "shin-r", "thigh-r", "boot-l", "shin-l", "thigh-l", "pelvis"]
const shieldArm = ["upperarm-r", "forearm-r", "hand-r", "shield", "halo"]
const swordArm = ["upperarm-l", "forearm-l", "sword", "hand-l", "glint"]
const order = (view: RigView, ids: string[]) => ids.map((id) => `${view[0]}-${id}`)

function arms(front: BonePoseMap, side: BonePoseMap, back = front): NonNullable<Pose["views"]> {
    return { front, back, side }
}

/** Sword raised at the side, shield held across the body. */
const guard = arms(
    { upperArmL: { rot: 8 }, lowerArmL: { rot: -32 }, weapon: { rot: 247 }, upperArmR: { rot: 6 }, lowerArmR: { rot: 14 } },
    { upperArmL: { rot: 16 }, lowerArmL: { rot: 32 }, weapon: { rot: 70 } },
)
/** Heavy, planted tank step: short stride, little bob and sway. */
const walkStyle = { ...DEFAULT_WALK_STYLE, stride: 16, knee: 18, bob: 0.55, lift: 1.2, armSwing: 4, pelvisSway: 0.5, glow: 0 }

const poses: Record<string, Pose> = {
    idle0: idlePose(0, 0, guard),
    idle1: idlePose(0.7, 0, guard),
    /** Wind-up: the shield comes forward, the sword goes back over the shoulder. */
    brace: {
        views: arms(
            { pelvis: { x: 1 }, torso: { rot: 7 }, upperArmL: { rot: 110 }, lowerArmL: { rot: 30 }, weapon: { rot: 7 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 20 } },
            { pelvis: { x: 1.5 }, torso: { rot: 9 }, upperArmL: { rot: -110 }, lowerArmL: { rot: -28 }, weapon: { rot: -8 }, upperArmR: { rot: -25 } },
        ),
        effects: { glint: 0.6 },
    },
    raise: {
        views: arms(
            { torso: { rot: -5 }, upperArmL: { rot: 138 }, lowerArmL: { rot: 32 }, weapon: { rot: 10 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 18 } },
            { torso: { rot: 6 }, upperArmL: { rot: 143 }, lowerArmL: { rot: 28 }, weapon: { rot: -5 }, upperArmR: { rot: -20 } },
        ),
        effects: { glint: 0.85 },
    },
    slash: {
        views: arms(
            { pelvis: { x: -1.5 }, torso: { rot: -9 }, upperArmL: { rot: -49 }, lowerArmL: { rot: -31 }, weapon: { rot: -15 }, upperArmR: { rot: 8 } },
            { pelvis: { x: -2 }, torso: { rot: -12 }, upperArmL: { rot: 75 }, lowerArmL: { rot: 14 }, weapon: { rot: 18 } },
        ),
        effects: { sweep: 1 },
    },
    slashFollow: {
        views: arms(
            { pelvis: { x: -1 }, torso: { rot: -11 }, upperArmL: { rot: -72 }, lowerArmL: { rot: -25 }, weapon: { rot: -13 }, upperArmR: { rot: 6 } },
            { pelvis: { x: -1.5 }, torso: { rot: -10 }, upperArmL: { rot: 53 }, lowerArmL: { rot: 7 }, weapon: { rot: 25 } },
        ),
        effects: { sweep: 0.36 },
    },
    smite: {
        views: arms(
            { pelvis: { x: 1 }, torso: { rot: 10 }, upperArmL: { rot: 40 }, lowerArmL: { rot: 45 }, weapon: { rot: 12 }, upperArmR: { rot: -8 }, lowerArmR: { rot: 16 } },
            { pelvis: { x: -2 }, torso: { rot: -14 }, upperArmL: { rot: 67 }, lowerArmL: { rot: 10 }, weapon: { rot: 24 } },
        ),
        effects: { cleave: 1 },
    },
    smiteFollow: {
        views: arms(
            { pelvis: { x: 0.5 }, torso: { rot: 9 }, upperArmL: { rot: 28 }, lowerArmL: { rot: 43 }, weapon: { rot: 13 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 14 } },
            { pelvis: { x: -1 }, torso: { rot: -9 }, upperArmL: { rot: 42 }, lowerArmL: { rot: 24 }, weapon: { rot: 19 } },
        ),
        effects: { cleave: 0.38 },
    },
    /** Channel: the shield raised in front, glowing. */
    ward: {
        views: arms(
            { upperArmL: { rot: 8 }, lowerArmL: { rot: -32 }, weapon: { rot: 247 }, upperArmR: { rot: -30 }, lowerArmR: { rot: -40 } },
            { upperArmL: { rot: 16 }, lowerArmL: { rot: 32 }, weapon: { rot: 70 }, upperArmR: { rot: -60 }, lowerArmR: { rot: -30 } },
        ),
        effects: { halo: 0.5 },
    },
}

for (const name of ["brace", "raise", "slash", "slashFollow", "smite", "smiteFollow"]) poses[name] = plantFeet(poses[name])
for (let index = 0; index < WALK_FRAMES; index++) {
    poses[`walk${index}`] = layerPoses(walkPose(index, WALK_FRAMES, walkStyle), { views: guard })
}
for (let index = 0; index < CAST_FRAMES; index++) {
    const pulse = loopPulse(index, CAST_FRAMES)
    poses[`cast${index}`] = layerPoses(poses.ward, { bones: { torso: { y: -0.5 * pulse } }, effects: { halo: 0.35 + 0.65 * pulse } })
}

/** Two ticks of anticipation on each wind-up pose, the hit held two ticks, then follow-through and recovery. */
const attack = (action: "attacking1" | "attacking2", first: string, second: string, hit: string, follow: string): ClipDef => ({
    action, frameRate: 12, frames: [
        { pose: "idle0", hold: 2 }, { pose: first, hold: 2 }, { pose: second, hold: 2 },
        { pose: hit, impact: true, hold: 2 }, { pose: follow }, { pose: "idle1" },
    ],
})
export const LALATINA_POSES = poses
export const LALATINA_SKIN: SkinDef = {
    name: "lalatina",
    sources: ["parts/defs.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg", "parts/fx.svg"],
    parts,
    drawOrder: {
        front: order("front", ["shadow", "cape", ...legs, "hair-back", "torso", "head", "hair", ...shieldArm, ...swordArm, "sweep", "cleave"]),
        back: order("back", ["shadow", "sweep", "cleave", ...swordArm, ...shieldArm, ...legs, "torso", "cape", "hair"]),
        side: order("side", ["shadow", "cape", ...shieldArm, ...legs, "torso", "hair-back", "head", "hair", ...swordArm, "sweep", "cleave"]),
    },
    outline: { color: "#2a140a", alphaThreshold: 150 },
    palette: { plate: "#e09a32", gold: "#f0b448", cape: "#c42a30", hair: "#f2c84a", shield: "#ffffff", skin: "#ffe8d4" },
    clips: [
        { action: "idle", frameRate: 3, frames: [{ pose: "idle0" }, { pose: "idle1" }] },
        { action: "walking", frameRate: 10, frames: Array.from({ length: WALK_FRAMES }, (_, index) => ({ pose: `walk${index}` })) },
        attack("attacking1", "raise", "brace", "slash", "slashFollow"),
        attack("attacking2", "brace", "raise", "smite", "smiteFollow"),
        { action: "casting", frameRate: 8, frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast${index}` })) },
    ],
    // Pauldrons and the shield rim reach the bottom corners of the default crop: a slightly wider square.
    portrait: { crop: { x: 15, y: 10, size: 34 } },
}
