import { armedRig, proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, idlePose, layerPoses, loopPulse, plantFeet, WALK_FRAMES, walkPose } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

export const ARTHAS_RIG = armedRig(proportionedHumanoidRig("humanoid-arthas", { shoulder: 1 }))

const limbs = {
    "boot-l": "footL", "boot-r": "footR", "shin-l": "shinL", "shin-r": "shinR",
    "thigh-l": "thighL", "thigh-r": "thighR", pelvis: "pelvis", torso: "torso",
    "upperarm-l": "upperArmL", "forearm-l": "lowerArmL", "hand-l": "handL",
    "upperarm-r": "upperArmR", "forearm-r": "lowerArmR", "hand-r": "handR",
    sword: "weapon", hair: "head",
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
    ]
})

const legs = ["boot-r", "shin-r", "thigh-r", "boot-l", "shin-l", "thigh-l", "pelvis"]
const farArm = ["upperarm-r", "forearm-r", "hand-r"]
const swordArm = ["upperarm-l", "forearm-l", "sword", "hand-l", "glint"]
const order = (view: RigView, ids: string[]) => ids.map((id) => `${view[0]}-${id}`)

function arms(front: BonePoseMap, side: BonePoseMap, back = front): NonNullable<Pose["views"]> {
    return { front, back, side }
}

const guard = arms(
    { upperArmL: { rot: 8 }, lowerArmL: { rot: -32 }, weapon: { rot: 247 } },
    { upperArmL: { rot: 16 }, lowerArmL: { rot: 32 }, weapon: { rot: 70 } },
)
const walkStyle = { ...DEFAULT_WALK_STYLE, stride: 19, knee: 22, bob: 0.65, lift: 1.5, armSwing: 5, pelvisSway: 0.65, glow: 0 }

const poses: Record<string, Pose> = {
    idle0: idlePose(0, 0, guard),
    idle1: idlePose(0.7, 0, guard),
    coil: {
        views: arms(
            { pelvis: { x: 1 }, torso: { rot: 7 }, upperArmL: { rot: 110 }, lowerArmL: { rot: 30 }, weapon: { rot: 7 } },
            { pelvis: { x: 1.5 }, torso: { rot: 9 }, upperArmL: { rot: -110 }, lowerArmL: { rot: -28 }, weapon: { rot: -8 } },
        ),
        effects: { glint: 0.65 },
    },
    lift: {
        views: arms(
            { torso: { rot: -5 }, upperArmL: { rot: 138 }, lowerArmL: { rot: 32 }, weapon: { rot: 10 } },
            { torso: { rot: 6 }, upperArmL: { rot: 143 }, lowerArmL: { rot: 28 }, weapon: { rot: -5 } },
        ),
        effects: { glint: 0.85 },
    },
    cut: {
        views: arms(
            { pelvis: { x: -1.5 }, torso: { rot: -9 }, upperArmL: { rot: -49 }, lowerArmL: { rot: -31 }, weapon: { rot: -15 } },
            { pelvis: { x: -2 }, torso: { rot: -12 }, upperArmL: { rot: 75 }, lowerArmL: { rot: 14 }, weapon: { rot: 18 } },
        ),
        effects: { sweep: 1 },
    },
    cutFollow: {
        views: arms(
            { pelvis: { x: -1 }, torso: { rot: -11 }, upperArmL: { rot: -72 }, lowerArmL: { rot: -25 }, weapon: { rot: -13 } },
            { pelvis: { x: -1.5 }, torso: { rot: -10 }, upperArmL: { rot: 53 }, lowerArmL: { rot: 7 }, weapon: { rot: 25 } },
        ),
        effects: { sweep: 0.36 },
    },
    cleave: {
        views: arms(
            { pelvis: { x: 1 }, torso: { rot: 10 }, upperArmL: { rot: 40 }, lowerArmL: { rot: 45 }, weapon: { rot: 12 } },
            { pelvis: { x: -2 }, torso: { rot: -14 }, upperArmL: { rot: 67 }, lowerArmL: { rot: 10 }, weapon: { rot: 24 } },
        ),
        effects: { cleave: 1 },
    },
    cleaveFollow: {
        views: arms(
            { pelvis: { x: 0.5 }, torso: { rot: 9 }, upperArmL: { rot: 28 }, lowerArmL: { rot: 43 }, weapon: { rot: 13 } },
            { pelvis: { x: -1 }, torso: { rot: -9 }, upperArmL: { rot: 42 }, lowerArmL: { rot: 24 }, weapon: { rot: 19 } },
        ),
        effects: { cleave: 0.38 },
    },
}

for (const name of ["coil", "lift", "cut", "cutFollow", "cleave", "cleaveFollow"]) poses[name] = plantFeet(poses[name])
for (let index = 0; index < WALK_FRAMES; index++) {
    poses[`walk${index}`] = layerPoses(walkPose(index, WALK_FRAMES, walkStyle), { views: guard })
}
for (let index = 0; index < CAST_FRAMES; index++) {
    const pulse = loopPulse(index, CAST_FRAMES)
    poses[`cast${index}`] = layerPoses(poses.lift, { bones: { torso: { y: -0.5 * pulse } }, effects: { glint: 0.3 + 0.7 * pulse } })
}

const attack = (action: "attacking1" | "attacking2", first: string, second: string, hit: string, follow: string): ClipDef => ({
    action, frameRate: 12, frames: [
        { pose: "idle0", hold: 2 }, { pose: first, hold: 2 }, { pose: second, hold: 2 },
        { pose: hit, impact: true, hold: 2 }, { pose: follow }, { pose: "idle1" },
    ],
})
export const ARTHAS_POSES = poses
export const ARTHAS_SKIN: SkinDef = {
    name: "arthas",
    sources: ["parts/defs.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg", "parts/fx.svg"],
    parts,
    drawOrder: {
        front: order("front", ["shadow", ...legs, "hair-back", "torso", ...farArm, "head", "hair", ...swordArm, "sweep", "cleave"]),
        back: order("back", ["shadow", "sweep", "cleave", ...swordArm, ...legs, "torso", ...farArm, "hair"]),
        side: order("side", ["shadow", ...farArm, ...legs, "torso", "hair-back", "head", "hair", ...swordArm, "sweep", "cleave"]),
    },
    outline: { color: "#100e17", alphaThreshold: 150 },
    palette: { plate: "#2c2832", silver: "#d4d6de", ice: "#3fc4ff", skin: "#fbe4d2" },
    clips: [
        { action: "idle", frameRate: 3, frames: [{ pose: "idle0" }, { pose: "idle1" }] },
        { action: "walking", frameRate: 10, frames: Array.from({ length: WALK_FRAMES }, (_, index) => ({ pose: `walk${index}` })) },
        attack("attacking1", "lift", "coil", "cut", "cutFollow"),
        attack("attacking2", "coil", "lift", "cleave", "cleaveFollow"),
        { action: "casting", frameRate: 8, frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast${index}` })) },
    ],
    portrait: { crop: { x: 14, y: 9, size: 36 } },
}
