import type { Point, RigDef } from "../../../scripts/creature-rig/types.ts"

/** Scale the bell from the floor. The striking lobe and spray can travel independently. */
export function gelatinousRig(feet: Point, center: Point): RigDef {
    const joints = { root: feet, shadow: feet, body: feet, face: center, sheen: center, lobe: center, spray: center }
    return {
        name: "gelatinous",
        frameSize: 64,
        rootBone: "root",
        bones: [
            { name: "root" },
            { name: "shadow", parent: "root" },
            { name: "body", parent: "root" },
            { name: "face", parent: "body" },
            { name: "sheen", parent: "body" },
            { name: "lobe", parent: "root" },
            { name: "spray", parent: "root" },
        ],
        joints: { front: joints, side: joints, back: joints },
    }
}
