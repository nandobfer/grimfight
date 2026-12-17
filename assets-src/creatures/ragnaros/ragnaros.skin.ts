/**
 * Ragnaros skin, rig and clips (GRI-71): the lava colossus of ragnaros.svg on the humanoid rig. He
 * keeps his identity (angular basalt head with a crown of flame horns, basalt torso cracked with
 * lava and a magma core, shoulder flames, magma fists, the lava hammer Sulfuras) with the rig's
 * contour and 3/4 perspective. Art lives in ./parts/*.svg.
 *
 * He has no legs: his lower body is a column of lava bound to the pelvis. The three flows of the
 * legacy sheet (`tailA`, `tailB`, `tailC`) are parts switched by pose effects, exactly one per pose,
 * so the column ripples like the original. The leg bones stay in the skeleton (feet pivot, origin and
 * Arcade body are the ones every creature shares) but carry no part, so nothing needs planting. The
 * column rests on the feet line; the lava pool under it is translucent (shadow layer).
 *
 * The hammer is the `weapon` bone in the `R` hand: on screen right in the front and back views, as in
 * the legacy sheet, and held by the far hand in front of the body in the side view.
 *
 * Clips keep the legacy frame counts tick by tick (svg layout): idle 2, walking 9, attacking1 8 with
 * the impact on the 5th, attacking2 6 with the impact on the 4th, casting 7.
 *
 * | Clip       | Legacy frames | Atlas ticks | Impact (1-based) |
 * | ---------- | ------------- | ----------- | ---------------- |
 * | idle       | 2             | 2           | -                |
 * | walking    | 9             | 9           | -                |
 * | attacking1 | 8             | 8           | 5                |
 * | attacking2 | 6             | 6           | 4                |
 * | casting    | 7             | 7           | -                |
 */
import { armedRig, proportionedHumanoidRig } from "../rig/humanoid.ts"
import { DEFAULT_WALK_STYLE, layerPoses, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/** Broad, heavy shoulders and long arms; the hammer is held in the `R` hand. */
export const RAGNAROS_RIG = armedRig(proportionedHumanoidRig("humanoid-ragnaros", { shoulder: 3, shoulderDrop: -1, arm: 1 }), "handR")

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

/** Flows of the lava column, one visible per pose. */
export const RAGNAROS_TAIL_EFFECTS = ["tailA", "tailB", "tailC"] as const
export type RagnarosTail = (typeof RAGNAROS_TAIL_EFFECTS)[number]

/** Parts present in every frame of every clip (his kit), by part name without the view prefix. */
export const RAGNAROS_KIT = ["hammer", "head", "flames", "torso", "fist-r", "fist-l"] as const

/** Bones of the legs: Ragnaros has none, so no part is bound to them. */
export const RAGNAROS_LEG_BONES = ["thighL", "shinL", "footL", "thighR", "shinR", "footR"] as const

function viewParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-pool`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-flare`, bone: "fxAura", view, layer: "fx", effect: "flare" },
        { id: `${p}-tail-a`, bone: "pelvis", view, layer: "body", effect: "tailA" },
        { id: `${p}-tail-b`, bone: "pelvis", view, layer: "body", effect: "tailB" },
        { id: `${p}-tail-c`, bone: "pelvis", view, layer: "body", effect: "tailC" },
        { id: `${p}-flames`, bone: "torso", view, layer: "fx" },
        { id: `${p}-torso`, bone: "torso", view, layer: "body" },
        { id: `${p}-head`, bone: "head", view, layer: "body" },
        { id: `${p}-upperarm-l`, bone: "upperArmL", view, layer: "body" },
        { id: `${p}-forearm-l`, bone: "lowerArmL", view, layer: "body" },
        { id: `${p}-fist-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-fist-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-hammer`, bone: "weapon", view, layer: "body" },
        { id: `${p}-impact`, bone: "fxHand", view, layer: "fx", effect: "impact" },
    ]
}

const parts: PartDef[] = [...viewParts("front"), ...viewParts("back"), ...viewParts("side")]

export const RAGNAROS_SKIN_PARTS = parts

