import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { poison, gradients, drop, filament, spray, bubble, vapor } from "../parts/poison.ts"

export const poisonAttack: FxRigDefinition = {
    id: "poison-attack", seed: 114, width: 56, height: 64, resolution: 2,
    orientation: "radial", anchor: { x: .5, y: .5 }, palette: poison, defs: gradients,
    clip: { fps: 36, count: 18, loop: false, phases: [["contact", 0], ["squash", .12], ["split", .3], ["drip", .5], ["fade", .78]] },
    layers: [
        { id: "haze", draw: vapor(19), opacity: .65 },
        { id: "long", x: -6, y: -4, draw: filament(25, -2), opacity: [[0, 1], [.65, 1], [1, 0]] },
        { id: "short", x: 5, y: -7, draw: filament(19, 3), opacity: [[0, 1], [.44, 1], [.8, 0]] },
        { id: "sap", draw: drop(1.1), rotation: 29, x: [[0, 0], [.35, -4]], y: [[0, -4], [.22, -6], [.8, 7]],
          sx: [[0, 4], [.16, 11, "out"], [.5, 5], [.74, 0]], sy: [[0, 9], [.16, 6], [.4, 10], [.74, 0]] },
        { id: "splatter", draw: spray(12, 19, 16) },
        { id: "foam", draw: bubble(.4), x: 8, y: [[0, -4], [.72, -17]], sx: [[0, 2], [.35, 5], [.72, 0]] },
        { id: "foam-left", draw: bubble(.58), x: -11, y: [[0, 5], [.9, -9]], sx: [[0, 0], [.46, 4], [.9, 0]] },
    ],
}
