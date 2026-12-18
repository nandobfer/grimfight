import type { FxCurve, FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { ash, gradients, shaft, broadhead, fletching, slipstream, motes } from "../parts/arrow.ts"

// Sample zero doubles as the lodged frame.
const wake: FxCurve = [
    [0, 0],
    [0.25, 1, "smooth"],
    [0.75, 1],
    [1, 0, "smooth"],
]
export const arrow: FxRigDefinition = {
    id: "arrow",
    seed: 115,
    width: 56,
    height: 16,
    resolution: 2,
    anchor: { x: 0.75, y: 0.5 },
    orientation: "right",
    palette: ash,
    defs: gradients,
    clip: { fps: 30, count: 16, loop: true, phases: [["flight", 0]] },
    layers: [
        { id: "wake", draw: slipstream, opacity: wake },
        { id: "motes", draw: motes, opacity: wake },
        { id: "shaft", draw: shaft },
        { id: "quill", draw: fletching },
        { id: "point", draw: broadhead },
    ],
}
