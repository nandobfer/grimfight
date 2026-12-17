/**
 * Grok skin, rig and clips (GRI-54): the berserker barbarian, replacing the LPC sheet grok.png.
 *
 * Owner decision (17/12/2026, after the first preview): the rig has an identity of its own on two
 * points. Grok fights with two hatchets, one in each hand, instead of the legacy short knife, and
 * wears a barbarian mohawk (shaved sides, a tall spiked crest from brow to nape) instead of the
 * legacy swept lock. The rest keeps grok.png: pale bare skin and a stocky bare torso, blue eyes,
 * baggy brown shorts tied with a dark rope belt, bare feet, the golden hair colour and the pale sweep
 * of the slash. The legacy sheet stays untouched for the reversal.
 *
 * Two weapons: `dualArmedRig` adds a `weaponL` bone on the `L` hand next to the shared `weapon`
 * bone on the `R` hand. It is local to Grok (like Lizwan's ponytail), so the shared humanoid rig and
 * every creature exported with it are unchanged.
 *
 * Movement: a heavy, swaggering walk with the hatchets swinging at his sides; a hooking cut with the
 * right hatchet while the left stays on guard (LPC thrust timing) and a double overhead chop with
 * both hatchets (LPC slash timing). Timing follows the LPC sheet it replaces (`LPC_TIMING_REFERENCE`).
 * The LPC layout has no casting row and Grok never casts (Berserker is passive), so the new casting
 * loop is a fury flex with both hatchets raised and a red glow, for the preview only.
 */
import { armedRig, proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, idlePose, layerPoses, loopPulse, plantFeet, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import { apply, solveSkeleton } from "../../../scripts/creature-rig/skeleton.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigDef, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/**
 * The rig with a weapon in each hand: the shared `weapon` bone on `handR` (`armedRig`) and a
 * `weaponL` bone on `handL`, jointed at its grip (the hand joint) in every view. Local to Grok.
 */
export function dualArmedRig(rig: RigDef): RigDef {
    const armed = armedRig(rig, "handR")
    const withLeftGrip = (view: RigView) => ({ ...armed.joints[view], weaponL: armed.joints[view].handL })
    return {
        ...armed,
        name: `${armed.name}-dual`,
        bones: [...armed.bones, { name: "weaponL", parent: "handL" }],
        joints: { front: withLeftGrip("front"), back: withLeftGrip("back"), side: withLeftGrip("side") },
    }
}

/** Broad shoulders and hips, the big head a little lower; a hatchet in each hand. */
export const GROK_RIG = dualArmedRig(proportionedHumanoidRig("humanoid-grok", { shoulder: 1.5, hip: 0.5, headDrop: 0.5 }))

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-rage`, bone: "fxAura", view, layer: "fx", effect: "rage" },
        { id: `${p}-slash`, bone: "fxHand", view, layer: "fx", effect: "slash" },
        { id: `${p}-chop`, bone: "weapon", view, layer: "fx", effect: "chop" },
        { id: `${p}-foot-l`, bone: "footL", view, layer: "body" },
        { id: `${p}-foot-r`, bone: "footR", view, layer: "body" },
        { id: `${p}-shin-l`, bone: "shinL", view, layer: "body" },
        { id: `${p}-shin-r`, bone: "shinR", view, layer: "body" },
        { id: `${p}-thigh-l`, bone: "thighL", view, layer: "body" },
        { id: `${p}-thigh-r`, bone: "thighR", view, layer: "body" },
        { id: `${p}-pelvis`, bone: "pelvis", view, layer: "body" },
        { id: `${p}-torso`, bone: "torso", view, layer: "body" },
        { id: `${p}-head`, bone: "head", view, layer: "body" },
        { id: `${p}-mohawk`, bone: "head", view, layer: "body" },
        { id: `${p}-upperarm-l`, bone: "upperArmL", view, layer: "body" },
        { id: `${p}-forearm-l`, bone: "lowerArmL", view, layer: "body" },
        { id: `${p}-hand-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-hatchet-l`, bone: "weaponL", view, layer: "body" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-hatchet-r`, bone: "weapon", view, layer: "body" },
    ]
}

