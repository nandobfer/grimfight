/**
 * Grok skin, rig and clips (GRI-54): the berserker barbarian, replacing the LPC sheet grok.png.
 * Keeps its identity: pale bare skin and a stocky bare torso, a big shaved head with a golden lock
 * swept over one side, blue eyes, baggy brown shorts tied with a dark rope belt, bare feet and a
 * short steel knife, with the pale sweep of the legacy slash.
 *
 * The knife is a `weapon` bone in the `R` hand: screen-right in the front and back views, as in the
 * down rows of the legacy sheet. In profile that is the far hand, so the knife arm is drawn over the
 * body (the left rows of grok.png hold the knife in front of him) and the empty arm stays behind.
 *
 * Movement: a heavy, swaggering walk with wide arm swing; a knife jab driven by the whole body
 * (LPC thrust row) and an overhead chop that cuts down across the body (LPC slash row). Timing
 * follows the LPC sheet it replaces (`LPC_TIMING_REFERENCE`). The LPC layout has no casting row and
 * Grok never casts (Berserker is passive), so the new casting loop is a fury flex with a red glow,
 * on the standard loop, for the preview only.
 */
import { armedRig, proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, idlePose, layerPoses, loopPulse, plantFeet, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import { apply, solveSkeleton } from "../../../scripts/creature-rig/skeleton.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/** Broad shoulders and hips, the big head a little lower; the knife is held in the `R` hand. */
export const GROK_RIG = armedRig(proportionedHumanoidRig("humanoid-grok", { shoulder: 1.5, hip: 0.5, headDrop: 0.5 }), "handR")

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-rage`, bone: "fxAura", view, layer: "fx", effect: "rage" },
        { id: `${p}-slash`, bone: "fxHand", view, layer: "fx", effect: "slash" },
        { id: `${p}-thrust`, bone: "weapon", view, layer: "fx", effect: "thrust" },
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
        { id: `${p}-knife`, bone: "weapon", view, layer: "body" },
    ]
}

const parts: PartDef[] = [...commonParts("front"), ...commonParts("back"), ...commonParts("side")]

const legs = (p: string) => [`${p}-foot-l`, `${p}-foot-r`, `${p}-shin-l`, `${p}-shin-r`, `${p}-thigh-l`, `${p}-thigh-r`]
const freeArm = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-hand-l`]
const knifeArm = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-knife`, `${p}-hand-r`]

// --- Poses -------------------------------------------------------------------------------------

function frontBack(map: BonePoseMap): { front: BonePoseMap; back: BonePoseMap } {
    return { front: map, back: map }
}

/** Empty hand hanging in a loose fist, slightly away from the bulky torso. */
const fistLoose: Pose = {
    views: {
        ...frontBack({ upperArmL: { rot: 6 }, lowerArmL: { rot: -10 } }),
        side: { upperArmL: { rot: -6 }, lowerArmL: { rot: 10 } },
    },
}

/** Knife held low at his side; in profile it points forward, as in the left rows of the sheet. */
const knifeLow: Pose = {
    views: {
        ...frontBack({ upperArmR: { rot: -6 }, lowerArmR: { rot: 12 }, weapon: { rot: -30 } }),
        side: { upperArmR: { rot: 12 }, lowerArmR: { rot: 34 }, weapon: { rot: 58 } },
    },
}

const guard = layerPoses(fistLoose, knifeLow)

function grok(...layers: Pose[]): Pose {
    return layerPoses(guard, ...layers)
}

/** Heavy, swaggering walk: long stride, deep bounce, the arms swinging wide. */
export const GROK_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 24,
    knee: 24,
    bob: 1.4,
    lean: -3,
    armSwing: 14,
    frontArmSwing: 5,
    pelvisSway: 3,
    lift: 1.4,
    glow: 0,
}

/** The generic walk bends the forearms from rest: keep the knife low and forward while walking. */
const walkKnife: Pose = {
    views: {
        ...frontBack({ lowerArmR: { rot: -4 } }),
        side: { lowerArmR: { rot: 6 }, weapon: { rot: 6 } },
    },
}

function walk(index: number): Pose {
    return layerPoses(walkPose(index, WALK_FRAMES, GROK_WALK_STYLE), knifeLow, walkKnife)
}

/** Fury (casting loop, preview only): chest out, both arms flexed, a red glow pulsing around him. */
function fury(index: number): Pose {
    const pulse = loopPulse(index, CAST_FRAMES)
    return {
        bones: { torso: { y: -0.6 * pulse }, shadow: { sx: 1.08, sy: 1.08 }, fxAura: { sx: 0.92 + 0.12 * pulse, sy: 0.92 + 0.12 * pulse } },
        views: {
            ...frontBack({
                upperArmL: { rot: 70 + 6 * pulse },
                lowerArmL: { rot: 104 + 8 * pulse },
                upperArmR: { rot: -70 - 6 * pulse },
                lowerArmR: { rot: -104 - 8 * pulse },
                weapon: { rot: 0 },
                head: { y: 0.4 * pulse },
            }),
            side: {
                torso: { rot: 3 },
                head: { rot: -4 },
                upperArmL: { rot: -24 - 4 * pulse },
                lowerArmL: { rot: 104 },
                upperArmR: { rot: 22 + 4 * pulse },
                lowerArmR: { rot: 104 + 6 * pulse },
                weapon: { rot: 54 },
            },
        },
        effects: { rage: 0.45 + 0.55 * pulse },
    }
}

const REST_POSE = idlePose(0, 0, guard.views)

const poses: Record<string, Pose> = {
    idle_0: REST_POSE,
    idle_1: layerPoses(idlePose(0.7, 0, guard.views), { views: { side: { head: { rot: 2 } } } }),

    // First strike: a jab. The knife is drawn back to the hip while the weight sinks, then the whole
    // body drives forward and the blade punches out.
    atk1_ready: guard,
    atk1_draw: grok({
        bones: { pelvis: { y: 0.4 } },
        views: {
            ...frontBack({ torso: { y: -0.5 }, upperArmR: { rot: -30 }, lowerArmR: { rot: -84 }, weapon: { rot: 4 } }),
            side: { pelvis: { x: 1.4 }, torso: { rot: 7 }, thighL: { rot: 8 }, thighR: { rot: -10 }, upperArmR: { rot: -34 }, lowerArmR: { rot: 70 }, weapon: { rot: -50 } },
        },
    }),
    atk1_coil: grok({
        bones: { pelvis: { y: 0.5 } },
        views: {
            ...frontBack({ torso: { y: -0.8 }, upperArmR: { rot: -36 }, lowerArmR: { rot: -92 }, weapon: { rot: 6 } }),
            side: { pelvis: { x: 1.8 }, torso: { rot: 9 }, thighL: { rot: 14 }, shinL: { rot: -6 }, thighR: { rot: -12 }, shinR: { rot: -6 }, upperArmR: { rot: -42 }, lowerArmR: { rot: 78 }, weapon: { rot: -50 } },
        },
    }),
    atk1_stab: grok({
        bones: { pelvis: { y: 0.5 } },
        views: {
            front: { torso: { y: 1 }, upperArmR: { rot: 34 }, lowerArmR: { rot: -8 }, weapon: { rot: 4, sy: 0.75 } },
            back: { torso: { y: -1 }, upperArmR: { rot: 156 }, lowerArmR: { rot: -18 }, weapon: { rot: 54, sy: 0.75 } },
            side: {
                pelvis: { x: -1.4 },
                torso: { rot: -10 },
                thighL: { rot: 22 },
                shinL: { rot: -4 },
                thighR: { rot: -20 },
                shinR: { rot: -12 },
                upperArmR: { rot: 62 },
                lowerArmR: { rot: -34 },
                weapon: { rot: -40 },
            },
        },
        effects: { thrust: 1 },
    }),
    atk1_follow: grok({
        bones: { pelvis: { y: 0.4 } },
        views: {
            front: { torso: { y: 0.6 }, upperArmR: { rot: 26 }, lowerArmR: { rot: -6 }, weapon: { rot: 10, sy: 0.85 } },
            back: { torso: { y: -0.6 }, upperArmR: { rot: 140 }, lowerArmR: { rot: -14 }, weapon: { rot: 50, sy: 0.85 } },
            side: { pelvis: { x: -1.2 }, torso: { rot: -8 }, thighL: { rot: 18 }, thighR: { rot: -16 }, shinR: { rot: -8 }, upperArmR: { rot: 46 }, lowerArmR: { rot: -30 }, weapon: { rot: -30 } },
        },
        effects: { thrust: 0.4 },
    }),
    atk1_recover: grok({
        views: {
            ...frontBack({ upperArmR: { rot: 6 } }),
            side: { pelvis: { x: -0.5 }, torso: { rot: -3 }, thighL: { rot: 8 }, thighR: { rot: -8 }, upperArmR: { rot: 12 }, weapon: { rot: -20 } },
        },
    }),

    // Second strike: the knife rises over the shoulder, then chops down across the body in the pale
    // sweep of the legacy slash, the free fist pulled back for balance.
    atk2_ready: guard,
    atk2_raise: grok({
        bones: { pelvis: { y: 0.4 } },
        views: {
            ...frontBack({ torso: { y: -0.6, rot: 2 }, upperArmR: { rot: -146 }, lowerArmR: { rot: -40 }, weapon: { rot: 58 }, upperArmL: { rot: 10 } }),
            side: { pelvis: { x: 1.2 }, torso: { rot: 7 }, thighL: { rot: 6 }, thighR: { rot: -8 }, upperArmR: { rot: 150 }, lowerArmR: { rot: 6 }, weapon: { rot: -40 } },
        },
    }),
    atk2_wind: grok({
        bones: { pelvis: { y: 0.5 } },
        views: {
            ...frontBack({ torso: { y: -0.8, rot: 3 }, upperArmR: { rot: -160 }, lowerArmR: { rot: -44 }, weapon: { rot: 62 }, upperArmL: { rot: 14 } }),
            side: { pelvis: { x: 1.6 }, torso: { rot: 9 }, thighL: { rot: 10 }, shinL: { rot: -4 }, thighR: { rot: -10 }, upperArmR: { rot: 166 }, lowerArmR: { rot: 10 }, weapon: { rot: -44 } },
        },
    }),
    atk2_slash: grok({
        bones: { pelvis: { y: 0.5 } },
        views: {
            front: { torso: { y: 1, rot: -3 }, upperArmR: { rot: 34 }, lowerArmR: { rot: 30 }, weapon: { rot: 20 } },
            // Seen from behind the chop lands away from the camera: the arm swings out past the
            // shoulder, the knife up beside the head, as in the up row of grok.png.
            back: { torso: { y: -1, rot: 3 }, upperArmR: { rot: -112 }, lowerArmR: { rot: -26 }, weapon: { rot: -10 } },
            side: {
                pelvis: { x: -1.8 },
                torso: { rot: -13 },
                thighL: { rot: 22 },
                shinL: { rot: -6 },
                thighR: { rot: -18 },
                shinR: { rot: -10 },
                upperArmR: { rot: 56 },
                lowerArmR: { rot: -4 },
                weapon: { rot: -76 },
            },
        },
        effects: { slash: 1 },
    }),
    atk2_follow: grok({
        bones: { pelvis: { y: 0.4 } },
        views: {
            front: { torso: { y: 0.6, rot: -2 }, upperArmR: { rot: 44 }, lowerArmR: { rot: 30 }, weapon: { rot: 26 } },
            back: { torso: { y: -0.6, rot: 2 }, upperArmR: { rot: -92 }, lowerArmR: { rot: -18 }, weapon: { rot: -16 } },
            side: { pelvis: { x: -1.4 }, torso: { rot: -10 }, thighL: { rot: 18 }, thighR: { rot: -14 }, shinR: { rot: -8 }, upperArmR: { rot: 30 }, lowerArmR: { rot: -6 }, weapon: { rot: -88 } },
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
    return apply(solveSkeleton(GROK_RIG, pose, view).get(foot)!, { x: 0, y: 0 }).y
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
for (let index = 0; index < CAST_FRAMES; index++) poses[`cast_${index}`] = fury(index)

export const GROK_POSES: PoseLibrary = poses

/**
 * Loop lengths and impact moments of grok.png (LPC): the thrust row (8 frames) and the slash row
 * (6 frames) both land on their fifth frame, and so do the rig strikes, tick for tick. LPC sheets
 * have no casting row, so the fury loop keeps the standard loop.
 */
export const GROK_CLIPS: readonly ClipDef[] = [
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

export const GROK_SKIN: SkinDef = {
    name: "grok",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        front: ["f-shadow", "f-rage", ...legs("f"), "f-pelvis", "f-torso", ...freeArm("f"), ...knifeArm("f"), "f-head", "f-slash", "f-thrust"],
        // Facing away: what happens in front of him is behind him on screen.
        // The overhead chop sweeps beside his head, so its arc is drawn over him.
        back: ["b-shadow", "b-rage", "b-thrust", "b-knife", ...legs("b"), "b-pelvis", "b-torso", "b-upperarm-l", "b-forearm-l", "b-hand-l", "b-upperarm-r", "b-forearm-r", "b-hand-r", "b-head", "b-slash"],
        // Empty arm and far leg behind the body; the knife arm in front of everything.
        side: [
            "s-shadow",
            "s-rage",
            ...freeArm("s"),
            "s-foot-r",
            "s-shin-r",
            "s-thigh-r",
            "s-foot-l",
            "s-shin-l",
            "s-thigh-l",
            "s-pelvis",
            "s-torso",
            "s-head",
            ...knifeArm("s"),
            "s-slash",
            "s-thrust",
        ],
    },
    outline: { color: "#271920", alphaThreshold: 150 },
    palette: {
        outline: "#271920",
        skinLight: "#f9d5ba",
        skin: "#e4a47c",
        skinDark: "#cc8665",
        hairLight: "#ffe67d",
        hair: "#fccf56",
        hairDark: "#e09e2b",
        shorts: "#75502d",
        shortsDark: "#4b2b13",
        rope: "#331313",
        eyes: "#57cee4",
        blade: "#c4c8d4",
        rage: "#ff3b22",
    },
    clips: GROK_CLIPS,
    // The broad bare shoulders and the knife reach the bottom corners of the default crop.
    portrait: { crop: { x: 13, y: 9, size: 38 } },
}
