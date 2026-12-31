/**
 * Maximus skin, rig and clips (GRI-48): the shield-bearer tank. Identity: grey plate armour, closed
 * round helm with a visor slit, imperial scutum, short steel sword, white slash arc, on a broad,
 * planted build.
 *
 * The screen-left arm (`L`, the near arm in profile) carries the shield; the sword is a `weapon` bone in the other hand. The shield is bound to the
 * hand, so poses turn the hand back to keep it upright while the arm moves.
 *
 * Movement contrast with Iago: a heavy, steady walk with the shield held in front, short stride and
 * little arm swing, and attacks that keep the shield up while the weight shifts behind the sword.
 * Timing follows the shared rig timing (`RIG_TIMING`/`RIG_PLAYBACK` in
 * scripts/creature-rig/reference.ts): its thrust lands halfway and its slash later than the SVG
 * creatures' second attack. The idle keeps shield and sword like every other action (owner decision).
 */
import { armedRig, proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, idlePose, layerPoses, loopPulse, plantFeet, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import { apply, solveSkeleton } from "../../../scripts/creature-rig/skeleton.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/** Broad shoulders and hips, the helm a little lower; the sword is held in the `R` hand. */
export const MAXIMUS_RIG = armedRig(proportionedHumanoidRig("humanoid-maximus", { shoulder: 1.5, hip: 0.5, headDrop: 0.5 }), "handR")

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-slash`, bone: "fxHand", view, layer: "fx", effect: "slash" },
        { id: `${p}-thrust`, bone: "weapon", view, layer: "fx", effect: "thrust" },
        { id: `${p}-bulwark`, bone: "handL", view, layer: "fx", effect: "bulwark" },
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
        { id: `${p}-shield`, bone: "handL", view, layer: "body" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-sword`, bone: "weapon", view, layer: "body" },
    ]
}

const parts: PartDef[] = [...commonParts("front"), ...commonParts("back"), ...commonParts("side")]

const legs = (p: string) => [`${p}-foot-l`, `${p}-foot-r`, `${p}-shin-l`, `${p}-shin-r`, `${p}-thigh-l`, `${p}-thigh-r`]
const shieldArm = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-hand-l`, `${p}-shield`]
const swordArm = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-sword`, `${p}-hand-r`]

// --- Poses -------------------------------------------------------------------------------------

function frontBack(map: BonePoseMap): { front: BonePoseMap; back: BonePoseMap } {
    return { front: map, back: map }
}

/** Shield arm held in front of the body (the hand turns back so the shield stays upright). */
const shieldUp: Pose = {
    views: {
        ...frontBack({ upperArmL: { rot: -4 }, lowerArmL: { rot: -20 }, handL: { rot: 24 } }),
        side: { upperArmL: { rot: 16 }, lowerArmL: { rot: 30 }, handL: { rot: -46 } },
    },
}

/** Sword held low and ready at his side. */
const swordLow: Pose = {
    views: {
        ...frontBack({ upperArmR: { rot: -4 }, lowerArmR: { rot: 14 }, weapon: { rot: -38 } }),
        side: { upperArmR: { rot: -8 }, lowerArmR: { rot: 24 }, weapon: { rot: 30 } },
    },
}

const guard = layerPoses(shieldUp, swordLow)
// In profile the sword is in the far hand. Angle the resting blade back past the greaves.
const restingBlade: Pose = { views: { side: { weapon: { rot: -78 } } } }
const restingGuard = layerPoses(guard, restingBlade)

function knight(...layers: Pose[]): Pose {
    return layerPoses(guard, ...layers)
}

/** Heavy, steady walk: short stride, small bounce, shield kept in front and little arm swing. */
export const MAXIMUS_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 20,
    knee: 22,
    bob: 1.2,
    lean: -2,
    armSwing: 5,
    frontArmSwing: 2,
    pelvisSway: 2.5,
    lift: 1.2,
    glow: 0,
}