const tails = (p: string) => [`${p}-tail-a`, `${p}-tail-b`, `${p}-tail-c`]
const armL = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-fist-l`]

// --- Poses -------------------------------------------------------------------------------------

/** Effects of a pose with the given lava flow visible (and the others hidden). */
function flow(tail: RagnarosTail, effects: Readonly<Record<string, number>> = {}): Readonly<Record<string, number>> {
    return { tailA: 0, tailB: 0, tailC: 0, ...effects, [tail]: 1 }
}

/** Hammer arm: upper arm and forearm angles, and the hammer's angle on screen (`net`, 0 = upright). */
function hammerArm(upper: number, lower: number, net: number, extra: { sy?: number } = {}): BonePoseMap {
    return {
        upperArmR: { rot: upper },
        lowerArmR: { rot: lower },
        weapon: { rot: net - upper - lower, ...extra },
    }
}

function freeArm(upper: number, lower: number): BonePoseMap {
    return { upperArmL: { rot: upper }, lowerArmL: { rot: lower } }
}

/** Same bone changes in the front and back views (the back reuses the front limbs). */
function frontBack(map: BonePoseMap): { front: BonePoseMap; back: BonePoseMap } {
    return { front: map, back: map }
}

/** Resting hold: the hammer upright beside the head, the free fist hanging. */
const guardViews: Pose["views"] = {
    ...frontBack({ ...freeArm(6, -8), ...hammerArm(-4, 8, 2) }),
    side: { ...freeArm(8, 10), ...hammerArm(24, 30, -62) },
}

function guard(tail: RagnarosTail, breath = 0): Pose {
    return { bones: { torso: { y: breath } }, views: guardViews, effects: flow(tail) }
}

/** A slow, heavy glide: no stride (no legs), a low bob and the free arm swinging. */
export const RAGNAROS_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 0,
    knee: 0,
    bob: 0.6,
    lean: -3,
    armSwing: 10,
    frontArmSwing: 4,
    pelvisSway: 1.5,
    lift: 0,
    glow: 0,
}

/**
 * One stride of the glide (`side` 1 or -1): the generic walk at its widest swing, with the hammer arm
 * keeping its hold on top of it and the given lava flow.
 */
function stride(side: 1 | -1, tail: RagnarosTail): Pose {
    const swing = walkPose(side === 1 ? 1 : 3, 4, RAGNAROS_WALK_STYLE)
    const hold: Pose = {
        views: {
            ...frontBack(hammerArm(-2, 6, 1 + 3 * side)),
            side: hammerArm(20, 30, -60 + 4 * side),
        },
    }
    const free = (map: BonePoseMap | undefined): BonePoseMap =>
        Object.fromEntries(Object.entries(map ?? {}).filter(([bone]) => bone !== "upperArmR" && bone !== "lowerArmR"))
    const views = swing.views ?? {}
    const body: Pose = { bones: swing.bones, views: { front: free(views.front), back: free(views.back), side: free(views.side) } }
    return layerPoses(body, hold, { effects: flow(tail) })
}

/** The whole figure one pixel up (the legacy rows lift a frame by 1 px for the bounce). */
const lifted = (pose: Pose): Pose => layerPoses(pose, { bones: { pelvis: { y: -1 } } })

/**
 * Walking ticks of ragnaros.svg: stride, rest, other stride, rest, then the strides lifted by a
 * pixel. Like the legacy rows, the rest ticks are the idle poses.
 */
const WALK_TICKS = ["walk_a", "idle_0", "walk_b", "idle_1", "walk_a_up", "idle_0", "walk_b_up", "idle_1", "walk_a"] as const

/** Eruption at `pulse` (0..1): both fists raised, Sulfuras lifted and the lava flaring behind him. */
function erupt(pulse: number, tail: RagnarosTail): Pose {
    return {
        bones: {
            torso: { y: -0.8 * pulse },
            fxAura: { sx: 0.8 + 0.3 * pulse, sy: 0.8 + 0.3 * pulse },
        },
        views: {
            ...frontBack({ ...freeArm(40 + 16 * pulse, 50), ...hammerArm(-16 - 12 * pulse, -30, -16 - 6 * pulse), head: { y: -0.4 * pulse } }),
            side: { ...freeArm(70 + 20 * pulse, 40), ...hammerArm(70 + 16 * pulse, 30, -20 - 10 * pulse), torso: { rot: 3 * pulse } },
        },
        effects: flow(tail, { flare: 0.35 + 0.65 * pulse }),
    }
}

/** Casting ticks of ragnaros.svg: the eruption swells, holds a tick a pixel higher, fades and settles. */
const CAST_TICKS = ["cast_a", "cast_b", "cast_c", "cast_c_up", "cast_b", "cast_a", "idle_0"] as const

const poses: Record<string, Pose> = {
    idle_0: guard("tailA"),
    idle_1: guard("tailB", -1),

    // First strike: Sulfuras raised high over the head, then slammed down in front of him.
    atk1_windup: {
        bones: { torso: { y: -0.6 } },
        views: {
            ...frontBack({ ...freeArm(16, -12), ...hammerArm(-20, -70, -25), torso: { rot: 2 } }),
            side: { ...freeArm(-10, 20), ...hammerArm(-70, -50, -10), torso: { rot: 6 } },
        },
        effects: flow("tailA"),
    },
    atk1_raise: {
        bones: { torso: { y: -1.2 } },
        views: {
            ...frontBack({ ...freeArm(24, -14), ...hammerArm(-60, -100, -50), torso: { rot: 3 }, head: { y: -0.5 } }),
            side: { ...freeArm(-18, 24), ...hammerArm(-84, -56, 6), torso: { rot: 4 } },
        },
        effects: flow("tailC"),
    },
    atk1_slam: {
        bones: { torso: { y: 1 } },
        views: {
            front: { ...freeArm(-6, -10), ...hammerArm(28, -6, 172, { sy: 0.5 }), torso: { rot: -2 }, fxHand: { x: 5, y: 3 } },
            back: { ...freeArm(-6, -10), ...hammerArm(20, -10, -10, { sy: 0.6 }), torso: { rot: 2 }, fxHand: { x: 8, y: -6 } },
            side: { ...freeArm(20, 10), ...hammerArm(28, 14, -64), torso: { rot: -10 }, fxHand: { x: -2, y: 9 } },
        },
        effects: flow("tailB", { impact: 1 }),
    },
    atk1_follow: {
        bones: { torso: { y: 0.6 } },
        views: {
            front: { ...freeArm(-2, -10), ...hammerArm(26, -4, 166, { sy: 0.5 }), torso: { rot: -1 }, fxHand: { x: 5, y: 2.5, sx: 1.2, sy: 1.2 } },
            back: { ...freeArm(-2, -10), ...hammerArm(16, -8, -4, { sy: 0.7 }), torso: { rot: 1 }, fxHand: { x: 8, y: -6, sx: 1.2, sy: 1.2 } },
            side: { ...freeArm(16, 12), ...hammerArm(34, 20, -92), torso: { rot: -7 }, fxHand: { x: -2, y: 9, sx: 1.2, sy: 1.2 } },
        },
        effects: flow("tailC", { impact: 0.45 }),
    },
    atk1_recover: {
        views: {
            ...frontBack({ ...freeArm(4, -8), ...hammerArm(4, 4, 14) }),
            side: { ...freeArm(10, 10), ...hammerArm(34, 26, -80), torso: { rot: -2 } },
        },
        effects: flow("tailA"),
    },

    // Second strike: Sulfuras drawn back, then swept across his front (a thrust in the side view).
    atk2_coil: {
        bones: { torso: { y: -0.4 } },
        views: {
            ...frontBack({ ...freeArm(14, -10), ...hammerArm(-25, -55, -35), torso: { rot: 2 } }),
            side: { ...freeArm(-6, 16), ...hammerArm(-34, 70, -84), torso: { rot: 5 } },
        },
        effects: flow("tailC"),
    },
    atk2_draw: {
        bones: { torso: { y: -0.6 } },
        views: {
            ...frontBack({ ...freeArm(18, -12), ...hammerArm(-45, -80, -60), torso: { rot: 4 } }),
            side: { ...freeArm(-12, 20), ...hammerArm(-50, 80, -84), torso: { rot: 8 } },
        },
        effects: flow("tailB"),
    },
    atk2_sweep: {
        bones: { torso: { y: 0.6 } },
        views: {
            front: { ...freeArm(-4, -8), ...hammerArm(50, 10, -64), torso: { rot: -4 }, fxHand: { x: -4, y: 2 } },
            back: { ...freeArm(-4, -8), ...hammerArm(50, 10, -64), torso: { rot: 4 }, fxHand: { x: -12, y: 8 } },
            side: { ...freeArm(24, 10), ...hammerArm(34, 10, -56), torso: { rot: -9 }, fxHand: { x: -1, y: 7 } },
        },
        effects: flow("tailA", { impact: 1 }),
    },
    atk2_follow: {
        bones: { torso: { y: 0.3 } },
        views: {
            front: { ...freeArm(0, -8), ...hammerArm(40, 8, -48), torso: { rot: -2 }, fxHand: { x: -5, y: 2, sx: 1.2, sy: 1.2 } },
            back: { ...freeArm(0, -8), ...hammerArm(40, 8, -48), torso: { rot: 2 }, fxHand: { x: -12, y: 8, sx: 1.2, sy: 1.2 } },
            side: { ...freeArm(16, 10), ...hammerArm(40, 16, -66), torso: { rot: -6 }, fxHand: { x: -1, y: 7, sx: 1.2, sy: 1.2 } },
        },
        effects: flow("tailC", { impact: 0.4 }),
    },
}

/**
 * Portrait pose (front view only): both arms drawn in, so his broad shoulders and fists stay inside
 * the round avatar, and Sulfuras tilted away from the face so the head stays readable.
 */
poses.portrait = {
    views: { front: { ...freeArm(-22, -24), ...hammerArm(10, 10, 30) } },
    effects: flow("tailA"),
}

poses.walk_a = stride(1, "tailC")
poses.walk_b = stride(-1, "tailB")
poses.walk_a_up = lifted(poses.walk_a)
poses.walk_b_up = lifted(poses.walk_b)
poses.cast_a = erupt(0.3, "tailA")
poses.cast_b = erupt(0.7, "tailB")
poses.cast_c = erupt(1, "tailC")
// The channel stays on the ground (no origin jump): only the body rises, the lava column does not.
poses.cast_c_up = layerPoses(poses.cast_c, { bones: { torso: { y: -1 } } })

export const RAGNAROS_POSES: PoseLibrary = poses

/**
 * Frame counts and impacts of ragnaros.svg, tick by tick (one tick = one legacy frame). Anticipation:
 * two ticks before each impact at least (wind-up and raise; coil and draw), then a follow-through.
 */
export const RAGNAROS_CLIPS: readonly ClipDef[] = [
    {
        action: "idle",
        frameRate: 3,
        frames: [{ pose: "idle_0" }, { pose: "idle_1" }],
    },
    {
        action: "walking",
        frameRate: 10,
        frames: WALK_TICKS.map((pose) => ({ pose })),
    },
    {
        action: "attacking1",
        frameRate: 12,
        frames: [
            { pose: "idle_0" },
            { pose: "atk1_windup" },
            { pose: "atk1_raise", hold: 2 },
            { pose: "atk1_slam", impact: true },
            { pose: "atk1_follow" },
            { pose: "atk1_recover" },
            { pose: "idle_1" },
        ],
    },
    {
        action: "attacking2",
        frameRate: 12,
        frames: [
            { pose: "atk2_coil" },
            { pose: "atk2_draw", hold: 2 },
            { pose: "atk2_sweep", impact: true },
            { pose: "atk2_follow" },
            { pose: "atk1_recover" },
        ],
    },
    {
        action: "casting",
        frameRate: 8,
        frames: CAST_TICKS.map((pose) => ({ pose })),
    },
]

export const RAGNAROS_SKIN: SkinDef = {
    name: "ragnaros",
    sources: ["parts/defs.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        front: ["f-pool", "f-flare", ...tails("f"), "f-flames", "f-torso", ...armL("f"), "f-head", "f-upperarm-r", "f-forearm-r", "f-hammer", "f-fist-r", "f-impact"],
        // Facing away: the hammer and what happens in front of him are behind him on screen.
        // The hammer lands beyond him, so its splash is drawn last and placed past his silhouette.
        back: ["b-pool", "b-flare", "b-hammer", "b-flames", ...tails("b"), "b-torso", ...armL("b"), "b-upperarm-r", "b-forearm-r", "b-fist-r", "b-head", "b-impact"],
        // The far arm holds the hammer in front of the body: the arm goes behind, hammer and fist over it.
        side: ["s-pool", "s-flare", "s-upperarm-r", "s-forearm-r", "s-flames", ...tails("s"), "s-torso", "s-head", "s-hammer", "s-fist-r", ...armL("s"), "s-impact"],
    },
    outline: { color: "#080403", alphaThreshold: 150 },
    palette: {
        outline: "#080403",
        magmaLight: "#fff3a6",
        magma: "#ffb21f",
        magmaDeep: "#e64512",
        magmaDark: "#54120a",
        basaltLight: "#5a3528",
        basalt: "#2a1c19",
        basaltDark: "#110b0a",
        lava: "#ff7a14",
        flame: "#ff5a12",
        eyes: "#ffe66d",
    },
    clips: RAGNAROS_CLIPS,
    // GRI-71: the broad shoulders put the fists in the bottom corners of the default crop.
    portrait: { pose: "portrait" },
}
