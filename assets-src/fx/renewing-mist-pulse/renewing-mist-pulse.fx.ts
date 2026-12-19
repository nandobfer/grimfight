import { ki, tail, core, turn, sparks } from "../parts/ki.ts"
import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
export const pulse: FxRigDefinition = {
    ...ki,
    id: "renewing-mist-pulse",
    width: 20,
    height: 12,
    seed: 131,
    anchor: { x: 0.7, y: 0.5 },
    orientation: "right",
    clip: { fps: 15, count: 8, loop: true, phases: [["flow", 0]] },
    layers: [
        {
            id: "trail",
            draw: () => tail,
            sx: [
                [0, 0.39],
                [0.5, 0.29, "smooth"],
                [1, 0.39, "smooth"],
            ],
            sy: 0.39,
        },
        { id: "spark", draw: (t) => core(4.35 + 0.55 * Math.sin(turn * t)) },
        sparks(4.1, 0.55),
    ],
}