/** The generic walk swings the arms from rest: cancel its forearm bend so the guard keeps the shield up. */
const walkGuard: Pose = {
    views: {
        front: { lowerArmL: { rot: 6 }, lowerArmR: { rot: -6 } },
        back: { lowerArmL: { rot: 6 }, lowerArmR: { rot: -6 } },
        side: { lowerArmL: { rot: -10 }, handL: { rot: 6 }, lowerArmR: { rot: -8 } },
    },
}

function walk(index: number): Pose {
    return layerPoses(walkPose(index, WALK_FRAMES, MAXIMUS_WALK_STYLE), restingGuard, walkGuard)
}

/** Legião dos Caídos: the shield lifted before the chest, feet braced, the bulwark glow pulsing on it. */
function bulwark(index: number): Pose {
    const pulse = loopPulse(index, CAST_FRAMES)
    return layerPoses(swordLow, restingBlade, {
        bones: { torso: { y: -0.4 * pulse }, shadow: { sx: 1.06, sy: 1.06 } },
        views: {
            ...frontBack({ upperArmL: { rot: -46 - 4 * pulse }, lowerArmL: { rot: -44 }, handL: { rot: 90 + 4 * pulse } }),
            side: { torso: { rot: -4 }, head: { rot: -2 }, upperArmL: { rot: 66 + 4 * pulse }, lowerArmL: { rot: 30 }, handL: { rot: -96 - 4 * pulse } },
        },
        effects: { bulwark: 0.45 + 0.55 * pulse },
    })
}

const REST_POSE = idlePose(0, 0, restingGuard.views)

