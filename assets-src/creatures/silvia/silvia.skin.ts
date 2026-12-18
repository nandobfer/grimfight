/**
 * Silvia skin, rig and clips (GRI-76): the chain matriarch, a front-line tank on the humanoid rig.
 * Keeps the identity of silvia.svg: tan skin, dark violet shirt with a purple trim, black pants, bare
 * feet, very dark purple hair with a ponytail, a dark cuff on each wrist with a hanging chain, and
 * violet magic (chain whip with an impact flash, a growing orb and sparks while channeling). Art lives
 * in ./parts/*.svg, drawn from the shapes of silvia.svg over the rest pose of this rig.
 *
 * Timing (SVG_TIMING_REFERENCE): every clip keeps the frames of its silvia.svg row tick by tick (2, 9,
 * 8, 6 and 7 ticks) and each strike lands on the legacy impact frame (5th and 4th).
 *
 * The class draws the Chains of the Matriarch from fixed points beside the caster
 * (`SILVIA_HAND_OFFSETS`). The casting poses put both fists on those points in every view, so the
 * spell leaves from her hands with this visual.
 */
import { proportionedHumanoidRig } from "../rig/humanoid.ts"
import { frontArms, layerPoses, plantFeet, sideArms, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Point, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/** Broad shoulders and hips of silvia.svg (its torso is wider than the base humanoid's), and longer arms. */
export const SILVIA_RIG = proportionedHumanoidRig("humanoid-silvia", { shoulder: 1, hip: 1, arm: 1 })

const VIEWS: readonly RigView[] = ["front", "back", "side"]
const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

/** Center of each fist (where the chains leave), relative to its hand joint in the rest pose. */
export const SILVIA_FIST_OFFSET: Point = { x: -0.2, y: 1.8 }

/** Kit every frame carries (checked by the tests on every played pose, by part name). */
export const SILVIA_KIT = [
    "ponytail",
    "head",
    "hair",
    "torso",
    "thigh-l",
    "thigh-r",
    "shin-l",
    "shin-r",
    "foot-l",
    "foot-r",
    "upperarm-l",
    "forearm-l",
    "hand-l",
    "chain-l",
    "upperarm-r",
    "forearm-r",
    "hand-r",
    "chain-r",
] as const

function viewParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-cast`, bone: "shadow", view, layer: "shadow", effect: "cast" },
        { id: `${p}-arc`, bone: "root", view, layer: "fx", effect: "arc" },
        { id: `${p}-flash`, bone: "root", view, layer: "fx", effect: "flash" },
        { id: `${p}-twin`, bone: "root", view, layer: "fx", effect: "twin" },
        { id: `${p}-orb`, bone: "fxAura", view, layer: "fx", effect: "orb" },
        { id: `${p}-sparkle`, bone: "fxAura", view, layer: "fx", effect: "sparkle" },
        { id: `${p}-thigh-l`, bone: "thighL", view, layer: "body" },
        { id: `${p}-shin-l`, bone: "shinL", view, layer: "body" },
        { id: `${p}-foot-l`, bone: "footL", view, layer: "body" },
        { id: `${p}-thigh-r`, bone: "thighR", view, layer: "body" },
        { id: `${p}-shin-r`, bone: "shinR", view, layer: "body" },
        { id: `${p}-foot-r`, bone: "footR", view, layer: "body" },
        { id: `${p}-torso`, bone: "torso", view, layer: "body" },
        { id: `${p}-upperarm-l`, bone: "upperArmL", view, layer: "body" },
        { id: `${p}-forearm-l`, bone: "lowerArmL", view, layer: "body" },
        { id: `${p}-hand-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-chain-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-glow-l`, bone: "handL", view, layer: "fx", effect: "glow" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-chain-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-glow-r`, bone: "handR", view, layer: "fx", effect: "glow" },
        { id: `${p}-ponytail`, bone: "head", view, layer: "body" },
        { id: `${p}-head`, bone: "head", view, layer: "body" },
        { id: `${p}-hair`, bone: "head", view, layer: "body" },
    ]
}

const parts: PartDef[] = VIEWS.flatMap(viewParts)

const legs = (p: string) => [`${p}-thigh-l`, `${p}-shin-l`, `${p}-foot-l`, `${p}-thigh-r`, `${p}-shin-r`, `${p}-foot-r`]
const armL = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-hand-l`, `${p}-chain-l`, `${p}-glow-l`]
const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hand-r`, `${p}-chain-r`, `${p}-glow-r`]

/** Resting arms: slightly out from the body in front and back; in profile the near arm holds its chain forward (arms-left). */
const restArms: Record<RigView, BonePoseMap> = {
    front: frontArms(8, -4),
    back: frontArms(8, -4),
    side: sideArms(40, -18, 22, 8),
}

/** The resting right arm, kept by the poses that only move the left one. */
const restR: Record<RigView, BonePoseMap> = {
    front: { upperArmR: { rot: -8 }, lowerArmR: { rot: 4 } },
    back: { upperArmR: { rot: -8 }, lowerArmR: { rot: 4 } },
    side: { upperArmR: { rot: -18 }, lowerArmR: { rot: 8 } },
}

