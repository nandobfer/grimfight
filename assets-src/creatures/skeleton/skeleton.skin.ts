/**
 * Skeleton skin, poses and clips (GRI-38): the first creature of the skeleton family on the rig,
 * replacing the LPC sheet skeleton.png. Keeps its identity: a bare, unarmed skeleton with an ivory
 * skull, dark eye sockets, a dark rib cage hollow and thin grey-violet shaded bones.
 *
 * Movement contrast with the zombie: light to medium weight, upright and rattling instead of a
 * heavy lurch. The two attacks follow the LPC rows it replaces: a straight bony jab (thrust row)
 * and an overhead claw swipe (slash row). Timing follows `LPC_TIMING_REFERENCE`.
 */
import { plantFeet } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"
import {
    skeleton,
    SKELETON_OUTLINE,
    SKELETON_PALETTE,
    SKELETON_RIG,
    skeletonBoneParts,
    skeletonDrawOrder,
    skeletonFamilySources,
    skeletonLoopClips,
    skeletonLoopPoses,
    VIEW_PREFIX,
} from "./skeletonFamily.ts"

export { SKELETON_RIG }

function strikeParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-jab`, bone: "fxHand", view, layer: "fx", effect: "jab" },
        { id: `${p}-swipe`, bone: "fxHand", view, layer: "fx", effect: "swipe" },
    ]
}

const VIEWS: readonly RigView[] = ["front", "back", "side"]
const parts: PartDef[] = VIEWS.flatMap((view) => [...skeletonBoneParts(view), ...strikeParts(view)])

function frontBack(map: BonePoseMap): { front: BonePoseMap; back: BonePoseMap } {
    return { front: map, back: map }
}

/** Guard: the near fist raised in front of the ribs, the far arm loose. */
const guard: Pose = {
    views: {
        ...frontBack({ upperArmL: { rot: 14 }, lowerArmL: { rot: -96 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 8 } }),
        side: { upperArmL: { rot: 24 }, lowerArmL: { rot: 62 }, upperArmR: { rot: 14 }, lowerArmR: { rot: 30 } },
    },
}

const poses: Record<string, Pose> = {
    ...skeletonLoopPoses(),

    // First strike (thrust row): the arm and the rib cage pull back, then a straight bony jab.
    atk1_ready: skeleton(guard),
    atk1_pull: skeleton({
        views: {
            ...frontBack({ torso: { y: -1, rot: -2 }, head: { y: -0.4 }, upperArmL: { rot: 44 }, lowerArmL: { rot: -112 }, upperArmR: { rot: -12 }, lowerArmR: { rot: 10 } }),
            side: { pelvis: { x: 1.2 }, torso: { rot: 8 }, head: { rot: 6 }, thighL: { rot: 4 }, thighR: { rot: -6 }, upperArmL: { rot: -34 }, lowerArmL: { rot: 96 }, upperArmR: { rot: 20 }, lowerArmR: { rot: 30 } },
        },
    }),
    atk1_advance: skeleton({
        views: {
            ...frontBack({ torso: { y: 0.2 }, upperArmL: { rot: 12 }, lowerArmL: { rot: -54 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 6 } }),
            side: { pelvis: { x: -0.4 }, torso: { rot: -4 }, thighL: { rot: 10 }, thighR: { rot: -8 }, upperArmL: { rot: 46 }, lowerArmL: { rot: 36 }, upperArmR: { rot: 0 }, lowerArmR: { rot: 20 } },
        },
    }),
    atk1_jab: skeleton({
        views: {
            ...frontBack({ torso: { y: 1, rot: 3 }, head: { y: 0.4 }, upperArmL: { rot: -24, sy: 0.85 }, lowerArmL: { rot: -20, sy: 0.85 }, upperArmR: { rot: 8 }, lowerArmR: { rot: 12 }, fxHand: { x: -4, y: 1 } }),
            side: {
                pelvis: { x: -1.6 },
                torso: { rot: -12 },
                head: { rot: -6 },
                thighL: { rot: 18 },
                shinL: { rot: -4 },
                thighR: { rot: -14 },
                shinR: { rot: -4 },
                upperArmL: { rot: 88 },
                lowerArmL: { rot: 4 },
                upperArmR: { rot: -22 },
                lowerArmR: { rot: 26 },
                fxHand: { x: -1, y: 1 },
            },
        },
        effects: { jab: 1 },
    }),
    atk1_follow: skeleton({
        views: {
            ...frontBack({ torso: { y: 0.6, rot: 2 }, upperArmL: { rot: -16 }, lowerArmL: { rot: -26 }, upperArmR: { rot: 4 }, lowerArmR: { rot: 10 } }),
            side: { pelvis: { x: -1.2 }, torso: { rot: -9 }, thighL: { rot: 14 }, thighR: { rot: -11 }, upperArmL: { rot: 72 }, lowerArmL: { rot: 14 }, upperArmR: { rot: -12 }, lowerArmR: { rot: 22 }, fxHand: { x: 1 } },
        },
        effects: { jab: 0.4 },
    }),
    atk1_recover: skeleton(guard, {
        views: {
            ...frontBack({ torso: { y: 0.2 } }),
            side: { pelvis: { x: -0.4 }, torso: { rot: -3 }, thighL: { rot: 5 }, thighR: { rot: -5 } },
        },
    }),

    // Second strike (slash row): the near claw rises behind the skull, then rakes down and across.
    atk2_ready: skeleton(guard),
    atk2_windup: skeleton({
        views: {
            ...frontBack({ torso: { y: -1, rot: -3 }, head: { rot: -3 }, upperArmL: { rot: 150 }, lowerArmL: { rot: 24 }, upperArmR: { rot: -14 }, lowerArmR: { rot: 12 } }),
            side: { pelvis: { x: 1 }, torso: { rot: 7 }, head: { rot: 5 }, thighL: { rot: 4 }, thighR: { rot: -5 }, upperArmL: { rot: 206 }, lowerArmL: { rot: 34 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 20 } },
        },
    }),
    atk2_swing: skeleton({
        views: {
            ...frontBack({ torso: { y: -0.2 }, upperArmL: { rot: 118 }, lowerArmL: { rot: 4 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 10 } }),
            side: { pelvis: { x: -0.4 }, torso: { rot: -4 }, thighL: { rot: 8 }, thighR: { rot: -7 }, upperArmL: { rot: 132 }, lowerArmL: { rot: 10 }, upperArmR: { rot: 0 }, lowerArmR: { rot: 18 } },
        },
    }),
    atk2_swipe: skeleton({
        views: {
            ...frontBack({ torso: { y: 1, rot: 4 }, head: { rot: 3 }, upperArmL: { rot: -34 }, lowerArmL: { rot: -34 }, upperArmR: { rot: 6 }, lowerArmR: { rot: 14 } }),
            side: {
                pelvis: { x: -1.8 },
                torso: { rot: -14 },
                head: { rot: -6 },
                thighL: { rot: 20 },
                shinL: { rot: -6 },
                thighR: { rot: -16 },
                shinR: { rot: -6 },
                upperArmL: { rot: 40 },
                lowerArmL: { rot: -10 },
                upperArmR: { rot: -18 },
                lowerArmR: { rot: 24 },
            },
        },
        effects: { swipe: 1 },
    }),
    atk2_recover: skeleton(guard, {
        views: {
            ...frontBack({ torso: { y: 0.4 } }),
            side: { pelvis: { x: -0.6 }, torso: { rot: -5 }, thighL: { rot: 7 }, thighR: { rot: -6 } },
        },
        effects: { swipe: 0.35 },
    }),
}

// Lunges keep the soles flat on the ground.
for (const name of Object.keys(poses)) if (name.startsWith("atk")) poses[name] = plantFeet(poses[name])

export const SKELETON_POSES: PoseLibrary = poses

const [idleClip, walkClip, castClip] = skeletonLoopClips()

/**
 * Loop lengths and impact fractions of skeleton.png (LPC, the same layout as the zombie): both
 * attacks land on the fifth frame, after at least two ticks of anticipation.
 */
export const SKELETON_CLIPS: readonly ClipDef[] = [
    idleClip,
    walkClip,
    {
        action: "attacking1",
        frameRate: 10,
        frames: [
            { pose: "atk1_ready" },
            { pose: "atk1_pull", hold: 2 },
            { pose: "atk1_advance" },
            { pose: "atk1_jab", hold: 2, impact: true },
            { pose: "atk1_follow" },
            { pose: "atk1_recover" },
        ],
    },
    {
        action: "attacking2",
        frameRate: 10,
        frames: [
            { pose: "atk2_ready" },
            { pose: "atk2_windup", hold: 2 },
            { pose: "atk2_swing" },
            { pose: "atk2_swipe", impact: true },
            { pose: "atk2_recover" },
        ],
    },
    castClip,
]

export const SKELETON_SKIN: SkinDef = {
    name: "skeleton",
    sources: skeletonFamilySources("skeleton"),
    parts,
    drawOrder: {
        front: skeletonDrawOrder("front", { front: ["f-jab", "f-swipe"] }),
        // Facing away: the strikes happen in front of him, so behind him on screen.
        back: skeletonDrawOrder("back", { behind: ["b-jab", "b-swipe"] }),
        side: skeletonDrawOrder("side", { front: ["s-jab", "s-swipe"] }),
    },
    outline: SKELETON_OUTLINE,
    palette: { ...SKELETON_PALETTE },
    clips: SKELETON_CLIPS,
}

