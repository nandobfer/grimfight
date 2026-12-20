import { ARMORED_SKIN, ARMORED_POSES } from "../armored_skeleton/armored_skeleton.skin.ts"
import { layerPoses } from "../rig/poses.ts"
import type { RigView, SkinDef, PartDef } from "../../../scripts/creature-rig/types.ts"

function order(view: RigView) {
    const p = view[0]
    const ids = ARMORED_SKIN.drawOrder[view].filter((id) => !id.endsWith("-shield"))
    ids.splice(view === "back" ? ids.indexOf("b-head") : 1, 0, p + "-cloak")
    ids.push(p + "-crown")
    return ids
}
const regalia: PartDef[] = []
for (const view of ["front", "side", "back"] as const) {
    regalia.push({ id: view[0] + "-crown", bone: "head", view, layer: "body" }, { id: view[0] + "-cloak", bone: "torso", view, layer: "body" })
}
export const KING_SKIN: SkinDef = {
    ...ARMORED_SKIN,
    name: "skeleton_king",
    sources: [
        ...ARMORED_SKIN.sources.map((s) =>
            s === "parts/defs.svg" ? "parts/royal.svg" : s.startsWith("parts/") ? "../armored_skeleton/" + s : s,
        ),
    ],
    parts: [...ARMORED_SKIN.parts.filter((p) => !p.id.endsWith("-shield")), ...regalia],
    drawOrder: { front: order("front"), side: order("side"), back: order("back") },
}
export const KING_POSES = Object.fromEntries(
    Object.entries(ARMORED_POSES).map(([key, pose]) => [
        key,
        layerPoses(pose, {
            bones: {
                upperArmL: { rot: key.startsWith("cast") ? 65 : 30 },
                lowerArmL: { rot: 36 },
                head: { rot: key.includes("windup") ? -9 : 2 },
            },
        }),
    ]),
)
