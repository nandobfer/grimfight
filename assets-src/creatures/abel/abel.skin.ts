import type { PartDef, Pose, PoseLibrary, RigDef, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"
import { solveSkeleton } from "../../../scripts/creature-rig/skeleton.ts"
import { HUMANOID_FEET, proportionedHumanoidRig } from "../rig/humanoid.ts"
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

const body = proportionedHumanoidRig("abel", { shoulder: 2, headDrop: 1, headForward: -4, arm: 2, hip: 1 })
const joints = (view:RigView) => ({ ...body.joints[view], tether:{x:14,y:44}, weapon:{x:10,y:51} })
export const ABEL_RIG: RigDef = {
    ...body, bones:[...body.bones,{name:"tether",parent:"root"},{name:"weapon",parent:"root"}],
    joints:{front:joints("front"),back:joints("back"),side:joints("side")},
}
function heave(angle: number, bend: number, drop: number, light: number, sweep = 0): Pose {
    // As the torso drops, lift the hammer shoulder enough to plant its end above the soles.
    const lift = Math.max(0, drop)
    const arms = { ...frontArms(16, 6), upperArmL: { rot: angle, y: -lift }, lowerArmL: { rot: bend, x: sweep } }
    return plantFeet({
        bones: { torso: { y: drop }, head: { rot: -drop * 2 }, upperArmR: { rot: -12 - light * 24 } },
        views: {
            front: arms,
            back: { ...arms, handL: { y: -drop } },
            side: {
                ...sideArms(angle + 10, 10 - angle / 4, bend),
                upperArmL: { rot: angle + 10, y: -2 * lift },
                torso: { rot: -drop * 3, y: drop },
            },
        },
        effects: { light },
    })
}
const rest = heave(2, 0, 0, 0.22),
    breath = heave(6, -4, -1, 0.65),
    raised = heave(90, 10, -2, 0.55),
    planted = heave(-10, 5, 4, 1)
const poses: Record<string, Pose> = {
    idle_0: rest,
    idle_1: breath,
    atk1_ready: rest,
    atk1_windup: heave(66, 22, -1, 0.3),
    atk1_charge: raised,
    atk1_strike: heave(78, 5, 2, 1, -6),
    atk1_follow: planted,
    atk1_recover: breath,
    atk2_ready: rest,
    atk2_gather: heave(24, 6, -1, 0.4),
    atk2_prep: heave(145, 18, 0, 0.45),
    atk2_release: heave(48, 0, 4, 1, -7),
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
    bob: 0,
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
            effects: { light: 0.4 },
        }),
    )
// The iron ball follows a delayed arc. Only the links stretch between it and the wrist.
for (const [id, pose] of Object.entries(poses)) {
    const views: Pose["views"] = {}
    for (const view of ["front","back","side"] as const) {
        const world = solveSkeleton(ABEL_RIG,pose,view)
        const [,,,,x,y] = world.get("handL")!
        const side = view === "side", down = view === "front"
        const arc:Record<string,number[]> = {
            atk1_windup:[18,49], atk1_charge:[-5,38], atk1_strike:side?[-23,35]:[6,down?70:-7],
            atk1_follow:[-4,53], atk2_gather:[-5,28], atk2_prep:[24,-12],
            atk2_release:side?[-18,55]:[26,down?78:-16], atk2_recover:[-4,46],
            cast_1:[-3,22],cast_2:[35,31],cast_3:[43,39],cast_4:[17,48],
        }
        const swing = id.startsWith("walk_") ? 5*Math.sin(Number(id.slice(5))*2*Math.PI/WALK_FRAMES) : id==="idle_1" ? -3 : 0
        const [bx, arcY] = arc[id] ?? [x-(side?17:10)+swing,y+7]
        // Leave room for the rotated iron spikes and their outline above the planted soles.
        const by = Math.min(arcY, HUMANOID_FEET.y - 11)
        views[view]={ ...pose.views?.[view], weapon:{x:bx-10,y:by-51,rot:swing*6},
            tether:{x:x-14,y:y-44,rot:Math.atan2(by-y,bx-x)*180/Math.PI,sx:Math.hypot(by-y,bx-x)/28} }
    }
    poses[id]={...pose,views}
}
export const ABEL_POSES: PoseLibrary = poses

const legs = ["footR", "shinR", "thighR", "footL", "shinL", "thighL", "pelvis"]
const near = ["upperArmL", "lowerArmL", "handL", "tether", "weapon"]
const far = ["upperArmR", "lowerArmR", "handR"]
const parts: PartDef[] = []
function order(view: RigView, slots: string[]) {
    return ["shadow", ...slots, "light"].map((slot) => {
        const id = `${view}-${slot}`
        const effect = slot === "light" ? slot : undefined
        const bone = effect ? "torso" : slot
        parts.push({ id, view, bone, effect, layer: effect ? "fx" : slot === "shadow" ? "shadow" : "body" })
        return id
    })
}

export const ABEL_SKIN: SkinDef = {
    name: "abel",
    sources: ["parts.svg"],
    parts,
    drawOrder: {
        front: order("front", [...legs, "torso", "head", ...far, ...near]),
        back: order("back", [...legs, ...far, ...near, "head", "torso"]),
        side: order("side", [...far, ...legs, "torso", "head", ...near]),
    },
    outline: { color: "#060a08", alphaThreshold: 150 },
    palette: { blood: "#96172b", ivory: "#fff2d2", gold: "#ffc348", outline: "#060a08" },
    // The generic idle doubles both holds and FPS. Keep the two original SVG frames here.
    clips: HUMANOID_CLIPS.map((clip) =>
        clip.action === "idle" ? { ...clip, frameRate: 3, frames: clip.frames.map(({ pose }) => ({ pose })) } : clip,
    ),
    portrait: { crop: { x: 4, y: 1, size: 56 } },
}
