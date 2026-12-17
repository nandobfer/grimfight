import { armedRig, proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, idlePose, layerPoses, loopPulse, plantFeet, WALK_FRAMES, walkPose } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/**
 * Statikk (GRI-55): quick golden swordsman with a huge spiky golden hair, dark brown skin and cyan
 * eyes, a golden breastplate banded in bronze over grey chainmail, golden gauntlets and boots and a
 * golden longsword. Each attack keeps the frame count and impact frame of the legacy sheet row the
 * class plays (`STATIKK_ATTACK_SHEET.rows`): the long sweeping cut (`attacking1`, 6 ticks) and the
 * short hooked crescent (`attacking2`, 5 ticks), both landing on the third tick. The golden slash
 * arcs reach past the 64x64 frame, inside the draw margins of the GRI-57 standard.
 *
 * Kit: the body and the sword, the same in every clip (the legacy walk already carries the sword; idle
 * and casting complete it from there). The slash arcs, the blade glint and the static sparks are
 * effects, never equipment.
 */
export const STATIKK_RIG = armedRig(proportionedHumanoidRig("humanoid-statikk", { shoulder: 1 }))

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
        { id: `${prefix}-crescent`, bone: "root", view, layer: "fx", effect: "crescent" },
        { id: `${prefix}-glint`, bone: "weapon", view, layer: "fx", effect: "glint" },
        { id: `${prefix}-static`, bone: "weapon", view, layer: "fx", effect: "static" },
    ]
})

const legs = ["boot-r", "shin-r", "thigh-r", "boot-l", "shin-l", "thigh-l", "pelvis"]
const farArm = ["upperarm-r", "forearm-r", "hand-r"]
const swordArm = ["upperarm-l", "forearm-l", "sword", "hand-l", "glint", "static"]
const order = (view: RigView, ids: string[]) => ids.map((id) => `${view[0]}-${id}`)

function arms(front: BonePoseMap, side: BonePoseMap, back = front): NonNullable<Pose["views"]> {
    return { front, back, side }
}

/** Sword held low at the side, the blade pointing down and out, like the legacy walk. */
const guard = arms(
    { upperArmL: { rot: 8 }, lowerArmL: { rot: -30 }, weapon: { rot: 240 } },
    { upperArmL: { rot: 16 }, lowerArmL: { rot: 30 }, weapon: { rot: 66 } },
)
/** Light, quick step of a swift duelist: long stride, a little bob. */
const walkStyle = { ...DEFAULT_WALK_STYLE, stride: 20, knee: 22, bob: 0.75, lift: 1.6, armSwing: 6, pelvisSway: 0.6, glow: 0 }

const poses: Record<string, Pose> = {
    idle0: idlePose(0, 0, guard),
    idle1: idlePose(0.7, 0, guard),
    /** Long cut, tick 1: the sword drawn up beside the shoulder. */
    raise: {
        views: arms(
            { torso: { rot: -5 }, upperArmL: { rot: 138 }, lowerArmL: { rot: 32 }, weapon: { rot: 10 } },
            { torso: { rot: 6 }, upperArmL: { rot: 143 }, lowerArmL: { rot: 28 }, weapon: { rot: -5 } },
        ),
        effects: { glint: 0.7 },
    },
    /** Tick 2: wound back behind the body, weight on the back foot. */
    windup: {
        views: arms(
            { pelvis: { x: 1 }, torso: { rot: 8 }, upperArmL: { rot: 112 }, lowerArmL: { rot: 30 }, weapon: { rot: 8 } },
            { pelvis: { x: 1.5 }, torso: { rot: 10 }, upperArmL: { rot: -112 }, lowerArmL: { rot: -28 }, weapon: { rot: -8 } },
        ),
        effects: { glint: 1 },
    },
    /** Impact (tick 3): the blade sweeps across the front and leaves the long golden arc. */
    sweep: {
        views: arms(
            { pelvis: { x: -1.5 }, torso: { rot: -9 }, upperArmL: { rot: -49 }, lowerArmL: { rot: -31 }, weapon: { rot: -15 } },
            { pelvis: { x: -2 }, torso: { rot: -12 }, upperArmL: { rot: 75 }, lowerArmL: { rot: 14 }, weapon: { rot: 18 } },
        ),
        effects: { sweep: 1 },
    },
    sweepFollow: {
        views: arms(
            { pelvis: { x: -1 }, torso: { rot: -11 }, upperArmL: { rot: -72 }, lowerArmL: { rot: -25 }, weapon: { rot: -13 } },
            { pelvis: { x: -1.5 }, torso: { rot: -10 }, upperArmL: { rot: 53 }, lowerArmL: { rot: 7 }, weapon: { rot: 25 } },
        ),
        effects: { sweep: 0.4 },
    },
    sweepRecover: {
        views: arms(
            { pelvis: { x: -0.5 }, torso: { rot: -5 }, upperArmL: { rot: -30 }, lowerArmL: { rot: -28 }, weapon: { rot: 300 } },
            { pelvis: { x: -0.8 }, torso: { rot: -5 }, upperArmL: { rot: 36 }, lowerArmL: { rot: 18 }, weapon: { rot: 40 } },
        ),
    },
    /** Hooked crescent, tick 1: the sword pulled low and back. */
    low: {
        views: arms(
            { pelvis: { x: 1 }, torso: { rot: 6 }, upperArmL: { rot: 40 }, lowerArmL: { rot: 20 }, weapon: { rot: 160 } },
            { pelvis: { x: 1.5 }, torso: { rot: 8 }, upperArmL: { rot: -50 }, lowerArmL: { rot: -20 }, weapon: { rot: -150 } },
        ),
        effects: { glint: 0.6 },
    },
    /** Tick 2: the blade cocked behind the hip, ready to whip up. */
    cock: {
        views: arms(
            { pelvis: { x: 1.5 }, torso: { rot: 9 }, upperArmL: { rot: 70 }, lowerArmL: { rot: 30 }, weapon: { rot: 130 } },
            { pelvis: { x: 2 }, torso: { rot: 11 }, upperArmL: { rot: -80 }, lowerArmL: { rot: -30 }, weapon: { rot: -120 } },
        ),
        effects: { glint: 1 },
    },
    /** Impact (tick 3): the blade whips up across the front and curls the golden crescent. */
    hook: {
        views: arms(
            { pelvis: { x: -1 }, torso: { rot: -8 }, upperArmL: { rot: 150 }, lowerArmL: { rot: 20 }, weapon: { rot: 0 } },
            { pelvis: { x: -2 }, torso: { rot: -12 }, upperArmL: { rot: 140 }, lowerArmL: { rot: 22 }, weapon: { rot: 10 } },
        ),
        effects: { crescent: 1 },
    },
    /** Static charge: the sword held across the body at shoulder height, the blade crackling. */
    charge: {
        views: arms(
            { torso: { rot: -3 }, upperArmL: { rot: 70 }, lowerArmL: { rot: 40 }, weapon: { rot: 60 } },
            { torso: { rot: 4 }, upperArmL: { rot: -70 }, lowerArmL: { rot: -40 }, weapon: { rot: -60 } },
        ),
        effects: { glint: 0.6 },
    },
    hookFollow: {
        views: arms(
            { pelvis: { x: -0.5 }, torso: { rot: -6 }, upperArmL: { rot: 128 }, lowerArmL: { rot: 30 }, weapon: { rot: 20 } },
            { pelvis: { x: -1.5 }, torso: { rot: -8 }, upperArmL: { rot: 120 }, lowerArmL: { rot: 30 }, weapon: { rot: 30 } },
        ),
        effects: { crescent: 0.4 },
    },
}

