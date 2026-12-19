import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { fire, gradients } from "../parts/fire.ts"
import { ribbon, stream, cinders } from "../parts/fire-ray.ts"

export const fireRaySegment: FxRigDefinition = {
    id: "fire-ray-segment",
    seed: 1292,
    width: 72,
    height: 36,
    resolution: 2,
    orientation: "right",
    anchor: { x: 0.5, y: 0.5 },
    palette: fire,
    defs: gradients,
    clip: { count: 12, fps: 60, loop: true, phases: [["flow", 0]] },
    layers: [
        { id: "haze", opacity: 0.22, draw: ribbon(9, fire.red) },
        { id: "mantle", opacity: 0.65, draw: ribbon(5.5, fire.orange) },
        { id: "tongues", draw: stream },
        { id: "gold", draw: ribbon(3.4, fire.sun) },
        { id: "filament", draw: ribbon(2.4, fire.gold) },
        { id: "white", draw: ribbon(1.35, fire.hot) },
        { id: "ash", draw: cinders },
    ],
}
