import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { gradients, shaft } from "../parts/arrow.ts"
import { corona, halo } from "../parts/crossbow.ts"
import { blade, fins, silver, trail } from "../parts/silver-bolt.ts"

export const silverBolt: FxRigDefinition = {
    id: "silver-bolt",
    seed: 122,
    width: 80,
    height: 24,
    resolution: 2,
    anchor: { x: 0.8, y: 0.5 },
    orientation: "right",
    palette: silver,
    defs: (p) => gradients(p) + corona(p),
    clip: { fps: 30, count: 16, loop: true, phases: [["flight", 0]] },
    layers: [
        // Retract toward the fins while fading: the rest frame also closes the flight loop.
        {
            id: "wake",
            draw: trail,
            opacity: [
                [0, 0],
                [0.16, 1, "out"],
                [0.82, 1],
                [1, 0, "smooth"],
            ],
            sx: [
                [0, 1],
                [0.82, 1],
                [1, 0, "smooth"],
            ],
            x: [
                [0, 0],
                [0.82, 0],
                [1, -17, "smooth"],
            ],
        },
        { id: "aura", draw: halo, sx: 21, sy: 10, x: -7 },
        { id: "shaft", draw: shaft },
        { id: "fins", draw: fins },
        { id: "blade", draw: blade },
    ],
}
