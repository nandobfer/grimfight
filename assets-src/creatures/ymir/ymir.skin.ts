/**
 * Ymir skin, rig and clips (GRI-64): the first character migrated from a legacy LPC sheet. Keeps the
 * identity of ymir.png: a frost werewolf with icy blue-white fur and slate shading, a spiky mane
 * flaring around the face, pointed ears, amber eyes, a dark muzzle, a muscular bare chest, black
 * trousers, big clawed fists and clawed bare feet. No weapon: he fights with his fists.
 *
 * Movement: a heavy brawler. Broad shoulders and long, heavy arms held out from the body; a planted
 * stomp with a firm lean; a cocked hook that lands with an ice burst; an overhead claw rake; and a
 * channel that spreads his arms inside a ring of frost (Freezing Nova). Timing follows the LPC sheet
 * it replaces (`LPC_TIMING_REFERENCE`), like the zombie and the skeleton.
 */
import { proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, frontArms, layerPoses, loopPulse, plantFeet, sideArms, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

export const YMIR_RIG = proportionedHumanoidRig("humanoid-ymir", {
    shoulder: 2.5,
    shoulderDrop: 0.5,
    hip: 1,
    headDrop: 1,
    headForward: -1,
    arm: 1.5,
})

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-frost`, bone: "fxAura", view, layer: "fx", effect: "frost" },
        { id: `${p}-glow-l`, bone: "handL", view, layer: "fx", effect: "glow" },
        { id: `${p}-glow-r`, bone: "handR", view, layer: "fx", effect: "glow" },
        { id: `${p}-burst`, bone: "fxHand", view, layer: "fx", effect: "burst" },
        { id: `${p}-slash`, bone: "fxHand", view, layer: "fx", effect: "slash" },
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
    ]
}

const parts: PartDef[] = [...commonParts("front"), ...commonParts("back"), ...commonParts("side")]

const legs = (p: string) => [`${p}-foot-l`, `${p}-foot-r`, `${p}-shin-l`, `${p}-shin-r`, `${p}-thigh-l`, `${p}-thigh-r`]
const armL = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-hand-l`]
const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hand-r`]

// --- Poses -------------------------------------------------------------------------------------

function frontBack(map: BonePoseMap): { front: BonePoseMap; back: BonePoseMap } {
    return { front: map, back: map }
}

/** Brawler stance shared by every pose: a forward lean in profile and the head held level. */
const posture: Pose = {
    views: {
        side: { torso: { rot: -5 }, head: { rot: 3 } },
    },
}

/** Heavy arms hanging away from the body (front) and slightly forward (profile). */
const heavyArms: Pose = {
    views: {
        ...frontBack(frontArms(7, -8)),
        side: sideArms(8, -2, 8, 6),
    },
}

/** Fists up in front of the chest. */
const guardArms: Pose = {
    views: {
        ...frontBack(frontArms(14, -88)),
        side: sideArms(30, 18, 80, 70),
    },
}

function ymir(...layers: Pose[]): Pose {
    return layerPoses(posture, ...layers)
}

/** Slow, deep breath: the chest rises and the shoulders roll out. */
function idle(breath: number): Pose {
    return ymir(heavyArms, {
        bones: { torso: { y: -0.7 * breath } },
        views: {
            ...frontBack({ head: { y: -0.3 * breath }, ...frontArms(2 * breath, 0) }),
            side: { torso: { rot: 1.5 * breath }, upperArmL: { rot: 2 * breath }, upperArmR: { rot: 2 * breath } },
        },
    })
}

/** Heavy stomp: wide stride, firm lean, strong bounce, arms swinging away from the body. */
export const YMIR_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 22,
    knee: 20,
    bob: 1.4,
    lean: -3,
    armSwing: 14,
    frontArmSwing: 5,
    pelvisSway: 3,
    lift: 1.4,
    glow: 0,
}

/** One phase of the stomp: the soles land flat, so the claws never dig below the ground line. */
function walk(index: number): Pose {
    return plantFeet(
        ymir(walkPose(index, WALK_FRAMES, YMIR_WALK_STYLE), {
            views: frontBack(frontArms(4, 0)),
        })
    )
}

/** Freezing Nova channel: arms spread wide, chest up, a ring of frost turning and swelling around him. */
function nova(index: number): Pose {
    const pulse = loopPulse(index, CAST_FRAMES)
    return ymir({
        bones: {
            torso: { y: -0.6 * pulse },
            fxAura: { rot: (360 / CAST_FRAMES) * index, sx: 0.86 + 0.14 * pulse, sy: 0.86 + 0.14 * pulse },
            shadow: { sx: 1.12, sy: 1.1 },
        },
        views: {
            ...frontBack({ ...frontArms(84 + 8 * pulse, 30), head: { y: -0.4 * pulse } }),
            side: { torso: { rot: 5 }, head: { rot: 2 }, ...sideArms(66 + 8 * pulse, 56 + 8 * pulse, -10, -8) },
        },
        effects: { frost: 0.45 + 0.55 * pulse, glow: 0.6 + 0.4 * pulse },
    })
}

const poses: Record<string, Pose> = {
    idle_0: idle(0),
    idle_1: idle(1),

    // Portrait only: the idle stance with the heavy arms hanging closer to the body, so the round
    // avatar (which cuts the corners) frames the mane, the shoulders and both fists.
    portrait: ymir({ views: frontBack(frontArms(-3, 3)) }),

    // First strike (LPC thrust row): the fist cocks back, the weight shifts, then a straight hook
    // lands with an ice burst and the arm stays out on the follow-through.
    atk1_ready: ymir(guardArms),
    atk1_cock: ymir({
        bones: { pelvis: { y: 0.4 } },
        views: {
            ...frontBack({ torso: { y: -0.8 }, head: { rot: 4 }, upperArmL: { rot: 70 }, lowerArmL: { rot: 60 }, upperArmR: { rot: -14 }, lowerArmR: { rot: 88 } }),
            side: { pelvis: { x: 1.2 }, torso: { rot: 6 }, head: { rot: 4 }, thighL: { rot: 6 }, thighR: { rot: -8 }, ...sideArms(-50, 30, 70, 80) },
        },
    }),
    atk1_lunge: ymir({
        bones: { pelvis: { y: 0.5 } },
        views: {
            ...frontBack({ torso: { y: 0.4 }, upperArmL: { rot: 30 }, lowerArmL: { rot: -20 }, upperArmR: { rot: -14 }, lowerArmR: { rot: 88 } }),
            side: { pelvis: { x: -1 }, torso: { rot: -8 }, thighL: { rot: 14 }, thighR: { rot: -12 }, ...sideArms(50, 24, 30, 80) },
        },
    }),
    atk1_hook: ymir({
        bones: { pelvis: { y: 0.6 } },
        views: {
            ...frontBack({ torso: { y: 1 }, head: { rot: -3 }, upperArmL: { rot: -10 }, lowerArmL: { rot: -60 }, upperArmR: { rot: -20 }, lowerArmR: { rot: 60 } }),
            side: { pelvis: { x: -2.2 }, torso: { rot: -14 }, head: { rot: -4 }, thighL: { rot: 22 }, shinL: { rot: -6 }, thighR: { rot: -18 }, shinR: { rot: -8 }, ...sideArms(88, -20, 2, 60) },
        },
        effects: { burst: 1 },
    }),
    atk1_follow: ymir({
        bones: { pelvis: { y: 0.5 } },
        views: {
            ...frontBack({ torso: { y: 0.8 }, upperArmL: { rot: -4 }, lowerArmL: { rot: -50 }, upperArmR: { rot: -18 }, lowerArmR: { rot: 70 } }),
            side: { pelvis: { x: -1.8 }, torso: { rot: -12 }, thighL: { rot: 18 }, thighR: { rot: -14 }, ...sideArms(70, -10, 10, 60) },
        },
        effects: { burst: 0.4 },
    }),
    atk1_recover: ymir(guardArms, {
        views: {
            ...frontBack({ torso: { y: 0.3 } }),
            side: { pelvis: { x: -0.6 }, torso: { rot: -4 }, thighL: { rot: 8 }, thighR: { rot: -8 } },
        },
    }),

    // Second strike (LPC slash row): both claws rise over the mane, then rake down and forward.
    atk2_ready: ymir(guardArms),
    atk2_raise: ymir({
        bones: { pelvis: { y: 0.4 } },
        views: {
            ...frontBack({ torso: { y: -1 }, head: { rot: 0 }, ...frontArms(150, 20) }),
            side: { pelvis: { x: 1 }, torso: { rot: 6 }, head: { rot: 6 }, thighL: { rot: 4 }, thighR: { rot: -6 }, ...sideArms(200, 190, 20, 20) },
        },
    }),
    atk2_lunge: ymir({
        bones: { pelvis: { y: 0.5 } },
        views: {
            ...frontBack({ torso: { y: 0.2 }, ...frontArms(100, 10) }),
            side: { pelvis: { x: -0.8 }, torso: { rot: -6 }, thighL: { rot: 14 }, thighR: { rot: -12 }, ...sideArms(120, 110, 0, 0) },
        },
    }),
    atk2_rake: ymir({
        bones: { pelvis: { y: 0.6 } },
        views: {
            ...frontBack({ torso: { y: 1.6 }, head: { rot: 0 }, ...frontArms(-24, -40) }),
            side: { pelvis: { x: -2.2 }, torso: { rot: -16 }, head: { rot: -6 }, thighL: { rot: 22 }, shinL: { rot: -6 }, thighR: { rot: -18 }, shinR: { rot: -8 }, ...sideArms(40, 30, -10, -8) },
        },
        effects: { slash: 1 },
    }),
    atk2_recover: ymir(guardArms, {
        views: {
            ...frontBack({ torso: { y: 0.6 } }),
            side: { pelvis: { x: -0.8 }, torso: { rot: -6 }, thighL: { rot: 8 }, thighR: { rot: -8 } },
        },
        effects: { slash: 0.3 },
    }),
}

// Attacks lunge with wide stances: the soles stay flat on the ground.
for (const name of Object.keys(poses)) if (name.startsWith("atk")) poses[name] = plantFeet(poses[name])
for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = walk(index)
for (let index = 0; index < CAST_FRAMES; index++) poses[`cast_${index}`] = nova(index)

export const YMIR_POSES: PoseLibrary = poses

/**
 * Loop lengths and impact fractions of ymir.png (LPC): the first attack lands on frame 5 of 8, the
 * second on frame 5 of 6. LPC sheets have no casting row, so the channel keeps the standard loop.
 */
export const YMIR_CLIPS: readonly ClipDef[] = [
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
            { pose: "atk1_cock", hold: 2 },
            { pose: "atk1_lunge" },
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
            { pose: "atk2_lunge" },
            { pose: "atk2_rake", impact: true },
            { pose: "atk2_recover" },
        ],
    },
    {
        action: "casting",
        frameRate: 8,
        frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast_${index}` })),
    },
]

