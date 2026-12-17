/**
 * Jadis skin, poses and clips (GRI-51): a light frost caster on the humanoid rig with a long ice wand
 * in the near (`L`) hand. Her look is the White Witch of Narnia (the 2005 film, with the snow-white
 * face and red mouth of the book): a crown of ice spikes, platinum hair pulled back into a long braid,
 * a white fur mantle with a high collar over a snow-white gown, silver slippers and a wand with a gold
 * grip and a crystal tip. Her legacy LPC sheet keeps the old brown witch look (reversal only). The
 * magic is frost, like her Ice Shard and Blizzard.
 *
 * Timing follows the rows her class plays on the LPC sheet (`LPC_SPELLCASTER_ROWS`): both attacks
 * land on the last frame of the spellcast row (5/6 of the attack) and the channel loop lasts as long
 * as the shoot row. Art lives in ./parts/*.svg.
 */
import { armedRig, HUMANOID_RIG } from "../rig/humanoid.ts"
import { DEFAULT_WALK_STYLE, frontArms, idlePose, layerPoses, loopPulse, plantFeet, restArms, sideArms, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/** The base humanoid build with the wand held in the near hand. */
export const JADIS_RIG = armedRig(HUMANOID_RIG, "handL")

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-aura-back`, bone: "fxAura", view, layer: "fx", effect: "aura" },
        { id: `${p}-aura-front`, bone: "fxAura", view, layer: "fx", effect: "aura" },
        { id: `${p}-orb`, bone: "fxHand", view, layer: "fx", effect: "orb" },
        { id: `${p}-burst`, bone: "fxHand", view, layer: "fx", effect: "burst" },
        { id: `${p}-boot-l`, bone: "footL", view, layer: "body" },
        { id: `${p}-boot-r`, bone: "footR", view, layer: "body" },
        { id: `${p}-skirt`, bone: "pelvis", view, layer: "body" },
        { id: `${p}-torso`, bone: "torso", view, layer: "body" },
        { id: `${p}-upperarm-l`, bone: "upperArmL", view, layer: "body" },
        { id: `${p}-forearm-l`, bone: "lowerArmL", view, layer: "body" },
        { id: `${p}-hand-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-glow-l`, bone: "handL", view, layer: "fx", effect: "glow" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-glow-r`, bone: "handR", view, layer: "fx", effect: "glow" },
        { id: `${p}-wand`, bone: "weapon", view, layer: "body" },
        { id: `${p}-sparkle`, bone: "weapon", view, layer: "fx", effect: "gem" },
        { id: `${p}-crown`, bone: "head", view, layer: "body" },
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

const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hand-r`, `${p}-glow-r`]
const wandArm = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-wand`, `${p}-sparkle`, `${p}-hand-l`, `${p}-glow-l`]

// --- Poses -------------------------------------------------------------------------------------

/**
 * A light glide: a shorter stride than Dranho's (the long dress), feet barely lifted. The pelvis
 * neither bobs nor sways, so the planted boot never sinks below the ground line.
 */
export const JADIS_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 22,
    knee: 22,
    bob: 0,
    pelvisSway: 0,
    lean: -2,
    armSwing: 16,
    lift: 1.2,
    glow: 0,
}

/** Channel loop poses (the shoot row of her sheet: wand arm stretched toward the target). */
export const JADIS_CHANNEL_POSES = 6

/** Channel: wand arm stretched forward, the other hand at the chest, a frost halo pulsing around her. */
function channel(index: number): Pose {
    const pulse = loopPulse(index, JADIS_CHANNEL_POSES)
    const halo = 0.9 + 0.16 * pulse
    return {
        bones: {
            torso: { y: -0.4 * pulse },
            fxAura: { rot: (360 / JADIS_CHANNEL_POSES / 4) * index, sx: halo, sy: halo },
            shadow: { sx: 1.12, sy: 1.1 },
        },
        views: {
            front: { upperArmL: { rot: -24 + 2 * pulse }, lowerArmL: { rot: -34, sy: 0.85 }, upperArmR: { rot: 14 }, lowerArmR: { rot: 72 } },
            back: { upperArmL: { rot: 158 + 2 * pulse }, lowerArmL: { rot: 10 }, upperArmR: { rot: 14 }, lowerArmR: { rot: 72 } },
            side: { torso: { rot: -4 }, upperArmL: { rot: 80 + 4 * pulse }, lowerArmL: { rot: 6 }, weapon: { rot: 18 }, upperArmR: { rot: 34 }, lowerArmR: { rot: 64 } },
        },
        effects: { aura: 0.45 + 0.55 * pulse, glow: 0.7 + 0.3 * pulse, gem: 0.5 + 0.5 * pulse },
    }
}

