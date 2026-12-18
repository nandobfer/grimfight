/** GRI-84. A quick, composed knife fighter. The floating dice are pose art;
 * the rolled value belongs to SoritaDiceFx and never enters the atlas. */
import { proportionedHumanoidRig } from "../rig/humanoid.ts"
import { layerPoses, plantFeet, sideArms, walkPose, WALK_FRAMES, type WalkStyle } from "../rig/poses.ts"
import type { BonePoseMap, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

export const SORITA_RIG = proportionedHumanoidRig("humanoid-sorita", { shoulder: -2.5, hip: -0.5, headDrop: -2 })

// The near hand in profile is on screen left. In the other views the knife is on screen right.
function parts(view: RigView): PartDef[] {
    const side = view === "side"
    const p = view[0]
    const body = (name: string, bone: string): PartDef => ({ id: `${p}-${name}`, bone, view, layer: "body" })
    const fx = (effect: string, bone = "fxAura"): PartDef => ({ id: `${p}-${effect}`, bone, view, layer: "fx", effect })
    const leg = (s: string) => [body(`thigh${s}`, `thigh${s}`), body(`shin${s}`, `shin${s}`), body(`boot${s}`, `foot${s}`)]
    const arm = (s: string) => [body(`sleeve${s}`, `upperArm${s}`), body(`cuff${s}`, `lowerArm${s}`), body(`hand${s}`, `hand${s}`)]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        ...leg("R"), ...leg("L"), ...arm(side ? "R" : "L"),
        body("tails", "pelvis"), body("coat", "torso"), body("head", "head"),
        ...arm(side ? "L" : "R"), body("dagger", side ? "handL" : "handR"),
        fx("pair"), fx("rune"), fx("six"), fx("sparks"), fx("slash", "root"), fx("burst", "root"),
    ]
}

const front = parts("front"), back = parts("back"), side = parts("side")
const order = (list: PartDef[]) => list.map(({ id }) => id)
const walk: WalkStyle = { stride: 29, knee: 28, bob: 1, lean: -5, armSwing: 13, frontArmSwing: 6, pelvisSway: 2, lift: 2, glow: 0 }

// Angles of the upper arm, elbow and absolute blade (zero points up).
type Grip = readonly [number, number, number]
function guard([upper, elbow, angle]: Grip, profile: boolean, lean: number, lift: number): BonePoseMap {
    const wrist = { rot: angle - upper - elbow - lean }
    return {
        torso: { rot: lean }, head: { rot: -lean * 0.6 },
        ...(profile ? { ...sideArms(upper, -38 - lift, elbow, -30 - lift * 0.45), handL: wrist }
            : { ...sideArms(19 + lift, upper, 32 + lift * 0.4, elbow), handR: wrist }),
    }
}

function stance(down: Grip, up: Grip, left: Grip, lean = 0, lift = 0): Pose {
    return { views: {
        front: guard(down, false, -lean / 3, lift), back: guard(up, false, lean / 3, lift),
        side: guard(left, true, lean, lift),
    } }
}

const rest = (lift = 0) => stance([-9,-12,39], [-9,-12,39], [32,38,-47], 0, lift)
const ready = layerPoses(rest(), { effects: { pair: 1 } })
const poses: Record<string, Pose> = {
    idle_0: ready,
    idle_1: layerPoses(ready, { bones: { torso: { y: -0.7 }, fxAura: { y: -1.5, rot: 3 } } }),
    draw: stance([-48,-20,60], [4,24,145], [-32,8,-12], 5),
    high: stance([-104,-22,9], [15,31,175], [-82,-32,22], 9),
    sweep: stance([-45,-16,60], [-53,-11,49], [94,41,-24], -3),
    cut: stance([-3,6,144], [-136,-9,6], [83,0,-98], -10),
    follow: stance([38,19,231], [-168,-19,-45], [36,4,-136], -7),
    recover: stance([13,10,102], [-76,-40,47], [9,12,-93], -2),
    coil: stance([-17,-64,53], [-12,20,112], [-41,48,-61], 6),
    pull: stance([-35,-78,104], [-49,64,72], [-64,87,-75], 9),
    thrust: stance([12,6,173], [-149,-10,-8], [90,1,-84], -12),
    recoil: stance([2,-37,140], [-112,-34,23], [72,25,-65], -5),
}
for (let i = 0; i < WALK_FRAMES; i++) {
    poses[`walk_${i}`] = plantFeet(layerPoses(walkPose(i, WALK_FRAMES, walk), ready,
        { bones: { fxAura: { y: Math.sin(i * Math.PI * 2 / WALK_FRAMES) } } }))
}
for (const name of ["cut", "thrust"]) {
    poses[name] = layerPoses(poses[name], { effects: { slash: name === "cut" ? 1 : 0.45, burst: 1 },
        views: { side: { thighL: { rot: 27 }, thighR: { rot: -22 } } } })
    poses[name] = plantFeet(poses[name])
}
for (const [i, lift] of [18, 39, 57, 68].entries()) {
    poses[`cast_${i}`] = layerPoses(rest(lift), {
        bones: { fxAura: { y: -i * 2, rot: 3 - i }, torso: { y: -i / 3 } },
        effects: { rune: (i + 1) / 4, six: i / 3, sparks: Math.max(0, (i - 1) / 2) },
    })
}
export const SORITA_POSES: PoseLibrary = poses
const frames = (...names: string[]) => names.map(pose => ({ pose }))
export const SORITA_SKIN: SkinDef = {
    name: "sorita",
    sources: ["parts/body.svg", "parts/head.svg", "parts/luck.svg"],
    parts: [...front, ...back, ...side],
    drawOrder: { front: order(front), back: order(back), side: order(side) },
    outline: { color: "#270e22", alphaThreshold: 150 },
    palette: { wine: "#75173e", rose: "#de5084", gold: "#ffcf60", silver: "#eaeaf4", skin: "#edac78" },
    portrait: { crop: { x: 20, y: 10, size: 24 } },
    clips: [
        { action: "idle", frameRate: 3, frames: frames("idle_0", "idle_1") },
        { action: "walking", frameRate: 10, frames: Array.from({ length: WALK_FRAMES }, (_, i) => ({ pose: `walk_${i}` })) },
        { action: "attacking1", frameRate: 12, frames: [ ...frames("idle_0", "draw", "high", "sweep"), { pose: "cut", impact: true }, ...frames("follow", "recover", "idle_1") ] },
        { action: "attacking2", frameRate: 12, frames: [ ...frames("idle_0", "coil", "pull"), { pose: "thrust", impact: true }, ...frames("recoil", "idle_1") ] },
        { action: "casting", frameRate: 8, frames: frames("cast_0", "cast_1", "cast_2", "cast_3", "cast_2", "cast_1", "cast_0") },
    ],
}
