import type { PartDef, Pose, PoseLibrary, RigDef, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"
import { proportionedHumanoidRig } from "../rig/humanoid.ts"
import { DEFAULT_WALK_STYLE, frontArms, HUMANOID_CLIPS, layerPoses, plantFeet, sideArms, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"

const base = proportionedHumanoidRig("humanoid-antonio", { shoulder: 1, headDrop: -2, headForward: -3.5, arm: 2, hip: 1 })
const hinges = { jawL: { x: 28, y: 24 }, jawR: { x: 36, y: 24 } }
export const ANTONIO_RIG: RigDef = {
    ...base,
    bones: [...base.bones, { name: "jawL", parent: "head" }, { name: "jawR", parent: "head" }],
    joints: {
        front: { ...base.joints.front, ...hinges },
        back: { ...base.joints.back, ...hinges },
        side: { ...base.joints.side, jawL: { x: 25, y: 24 }, jawR: { x: 24, y: 23 } },
    },
}

const gait: WalkStyle = { ...DEFAULT_WALK_STYLE, stride: 33, knee: 36, lift: 3, bob: 0.8, pelvisSway: 2, armSwing: 30, frontArmSwing: 13, lean: -7, glow: 0 }

// Positive pitch drives the head toward the target. In profile the two pincers
// separate vertically instead of opening across the face.
function stance(pitch: number, spread: number, reach: number, gape: number, effects?: Pose["effects"]): Pose {
    return plantFeet({
        views: {
            front: { ...frontArms(spread, -spread - 22), torso: { y: pitch * 0.45 }, head: { y: pitch }, jawL: { rot: gape }, jawR: { rot: -gape } },
            back: { ...frontArms(spread, -spread - 22), torso: { y: -pitch }, head: { y: -pitch * 0.5 } },
            side: { ...sideArms(reach, reach - 18, 24, 30), torso: { rot: -5 - pitch * 5 }, head: { x: -pitch, rot: pitch * 6 }, jawL: { rot: -gape }, jawR: { rot: gape / 2 } },
        },
        effects,
    })
}

const rest = stance(0, 7, 9, 0)
const inhale = layerPoses(stance(-0.6, 10, 13, 6), { bones: { torso: { y: -0.6 }, head: { rot: 3 } } })
const gather = stance(-1, 25, 40, 25, { venom: 0.55 })
const pulse = stance(1, 38, 56, 37, { venom: 1, sparks: 1 })
const poses: Record<string, Pose> = {
    idle_0: rest, idle_1: inhale,
    atk1_ready: rest,
    atk1_windup: stance(-1, 42, -35, 8),
    atk1_charge: stance(-2, 66, -56, 12),
    atk1_strike: stance(2, -25, 76, 14, { slash: 1 }),
    atk1_follow: stance(1, -9, 51, 6, { slash: 0.35 }),
    atk1_recover: inhale,
    atk2_ready: rest,
    atk2_gather: gather,
    atk2_prep: stance(-2, 31, -18, 48, { venom: 0.75 }),
    atk2_release: stance(3, 8, -44, -8, { sparks: 1, venom: 1 }),
    atk2_recover: stance(1, 9, -10, 3, { venom: 0.3 }),
    cast_0: rest, cast_1: gather, cast_2: pulse,
    cast_3: layerPoses(pulse, { bones: { torso: { y: -1 }, head: { rot: -6 } } }),
    cast_4: gather, cast_5: inhale, cast_6: rest,
}
for (let i = 0; i < WALK_FRAMES; i++) {
    poses[`walk_${i}`] = plantFeet(layerPoses(walkPose(i, WALK_FRAMES, gait), {
        bones: { head: { rot: 4 * Math.cos(i * 2 * Math.PI / WALK_FRAMES) } },
        views: { side: sideArms(4, 4, 18, 18) },
    }))
}
export const ANTONIO_POSES: PoseLibrary = poses

const legs = ["footR", "shinR", "thighR", "footL", "shinL", "thighL", "pelvis"]
const near = ["upperArmL", "lowerArmL", "handL"]
const far = ["upperArmR", "lowerArmR", "handR"]
const parts: PartDef[] = []
function order(view: RigView, slots: string[]) {
    return ["shadow", ...slots, "venom", "sparks", "slash"].map(slot => {
        const id = `${view}-${slot}`
        const effect = ["slash", "venom", "sparks"].includes(slot) ? slot : undefined
        const bone = effect ? (slot === "slash" ? "fxHand" : "head") : slot
        parts.push({ id, view, bone, effect, layer: effect ? "fx" : slot === "shadow" ? "shadow" : "body" })
        return id
    })
}

export const ANTONIO_SKIN: SkinDef = {
    name: "antonio",
    sources: ["parts/chitin.svg", "parts/head.svg", "parts/fx.svg"],
    parts,
    drawOrder: {
        front: order("front", [...legs, "torso", "head", "jawR", "jawL", ...far, ...near]),
        back: order("back", [...legs, ...far, ...near, "head", "torso"]),
        side: order("side", [...far, ...legs, "torso", "jawR", "head", "jawL", ...near]),
    },
    outline: { color: "#060a08", alphaThreshold: 150 },
    palette: { chitin: "#141c16", highlight: "#526957", venom: "#8dff4a", outline: "#060a08" },
    // The generic idle doubles both holds and FPS. Keep the two original SVG frames here.
    clips: HUMANOID_CLIPS.map(clip => clip.action === "idle" ? { ...clip, frameRate: 3, frames: clip.frames.map(({ pose }) => ({ pose })) } : clip),
    portrait: { crop: { x: 15, y: 3, size: 34 } },
}