const poses: Record<string, Pose> = {
    idle_0: layerPoses(idlePose(0, 0), { effects: { gem: 0.2 } }),
    idle_1: layerPoses(idlePose(1, 0.12), { effects: { gem: 0.45 } }),

    // First spell (the spellcast row): arms spread, rise overhead gathering the frost, pull back with
    // the orb, then both hands thrust it at the target.
    atk1_ready: { views: restArms, effects: { glow: 0.35, gem: 0.3 } },
    atk1_spread: {
        views: {
            front: { ...frontArms(38, 16), weapon: { rot: -40 }, torso: { y: -0.5 } },
            back: { ...frontArms(38, 16), weapon: { rot: -40 }, torso: { y: -0.5 } },
            side: { ...sideArms(-34, -28, -12, -10), torso: { rot: 4 } },
        },
        effects: { glow: 0.6, gem: 0.5 },
    },
    atk1_raise: {
        views: {
            front: { ...frontArms(118, 34), torso: { y: -1 } },
            back: { ...frontArms(118, 34), torso: { y: -1 } },
            side: { ...sideArms(150, 138, 18, 10), torso: { rot: 3, y: -1 } },
        },
        effects: { glow: 0.85, gem: 0.8 },
    },
    atk1_charge: {
        views: {
            front: { ...frontArms(54, 64), torso: { y: -1.2 }, fxHand: { y: -6 } },
            back: { ...frontArms(54, 64), torso: { y: -1.2 }, fxHand: { y: 4 } },
            side: { ...sideArms(-46, -40, -22, -18), torso: { rot: 8 }, fxHand: { x: 7, y: 2 } },
        },
        effects: { glow: 1, orb: 0.7, gem: 1 },
    },
    atk1_strike: {
        views: {
            front: { ...frontArms(-26, -42), torso: { y: 1 }, fxHand: { y: 2 } },
            back: { ...frontArms(160, 10), torso: { y: -1 }, fxHand: { y: -2 } },
            side: { ...sideArms(84, 72, 8, 6), torso: { rot: -9 }, fxHand: { x: -2 } },
        },
        effects: { glow: 1, orb: 1, burst: 0.55, gem: 1 },
    },
    atk1_follow: {
        views: {
            front: { ...frontArms(-14, -30), torso: { y: 0.5 }, fxHand: { y: 5, sx: 1.25, sy: 1.25 } },
            back: { ...frontArms(130, 14), fxHand: { y: -5, sx: 1.25, sy: 1.25 } },
            side: { ...sideArms(64, 54, 10, 8), torso: { rot: -6 }, fxHand: { x: -6, sx: 1.25, sy: 1.25 } },
        },
        effects: { glow: 0.75, burst: 0.8, gem: 0.6 },
    },
    atk1_recover: {
        views: {
            front: frontArms(10, -10),
            back: frontArms(30, -4),
            side: { ...sideArms(24, 14, 10, 8), torso: { rot: -2 } },
        },
        effects: { glow: 0.45, burst: 0.25, gem: 0.35 },
    },

    // Second spell: the wand hand draws back over the shoulder, coils and flicks an ice shard forward.
    atk2_ready: { views: restArms, effects: { glow: 0.35, gem: 0.3 } },
    atk2_draw: {
        views: {
            front: { upperArmL: { rot: 138 }, lowerArmL: { rot: 22 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 10 }, torso: { y: -0.5 } },
            back: { upperArmL: { rot: 138 }, lowerArmL: { rot: 22 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 10 }, torso: { y: -0.5 } },
            side: { ...sideArms(150, 2, 26, 6), torso: { rot: 5 } },
        },
        effects: { glow: 0.7, gem: 0.7 },
    },
    atk2_coil: {
        views: {
            front: { upperArmL: { rot: 160 }, lowerArmL: { rot: 30 }, weapon: { rot: 12 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 12 }, torso: { y: -1 } },
            back: { upperArmL: { rot: 160 }, lowerArmL: { rot: 30 }, weapon: { rot: 12 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 12 }, torso: { y: -1 } },
            side: { ...sideArms(172, -6, 34, 6), weapon: { rot: 14 }, torso: { rot: 8 } },
        },
        effects: { glow: 0.9, gem: 1 },
    },
    atk2_poise: {
        views: {
            front: { upperArmL: { rot: 164 }, lowerArmL: { rot: 36 }, weapon: { rot: 18 }, upperArmR: { rot: -12 }, lowerArmR: { rot: 14 }, torso: { y: -1.2 } },
            back: { upperArmL: { rot: 164 }, lowerArmL: { rot: 36 }, weapon: { rot: 18 }, upperArmR: { rot: -12 }, lowerArmR: { rot: 14 }, torso: { y: -1.2 } },
            side: { ...sideArms(178, -10, 40, 6), weapon: { rot: 20 }, torso: { rot: 10 } },
        },
        effects: { glow: 1, gem: 1, orb: 0.35 },
    },
    atk2_release: {
        views: {
            front: { upperArmL: { rot: -30 }, lowerArmL: { rot: -28 }, weapon: { rot: -10 }, upperArmR: { rot: -12 }, lowerArmR: { rot: 10 }, torso: { y: 1, rot: 3 } },
            back: { upperArmL: { rot: 150 }, lowerArmL: { rot: -10 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 8 }, torso: { y: -0.5, rot: -3 } },
            side: { ...sideArms(66, 10, 4, 8), weapon: { rot: -12 }, torso: { rot: -10 } },
        },
        effects: { glow: 1, burst: 1, gem: 1 },
    },
    atk2_follow: {
        views: {
            front: { upperArmL: { rot: -18 }, lowerArmL: { rot: -24 }, weapon: { rot: -6 }, upperArmR: { rot: -8 }, lowerArmR: { rot: 8 }, torso: { y: 0.6, rot: 2 } },
            back: { upperArmL: { rot: 120 }, lowerArmL: { rot: -6 }, upperArmR: { rot: -8 }, lowerArmR: { rot: 8 } },
            side: { ...sideArms(50, 4, 6, 6), weapon: { rot: -6 }, torso: { rot: -7 }, fxHand: { x: -4 } },
        },
        effects: { glow: 0.7, burst: 0.55, gem: 0.6 },
    },
    atk2_recover: {
        views: {
            front: { upperArmL: { rot: 0 }, lowerArmL: { rot: -14 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 8 } },
            back: { upperArmL: { rot: 30 }, lowerArmL: { rot: -6 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 8 } },
            side: { ...sideArms(24, 0, 10, 6), torso: { rot: -3 } },
        },
        effects: { glow: 0.45, burst: 0.2, gem: 0.35 },
    },
}

