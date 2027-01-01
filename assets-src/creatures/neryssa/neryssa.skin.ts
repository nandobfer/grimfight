import { HUMANOID_RIG } from "../rig/humanoid.ts"
import { HUMANOID_CLIPS } from "../rig/poses.ts"
import type { PartDef, Pose, RigDef, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

const joints = (view: RigView) => ({
    ...HUMANOID_RIG.joints[view],
    locks: { x: 32, y: 18 },
    fluke: { x: 42, y: 48 },
    staff: { x: 16, y: 34 },
    pearl: { x: 14, y: 17 },
})
export const tideRig: RigDef = {
    ...HUMANOID_RIG,
    name: "siren",
    bones: [
        ...HUMANOID_RIG.bones,
        { name: "locks", parent: "head" },
        { name: "fluke", parent: "pelvis" },
        { name: "staff", parent: "torso" },
        { name: "pearl", parent: "staff" },
    ],
    joints: { front: joints("front"), back: joints("back"), side: joints("side") },
}
const parts: PartDef[] = []
function viewParts(view: RigView) {
    const order = ["shadow", "locks", "fluke", "pelvis", "torso", "staff", "pearl", "head"]
    if (view === "back") order.push(...order.splice(1, 1))
    return order.map((bone) => {
        const id = `${view}-${bone}`
        parts.push({ view, bone, id, layer: bone === "shadow" ? "shadow" : "body" })
        return id
    })
}
export const tideSkin: SkinDef = {
    name: "neryssa",
    sources: ["parts.svg"],
    parts,
    drawOrder: { front: viewParts("front"), back: viewParts("back"), side: viewParts("side") },
    palette: { deep: "#004c67", foam: "#ecffff" },
    outline: { color: "#0b2844", alphaThreshold: 150 },
    clips: HUMANOID_CLIPS,
    portrait: { crop: { x: 2, y: 0, size: 60 } },
}
export const tidePoses: Record<string, Pose> = {}
for (const clip of HUMANOID_CLIPS)
    clip.frames.forEach(({ pose, impact }, i, frames) => {
        const wave = Math.cos((i * 2 * Math.PI) / frames.length),
            swim = pose.startsWith("walk"),
            cast = pose.startsWith("cast")
        const thrust = impact ? (pose.startsWith("atk1") ? 1 : -1) : 0
        tidePoses[pose] = {
            bones: {
                shadow: { sx: 1 + wave * 0.07, sy: 1 - wave * 0.15 },
                pelvis: { y: wave * (swim ? 1.6 : 1) },
                torso: { rot: swim ? -5 : thrust * 3 },
                head: { rot: wave * 3 },
                locks: { rot: wave * 6 - (swim ? 10 : 0) },
                fluke: { rot: wave * (swim ? 22 : 12) },
                staff: { rot: -thrust * 15 + wave * 3, y: cast ? -4 : thrust * 2 },
                pearl: { y: -wave, sx: impact || cast ? 1.4 : 1, sy: impact || cast ? 1.4 : 1 },
            },
        }
    })
