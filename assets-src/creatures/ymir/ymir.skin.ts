/**
 * Ymir skin, rig and clips (GRI-64): the first character migrated from a legacy LPC sheet. Ymir is
 * the primordial frost giant (diverging on purpose from the werewolf of ymir.png, at the user's
 * request): a hunched giant filling the frame, pale glacier-blue skin with deep-blue shading and ice
 * cracks, ice crystals growing from his shoulders and down his spine, a small head under a crown of
 * icicles, cyan glowing eyes, a long frost-white beard and hair, a dark fur loincloth with an ice
 * buckle, ice bracers, short thick legs and enormous fists. No weapon: he fights with his fists.
 *
 * Movement: a giant's heavy stride; a straight punch that shatters ice on the fist; a double-fist
 * hammer raised over the crown and slammed down, raising ice spikes from the ground; and a channel
 * that spreads his arms inside a ring of frost (Freezing Nova). Timing follows the LPC sheet it
 * replaces (`LPC_TIMING_REFERENCE`), like the zombie and the skeleton.
 */
import { proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, frontArms, layerPoses, loopPulse, plantFeet, sideArms, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/** Giant build: very wide, dropped shoulders, a small head sunk between them and jutting forward, long heavy arms, a wide stance. */
export const YMIR_RIG = proportionedHumanoidRig("humanoid-ymir", {
    shoulder: 4,
    shoulderDrop: 1,
    hip: 2,
    headDrop: 3,
    headForward: -2,
    arm: 3,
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
        // Ice spikes rise from the ground: bound to the root, so the hunched slam never sinks them below the feet line.
        { id: `${p}-slash`, bone: "root", view, layer: "fx", effect: "slash" },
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

/** Giant's stance shared by every pose: hunched forward in profile, the head lifted to look ahead. */
const posture: Pose = {
    views: {
        side: { torso: { rot: -7 }, head: { rot: 5 } },
    },
}

/** Heavy arms hanging away from the body (front) and slightly forward (profile). */
const heavyArms: Pose = {
    views: {
        ...frontBack(frontArms(5, -6)),
        side: sideArms(8, -2, 8, 6),
    },
}

/** Fists up in front of the chest. */
const guardArms: Pose = {
    views: {
        ...frontBack(frontArms(12, -84)),
        side: sideArms(30, 18, 80, 70),
    },
}

function ymir(...layers: Pose[]): Pose {
    return layerPoses(posture, ...layers)
}

/** Slow, heavy breath: the chest and the shoulder crystals rise, the arms swell out a little. */
function idle(breath: number): Pose {
    return ymir(heavyArms, {
        bones: { torso: { y: -0.8 * breath } },
        views: {
            ...frontBack({ head: { y: -0.3 * breath }, ...frontArms(2 * breath, 0) }),
            side: { torso: { rot: 1.5 * breath }, upperArmL: { rot: 2 * breath }, upperArmR: { rot: 2 * breath } },
        },
    })
}

/** Giant's stride: a shorter, heavier step with a strong bounce, a forward lean and little arm swing. */
export const YMIR_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 18,
    knee: 16,
    bob: 1.6,
    lean: -4,
    armSwing: 10,
    frontArmSwing: 4,
    pelvisSway: 3.5,
    lift: 1.2,
    glow: 0,
}

/** One phase of the stride: the soles land flat on the ground line. */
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
            shadow: { sx: 1.08, sy: 1.08 },
        },
        views: {
            ...frontBack({ ...frontArms(50 + 6 * pulse, 88), head: { y: -0.4 * pulse } }),
            side: { torso: { rot: 6 }, head: { rot: -2 }, ...sideArms(60 + 8 * pulse, 50 + 8 * pulse, -10, -8) },
        },
        effects: { frost: 0.45 + 0.55 * pulse, glow: 0.6 + 0.4 * pulse },
    })
}

