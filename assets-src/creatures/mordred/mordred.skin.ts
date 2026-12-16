/**
 * Mordred skin, rig and clips (GRI-47): an agile hooded assassin on the humanoid rig with a `weapon`
 * bone (a short dagger) in the near hand. Keeps the identity of mordred.png (deep black hood framing
 * a pale face with blue eyes, charcoal tunic and cloak, brown leather belt and cross strap with a
 * bronze clasp, dark gloves and boots, steel dagger, white slash arc) with the rig's contour and 3/4
 * perspective. Art lives in ./parts/*.svg.
 *
 * Movement contrast with Iago: a light, low walk with a quick stride and little bounce, and short
 * dagger strikes built on a crouched weight shift. Timing follows the LPC sheet it replaces
 * (`LPC_TIMING_REFERENCE`): the first attack is the stab row and lands halfway, the second is the
 * slash row and lands at two thirds. LPC sheets have no casting row, so the gathering shade keeps
 * the standard loop (Shadow Step is instant and never plays it in game).
 */
import { armedRig, proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, idlePose, layerPoses, loopPulse, plantFeet, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import { apply, solveSkeleton } from "../../../scripts/creature-rig/skeleton.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/** Base humanoid build (slim, like Dranho's); the dagger is held in the near (`L`) hand. */
export const MORDRED_RIG = armedRig(proportionedHumanoidRig("humanoid-mordred", {}), "handL")

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-shade`, bone: "fxAura", view, layer: "fx", effect: "shade" },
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
        { id: `${p}-dagger`, bone: "weapon", view, layer: "body" },
        { id: `${p}-hood`, bone: "head", view, layer: "body" },
    ]
}

const parts: PartDef[] = [
    ...commonParts("front"),
    { id: "f-head", bone: "head", view: "front", layer: "body" },
    ...commonParts("back"),
    ...commonParts("side"),
    { id: "s-head", bone: "head", view: "side", layer: "body" },
]

const legs = (p: string) => [`${p}-boot-l`, `${p}-boot-r`, `${p}-shin-l`, `${p}-shin-r`, `${p}-thigh-l`, `${p}-thigh-r`]
const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hand-r`]
const daggerArm = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-dagger`, `${p}-hand-l`]

// --- Poses -------------------------------------------------------------------------------------

/** Same bone changes in the front and back views (the back reuses the front limbs). */
function frontBack(map: BonePoseMap): { front: BonePoseMap; back: BonePoseMap } {
    return { front: map, back: map }
}

/** Low guard: the dagger held forward at the hip, the free hand close to the body. */
const guard: Pose = {
    views: {
        ...frontBack({ upperArmL: { rot: 8 }, lowerArmL: { rot: -34 }, weapon: { rot: 40 }, upperArmR: { rot: -8 }, lowerArmR: { rot: 14 } }),
        side: { upperArmL: { rot: 18 }, lowerArmL: { rot: 44 }, weapon: { rot: 20 }, upperArmR: { rot: -8 }, lowerArmR: { rot: 16 } },
    },
}

/** Light, quick walk: steady stride, small bounce, a little forward lean, arms kept close. */
const MORDRED_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 26,
    knee: 30,
    bob: 0.7,
    lean: -5,
    armSwing: 10,
    frontArmSwing: 4,
    pelvisSway: 1.2,
    lift: 1.6,
    glow: 0,
}

/** The dagger hand keeps its grip while walking. */
const walkGrip: Pose = {
    views: {
        ...frontBack({ lowerArmL: { rot: -26 }, weapon: { rot: 40 } }),
        side: { lowerArmL: { rot: 30 }, weapon: { rot: 20 } },
    },
}

function walk(index: number): Pose {
    return layerPoses(walkPose(index, WALK_FRAMES, MORDRED_WALK_STYLE), walkGrip)
}

/** Gathering shade: crouched over the dagger raised before the chest while the shadows turn around him. */
function gather(index: number): Pose {
    const pulse = loopPulse(index, CAST_FRAMES)
    return {
        bones: {
            torso: { y: 0.6 + 0.4 * pulse },
            fxAura: { rot: -(360 / CAST_FRAMES) * index, sx: 0.88 + 0.12 * pulse, sy: 0.88 + 0.12 * pulse },
        },
        views: {
            ...frontBack({ upperArmL: { rot: -40 }, lowerArmL: { rot: -64 }, weapon: { rot: 10 }, upperArmR: { rot: 24 + 6 * pulse }, lowerArmR: { rot: -16 } }),
            side: { torso: { rot: -6 }, upperArmL: { rot: 52 }, lowerArmL: { rot: 56 }, weapon: { rot: 70 }, upperArmR: { rot: -18 }, lowerArmR: { rot: 24 } },
        },
        effects: { shade: 0.45 + 0.55 * pulse },
    }
}

const poses: Record<string, Pose> = {
    idle_0: idlePose(0, 0, guard.views),
    idle_1: idlePose(0.6, 0, guard.views),

    // First strike (the LPC stab row): the dagger drawn back along the hip, the body coils, then a lunging stab.
    atk1_ready: guard,
    atk1_draw: {
        bones: { pelvis: { y: 0.4 } },
        views: {
            ...frontBack({ pelvis: { x: 1 }, torso: { rot: 2 }, upperArmL: { rot: 34 }, lowerArmL: { rot: 70 }, weapon: { rot: 60 }, upperArmR: { rot: -24 }, lowerArmR: { rot: -20 } }),
            side: { pelvis: { x: 1.4 }, torso: { rot: 7 }, thighL: { rot: 8 }, thighR: { rot: -10 }, upperArmL: { rot: -40 }, lowerArmL: { rot: 96 }, weapon: { rot: 30 }, upperArmR: { rot: 30 }, lowerArmR: { rot: 30 } },
        },
    },
    atk1_coil: {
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
    },
    atk1_stab: {
        bones: { pelvis: { y: 0.6 } },
        views: {
            front: { pelvis: { x: -0.6 }, torso: { y: 1 }, upperArmL: { rot: -34 }, lowerArmL: { rot: -6 }, weapon: { rot: 6, sy: 0.75 }, upperArmR: { rot: 26 }, lowerArmR: { rot: -10 } },
            back: { pelvis: { x: -0.6 }, torso: { y: -1 }, upperArmL: { rot: -158 }, lowerArmL: { rot: 4 }, weapon: { rot: 4, sy: 0.75 }, upperArmR: { rot: 26 }, lowerArmR: { rot: -10 } },
            side: {
                pelvis: { x: -1.2 },
                torso: { rot: -11 },
                thighL: { rot: 26 },
                shinL: { rot: -4 },
                thighR: { rot: -22 },
                shinR: { rot: -14 },
                upperArmL: { rot: 62 },
                lowerArmL: { rot: 12 },
                weapon: { rot: 94 },
                upperArmR: { rot: -30 },
                lowerArmR: { rot: 6 },
            },
        },
        effects: { thrust: 1 },
    },
    atk1_follow: {
        bones: { pelvis: { y: 0.5 } },
        views: {
            front: { pelvis: { x: -0.5 }, torso: { y: 0.8 }, upperArmL: { rot: -26 }, lowerArmL: { rot: -10 }, weapon: { rot: 14, sy: 0.85 }, upperArmR: { rot: 22 }, lowerArmR: { rot: -8 } },
            back: { pelvis: { x: -0.5 }, torso: { y: -0.8 }, upperArmL: { rot: -150 }, lowerArmL: { rot: 2 }, weapon: { rot: 10, sy: 0.85 }, upperArmR: { rot: 22 }, lowerArmR: { rot: -8 } },
            side: {
                pelvis: { x: -1 },
                torso: { rot: -9 },
                thighL: { rot: 22 },
                shinL: { rot: -4 },
                thighR: { rot: -18 },
                shinR: { rot: -12 },
                upperArmL: { rot: 52 },
                lowerArmL: { rot: 18 },
                weapon: { rot: 84 },
                upperArmR: { rot: -24 },
                lowerArmR: { rot: 8 },
            },
        },
        effects: { thrust: 0.4 },
    },
    atk1_recover: {
        views: {
            ...frontBack({ pelvis: { x: -0.3 }, upperArmL: { rot: 0 }, lowerArmL: { rot: -26 }, weapon: { rot: 40 }, upperArmR: { rot: 2 }, lowerArmR: { rot: 6 } }),
            side: { pelvis: { x: -0.6 }, torso: { rot: -5 }, thighL: { rot: 10 }, thighR: { rot: -10 }, upperArmL: { rot: 30 }, lowerArmL: { rot: 36 }, weapon: { rot: 24 }, upperArmR: { rot: -12 }, lowerArmR: { rot: 8 } },
        },
    },

    // Second strike (the LPC slash row): weight back and the dagger raised high, then a wide cut drives across.
    atk2_ready: guard,
    atk2_raise: {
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
    atk2_cock: {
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
    },
    atk2_slash: {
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
        effects: { slash: 1 },
    },
    atk2_follow: {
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
}

/**
 * A lowered pelvis takes the legs down with it: in each view the legs rise by however far the lower
 * foot dropped below its rest height, so a crouch bends the body without pushing the soles below the
 * ground line. A wide stance that already lifts the feet (side lunges) is left as it is.
 */
function keepSolesOnGround(pose: Pose): Pose {
    const views: Partial<Record<RigView, BonePoseMap>> = {}
    for (const view of ["front", "back", "side"] as const) {
        const world = solveSkeleton(MORDRED_RIG, pose, view)
        const drop = Math.max(...(["footL", "footR"] as const).map((foot) => apply(world.get(foot)!, { x: 0, y: 0 }).y - MORDRED_RIG.joints[view][foot].y))
        if (drop > 0) views[view] = { thighL: { y: -drop }, thighR: { y: -drop } }
    }
    return layerPoses(pose, { views })
}

// Strikes shift the weight with wide stances: the soles stay flat on the ground.
for (const name of Object.keys(poses)) if (name.startsWith("atk")) poses[name] = plantFeet(keepSolesOnGround(poses[name]))
for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = walk(index)
for (let index = 0; index < CAST_FRAMES; index++) poses[`cast_${index}`] = gather(index)

export const MORDRED_POSES: PoseLibrary = poses

/**
 * Loop lengths and impact fractions of mordred.png (LPC): the stab lands halfway, the slash at two
 * thirds, both after at least two ticks of anticipation. LPC sheets have no casting row, so the
 * gathering shade keeps the standard loop.
 */
const MORDRED_CLIPS: readonly ClipDef[] = [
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
            { pose: "atk1_draw", hold: 2 },
            { pose: "atk1_coil" },
            { pose: "atk1_stab", hold: 2, impact: true },
            { pose: "atk1_follow" },
            { pose: "atk1_recover" },
        ],
    },
    {
        action: "attacking2",
        frameRate: 10,
        frames: [
            { pose: "atk2_ready" },
            { pose: "atk2_raise", hold: 2 },
            { pose: "atk2_cock" },
            { pose: "atk2_slash", impact: true },
            { pose: "atk2_follow" },
        ],
    },
    {
        action: "casting",
        frameRate: 8,
        frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast_${index}` })),
    },
]

