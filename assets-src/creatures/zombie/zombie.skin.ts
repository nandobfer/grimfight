/**
 * Zombie skin, rig and clips (GRI-36): the first monster from the rig and the first replacement of
 * a legacy LPC sheet. Keeps the identity of zombie.png (pale dead skin, red wounds, torn rags) on a
 * hunched build: dropped shoulders, long arms and a head pushed forward of the body.
 *
 * Movement contrast with Dranho and Iago: a heavy, lurching gait that drags one foot, arms held
 * out in front, and slow attacks with a long rear-back before the weight falls forward. Timing
 * follows the LPC sheet it replaces (`LPC_TIMING_REFERENCE`): its second attack lands later in
 * the animation than the SVG creatures' one.
 */
import { proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, layerPoses, loopPulse, plantFeet, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

export const ZOMBIE_RIG = proportionedHumanoidRig("humanoid-zombie", {
    shoulder: 1.5,
    shoulderDrop: 1.5,
    hip: 0.5,
    headDrop: 2.5,
    headForward: -2.5,
    arm: 2.5,
})

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-miasma`, bone: "fxAura", view, layer: "fx", effect: "miasma" },
        { id: `${p}-claw`, bone: "fxHand", view, layer: "fx", effect: "claw" },
        { id: `${p}-bite`, bone: "fxHand", view, layer: "fx", effect: "bite" },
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

/** Hunch shared by every pose: torso bent forward in profile, crooked shoulders and a tilted head. */
const posture: Pose = {
    views: {
        side: { torso: { rot: -10 }, head: { rot: -4 } },
        front: { torso: { rot: 2 }, head: { rot: -6 } },
        back: { torso: { rot: -2 }, head: { rot: 6 } },
    },
}

function frontBack(map: BonePoseMap): { front: BonePoseMap; back: BonePoseMap } {
    return { front: map, back: map }
}

/** Arms held out toward the prey: forward in profile, dangling and slightly inward from the front. */
const reachingArms: Pose = {
    views: {
        ...frontBack({ upperArmL: { rot: -6 }, lowerArmL: { rot: -14 }, upperArmR: { rot: 10 }, lowerArmR: { rot: 12 } }),
        side: { upperArmL: { rot: 64 }, lowerArmL: { rot: 14 }, upperArmR: { rot: 54 }, lowerArmR: { rot: 18 } },
    },
}

function zombie(...layers: Pose[]): Pose {
    return layerPoses(posture, ...layers)
}

function idle(sway: number): Pose {
    return zombie(reachingArms, {
        bones: { torso: { y: Math.abs(sway) * 0.8 } },
        views: {
            ...frontBack({ torso: { rot: 2 * sway }, head: { rot: -4 * sway }, upperArmL: { rot: 4 * sway }, upperArmR: { rot: 4 * sway } }),
            side: { torso: { rot: -1.5 * Math.abs(sway) }, head: { rot: 4 * sway }, upperArmL: { rot: 4 * sway }, upperArmR: { rot: -3 * sway } },
        },
    })
}

/** Heavy lurch: short stride, strong hip sway and bounce, little arm swing. */
export const ZOMBIE_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 17,
    knee: 14,
    bob: 1.2,
    lean: 0,
    armSwing: 5,
    frontArmSwing: 3,
    pelvisSway: 5,
    lift: 1,
    glow: 0,
}

/** One phase of the shamble: the far (`R`) leg barely bends, so its foot drags. */
function walk(index: number): Pose {
    const liftR = Math.max(0, -Math.cos((Math.PI * 2 * index) / WALK_FRAMES))
    return zombie(walkPose(index, WALK_FRAMES, ZOMBIE_WALK_STYLE), reachingArms, {
        views: {
            side: { shinR: { rot: 11 * liftR } },
            front: { shinR: { y: 0.8 * liftR } },
            back: { shinR: { y: 0.8 * liftR } },
        },
    })
}

/** Poison drain: arms raised, the miasma swelling and turning around him. */
function drain(index: number): Pose {
    const pulse = loopPulse(index, CAST_FRAMES)
    return zombie({
        bones: {
            torso: { y: -0.6 * pulse },
            fxAura: { rot: (360 / CAST_FRAMES) * index, sx: 0.85 + 0.15 * pulse, sy: 0.85 + 0.15 * pulse },
            shadow: { sx: 1.1, sy: 1.1 },
        },
        views: {
            ...frontBack({ upperArmL: { rot: 120 + 8 * pulse }, lowerArmL: { rot: 20 }, upperArmR: { rot: -120 - 8 * pulse }, lowerArmR: { rot: -20 }, head: { rot: 6 } }),
            side: { torso: { rot: 6 }, head: { rot: 10 }, upperArmL: { rot: 118 + 8 * pulse }, lowerArmL: { rot: 16 }, upperArmR: { rot: 108 + 8 * pulse }, lowerArmR: { rot: 12 } },
        },
        effects: { miasma: 0.45 + 0.55 * pulse },
    })
}

const poses: Record<string, Pose> = {
    idle_0: idle(-1),
    idle_1: idle(1),

    // First strike: both claws rear up, then the whole weight falls forward in a downward rake.
    atk1_ready: zombie(reachingArms),
    atk1_rear: zombie({
        bones: { pelvis: { y: 0.4 } },
        views: {
            ...frontBack({ pelvis: { x: 0 }, torso: { y: -1.2 }, head: { rot: 6 }, upperArmL: { rot: 132 }, lowerArmL: { rot: 24 }, upperArmR: { rot: -132 }, lowerArmR: { rot: -24 } }),
            side: { pelvis: { x: 1.4 }, torso: { rot: 9 }, head: { rot: 8 }, thighL: { rot: 6 }, thighR: { rot: -8 }, upperArmL: { rot: 150 }, lowerArmL: { rot: 22 }, upperArmR: { rot: 138 }, lowerArmR: { rot: 20 } },
        },
    }),
    atk1_lunge: zombie({
        bones: { pelvis: { y: 0.6 } },
        views: {
            ...frontBack({ torso: { y: -0.4 }, upperArmL: { rot: 96 }, lowerArmL: { rot: 10 }, upperArmR: { rot: -96 }, lowerArmR: { rot: -10 } }),
            side: { pelvis: { x: -0.6 }, torso: { rot: -6 }, thighL: { rot: 14 }, thighR: { rot: -12 }, upperArmL: { rot: 112 }, lowerArmL: { rot: 10 }, upperArmR: { rot: 104 }, lowerArmR: { rot: 10 } },
        },
    }),
    atk1_rake: zombie({
        bones: { pelvis: { y: 0.6 } },
        views: {
            ...frontBack({ torso: { y: 1.2 }, head: { rot: -4 }, upperArmL: { rot: -24 }, lowerArmL: { rot: -30 }, upperArmR: { rot: 24 }, lowerArmR: { rot: 30 } }),
            side: { pelvis: { x: -2 }, torso: { rot: -16 }, head: { rot: -6 }, thighL: { rot: 22 }, shinL: { rot: -6 }, thighR: { rot: -18 }, shinR: { rot: -8 }, upperArmL: { rot: 40 }, lowerArmL: { rot: -12 }, upperArmR: { rot: 32 }, lowerArmR: { rot: -8 } },
        },
        effects: { claw: 1 },
    }),
    atk1_follow: zombie({
        bones: { pelvis: { y: 0.5 } },
        views: {
            ...frontBack({ torso: { y: 1 }, upperArmL: { rot: -34 }, lowerArmL: { rot: -20 }, upperArmR: { rot: 34 }, lowerArmR: { rot: 20 } }),
            side: { pelvis: { x: -1.6 }, torso: { rot: -14 }, thighL: { rot: 20 }, thighR: { rot: -16 }, upperArmL: { rot: 16 }, lowerArmL: { rot: -6 }, upperArmR: { rot: 10 }, lowerArmR: { rot: -4 } },
        },
        effects: { claw: 0.4 },
    }),
    atk1_recover: zombie(reachingArms, {
        views: {
            ...frontBack({ torso: { y: 0.4 } }),
            side: { pelvis: { x: -0.6 }, torso: { rot: -4 }, thighL: { rot: 8 }, thighR: { rot: -8 } },
        },
    }),

    // Second strike: the head draws back, then the body throws itself forward into a bite.
    atk2_ready: zombie(reachingArms),
    atk2_rear: zombie({
        bones: { pelvis: { y: 0.6 } },
        views: {
            ...frontBack({ torso: { y: -1.4 }, head: { y: -1 }, upperArmL: { rot: 40 }, lowerArmL: { rot: 10 }, upperArmR: { rot: -40 }, lowerArmR: { rot: -10 } }),
            side: { pelvis: { x: 1.2 }, torso: { rot: 6 }, head: { rot: 12 }, thighL: { rot: 4 }, thighR: { rot: -6 }, upperArmL: { rot: 30 }, lowerArmL: { rot: 14 }, upperArmR: { rot: 22 }, lowerArmR: { rot: 10 } },
        },
    }),
    atk2_lunge: zombie({
        bones: { pelvis: { y: 0.6 } },
        views: {
            ...frontBack({ torso: { y: 0.6 }, head: { y: 0.6 }, upperArmL: { rot: 14 }, lowerArmL: { rot: -24 }, upperArmR: { rot: -14 }, lowerArmR: { rot: 24 } }),
            side: { pelvis: { x: -1.2 }, torso: { rot: -14 }, head: { rot: -8 }, thighL: { rot: 16 }, thighR: { rot: -14 }, upperArmL: { rot: 78 }, lowerArmL: { rot: 8 }, upperArmR: { rot: 70 }, lowerArmR: { rot: 10 } },
        },
    }),
    atk2_bite: zombie({
        bones: { pelvis: { y: 0.6 } },
        views: {
            front: { torso: { y: 1.6 }, head: { y: 2.2, sx: 1.06, sy: 1.06 }, upperArmL: { rot: -20 }, lowerArmL: { rot: -40 }, upperArmR: { rot: 20 }, lowerArmR: { rot: 40 } },
            back: { torso: { y: -0.6 }, head: { y: -1.6, sx: 0.96, sy: 0.96 }, upperArmL: { rot: -20 }, lowerArmL: { rot: -40 }, upperArmR: { rot: 20 }, lowerArmR: { rot: 40 } },
            side: {
                pelvis: { x: -2.2 },
                torso: { rot: -22 },
                head: { rot: -12 },
                thighL: { rot: 22 },
                shinL: { rot: -6 },
                thighR: { rot: -20 },
                shinR: { rot: -10 },
                upperArmL: { rot: 72 },
                lowerArmL: { rot: -18 },
                upperArmR: { rot: 62 },
                lowerArmR: { rot: -14 },
            },
        },
        effects: { bite: 1 },
    }),
    atk2_recover: zombie(reachingArms, {
        views: {
            ...frontBack({ torso: { y: 0.6 } }),
            side: { pelvis: { x: -0.8 }, torso: { rot: -6 }, thighL: { rot: 8 }, thighR: { rot: -8 } },
        },
        effects: { bite: 0.3 },
    }),
}

// Attacks lunge with wide stances: the soles stay flat on the ground.
for (const name of Object.keys(poses)) if (name.startsWith("atk")) poses[name] = plantFeet(poses[name])
for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = walk(index)
for (let index = 0; index < CAST_FRAMES; index++) poses[`cast_${index}`] = drain(index)

export const ZOMBIE_POSES: PoseLibrary = poses

/**
 * Loop lengths and impact fractions of zombie.png (LPC): the first attack lands halfway, the
 * second at two thirds. LPC sheets have no casting row, so the drain keeps the standard loop.
 */
export const ZOMBIE_CLIPS: readonly ClipDef[] = [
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
            { pose: "atk1_rear", hold: 2 },
            { pose: "atk1_lunge" },
            { pose: "atk1_rake", hold: 2, impact: true },
            { pose: "atk1_follow" },
            { pose: "atk1_recover" },
        ],
    },
    {
        action: "attacking2",
        frameRate: 10,
        frames: [
            { pose: "atk2_ready" },
            { pose: "atk2_rear", hold: 2 },
            { pose: "atk2_lunge" },
            { pose: "atk2_bite", impact: true },
            { pose: "atk2_recover" },
        ],
    },
    {
        action: "casting",
        frameRate: 8,
        frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast_${index}` })),
    },
]

