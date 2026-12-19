import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { gradients } from "../parts/poison.ts"
import { palette, membrane, liquid, reflection } from "../parts/poison-bubble.ts"

export const poisonBubble: FxRigDefinition = {
    id: "poison-bubble",
    seed: 132,
    width: 56,
    height: 52,
    resolution: 2,
    orientation: "right",
    anchor: { x: 0.5, y: 0.5 },
    palette,
    defs: gradients,
    clip: {
        count: 16,
        fps: 30,
        loop: true,
        phases: [
            ["inflate", 0],
            ["compress", 0.25],
            ["release", 0.75],
        ],
    },
    layers: [
        { id: "film", draw: membrane },
        { id: "gel", draw: liquid },
        { id: "shine", draw: reflection },
    ],
}
