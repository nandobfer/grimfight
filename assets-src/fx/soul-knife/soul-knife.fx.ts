import type { FxCurve, FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { blade, core, edge, gradients, halo, psychic, splinters, streamers } from "../parts/psychic.ts"

// Frame zero is also the inert blade in the wall.
const wake: FxCurve = [
    [0, 0],
    [0.18, 1, "smooth"],
    [0.82, 1],
    [1, 0, "smooth"],
]
export const soulKnife: FxRigDefinition = {
    id: "soul-knife",
    seed: 123,
    width: 56,
    height: 20,
    resolution: 2,
    anchor: { x: 0.75, y: 0.5 },
    orientation: "right",
    palette: psychic,
    defs: gradients,
    clip: { count: 16, fps: 30, loop: true, phases: [["flight", 0]] },
    layers: [
        { id: "halo", draw: halo },
        { id: "trail", draw: streamers, opacity: wake },
        { id: "splinters", draw: splinters, opacity: wake },
        { id: "blade", draw: blade },
        { id: "core", draw: core },
        { id: "edge", draw: edge },
    ],
}
