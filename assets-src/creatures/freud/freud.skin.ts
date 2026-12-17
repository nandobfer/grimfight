import { HUMANOID_RIG } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, idlePose, layerPoses, loopPulse, plantFeet, WALK_FRAMES, walkPose } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/**
 * Freud (GRI-68): slim psychic marksman in a black suit, with messy spiky wine-red hair and empty
 * hands. He fights at range: each attack conjures a magenta psychic dagger on the screen-left hand
 * and throws it, and the release lands on the impact frame, when the game spawns the `SoulKnife`.
 * No weapon, no slash trails. Each attack keeps the frame count and impact frame of the legacy sheet
 * row the class plays (`FREUD_ATTACK_SHEET.rows`): the overhand throw (`attacking1`, 6 ticks) and the
 * telekinetic push (`attacking2`, 5 ticks), both releasing on the third tick. The draw margins of the
 * GRI-57 standard stay, so the throwing arm and the release burst may cross the 64x64 frame.
 *
 * Kit: the body only, the same in every clip. The dagger is an effect of the attack (`dagger`, only
 * before the release; `release`, only on the impact frame), never equipment.
 */
export const FREUD_RIG = HUMANOID_RIG

const limbs = {
    "shoe-l": "footL", "shoe-r": "footR", "shin-l": "shinL", "shin-r": "shinR",
    "thigh-l": "thighL", "thigh-r": "thighR", pelvis: "pelvis", torso: "torso",
    "upperarm-l": "upperArmL", "forearm-l": "lowerArmL", "hand-l": "handL",
    "upperarm-r": "upperArmR", "forearm-r": "lowerArmR", "hand-r": "handR",
    hair: "head",
}
const views = ["front", "back", "side"] as const
const parts: PartDef[] = views.flatMap((view): PartDef[] => {
    const prefix = view[0]
    const body = Object.entries(view === "back" ? limbs : { ...limbs, head: "head", "hair-back": "head" })
        .map(([name, bone]): PartDef => ({ id: `${prefix}-${name}`, bone, view, layer: "body" }))
    return [
        ...body,
        { id: `${prefix}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${prefix}-dagger`, bone: "handL", view, layer: "fx", effect: "dagger" },
        { id: `${prefix}-release`, bone: "handL", view, layer: "fx", effect: "release" },
        { id: `${prefix}-psi`, bone: "head", view, layer: "fx", effect: "psi" },
    ]
})

const legs = ["shoe-r", "shin-r", "thigh-r", "shoe-l", "shin-l", "thigh-l", "pelvis"]
const freeArm = ["upperarm-r", "forearm-r", "hand-r"]
const throwingArm = ["upperarm-l", "forearm-l", "hand-l", "dagger", "release"]
const order = (view: RigView, ids: string[]) => ids.map((id) => `${view[0]}-${id}`)

function arms(front: BonePoseMap, side: BonePoseMap, back = front): NonNullable<Pose["views"]> {
    return { front, back, side }
}

/** Empty-handed guard: hands loose and a little forward, ready to conjure. */
const guard = arms(
    { upperArmL: { rot: 8 }, lowerArmL: { rot: -16 }, upperArmR: { rot: -8 }, lowerArmR: { rot: 16 } },
    { upperArmL: { rot: 12 }, lowerArmL: { rot: 22 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 10 } },
)
/** Light, quick step: long stride, a little bob, both arms swinging free. */
const walkStyle = { ...DEFAULT_WALK_STYLE, stride: 20, knee: 22, bob: 0.8, lift: 1.6, armSwing: 10, pelvisSway: 0.6, glow: 0 }

