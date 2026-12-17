import { armedRig, HUMANOID_RIG } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, idlePose, layerPoses, loopPulse, plantFeet, WALK_FRAMES, walkPose } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/**
 * Freud (GRI-68): slim psychic duelist in a black suit, with messy spiky wine-red hair and a thin
 * magenta psychic blade in the screen-left hand. Same overflow pattern as Arthas and Lalatina
 * (GRI-57): his two attacks paint magenta trails past the 64x64 frame, as the 128x128
 * `freud_attacking.png` did. Each attack keeps the frame count and impact frame of the sheet row
 * the class plays (`FREUD_ATTACK_SHEET.rows`): the long sweeping cut (`attacking1`, 6 ticks) and the
 * hooked crescent (`attacking2`, 5 ticks), both landing on the third tick.
 *
 * Kit: body + blade in every clip. The legacy walk and attack rows always show the blade; the rig
 * keeps it in idle and casting too, so Freud never drops it between clips.
 */
export const FREUD_RIG = armedRig(HUMANOID_RIG)

const limbs = {
    "shoe-l": "footL", "shoe-r": "footR", "shin-l": "shinL", "shin-r": "shinR",
    "thigh-l": "thighL", "thigh-r": "thighR", pelvis: "pelvis", torso: "torso",
    "upperarm-l": "upperArmL", "forearm-l": "lowerArmL", "hand-l": "handL",
    "upperarm-r": "upperArmR", "forearm-r": "lowerArmR", "hand-r": "handR",
    blade: "weapon", hair: "head",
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
        { id: `${prefix}-hook`, bone: "root", view, layer: "fx", effect: "hook" },
        { id: `${prefix}-glint`, bone: "weapon", view, layer: "fx", effect: "glint" },
        { id: `${prefix}-psi`, bone: "head", view, layer: "fx", effect: "psi" },
    ]
})

const legs = ["shoe-r", "shin-r", "thigh-r", "shoe-l", "shin-l", "thigh-l", "pelvis"]
const freeArm = ["upperarm-r", "forearm-r", "hand-r"]
const bladeArm = ["upperarm-l", "forearm-l", "blade", "hand-l", "glint"]
const order = (view: RigView, ids: string[]) => ids.map((id) => `${view[0]}-${id}`)

function arms(front: BonePoseMap, side: BonePoseMap, back = front): NonNullable<Pose["views"]> {
    return { front, back, side }
}

/** Blade held low and forward, pointing away from the body, the free hand loose at the side. */
const guard = arms(
    { upperArmL: { rot: 10 }, lowerArmL: { rot: -6 }, weapon: { rot: 50 }, upperArmR: { rot: -6 }, lowerArmR: { rot: -8 } },
    { upperArmL: { rot: 14 }, lowerArmL: { rot: 18 }, weapon: { rot: 38 } },
)
/** Light, quick duelist step: long stride, a little bob, the blade carried along. */
const walkStyle = { ...DEFAULT_WALK_STYLE, stride: 20, knee: 22, bob: 0.8, lift: 1.6, armSwing: 6, pelvisSway: 0.6, glow: 0 }

