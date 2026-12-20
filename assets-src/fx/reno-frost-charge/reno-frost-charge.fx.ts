import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { converge, frost } from "../parts/reno-frost.ts"
import { glint, mist, splinters } from "../parts/ice.ts"

export const charge: FxRigDefinition = {
    ...frost,
    id: "reno-frost-charge",
    width: 96,
    height: 96,
    clip: { count: 24, fps: 30, loop: true, phases: [["gather", 0]] },
    layers: [
        { id: "corona", draw: converge },
        { id: "snow", draw: splinters(24, 40, true) },
        {
            id: "power",
            x: 18,
            sx: 17,
            opacity: [
                [0, 0.65],
                [0.5, 1],
                [1, 0.65],
            ],
            draw: mist,
        },
        { id: "spark", x: 18, draw: (t) => glint(0, 0, 9 + 4 * Math.cos(t * 2 * Math.PI)) },
    ],
}
