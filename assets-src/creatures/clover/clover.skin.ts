/**
 * Clover skin, rig and clips (GRI-77): the bare-chested greatsword warrior of clover.svg on the
 * humanoid rig. He keeps his identity (copper skin with drawn muscles, dark red hair, black trousers
 * with leather foot wraps, the black greatsword with a red vein, the dark slash of his strikes and the
 * red ground crack of his channel) with the rig's contour and 3/4 perspective. Art lives in
 * ./parts/*.svg.
 *
 * The greatsword is the `weapon` bone in the `R` hand: on screen right in the front and back views,
 * as in the legacy sheet, and carried forward by the far hand in the side view.
 *
 * Clips keep the legacy frame counts tick by tick (svg layout):
 *
 * | Clip       | Legacy frames | Atlas ticks | Impact (1-based) |
 * | ---------- | ------------- | ----------- | ---------------- |
 * | idle       | 2             | 2           | -                |
 * | walking    | 9             | 9           | -                |
 * | attacking1 | 8             | 8           | 5                |
 * | attacking2 | 6             | 6           | 4                |
 * | casting    | 7             | 7           | -                |
 *
 * `Clover` plays the casting clip with its own frame rate and no repeat, so its length on screen is
 * its tick count: the casting clip must keep the 7 legacy ticks.
 */