const poses: Record<string, Pose> = {
    idle0: idlePose(0, 0, guard),
    idle1: idlePose(0.7, 0, guard),
    /** Sweep wind-up: the blade drawn back over the shoulder, the body turning away. */
    draw: {
        views: arms(
            { pelvis: { x: 1 }, torso: { rot: 7 }, upperArmL: { rot: 110 }, lowerArmL: { rot: 30 }, weapon: { rot: 7 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 20 } },
            { pelvis: { x: 1.5 }, torso: { rot: 9 }, upperArmL: { rot: -110 }, lowerArmL: { rot: -28 }, weapon: { rot: -8 }, upperArmR: { rot: -25 } },
        ),
        effects: { glint: 0.6 },
    },
    /** Second tick of the sweep wind-up: coiled further, the blade glowing. */
    coil: {
        views: arms(
            { pelvis: { x: 1.5 }, torso: { rot: 10 }, upperArmL: { rot: 128 }, lowerArmL: { rot: 36 }, weapon: { rot: 4 }, upperArmR: { rot: -14 }, lowerArmR: { rot: 24 } },
            { pelvis: { x: 2 }, torso: { rot: 12 }, upperArmL: { rot: -126 }, lowerArmL: { rot: -34 }, weapon: { rot: -10 }, upperArmR: { rot: -30 } },
        ),
        effects: { glint: 0.85 },
    },
    cut: {
        views: arms(
            { pelvis: { x: -1.5 }, torso: { rot: -9 }, upperArmL: { rot: -49 }, lowerArmL: { rot: -31 }, weapon: { rot: -15 }, upperArmR: { rot: 8 } },
            { pelvis: { x: -2 }, torso: { rot: -12 }, upperArmL: { rot: 75 }, lowerArmL: { rot: 14 }, weapon: { rot: 18 } },
        ),
        effects: { sweep: 1 },
    },
    cutFollow: {
        views: arms(
            { pelvis: { x: -1 }, torso: { rot: -11 }, upperArmL: { rot: -72 }, lowerArmL: { rot: -25 }, weapon: { rot: -13 }, upperArmR: { rot: 6 } },
            { pelvis: { x: -1.5 }, torso: { rot: -10 }, upperArmL: { rot: 53 }, lowerArmL: { rot: 7 }, weapon: { rot: 25 } },
        ),
        effects: { sweep: 0.45 },
    },
    cutRecover: {
        views: arms(
            { pelvis: { x: -0.5 }, torso: { rot: -6 }, upperArmL: { rot: -40 }, lowerArmL: { rot: -14 }, weapon: { rot: 20 }, upperArmR: { rot: 2 } },
            { pelvis: { x: -0.8 }, torso: { rot: -5 }, upperArmL: { rot: 36 }, lowerArmL: { rot: 12 }, weapon: { rot: 40 } },
        ),
        effects: { sweep: 0.15 },
    },
    /** Hook wind-up: the blade raised high across the body. */
    raise: {
        views: arms(
            { torso: { rot: -5 }, upperArmL: { rot: 138 }, lowerArmL: { rot: 32 }, weapon: { rot: 10 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 18 } },
            { torso: { rot: 6 }, upperArmL: { rot: 143 }, lowerArmL: { rot: 28 }, weapon: { rot: -5 }, upperArmR: { rot: -20 } },
        ),
        effects: { glint: 0.6 },
    },
    lift: {
        views: arms(
            { pelvis: { x: 0.5 }, torso: { rot: -8 }, upperArmL: { rot: 156 }, lowerArmL: { rot: 40 }, weapon: { rot: 14 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 22 } },
            { torso: { rot: 9 }, upperArmL: { rot: 160 }, lowerArmL: { rot: 34 }, weapon: { rot: -8 }, upperArmR: { rot: -24 } },
        ),
        effects: { glint: 0.9 },
    },
    hook: {
        views: arms(
            { pelvis: { x: 1 }, torso: { rot: 10 }, upperArmL: { rot: 40 }, lowerArmL: { rot: 45 }, weapon: { rot: 12 }, upperArmR: { rot: -8 }, lowerArmR: { rot: 16 } },
            { pelvis: { x: -2 }, torso: { rot: -14 }, upperArmL: { rot: 67 }, lowerArmL: { rot: 10 }, weapon: { rot: 24 } },
        ),
        effects: { hook: 1 },
    },
    hookFollow: {
        views: arms(
            { pelvis: { x: 0.5 }, torso: { rot: 9 }, upperArmL: { rot: 28 }, lowerArmL: { rot: 43 }, weapon: { rot: 13 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 14 } },
            { pelvis: { x: -1 }, torso: { rot: -9 }, upperArmL: { rot: 42 }, lowerArmL: { rot: 24 }, weapon: { rot: 19 } },
        ),
        effects: { hook: 0.4 },
    },
    /** Channel: the free hand at the temple, the blade held ready, a psychic glow around the head. */
    focus: {
        views: arms(
            { upperArmL: { rot: 10 }, lowerArmL: { rot: -6 }, weapon: { rot: 50 }, upperArmR: { rot: -150 }, lowerArmR: { rot: -40 } },
            { upperArmL: { rot: 14 }, lowerArmL: { rot: 18 }, weapon: { rot: 38 }, upperArmR: { rot: -150 }, lowerArmR: { rot: -30 } },
        ),
        effects: { psi: 0.5 },
    },
}

for (const name of ["draw", "coil", "cut", "cutFollow", "cutRecover", "raise", "lift", "hook", "hookFollow"]) poses[name] = plantFeet(poses[name])
for (let index = 0; index < WALK_FRAMES; index++) {
    poses[`walk${index}`] = layerPoses(walkPose(index, WALK_FRAMES, walkStyle), { views: guard })
}
for (let index = 0; index < CAST_FRAMES; index++) {
    const pulse = loopPulse(index, CAST_FRAMES)
    poses[`cast${index}`] = layerPoses(poses.focus, { bones: { torso: { y: -0.5 * pulse } }, effects: { psi: 0.35 + 0.65 * pulse } })
}

export const FREUD_POSES = poses
export const FREUD_SKIN: SkinDef = {
    name: "freud",
    sources: ["parts/defs.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg", "parts/fx.svg"],
    parts,
    drawOrder: {
        front: order("front", ["shadow", ...legs, "hair-back", "torso", "head", "hair", "psi", ...freeArm, ...bladeArm, "sweep", "hook"]),
        back: order("back", ["shadow", "sweep", "hook", ...bladeArm, ...freeArm, ...legs, "torso", "hair", "psi"]),
        side: order("side", ["shadow", ...freeArm, ...legs, "torso", "hair-back", "head", "hair", "psi", ...bladeArm, "sweep", "hook"]),
    },
    outline: { color: "#1a0a16", alphaThreshold: 150 },
    palette: { suit: "#2c2b34", hair: "#86244e", skin: "#ffe9d6", eyes: "#2aa6cc", blade: "#e050f4" },
    clips: [
        { action: "idle", frameRate: 3, frames: [{ pose: "idle0" }, { pose: "idle1" }] },
        { action: "walking", frameRate: 10, frames: Array.from({ length: WALK_FRAMES }, (_, index) => ({ pose: `walk${index}` })) },
        // Legacy row of `attacking1`: 6 frames, impact on the third (two ticks of anticipation, three of follow-through).
        {
            action: "attacking1", frameRate: 12, frames: [
                { pose: "draw" }, { pose: "coil" }, { pose: "cut", impact: true }, { pose: "cutFollow" }, { pose: "cutRecover" }, { pose: "idle1" },
            ],
        },
        // Legacy row of `attacking2`: 5 frames, impact on the third (two ticks of anticipation, two of follow-through).
        {
            action: "attacking2", frameRate: 12, frames: [
                { pose: "raise" }, { pose: "lift" }, { pose: "hook", impact: true }, { pose: "hookFollow" }, { pose: "idle1" },
            ],
        },
        { action: "casting", frameRate: 8, frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast${index}` })) },
    ],
    // The spiky hair rises above the default top and the blade crosses the default bottom-left corner.
    portrait: { crop: { x: 15, y: 6, size: 34 } },
}
