/**
 * Generic poses of the quadruped rig (GRI-56): breathing, the four-legged walk, planted paws and the
 * roar/snarl channel. Creature-agnostic: a skin (bear, jaguar) passes its own style and writes its
 * attacks with these helpers and `layerPoses`.
 *
 * Conventions (screen space, y down, side view facing left): positive rotation is clockwise. A
 * hanging leg rotated positively swings its paw forward (screen-left); a positive `chest` rotation
 * lifts the front half and a positive `head` rotation raises the muzzle. The jaw reaches forward of
 * its hinge, so opening the mouth is a negative `jaw` rotation in the side view (the tip drops) and
 * a downward offset in the front view. Front and back views move paws with offsets only.
 */
import type { BonePoseMap, Pose, PoseLibrary } from "../../../scripts/creature-rig/types.ts"
import { layerPoses } from "./poses.ts"

const TAU = Math.PI * 2

export const QUADRUPED_WALK_FRAMES = 9
export const QUADRUPED_CAST_FRAMES = 7

/** How a quadruped walks: stride, knee fold, bounce, head nod, tail swing and paw lift. */
export interface QuadrupedWalkStyle {
    /** Leg swing (degrees) in the side view. */
    stride: number
    /** Fold (degrees) of the lifted leg's lower bone in the side view. */
    knee: number
    /** Vertical bounce of the body (pixels). */
    bob: number
    /** Head nod (degrees) in the side view, against the bounce. */
    nod: number
    /** Tail swing (degrees). */
    tail: number
    /** Paw lift (pixels) in the front and back views. */
    lift: number
    /** Side-to-side roll (degrees) of the body in the front and back views: the weight of the walk. */
    roll: number
}

export const DEFAULT_QUADRUPED_WALK_STYLE: QuadrupedWalkStyle = {
    stride: 22,
    knee: 30,
    bob: 0.8,
    nod: 3,
    tail: 8,
    lift: 1.4,
    roll: 2,
}

/**
 * One of `count` phases of the walk: diagonal pairs move together (near front with far hind, far
 * front with near hind), the lifted paws fold back and the body bounces on each contact.
 */
export function quadrupedWalkPose(index: number, count: number, style: QuadrupedWalkStyle = DEFAULT_QUADRUPED_WALK_STYLE): Pose {
    const phase = (TAU * index) / count
    const swing = Math.sin(phase)
    const liftA = Math.max(0, Math.cos(phase))
    const liftB = Math.max(0, -Math.cos(phase))
    const bob = -style.bob * Math.abs(swing)

    return {
        bones: { hips: { y: bob }, tail: { rot: style.tail * swing } },
        views: {
            side: {
                frontUpperL: { rot: style.stride * swing },
                frontLowerL: { rot: -style.knee * liftA },
                hindUpperR: { rot: style.stride * swing },
                hindLowerR: { rot: -style.knee * liftA },
                frontUpperR: { rot: -style.stride * swing },
                frontLowerR: { rot: -style.knee * liftB },
                hindUpperL: { rot: -style.stride * swing },
                hindLowerL: { rot: -style.knee * liftB },
                head: { rot: -style.nod * swing },
            },
            front: {
                chest: { rot: style.roll * swing },
                frontLowerL: { y: -style.lift * liftA },
                frontLowerR: { y: -style.lift * liftB },
                hindLowerR: { y: -style.lift * 0.6 * liftA },
                hindLowerL: { y: -style.lift * 0.6 * liftB },
                head: { rot: -style.roll * swing },
            },
            back: {
                hips: { rot: -style.roll * swing },
                hindLowerL: { y: -style.lift * liftB },
                hindLowerR: { y: -style.lift * liftA },
                frontLowerL: { y: -style.lift * 0.6 * liftA },
                frontLowerR: { y: -style.lift * 0.6 * liftB },
            },
        },
    }
}

const LEGS = [
    ["frontUpperL", "frontLowerL", "frontPawL"],
    ["frontUpperR", "frontLowerR", "frontPawR"],
    ["hindUpperL", "hindLowerL", "hindPawL"],
    ["hindUpperR", "hindLowerR", "hindPawR"],
] as const