const poses: Record<string, Pose> = {
    idle0: idlePose(0, 0, guard),
    idle1: idlePose(0.7, 0, guard),
    /** Overhand throw, tick 1: the hand rises beside the shoulder and the dagger starts to form. */
    summon: {
        views: arms(
            { torso: { rot: 3 }, upperArmL: { rot: 92 }, lowerArmL: { rot: 46 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 18 } },
            { pelvis: { x: 1 }, torso: { rot: 6 }, upperArmL: { rot: -92 }, lowerArmL: { rot: -44 }, upperArmR: { rot: 18 } },
            { torso: { rot: 3 }, upperArmL: { rot: 100 }, lowerArmL: { rot: 50 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 18 } },
        ),
        effects: { dagger: 0.5, psi: 0.3 },
    },
    /** Tick 2: wound up behind the head, the dagger complete. */
    windup: {
        views: arms(
            { pelvis: { x: 1 }, torso: { rot: 7 }, upperArmL: { rot: 128 }, lowerArmL: { rot: 58 }, upperArmR: { rot: -18 }, lowerArmR: { rot: 22 } },
            { pelvis: { x: 1.5 }, torso: { rot: 10 }, upperArmL: { rot: -132 }, lowerArmL: { rot: -52 }, upperArmR: { rot: 26 } },
            { pelvis: { x: 1 }, torso: { rot: 6 }, upperArmL: { rot: 140 }, lowerArmL: { rot: 30 }, upperArmR: { rot: -18 }, lowerArmR: { rot: 22 } },
        ),
        effects: { dagger: 1, psi: 0.45 },
    },
    /** Impact (tick 3): the arm whips forward, the hand opens and the dagger leaves it. */
    hurl: {
        views: arms(
            // Forward is toward the viewer: the arm comes down across the body, foreshortened.
            { pelvis: { x: -1 }, torso: { rot: -6 }, upperArmL: { rot: -24, sy: 0.8 }, lowerArmL: { rot: -38, sy: 0.85 }, upperArmR: { rot: 14 }, lowerArmR: { rot: 10 } },
            { pelvis: { x: -2 }, torso: { rot: -11 }, upperArmL: { rot: 84 }, lowerArmL: { rot: 6 }, upperArmR: { rot: -24 }, lowerArmR: { rot: 12 } },
            // Forward is away from the viewer: the arm reaches up past the head.
            { pelvis: { x: -1 }, torso: { rot: -5 }, upperArmL: { rot: 166 }, lowerArmL: { rot: 4 }, upperArmR: { rot: 12 }, lowerArmR: { rot: 10 } },
        ),
        effects: { release: 1, psi: 0.3 },
    },
    hurlFollow: {
        views: arms(
            { pelvis: { x: -1 }, torso: { rot: -8 }, upperArmL: { rot: -36, sy: 0.85 }, lowerArmL: { rot: -30 }, upperArmR: { rot: 12 }, lowerArmR: { rot: 8 } },
            { pelvis: { x: -1.5 }, torso: { rot: -9 }, upperArmL: { rot: 62 }, lowerArmL: { rot: 14 }, upperArmR: { rot: -18 }, lowerArmR: { rot: 10 } },
            { pelvis: { x: -0.5 }, torso: { rot: -4 }, upperArmL: { rot: 140 }, lowerArmL: { rot: 12 }, upperArmR: { rot: 10 }, lowerArmR: { rot: 8 } },
        ),
        effects: { release: 0.3 },
    },
    hurlRecover: {
        views: arms(
            { pelvis: { x: -0.5 }, torso: { rot: -4 }, upperArmL: { rot: -14 }, lowerArmL: { rot: -24 }, upperArmR: { rot: 2 }, lowerArmR: { rot: 12 } },
            { pelvis: { x: -0.8 }, torso: { rot: -5 }, upperArmL: { rot: 38 }, lowerArmL: { rot: 20 } },
            { pelvis: { x: -0.3 }, torso: { rot: -2 }, upperArmL: { rot: 70 }, lowerArmL: { rot: 12 }, upperArmR: { rot: 2 }, lowerArmR: { rot: 12 } },
        ),
    },
    /** Telekinetic push, tick 1: two fingers at the temple, the mind reaching out. */
    temple: {
        views: arms(
            { torso: { rot: -2 }, upperArmL: { rot: 22 }, lowerArmL: { rot: 10 }, upperArmR: { rot: -150 }, lowerArmR: { rot: -42 } },
            { torso: { rot: 3 }, upperArmL: { rot: 20 }, lowerArmL: { rot: 30 }, upperArmR: { rot: -150 }, lowerArmR: { rot: -32 } },
        ),
        effects: { psi: 1 },
    },
    /** Tick 2: the open palm held out, the dagger floating just past it, aimed. */
    aim: {
        views: arms(
            { torso: { rot: 2 }, upperArmL: { rot: 62 }, lowerArmL: { rot: 20 }, upperArmR: { rot: -148 }, lowerArmR: { rot: -40 } },
            { pelvis: { x: 1 }, torso: { rot: 4 }, upperArmL: { rot: 64 }, lowerArmL: { rot: 22 }, upperArmR: { rot: -146 }, lowerArmR: { rot: -30 } },
            { torso: { rot: 2 }, upperArmL: { rot: 128 }, lowerArmL: { rot: 20 }, upperArmR: { rot: -148 }, lowerArmR: { rot: -40 } },
        ),
        effects: { dagger: 1, psi: 0.8 },
    },
    /** Impact (tick 3): the palm thrusts forward and the dagger is flung off it. */
    push: {
        views: arms(
            { pelvis: { x: -1 }, torso: { rot: -4 }, upperArmL: { rot: 30, sy: 0.8 }, lowerArmL: { rot: -18, sy: 0.85 }, upperArmR: { rot: -120 }, lowerArmR: { rot: -30 } },
            { pelvis: { x: -2 }, torso: { rot: -9 }, upperArmL: { rot: 88 }, lowerArmL: { rot: 2 }, upperArmR: { rot: -120 }, lowerArmR: { rot: -24 } },
            { pelvis: { x: -1 }, torso: { rot: -4 }, upperArmL: { rot: 160 }, lowerArmL: { rot: 6 }, upperArmR: { rot: -120 }, lowerArmR: { rot: -30 } },
        ),
        effects: { release: 1, psi: 0.5 },
    },
    pushFollow: {
        views: arms(
            { pelvis: { x: -0.5 }, torso: { rot: -3 }, upperArmL: { rot: 24 }, lowerArmL: { rot: -12 }, upperArmR: { rot: -60 }, lowerArmR: { rot: 0 } },
            { pelvis: { x: -1 }, torso: { rot: -6 }, upperArmL: { rot: 70 }, lowerArmL: { rot: 8 }, upperArmR: { rot: -60 }, lowerArmR: { rot: -8 } },
            { pelvis: { x: -0.5 }, torso: { rot: -3 }, upperArmL: { rot: 120 }, lowerArmL: { rot: 10 }, upperArmR: { rot: -60 }, lowerArmR: { rot: 0 } },
        ),
        effects: { release: 0.3, psi: 0.2 },
    },
    /** Channel: the free hand at the temple, the other hand open, a psychic glow around the head. */
    focus: {
        views: arms(
            { upperArmL: { rot: 14 }, lowerArmL: { rot: -10 }, upperArmR: { rot: -150 }, lowerArmR: { rot: -40 } },
            { upperArmL: { rot: 16 }, lowerArmL: { rot: 24 }, upperArmR: { rot: -150 }, lowerArmR: { rot: -30 } },
        ),
        effects: { psi: 0.5 },
    },
}

