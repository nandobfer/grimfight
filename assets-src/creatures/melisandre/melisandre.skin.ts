/**
 * Melisandre skin for the humanoid rig (GRI-74). Keeps the identity of `melisandre.svg`: the black
 * cloak open over a long red dress with a deep neckline, the high red collar with a ruby at the throat,
 * red sleeves over bare forearms, long dark hair parted in the middle, pale skin, dark eyes and red
 * lips, and her fire (casting shadow, fireball, ruby flare, flames). Art lives in ./parts/*.svg.
 *
 * Clips are the generic humanoid ones (SVG timing). Her poses layer her fire on the generic poses: the
 * first strike gathers a fireball and throws it (the fire-ball and fire-flame of the legacy row); the
 * second opens her arms wide while the ruby flares and flames leave her palms (ruby-flare and the large
 * fire-flame); the channel grows a fireball over her head while the halo of flames turns.
 */
import { HUMANOID_RIG } from "../rig/humanoid.ts"
import { CAST_FRAMES, castPose, frontArms, HUMANOID_CLIPS, HUMANOID_POSES, idlePose, layerPoses, plantFeet, sideArms, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/** Melisandre stands on the standard ground row: the shadow of `melisandre.svg` is at (32, 56). */
export const MELISANDRE_RIG = HUMANOID_RIG

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

/** Parts every view shares: shadows, halo, fire effects, limbs, cloak, dress and head. */
function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-fire-ring`, bone: "shadow", view, layer: "shadow", effect: "fire" },
        { id: `${p}-aura-back`, bone: "fxAura", view, layer: "fx", effect: "aura" },
        { id: `${p}-aura-front`, bone: "fxAura", view, layer: "fx", effect: "aura" },
        { id: `${p}-orb`, bone: "fxHand", view, layer: "fx", effect: "orb" },
        { id: `${p}-trail`, bone: "fxHand", view, layer: "fx", effect: "trail" },
        { id: `${p}-flame`, bone: "fxHand", view, layer: "fx", effect: "flame" },
        { id: `${p}-core`, bone: "fxHand", view, layer: "fx", effect: "core" },
        { id: `${p}-ruby`, bone: "torso", view, layer: "fx", effect: "ruby" },
        { id: `${p}-cloak`, bone: "torso", view, layer: "body" },
        { id: `${p}-boot-l`, bone: "footL", view, layer: "body" },
        { id: `${p}-boot-r`, bone: "footR", view, layer: "body" },
        { id: `${p}-skirt`, bone: "pelvis", view, layer: "body" },
        { id: `${p}-torso`, bone: "torso", view, layer: "body" },
        { id: `${p}-upperarm-l`, bone: "upperArmL", view, layer: "body" },
        { id: `${p}-forearm-l`, bone: "lowerArmL", view, layer: "body" },
        { id: `${p}-hand-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-glow-l`, bone: "handL", view, layer: "fx", effect: "glow" },
        { id: `${p}-fire-l`, bone: "handL", view, layer: "fx", effect: "burst" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-glow-r`, bone: "handR", view, layer: "fx", effect: "glow" },
        { id: `${p}-fire-r`, bone: "handR", view, layer: "fx", effect: "burst" },
        { id: `${p}-head`, bone: "head", view, layer: "body" },
        { id: `${p}-hair`, bone: "head", view, layer: "body" },
    ]
}

const parts: PartDef[] = [...commonParts("front"), ...commonParts("back"), ...commonParts("side")]

export const MELISANDRE_SKIN_PARTS = parts

const armL = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-hand-l`, `${p}-glow-l`, `${p}-fire-l`]
const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hand-r`, `${p}-glow-r`, `${p}-fire-r`]

/** A sorceress's glide under a long dress: short stride, little bounce, a sway of the hips. */
export const MELISANDRE_WALK_STYLE: WalkStyle = {
    stride: 18,
    knee: 20,
    bob: 0.7,
    lean: -2,
    armSwing: 10,
    frontArmSwing: 4,
    pelvisSway: 3,
    lift: 1.2,
    glow: 0,
}

/** The fireball (`fxHand`) over the head while she channels, per view (offsets from its rest joint). */
const OVERHEAD: Readonly<Record<RigView, { x: number; y: number }>> = {
    front: { x: 0, y: -33 },
    back: { x: 0, y: -6 },
    side: { x: 11, y: -24 },
}

function overhead(scale: number, rot = 0): Pose {
    const focus = (view: RigView): BonePoseMap => ({ fxHand: { ...OVERHEAD[view], rot, sx: scale, sy: scale } })
    return { views: { front: focus("front"), back: focus("back"), side: focus("side") } }
}

/** Arms opened wide (the cast arms of `melisandre.svg`), reaching toward the target in profile. */
function openArms(upper: number, lower: number, near: number, far: number, torso: BonePoseMap["torso"] = {}): Pose {
    return {
        views: {
            front: { ...frontArms(upper, lower), torso },
            back: { ...frontArms(upper, lower), torso },
            side: { ...sideArms(near, far, 8, 6), torso: { ...torso, rot: (torso?.rot ?? 0) - 4 } },
        },
    }
}

const fire = (intensity: number): Pose => ({ effects: { fire: intensity } })

const poses: Record<string, Pose> = { ...HUMANOID_POSES }

// No fire on her hands at rest, as in the legacy idle and walking rows.
poses.idle_0 = idlePose(0, 0)
poses.idle_1 = idlePose(1, 0)
for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = plantFeet(walkPose(index, WALK_FRAMES, MELISANDRE_WALK_STYLE))