const parts: PartDef[] = [...commonParts("front"), ...commonParts("back"), ...commonParts("side")]

const legs = (p: string) => [`${p}-foot-l`, `${p}-foot-r`, `${p}-shin-l`, `${p}-shin-r`, `${p}-thigh-l`, `${p}-thigh-r`]
/** An arm with its hatchet: the handle runs under the fist that grips it. */
const armL = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-hatchet-l`, `${p}-hand-l`]
const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hatchet-r`, `${p}-hand-r`]

// --- Poses -------------------------------------------------------------------------------------

function frontBack(map: BonePoseMap): { front: BonePoseMap; back: BonePoseMap } {
    return { front: map, back: map }
}

/** Both hatchets held low at his sides, the heads turned out; in profile they point forward. */
const guard: Pose = {
    views: {
        ...frontBack({ upperArmL: { rot: 6 }, lowerArmL: { rot: -10 }, weaponL: { rot: 12 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 10 }, weapon: { rot: -12 } }),
        side: { upperArmL: { rot: 8 }, lowerArmL: { rot: 22 }, weaponL: { rot: 40 }, upperArmR: { rot: -8 }, lowerArmR: { rot: 18 }, weapon: { rot: 30 } },
    },
}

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

function walk(index: number): Pose {
    return layerPoses(walkPose(index, WALK_FRAMES, GROK_WALK_STYLE), guard)
}

/** Fury (casting loop, preview only): chest out, both arms flexed with the hatchets up, a red glow pulsing. */
function fury(index: number): Pose {
    const pulse = loopPulse(index, CAST_FRAMES)
    return {
        bones: { torso: { y: -0.6 * pulse }, shadow: { sx: 1.08, sy: 1.08 }, fxAura: { sx: 0.92 + 0.12 * pulse, sy: 0.92 + 0.12 * pulse } },
        views: {
            ...frontBack({
                upperArmL: { rot: 70 + 6 * pulse },
                lowerArmL: { rot: 104 + 8 * pulse },
                weaponL: { rot: -14 },
                upperArmR: { rot: -70 - 6 * pulse },
                lowerArmR: { rot: -104 - 8 * pulse },
                weapon: { rot: 14 },
                head: { y: 0.4 * pulse },
            }),
            side: {
                torso: { rot: 3 },
                head: { rot: -4 },
                // The near hatchet is raised ahead of him, clear of the face.
                upperArmL: { rot: 58 + 4 * pulse },
                lowerArmL: { rot: 62 + 6 * pulse },
                weaponL: { rot: -50 },
                upperArmR: { rot: -18 - 4 * pulse },
                lowerArmR: { rot: 110 },
                weapon: { rot: 10 },
            },
        },
        effects: { rage: 0.45 + 0.55 * pulse },
    }
}

const REST_POSE = idlePose(0, 0, guard.views)

