import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { fire, gradients, glow, core, trailRibbons, trailWake, sparks } from "../parts/fire.ts"
export const fireball: FxRigDefinition = {
    id: "fireball",
    seed: 37,
    width: 128,
    height: 64,
    anchor: { x: 0.75, y: 0.5 },
    resolution: 1,
    orientation: "right",
    palette: fire,
    defs: gradients,
    clip: { fps: 30, count: 24, loop: true, phases: [["flight", 0]] },
    layers: [
        { id: "halo", x: -16, sx: 46, sy: 24, draw: glow },
        { id: "ribbons", draw: trailRibbons },
        { id: "wake", draw: trailWake },
        {
            id: "nucleus",
            sx: 11,
            sy: [
                [0, 10],
                [0.25, 12],
                [0.5, 10],
                [0.75, 12],
                [1, 10],
            ],
            draw: core,
        },
        { id: "flecks", draw: sparks(17, 75, true) },
    ],
}
