import type { ClipDef, PartDef, Pose, RigAction, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"
import { gelatinousRig } from "../rig/gelatinous.ts"

export const SLIME_FEET = { x: 32, y: 56 }
export const SLIME_RIG = gelatinousRig(SLIME_FEET, { x: 32, y: 41 })

const parts: PartDef[] = []
function layers(view: RigView) {
    const order: string[] = []
    function place(bone: string, layer: PartDef["layer"], effect?: string) {
        const id = `${view}-${bone}`
        parts.push({ id, bone, view, layer, effect })
        order.push(id)
    }
    place("shadow", "shadow")
    if (view === "back") place("lobe", "body", "strike")
    place("body", "body")
    place("sheen", "body")
    if (view !== "back") {
        place("face", "body", "eyes")
        place("lobe", "body", "strike")
    }
    place("spray", "fx", "spray")
    return order
}

/** The eyes lag behind the crest as the bell stretches. Positive thrust faces the target. */
function pulse(sy = 1, thrust = 0, strike = 0, spray = 0, melt = 0): Pose {
    const sx = 1 + (1 - sy) * .72
    return {
        bones: {
            body: { sx, sy, y: -.8 * melt }, shadow: { sx },
            face: { y: 3 * (sy - 1) + melt * 6, sy: 1 / sy },
            sheen: { x: (sy - 1) * 3, y: 2 * (1 - sy) },
            lobe: { sx: strike, sy: strike },
            spray: { y: -melt * 10, sx: .8 + .2 * spray, sy: .6 + .4 * spray },
        },
        views: {
            side: { body: { x: -thrust }, face: { x: thrust * .38 }, spray: { x: -thrust } },
            front: { face: { y: thrust }, body: { sy: 1 - .035 * thrust } },
            back: { body: { sy: 1 + .06 * thrust }, spray: { y: -thrust } },
        },
        effects: { eyes: Math.max(0, Math.min(1, (1 - melt) * 3 - .6)), strike: strike > 0 ? 1 : 0, spray },
    }
}

export const SLIME_POSES: Record<string, Pose> = {}
function clip(action: RigAction, poses: Pose[], impact?: number): ClipDef {
    const frames = poses.map((value, index) => {
        const pose = `${action}-${index}`
        SLIME_POSES[pose] = value
        return { pose, impact: index + 1 === impact }
    })
    return { action, frames, frameRate: frames.length + 1 }
}

export const SLIME_SKIN: SkinDef = {
    name: "slime",
    sources: ["parts/body.svg", "parts/face.svg", "parts/fx.svg"],
    parts,
    drawOrder: { front: layers("front"), side: layers("side"), back: layers("back") },
    outline: { color: "#073c72", alphaThreshold: 110 },
    palette: { base: "#1379c7", gel: "#28a8ff", rim: "#7ddcff", foam: "#c8f6ff" },
    clips: [
        clip("idle", [pulse(), pulse(1.06)]),
        clip("walking", [pulse(), pulse(.9, -1), pulse(.78, -2), pulse(.92, -1), pulse(1.14, 1), pulse(1.19, 2), pulse(1.04, 3), pulse(.87, 2), pulse(.94, 1)]),
        clip("attacking1", [pulse(), pulse(.93, -1), pulse(.78, -3), pulse(1.1, -2, .48), pulse(.92, 4, 1, 1), pulse(.86, 3, .86, .65), pulse(1.12, 1, .55), pulse()], 5),
        clip("attacking2", [pulse(1.08), pulse(1.23, -1), pulse(1.32, -2), pulse(.59, 4, 0, 1), pulse(.77, 2, 0, .55), pulse(1.05)], 4),
        clip("casting", [0, .12, .3, .5, .7, .88, 1].map(t => pulse(1 - .75 * t, 0, 0, t, t))),
    ],
}
