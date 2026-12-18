import { HUMANOID_RIG } from "../rig/humanoid.ts"
import { DEFAULT_WALK_STYLE, HUMANOID_CLIPS, HUMANOID_POSES, layerPoses, plantFeet, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

export const SAULO_RIG = HUMANOID_RIG

// The hose and cylinder ride the same spine. Keep the filter seated in the hose
// even when leaning into a stride: the mask turns only slightly relative to it.
const posture: Pose = {
    views: {
        front: { torso: { rot: -4 }, head: { rot: 3 } },
        back: { torso: { rot: -5 }, head: { rot: 2 } },
        side: { torso: { rot: -12 }, head: { rot: 4 } },
    },
}

const gait: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 34, knee: 38, lift: 2.7, bob: 1.25, lean: -4,
    armSwing: 34, frontArmSwing: 14, pelvisSway: 4, glow: 0,
}

function stride(index: number): Pose {
    const phase = (2 * Math.PI * index) / WALK_FRAMES
    const swing = Math.sin(phase)
    const pitch = 2 * Math.cos(2 * phase)
    return layerPoses(walkPose(index, WALK_FRAMES, gait), {
        views: {
            side: { torso: { rot: pitch }, lowerArmL: { rot: 28 }, lowerArmR: { rot: 28 } },
            front: { torso: { rot: -2 * swing }, handL: { y: -2 * swing }, handR: { y: 2 * swing } },
            back: { torso: { rot: 2 * swing }, handL: { y: 2 * swing }, handR: { y: -2 * swing } },
        },
    })
}

// Preserve the standard SVG ticks (including holds) and impact flags. Vapor is
// baked into the pose, never a runtime emitter or a draw from the combat RNG.
const phases = ["mistA", "mistB", "mistC"]
function withVapor(clips: readonly ClipDef[], base: PoseLibrary) {
    const poses: Record<string, Pose> = {}
    const animated = clips.map(clip => ({
        ...clip,
        frames: clip.frames.map((frame, index) => {
            // Pressure builds to a single peak and vents in reverse. Return to
            // the exact resting stance between strikes so the packer shares it.
            const tick = clip.action === "casting" ? Math.min(index, clip.frames.length - 1 - index) : index
            const key = clip.frames[tick].pose
            const source = sharedStances[key] ?? key
            const phase = phases[source === "idle_1" ? 1 : tick % phases.length]
            const pose = `${source}@${phase}`
            const motion = clip.action === "walking" ? stride(index) : base[source]
            poses[pose] = plantFeet(layerPoses(posture, motion, { effects: { [phase]: 1 } }))
            return { ...frame, pose }
        }),
    }))
    return { poses, clips: animated }
}

const sharedStances: Record<string, string> = {
    atk1_ready: "idle_0", atk2_ready: "idle_0", atk1_recover: "idle_1",
    cast_0: "idle_0", cast_1: "atk1_windup",
}
const animation = withVapor(HUMANOID_CLIPS, HUMANOID_POSES)
export const SAULO_POSES: PoseLibrary = animation.poses

const legs = ["footR", "shinR", "thighR", "footL", "shinL", "thighL", "pelvis"]
const near = ["upperArmL", "lowerArmL", "handL"]
const far = ["upperArmR", "lowerArmR", "handR"]
const parts: PartDef[] = []
function viewParts(view: RigView, order: string[]): string[] {
    const effects: Record<string, string> = { mistA: "torso", mistB: "torso", mistC: "torso", aura: "fxAura", orb: "fxHand", burst: "fxHand" }
    return ["shadow", "aura", ...order, ...phases, "orb", "burst"].map(slot => {
        const id = `${view}-${slot}`
        const bone = effects[slot] ?? (slot === "tank" || slot === "hose" ? "torso" : slot)
        parts.push({ id, view, bone, layer: effects[slot] ? "fx" : slot === "shadow" ? "shadow" : "body", effect: effects[slot] ? slot : undefined })
        return id
    })
}

const drawOrder = {
    front: viewParts("front", [...legs, "tank", "torso", ...far, ...near, "head", "hose"]),
    back: viewParts("back", [...legs, "torso", ...far, ...near, "head", "hose", "tank"]),
    side: viewParts("side", [...far, ...legs, "torso", "tank", "head", "hose", ...near]),
}

export const SAULO_SKIN: SkinDef = {
    name: "saulo",
    sources: ["parts/suit.svg", "parts/equipment.svg", "parts/fx.svg"],
    parts, drawOrder,
    outline: { color: "#070e10", alphaThreshold: 150 },
    palette: { outline: "#070e10", suit: "#283236", lens: "#42575e", skin: "#d8d8cb", poison: "#87ef39" },
    clips: animation.clips,
    portrait: { crop: { x: 13, y: 3, size: 38 } },
}
