/**
 * Initial pose library and generic clips of the humanoid rig (GRI-35). Character-agnostic: a
 * skin binds its art to the bones and reuses these clips (or its own) in the atlas.
 *
 * Conventions (screen space, y down): positive rotation is clockwise. A hanging limb rotated
 * positively swings to screen-left, which is "forward" in the `side` view (it faces left) and
 * "outward" for the `L` arm in `front`/`back`; the `R` arm mirrors it with negative angles.
 * In `side`, a negative torso rotation leans forward.
 *
 * Effects (0..1, drive parts bound to them): `glow` (hands), `aura` (channel halo),
 * `orb` (gathered bolt of the first strike), `burst` (rune flash of the second strike).
 */
import type { BonePoseMap, ClipDef, Pose, PoseLibrary, RigView } from "../../../scripts/creature-rig/types.ts"

const TAU = Math.PI * 2

/** Arms raised symmetrically in the front and back views (`L` angle; `R` mirrors it). */
export function frontArms(upper: number, lower: number): BonePoseMap {
    return {
        upperArmL: { rot: upper },
        lowerArmL: { rot: lower },
        upperArmR: { rot: -upper },
        lowerArmR: { rot: -lower },
    }
}

export function sideArms(near: number, far: number, nearLower = 0, farLower = 0): BonePoseMap {
    return {
        upperArmL: { rot: near },
        lowerArmL: { rot: nearLower },
        upperArmR: { rot: far },
        lowerArmR: { rot: farLower },
    }
}

export const restArms: NonNullable<Pose["views"]> = {
    front: frontArms(4, -6),
    back: frontArms(4, -6),
    side: sideArms(6, -4, 8, 6),
}

const VIEWS: readonly RigView[] = ["front", "back", "side"]

function layerBoneMaps(maps: readonly (BonePoseMap | undefined)[]): BonePoseMap | undefined {
    const present = maps.filter((map): map is BonePoseMap => Boolean(map))
    if (present.length === 0) return undefined
    const result: Record<string, { rot: number; x: number; y: number; sx: number; sy: number }> = {}
    for (const map of present) {
        for (const [bone, change] of Object.entries(map)) {
            const current = result[bone] ?? { rot: 0, x: 0, y: 0, sx: 1, sy: 1 }
            result[bone] = {
                rot: current.rot + (change.rot ?? 0),
                x: current.x + (change.x ?? 0),
                y: current.y + (change.y ?? 0),
                sx: current.sx * (change.sx ?? 1),
                sy: current.sy * (change.sy ?? 1),
            }
        }
    }
    return result
}

/**
 * Poses stacked into one: per bone, rotations and offsets add and scales multiply (the same rule the
 * skeleton uses for `views` over `bones`); later effects override earlier ones. Lets a creature
 * reuse a generic pose and add its own posture or limb changes on top.
 */
export function layerPoses(...poses: readonly Pose[]): Pose {
    const views: Partial<Record<RigView, BonePoseMap>> = {}
    for (const view of VIEWS) {
        const layered = layerBoneMaps(poses.map((pose) => pose.views?.[view]))
        if (layered) views[view] = layered
    }
    const effects = Object.assign({}, ...poses.map((pose) => pose.effects ?? {})) as Record<string, number>
    return {
        bones: layerBoneMaps(poses.map((pose) => pose.bones)) ?? {},
        views,
        effects,
    }
}

/**
 * Keeps the soles flat in the side view: each foot turns back by its leg's total rotation (thigh +
 * shin), so a lunge or a wide stance does not tip a heel or toe below the ground line.
 */
export function plantFeet(pose: Pose): Pose {
    const rotation = (bone: string) => (pose.bones?.[bone]?.rot ?? 0) + (pose.views?.side?.[bone]?.rot ?? 0)
    return layerPoses(pose, {
        views: {
            side: {
                footL: { rot: -(rotation("thighL") + rotation("shinL")) },
                footR: { rot: -(rotation("thighR") + rotation("shinR")) },
            },
        },
    })
}

/** Resting pose with a breath offset on the torso; `arms` replaces the resting arms. */
export function idlePose(breath: number, glow: number, arms: Pose["views"] = restArms): Pose {
    return {
        bones: { torso: { y: breath } },
        views: arms,
        effects: { glow },
    }
}

/**
 * How a creature walks. The default is Dranho's light glide; heavier or more athletic creatures
 * change stride, bounce, lean and arm swing instead of writing a new cycle.
 */
