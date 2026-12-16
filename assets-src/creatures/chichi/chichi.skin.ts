/**
 * Chichi skin, rig and clips (GRI-65): the first character migrated from a legacy LPC sheet. Keeps
 * the identity of chichi.png (long blonde hair fading to rose tips, blue eyes, white tunic with grey
 * shading, bare arms and legs, cream shoes) on a slim build that fights barehanded.
 *
 * Movement contrast with the zombie (heavy lurch) and the skeleton (dry steps): a light, nimble step
 * and a martial guard with the fists up. Both strikes are unarmed, as on the LPC rows they replace:
 * a palm strike (thrust row) and a rising punch (slash row), each released with a burst of jade ki.
 * Timing follows the LPC sheet it replaces (`LPC_TIMING_REFERENCE`).
 */
import { proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, frontArms, layerPoses, loopPulse, plantFeet, sideArms, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

export const CHICHI_RIG = proportionedHumanoidRig("humanoid-chichi", { shoulder: -1, hip: -0.5 })

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-ki-aura`, bone: "fxAura", view, layer: "fx", effect: "aura" },
        { id: `${p}-ki-orb`, bone: "fxHand", view, layer: "fx", effect: "orb" },
        { id: `${p}-ki-palm`, bone: "fxHand", view, layer: "fx", effect: "palm" },
        { id: `${p}-ki-fist`, bone: "fxHand", view, layer: "fx", effect: "fist" },
        { id: `${p}-shoe-l`, bone: "footL", view, layer: "body" },
        { id: `${p}-shoe-r`, bone: "footR", view, layer: "body" },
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

const legs = (p: string) => [`${p}-shoe-l`, `${p}-shoe-r`, `${p}-shin-l`, `${p}-shin-r`, `${p}-thigh-l`, `${p}-thigh-r`]
const armL = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-hand-l`]
const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hand-r`]
const strikes = (p: string) => [`${p}-ki-orb`, `${p}-ki-palm`, `${p}-ki-fist`]

// --- Poses -------------------------------------------------------------------------------------

function frontBack(map: BonePoseMap): { front: BonePoseMap; back: BonePoseMap } {
    return { front: map, back: map }
}

/** Martial guard shared by idle and the attack openings: fists raised before the chest. */
const guard: Pose = {
    views: {
        ...frontBack(frontArms(-8, -62)),
        side: sideArms(26, 18, 74, 70),
    },
}

function idle(breath: number): Pose {
    return layerPoses(guard, {
        bones: { torso: { y: 0.8 * breath } },
        views: {
            ...frontBack({ head: { rot: 1.5 * breath }, upperArmL: { rot: -2 * breath }, upperArmR: { rot: 2 * breath } }),
            side: { head: { rot: 1.5 * breath }, upperArmL: { rot: 3 * breath } },
        },
    })
}

/** Light, nimble step: medium stride, knees lifted, little hip sway and a loose arm swing. */
export const CHICHI_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 24,
    knee: 30,
    bob: 1.2,
    lean: -4,
    armSwing: 16,
    frontArmSwing: 5,
    pelvisSway: 1.5,
    lift: 1.6,
    glow: 0,
}

function walk(index: number): Pose {
    return walkPose(index, WALK_FRAMES, CHICHI_WALK_STYLE)
}

/** Ki meditation: palms joined before the chest, a jade orb between them and the ring turning around her. */
function meditate(index: number): Pose {
    const pulse = loopPulse(index, CAST_FRAMES)
    return {
        bones: {
            torso: { y: -0.5 * pulse },
            fxAura: { rot: (360 / CAST_FRAMES) * index, sx: 0.88 + 0.14 * pulse, sy: 0.88 + 0.14 * pulse },
            shadow: { sx: 1.1, sy: 1.1 },
        },
        views: {
            front: { ...frontArms(-24 - 3 * pulse, -78), fxHand: { y: -8.5 - 0.6 * pulse } },
            back: { ...frontArms(-24 - 3 * pulse, -78), fxHand: { y: 18 } },
            side: { ...sideArms(38 + 3 * pulse, 30 + 3 * pulse, 74, 74), fxHand: { x: 2, y: -1.5 - 0.6 * pulse } },
        },
        effects: { aura: 0.4 + 0.6 * pulse, orb: 0.55 + 0.45 * pulse },
    }
}

const poses: Record<string, Pose> = {
    idle_0: idle(0),
    idle_1: idle(1),

    // First strike (LPC thrust row): the palm draws back to the hip, then the body drives it forward in a ki burst.
    atk1_ready: guard,
    atk1_coil: {
        bones: { pelvis: { y: 0.4 } },
        views: {
            ...frontBack({ torso: { y: -0.8 }, head: { rot: 3 }, upperArmL: { rot: 26 }, lowerArmL: { rot: -112 }, upperArmR: { rot: 8 }, lowerArmR: { rot: 62 } }),
            side: { pelvis: { x: 1.2 }, torso: { rot: 7 }, head: { rot: 4 }, thighL: { rot: 6 }, thighR: { rot: -8 }, upperArmL: { rot: -38 }, lowerArmL: { rot: 104 }, upperArmR: { rot: 24 }, lowerArmR: { rot: 70 } },
        },
    },
    atk1_step: {
        bones: { pelvis: { y: 0.6 } },
        views: {
            ...frontBack({ torso: { y: 0.2 }, upperArmL: { rot: -12 }, lowerArmL: { rot: -64 }, upperArmR: { rot: 10 }, lowerArmR: { rot: 56 } }),
            side: { pelvis: { x: -0.6 }, torso: { rot: -3 }, thighL: { rot: 12 }, thighR: { rot: -10 }, upperArmL: { rot: 30 }, lowerArmL: { rot: 56 }, upperArmR: { rot: 6 }, lowerArmR: { rot: 60 } },
        },
    },
    atk1_palm: {
        bones: { pelvis: { y: 0.7 } },
        views: {
            front: { torso: { y: 1 }, upperArmL: { rot: -34 }, lowerArmL: { rot: -36, sy: 0.85 }, upperArmR: { rot: 14 }, lowerArmR: { rot: 60 }, fxHand: { y: -4 } },
            back: { torso: { y: -0.6 }, upperArmL: { rot: -34 }, lowerArmL: { rot: -36, sy: 0.85 }, upperArmR: { rot: 14 }, lowerArmR: { rot: 60 } },
            side: {
                pelvis: { x: -2 },
                torso: { rot: -9 },
                head: { rot: -3 },
                thighL: { rot: 20 },
                shinL: { rot: -6 },
                thighR: { rot: -16 },
                shinR: { rot: -8 },
                upperArmL: { rot: 84 },
                lowerArmL: { rot: 8 },
                upperArmR: { rot: -12 },
                lowerArmR: { rot: 64 },
            },
        },
        effects: { palm: 1 },
    },
    atk1_follow: {
        bones: { pelvis: { y: 0.6 } },
        views: {
            front: { torso: { y: 0.6 }, upperArmL: { rot: -28 }, lowerArmL: { rot: -40 }, upperArmR: { rot: 12 }, lowerArmR: { rot: 60 }, fxHand: { y: -4 } },
            back: { torso: { y: 0.6 }, upperArmL: { rot: -28 }, lowerArmL: { rot: -40 }, upperArmR: { rot: 12 }, lowerArmR: { rot: 60 } },
            side: { pelvis: { x: -1.6 }, torso: { rot: -7 }, thighL: { rot: 18 }, thighR: { rot: -14 }, upperArmL: { rot: 76 }, lowerArmL: { rot: 14 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 64 } },
        },
        effects: { palm: 0.4 },
    },
    atk1_recover: layerPoses(guard, {
        views: {
            ...frontBack({ torso: { y: 0.3 } }),
            side: { pelvis: { x: -0.6 }, torso: { rot: -3 }, thighL: { rot: 8 }, thighR: { rot: -8 } },
        },
    }),

    // Second strike (LPC slash row): the fist rises over the head, then drops into a driving punch.
    atk2_ready: guard,
    atk2_raise: {
        bones: { pelvis: { y: 0.4 } },
        views: {
            ...frontBack({ torso: { y: -1 }, head: { rot: -3 }, upperArmL: { rot: -6 }, lowerArmL: { rot: -60 }, upperArmR: { rot: -148 }, lowerArmR: { rot: -34 } }),
            side: { pelvis: { x: 1.2 }, torso: { rot: 8 }, head: { rot: 4 }, thighL: { rot: 6 }, thighR: { rot: -8 }, upperArmL: { rot: 168 }, lowerArmL: { rot: -28 }, upperArmR: { rot: 22 }, lowerArmR: { rot: 70 } },
        },
    },
    atk2_drive: {
        bones: { pelvis: { y: 0.6 } },
        views: {
            ...frontBack({ torso: { y: 0 }, upperArmL: { rot: -6 }, lowerArmL: { rot: -60 }, upperArmR: { rot: -80 }, lowerArmR: { rot: -20 } }),
            side: { pelvis: { x: -0.6 }, torso: { rot: -4 }, thighL: { rot: 12 }, thighR: { rot: -10 }, upperArmL: { rot: 136 }, lowerArmL: { rot: -24 }, upperArmR: { rot: 18 }, lowerArmR: { rot: 70 } },
        },
    },
    atk2_punch: {
        bones: { pelvis: { y: 0.7 } },
        views: {
            front: { torso: { y: 1.2 }, upperArmL: { rot: -6 }, lowerArmL: { rot: -60 }, upperArmR: { rot: 30 }, lowerArmR: { rot: 30, sy: 0.85 }, fxHand: { y: -4 } },
            back: { torso: { y: -0.6 }, upperArmL: { rot: -6 }, lowerArmL: { rot: -60 }, upperArmR: { rot: 30 }, lowerArmR: { rot: 30, sy: 0.85 } },
            side: {
                pelvis: { x: -2.2 },
                torso: { rot: -12 },
                head: { rot: -4 },
                thighL: { rot: 22 },
                shinL: { rot: -6 },
                thighR: { rot: -18 },
                shinR: { rot: -10 },
                upperArmL: { rot: 96 },
                lowerArmL: { rot: -4 },
                upperArmR: { rot: -14 },
                lowerArmR: { rot: 66 },
            },
        },
        effects: { fist: 1 },
    },
    atk2_recover: layerPoses(guard, {
        views: {
            ...frontBack({ torso: { y: 0.4 } }),
            side: { pelvis: { x: -0.8 }, torso: { rot: -4 }, thighL: { rot: 8 }, thighR: { rot: -8 } },
        },
        effects: { fist: 0.3 },
    }),
}

// Strikes lunge with wide stances: the soles stay flat on the ground.
for (const name of Object.keys(poses)) if (name.startsWith("atk")) poses[name] = plantFeet(poses[name])
for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = walk(index)
for (let index = 0; index < CAST_FRAMES; index++) poses[`cast_${index}`] = meditate(index)

export const CHICHI_POSES: PoseLibrary = poses

/**
 * Loop lengths and impact fractions of chichi.png (LPC): the palm lands halfway through the thrust
 * row, the punch at two thirds of the slash row. LPC sheets have no casting row, so the meditation
 * keeps the standard loop.
 */
export const CHICHI_CLIPS: readonly ClipDef[] = [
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
            { pose: "atk1_coil", hold: 2 },
            { pose: "atk1_step" },
            { pose: "atk1_palm", hold: 2, impact: true },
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
            { pose: "atk2_drive" },
            { pose: "atk2_punch", impact: true },
            { pose: "atk2_recover" },
        ],
    },
    {
        action: "casting",
        frameRate: 8,
        frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast_${index}` })),
    },
]