export const MORDRED_SKIN: SkinDef = {
    name: "mordred",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        front: ["f-shadow", "f-shade", ...legs("f"), "f-pelvis", "f-torso", ...armR("f"), "f-head", "f-hood", ...daggerArm("f"), "f-slash", "f-thrust"],
        // Facing away: what happens in front of Mordred is behind him on screen.
        back: ["b-shadow", "b-slash", "b-thrust", "b-shade", "b-dagger", ...legs("b"), "b-pelvis", "b-torso", "b-upperarm-l", "b-forearm-l", "b-hand-l", ...armR("b"), "b-hood"],
        // Far arm and far leg behind the body, dagger arm over the head.
        side: [
            "s-shadow",
            "s-shade",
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
            "s-hood",
            ...daggerArm("s"),
            "s-slash",
            "s-thrust",
        ],
    },
    outline: { color: "#0b0d14", alphaThreshold: 150 },
    palette: {
        outline: "#0b0d14",
        hoodLight: "#555a68",
        hood: "#2c2f38",
        hoodDark: "#121419",
        cloth: "#2a2d35",
        leather: "#9a7046",
        leatherDark: "#5a3d24",
        bronze: "#c99a4a",
        skin: "#e8c6b2",
        eye: "#5cc0f0",
        steel: "#f4f8ff",
        shade: "#5c4f72",
    },
    clips: MORDRED_CLIPS,
    // The deep hood and the dagger at the hip reach the bottom corners of the default crop, so the
    // portrait frames a little more of the figure (head, mantle, clasp and chest).
    portrait: { crop: { x: 14, y: 9, size: 36 } },
}
