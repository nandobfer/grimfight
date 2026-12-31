import type { PartDef, Pose, PoseLibrary, RigDef, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"
import { proportionedHumanoidRig } from "../rig/humanoid.ts"
import {
    DEFAULT_WALK_STYLE,
    frontArms,
    HUMANOID_CLIPS,
    layerPoses,
    plantFeet,
    sideArms,
    WALK_FRAMES,
    walkPose,
    type WalkStyle,
} from "../rig/poses.ts"

export const BOLOR_RIG = proportionedHumanoidRig("bolor", { shoulder: 2, headDrop: 1, headForward: -4, arm: 2, hip: 1 })
function heave(angle: number, bend: number, drop: number, bloom: number, sweep = 0): Pose {
    // As the torso drops, lift the hammer shoulder enough to plant its end above the soles.
    const lift = Math.max(0, drop)
    const arms = { ...frontArms(16, 6), upperArmL: { rot: angle, y: -lift }, lowerArmL: { rot: bend, x: sweep } }
    return plantFeet({
        bones: { torso: { y: drop }, head: { rot: -drop * 2 }, upperArmR: { rot: -12 - bloom * 24 } },
        views: {
            front: arms,
            back: { ...arms, handL: { y: -drop } },
            side: {
                ...sideArms(angle + 10, 10 - angle / 4, bend),
                upperArmL: { rot: angle + 10, y: -2 * lift },
                torso: { rot: -drop * 3, y: drop },
            },
        },
        effects: { bloom },
    })
}
const rest = heave(2, 0, 0, 0.22),
    breath = heave(6, -4, -1, 0.65),
    raised = heave(136, 25, -2, 0.55),
    planted = heave(-10, 5, 4, 1)
const poses: Record<string, Pose> = {
    idle_0: rest,
    idle_1: breath,
    atk1_ready: rest,
    atk1_windup: heave(66, 22, -1, 0.3),
    atk1_charge: raised,
    atk1_strike: heave(24, 12, 5, 1, 7),
    atk1_follow: planted,
    atk1_recover: breath,
    atk2_ready: rest,
    atk2_gather: heave(24, 6, -1, 0.4),
    atk2_prep: heave(-68, -15, 0, 0.45),
    atk2_release: heave(58, 24, 2, 0.9, 9),
    atk2_recover: heave(89, 8, 0, 0.45),
    cast_0: breath,
    cast_1: heave(71, 15, -2, 0.6),
    cast_2: planted,
    cast_3: heave(-8, 4, 3, 1),
    cast_4: heave(-6, 2, 2, 0.85),
    cast_5: breath,
    cast_6: rest,
}
const gait: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 24,
    knee: 30,
    lift: 2,
    bob: 1,
    pelvisSway: 1,
    armSwing: 10,
    frontArmSwing: 6,
    lean: -4,
    glow: 0,
}
for (let i = 0; i < WALK_FRAMES; i++)
    poses[`walk_${i}`] = plantFeet(
        layerPoses(walkPose(i, WALK_FRAMES, gait), {
            bones: { head: { rot: 4 * Math.cos((i * 2 * Math.PI) / WALK_FRAMES) } },
            effects: { bloom: 0.4 },
        }),
    )
export const BOLOR_POSES: PoseLibrary = poses

const legs = ["footR", "shinR", "thighR", "footL", "shinL", "thighL", "pelvis"]
const near = ["upperArmL", "lowerArmL", "handL"]
const far = ["upperArmR", "lowerArmR", "handR"]
const parts: PartDef[] = []
function order(view: RigView, slots: string[]) {
    return ["shadow", ...slots, "bloom"].map((slot) => {
        const id = `${view}-${slot}`
        const effect = slot === "bloom" ? slot : undefined
        const bone = effect ? "torso" : slot
        parts.push({ id, view, bone, effect, layer: effect ? "fx" : slot === "shadow" ? "shadow" : "body" })
        return id
    })
}

export const BOLOR_SKIN: SkinDef = {
    name: "bolor",
    sources: ["parts.svg"],
    parts,
    drawOrder: {
        front: order("front", [...legs, "torso", "head", ...far, ...near]),
        back: order("back", [...legs, ...far, ...near, "head", "torso"]),
        side: order("side", [...far, ...legs, "torso", "head", ...near]),
    },
    outline: { color: "#060a08", alphaThreshold: 150 },
    palette: { moss: "#546632", cap: "#753c86", spores: "#dbff63", outline: "#060a08" },
    // The generic idle doubles both holds and FPS. Keep the two original SVG frames here.
    clips: HUMANOID_CLIPS.map((clip) =>
        clip.action === "idle" ? { ...clip, frameRate: 3, frames: clip.frames.map(({ pose }) => ({ pose })) } : clip,
    ),
    portrait: { crop: { x: 4, y: 1, size: 56 } },
}
