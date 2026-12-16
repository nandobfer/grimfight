/**
 * Reno skin, rig and clips (GRI-61): the first playable character migrated from an LPC sheet
 * (reno.png). Keeps the identity of its walk and thrust rows (owner decision D2): spiky silver hair,
 * tan skin, cyan eyes, an ice-white tank top over a slate band, a dark belt, big ice gloves and
 * white-blue trousers and boots. The idle rows of reno.png show him shirtless and, facing down,
 * holding a bow; the rig keeps the outfit of every other row in every action and has no bow.
 *
 * Movement: an athletic, unarmed fighter. A springy walk with a strong arm swing, and two
 * punches that freeze the air: a straight ice jab (the LPC thrust row the class played) and an
 * overhead flick of the fingers that throws frost shards. Reno played a single attack on his legacy
 * sheet; with the atlas he alternates both like the other creatures (owner decision D1), and both
 * land at the moment that attack landed (`RENO_LEGACY_ATTACK`, `legacyClassAttackTimingReference`).
 */
import { proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, frontArms, idlePose, layerPoses, loopPulse, plantFeet, restArms, sideArms, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/** Broad shoulders and slightly wider hips; the big hair and gloves come from the parts. */
export const RENO_RIG = proportionedHumanoidRig("humanoid-reno", { shoulder: 1.5, hip: 0.5, arm: 0.5 })

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

function viewParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-frost`, bone: "fxAura", view, layer: "fx", effect: "aura" },
        { id: `${p}-punch`, bone: "fxHand", view, layer: "fx", effect: "punch" },
        { id: `${p}-flick`, bone: "fxHand", view, layer: "fx", effect: "flick" },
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
        { id: `${p}-glow-l`, bone: "handL", view, layer: "fx", effect: "glow" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-glow-r`, bone: "handR", view, layer: "fx", effect: "glow" },
    ]
}

const VIEWS: readonly RigView[] = ["front", "back", "side"]
const parts: PartDef[] = VIEWS.flatMap(viewParts)

const legs = (p: string) => [`${p}-foot-l`, `${p}-foot-r`, `${p}-shin-l`, `${p}-shin-r`, `${p}-thigh-l`, `${p}-thigh-r`]
const armL = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-hand-l`, `${p}-glow-l`]
const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hand-r`, `${p}-glow-r`]

const drawOrder: SkinDef["drawOrder"] = {
    front: ["f-shadow", "f-frost", ...legs("f"), "f-pelvis", "f-torso", "f-head", "f-hair", ...armL("f"), ...armR("f"), "f-punch", "f-flick"],
    // Facing away: the strikes happen in front of him, so behind him on screen; the hair is closest.
    back: ["b-shadow", "b-punch", "b-flick", "b-frost", ...legs("b"), "b-pelvis", "b-torso", ...armL("b"), ...armR("b"), "b-head", "b-hair"],
    side: [
        "s-shadow",
        "s-frost",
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
        "s-hair",
        ...armL("s"),
        "s-punch",
        "s-flick",
    ],
}

// --- Poses -------------------------------------------------------------------------------------

function frontBack(map: BonePoseMap): { front: BonePoseMap; back: BonePoseMap } {
    return { front: map, back: map }
}

/** Upright and proud: chest out, chin up in profile. */
const posture: Pose = { views: { side: { torso: { rot: 1 }, head: { rot: 2 } } } }

function reno(...layers: Pose[]): Pose {
    return layerPoses(posture, ...layers)
}

/** Fighting guard: the near fist raised before the chest, the far one loose and ready. */
const guard: Pose = {
    views: {
        ...frontBack({ upperArmL: { rot: 14 }, lowerArmL: { rot: -92 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 10 } }),
        side: { upperArmL: { rot: 22 }, lowerArmL: { rot: 60 }, upperArmR: { rot: 12 }, lowerArmR: { rot: 34 } },
    },
    effects: { glow: 0.45 },
}

/** Springy, confident steps with a strong arm swing; the gloves keep a faint frost. */
export const RENO_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 28,
    knee: 30,
    bob: 1.1,
    lean: -3,
    armSwing: 20,
    frontArmSwing: 6,
    pelvisSway: 1.5,
    lift: 1.7,
    glow: 0.2,
}

/** Channel loop: both gloves raised and the frost halo turning around him. */
function cast(index: number): Pose {
    const pulse = loopPulse(index, CAST_FRAMES)
    return reno({
        bones: {
            torso: { y: -0.5 * pulse },
            fxAura: { rot: (360 / CAST_FRAMES) * index, sx: 0.86 + 0.16 * pulse, sy: 0.86 + 0.16 * pulse },
            shadow: { sx: 1.1, sy: 1.1 },
        },
        views: {
            ...frontBack({ ...frontArms(112 + 6 * pulse, 22), head: { y: -0.3 * pulse } }),
            side: { ...sideArms(100 + 6 * pulse, 92 + 6 * pulse, 14, 10), head: { rot: 4 } },
        },
        effects: { glow: 0.7 + 0.3 * pulse, aura: 0.45 + 0.55 * pulse },
    })
}