import { armedRig, proportionedHumanoidRig } from "../rig/humanoid.ts"
import { DEFAULT_WALK_STYLE, layerPoses, plantFeet, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Point, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/** Broad shoulders and slightly longer arms; the greatsword is held in the `R` hand. */
export const CLOVER_RIG = armedRig(proportionedHumanoidRig("humanoid-clover", { shoulder: 1.5, arm: 0.5 }), "handR")

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

/** Equipment and body every frame keeps (his kit), by part name without the view prefix. */
export const CLOVER_KIT = ["sword", "head", "hair", "torso", "upperarm-l", "upperarm-r", "pelvis", "thigh-l", "thigh-r"] as const

/** Grip of the greatsword in the rest pose of each view (where `parts/*.svg` place `cl-greatsword`). */
export const CLOVER_SWORD_GRIP: Readonly<Record<RigView, Point>> = { front: { x: 46, y: 42 }, back: { x: 46, y: 42 }, side: { x: 35, y: 42 } }
/** Blade tip relative to the grip, unposed (the legacy shapes scaled by `cl-greatsword`). */
export const CLOVER_SWORD_TIP: Point = { x: 0, y: -31.9 }

/** Pose effects: the dark slash of the strikes and the ground crack of the channel. */
export const CLOVER_SLASH_EFFECT = "slash"
export const CLOVER_CRACK_EFFECT = "crack"

function viewParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-crack`, bone: "shadow", view, layer: "fx", effect: CLOVER_CRACK_EFFECT },
        { id: `${p}-foot-l`, bone: "footL", view, layer: "body" },
        { id: `${p}-foot-r`, bone: "footR", view, layer: "body" },
        { id: `${p}-shin-l`, bone: "shinL", view, layer: "body" },
        { id: `${p}-shin-r`, bone: "shinR", view, layer: "body" },
        { id: `${p}-thigh-l`, bone: "thighL", view, layer: "body" },
        { id: `${p}-thigh-r`, bone: "thighR", view, layer: "body" },
        { id: `${p}-pelvis`, bone: "pelvis", view, layer: "body" },
        { id: `${p}-torso`, bone: "torso", view, layer: "body" },
        { id: `${p}-head`, bone: "head", view, layer: "body" },
        { id: `${p}-hair`, bone: "head", view, layer: "body" },
        { id: `${p}-upperarm-l`, bone: "upperArmL", view, layer: "body" },
        { id: `${p}-forearm-l`, bone: "lowerArmL", view, layer: "body" },
        { id: `${p}-hand-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-sword`, bone: "weapon", view, layer: "body" },
        { id: `${p}-slash`, bone: "fxHand", view, layer: "fx", effect: CLOVER_SLASH_EFFECT },
    ]
}

const parts: PartDef[] = [...viewParts("front"), ...viewParts("back"), ...viewParts("side")]

export const CLOVER_SKIN_PARTS = parts

const legs = (p: string) => [`${p}-foot-l`, `${p}-foot-r`, `${p}-shin-l`, `${p}-shin-r`, `${p}-thigh-l`, `${p}-thigh-r`]
const armL = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-hand-l`]
const swordArm = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-sword`, `${p}-hand-r`]

// --- Poses -------------------------------------------------------------------------------------

/**
 * Sword arm: upper arm and forearm angles, and the blade's angle on screen (`net`, 0 = point up,
 * positive turns it clockwise). `sy` shortens the blade when it points at or away from the camera.
 */
function blade(upper: number, lower: number, net: number, sy = 1): BonePoseMap {
    return {
        upperArmR: { rot: upper },
        lowerArmR: { rot: lower },
        weapon: { rot: net - upper - lower, ...(sy === 1 ? {} : { sy }) },
    }
}

function freeArm(upper: number, lower: number): BonePoseMap {
    return { upperArmL: { rot: upper }, lowerArmL: { rot: lower } }
}

/** Same bone changes in the front and back views (the back reuses the front limbs). */
function frontBack(map: BonePoseMap): { front: BonePoseMap; back: BonePoseMap } {
    return { front: map, back: map }
}

/** Resting hold: the greatsword upright beside him (front and back), carried forward in profile. */
const holdViews: Pose["views"] = {
    ...frontBack({ ...freeArm(4, -6), ...blade(-4, 6, 8) }),
    side: { ...freeArm(6, 8), ...blade(18, 34, -48) },
}

function rest(breath: number, sway: number): Pose {
    return layerPoses(
        { bones: { torso: { y: breath } }, views: holdViews },
        { views: { ...frontBack({ weapon: { rot: sway } }), side: { weapon: { rot: sway } } } }
    )
}

/** A warrior's heavy stride: wide steps, a firm bounce and the free arm swinging. */
export const CLOVER_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 24,
    knee: 24,
    bob: 1.2,
    lean: -4,
    armSwing: 14,
    frontArmSwing: 5,
    pelvisSway: 2,
    lift: 1.4,
    glow: 0,
}

/** One stride (`side` 1 or -1): the generic walk at its widest swing, the sword arm keeping its hold. */
function stride(side: 1 | -1): Pose {
    const swing = walkPose(side === 1 ? 1 : 3, 4, CLOVER_WALK_STYLE)
    const free = (map: BonePoseMap | undefined): BonePoseMap =>
        Object.fromEntries(Object.entries(map ?? {}).filter(([bone]) => bone !== "upperArmR" && bone !== "lowerArmR"))
    const views = swing.views ?? {}
    const body: Pose = { bones: swing.bones, views: { front: free(views.front), back: free(views.back), side: free(views.side) } }
    const hold: Pose = {
        views: {
            ...frontBack(blade(-4, 6, 8 + 3 * side)),
            side: blade(18, 34, -48 + 4 * side),
        },
    }
    return plantFeet(layerPoses(body, hold, { effects: { [CLOVER_SLASH_EFFECT]: 0, [CLOVER_CRACK_EFFECT]: 0 } }))
}

/**
 * Walking ticks of clover.svg: stride, rest, other stride, rest... Like the legacy rows, the rest
 * ticks are the idle poses.
 */
const WALK_TICKS = ["walk_a", "idle_0", "walk_b", "idle_1", "walk_a", "idle_0", "walk_b", "idle_1", "walk_a"] as const

const slash = (amount: number) => ({ [CLOVER_SLASH_EFFECT]: amount })
const crack = (amount: number) => ({ [CLOVER_CRACK_EFFECT]: amount })

const poses: Record<string, Pose> = {
    idle_0: rest(0, 0),
    idle_1: rest(-0.8, -3),

    // First strike: the greatsword hauled over the shoulder, then chopped down in front of him.
    atk1_lift: {
        bones: { torso: { y: -0.4 } },
        views: {
            ...frontBack({ ...freeArm(20, -10), ...blade(-55, -25, -26), torso: { rot: 1 } }),
            side: { ...freeArm(-10, 14), ...blade(-40, -20, 22), torso: { rot: 4 } },
        },
    },
    atk1_windup: {
        bones: { torso: { y: -0.8 } },
        views: {
            ...frontBack({ ...freeArm(36, -16), ...blade(-110, -40, -58), torso: { rot: 2 }, head: { y: -0.4 } }),
            side: { ...freeArm(-20, 18), ...blade(-130, -30, 150), torso: { rot: 7 } },
        },
    },
    atk1_raise: {
        bones: { torso: { y: -1 } },
        views: {
            ...frontBack({ ...freeArm(44, -18), ...blade(-140, -30, -76), torso: { rot: 3 }, head: { y: -0.5 } }),
            side: { ...freeArm(-26, 20), ...blade(-160, -20, 156), torso: { rot: 9 } },
        },
    },
    atk1_swing: {
        bones: { torso: { y: -0.2 } },
        views: {
            ...frontBack({ ...freeArm(20, -10), ...blade(-120, -10, 14, 0.6), torso: { rot: 1 } }),
            side: { ...freeArm(6, 12), ...blade(160, 0, -66, 0.85), torso: { rot: -2 } },
        },
    },
    atk1_chop: {
        bones: { torso: { y: 1 } },
        views: {
            front: { ...freeArm(-6, -8), ...blade(34, 26, -116, 0.7), torso: { rot: -2 }, fxHand: { rot: -24, y: -2 } },
            back: { ...freeArm(-6, -8), ...blade(-150, 10, -14, 0.55), torso: { rot: 2 }, fxHand: { rot: 180, y: -6 } },
            side: { ...freeArm(24, 10), ...blade(80, -10, -125, 0.8), torso: { rot: -10 }, fxHand: { rot: -70, x: 2, y: -2 } },
        },
        effects: slash(1),
    },
    atk1_follow: {
        bones: { torso: { y: 0.8 } },
        views: {
            front: { ...freeArm(-4, -8), ...blade(40, 30, -110, 0.8), torso: { rot: -1 }, fxHand: { rot: -24, y: -1, sx: 1.15, sy: 1.15 } },
            back: { ...freeArm(-4, -8), ...blade(-120, 0, -20, 0.6), torso: { rot: 1 }, fxHand: { rot: 180, y: -6, sx: 1.15, sy: 1.15 } },
            side: { ...freeArm(20, 12), ...blade(60, 0, -116, 0.8), torso: { rot: -7 }, fxHand: { rot: -70, x: 2, y: -2, sx: 1.15, sy: 1.15 } },
        },
        effects: slash(0.4),
    },
    atk1_recover: {
        bones: { torso: { y: 0.3 } },
        views: {
            ...frontBack({ ...freeArm(2, -8), ...blade(0, 4, 6) }),
            side: { ...freeArm(10, 10), ...blade(24, 30, -50), torso: { rot: -3 } },
        },
    },

    // Second strike: the greatsword drawn back at his side, then swept across his front.
    atk2_coil: {
        bones: { torso: { y: -0.3 } },
        views: {
            ...frontBack({ ...freeArm(14, -10), ...blade(-30, -20, 14), torso: { rot: 2 } }),
            side: { ...freeArm(-6, 14), ...blade(-25, 25, 28), torso: { rot: 6 } },
        },
    },
    atk2_draw: {
        bones: { torso: { y: -0.5 } },
        views: {
            ...frontBack({ ...freeArm(20, -12), ...blade(-40, -30, 6, 0.92), torso: { rot: 4 } }),
            side: { ...freeArm(-12, 18), ...blade(-40, 40, 32), torso: { rot: 9 } },
        },
    },
    atk2_swing: {
        bones: { torso: { y: 0.2 } },
        views: {
            ...frontBack({ ...freeArm(6, -8), ...blade(10, 20, -66), torso: { rot: -1 } }),
            side: { ...freeArm(10, 10), ...blade(40, 30, -40), torso: { rot: -4 } },
        },
    },
    atk2_sweep: {
        bones: { torso: { y: 0.6 } },
        views: {
            front: { ...freeArm(-4, -8), ...blade(40, 40, -96), torso: { rot: -4 }, fxHand: { rot: 6, y: -4 } },
            back: { ...freeArm(-4, -8), ...blade(-130, -20, -84, 0.85), torso: { rot: 4 }, fxHand: { rot: 174, y: -4 } },
            side: { ...freeArm(24, 10), ...blade(36, 20, -78, 0.74), torso: { rot: -9 }, fxHand: { rot: -10, y: 2 } },
        },
        effects: slash(1),
    },
    atk2_follow: {
        bones: { torso: { y: 0.3 } },
        views: {
            front: { ...freeArm(0, -8), ...blade(50, 40, -116), torso: { rot: -2 }, fxHand: { rot: 6, y: -4, sx: 1.15, sy: 1.15 } },
            back: { ...freeArm(0, -8), ...blade(-110, -20, -100, 0.85), torso: { rot: 2 }, fxHand: { rot: 174, y: -4, sx: 1.15, sy: 1.15 } },
            side: { ...freeArm(16, 10), ...blade(30, 24, -92, 0.74), torso: { rot: -6 }, fxHand: { rot: -10, y: 2, sx: 1.15, sy: 1.15 } },
        },
        effects: slash(0.4),
    },

    // Channel: the greatsword raised in front of him, then driven point-first into the ground,
    // where the red crack opens, and pulled back out.
    cast_raise: {
        bones: { torso: { y: -0.6 } },
        views: {
            ...frontBack({ ...freeArm(110, 20), ...blade(60, 15, 0), torso: { rot: 1 } }),
            side: { ...freeArm(140, 20), ...blade(70, 0, -32, 0.88), torso: { rot: 3 } },
        },
    },
    cast_raise_high: {
        bones: { torso: { y: -1 } },
        views: {
            ...frontBack({ ...freeArm(124, 24), ...blade(100, -65, 0), torso: { rot: 1 }, head: { y: -0.4 } }),
            side: { ...freeArm(150, 20), ...blade(76, 4, -26, 0.86), torso: { rot: 4 } },
        },
    },
    cast_drive: {
        bones: { torso: { y: 0.4 } },
        views: {
            front: { ...freeArm(40, -10), ...blade(30, 30, 172, 0.42) },
            back: { ...freeArm(40, -10), ...blade(30, 30, 176, 0.4) },
            side: { ...freeArm(40, 10), ...blade(60, 20, -150, 0.55), torso: { rot: -6 } },
        },
    },
    cast_plant: {
        bones: { torso: { y: 1 } },
        views: {
            front: { ...freeArm(10, -10), ...blade(30, 30, 178, 0.42) },
            back: { ...freeArm(10, -10), ...blade(30, 30, 180, 0.34) },
            side: { ...freeArm(30, 10), ...blade(50, 20, -140, 0.58), torso: { rot: -8 } },
        },
        effects: crack(1),
    },
}

poses.cast_plant_hold = layerPoses(poses.cast_plant, { bones: { torso: { y: -0.4 } }, effects: crack(0.6) })
poses.cast_pull = layerPoses(poses.cast_drive, { effects: crack(0) })
poses.walk_a = stride(1)
poses.walk_b = stride(-1)

// Strikes and the channel shift the weight: the soles stay flat on the ground line in profile.
for (const name of Object.keys(poses)) if (name.startsWith("atk") || name.startsWith("cast")) poses[name] = plantFeet(poses[name])

export const CLOVER_POSES: PoseLibrary = poses

/** Casting ticks of clover.svg: raised twice, driven down, planted on the crack twice, pulled out, rest. */
const CAST_TICKS = ["cast_raise", "cast_raise_high", "cast_drive", "cast_plant", "cast_plant_hold", "cast_pull", "idle_0"] as const

/**
 * Frame counts and impacts of clover.svg, tick by tick (one tick = one legacy frame). Anticipation:
 * at least two ticks before each impact, then a follow-through.
 */
export const CLOVER_CLIPS: readonly ClipDef[] = [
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
            { pose: "atk1_lift" },
            { pose: "atk1_windup" },
            { pose: "atk1_raise" },
            { pose: "atk1_swing" },
            { pose: "atk1_chop", impact: true },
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
            { pose: "atk2_draw" },
            { pose: "atk2_swing" },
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

export const CLOVER_SKIN: SkinDef = {
    name: "clover",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        front: ["f-shadow", "f-crack", ...legs("f"), "f-pelvis", "f-torso", ...armL("f"), "f-head", "f-hair", ...swordArm("f"), "f-slash"],
        // Facing away: the blade and what happens in front of him are beyond him on screen; the slash
        // lands past his head, so it is drawn last.
        back: ["b-shadow", "b-crack", "b-sword", ...legs("b"), "b-pelvis", "b-torso", ...armL("b"), "b-upperarm-r", "b-forearm-r", "b-hand-r", "b-head", "b-hair", "b-slash"],
        // Far leg behind; the sword arm over the body (the legacy profile draws the blade in front).
        side: [
            "s-shadow",
            "s-crack",
            "s-foot-r",
            "s-shin-r",
            "s-thigh-r",
            "s-foot-l",
            "s-shin-l",
            "s-thigh-l",
            "s-pelvis",
            "s-torso",
            "s-head",
            "s-hair",
            ...swordArm("s"),
            ...armL("s"),
            "s-slash",
        ],
    },
    outline: { color: "#1a0806", alphaThreshold: 150 },
    palette: {
        outline: "#1a0806",
        skinLight: "#d69a67",
        skin: "#a9643f",
        skinDark: "#6f3528",
        muscle: "#f0bc86",
        hair: "#4a0f0f",
        hairLight: "#8b1e1e",
        pants: "#2b2b38",
        pantsDark: "#050509",
        wrap: "#9b5f42",
        blade: "#0b0a12",
        bladeRed: "#5f1111",
        vein: "#b91c1c",
    },
    clips: CLOVER_CLIPS,
    // GRI-77: the first idle pose, as every rig portrait; the default crop reaches the broad shoulders,
    // the hands and the greatsword in its corners, so the square is drawn in on the head and chest.
    portrait: { crop: { x: 12, y: 9, size: 38 } },
}