export const YMIR_SKIN: SkinDef = {
    name: "ymir",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        front: ["f-shadow", "f-frost", ...legs("f"), "f-pelvis", "f-torso", "f-head", ...armL("f"), ...armR("f"), "f-glow-l", "f-glow-r", "f-burst", "f-slash"],
        // Facing away: the strikes land in front of him, so behind him on screen.
        back: ["b-shadow", "b-burst", "b-slash", "b-frost", ...legs("b"), "b-pelvis", "b-torso", ...armL("b"), ...armR("b"), "b-glow-l", "b-glow-r", "b-head"],
        side: [
            "s-shadow",
            "s-frost",
            ...armR("s"),
            "s-glow-r",
            "s-foot-r",
            "s-shin-r",
            "s-thigh-r",
            "s-foot-l",
            "s-shin-l",
            "s-thigh-l",
            "s-pelvis",
            "s-torso",
            "s-head",
            ...armL("s"),
            "s-glow-l",
            "s-burst",
            "s-slash",
        ],
    },
    outline: { color: "#16171b", alphaThreshold: 150 },
    palette: {
        outline: "#16171b",
        furLight: "#e4f6f4",
        fur: "#c8e8e8",
        furMid: "#a9c9ca",
        furDark: "#748da4",
        furDeep: "#586b90",
        shade: "#46425d",
        pants: "#2a3034",
        pantsLight: "#4a5057",
        eye: "#ffbf17",
        fang: "#f8f3eb",
        frost: "#9be3ff",
    },
    clips: YMIR_CLIPS,
    // The default crop (head to chest) cuts through the wide shoulders and paints the bottom corners:
    // a wider square takes the whole mane, both shoulders and the fists, with the corners left empty.
    portrait: { pose: "portrait", crop: { x: 13, y: 8, size: 38 } },
}
