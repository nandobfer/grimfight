import type { RigDef, SkinDef, RigView, Pose, PartDef, BonePose } from "../../../scripts/creature-rig/types.ts"
import { HUMANOID_RIG } from "../rig/humanoid.ts"

const wings = Array.from({ length: 6 }, (_, i) => `wing${i}`)
const joints = (view: RigView) => ({
    ...HUMANOID_RIG.joints[view],
    weapon: { x: 32, y: 38 },
    ...Object.fromEntries(wings.map((name) => [name, { x: 32, y: 30 }])),
})
export const URIEL_RIG: RigDef = {
    ...HUMANOID_RIG,
    name: "solar-guardian",
    bones: [...HUMANOID_RIG.bones, ...[...wings, "weapon"].map((name) => ({ name, parent: "torso" }))],
    joints: { front: joints("front"), side: joints("side"), back: joints("back") },
}
const parts: PartDef[] = []
function order(view: RigView) {
    const body = ["boots", "body", "head", "halo"]
    const slots = view === "back" ? ["shadow", "weapon", ...body, ...wings, "embers"] : ["shadow", ...wings, ...body, "weapon", "embers"]
    return slots.flatMap((k) => {
        const id = `${view}-${k}`
        parts.push({
            id,
            view,
            bone: k === "boots" ? "root" : k === "body" ? "torso" : k === "halo" ? "head" : k === "embers" ? "pelvis" : k,
            layer: k === "shadow" ? "shadow" : k === "embers" ? "fx" : "body",
        })
        if (k !== "weapon" && k !== "halo" && k !== "body") return [id]
        const flare = `${id}-light`
        parts.push({ id: flare, view, bone: k === "body" ? "torso" : k === "halo" ? "head" : "weapon", layer: "fx", effect: "radiance" })
        return [id, flare]
    })
}
function pose(rot: number, bob: number, spread: number, lift = 0): Pose {
    const bones: Record<string, BonePose> = { torso: { y: bob }, weapon: { rot, y: lift }, head: { rot: rot * 0.04 } }
    wings.forEach((k, i) => (bones[k] = { sx: 1 + spread * 0.4, rot: (i < 3 ? 1 : -1) * ((i % 3) - 1) * spread * 14 }))
    return {
        bones,
        effects: { radiance: 0.42 + 0.58 * spread },
        views: { side: { weapon: { x: -6, rot: -rot * 1.65 } }, back: { weapon: { rot: -2 * rot } } },
    }
}
export const URIEL_POSES: Record<string, Pose> = {
    rest: pose(33, 0, 0),
    rise: pose(29, -1, 0.13),
    draw: pose(58, -1, 0.2),
    cut: pose(-74, 1, 0.6),
    return: pose(78, 1, 0.6),
    coil: pose(-45, -1, 0.3),
    lift: pose(12, -2, 0.7, -5),
    high: pose(0, -2, 1, -10),
    slam: pose(0, 2, 1, -3),
    settle: pose(9, 1, 0.55),
}
const walk = Array.from({ length: 9 }, (_, i) => {
    const t = (i * 2 * Math.PI) / 9
    URIEL_POSES[`walk${i}`] = pose(32 + 3 * Math.sin(t), -0.7 + 0.7 * Math.cos(t), 0.08 + 0.07 * Math.sin(t))
    return { pose: `walk${i}` }
})
export const URIEL_SKIN: SkinDef = {
    name: "uriel",
    sources: ["solar.svg"],
    parts,
    drawOrder: { front: order("front"), back: order("back"), side: order("side") },
    outline: { color: "#412039", alphaThreshold: 145 },
    palette: { gold: "#ffc52d" },
    portrait: { crop: { x: 11, y: 1, size: 42 } },
    clips: [
        { action: "idle", frameRate: 3, frames: [{ pose: "rest" }, { pose: "rise" }] },
        { action: "walking", frameRate: 10, frames: walk },
        {
            action: "attacking1",
            frameRate: 12,
            frames: ["rest", "draw", "draw", "rest", "cut", "cut", "coil", "rise"].map((pose, i) => ({ pose, impact: i === 4 })),
        },
        {
            action: "attacking2",
            frameRate: 12,
            frames: ["rise", "coil", "coil", "return", "draw", "rest"].map((pose, i) => ({ pose, impact: i === 3 })),
        },
        { action: "casting", frameRate: 8, frames: ["rest", "lift", "high", "high", "slam", "settle", "rest"].map((pose) => ({ pose })) },
    ],
}
