/**
 * Frank skin, rig and clips (GRI-60): the first playable character to replace a legacy LPC sheet.
 * Keeps the identity of frank.png (pale yellow-green stitched skin, a tall flat-topped head with a
 * black crop of hair, iron bolts on both sides of the neck, ice-blue eyes and a
 * dark green contour) on a broad build: wide shoulders, heavy arms and a big head. He wears torn,
 * bloody morgue clothes (a pale linen shirt ripped open at the chest, ragged short sleeves, dark
 * trousers torn off at mid-shin), drawn inside the body parts so every clip shows the same outfit.
 *
 * Movement contrast with the zombie: upright and stiff instead of hunched, a heavy stomping gait
 * with locked knees, and two short brawler strikes (a reaching grab and a hook from the other fist)
 * that jolt the target with the drained life. Timing follows the row the legacy class plays
 * (`FRANK_ATTACK_ROW`, via `lpcAttackRowTimingReference`): both attacks land at its impact moment.
 * LPC sheets have no casting row, so the new channel loop keeps the standard cycle.
 */
import { proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, frontArms, idlePose, layerPoses, loopPulse, plantFeet, sideArms, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

export const FRANK_RIG = proportionedHumanoidRig("humanoid-frank", {
    shoulder: 2,
    shoulderDrop: 0.5,
    hip: 0.5,
    arm: 1,
})

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-charge`, bone: "fxAura", view, layer: "fx", effect: "charge" },
        { id: `${p}-jolt`, bone: "fxHand", view, layer: "fx", effect: "jolt" },
        { id: `${p}-sparks`, bone: "head", view, layer: "fx", effect: "sparks" },
        { id: `${p}-foot-l`, bone: "footL", view, layer: "body" },
        { id: `${p}-foot-r`, bone: "footR", view, layer: "body" },
        { id: `${p}-shin-l`, bone: "shinL", view, layer: "body" },
        { id: `${p}-shin-r`, bone: "shinR", view, layer: "body" },
        { id: `${p}-thigh-l`, bone: "thighL", view, layer: "body" },
        { id: `${p}-thigh-r`, bone: "thighR", view, layer: "body" },
        { id: `${p}-pelvis`, bone: "pelvis", view, layer: "body" },
        { id: `${p}-torso`, bone: "torso", view, layer: "body" },
        { id: `${p}-head`, bone: "head", view, layer: "body" },
        { id: `${p}-upperarm-l`, bone: "upperArmL", view, layer: "body" },
        { id: `${p}-forearm-l`, bone: "lowerArmL", view, layer: "body" },
        { id: `${p}-hand-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
    ]
}

const parts: PartDef[] = [...commonParts("front"), ...commonParts("back"), ...commonParts("side")]

const legs = (p: string) => [`${p}-foot-l`, `${p}-foot-r`, `${p}-shin-l`, `${p}-shin-r`, `${p}-thigh-l`, `${p}-thigh-r`]
const armL = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-hand-l`]
const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hand-r`]

// --- Poses -------------------------------------------------------------------------------------

/** Upright, stiff posture shared by every pose: a slight forward stoop of the heavy head. */
const posture: Pose = {
    views: {
        side: { torso: { rot: -2 }, head: { rot: -2 } },
    },
}

function frontBack(map: BonePoseMap): { front: BonePoseMap; back: BonePoseMap } {
    return { front: map, back: map }
}

/** Heavy arms hanging along the bulky torso (they also keep the round portrait's corners clear). */
const heavyArms: Pose["views"] = {
    front: frontArms(-2, 4),
    back: frontArms(-2, 4),
    side: sideArms(6, -4, 10, 8),
}

function frank(...layers: Pose[]): Pose {
    return layerPoses(posture, ...layers)
}

function idle(breath: number): Pose {
    return frank(idlePose(breath * 0.8, 0, heavyArms), {
        views: {
            ...frontBack({ upperArmL: { rot: 2 * breath }, upperArmR: { rot: -2 * breath } }),
            side: { head: { rot: -1.5 * breath } },
        },
    })
}

/** Stomping gait: locked knees, short heavy stride, a bounce and strong hip sway, stiff arms. */
export const FRANK_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 20,
    knee: 10,
    bob: 1.1,
    lean: -1,
    armSwing: 12,
    frontArmSwing: 4,
    pelvisSway: 4,
    lift: 1,
    glow: 0,
}

