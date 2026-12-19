import { ki, arcs, turn, sparks } from "../parts/ki.ts"
import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
export const receiver: FxRigDefinition = {
    ...ki,
    id: "renewing-mist-receiver",
    width: 40,
    height: 40,
    seed: 132,
    clip: { fps: 15, count: 12, loop: true, phases: [["absorb", 0]] },
    layers: [
        sparks(17, 1),
        { id: "halo", draw: (t) => arcs(2, -t * 0.5, 1.24 + 0.08 * Math.cos(turn * t)) },
        {
            id: "petals",
            draw: (t, _, p) =>
                Array.from(
                    { length: 5 },
                    (_, i) =>
                        `<path transform="rotate(${72 * (i - t)}) translate(0 ${-11 - 4 * Math.cos(turn * t)})" d="M0 4Q-4 0 0 -3Q4 0 0 4" fill="${p.leaf}" stroke="${p.edge}" stroke-width=".6"/>`,
                ).join(""),
        },
    ],
}