export const ZOMBIE_SKIN: SkinDef = {
    name: "zombie",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        front: ["f-shadow", "f-miasma", ...legs("f"), "f-pelvis", "f-torso", "f-head", ...armL("f"), ...armR("f"), "f-claw", "f-bite"],
        // Facing away: the bite and rake happen in front of him, so behind him on screen.
        back: ["b-shadow", "b-claw", "b-bite", "b-miasma", ...legs("b"), "b-pelvis", "b-torso", ...armL("b"), ...armR("b"), "b-head"],
        side: ["s-shadow", "s-miasma", ...armR("s"), "s-foot-r", "s-shin-r", "s-thigh-r", "s-foot-l", "s-shin-l", "s-thigh-l", "s-pelvis", "s-torso", "s-head", ...armL("s"), "s-claw", "s-bite"],
    },
    outline: { color: "#1c1a14", alphaThreshold: 150 },
    palette: {
        outline: "#1c1a14",
        skinLight: "#d9dcc0",
        skin: "#b3b893",
        skinDark: "#7e8565",
        wound: "#7a2a2a",
        rag: "#6b5946",
        pants: "#4a4658",
        rope: "#8a7550",
        eye: "#d4e85a",
        miasma: "#84cc16",
    },
    clips: ZOMBIE_CLIPS,
}