const poses: Record<string, Pose> = {
    idle_0: REST_POSE,
    idle_1: layerPoses(idlePose(0.7, 0, guard.views), { views: { side: { head: { rot: 2 } } } }),

    // First strike: a hooking cut with the right hatchet. The arm cocks back and up with the hatchet
    // raised while the weight sinks, then swings across in front of him; the left hatchet stays on guard.
    atk1_ready: guard,
    atk1_draw: grok({
        bones: { pelvis: { y: 0.4 } },
        views: {
            ...frontBack({ torso: { y: -0.5, rot: 2 }, upperArmR: { rot: -44 }, lowerArmR: { rot: -92 }, weapon: { rot: 12 } }),
            side: { pelvis: { x: 1.4 }, torso: { rot: 7 }, thighL: { rot: 8 }, thighR: { rot: -10 }, upperArmR: { rot: -46 }, lowerArmR: { rot: 82 }, weapon: { rot: -30 } },
        },
    }),
    atk1_coil: grok({
        bones: { pelvis: { y: 0.5 } },
        views: {
            ...frontBack({ torso: { y: -0.8, rot: 3 }, upperArmR: { rot: -54 }, lowerArmR: { rot: -100 }, weapon: { rot: 12 } }),
            side: { pelvis: { x: 1.8 }, torso: { rot: 9 }, thighL: { rot: 14 }, shinL: { rot: -6 }, thighR: { rot: -12 }, shinR: { rot: -6 }, upperArmR: { rot: -56 }, lowerArmR: { rot: 92 }, weapon: { rot: -30 } },
        },
    }),
    atk1_hook: grok({
        bones: { pelvis: { y: 0.5 } },
        views: {
            front: { torso: { y: 1, rot: -3 }, upperArmR: { rot: 46 }, lowerArmR: { rot: -24 }, weapon: { rot: -60 } },
            // Seen from behind the hook swings out past the right shoulder, the hatchet head clear of
            // the head, and its spark is drawn over him.
            back: { torso: { y: -1, rot: 3 }, upperArmR: { rot: -104 }, lowerArmR: { rot: -34 }, weapon: { rot: 24 } },
            side: {
                pelvis: { x: -1.4 },
                torso: { rot: -10 },
                thighL: { rot: 22 },
                shinL: { rot: -4 },
                thighR: { rot: -20 },
                shinR: { rot: -12 },
                upperArmR: { rot: 86 },
                lowerArmR: { rot: -24 },
                weapon: { rot: 40 },
            },
        },
        effects: { chop: 1 },
    }),
    atk1_follow: grok({
        bones: { pelvis: { y: 0.4 } },
        views: {
            front: { torso: { y: 0.6, rot: -2 }, upperArmR: { rot: 38 }, lowerArmR: { rot: -16 }, weapon: { rot: -40 } },
            back: { torso: { y: -0.6, rot: 2 }, upperArmR: { rot: -124 }, lowerArmR: { rot: -24 }, weapon: { rot: 16 } },
            side: { pelvis: { x: -1.2 }, torso: { rot: -8 }, thighL: { rot: 18 }, thighR: { rot: -16 }, shinR: { rot: -8 }, upperArmR: { rot: 66 }, lowerArmR: { rot: -18 }, weapon: { rot: 30 } },
        },
        effects: { chop: 0.4 },
    }),
    atk1_recover: grok({
        views: {
            ...frontBack({ upperArmR: { rot: 8 } }),
            side: { pelvis: { x: -0.5 }, torso: { rot: -3 }, thighL: { rot: 8 }, thighR: { rot: -8 }, upperArmR: { rot: 20 } },
        },
    }),

    // Second strike: both hatchets rise over his head, then chop down together in front of him in the
    // pale sweep of the legacy slash.
    atk2_ready: guard,
    atk2_raise: grok({
        bones: { pelvis: { y: 0.4 } },
        views: {
            ...frontBack({ torso: { y: -0.6 }, upperArmL: { rot: 144 }, lowerArmL: { rot: 30 }, weaponL: { rot: -30 }, upperArmR: { rot: -144 }, lowerArmR: { rot: -30 }, weapon: { rot: 30 } }),
            side: { pelvis: { x: 1.2 }, torso: { rot: 7 }, thighL: { rot: 6 }, thighR: { rot: -8 }, upperArmL: { rot: 150 }, lowerArmL: { rot: 10 }, weaponL: { rot: -40 }, upperArmR: { rot: 158 }, lowerArmR: { rot: 10 }, weapon: { rot: -30 } },
        },
    }),
    atk2_wind: grok({
        bones: { pelvis: { y: 0.5 } },
        views: {
            ...frontBack({ torso: { y: -0.8 }, upperArmL: { rot: 158 }, lowerArmL: { rot: 36 }, weaponL: { rot: -36 }, upperArmR: { rot: -158 }, lowerArmR: { rot: -36 }, weapon: { rot: 36 } }),
            side: { pelvis: { x: 1.6 }, torso: { rot: 9 }, thighL: { rot: 10 }, shinL: { rot: -4 }, thighR: { rot: -10 }, upperArmL: { rot: 162 }, lowerArmL: { rot: 14 }, weaponL: { rot: -44 }, upperArmR: { rot: 170 }, lowerArmR: { rot: 14 }, weapon: { rot: -34 } },
        },
    }),
    atk2_slash: grok({
        bones: { pelvis: { y: 0.5 } },
        views: {
            front: { torso: { y: 1 }, upperArmL: { rot: -40 }, lowerArmL: { rot: -20 }, weaponL: { rot: 40 }, upperArmR: { rot: 40 }, lowerArmR: { rot: 20 }, weapon: { rot: -40 } },
            // Seen from behind the chop lands away from the camera: both arms swing out past the
            // shoulders with the hatchets up beside the head, and the sweep is drawn over him.
            back: { torso: { y: -1 }, upperArmL: { rot: 116 }, lowerArmL: { rot: 24 }, weaponL: { rot: -20 }, upperArmR: { rot: -116 }, lowerArmR: { rot: -24 }, weapon: { rot: 20 } },
            side: {
                pelvis: { x: -1.8 },
                torso: { rot: -13 },
                thighL: { rot: 22 },
                shinL: { rot: -6 },
                thighR: { rot: -18 },
                shinR: { rot: -10 },
                upperArmL: { rot: 62 },
                lowerArmL: { rot: -6 },
                weaponL: { rot: 0 },
                upperArmR: { rot: 74 },
                lowerArmR: { rot: -6 },
                weapon: { rot: -10 },
            },
        },
        effects: { slash: 1 },
    }),
    atk2_follow: grok({
        bones: { pelvis: { y: 0.4 } },
        views: {
            front: { torso: { y: 0.6 }, upperArmL: { rot: -30 }, lowerArmL: { rot: -14 }, weaponL: { rot: 30 }, upperArmR: { rot: 30 }, lowerArmR: { rot: 14 }, weapon: { rot: -30 } },
            back: { torso: { y: -0.6 }, upperArmL: { rot: 96 }, lowerArmL: { rot: 18 }, weaponL: { rot: -10 }, upperArmR: { rot: -96 }, lowerArmR: { rot: -18 }, weapon: { rot: 10 } },
            side: { pelvis: { x: -1.4 }, torso: { rot: -10 }, thighL: { rot: 18 }, thighR: { rot: -14 }, shinR: { rot: -8 }, upperArmL: { rot: 42 }, lowerArmL: { rot: -6 }, weaponL: { rot: -10 }, upperArmR: { rot: 50 }, lowerArmR: { rot: -6 }, weapon: { rot: -14 } },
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
// The walk bobs the pelvis down on each contact and swings the legs: the soles stay flat and are
// lifted back to the ground line, so no heel or toe dips under it.
for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = groundLegs(plantFeet(walk(index)))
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
            { pose: "atk1_hook", hold: 2, impact: true },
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
        front: ["f-shadow", "f-rage", ...legs("f"), "f-pelvis", "f-torso", ...armL("f"), ...armR("f"), "f-head", "f-mohawk", "f-slash", "f-chop"],
        // Facing away: what happens in front of him is behind him on screen, so the hatchets go
        // behind the body. Both strikes land beside his head, so the arc and the spark are drawn over him.
        back: [
            "b-shadow",
            "b-rage",
            "b-hatchet-l",
            "b-hatchet-r",
            ...legs("b"),
            "b-pelvis",
            "b-torso",
            "b-upperarm-l",
            "b-forearm-l",
            "b-hand-l",
            "b-upperarm-r",
            "b-forearm-r",
            "b-hand-r",
            "b-head",
            "b-mohawk",
            "b-slash",
            "b-chop",
        ],
        // The far arm (R) and far leg behind the body; the near arm (L) and its hatchet in front.
        side: [
            "s-shadow",
            "s-rage",
            ...armR("s"),
            "s-foot-r",
            "s-shin-r",
            "s-thigh-r",
            "s-foot-l",
            "s-shin-l",
            "s-thigh-l",
            "s-pelvis",
            "s-torso",
            "s-head",
            "s-mohawk",
            ...armL("s"),
            "s-slash",
            "s-chop",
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
        wood: "#8a5a32",
        steel: "#c4c8d4",
        rage: "#ff3b22",
    },
    clips: GROK_CLIPS,
    // The mohawk raises the top of the head and the hatchets hang beside the hands: a crop that keeps the crest whole and the corners clear.
    portrait: { crop: { x: 15, y: 5, size: 34 } },
}