const poses: Record<string, Pose> = {
    idle_0: idle(0),
    idle_1: idle(1),

    // First strike (LPC thrust row): the fist cocks back with the shoulder, the weight shifts to the
    // front leg, then a straight punch lands and ice shatters on the fist.
    atk1_ready: ymir(guardArms),
    atk1_cock: ymir({
        bones: { pelvis: { y: 0.4 } },
        views: {
            ...frontBack({ torso: { y: -0.8 }, head: { rot: 3 }, upperArmL: { rot: 64 }, lowerArmL: { rot: 70 }, upperArmR: { rot: -12 }, lowerArmR: { rot: 84 } }),
            side: { pelvis: { x: 1.2 }, torso: { rot: 6 }, head: { rot: -2 }, thighL: { rot: 6 }, thighR: { rot: -8 }, ...sideArms(-50, 30, 70, 80) },
        },
    }),
    atk1_lunge: ymir({
        bones: { pelvis: { y: 0.5 } },
        views: {
            ...frontBack({ torso: { y: 0.4 }, upperArmL: { rot: 28 }, lowerArmL: { rot: -16 }, upperArmR: { rot: -12 }, lowerArmR: { rot: 84 } }),
            side: { pelvis: { x: -1 }, torso: { rot: -6 }, thighL: { rot: 14 }, thighR: { rot: -12 }, ...sideArms(50, 24, 30, 80) },
        },
    }),
    atk1_punch: ymir({
        bones: { pelvis: { y: 0.6 } },
        views: {
            ...frontBack({ torso: { y: 1 }, head: { rot: -2 }, upperArmL: { rot: -14 }, lowerArmL: { rot: -56 }, upperArmR: { rot: -18 }, lowerArmR: { rot: 60 } }),
            side: { pelvis: { x: -2.2 }, torso: { rot: -10 }, head: { rot: -2 }, thighL: { rot: 22 }, shinL: { rot: -6 }, thighR: { rot: -18 }, shinR: { rot: -8 }, ...sideArms(88, -20, 2, 60) },
        },
        effects: { burst: 1 },
    }),
    atk1_follow: ymir({
        bones: { pelvis: { y: 0.5 } },
        views: {
            ...frontBack({ torso: { y: 0.8 }, upperArmL: { rot: -8 }, lowerArmL: { rot: -48 }, upperArmR: { rot: -16 }, lowerArmR: { rot: 70 } }),
            side: { pelvis: { x: -1.8 }, torso: { rot: -8 }, thighL: { rot: 18 }, thighR: { rot: -14 }, ...sideArms(70, -10, 10, 60) },
        },
        effects: { burst: 0.4 },
    }),
    atk1_recover: ymir(guardArms, {
        views: {
            ...frontBack({ torso: { y: 0.3 } }),
            side: { pelvis: { x: -0.6 }, torso: { rot: -2 }, thighL: { rot: 8 }, thighR: { rot: -8 } },
        },
    }),

    // Second strike (LPC slash row): both fists rise together over the crown, then hammer down in
    // front of him and ice spikes burst from the ground.
    atk2_ready: ymir(guardArms),
    atk2_raise: ymir({
        bones: { pelvis: { y: 0.3 } },
        views: {
            ...frontBack({ torso: { y: -1.2 }, ...frontArms(200, 22) }),
            side: { pelvis: { x: 1.2 }, torso: { rot: 10 }, head: { rot: -6 }, thighL: { rot: 4 }, thighR: { rot: -6 }, ...sideArms(196, 188, 24, 24) },
        },
    }),
    atk2_drop: ymir({
        bones: { pelvis: { y: 0.5 } },
        views: {
            ...frontBack({ torso: { y: 0 }, ...frontArms(110, 30) }),
            side: { pelvis: { x: -0.6 }, torso: { rot: -2 }, thighL: { rot: 12 }, thighR: { rot: -10 }, ...sideArms(124, 116, 10, 10) },
        },
    }),
    atk2_slam: ymir({
        bones: { pelvis: { y: 0.7 } },
        views: {
            ...frontBack({ torso: { y: 1.8 }, head: { y: 0.6 }, ...frontArms(-20, -52) }),
            side: { pelvis: { x: -2.2 }, torso: { rot: -14 }, head: { rot: 2 }, thighL: { rot: 22 }, shinL: { rot: -6 }, thighR: { rot: -18 }, shinR: { rot: -8 }, ...sideArms(56, 48, -6, -6) },
        },
        effects: { slash: 1, burst: 0.6 },
    }),
    atk2_recover: ymir(guardArms, {
        views: {
            ...frontBack({ torso: { y: 0.6 } }),
            side: { pelvis: { x: -0.8 }, torso: { rot: -4 }, thighL: { rot: 8 }, thighR: { rot: -8 } },
        },
        effects: { slash: 0.35 },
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
            { pose: "atk1_punch", hold: 2, impact: true },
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
            { pose: "atk2_drop" },
            { pose: "atk2_slam", impact: true },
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
        // Facing away: the strikes land beyond the crown, so their effects are drawn over the head to stay visible.
        back: ["b-shadow", "b-frost", ...legs("b"), "b-pelvis", "b-torso", ...armL("b"), ...armR("b"), "b-glow-l", "b-glow-r", "b-head", "b-burst", "b-slash"],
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
            // The beard hangs in front of the chest, so the head is drawn over the near arm.
            ...armL("s"),
            "s-head",
            "s-glow-l",
            "s-burst",
            "s-slash",
        ],
    },
    outline: { color: "#142338", alphaThreshold: 150 },
    palette: {
        outline: "#142338",
        skinLight: "#e3f5fc",
        skin: "#a8d4ea",
        skinShade: "#6b9cc4",
        skinDeep: "#3e6694",
        crack: "#2f5482",
        hair: "#ffffff",
        hairShade: "#a9c6da",
        eye: "#7ff6ff",
        ice: "#9fe4ff",
        iceDeep: "#3f9fd6",
        fur: "#46372e",
        belt: "#5b4031",
    },
    clips: YMIR_CLIPS,
    // First idle pose, as every rig portrait. The default crop (head to chest) cuts through the wide
    // shoulders and paints the bottom corners: the tightest square that leaves them empty takes the
    // whole mane, both shoulders, the chest and the fists.
    portrait: { crop: { x: 10, y: 7, size: 44 } },
}