const poses: Record<string, Pose> = {
    idle_0: reno(idlePose(0, 0.25, restArms)),
    idle_1: reno(idlePose(0.8, 0.45, restArms)),

    // First strike (the thrust row the class played): weight and fist pull back, then a straight ice jab.
    atk1_ready: reno(guard),
    atk1_pull: reno({
        views: {
            ...frontBack({ torso: { y: -1, rot: -2 }, upperArmL: { rot: 42 }, lowerArmL: { rot: -110 }, upperArmR: { rot: -14 }, lowerArmR: { rot: 12 } }),
            side: { pelvis: { x: 1.2 }, torso: { rot: 8 }, head: { rot: 4 }, thighL: { rot: 4 }, thighR: { rot: -6 }, upperArmL: { rot: -32 }, lowerArmL: { rot: 96 }, upperArmR: { rot: 22 }, lowerArmR: { rot: 34 } },
        },
        effects: { glow: 0.7 },
    }),
    atk1_coil: reno({
        views: {
            ...frontBack({ torso: { y: -1.2, rot: -3 }, upperArmL: { rot: 48 }, lowerArmL: { rot: -116 }, upperArmR: { rot: -16 }, lowerArmR: { rot: 14 } }),
            side: { pelvis: { x: 1.6 }, torso: { rot: 10 }, head: { rot: 5 }, thighL: { rot: 5 }, thighR: { rot: -7 }, upperArmL: { rot: -40 }, lowerArmL: { rot: 104 }, upperArmR: { rot: 24 }, lowerArmR: { rot: 36 } },
        },
        effects: { glow: 1 },
    }),
    atk1_advance: reno({
        views: {
            ...frontBack({ torso: { y: 0.2 }, upperArmL: { rot: 12 }, lowerArmL: { rot: -54 }, upperArmR: { rot: -8 }, lowerArmR: { rot: 8 } }),
            side: { pelvis: { x: -0.4 }, torso: { rot: -4 }, thighL: { rot: 10 }, thighR: { rot: -8 }, upperArmL: { rot: 46 }, lowerArmL: { rot: 36 }, upperArmR: { rot: 4 }, lowerArmR: { rot: 22 } },
        },
        effects: { glow: 1 },
    }),
    atk1_jab: reno({
        views: {
            ...frontBack({ torso: { y: 1, rot: 3 }, upperArmL: { rot: -24, sy: 0.85 }, lowerArmL: { rot: -20, sy: 0.85 }, upperArmR: { rot: 8 }, lowerArmR: { rot: 12 }, fxHand: { x: -4, y: 1 } }),
            side: {
                pelvis: { x: -1.6 },
                torso: { rot: -12 },
                head: { rot: -4 },
                thighL: { rot: 18 },
                shinL: { rot: -4 },
                thighR: { rot: -14 },
                shinR: { rot: -4 },
                upperArmL: { rot: 88 },
                lowerArmL: { rot: 4 },
                upperArmR: { rot: -20 },
                lowerArmR: { rot: 28 },
                fxHand: { x: -1, y: 1 },
            },
        },
        effects: { glow: 1, punch: 1 },
    }),
    atk1_follow: reno({
        views: {
            ...frontBack({ torso: { y: 0.6, rot: 2 }, upperArmL: { rot: -16 }, lowerArmL: { rot: -26 }, upperArmR: { rot: 4 }, lowerArmR: { rot: 10 } }),
            side: { pelvis: { x: -1.2 }, torso: { rot: -9 }, thighL: { rot: 14 }, thighR: { rot: -11 }, upperArmL: { rot: 72 }, lowerArmL: { rot: 14 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 24 }, fxHand: { x: 1 } },
        },
        effects: { glow: 0.8, punch: 0.4 },
    }),
    atk1_recover: reno(guard, {
        views: {
            ...frontBack({ torso: { y: 0.2 } }),
            side: { pelvis: { x: -0.4 }, torso: { rot: -3 }, thighL: { rot: 5 }, thighR: { rot: -5 } },
        },
    }),

    // Second strike: the near glove rises behind the head, then the fingers flick down and throw frost shards.
    atk2_ready: reno(guard),
    atk2_windup: reno({
        views: {
            ...frontBack({ torso: { y: -1, rot: -3 }, head: { rot: -3 }, upperArmL: { rot: 146 }, lowerArmL: { rot: 22 }, upperArmR: { rot: -14 }, lowerArmR: { rot: 12 } }),
            side: { pelvis: { x: 1 }, torso: { rot: 7 }, head: { rot: 4 }, thighL: { rot: 4 }, thighR: { rot: -5 }, upperArmL: { rot: 196 }, lowerArmL: { rot: 30 }, upperArmR: { rot: -8 }, lowerArmR: { rot: 22 } },
        },
        effects: { glow: 0.8 },
    }),
    atk2_gather: reno({
        views: {
            ...frontBack({ torso: { y: -1.2, rot: -4 }, head: { rot: -4 }, upperArmL: { rot: 154 }, lowerArmL: { rot: 30 }, upperArmR: { rot: -16 }, lowerArmR: { rot: 14 } }),
            side: { pelvis: { x: 1.3 }, torso: { rot: 9 }, head: { rot: 5 }, thighL: { rot: 5 }, thighR: { rot: -6 }, upperArmL: { rot: 206 }, lowerArmL: { rot: 36 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 24 } },
        },
        effects: { glow: 1 },
    }),
    atk2_swing: reno({
        views: {
            ...frontBack({ torso: { y: -0.2 }, upperArmL: { rot: 116 }, lowerArmL: { rot: 4 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 10 } }),
            side: { pelvis: { x: -0.4 }, torso: { rot: -4 }, thighL: { rot: 8 }, thighR: { rot: -7 }, upperArmL: { rot: 130 }, lowerArmL: { rot: 10 }, upperArmR: { rot: 2 }, lowerArmR: { rot: 20 } },
        },
        effects: { glow: 1 },
    }),
    atk2_flick: reno({
        views: {
            ...frontBack({ torso: { y: 1, rot: 4 }, head: { rot: 3 }, upperArmL: { rot: -34 }, lowerArmL: { rot: -34 }, upperArmR: { rot: 6 }, lowerArmR: { rot: 14 } }),
            side: {
                pelvis: { x: -1.8 },
                torso: { rot: -13 },
                head: { rot: -4 },
                thighL: { rot: 20 },
                shinL: { rot: -6 },
                thighR: { rot: -16 },
                shinR: { rot: -6 },
                upperArmL: { rot: 52 },
                lowerArmL: { rot: -6 },
                upperArmR: { rot: -18 },
                lowerArmR: { rot: 26 },
            },
        },
        effects: { glow: 1, flick: 1 },
    }),
    atk2_follow: reno({
        views: {
            ...frontBack({ torso: { y: 0.6, rot: 2 }, upperArmL: { rot: -20 }, lowerArmL: { rot: -24 }, upperArmR: { rot: 4 }, lowerArmR: { rot: 12 } }),
            side: { pelvis: { x: -1.2 }, torso: { rot: -9 }, thighL: { rot: 14 }, thighR: { rot: -11 }, upperArmL: { rot: 36 }, lowerArmL: { rot: 4 }, upperArmR: { rot: -12 }, lowerArmR: { rot: 24 } },
        },
        effects: { glow: 0.7, flick: 0.4 },
    }),
    atk2_recover: reno(guard, {
        views: {
            ...frontBack({ torso: { y: 0.4 } }),
            side: { pelvis: { x: -0.6 }, torso: { rot: -5 }, thighL: { rot: 7 }, thighR: { rot: -6 } },
        },
    }),
}

