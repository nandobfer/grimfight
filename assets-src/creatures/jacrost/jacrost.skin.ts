/**
 * Jacrost skin for the humanoid rig (GRI-73). Keeps the identity of `jacrost.svg`: spiky white hair,
 * pale skin, pearl-white tunic with blue-grey shading and open sleeves, gold belt, blue-grey legs,
 * brown shoes, and cyan frost magic (casting shadow, gathered bolt, ice burst). Art lives in
 * ./parts/*.svg.
 *
 * Clips are the generic humanoid ones (SVG timing). Jacrost's poses layer his frost on the generic
 * poses: the first strike gathers a frost bolt and thrusts it (the beam and ball of the legacy row);
 * the second raises a large orb over his head with both hands and brings it down as an ice burst;
 * the channel grows the orb over his head while the halo turns.
 */
import { HUMANOID_FEET, HUMANOID_RIG } from "../rig/humanoid.ts"
import { CAST_FRAMES, castPose, frontArms, HUMANOID_CLIPS, HUMANOID_POSES, layerPoses, plantFeet, restArms, sideArms, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Point, Pose, PoseLibrary, RigDef, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/**
 * How far below the other humanoids Jacrost stands: the shadow of `jacrost.svg` (its ground contact)
 * is 2 px lower than the standard SVG creatures'. The part art is authored over the standard rest
 * pose and moved by the same amount in the part files (`translate(0 2)` on every part).
 */
export const JACROST_GROUND_DROP = 2

/** Ground contact of `jacrost.svg`: the center of its shadow. */
export const JACROST_FEET: Point = { x: HUMANOID_FEET.x, y: HUMANOID_FEET.y + JACROST_GROUND_DROP }

function loweredRig(rig: RigDef, drop: number): RigDef {
    const lower = (view: RigView) => Object.fromEntries(Object.entries(rig.joints[view]).map(([bone, joint]) => [bone, { x: joint.x, y: joint.y + drop }]))
    return { ...rig, name: "humanoid-jacrost", joints: { front: lower("front"), back: lower("back"), side: lower("side") } }
}

/** The humanoid rig standing on the ground row of `jacrost.svg`. */
export const JACROST_RIG = loweredRig(HUMANOID_RIG, JACROST_GROUND_DROP)

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

/** Parts every view shares: shadows, halo, frost effects, limbs, tunic and head. */
function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-frost-ring`, bone: "shadow", view, layer: "shadow", effect: "frost" },
        { id: `${p}-aura-back`, bone: "fxAura", view, layer: "fx", effect: "aura" },
        { id: `${p}-aura-front`, bone: "fxAura", view, layer: "fx", effect: "aura" },
        { id: `${p}-orb`, bone: "fxHand", view, layer: "fx", effect: "orb" },
        { id: `${p}-burst`, bone: "fxHand", view, layer: "fx", effect: "burst" },
        { id: `${p}-crown`, bone: "fxHand", view, layer: "fx", effect: "crown" },
        { id: `${p}-beam`, bone: "fxHand", view, layer: "fx", effect: "beam" },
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
        { id: `${p}-head`, bone: "head", view, layer: "body" },
        { id: `${p}-hair`, bone: "head", view, layer: "body" },
    ]
}

const parts: PartDef[] = [...commonParts("front"), ...commonParts("back"), ...commonParts("side")]

export const JACROST_SKIN_PARTS = parts

const armL = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-hand-l`, `${p}-glow-l`]
const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hand-r`, `${p}-glow-r`]

/** A light caster's walk: shorter stride and arm swing than Dranho's glide. */
export const JACROST_WALK_STYLE: WalkStyle = {
    stride: 22,
    knee: 24,
    bob: 0.9,
    lean: -2,
    armSwing: 14,
    frontArmSwing: 5,
    pelvisSway: 2,
    lift: 1.4,
    glow: 0.15,
}

/** The frost focus (`fxHand`) over the head, per view (offsets from its rest joint). */
const OVERHEAD: Readonly<Record<RigView, { x: number; y: number }>> = {
    front: { x: 0, y: -33 },
    back: { x: 0, y: -6 },
    side: { x: 11, y: -24 },
}

function overhead(scale: number, rot = 0): Pose {
    const focus = (view: RigView): BonePoseMap => ({ fxHand: { ...OVERHEAD[view], rot, sx: scale, sy: scale } })
    return { views: { front: focus("front"), back: focus("back"), side: focus("side") } }
}

/** Both hands raised toward the orb over the head. */
function raisedArms(upper: number, lower: number, torsoY: number): Pose {
    return {
        views: {
            front: { ...frontArms(upper, lower), torso: { y: torsoY } },
            back: { ...frontArms(upper, lower), torso: { y: torsoY } },
            side: { ...sideArms(upper - 6, upper - 16, lower, lower - 4), torso: { y: torsoY, rot: 4 } },
        },
    }
}

const frost = (intensity: number): Pose => ({ effects: { frost: intensity } })

const poses: Record<string, Pose> = { ...HUMANOID_POSES }

for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = plantFeet(walkPose(index, WALK_FRAMES, JACROST_WALK_STYLE))

// First strike: the generic bolt thrust, over the cyan casting shadow of the legacy row. On the impact
// tick the frost beam of `jacrost.svg` leaves toward the target; on the next tick the legacy row already
// shows the ball alone, so the strike is held there without the beam (`atk1_strike_after`).
for (const name of ["atk1_ready", "atk1_windup", "atk1_charge", "atk1_strike", "atk1_follow", "atk1_recover"]) {
    poses[name] = layerPoses(HUMANOID_POSES[name], frost(name === "atk1_ready" || name === "atk1_recover" ? 0.6 : 1), { effects: { beam: name === "atk1_strike" ? 1 : 0 } })
}
poses.atk1_strike_after = layerPoses(HUMANOID_POSES.atk1_strike, frost(1), { effects: { beam: 0 } })

// Second strike: a large orb raised over the head, then brought down as an ice burst.
poses.atk2_ready = { views: restArms, effects: { glow: 0.45, frost: 0.6 } }
poses.atk2_gather = layerPoses(raisedArms(124, 30, -1), overhead(1.05), { effects: { glow: 0.85, crown: 0.75, frost: 1 } })
poses.atk2_prep = layerPoses(raisedArms(148, 22, -2), overhead(1.4), { effects: { glow: 1, crown: 1, frost: 1 } })
poses.atk2_release = {
    bones: { fxHand: { sx: 1.15, sy: 1.15 } },
    views: {
        front: { ...frontArms(-22, -34), torso: { y: 1.5 } },
        back: { ...frontArms(150, 10), torso: { y: -0.5 } },
        side: { ...sideArms(82, 70, 6, 6), torso: { rot: -9 } },
    },
    effects: { glow: 1, burst: 1, frost: 1 },
}
poses.atk2_recover = {
    views: {
        front: frontArms(10, -10),
        back: frontArms(30, -4),
        side: { ...sideArms(24, 12, 10, 8), torso: { rot: -2 } },
    },
    effects: { glow: 0.6, burst: 0.35, frost: 0.6 },
}

// Channel: the orb grows over the raised hands while the halo turns (casting row of jacrost.svg).
for (let index = 0; index < CAST_FRAMES; index++) {
    const growth = index / (CAST_FRAMES - 1)
    poses[`cast_${index}`] = layerPoses(castPose(index, CAST_FRAMES), overhead(0.6 + 0.6 * growth, 40 * index), {
        effects: { crown: 0.55 + 0.45 * growth, burst: index % 2 === 0 ? 0.5 : 0, frost: 1 },
    })
}

export const JACROST_POSES: PoseLibrary = poses

/**
 * The generic clips (holds and impacts on the timing of the standard SVG creatures), except the first
 * strike: its two-tick strike hold is split into the impact tick with the beam and a tick without it,
 * so the impact frame and the eight ticks stay the same.
 */
export const JACROST_CLIPS: readonly ClipDef[] = HUMANOID_CLIPS.map((clip) =>
    clip.action !== "attacking1"
        ? clip
        : {
              ...clip,
              frames: clip.frames.flatMap((frame) =>
                  frame.pose === "atk1_strike" ? [{ pose: "atk1_strike", impact: true }, ...((frame.hold ?? 1) > 1 ? [{ pose: "atk1_strike_after", hold: (frame.hold ?? 1) - 1 }] : [])] : [frame]
              ),
          }
)

export const JACROST_SKIN: SkinDef = {
    name: "jacrost",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        front: ["f-shadow", "f-frost-ring", "f-aura-back", "f-boot-l", "f-boot-r", "f-skirt", "f-torso", ...armL("f"), ...armR("f"), "f-head", "f-hair", "f-beam", "f-orb", "f-burst", "f-crown", "f-aura-front"],
        // Facing away: what happens in front of Jacrost is behind him on screen; the orb over his head is not.
        back: ["b-shadow", "b-frost-ring", "b-beam", "b-orb", "b-burst", "b-aura-back", "b-boot-l", "b-boot-r", "b-skirt", "b-torso", ...armL("b"), ...armR("b"), "b-head", "b-hair", "b-crown", "b-aura-front"],
        // Far arm and far shoe behind the tunic, near arm over the head.
        side: ["s-shadow", "s-frost-ring", "s-aura-back", ...armR("s"), "s-boot-r", "s-boot-l", "s-skirt", "s-torso", "s-head", "s-hair", ...armL("s"), "s-beam", "s-orb", "s-burst", "s-crown", "s-aura-front"],
    },
    outline: { color: "#1a2b3c", alphaThreshold: 150 },
    palette: {
        outline: "#1a2b3c",
        tunicLight: "#ffffff",
        tunic: "#e6f0fa",
        tunicDark: "#b8d0e6",
        trim: "#8aa8c7",
        gold: "#f0ca75",
        goldBack: "#d4ad5b",
        skin: "#ffe0cc",
        skinShade: "#d9a58a",
        hair: "#ffffff",
        eyes: "#1a2b3c",
        shoes: "#5c4033",
        frost: "#00ffff",
        frostDeep: "#0066ff",
    },
    clips: JACROST_CLIPS,
    // The open sleeves reach the bottom corners of the default crop: a wider square, clear of them.
    portrait: { crop: { x: 14, y: 7 + JACROST_GROUND_DROP, size: 36 } },
}
