/**
 * Chichi skin, rig and clips (GRI-65): the first character migrated from a legacy LPC sheet. Keeps
 * the identity of chichi.png (long blonde hair fading to rose tips, blue eyes, white tunic with grey
 * shading, bare arms and legs, cream shoes) on a slim build that fights barehanded.
 *
 * Movement contrast with the zombie (heavy lurch) and the skeleton (dry steps): a light, nimble step
 * and a martial guard with the fists up. Both strikes are unarmed kung fu, as on the LPC rows they
 * replace: a straight punch from a horse stance (thrust row) and a side kick (slash row), each
 * released with a burst of jade ki on the fist or the sole.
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
        // Rides the kicking foot: the burst stays on the sole whatever the leg does.
        { id: `${p}-ki-kick`, bone: "footL", view, layer: "fx", effect: "kick" },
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
const strikes = (p: string) => [`${p}-ki-orb`, `${p}-ki-fist`]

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

    // First strike (LPC thrust row): a straight kung fu punch from a horse stance. The punching fist
    // is chambered at the waist, the hip turns and the fist drives out vertical; the guard hand goes
    // back to the waist as it lands.
    atk1_ready: guard,
    atk1_chamber: {
        bones: { pelvis: { y: 1 } },
        views: {
            ...frontBack({
                torso: { y: -0.4 },
                head: { rot: 2 },
                thighL: { rot: 14 },
                shinL: { rot: -14 },
                thighR: { rot: -14 },
                shinR: { rot: 14 },
                upperArmL: { rot: 26 },
                lowerArmL: { rot: -112 },
                upperArmR: { rot: 36, sy: 0.75 },
                lowerArmR: { rot: 34, sy: 0.8 },
            }),
            side: {
                pelvis: { x: 1 },
                torso: { rot: 5 },
                head: { rot: 3 },
                thighL: { rot: 24 },
                shinL: { rot: -14 },
                thighR: { rot: -22 },
                shinR: { rot: 12 },
                upperArmL: { rot: -38 },
                lowerArmL: { rot: 104 },
                upperArmR: { rot: 74 },
                lowerArmR: { rot: 12 },
            },
        },
    },
    atk1_turn: {
        bones: { pelvis: { y: 1 } },
        views: {
            ...frontBack({
                torso: { y: 0.2 },
                thighL: { rot: 14 },
                shinL: { rot: -14 },
                thighR: { rot: -14 },
                shinR: { rot: 14 },
                upperArmL: { rot: -14 },
                lowerArmL: { rot: -70 },
                upperArmR: { rot: 22 },
                lowerArmR: { rot: 70 },
            }),
            side: {
                pelvis: { x: -0.4 },
                torso: { rot: -3 },
                thighL: { rot: 24 },
                shinL: { rot: -14 },
                thighR: { rot: -22 },
                shinR: { rot: 12 },
                upperArmL: { rot: 40 },
                lowerArmL: { rot: 46 },
                upperArmR: { rot: 30 },
                lowerArmR: { rot: 70 },
            },
        },
    },
    atk1_punch: {
        bones: { pelvis: { y: 1 } },
        views: {
            front: {
                torso: { y: 1 },
                thighL: { rot: 14 },
                shinL: { rot: -14 },
                thighR: { rot: -14 },
                shinR: { rot: 14 },
                upperArmL: { rot: -40, sy: 0.75 },
                lowerArmL: { rot: -26, sy: 0.7 },
                upperArmR: { rot: -26 },
                lowerArmR: { rot: 112 },
                fxHand: { y: -3 },
            },
            back: {
                torso: { y: -0.6 },
                thighL: { rot: 14 },
                shinL: { rot: -14 },
                thighR: { rot: -14 },
                shinR: { rot: 14 },
                upperArmL: { rot: -40, sy: 0.75 },
                lowerArmL: { rot: -26, sy: 0.7 },
                upperArmR: { rot: -26 },
                lowerArmR: { rot: 112 },
            },
            side: {
                pelvis: { x: -1.6 },
                torso: { rot: -8 },
                head: { rot: -3 },
                thighL: { rot: 24 },
                shinL: { rot: -14 },
                thighR: { rot: -22 },
                shinR: { rot: 12 },
                upperArmL: { rot: 92 },
                lowerArmL: { rot: 0 },
                upperArmR: { rot: -38 },
                lowerArmR: { rot: 104 },
            },
        },
        effects: { fist: 1 },
    },
    atk1_retract: {
        bones: { pelvis: { y: 0.8 } },
        views: {
            ...frontBack({
                torso: { y: 0.4 },
                thighL: { rot: 10 },
                shinL: { rot: -10 },
                thighR: { rot: -10 },
                shinR: { rot: 10 },
                upperArmL: { rot: 8 },
                lowerArmL: { rot: -100 },
                upperArmR: { rot: -20 },
                lowerArmR: { rot: 100 },
            }),
            side: {
                pelvis: { x: -0.8 },
                torso: { rot: -3 },
                thighL: { rot: 20 },
                shinL: { rot: -12 },
                thighR: { rot: -18 },
                shinR: { rot: 10 },
                upperArmL: { rot: 10 },
                lowerArmL: { rot: 90 },
                upperArmR: { rot: -30 },
                lowerArmR: { rot: 100 },
            },
        },
        effects: { fist: 0.3 },
    },
    atk1_recover: layerPoses(guard, {
        views: {
            ...frontBack({ torso: { y: 0.3 } }),
            side: { pelvis: { x: -0.4 }, torso: { rot: -2 }, thighL: { rot: 8 }, thighR: { rot: -8 } },
        },
    }),

    // Second strike (LPC slash row): a side kick. The near leg chambers with the knee up to the hip,
    // then drives out with the sole toward the target while the body leans back over the standing leg;
    // facing the camera or away from it, the same kick reads as a front kick with a foreshortened leg.
    atk2_ready: guard,
    atk2_chamber: layerPoses(guard, {
        bones: { pelvis: { y: 0.4 } },
        views: {
            ...frontBack({ torso: { y: -0.6 }, head: { rot: -2 }, thighL: { rot: 58, sy: 0.65 }, shinL: { rot: -96 }, footL: { rot: 34 }, thighR: { rot: -4 }, shinR: { rot: 4 }, upperArmL: { rot: -6 }, upperArmR: { rot: 6 } }),
            side: { pelvis: { x: 1 }, torso: { rot: 8 }, head: { rot: 3 }, thighL: { rot: 82 }, shinL: { rot: -112 }, footL: { rot: 16 }, thighR: { rot: -6 }, shinR: { rot: 8 }, upperArmL: { rot: 10 }, upperArmR: { rot: 6 } },
        },
    }),
    atk2_extend: layerPoses(guard, {
        bones: { pelvis: { y: 0.4 } },
        views: {
            ...frontBack({ torso: { y: -0.4 }, thighL: { rot: 64, sy: 0.7 }, shinL: { rot: -46, sy: 0.85 }, footL: { rot: 10 }, thighR: { rot: -4 }, shinR: { rot: 4 }, upperArmL: { rot: -6 }, upperArmR: { rot: 6 } }),
            side: { pelvis: { x: 1.4 }, torso: { rot: 12 }, head: { rot: 4 }, thighL: { rot: 80 }, shinL: { rot: -50 }, footL: { rot: 10 }, thighR: { rot: -8 }, shinR: { rot: 10 }, upperArmL: { rot: 12 }, upperArmR: { rot: 8 } },
        },
    }),
    atk2_kick: layerPoses(guard, {
        bones: { pelvis: { y: 0.4 } },
        views: {
            // Toward the camera (or away from it) the leg is foreshortened and angled out, so its
            // silhouette clears the tunic and the hair; the sole (and its burst) faces the target.
            front: { torso: { y: -0.2 }, thighL: { rot: 72, sy: 0.75 }, shinL: { rot: -8, sy: 0.85 }, footL: { sx: 1.15, sy: 1.15 }, thighR: { rot: -6 }, shinR: { rot: 6 }, upperArmL: { rot: -10 }, upperArmR: { rot: 10 } },
            back: { torso: { y: -0.2 }, thighL: { rot: 72, sy: 0.75 }, shinL: { rot: -8, sy: 0.85 }, thighR: { rot: -6 }, shinR: { rot: 6 }, upperArmL: { rot: -10 }, upperArmR: { rot: 10 } },
            side: { pelvis: { x: 2 }, torso: { rot: 16 }, head: { rot: 4 }, thighL: { rot: 86 }, shinL: { rot: 0 }, footL: { rot: 0 }, thighR: { rot: -10 }, shinR: { rot: 12 }, upperArmL: { rot: 14 }, upperArmR: { rot: 10 } },
        },
        effects: { kick: 1 },
    }),
    atk2_recover: layerPoses(guard, {
        views: {
            ...frontBack({ torso: { y: 0.4 } }),
            side: { pelvis: { x: 0.6 }, torso: { rot: 2 }, thighL: { rot: 10 }, thighR: { rot: -8 } },
        },
    }),
}

/** Side kick: the near (`L`) leg kicks, the far (`R`) one stands. Exported for the pose tests. */
export const CHICHI_KICK = { kicking: "L", support: "R", poses: ["atk2_chamber", "atk2_extend", "atk2_kick"] } as const