// Lunges keep the soles flat on the ground.
for (const name of Object.keys(poses)) if (name.startsWith("atk")) poses[name] = plantFeet(poses[name])
// The flat boot soles stay level through the stride, so no toe dips below the ground line.
for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = plantFeet(reno(walkPose(index, WALK_FRAMES, RENO_WALK_STYLE)))
for (let index = 0; index < CAST_FRAMES; index++) poses[`cast_${index}`] = cast(index)

export const RENO_POSES: PoseLibrary = poses

/**
 * Timing of reno.png (`LPC_TIMING_REFERENCE` for the loops, the standard SVG cycle for the new
 * casting loop) with the impact moment of the class's own attack: 16 ticks per strike, landing on
 * the eleventh (5/8 of the attack, like frame 6 of 8 on the thrust row), after a long anticipation.
 */
export const RENO_CLIPS: readonly ClipDef[] = [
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
        frameRate: 16,
        frames: [
            { pose: "atk1_ready" },
            { pose: "atk1_pull", hold: 3 },
            { pose: "atk1_coil", hold: 3 },
            { pose: "atk1_advance", hold: 3 },
            { pose: "atk1_jab", hold: 3, impact: true },
            { pose: "atk1_follow", hold: 2 },
            { pose: "atk1_recover" },
        ],
    },
    {
        action: "attacking2",
        frameRate: 16,
        frames: [
            { pose: "atk2_ready" },
            { pose: "atk2_windup", hold: 3 },
            { pose: "atk2_gather", hold: 3 },
            { pose: "atk2_swing", hold: 3 },
            { pose: "atk2_flick", hold: 3, impact: true },
            { pose: "atk2_follow", hold: 2 },
            { pose: "atk2_recover" },
        ],
    },
    {
        action: "casting",
        frameRate: 8,
        frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast_${index}` })),
    },
]

/** Sampled from reno.png. */
export const RENO_PALETTE = {
    outline: "#1a0d18",
    hair: "#d8dcdc",
    hairShade: "#8b9498",
    skin: "#d38b59",
    skinShade: "#ae6b3f",
    top: "#c6eefd",
    topShade: "#9fbbcb",
    band: "#484e57",
    belt: "#31313e",
    ice: "#57cee4",
} as const

export const RENO_SKIN: SkinDef = {
    name: "reno",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder,
    outline: { color: RENO_PALETTE.outline, alphaThreshold: 150 },
    palette: { ...RENO_PALETTE },
    clips: RENO_CLIPS,
}