export const FREUD_ATTACK_POSES = ["summon", "windup", "hurl", "hurlFollow", "hurlRecover", "temple", "aim", "push", "pushFollow"] as const
for (const name of FREUD_ATTACK_POSES) poses[name] = plantFeet(poses[name])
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
        front: order("front", ["shadow", ...legs, "hair-back", "torso", "head", "hair", "psi", ...freeArm, ...throwingArm]),
        back: order("back", ["shadow", ...throwingArm, ...freeArm, ...legs, "torso", "hair", "psi"]),
        side: order("side", ["shadow", ...freeArm, ...legs, "torso", "hair-back", "head", "hair", "psi", ...throwingArm]),
    },
    outline: { color: "#1a0a16", alphaThreshold: 150 },
    palette: { suit: "#2c2b34", hair: "#86244e", skin: "#ffe9d6", eyes: "#2aa6cc", psiDagger: "#e050f4" },
    clips: [
        { action: "idle", frameRate: 3, frames: [{ pose: "idle0" }, { pose: "idle1" }] },
        { action: "walking", frameRate: 10, frames: Array.from({ length: WALK_FRAMES }, (_, index) => ({ pose: `walk${index}` })) },
        // Legacy row of `attacking1`: 6 frames, the dagger released on the third (two ticks conjuring, three of follow-through).
        {
            action: "attacking1", frameRate: 12, frames: [
                { pose: "summon" }, { pose: "windup" }, { pose: "hurl", impact: true }, { pose: "hurlFollow" }, { pose: "hurlRecover" }, { pose: "idle1" },
            ],
        },
        // Legacy row of `attacking2`: 5 frames, the dagger released on the third (two ticks conjuring, two of follow-through).
        {
            action: "attacking2", frameRate: 12, frames: [
                { pose: "temple" }, { pose: "aim" }, { pose: "push", impact: true }, { pose: "pushFollow" }, { pose: "idle1" },
            ],
        },
        { action: "casting", frameRate: 8, frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast${index}` })) },
    ],
    // The spiky hair rises above the default top.
    portrait: { crop: { x: 14.5, y: 4.5, size: 35 } },
}