function walk(index: number): Pose {
    return frank(walkPose(index, WALK_FRAMES, FRANK_WALK_STYLE), {
        views: {
            ...frontBack({ upperArmL: { rot: 4 }, upperArmR: { rot: -4 } }),
        },
    })
}

/** Channel: fists raised, a crackling field around him and sparks leaping from the bolts. */
function charge(index: number): Pose {
    const pulse = loopPulse(index, CAST_FRAMES)
    return frank({
        bones: {
            torso: { y: -0.6 * pulse },
            fxAura: { rot: (360 / CAST_FRAMES) * index, sx: 0.86 + 0.14 * pulse, sy: 0.86 + 0.14 * pulse },
            shadow: { sx: 1.1, sy: 1.1 },
        },
        views: {
            ...frontBack({ ...frontArms(112 + 8 * pulse, 34), head: { rot: 3 * (pulse - 0.5) } }),
            side: { ...sideArms(104 + 8 * pulse, 96 + 8 * pulse, 22, 16), torso: { rot: 4 }, head: { rot: 6 } },
        },
        effects: { charge: 0.4 + 0.6 * pulse, sparks: index % 2 === 0 ? 1 : 0.55 },
    })
}

const poses: Record<string, Pose> = {
    idle_0: idle(0),
    idle_1: idle(1),

    // First strike: the near arm draws back, then lunges forward into a grab that jolts the target.
    atk1_ready: frank({ views: heavyArms }),
    atk1_windup: frank({
        views: {
            ...frontBack({ torso: { y: -0.8 }, upperArmL: { rot: 44 }, lowerArmL: { rot: 136 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 6 } }),
            side: { pelvis: { x: 0.8 }, torso: { rot: 6 }, head: { rot: 3 }, upperArmL: { rot: -30 }, lowerArmL: { rot: -38 }, upperArmR: { rot: 14 }, lowerArmR: { rot: 10 } },
        },
    }),
    atk1_cock: frank({
        bones: { pelvis: { y: 0.3 } },
        views: {
            ...frontBack({ torso: { y: -1.2 }, head: { rot: 4 }, upperArmL: { rot: 58 }, lowerArmL: { rot: 150 }, upperArmR: { rot: -14 }, lowerArmR: { rot: 8 } }),
            side: { pelvis: { x: 1.4 }, torso: { rot: 9 }, head: { rot: 4 }, thighL: { rot: 5 }, thighR: { rot: -7 }, upperArmL: { rot: -46 }, lowerArmL: { rot: -52 }, upperArmR: { rot: 20 }, lowerArmR: { rot: 12 } },
        },
    }),
    atk1_grab: frank({
        bones: { pelvis: { y: 0.6 } },
        views: {
            // Toward the camera: the arm crosses the chest and the open hand grabs in front of it.
            front: { torso: { y: 1 }, upperArmL: { rot: -30 }, lowerArmL: { rot: -70 }, handL: { sx: 1.15, sy: 1.15 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 4 }, fxHand: { x: -2, y: -8 } },
            // Facing away: the jolt sits on the raised hand, beside the head, so it shows.
            back: { torso: { y: -0.6 }, upperArmL: { rot: 150 }, lowerArmL: { rot: 10 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 4 }, fxHand: { x: -16, y: 4 } },
            side: {
                pelvis: { x: -1.8 },
                torso: { rot: -12 },
                head: { rot: -4 },
                thighL: { rot: 18 },
                shinL: { rot: -4 },
                thighR: { rot: -16 },
                shinR: { rot: -6 },
                upperArmL: { rot: 86 },
                lowerArmL: { rot: 6 },
                handL: { rot: -10 },
                upperArmR: { rot: 8 },
                lowerArmR: { rot: 10 },
                fxHand: { x: -2 },
            },
        },
        effects: { jolt: 1 },
    }),
    atk1_follow: frank({
        bones: { pelvis: { y: 0.5 } },
        views: {
            front: { torso: { y: 0.8 }, upperArmL: { rot: -24 }, lowerArmL: { rot: -56 }, fxHand: { x: -3, y: -7, sx: 1.2, sy: 1.2 } },
            back: { torso: { y: -0.4 }, upperArmL: { rot: 128 }, lowerArmL: { rot: 12 }, fxHand: { x: -18, y: 6, sx: 1.2, sy: 1.2 } },
            side: { pelvis: { x: -1.4 }, torso: { rot: -10 }, thighL: { rot: 16 }, thighR: { rot: -14 }, upperArmL: { rot: 70 }, lowerArmL: { rot: 10 }, upperArmR: { rot: 6 }, lowerArmR: { rot: 8 }, fxHand: { x: -4, sx: 1.2, sy: 1.2 } },
        },
        effects: { jolt: 0.45 },
    }),
    atk1_recover: frank({
        views: {
            ...frontBack({ upperArmL: { rot: 12 }, lowerArmL: { rot: -2 }, upperArmR: { rot: -8 }, lowerArmR: { rot: 4 } }),
            side: { pelvis: { x: -0.6 }, torso: { rot: -4 }, thighL: { rot: 7 }, thighR: { rot: -7 }, upperArmL: { rot: 30 }, lowerArmL: { rot: 12 }, upperArmR: { rot: 2 }, lowerArmR: { rot: 8 } },
        },
    }),

    // Second strike: the other fist coils behind the shoulder, the guard comes up, then a heavy hook.
    atk2_ready: frank({ views: heavyArms }),
    atk2_coil: frank({
        views: {
            // The guard crosses the chest: seen from behind, the body hides it and the arm just hangs.
            front: { torso: { y: -0.6, rot: 2 }, upperArmL: { rot: -16 }, lowerArmL: { rot: -100 }, upperArmR: { rot: -44 }, lowerArmR: { rot: -136 } },
            back: { torso: { y: -0.6, rot: 2 }, upperArmL: { rot: 4 }, lowerArmL: { rot: -6 }, upperArmR: { rot: -44 }, lowerArmR: { rot: -136 } },
            side: { pelvis: { x: 0.8 }, torso: { rot: 7 }, head: { rot: 2 }, upperArmL: { rot: 24 }, lowerArmL: { rot: 46 }, upperArmR: { rot: -36 }, lowerArmR: { rot: -50 } },
        },
    }),
    atk2_wind: frank({
        bones: { pelvis: { y: 0.3 } },
        views: {
            front: { torso: { y: -1, rot: 4 }, head: { rot: -3 }, upperArmL: { rot: -20 }, lowerArmL: { rot: -110 }, upperArmR: { rot: -58 }, lowerArmR: { rot: -150 } },
            back: { torso: { y: -1, rot: 4 }, head: { rot: -3 }, upperArmL: { rot: 4 }, lowerArmL: { rot: -6 }, upperArmR: { rot: -58 }, lowerArmR: { rot: -150 } },
            side: { pelvis: { x: 1.4 }, torso: { rot: 10 }, head: { rot: 3 }, thighL: { rot: 5 }, thighR: { rot: -7 }, upperArmL: { rot: 28 }, lowerArmL: { rot: 52 }, upperArmR: { rot: -52 }, lowerArmR: { rot: -60 } },
        },
    }),
    atk2_hook: frank({
        bones: { pelvis: { y: 0.6 } },
        views: {
            // Toward the camera: the hook swings across the chest, the guard stays up.
            front: { torso: { y: 1, rot: -4 }, upperArmL: { rot: -16 }, lowerArmL: { rot: -96 }, upperArmR: { rot: 32 }, lowerArmR: { rot: 72 }, handR: { sx: 1.15, sy: 1.15 }, fxHand: { x: 3, y: -8 } },
            back: { torso: { y: -0.6, rot: 4 }, upperArmL: { rot: 4 }, lowerArmL: { rot: -6 }, upperArmR: { rot: -150 }, lowerArmR: { rot: -10 }, fxHand: { x: 16, y: 4 } },
            side: {
                pelvis: { x: -2 },
                torso: { rot: -14 },
                head: { rot: -5 },
                thighL: { rot: 18 },
                shinL: { rot: -4 },
                thighR: { rot: -16 },
                shinR: { rot: -6 },
                upperArmL: { rot: 18 },
                lowerArmL: { rot: 48 },
                upperArmR: { rot: 88 },
                lowerArmR: { rot: 4 },
                fxHand: { x: -3 },
            },
        },
        effects: { jolt: 1 },
    }),
    atk2_follow: frank({
        bones: { pelvis: { y: 0.5 } },
        views: {
            front: { torso: { y: 0.8, rot: -3 }, upperArmL: { rot: -12 }, lowerArmL: { rot: -80 }, upperArmR: { rot: 26 }, lowerArmR: { rot: 56 }, fxHand: { x: 4, y: -7, sx: 1.2, sy: 1.2 } },
            back: { torso: { y: -0.4, rot: 3 }, upperArmL: { rot: 4 }, lowerArmL: { rot: -6 }, upperArmR: { rot: -126 }, lowerArmR: { rot: -12 }, fxHand: { x: 18, y: 6, sx: 1.2, sy: 1.2 } },
            side: { pelvis: { x: -1.4 }, torso: { rot: -11 }, thighL: { rot: 16 }, thighR: { rot: -14 }, upperArmL: { rot: 14 }, lowerArmL: { rot: 38 }, upperArmR: { rot: 72 }, lowerArmR: { rot: 8 }, fxHand: { x: -5, sx: 1.2, sy: 1.2 } },
        },
        effects: { jolt: 0.45 },
    }),
    atk2_recover: frank({
        views: {
            ...frontBack({ upperArmL: { rot: 10 }, lowerArmL: { rot: 10 }, upperArmR: { rot: -4 }, lowerArmR: { rot: 2 } }),
            side: { pelvis: { x: -0.6 }, torso: { rot: -4 }, thighL: { rot: 7 }, thighR: { rot: -7 }, upperArmL: { rot: 10 }, lowerArmL: { rot: 18 }, upperArmR: { rot: 30 }, lowerArmR: { rot: 10 } },
        },
    }),
}

