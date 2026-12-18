import { armedRig, proportionedHumanoidRig } from "../rig/humanoid.ts"
import { idlePose, layerPoses, plantFeet, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

// Broad shoulders, visible neck and a low guard. The shield, its contact edge and
// the gem share the hand's weapon pivot, including when the wrist turns.
export const EDNO_RIG = armedRig(proportionedHumanoidRig("humanoid-edno", { shoulder: 1, headDrop: -2, arm: 1 }))

const bones = {
    shadow: "shadow", thighL: "thighL", thighR: "thighR", shinL: "shinL", shinR: "shinR",
    bootL: "footL", bootR: "footR", coat: "pelvis", torso: "torso", head: "head", hair: "head",
    sleeveL: "upperArmL", sleeveR: "upperArmR", cuffL: "lowerArmL", cuffR: "lowerArmR",
    fistL: "handL", fistR: "handR", shield: "weapon", impact: "weapon", rune: "weapon", spark: "weapon",
}
type Slot = keyof typeof bones
const legs: Slot[] = ["thighR", "shinR", "bootR", "thighL", "shinL", "bootL", "coat"]
const free: Slot[] = ["sleeveR", "cuffR", "fistR"]
const guard: Slot[] = ["sleeveL", "cuffL", "fistL"]
const magic: Slot[] = ["rune", "spark", "impact"]
const parts: PartDef[] = []
function order(view: RigView, slots: Slot[]) {
    return slots.map((slot) => {
        const id = `${view}-${slot}`
        const part = { id, view, bone: bones[slot] }
        parts.push(magic.includes(slot) ? { ...part, layer: "fx", effect: slot } : { ...part, layer: slot === "shadow" ? "shadow" : "body" })
        return id
    })
}

// reach < 0 draws the shield back; lift raises it for the spell. Counter-rotate
// the wrist in profile so the rim stays upright as the elbow unfolds.
function brace(reach: number, lift = 0, impact = 0): Pose {
    const elbow = 33 + 18 * reach + 15 * lift
    const forearm = 29 + 12 * lift
    // Rear view: fold the elbow to drive the grip up, keeping the shield upright.
    const rearArm = -20 + 34 * Math.max(0, reach)
    const rearForearm = 105 + 45 * reach + 12 * lift
    return plantFeet({
        bones: { torso: { y: -lift }, head: { y: -1.2, rot: -3 * reach } },
        views: {
            front: {
                torso: { rot: 6 * reach, x: 1.5 * reach }, upperArmL: { rot: -12 - 22 * reach },
                lowerArmL: { rot: -16 - 14 * reach }, weapon: { rot: 24 + 42 * reach, y: -1 - 2 * lift },
                upperArmR: { rot: -12 * reach }, thighL: { x: -reach },
            },
            back: {
                torso: { rot: -5 * reach }, upperArmL: { rot: rearArm }, lowerArmL: { rot: rearForearm },
                weapon: { rot: -rearArm - rearForearm - 2 - 3 * reach }, upperArmR: { rot: 14 * reach },
            },
            side: {
                torso: { x: -3 * reach, rot: -7 * reach }, upperArmL: { rot: elbow }, lowerArmL: { rot: forearm },
                weapon: { rot: -elbow - forearm + 9 * reach }, upperArmR: { rot: -19 - 25 * reach },
                thighL: { rot: 16 * reach }, thighR: { rot: -13 * reach },
            },
        },
        effects: { impact },
    })
}

const style: WalkStyle = { stride: 24, knee: 28, bob: 0.6, lean: -2, armSwing: 5, frontArmSwing: 3, pelvisSway: 1.5, lift: 1.7, glow: 0 }
const poses: Record<string, Pose> = {
    idle_0: layerPoses(idlePose(0, 0, {}), brace(0)),
    idle_1: layerPoses(idlePose(-0.8, 0, {}), brace(0.04)),
    draw: brace(-0.42), coil: brace(-0.85), drive: brace(0.28), bash: brace(1, 0, 1),
    follow: brace(0.83, 0, 0.48),
    jab: brace(0.78, 0.9, 1), recoil: brace(0.52, 0.6, 0.38),
}
for (let i = 0; i < WALK_FRAMES; i++) poses[`walk_${i}`] = layerPoses(walkPose(i, WALK_FRAMES, style), brace(0))
for (const [i, power] of [0.2, 0.6, 1].entries()) {
    poses[`cast_${i}`] = layerPoses(brace(0.3 * power, power), { effects: { rune: power, spark: Math.max(0, power * 2 - 1) } })
}
export const EDNO_POSES: PoseLibrary = poses

export const EDNO_SKIN: SkinDef = {
    name: "edno",
    sources: ["parts/body.svg", "parts/head.svg", "parts/shield.svg"],
    parts,
    drawOrder: {
        front: order("front", ["shadow", ...legs, "torso", ...free, ...guard, "head", "hair", "shield", ...magic]),
        back: order("back", ["shadow", "shield", ...legs, ...guard, "torso", ...free, "head", "hair", ...magic]),
        side: order("side", ["shadow", ...free, ...legs, "torso", "head", "hair", ...guard, "shield", ...magic]),
    },
    outline: { color: "#101724", alphaThreshold: 150 },
    palette: { tunic: "#527e42", gold: "#e2b955", shield: "#216044", hair: "#212436", leather: "#693e29" },
    portrait: { crop: { x: 10, y: 5, size: 40 } },
    clips: [
        { action: "idle", frameRate: 3, frames: [{ pose: "idle_0" }, { pose: "idle_1" }] },
        { action: "walking", frameRate: 10, frames: Array.from({ length: WALK_FRAMES }, (_, i) => ({ pose: `walk_${i}` })) },
        { action: "attacking1", frameRate: 12, frames: ["idle_0", "draw", "coil", "drive", "bash", "follow", "drive", "idle_1"].map((pose) => ({ pose, impact: pose === "bash" })) },
        { action: "attacking2", frameRate: 12, frames: ["idle_0", "draw", "coil", "jab", "recoil", "idle_1"].map((pose) => ({ pose, impact: pose === "jab" })) },
        // Default SVG cadence here; Edno plays this sequence once at 14 fps.
        { action: "casting", frameRate: 8, frames: [0, 1, 2, 2, 2, 1, 0].map((i) => ({ pose: `cast_${i}` })) },
    ],
}