export const CHICHI_SKIN: SkinDef = {
    name: "chichi",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        front: ["f-shadow", "f-ki-aura", "f-hair-back", ...legs("f"), "f-pelvis", "f-torso", "f-head", "f-hair", ...armL("f"), ...armR("f"), ...strikes("f")],
        // Facing away: what happens in front of her is behind her on screen; the long hair covers the back.
        back: ["b-shadow", ...strikes("b"), "b-ki-aura", ...legs("b"), "b-pelvis", "b-torso", ...armL("b"), ...armR("b"), "b-hair"],
        // Far arm and far leg behind the body, the hair falling behind the shoulders.
        side: [
            "s-shadow",
            "s-ki-aura",
            "s-hair-back",
            ...armR("s"),
            "s-shoe-r",
            "s-shin-r",
            "s-thigh-r",
            "s-shoe-l",
            "s-shin-l",
            "s-thigh-l",
            "s-pelvis",
            "s-torso",
            "s-head",
            "s-hair",
            ...armL("s"),
            ...strikes("s"),
        ],
    },
    outline: { color: "#2d061b", alphaThreshold: 150 },
    palette: {
        outline: "#2d061b",
        hairLight: "#fff1c1",
        hair: "#eddf95",
        hairTip: "#c18f8a",
        hairDark: "#935065",
        skinLight: "#f9d5ba",
        skin: "#e4a47c",
        skinDark: "#cc8665",
        tunicLight: "#ffffff",
        tunic: "#e5e6c7",
        tunicDark: "#958080",
        sash: "#4d4a5d",
        eye: "#57cee4",
        shoe: "#faece7",
        ki: "#4ee0a0",
    },
    clips: CHICHI_CLIPS,
}
