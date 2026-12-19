import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { shadow, smokeDefs, smokeLayers } from "../parts/shadow-smoke.ts"

export const shadowDeparture: FxRigDefinition = {
    id: "shadow-step-departure",
    seed: 136,
    width: 96,
    height: 112,
    resolution: 2,
    anchor: { x: 0.5, y: 0.5 },
    orientation: "radial",
    palette: shadow,
    defs: smokeDefs,
    clip: {
        count: 12,
        fps: 36,
        loop: false,
        phases: [
            ["collapse", 0],
            ["fade", 7 / 12],
        ],
    },
    layers: smokeLayers(true),
}