const poses: Record<string, Pose> = {
    idle_0: REST_POSE,
    idle_1: layerPoses(idlePose(0.6, 0, restingGuard.views), { views: { side: { head: { rot: 2 } } } }),

    // First strike: a thrust. The sword is drawn back along the hip behind the shield, then the
    // weight drives forward and the blade punches past the shield's edge.
    atk1_ready: restingGuard,
    atk1_draw: knight({
        bones: { pelvis: { y: 0.4 } },
        views: {
            ...frontBack({ torso: { y: -0.5 }, upperArmR: { rot: -30 }, lowerArmR: { rot: -84 }, weapon: { rot: -26 } }),
            side: { pelvis: { x: 1.4 }, torso: { rot: 7 }, thighL: { rot: 8 }, thighR: { rot: -10 }, upperArmR: { rot: -32 }, lowerArmR: { rot: 72 }, weapon: { rot: 20 } },
        },
    }),
    atk1_coil: knight({
        bones: { pelvis: { y: 0.5 } },
        views: {
            ...frontBack({ torso: { y: -0.8 }, upperArmR: { rot: -36 }, lowerArmR: { rot: -92 }, weapon: { rot: -24 } }),
            side: { pelvis: { x: 1.8 }, torso: { rot: 9 }, thighL: { rot: 14 }, shinL: { rot: -6 }, thighR: { rot: -12 }, shinR: { rot: -6 }, upperArmR: { rot: -40 }, lowerArmR: { rot: 80 }, weapon: { rot: 22 } },
        },
    }),
    atk1_stab: knight({
        bones: { pelvis: { y: 0.5 } },
        views: {
            front: { torso: { y: 1 }, upperArmR: { rot: 34 }, lowerArmR: { rot: -8 }, weapon: { rot: -26, sy: 0.7 } },
            back: { torso: { y: -1 }, upperArmR: { rot: 156 }, lowerArmR: { rot: -18 }, weapon: { rot: 24, sy: 0.7 } },
            side: {
                pelvis: { x: -1.4 },
                torso: { rot: -10 },
                thighL: { rot: 22 },
                shinL: { rot: -4 },
                thighR: { rot: -20 },
                shinR: { rot: -12 },
                upperArmR: { rot: 72 },
                lowerArmR: { rot: -10 },
                weapon: { rot: -6 },
            },
        },
        effects: { thrust: 1 },
    }),
    atk1_follow: knight({
        bones: { pelvis: { y: 0.4 } },
        views: {
            front: { torso: { y: 0.6 }, upperArmR: { rot: 26 }, lowerArmR: { rot: -6 }, weapon: { rot: -20, sy: 0.8 } },
            back: { torso: { y: -0.6 }, upperArmR: { rot: 140 }, lowerArmR: { rot: -14 }, weapon: { rot: 20, sy: 0.8 } },
            side: { pelvis: { x: -1.2 }, torso: { rot: -8 }, thighL: { rot: 18 }, thighR: { rot: -16 }, shinR: { rot: -8 }, upperArmR: { rot: 58 }, lowerArmR: { rot: -4 }, weapon: { rot: -8 } },
        },
        effects: { thrust: 0.4 },
    }),
    atk1_recover: knight({
        views: {
            ...frontBack({ upperArmR: { rot: 6 } }),
            side: { pelvis: { x: -0.5 }, torso: { rot: -3 }, thighL: { rot: 8 }, thighR: { rot: -8 }, upperArmR: { rot: 18 } },
        },
    }),

    // Second strike: the sword rises over the shoulder, then cuts down across the body in the
    // white arc, the shield still held in front.
    atk2_ready: restingGuard,
    atk2_raise: knight({
        bones: { pelvis: { y: 0.4 } },
        views: {
            ...frontBack({ torso: { y: -0.6, rot: 2 }, upperArmR: { rot: -146 }, lowerArmR: { rot: -40 }, weapon: { rot: 58 } }),
            side: { pelvis: { x: 1.2 }, torso: { rot: 7 }, thighL: { rot: 6 }, thighR: { rot: -8 }, upperArmR: { rot: 160 }, lowerArmR: { rot: 6 }, weapon: { rot: -10 } },
        },
    }),
    atk2_wind: knight({
        bones: { pelvis: { y: 0.5 } },
        views: {
            ...frontBack({ torso: { y: -0.8, rot: 3 }, upperArmR: { rot: -160 }, lowerArmR: { rot: -44 }, weapon: { rot: 62 } }),
            side: { pelvis: { x: 1.6 }, torso: { rot: 9 }, thighL: { rot: 10 }, shinL: { rot: -4 }, thighR: { rot: -10 }, upperArmR: { rot: 176 }, lowerArmR: { rot: 10 }, weapon: { rot: -14 } },
        },
    }),
    atk2_slash: knight({
        bones: { pelvis: { y: 0.5 } },
        views: {
            ...frontBack({ torso: { y: 1, rot: -3 }, upperArmR: { rot: 34 }, lowerArmR: { rot: 30 }, weapon: { rot: 20 } }),
            side: {
                pelvis: { x: -1.8 },
                torso: { rot: -13 },
                thighL: { rot: 22 },
                shinL: { rot: -6 },
                thighR: { rot: -18 },
                shinR: { rot: -10 },
                upperArmR: { rot: 66 },
                lowerArmR: { rot: -4 },
                weapon: { rot: 20 },
            },
        },
        effects: { slash: 1 },
    }),
    atk2_follow: knight({
        bones: { pelvis: { y: 0.4 } },
        views: {
            ...frontBack({ torso: { y: 0.6, rot: -2 }, upperArmR: { rot: 44 }, lowerArmR: { rot: 30 }, weapon: { rot: 26 } }),
            side: { pelvis: { x: -1.4 }, torso: { rot: -10 }, thighL: { rot: 18 }, thighR: { rot: -14 }, shinR: { rot: -8 }, upperArmR: { rot: 34 }, lowerArmR: { rot: -6 }, weapon: { rot: 36 } },
        },
        effects: { slash: 0.4 },
    }),
}

const GROUNDED_VIEWS: readonly RigView[] = ["front", "back", "side"]
const LEGS = [
    { thigh: "thighL", foot: "footL" },
    { thigh: "thighR", foot: "footR" },
] as const

function ankleY(pose: Pose, view: RigView, foot: string): number {
    return apply(solveSkeleton(MAXIMUS_RIG, pose, view).get(foot)!, { x: 0, y: 0 }).y
}