/** A heavy, grounded walk: short stride and little arm swing, the near arm still forward. */
export const SILVIA_WALK_STYLE: WalkStyle = {
    stride: 22,
    knee: 22,
    bob: 1,
    lean: -2,
    armSwing: 10,
    frontArmSwing: 5,
    pelvisSway: 2,
    lift: 1.4,
    glow: 0,
}

/**
 * Casting arms per view: both fists raised beside the shoulders (front and back) or thrust ahead
 * (profile, leaning into the spell), on the points the class launches the chains from.
 */
const castArms: Record<RigView, BonePoseMap> = {
    front: { ...frontArms(130, -115), handL: { rot: -30 }, handR: { rot: 30 } },
    back: frontArms(170, -120),
    side: { torso: { x: -3, rot: -10 }, upperArmL: { rot: 114 }, lowerArmL: { rot: 26 }, upperArmR: { rot: 92 }, lowerArmR: { rot: -7 } },
}

const poses: Record<string, Pose> = {
    idle_0: { views: restArms },
    idle_1: { bones: { torso: { y: -1 } }, views: restArms },
}

for (let index = 0; index < WALK_FRAMES; index++) {
    poses[`walk_${index}`] = plantFeet(
        layerPoses(walkPose(index, WALK_FRAMES, SILVIA_WALK_STYLE), {
            views: { front: frontArms(4, 2), back: frontArms(4, 2), side: sideArms(30, -10, 14, 2) },
        })
    )
}

// First strike (attack-*-prep/swing/impact of silvia.svg): the near hand winds the chain back, swings it
// in an arc and lands it ahead with the violet flash.
poses.atk1_prep = {
    views: {
        front: { upperArmL: { rot: 125 }, lowerArmL: { rot: 35 }, ...restR.front, torso: { y: -0.5 } },
        back: { upperArmL: { rot: 22 }, lowerArmL: { rot: 6 }, ...restR.back },
        side: { ...sideArms(-40, -18, -30, 8), torso: { rot: 6 } },
    },
    effects: { glow: 0.3 },
}
poses.atk1_prep_hi = layerPoses(poses.atk1_prep, {
    bones: { torso: { y: -1 } },
    views: { front: { upperArmL: { rot: 10 } }, back: { upperArmL: { rot: 4 } }, side: { upperArmL: { rot: -12 } } },
    effects: { glow: 0.45 },
})
poses.atk1_swing = {
    views: {
        front: { upperArmL: { rot: 25 }, lowerArmL: { rot: -15 }, ...restR.front },
        back: { upperArmL: { rot: 120 }, lowerArmL: { rot: 15 }, ...restR.back },
        side: { ...sideArms(45, -18, 10, 8), torso: { rot: -4 } },
    },
    effects: { glow: 0.6, arc: 0.6 },
}
poses.atk1_impact = {
    views: {
        front: { upperArmL: { rot: -22 }, lowerArmL: { rot: -34 }, ...restR.front, torso: { y: 1 } },
        back: { upperArmL: { rot: 160 }, lowerArmL: { rot: 10 }, ...restR.back },
        side: { ...sideArms(88, -20, 4, 8), torso: { rot: -8, x: -1 } },
    },
    effects: { glow: 0.7, arc: 1, flash: 1 },
}
poses.atk1_follow = {
    views: {
        front: { upperArmL: { rot: -12 }, lowerArmL: { rot: -24 }, ...restR.front, torso: { y: 0.5 } },
        back: { upperArmL: { rot: 140 }, lowerArmL: { rot: 14 }, ...restR.back },
        side: { ...sideArms(70, -18, 14, 8), torso: { rot: -5 } },
    },
    effects: { glow: 0.45, arc: 0.55, flash: 0.4 },
}
poses.atk1_recover = {
    views: {
        front: { upperArmL: { rot: 4 }, lowerArmL: { rot: -8 }, ...restR.front },
        back: { upperArmL: { rot: 18 }, lowerArmL: { rot: 2 }, ...restR.back },
        side: { ...sideArms(55, -18, 20, 8), torso: { rot: -2 } },
    },
    effects: { glow: 0.2, arc: 0.2 },
}

// Second strike (double-*-prep/impact): both hands draw back and lash the chains together.
poses.atk2_prep = {
    views: {
        front: { ...frontArms(22, 14), torso: { y: -0.5 } },
        back: frontArms(20, 10),
        side: { ...sideArms(-30, -38, -20, -22), torso: { rot: 6 } },
    },
    effects: { glow: 0.3, arc: 0.35 },
}
poses.atk2_draw = {
    views: {
        front: { ...frontArms(100, 40), torso: { y: -1 } },
        back: frontArms(18, 8),
        side: { ...sideArms(-50, -58, -26, -28), torso: { rot: 8 } },
    },
    effects: { glow: 0.5, arc: 0.8 },
}
poses.atk2_impact = {
    views: {
        front: { ...frontArms(-24, -36), torso: { y: -1 } },
        back: { ...frontArms(160, 10), torso: { y: -1 } },
        side: { ...sideArms(84, 74, 4, 6), torso: { rot: -9, x: -1, y: -1 } },
    },
    effects: { glow: 0.8, arc: 1, twin: 1, flash: 0.7 },
}
poses.atk2_follow = {
    views: {
        front: frontArms(-10, -20),
        back: frontArms(120, 12),
        side: { ...sideArms(58, 46, 12, 10), torso: { rot: -5 } },
    },
    effects: { glow: 0.4, arc: 0.4, twin: 0.4 },
}

