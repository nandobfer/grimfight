import { ki, arcs, core, turn, sparks } from "../parts/ki.ts"
import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
export const source: FxRigDefinition = {
    ...ki,
    id: "renewing-mist-source",
    width: 32,
    height: 32,
    seed: 130,
    clip: { fps: 15, count: 12, loop: true, phases: [["emit", 0]] },
    layers: [
        { id: "spark", draw: (t) => core(10 + Math.sin(turn * t) * 2) },
        { id: "spin", draw: (t) => arcs(2, t * 0.5, 0.92) },
        sparks(13, 1),
    ],
}