export interface WalkStyle {
    /** Thigh swing (degrees) in the side view. */
    stride: number
    /** Knee bend (degrees) of the lifted leg in the side view. */
    knee: number
    /** Vertical bounce of the pelvis (multiplies the contact/passing offset). */
    bob: number
    /** Torso rotation in the side view (negative leans forward). */
    lean: number
    /** Arm swing (degrees) in the side view. */
    armSwing: number
    /** Arm swing (degrees) in the front and back views. */
    frontArmSwing: number
    /** Hip sway (degrees) in the front and back views. */
    pelvisSway: number
    /** Foot lift (pixels) in the front and back views. */
    lift: number
    glow: number
}

export const DEFAULT_WALK_STYLE: WalkStyle = {
    stride: 26,
    knee: 26,
    bob: 1,
    lean: -3,
    armSwing: 18,
    frontArmSwing: 6,
    pelvisSway: 2,
    lift: 1.5,
    glow: 0.2,
}

/** One of `count` evenly spaced phases of the walk cycle (contact, passing and lift on each side). */
export function walkPose(index: number, count: number, style: WalkStyle = DEFAULT_WALK_STYLE): Pose {
    const phase = (TAU * index) / count
    const swing = Math.sin(phase)
    const liftL = Math.max(0, Math.cos(phase))
    const liftR = Math.max(0, -Math.cos(phase))
    const bob = style.bob * (Math.abs(swing) - 0.5)

    return {
        bones: { pelvis: { y: bob } },
        views: {
            side: {
                torso: { rot: style.lean },
                thighL: { rot: style.stride * swing },
                shinL: { rot: -style.knee * liftL },
                thighR: { rot: -style.stride * swing },
                shinR: { rot: -style.knee * liftR },
                upperArmL: { rot: -style.armSwing * swing + 4 },
                lowerArmL: { rot: 10 },
                upperArmR: { rot: style.armSwing * swing - 2 },
                lowerArmR: { rot: 8 },
            },
            front: {
                pelvis: { rot: style.pelvisSway * swing },
                shinL: { y: -style.lift * liftL },
                shinR: { y: -style.lift * liftR },
                upperArmL: { rot: 4 + style.frontArmSwing * swing },
                lowerArmL: { rot: -6, sy: 1 - 0.12 * Math.max(0, swing) },
                upperArmR: { rot: -4 + style.frontArmSwing * swing },
                lowerArmR: { rot: 6, sy: 1 - 0.12 * Math.max(0, -swing) },
            },
            back: {
                pelvis: { rot: -style.pelvisSway * swing },
                shinL: { y: -style.lift * liftL },
                shinR: { y: -style.lift * liftR },
                upperArmL: { rot: 4 - style.frontArmSwing * swing },
                lowerArmL: { rot: -6 },
                upperArmR: { rot: -4 - style.frontArmSwing * swing },
                lowerArmR: { rot: 6 },
            },
        },
        effects: { glow: style.glow },
    }
}

/** One of `count` phases of the channel loop: arms raised, halo turning and pulsing. */
export function castPose(index: number, count: number): Pose {
    const t = index / count
    const pulse = 0.5 - 0.5 * Math.cos(TAU * t)
    const auraScale = 0.88 + 0.22 * pulse

    return {
        bones: {
            torso: { y: -0.5 * pulse },
            fxAura: { rot: 60 * t, sx: auraScale, sy: auraScale },
            shadow: { sx: 1.2, sy: 1.15 },
        },
        views: {
            front: frontArms(122 + 6 * pulse, 24),
            back: frontArms(122 + 6 * pulse, 24),
            side: sideArms(108 + 6 * pulse, 100 + 6 * pulse, 16, 12),
        },
        effects: { glow: 0.75 + 0.25 * pulse, aura: 0.45 + 0.55 * pulse },
    }
}

/** Poses of the generic walk and channel loops: their frame rates keep the standard loop lengths. */
export const WALK_FRAMES = 9
export const CAST_FRAMES = 7

/** Pulse in [0, 1] of phase `index` of a `count`-pose loop (0 at the start, 1 halfway). */
export function loopPulse(index: number, count: number): number {
    return 0.5 - 0.5 * Math.cos((TAU * index) / count)
}

