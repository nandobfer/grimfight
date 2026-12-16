/**
 * Iago skin, rig and clips (GRI-36): a right-handed swordsman on the humanoid rig with a `weapon`
 * bone in the near hand. Keeps his identity (navy haori, cream inner robe, red sash, dark hakama,
 * high ponytail and katana) with the rig's contour and 3/4 perspective. Art lives in ./parts/*.svg.
 *
 * Movement contrast with Dranho: an athletic walk with a stronger stride and forward lean, and
 * melee attacks built on weight transfer (the pelvis shifts back on the wind-up and forward on
 * the strike) with a long anticipation and a follow-through.
 */
import { armedRig, proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, idlePose, layerPoses, loopPulse, plantFeet, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/** Shoulders a pixel wider than the base humanoid; the katana is held in the near (`L`) hand. */
export const IAGO_RIG = armedRig(proportionedHumanoidRig("humanoid-iago", { shoulder: 1 }), "handL")

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-wind`, bone: "fxAura", view, layer: "fx", effect: "wind" },
        { id: `${p}-slash`, bone: "fxHand", view, layer: "fx", effect: "slash" },
        { id: `${p}-thrust`, bone: "fxHand", view, layer: "fx", effect: "thrust" },
        { id: `${p}-boot-l`, bone: "footL", view, layer: "body" },
        { id: `${p}-boot-r`, bone: "footR", view, layer: "body" },
        { id: `${p}-shin-l`, bone: "shinL", view, layer: "body" },
        { id: `${p}-shin-r`, bone: "shinR", view, layer: "body" },
        { id: `${p}-thigh-l`, bone: "thighL", view, layer: "body" },
        { id: `${p}-thigh-r`, bone: "thighR", view, layer: "body" },
        { id: `${p}-pelvis`, bone: "pelvis", view, layer: "body" },
        { id: `${p}-torso`, bone: "torso", view, layer: "body" },
        { id: `${p}-upperarm-l`, bone: "upperArmL", view, layer: "body" },
        { id: `${p}-forearm-l`, bone: "lowerArmL", view, layer: "body" },
        { id: `${p}-hand-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-katana`, bone: "weapon", view, layer: "body" },
        { id: `${p}-gleam`, bone: "weapon", view, layer: "fx", effect: "gleam" },
    ]
}

const parts: PartDef[] = [
    ...commonParts("front"),
    { id: "f-hair-back", bone: "head", view: "front", layer: "body" },
    { id: "f-head", bone: "head", view: "front", layer: "body" },
    { id: "f-hair", bone: "head", view: "front", layer: "body" },
    ...commonParts("back"),
    { id: "b-hair", bone: "head", view: "back", layer: "body" },
    ...commonParts("side"),
    { id: "s-hair-back", bone: "head", view: "side", layer: "body" },
    { id: "s-head", bone: "head", view: "side", layer: "body" },
    { id: "s-hair", bone: "head", view: "side", layer: "body" },
]

const legs = (p: string) => [`${p}-boot-l`, `${p}-boot-r`, `${p}-shin-l`, `${p}-shin-r`, `${p}-thigh-l`, `${p}-thigh-r`]
const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hand-r`]
const swordArm = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-katana`, `${p}-hand-l`, `${p}-gleam`]

export const IAGO_SKIN_PARTS = parts

// --- Poses -------------------------------------------------------------------------------------

/** Ready guard: blade held low and forward in the sword hand, the other arm relaxed. */
const guard: Pose = {
    views: {
        front: { upperArmL: { rot: 10 }, lowerArmL: { rot: -26 }, weapon: { rot: 50 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 8 } },
        back: { upperArmL: { rot: 10 }, lowerArmL: { rot: -26 }, weapon: { rot: 50 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 8 } },
        side: { upperArmL: { rot: 16 }, lowerArmL: { rot: 34 }, weapon: { rot: 8 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 10 } },
    },
}

/** Athletic walk: longer stride, knees lifted, steady forward lean. */
export const IAGO_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 30,
    knee: 34,
    bob: 1.1,
    lean: -6,
    armSwing: 14,
    frontArmSwing: 5,
    pelvisSway: 1.5,
    lift: 1.8,
    glow: 0,
}

/** The sword hand keeps its grip while walking: forearm and blade stay in the guard angle. */
const walkGrip: Pose = {
    views: {
        front: { lowerArmL: { rot: -20 }, weapon: { rot: 50 } },
        back: { lowerArmL: { rot: -20 }, weapon: { rot: 50 } },
        side: { lowerArmL: { rot: 24 }, weapon: { rot: 8 } },
    },
}

function walk(index: number): Pose {
    return layerPoses(walkPose(index, WALK_FRAMES, IAGO_WALK_STYLE), walkGrip)
}

/** Same bone changes in the front and back views (the back reuses the front limbs). */
function frontBack(map: BonePoseMap): { front: BonePoseMap; back: BonePoseMap } {
    return { front: map, back: map }
}

/** Fate stance: the katana raised upright before the face while the wind turns around him. */
function stance(index: number): Pose {
    const pulse = loopPulse(index, CAST_FRAMES)
    return {
        bones: {
            torso: { y: -0.4 * pulse },
            fxAura: { rot: (360 / CAST_FRAMES) * index, sx: 0.9 + 0.12 * pulse, sy: 0.9 + 0.12 * pulse },
        },
        views: {
            ...frontBack({ upperArmL: { rot: -118 }, lowerArmL: { rot: -40 }, weapon: { rot: 22 }, upperArmR: { rot: 20 + 4 * pulse }, lowerArmR: { rot: -30 } }),
            side: { upperArmL: { rot: 128 }, lowerArmL: { rot: 34 }, weapon: { rot: 20 }, upperArmR: { rot: 30 }, lowerArmR: { rot: 30 }, torso: { rot: 2 } },
        },
        effects: { wind: 0.45 + 0.55 * pulse, gleam: pulse },
    }
}

const poses: Record<string, Pose> = {
    idle_0: layerPoses(idlePose(0, 0, guard.views), { effects: { gleam: 0 } }),
    idle_1: layerPoses(idlePose(1, 0, guard.views), { effects: { gleam: 0.55 } }),

    // First strike: a wide horizontal cut. Weight back and blade cocked high, then the hips drive forward.
    atk1_ready: guard,
    atk1_windup: {
        bones: { pelvis: { y: 0.6 } },
        views: {
            ...frontBack({ pelvis: { x: 1 }, torso: { rot: 3, y: -0.5 }, upperArmL: { rot: 104 }, lowerArmL: { rot: 30 }, weapon: { rot: 0 }, upperArmR: { rot: -14 }, lowerArmR: { rot: 10 } }),
            side: {
                pelvis: { x: 1.5 },
                torso: { rot: 8 },
                thighL: { rot: 12 },
                thighR: { rot: -10 },
                shinR: { rot: -6 },
                upperArmL: { rot: -128 },
                lowerArmL: { rot: -24 },
                weapon: { rot: -10 },
                upperArmR: { rot: 20 },
                lowerArmR: { rot: 20 },
            },
        },
    },
    atk1_cock: {
        bones: { pelvis: { y: 0.6 } },
        views: {
            ...frontBack({ pelvis: { x: 1.4 }, torso: { rot: 4, y: -0.8 }, upperArmL: { rot: 122 }, lowerArmL: { rot: 38 }, weapon: { rot: 4 }, upperArmR: { rot: -18 }, lowerArmR: { rot: 12 } }),
            side: {
                pelvis: { x: 2 },
                torso: { rot: 11 },
                thighL: { rot: 16 },
                shinL: { rot: -8 },
                thighR: { rot: -12 },
                shinR: { rot: -8 },
                upperArmL: { rot: -150 },
                lowerArmL: { rot: -26 },
                weapon: { rot: -12 },
                upperArmR: { rot: 26 },
                lowerArmR: { rot: 24 },
            },
        },
        effects: { gleam: 1 },
    },
    atk1_strike: {
        bones: { pelvis: { y: 0.4 } },
        views: {
            ...frontBack({ pelvis: { x: -1.4 }, torso: { rot: -5, y: 0.6 }, upperArmL: { rot: -62 }, lowerArmL: { rot: -24 }, weapon: { rot: -6 }, upperArmR: { rot: 18 }, lowerArmR: { rot: -10 } }),
            side: {
                pelvis: { x: -2 },
                torso: { rot: -14 },
                thighL: { rot: 24 },
                shinL: { rot: -6 },
                thighR: { rot: -22 },
                shinR: { rot: -12 },
                upperArmL: { rot: 58 },
                lowerArmL: { rot: 2 },
                weapon: { rot: 0 },
                upperArmR: { rot: -24 },
                lowerArmR: { rot: 8 },
            },
        },
        effects: { slash: 1, gleam: 0.4 },
    },
    atk1_follow: {
        bones: { pelvis: { y: 0.4 } },
        views: {
            ...frontBack({ pelvis: { x: -1.2 }, torso: { rot: -6, y: 0.5 }, upperArmL: { rot: -84 }, lowerArmL: { rot: -16 }, weapon: { rot: -18 }, upperArmR: { rot: 20 }, lowerArmR: { rot: -12 } }),
            side: {
                pelvis: { x: -1.6 },
                torso: { rot: -12 },
                thighL: { rot: 22 },
                shinL: { rot: -4 },
                thighR: { rot: -20 },
                shinR: { rot: -10 },
                upperArmL: { rot: 30 },
                lowerArmL: { rot: -4 },
                weapon: { rot: 18 },
                upperArmR: { rot: -20 },
                lowerArmR: { rot: 8 },
            },
        },
        effects: { slash: 0.45 },
    },
    atk1_recover: {
        views: {
            ...frontBack({ pelvis: { x: -0.4 }, torso: { rot: -2 }, upperArmL: { rot: -20 }, lowerArmL: { rot: -26 }, weapon: { rot: 62 }, upperArmR: { rot: 2 }, lowerArmR: { rot: 2 } }),
            side: { pelvis: { x: -0.6 }, torso: { rot: -4 }, thighL: { rot: 8 }, thighR: { rot: -8 }, upperArmL: { rot: 18 }, lowerArmL: { rot: 20 }, weapon: { rot: 0 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 10 } },
        },
    },

    // Second strike: a lunging thrust. The arm draws the blade back along the hip, then the front foot steps in.
    atk2_ready: guard,
    atk2_draw: {
        bones: { pelvis: { y: 0.5 } },
        views: {
            ...frontBack({ pelvis: { x: 1 }, torso: { rot: 2 }, upperArmL: { rot: 34 }, lowerArmL: { rot: 70 }, weapon: { rot: 60 }, upperArmR: { rot: -24 }, lowerArmR: { rot: -20 } }),
            side: { pelvis: { x: 1.4 }, torso: { rot: 7 }, thighL: { rot: 8 }, thighR: { rot: -10 }, upperArmL: { rot: -40 }, lowerArmL: { rot: 96 }, weapon: { rot: 30 }, upperArmR: { rot: 30 }, lowerArmR: { rot: 30 } },
        },
        effects: { gleam: 0.6 },
    },
    atk2_coil: {
        bones: { pelvis: { y: 0.6 } },
        views: {
            ...frontBack({ pelvis: { x: 1.4 }, torso: { rot: 3, y: 0.4 }, upperArmL: { rot: 40 }, lowerArmL: { rot: 80 }, weapon: { rot: 64 }, upperArmR: { rot: -30 }, lowerArmR: { rot: -24 } }),
            side: {
                pelvis: { x: 1.8 },
                torso: { rot: 10 },
                thighL: { rot: 18 },
                shinL: { rot: -10 },
                thighR: { rot: -14 },
                shinR: { rot: -10 },
                upperArmL: { rot: -48 },
                lowerArmL: { rot: 104 },
                weapon: { rot: 34 },
                upperArmR: { rot: 36 },
                lowerArmR: { rot: 30 },
            },
        },
        effects: { gleam: 1 },
    },
    atk2_thrust: {
        bones: { pelvis: { y: 0.6 } },
        views: {
            front: { pelvis: { x: -0.6 }, torso: { y: 1 }, upperArmL: { rot: -34 }, lowerArmL: { rot: -6 }, weapon: { rot: 6, sy: 0.7 }, upperArmR: { rot: 26 }, lowerArmR: { rot: -10 } },
            back: { pelvis: { x: -0.6 }, torso: { y: -1 }, upperArmL: { rot: -158 }, lowerArmL: { rot: 4 }, weapon: { rot: 4, sy: 0.7 }, upperArmR: { rot: 26 }, lowerArmR: { rot: -10 } },
            side: {
                pelvis: { x: -1.2 },
                torso: { rot: -11 },
                thighL: { rot: 26 },
                shinL: { rot: -4 },
                thighR: { rot: -22 },
                shinR: { rot: -14 },
                upperArmL: { rot: 62 },
                lowerArmL: { rot: 12 },
                weapon: { rot: 4 },
                upperArmR: { rot: -30 },
                lowerArmR: { rot: 6 },
            },
        },
        effects: { thrust: 1, gleam: 0.5 },
    },
    atk2_recover: {
        views: {
            ...frontBack({ pelvis: { x: -0.3 }, upperArmL: { rot: -4 }, lowerArmL: { rot: -20 }, weapon: { rot: 48 }, upperArmR: { rot: 6 }, lowerArmR: { rot: 0 } }),
            side: { pelvis: { x: -0.6 }, torso: { rot: -5 }, thighL: { rot: 10 }, thighR: { rot: -10 }, upperArmL: { rot: 34 }, lowerArmL: { rot: 20 }, weapon: { rot: 4 }, upperArmR: { rot: -12 }, lowerArmR: { rot: 8 } },
        },
        effects: { thrust: 0.3 },
    },
}

// Attacks shift the weight with wide stances: the soles stay flat on the ground.
for (const name of Object.keys(poses)) if (name.startsWith("atk")) poses[name] = plantFeet(poses[name])
for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = walk(index)
for (let index = 0; index < CAST_FRAMES; index++) poses[`cast_${index}`] = stance(index)

export const IAGO_POSES: PoseLibrary = poses

/** Same timing rules as the humanoid clips: loop lengths and impact fractions of iago.svg. */
export const IAGO_CLIPS: readonly ClipDef[] = [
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
            { pose: "atk1_cock" },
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
            { pose: "atk2_draw" },
            { pose: "atk2_coil" },
            { pose: "atk2_thrust", hold: 2, impact: true },
            { pose: "atk2_recover" },
        ],
    },
    {
        action: "casting",
        frameRate: 8,
        frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast_${index}` })),
    },
]