// First strike: the generic bolt thrust, gathering a fireball over the casting shadow of the legacy row.
// On the impact tick the fireball streaks toward the target; the next tick holds the strike without the
// streak, then the faint flame of the legacy row lingers while she recovers.
for (const name of ["atk1_ready", "atk1_windup", "atk1_charge", "atk1_strike", "atk1_follow", "atk1_recover"]) {
    poses[name] = layerPoses(HUMANOID_POSES[name], fire(name === "atk1_ready" || name === "atk1_recover" ? 0.5 : 1), {
        effects: { trail: name === "atk1_strike" ? 1 : 0, flame: name === "atk1_follow" ? 0.7 : name === "atk1_recover" ? 0.35 : 0 },
    })
}
poses.atk1_strike_after = layerPoses(HUMANOID_POSES.atk1_strike, fire(1), { effects: { trail: 0, orb: 0.7, flame: 0.5 } })

// Second strike: the ruby at her throat flares while her arms open wide, and flames leave her palms.
poses.atk2_ready = layerPoses(openArms(20, -4, 10, 6), { effects: { glow: 0.45, ruby: 0.35, fire: 0.5 } })
poses.atk2_gather = layerPoses(openArms(64, 8, 34, 26, { y: -0.5 }), { effects: { glow: 0.8, ruby: 0.75, fire: 1 } })
poses.atk2_prep = layerPoses(openArms(96, 14, 58, 48, { y: -1 }), { effects: { glow: 1, ruby: 1, burst: 0.45, fire: 1 } })
poses.atk2_release = layerPoses(openArms(104, 18, 84, 74, { y: -1.5 }), { effects: { glow: 1, ruby: 1, burst: 1, fire: 1 } })
poses.atk2_recover = layerPoses(openArms(40, -4, 26, 16), { effects: { glow: 0.5, ruby: 0.4, burst: 0.3, fire: 0.5 } })

// Channel: a fireball grows over her raised hands and burns down, as the legacy casting row grows and
// fades its fireball, while the halo of flames turns.
for (let index = 0; index < CAST_FRAMES; index++) {
    const growth = index / (CAST_FRAMES - 1)
    poses[`cast_${index}`] = layerPoses(castPose(index, CAST_FRAMES), overhead(0.75 + 0.5 * growth, 30 * index), {
        effects: { core: 1 - 0.4 * growth, ruby: 0.5, fire: 1 },
    })
}

export const MELISANDRE_POSES: PoseLibrary = poses

/**
 * The generic clips (holds and impacts on the timing of the standard SVG creatures), except the first
 * strike: its two-tick strike hold is split into the impact tick with the streak and a tick without it,
 * so the impact frame and the eight ticks stay the same.
 */
export const MELISANDRE_CLIPS: readonly ClipDef[] = HUMANOID_CLIPS.map((clip) =>
    clip.action !== "attacking1"
        ? clip
        : {
              ...clip,
              frames: clip.frames.flatMap((frame) =>
                  frame.pose === "atk1_strike" ? [{ pose: "atk1_strike", impact: true }, ...((frame.hold ?? 1) > 1 ? [{ pose: "atk1_strike_after", hold: (frame.hold ?? 1) - 1 }] : [])] : [frame]
              ),
          }
)

export const MELISANDRE_SKIN: SkinDef = {
    name: "melisandre",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        front: ["f-shadow", "f-fire-ring", "f-aura-back", "f-cloak", "f-boot-l", "f-boot-r", "f-skirt", "f-torso", "f-ruby", ...armL("f"), ...armR("f"), "f-head", "f-hair", "f-trail", "f-orb", "f-flame", "f-core", "f-aura-front"],
        // Facing away: the cloak behind the dress as in the legacy back row; the ruby flares at her throat,
        // behind the hair; the fire she throws is drawn over her hair, as the legacy up row draws its
        // fireball over the figure.
        back: ["b-shadow", "b-fire-ring", "b-aura-back", "b-cloak", "b-boot-l", "b-boot-r", "b-skirt", "b-torso", "b-ruby", ...armL("b"), ...armR("b"), "b-head", "b-hair", "b-trail", "b-orb", "b-flame", "b-core", "b-aura-front"],
        // Far arm and far shoe behind the dress, hair down her back, near arm over everything.
        side: ["s-shadow", "s-fire-ring", "s-aura-back", "s-cloak", ...armR("s"), "s-boot-r", "s-boot-l", "s-skirt", "s-torso", "s-ruby", "s-head", "s-hair", ...armL("s"), "s-trail", "s-orb", "s-flame", "s-core", "s-aura-front"],
    },
    outline: { color: "#1a0508", alphaThreshold: 150 },
    palette: {
        outline: "#1a0508",
        cloak: "#111115",
        cloakLight: "#34343f",
        dressLight: "#e01a1a",
        dress: "#a00000",
        dressDark: "#500000",
        sleeve: "#cc0000",
        skin: "#ffddcc",
        skinShade: "#d9a990",
        hair: "#1a1a20",
        eyes: "#331111",
        lips: "#cc3333",
        ruby: "#ff0000",
        shoes: "#1a1012",
        fire: "#ff5722",
        fireCore: "#ffed4a",
    },
    clips: MELISANDRE_CLIPS,
    // The cloak flares toward the bottom corners of the default crop: a wider square, clear of it.
    portrait: { crop: { x: 14, y: 10, size: 36 } },
}