const poses: Record<string, Pose> = {
    idle_0: idlePose(0, 0.25),
    idle_1: idlePose(1, 0.4),

    // First strike: both hands gather a bolt and thrust it forward.
    atk1_ready: { views: restArms, effects: { glow: 0.45 } },
    atk1_windup: {
        views: {
            side: { ...sideArms(-38, -32, -18, -14), torso: { rot: 6 } },
            front: { ...frontArms(40, 30), torso: { y: -1 } },
            back: { ...frontArms(40, 30), torso: { y: -1 } },
        },
        effects: { glow: 0.75 },
    },
    atk1_charge: {
        views: {
            side: { ...sideArms(-48, -40, -22, -18), torso: { rot: 8 }, fxHand: { x: 6, y: 2 } },
            front: { ...frontArms(52, 40), torso: { y: -1.5 }, fxHand: { y: -5 } },
            back: { ...frontArms(52, 40), torso: { y: -1.5 }, fxHand: { y: 4 } },
        },
        effects: { glow: 1, orb: 0.55 },
    },
    atk1_strike: {
        views: {
            side: { ...sideArms(84, 72, 8, 6), torso: { rot: -9 }, fxHand: { x: -2 } },
            front: { ...frontArms(-26, -42), torso: { y: 1 }, fxHand: { y: 2 } },
            back: { ...frontArms(160, 10), torso: { y: -1 }, fxHand: { y: -2 } },
        },
        effects: { glow: 1, orb: 1 },
    },
    atk1_follow: {
        views: {
            side: { ...sideArms(64, 54, 10, 8), torso: { rot: -6 }, fxHand: { x: -5, sx: 1.3, sy: 1.3 } },
            front: { ...frontArms(-14, -30), torso: { y: 0.5 }, fxHand: { y: 4, sx: 1.3, sy: 1.3 } },
            back: { ...frontArms(130, 14), fxHand: { y: -4, sx: 1.3, sy: 1.3 } },
        },
        effects: { glow: 0.8, orb: 0.45 },
    },
    atk1_recover: {
        views: {
            side: { ...sideArms(24, 14, 10, 8), torso: { rot: -2 } },
            front: frontArms(10, -10),
            back: frontArms(30, -4),
        },
        effects: { glow: 0.55 },
    },

    // Second strike: the near hand draws a rune overhead and slashes it down.
    atk2_ready: { views: restArms, effects: { glow: 0.45 } },
    atk2_gather: {
        views: {
            side: { ...sideArms(148, 4, 24, 6), torso: { rot: 4 } },
            front: { upperArmL: { rot: 140 }, lowerArmL: { rot: 20 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 8 }, torso: { y: -0.5 } },
            back: { upperArmL: { rot: 140 }, lowerArmL: { rot: 20 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 8 }, torso: { y: -0.5 } },
        },
        effects: { glow: 0.85 },
    },
    atk2_prep: {
        views: {
            side: { ...sideArms(172, -6, 30, 6), torso: { rot: 7 } },
            front: { upperArmL: { rot: 162 }, lowerArmL: { rot: 26 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 10 }, torso: { y: -1 } },
            back: { upperArmL: { rot: 162 }, lowerArmL: { rot: 26 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 10 }, torso: { y: -1 } },
        },
        effects: { glow: 1 },
    },
    atk2_release: {
        views: {
            side: { ...sideArms(62, 10, 6, 8), torso: { rot: -10 } },
            front: { upperArmL: { rot: -34 }, lowerArmL: { rot: -30 }, upperArmR: { rot: -12 }, lowerArmR: { rot: 10 }, torso: { y: 1, rot: 3 } },
            back: { upperArmL: { rot: 150 }, lowerArmL: { rot: -10 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 8 }, torso: { y: -0.5, rot: -3 } },
        },
        effects: { glow: 1, burst: 1 },
    },
    atk2_recover: {
        views: {
            side: { ...sideArms(26, 0, 10, 6), torso: { rot: -3 } },
            front: { upperArmL: { rot: 0 }, lowerArmL: { rot: -14 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 8 } },
            back: { upperArmL: { rot: 30 }, lowerArmL: { rot: -6 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 8 } },
        },
        effects: { glow: 0.6, burst: 0.35 },
    },
}

for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = walkPose(index, WALK_FRAMES)
for (let index = 0; index < CAST_FRAMES; index++) poses[`cast_${index}`] = castPose(index, CAST_FRAMES)

export const HUMANOID_POSES: PoseLibrary = poses

/**
 * Generic clips. Frame rates and holds keep the timing of the standard SVG creatures: loop
 * lengths match theirs and each attack lands at the same fraction of its animation.
 */
export const HUMANOID_CLIPS: readonly ClipDef[] = [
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
        frameRate: 12,
        frames: [
            { pose: "atk1_ready" },
            { pose: "atk1_windup", hold: 2 },
            { pose: "atk1_charge" },
            { pose: "atk1_strike", hold: 2, impact: true },
            { pose: "atk1_follow" },
            { pose: "atk1_recover" },
        ],
    },
    {
        action: "attacking2",
        frameRate: 12,
        frames: [
            { pose: "atk2_ready" },
            { pose: "atk2_gather" },
            { pose: "atk2_prep" },
            { pose: "atk2_release", hold: 2, impact: true },
            { pose: "atk2_recover" },
        ],
    },
    {
        action: "casting",
        frameRate: 8,
        frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast_${index}` })),
    },
]