export const STATIKK_ATTACK_POSES = ["raise", "windup", "sweep", "sweepFollow", "sweepRecover", "low", "cock", "hook", "hookFollow"] as const
for (const name of STATIKK_ATTACK_POSES) poses[name] = plantFeet(poses[name])
for (let index = 0; index < WALK_FRAMES; index++) {
    // Flat soles and the pelvis lifted by half the bob, so the stepping boot never crosses the feet line (as Laherce).
    poses[`walk${index}`] = plantFeet(layerPoses(walkPose(index, WALK_FRAMES, walkStyle), { bones: { pelvis: { y: -0.5 * walkStyle.bob } }, views: guard }))
}
/** Static charge: the sword held up across the body, sparks crackling along the blade. */
for (let index = 0; index < CAST_FRAMES; index++) {
    const pulse = loopPulse(index, CAST_FRAMES)
    poses[`cast${index}`] = layerPoses(poses.charge, { bones: { torso: { y: -0.5 * pulse } }, effects: { glint: 0.3 + 0.5 * pulse, static: 0.35 + 0.65 * pulse } })
}

const attack = (action: ClipDef["action"], frames: ClipDef["frames"]): ClipDef => ({ action, frameRate: 12, frames })

export const STATIKK_POSES = poses
export const STATIKK_SKIN: SkinDef = {
    name: "statikk",
    sources: ["parts/defs.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg", "parts/fx.svg"],
    parts,
    drawOrder: {
        front: order("front", ["shadow", ...legs, "hair-back", "torso", ...farArm, "head", "hair", ...swordArm, "sweep", "crescent"]),
        back: order("back", ["shadow", "sweep", "crescent", ...swordArm, ...legs, "torso", ...farArm, "hair"]),
        side: order("side", ["shadow", ...farArm, ...legs, "torso", "hair-back", "head", "hair", ...swordArm, "sweep", "crescent"]),
    },
    outline: { color: "#1a0d06", alphaThreshold: 150 },
    palette: { gold: "#f0a92a", band: "#c8651a", mail: "#6c6c76", hair: "#ffc83c", skin: "#5a3020", eyes: "#3ad6ff" },
    clips: [
        { action: "idle", frameRate: 3, frames: [{ pose: "idle0" }, { pose: "idle1" }] },
        { action: "walking", frameRate: 10, frames: Array.from({ length: WALK_FRAMES }, (_, index) => ({ pose: `walk${index}` })) },
        // Legacy row of `attacking1`: 6 frames, the cut landing on the third (two ticks of anticipation, three of follow-through).
        attack("attacking1", [
            { pose: "raise" }, { pose: "windup" }, { pose: "sweep", impact: true }, { pose: "sweepFollow" }, { pose: "sweepRecover" }, { pose: "idle1" },
        ]),
        // Legacy row of `attacking2`: 5 frames, the crescent landing on the third (two ticks of anticipation, two of follow-through).
        attack("attacking2", [{ pose: "low" }, { pose: "cock" }, { pose: "hook", impact: true }, { pose: "hookFollow" }, { pose: "idle1" }]),
        { action: "casting", frameRate: 8, frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast${index}` })) },
    ],
}