// Flat soles in the side view: a swung leg must not tip its heel or toe below the ground line.
for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = plantFeet(walkPose(index, WALK_FRAMES, JADIS_WALK_STYLE))
for (let index = 0; index < JADIS_CHANNEL_POSES; index++) poses[`cast_${index}`] = channel(index)

export const JADIS_POSES: PoseLibrary = poses

/**
 * Attacks: 18 ticks with the impact on tick 16, so they land at 5/6 of the attack like the last
 * frame of the spellcast row; at least two ticks of anticipation, then the impact and its
 * follow-through. Channel: 13 ticks at 14 fps, the length of the 13-frame shoot row loop.
 * Idle and walking keep the generic loops (the default LPC rows last as long).
 */
export const JADIS_CLIPS: readonly ClipDef[] = [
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
        frameRate: 18,
        frames: [
            { pose: "atk1_ready", hold: 2 },
            { pose: "atk1_spread", hold: 3 },
            { pose: "atk1_raise", hold: 4 },
            { pose: "atk1_charge", hold: 6 },
            { pose: "atk1_strike", impact: true },
            { pose: "atk1_follow" },
            { pose: "atk1_recover" },
        ],
    },
    {
        action: "attacking2",
        frameRate: 18,
        frames: [
            { pose: "atk2_ready", hold: 2 },
            { pose: "atk2_draw", hold: 4 },
            { pose: "atk2_coil", hold: 4 },
            { pose: "atk2_poise", hold: 5 },
            { pose: "atk2_release", impact: true },
            { pose: "atk2_follow" },
            { pose: "atk2_recover" },
        ],
    },
    {
        action: "casting",
        frameRate: 14,
        frames: Array.from({ length: JADIS_CHANNEL_POSES }, (_, index) => ({ pose: `cast_${index}`, hold: index === JADIS_CHANNEL_POSES - 1 ? 3 : 2 })),
    },
]

export const JADIS_SKIN: SkinDef = {
    name: "jadis",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        front: ["f-shadow", "f-aura-back", "f-hair-back", "f-boot-l", "f-boot-r", "f-skirt", "f-torso", ...wandArm("f"), ...armR("f"), "f-head", "f-hair", "f-crown", "f-orb", "f-burst", "f-aura-front"],
        // Facing away: what happens in front of Jadis is behind her on screen.
        back: ["b-shadow", "b-orb", "b-burst", "b-aura-back", "b-boot-l", "b-boot-r", "b-skirt", "b-torso", ...wandArm("b"), ...armR("b"), "b-hair", "b-crown", "b-aura-front"],
        // Far arm behind the dress, hair over the back, wand arm in front of everything.
        side: ["s-shadow", "s-aura-back", ...armR("s"), "s-boot-r", "s-boot-l", "s-skirt", "s-torso", "s-hair-back", "s-head", "s-hair", "s-crown", ...wandArm("s"), "s-orb", "s-burst", "s-aura-front"],
    },
    // Night-blue contour: the snow-white figure must not melt into a light floor.
    outline: { color: "#141c2b", alphaThreshold: 150 },
    palette: {
        outline: "#141c2b",
        gownLight: "#fbfdff",
        gown: "#d4dff0",
        gownDark: "#8d9fbf",
        fur: "#eef2f8",
        crystal: "#cdf3ff",
        crystalDark: "#5fb8e0",
        hairLight: "#fff8de",
        hair: "#e6d6a2",
        hairDark: "#aa955e",
        skin: "#ffffff",
        eyes: "#2f74a6",
        lips: "#c3162e",
        gold: "#d9a636",
        slipper: "#b9c5d9",
        frost: "#b4ecff",
    },
    clips: JADIS_CLIPS,
    // The tall ice crown would push the face into the lower half of the default crop: frame the crown,
    // the face and the fur collar instead (the corners stay clear).
    portrait: { crop: { x: 17, y: 6, size: 30 } },
}