/**
 * Keeps the soles on the ground line in every view: the legs hang from the pelvis, so a lowered
 * pelvis or a bent stance would push the ankles below their resting height. Each leg that sinks is
 * lifted back from the thigh (twice, since a rotated pelvis turns the thigh offset slightly).
 */
function groundLegs(pose: Pose): Pose {
    let grounded = pose
    for (let pass = 0; pass < 2; pass++) {
        const views: Partial<Record<RigView, BonePoseMap>> = {}
        for (const view of GROUNDED_VIEWS) {
            const map: Record<string, { y: number }> = {}
            for (const { thigh, foot } of LEGS) {
                const drop = ankleY(grounded, view, foot) - ankleY(REST_POSE, view, foot)
                if (drop > 0) map[thigh] = { y: -drop }
            }
            views[view] = map
        }
        grounded = layerPoses(grounded, { views })
    }
    return grounded
}

// Attacks shift the weight with wide stances: the soles stay flat on the ground.
for (const name of Object.keys(poses)) if (name.startsWith("atk")) poses[name] = groundLegs(plantFeet(poses[name]))
for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = walk(index)
// The lateral thrust's soles sit one pixel higher than the stationary casting pivot.
const orderPose = layerPoses(poses.atk1_stab, {
    views: {
        side: {
            thighL: { y: (poses.atk1_stab.views?.side?.thighL?.y ?? 0) + 1 },
            thighR: { y: (poses.atk1_stab.views?.side?.thighR?.y ?? 0) + 1 },
        },
    },
    effects: { thrust: 0, bulwark: 0.32 },
})
for (let index = 0; index < CAST_FRAMES; index++) poses[`cast_${index}`] = index >= 4 ? orderPose :
    index === 3 ? bulwark(index) : layerPoses(bulwark(index), {views:{
        ...frontBack({upperArmR:{rot:38}, lowerArmR:{rot:45},weapon:{rot:22}}),
        side:{upperArmR:{rot:35},lowerArmR:{rot:65},weapon:{rot:40}},
    }})

export const MAXIMUS_POSES: PoseLibrary = poses

/**
 * Loop lengths and impact fractions: the thrust lands halfway, the slash at two thirds. Legião dos Caídos
 * keeps the standard loop.
 */
export const MAXIMUS_CLIPS: readonly ClipDef[] = [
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
            { pose: "atk2_wind" },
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

export const MAXIMUS_SKIN: SkinDef = {
    name: "maximus",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        front: ["f-shadow", ...legs("f"), "f-pelvis", "f-torso", ...swordArm("f"), "f-head", ...shieldArm("f"), "f-bulwark", "f-slash", "f-thrust"],
        // Facing away: the shield and what happens in front of him are behind him on screen.
        back: ["b-shadow", "b-slash", "b-thrust", "b-bulwark", "b-shield", "b-sword", ...legs("b"), "b-pelvis", "b-torso", "b-upperarm-l", "b-forearm-l", "b-hand-l", "b-upperarm-r", "b-forearm-r", "b-hand-r", "b-head"],
        // Sword arm and far leg behind the body; the shield arm in front of everything.
        side: [
            "s-shadow",
            ...swordArm("s"),
            "s-foot-r",
            "s-shin-r",
            "s-thigh-r",
            "s-foot-l",
            "s-shin-l",
            "s-thigh-l",
            "s-pelvis",
            "s-torso",
            "s-head",
            ...shieldArm("s"),
            "s-bulwark",
            "s-slash",
            "s-thrust",
        ],
    },
    outline: { color: "#16151c", alphaThreshold: 150 },
    palette: {
        outline: "#16151c",
        steelLight: "#e4e6ee",
        steel: "#a9acb8",
        steelDark: "#5b5e6b",
        iron: "#3a3c47",
        visor: "#121118",
        ivory: "#e9e3c8",
        wood: "#6e4628",
        leather: "#5c3d22",
        blade: "#c6cbdb",
        bulwark: "#ffe9a8",
    },
    clips: MAXIMUS_CLIPS,
    portrait: { crop: { x: 10, y: 3, size: 44 } },
}
