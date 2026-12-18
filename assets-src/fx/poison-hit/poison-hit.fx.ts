import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { poison, gradients, drop, spray, bubble, vapor } from "../parts/poison.ts"

export const poisonHit: FxRigDefinition = {
    id: "poison-hit", seed: 115, width: 36, height: 44, resolution: 2,
    orientation: "radial", anchor: { x: .5, y: .5 }, palette: poison, defs: gradients,
    clip: { fps: 48, count: 10, loop: false, phases: [["contact", 0], ["pulse", .15], ["pop", .32], ["fade", .62]] },
    layers: [
        { id: "trace", draw: vapor(8), opacity: .38 },
        { id: "acid", draw: drop(0), sx: [[0, 4], [.15, 5], [.36, 0]] },
        { id: "pop", draw: bubble(.28), sx: 7, y: [[0, 0], [.5, -3]] },
        { id: "beads", draw: spray(5, 10, 7), opacity: .86 },
    ],
}