/**
 * Keeps the pads flat in the side view: each paw turns back by its leg's total rotation (upper +
 * lower, plus the spine bone the leg hangs from), so a crouch or a lunge never tips a claw below the
 * ground line.
 */
export function plantPaws(pose: Pose): Pose {
    const rotation = (bone: string) => (pose.bones?.[bone]?.rot ?? 0) + (pose.views?.side?.[bone]?.rot ?? 0)
    const side: Record<string, { rot: number }> = {}
    for (const [upper, lower, paw] of LEGS) {
        const spine = upper.startsWith("front") ? rotation("hips") + rotation("chest") : rotation("hips")
        side[paw] = { rot: -(spine + rotation(upper) + rotation(lower)) }
    }
    return layerPoses(pose, { views: { side } })
}

/** Resting pose: the chest rises with the breath, the tail sways a little. */
export function quadrupedBreathPose(breath: number, tail = 0): Pose {
    return {
        bones: { chest: { sy: 1 + 0.025 * breath }, neck: { y: -0.2 * breath }, tail: { rot: tail } },
        views: {
            front: { frontUpperL: { sy: 1 / (1 + 0.025 * breath), y: -0.075 * breath }, frontUpperR: { sy: 1 / (1 + 0.025 * breath), y: -0.075 * breath } },
            side: { frontUpperL: { sy: 1 / (1 + 0.025 * breath), y: -0.05 * breath }, frontUpperR: { sy: 1 / (1 + 0.025 * breath), y: -0.05 * breath } },
        },
    }
}

/** Legs spread and bent the same way in every view (a crouch or a braced stance), as a bone map for one view. */
export function crouchLegs(front: number, hind: number): BonePoseMap {
    return {
        frontUpperL: { rot: front },
        frontLowerL: { rot: -front * 1.6 },
        frontUpperR: { rot: front },
        frontLowerR: { rot: -front * 1.6 },
        hindUpperL: { rot: -hind },
        hindLowerL: { rot: hind * 1.6 },
        hindUpperR: { rot: -hind },
        hindLowerR: { rot: hind * 1.6 },
    }
}

/** Pulse in [0, 1] of phase `index` of a `count`-pose loop (0 at the start, 1 halfway). */
export function quadrupedPulse(index: number, count: number): number {
    return 0.5 - 0.5 * Math.cos((TAU * index) / count)
}

interface QuadrupedActionStyle {
    walk: QuadrupedWalkStyle
    /** Height of the raised chest on the first attack. */
    rear: number
    /** Forward motion of the shoulders and head on the bite. */
    reach: number
    /** Height gained on the launch, before the bite connects. */
    leap: number
    /** Positive for a raised roar, negative for a crouched snarl. */
    roar: number
    /**
     * Size of the whole figure (default 1), applied to the `root` bone of every pose: it scales around
     * the feet joint, so paws, shadow and ground line stay on the same pixel. For an animal shown at
     * 1x in the game that has to read larger without changing its in-game scale (and hitbox).
     */
    scale?: number
    /** Side view: claw and bite effects moved back toward the body (frame pixels, default 0). */
    fxInset?: number
}

