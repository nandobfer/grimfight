/**
 * Helyna skin, rig and clips (GRI-56): the druid in her human form, replacing helyna.png (LPC).
 * Keeps the identity of the LPC sheet: long leafy green hair, pale skin and blue eyes, a short
 * sleeveless brown tunic with a belt, bare arms and legs, and a green leaf sash hanging from the hip.
 * No weapon: her ranged attack is nature magic gathered in the hand and thrown (the game fires the
 * green arrow on the impact frame). Art lives in ./parts/*.svg.
 *
 * Movement: light and graceful, the generic caster gestures of the humanoid library with nature
 * effects (seed of light, thorn burst, leaf halo). Timing follows the LPC sheet she replaces
 * (`LPC_TIMING_REFERENCE`), like the zombie.
 */
import { proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, HUMANOID_POSES, idlePose, layerPoses, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/** Slim build: shoulders and hips a little narrower than the base humanoid. */
export const HELYNA_RIG = proportionedHumanoidRig("humanoid-helyna", { shoulder: -1, hip: -0.5 })

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-aura-back`, bone: "fxAura", view, layer: "fx", effect: "aura" },
        { id: `${p}-aura-front`, bone: "fxAura", view, layer: "fx", effect: "aura" },
        { id: `${p}-orb`, bone: "fxHand", view, layer: "fx", effect: "orb" },
        { id: `${p}-burst`, bone: "fxHand", view, layer: "fx", effect: "burst" },
        { id: `${p}-foot-l`, bone: "footL", view, layer: "body" },
        { id: `${p}-foot-r`, bone: "footR", view, layer: "body" },
        { id: `${p}-shin-l`, bone: "shinL", view, layer: "body" },
        { id: `${p}-shin-r`, bone: "shinR", view, layer: "body" },
        { id: `${p}-thigh-l`, bone: "thighL", view, layer: "body" },
        { id: `${p}-thigh-r`, bone: "thighR", view, layer: "body" },
        { id: `${p}-skirt`, bone: "pelvis", view, layer: "body" },
        { id: `${p}-sash`, bone: "pelvis", view, layer: "body" },
        { id: `${p}-torso`, bone: "torso", view, layer: "body" },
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

const legs = (p: string) => [`${p}-foot-l`, `${p}-foot-r`, `${p}-shin-l`, `${p}-shin-r`, `${p}-thigh-l`, `${p}-thigh-r`]
const armL = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-hand-l`, `${p}-glow-l`]
const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hand-r`, `${p}-glow-r`]

// --- Poses -------------------------------------------------------------------------------------

/** Light, graceful walk: a soft stride and bounce, a gentle sway of the hips that moves the sash. */
export const HELYNA_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 24,
    knee: 28,
    bob: 1,
    lean: -2,
    armSwing: 16,
    frontArmSwing: 5,
    pelvisSway: 3,
    lift: 1.6,
    glow: 0,
}

/** The sash and hair follow the hips a little more than the generic walk turns them. */
function walk(index: number): Pose {
    const swing = Math.sin((Math.PI * 2 * index) / WALK_FRAMES)
    return layerPoses(walkPose(index, WALK_FRAMES, HELYNA_WALK_STYLE), {
        views: { side: { head: { rot: 1.5 * swing } }, front: { head: { rot: -1.5 * swing } }, back: { head: { rot: 1.5 * swing } } },
    })
}

const poses: Record<string, Pose> = {
    ...HUMANOID_POSES,
    idle_0: idlePose(0, 0),
    idle_1: idlePose(1, 0.15),
}
for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = walk(index)

export const HELYNA_POSES: PoseLibrary = poses

/**
 * Loop lengths and impact fractions of helyna.png (LPC): the first attack (a seed of light thrown
 * from both hands) lands halfway, the second (a thorn burst slashed down) at two thirds. Each has
 * at least two ticks of anticipation before the impact and a follow-through after it. LPC sheets
 * have no casting row, so the leaf-halo channel keeps the standard loop.
 */
export const HELYNA_CLIPS: readonly ClipDef[] = [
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
            { pose: "atk1_windup", hold: 2 },
            { pose: "atk1_charge" },
            { pose: "atk1_strike", hold: 2, impact: true },
            { pose: "atk1_follow" },
            { pose: "atk1_recover" },
        ],
    },
    {
        action: "attacking2",
        frameRate: 10,
        frames: [
            { pose: "atk2_gather" },
            { pose: "atk2_prep", hold: 3 },
            { pose: "atk2_release", impact: true },
            { pose: "atk2_recover" },
        ],
    },
    {
        action: "casting",
        frameRate: 8,
        frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast_${index}` })),
    },
]

export const HELYNA_SKIN: SkinDef = {
    name: "helyna",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        front: ["f-shadow", "f-aura-back", "f-hair-back", ...legs("f"), "f-skirt", "f-sash", "f-torso", ...armL("f"), ...armR("f"), "f-head", "f-hair", "f-orb", "f-burst", "f-aura-front"],
        // Facing away: what she casts in front of her is behind her on screen; the hair covers her back.
        back: ["b-shadow", "b-orb", "b-burst", "b-aura-back", ...legs("b"), "b-skirt", "b-sash", "b-torso", ...armL("b"), ...armR("b"), "b-hair", "b-aura-front"],
        // Far arm and far leg behind the body, near arm over it; the hair falls behind her back.
        side: ["s-shadow", "s-aura-back", "s-hair-back", ...armR("s"), "s-foot-r", "s-shin-r", "s-thigh-r", "s-foot-l", "s-shin-l", "s-thigh-l", "s-skirt", "s-sash", "s-torso", "s-head", "s-hair", ...armL("s"), "s-orb", "s-burst", "s-aura-front"],
    },
    outline: { color: "#1f1a12", alphaThreshold: 150 },
    palette: {
        outline: "#1f1a12",
        skinLight: "#fde3cf",
        skin: "#f1c3a3",
        skinDark: "#c98f6e",
        hairLight: "#4ade80",
        hair: "#16a34a",
        hairDark: "#14532d",
        tunicLight: "#a87a52",
        tunic: "#7c5534",
        tunicDark: "#4e341f",
        belt: "#3f2a17",
        buckle: "#d4b483",
        leaf: "#22c55e",
        eye: "#1d6fb8",
        nature: "#a3e635",
    },
    clips: HELYNA_CLIPS,
    // The long hair and the bare hands reach the bottom corners of the default crop: frame head, hair and shoulders.
    portrait: { crop: { x: 16, y: 15, size: 32 } },
}