// Lunges with wide stances: the soles stay flat on the ground.
for (const name of Object.keys(poses)) if (name.startsWith("atk")) poses[name] = plantFeet(poses[name])
for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = walk(index)
for (let index = 0; index < CAST_FRAMES; index++) poses[`cast_${index}`] = charge(index)

export const FRANK_POSES: PoseLibrary = poses

/**
 * Loop lengths of frank.png (LPC) and the impact moment of the row his class plays: both strikes
 * keep two or more ticks of anticipation and land at that row's fraction. The channel loop keeps the
 * standard cycle (LPC sheets have no casting row).
 */
export const FRANK_CLIPS: readonly ClipDef[] = [
    {
        action: "idle",
        frameRate: 6,
        frames: [
            { pose: "idle_0", hold: 2 },
            { pose: "idle_1", hold: 2 },
        ],
    },
    {
        action: "walking",
        frameRate: 10,
        frames: Array.from({ length: WALK_FRAMES }, (_, index) => ({ pose: `walk_${index}` })),
    },
    {
        action: "attacking1",
        frameRate: 10,
        frames: [
            { pose: "atk1_ready" },
            { pose: "atk1_windup", hold: 2 },
            { pose: "atk1_cock", hold: 2 },
            { pose: "atk1_grab", impact: true },
            { pose: "atk1_follow" },
            { pose: "atk1_recover" },
        ],
    },
    {
        action: "attacking2",
        frameRate: 10,
        frames: [
            { pose: "atk2_ready" },
            { pose: "atk2_coil", hold: 2 },
            { pose: "atk2_wind", hold: 2 },
            { pose: "atk2_hook", impact: true },
            { pose: "atk2_follow" },
            { pose: "atk2_recover" },
        ],
    },
    {
        action: "casting",
        frameRate: 8,
        frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast_${index}` })),
    },
]

export const FRANK_SKIN: SkinDef = {
    name: "frank",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        front: ["f-shadow", "f-charge", ...legs("f"), "f-pelvis", "f-torso", "f-head", "f-sparks", ...armL("f"), ...armR("f"), "f-jolt"],
        // Facing away: the jolt is drawn last, on the raised striking hand beside the head.
        back: ["b-shadow", "b-charge", ...legs("b"), "b-pelvis", "b-torso", ...armL("b"), ...armR("b"), "b-head", "b-sparks", "b-jolt"],
        side: ["s-shadow", "s-charge", ...armR("s"), "s-foot-r", "s-shin-r", "s-thigh-r", "s-foot-l", "s-shin-l", "s-thigh-l", "s-pelvis", "s-torso", "s-head", "s-sparks", ...armL("s"), "s-jolt"],
    },
    outline: { color: "#101925", alphaThreshold: 150 },
    palette: {
        outline: "#101925",
        skinLight: "#f2f0c4",
        skin: "#d4d887",
        skinDark: "#839f6e",
        shade: "#4a7a69",
        deep: "#074337",
        hair: "#260d14",
        bolt: "#4b444c",
        eye: "#57cee4",
        spark: "#a5f3fc",
        shirt: "#bfc3ad",
        pants: "#323a4b",
        belt: "#8a7a5a",
        blood: "#5a1a1e",
        bloodFresh: "#8e2a2a",
    },
    clips: FRANK_CLIPS,
    // First idle pose (front). The broad shoulders reach the bottom corners of the default crop.
    portrait: { crop: { x: 13, y: 8, size: 38 } },
}