export function quadrupedActionPoses({ walk, rear, reach, leap, roar, scale = 1, fxInset = 0 }: QuadrupedActionStyle): PoseLibrary {
    const swipeReady: Pose = {
        bones: { chest: { y: -rear }, frontLowerL: { y: -2 }, tail: { rot: -9 } },
        views: {
            side: { chest: { rot: rear * 4 }, frontUpperL: { rot: 29 }, frontLowerL: { rot: -44 }, head: { rot: 7 } },
            front: { frontUpperL: { rot: -24 }, frontLowerL: { rot: 27 }, head: { rot: -9 } },
            back: { frontUpperL: { rot: 24 }, head: { rot: 9 } },
        },
    }
    const swipeHit: Pose = {
        bones: { chest: { y: -1 }, frontLowerL: { y: -2 } },
        views: {
            side: { frontUpperL: { rot: 56 }, frontLowerL: { rot: -12 }, head: { rot: -6 }, fxHand: { x: -2 } },
            front: { frontUpperL: { rot: 44 }, head: { rot: 8 }, fxHand: { x: 5 } },
            back: { frontUpperL: { rot: -44 }, head: { rot: -8 }, fxHand: { x: -5 } },
        },
        effects: { swipe: 0.95 },
    }
    const biteReady: Pose = {
        bones: { tail: { rot: -12 } },
        views: {
            side: { ...crouchLegs(32, 30), hips: { y: 1 }, neck: { x: 2 }, head: { rot: 9 }, jaw: { rot: -14 } },
            front: { head: { y: 1 }, jaw: { y: 1.3 }, frontLowerL: { y: -1 }, frontLowerR: { y: -1 } },
            back: { head: { y: 1 }, hindLowerL: { y: -1 }, hindLowerR: { y: -1 } },
        },
    }
    const biteLaunch: Pose = {
        bones: { hips: { y: -leap }, tail: { rot: 14 } },
        views: {
            side: { chest: { x: -reach / 2, rot: 6 }, frontUpperL: { rot: 44 }, frontUpperR: { rot: 31 }, hindUpperL: { rot: -35 }, hindUpperR: { rot: -26 }, jaw: { rot: -24 } },
            front: { jaw: { y: 2 } },
            back: { head: { y: -2 } },
        },
    }
    const biteHit: Pose = {
        bones: { hips: { y: -1 }, head: { y: 1 } },
        views: {
            side: { chest: { x: -reach * 0.6 }, neck: { x: -reach * 0.4 }, frontUpperL: { rot: 37 }, hindUpperL: { rot: -19 }, head: { rot: -8 }, fxHand: { x: -1 } },
            front: { jaw: { y: 0.5 }, fxHand: { y: -3 } },
            back: { head: { y: -3 } },
        },
        effects: { bite: 0.9 },
    }
    const poses: Record<string, Pose> = {
        idle_0: quadrupedBreathPose(0),
        idle_1: quadrupedBreathPose(1, 4),
        swipe_ready: swipeReady,
        swipe_windup: layerPoses(swipeReady, { bones: { chest: { y: -0.7 } }, views: { side: { frontUpperL: { rot: 15 } } } }),
        swipe_hit: swipeHit,
        swipe_follow: layerPoses(swipeHit, { effects: { swipe: 0 }, views: { side: { frontUpperL: { rot: -31 } }, front: { frontUpperL: { rot: -27 } }, back: { frontUpperL: { rot: 27 } } } }),
        bite_ready: biteReady,
        bite_launch: biteLaunch,
        bite_hit: biteHit,
        bite_follow: { bones: { chest: { y: -0.6 }, tail: { rot: 6 } }, views: { side: { head: { rot: -5 } } } },
    }
    for (let index = 0; index < QUADRUPED_WALK_FRAMES; index++) poses[`walk_${index}`] = quadrupedWalkPose(index, QUADRUPED_WALK_FRAMES, walk)
    for (let index = 0; index < QUADRUPED_CAST_FRAMES; index++) {
        const pulse = quadrupedPulse(index, QUADRUPED_CAST_FRAMES)
        const lift = Math.max(0, roar) * (0.55 + 0.45 * pulse)
        const crouch = Math.max(0, -roar)
        poses[`cast_${index}`] = layerPoses(quadrupedBreathPose(pulse, 9 * pulse), {
            bones: { head: { y: crouch * pulse }, fxAura: { sx: 0.8 + pulse * 0.32, sy: 0.8 + pulse * 0.32 } },
            views: {
                side: { ...crouchLegs(crouch * 12, 0), chest: { y: -lift, rot: lift * 5 }, jaw: { rot: -11 - 24 * pulse }, head: { rot: lift * 2 } },
                front: { head: { y: -lift }, neck: { y: -lift / 2 }, jaw: { y: 1.1 + 1.9 * pulse } },
                back: { head: { y: -lift * 0.5 } },
            },
            effects: { roar: 0.2 + 0.55 * pulse },
        })
    }
    const figure: Pose = {
        ...(scale === 1 ? {} : { bones: { root: { sx: scale, sy: scale } } }),
        ...(fxInset === 0 ? {} : { views: { side: { fxHand: { x: fxInset } } } }),
    }
    return Object.fromEntries(Object.entries(poses).map(([name, pose]) => [name, layerPoses(plantPaws(pose), figure)]))
}