// Channel (cast-*-a/b/c of silvia.svg): fists raised on the chain points while the violet orb grows.
function castPose(orb: number, scale: number, extra: Pose = {}): Pose {
    return layerPoses({ views: castArms, bones: { fxAura: { sx: scale, sy: scale } }, effects: { cast: 1, glow: 0.6 + 0.4 * orb, orb } }, extra)
}
poses.cast_rise = castPose(0.3, 0.6, { effects: { cast: 0.6 } })
poses.cast_a = castPose(0.55, 0.75)
poses.cast_b = castPose(0.8, 0.9, { bones: { torso: { y: -0.5 } } })
poses.cast_c = castPose(1, 1.05, { effects: { sparkle: 1 } })

export const SILVIA_POSES: PoseLibrary = poses

/** Casting poses: every one keeps the fists on the chain points (the spell loops over the whole clip). */
export const SILVIA_CAST_POSES = ["cast_rise", "cast_a", "cast_b", "cast_c"] as const

/**
 * Ticks of silvia.svg, row by row (idle, walk, attack, double attack and cast). The channel plays its
 * growing orb back down (rise, a, b, c, b, a, rise) as the legacy row does with cast-a/b/c.
 */
export const SILVIA_CLIPS: readonly ClipDef[] = [
    { action: "idle", frameRate: 3, frames: [{ pose: "idle_0" }, { pose: "idle_1" }] },
    { action: "walking", frameRate: 10, frames: Array.from({ length: WALK_FRAMES }, (_, index) => ({ pose: `walk_${index}` })) },
    {
        action: "attacking1",
        frameRate: 12,
        frames: [
            { pose: "idle_0" },
            { pose: "atk1_prep" },
            { pose: "atk1_prep_hi" },
            { pose: "atk1_swing" },
            { pose: "atk1_impact", impact: true },
            { pose: "atk1_follow" },
            { pose: "atk1_recover" },
            { pose: "idle_1" },
        ],
    },
    {
        action: "attacking2",
        frameRate: 12,
        frames: [{ pose: "idle_0" }, { pose: "atk2_prep" }, { pose: "atk2_draw" }, { pose: "atk2_impact", impact: true }, { pose: "atk2_follow" }, { pose: "idle_1" }],
    },
    {
        action: "casting",
        frameRate: 8,
        frames: ["cast_rise", "cast_a", "cast_b", "cast_c", "cast_b", "cast_a", "cast_rise"].map((pose) => ({ pose })),
    },
]

export const SILVIA_SKIN: SkinDef = {
    name: "silvia",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        // Ponytail behind the head, the whip over the legs and under the body, arms over the shirt.
        front: ["f-shadow", "f-cast", "f-ponytail", ...legs("f"), "f-arc", "f-torso", ...armL("f"), ...armR("f"), "f-head", "f-hair", "f-orb", "f-flash", "f-twin", "f-sparkle"],
        // Facing away: the ponytail hangs over her back, and the whip is raised over her head (her arms
        // reach up past it), so the whip, its flash and the sparks of the double strike are drawn over her.
        back: ["b-shadow", "b-cast", ...legs("b"), "b-torso", ...armL("b"), ...armR("b"), "b-head", "b-hair", "b-ponytail", "b-arc", "b-flash", "b-twin", "b-orb", "b-sparkle"],
        // Far arm and far leg behind the body, near arm over it, the whip ahead of her.
        side: [
            "s-shadow",
            "s-cast",
            "s-ponytail",
            ...armR("s"),
            "s-thigh-r",
            "s-shin-r",
            "s-foot-r",
            "s-thigh-l",
            "s-shin-l",
            "s-foot-l",
            "s-torso",
            "s-head",
            "s-hair",
            ...armL("s"),
            "s-arc",
            "s-orb",
            "s-flash",
            "s-twin",
            "s-sparkle",
        ],
    },
    outline: { color: "#110719", alphaThreshold: 150 },
    palette: {
        outline: "#110719",
        shirt: "#4c1d72",
        shirtDark: "#15091f",
        trim: "#8b5cf6",
        pants: "#202028",
        skin: "#d9a47c",
        skinShade: "#6f3d2d",
        hair: "#2b0f3d",
        cuff: "#1a1520",
        chain: "#74707d",
        violet: "#9f5cff",
        violetLight: "#f0c8ff",
    },
    clips: SILVIA_CLIPS,
    // The portrait is the first idle pose (front), as the atlas shows it. Her broad shoulders put the
    // arms in the bottom corners of the default crop (which the round avatar cuts): the square ends
    // above them, at the shoulders and the top of the chest, and starts a little above the hair.
    portrait: { crop: { x: 16, y: 2, size: 32 } },
}