export const IAGO_SKIN: SkinDef = {
    name: "iago",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        front: ["f-shadow", "f-wind", "f-hair-back", ...legs("f"), "f-pelvis", "f-torso", ...armR("f"), "f-head", "f-hair", ...swordArm("f"), "f-slash", "f-thrust"],
        // Facing away: what happens in front of Iago is behind him on screen.
        back: ["b-shadow", "b-slash", "b-thrust", "b-wind", "b-katana", "b-gleam", ...legs("b"), "b-pelvis", "b-torso", "b-upperarm-l", "b-forearm-l", "b-hand-l", ...armR("b"), "b-hair"],
        // Far arm and far leg behind the body, sword arm over the head.
        side: [
            "s-shadow",
            "s-wind",
            "s-hair-back",
            ...armR("s"),
            "s-boot-r",
            "s-shin-r",
            "s-thigh-r",
            "s-boot-l",
            "s-shin-l",
            "s-thigh-l",
            "s-pelvis",
            "s-torso",
            "s-head",
            "s-hair",
            ...swordArm("s"),
            "s-slash",
            "s-thrust",
        ],
    },
    outline: { color: "#0a0d18", alphaThreshold: 150 },
    palette: {
        outline: "#0a0d18",
        haoriLight: "#6a86c2",
        haori: "#3a5185",
        haoriDark: "#1b2a4d",
        cloth: "#f2ecdd",
        sash: "#c24a58",
        hakama: "#2d3856",
        hair: "#2b3040",
        skin: "#f0c69a",
        steel: "#f2f6ff",
        gold: "#e8c45a",
        wind: "#a8d8f5",
    },
    clips: IAGO_CLIPS,
    // GRI-87: the wide haori sleeves reach the bottom corners of the default crop, so the portrait
    // frames a little more of the figure (1 px more headroom for the ponytail). Fine-tuning is GRI-88.
    portrait: { crop: { x: 15, y: 8, size: 35 } },
}