/**
 * `plantFeet` for one leg only: the standing foot stays flat on the ground (turned back by its leg's
 * total rotation, the same rule) while the kicking foot keeps its own angle, sole toward the target.
 */
export function plantSupportFoot(pose: Pose, side: "L" | "R"): Pose {
    const rotation = (bone: string) => (pose.bones?.[bone]?.rot ?? 0) + (pose.views?.side?.[bone]?.rot ?? 0)
    return layerPoses(pose, { views: { side: { [`foot${side}`]: { rot: -(rotation(`thigh${side}`) + rotation(`shin${side}`)) } } } })
}

// Strikes from a wide stance keep both soles flat on the ground; the kick plants only the standing foot.
const kickPoses: readonly string[] = CHICHI_KICK.poses
for (const name of Object.keys(poses)) {
    if (!name.startsWith("atk")) continue
    poses[name] = kickPoses.includes(name) ? plantSupportFoot(poses[name], CHICHI_KICK.support) : plantFeet(poses[name])
}
for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = walk(index)
for (let index = 0; index < CAST_FRAMES; index++) poses[`cast_${index}`] = meditate(index)

export const CHICHI_POSES: PoseLibrary = poses

/**
 * Loop lengths and impact fractions of chichi.png (LPC): the punch lands halfway through the thrust
 * row, the kick at two thirds of the slash row. LPC sheets have no casting row, so the meditation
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
            { pose: "atk1_chamber", hold: 2 },
            { pose: "atk1_turn" },
            { pose: "atk1_punch", hold: 2, impact: true },
            { pose: "atk1_retract" },
            { pose: "atk1_recover" },
        ],
    },
    {
        action: "attacking2",
        frameRate: 10,
        frames: [
            { pose: "atk2_ready" },
            { pose: "atk2_chamber", hold: 2 },
            { pose: "atk2_extend" },
            { pose: "atk2_kick", impact: true },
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
        front: ["f-shadow", "f-ki-aura", "f-hair-back", ...legs("f"), "f-pelvis", "f-torso", "f-head", "f-hair", ...armL("f"), ...armR("f"), ...strikes("f"), "f-ki-kick"],
        // Facing away: what happens in front of her is behind her on screen; the long hair covers the
        // back. The kick burst is drawn over everything, beside the kicking leg, so the contact reads.
        back: ["b-shadow", ...strikes("b"), "b-ki-aura", ...legs("b"), "b-pelvis", "b-torso", ...armL("b"), ...armR("b"), "b-hair", "b-ki-kick"],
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
            "s-ki-kick",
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
