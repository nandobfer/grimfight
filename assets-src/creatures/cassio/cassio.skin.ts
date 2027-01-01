import { VANIA_RIG, VANIA_POSES, VANIA_SKIN } from "../vania/vania.skin.ts"
import type { Pose, SkinDef } from "../../../scripts/creature-rig/types.ts"

// Same hand joints and bow release as Vania; the free hand bears the ceremonial knife.
export const CASSIO_RIG = { ...VANIA_RIG, name: "humanoid-cassio" }
export const CASSIO_SKIN: SkinDef = {
    ...VANIA_SKIN, name: "cassio",
    palette: { leather: "#171721", trim: "#d3a553", stole: "#dfcba1", eye: "#ffdc5b" },
    drawOrder: {
        ...VANIA_SKIN.drawOrder,
        side: [...VANIA_SKIN.drawOrder.side.filter(id => id !== "s-hand-r"), "s-hand-r"],
    },
}
function stab(lift: number): Pose {
    return { views: {
        front: { upperArmR: { rot: lift * .6 }, lowerArmR: { rot: -lift * .3 }, handR: { rot: 20 - lift * .3 } },
        back: { upperArmR: { rot: -lift }, lowerArmR: { rot: -lift * .7 }, handR: { rot: -20 } },
        side: { torso: { rot: -5 }, upperArmR: { rot: lift }, lowerArmR: { rot: 25 }, handR: { rot: 88 - lift } },
    }}
}
export const CASSIO_POSES = {
    ...VANIA_POSES,
    ...Object.fromEntries([65, 90, 92, 80, 60, 35, 8].map((v,i) => [`cast_${i}`, stab(v)])),
}
