import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { shard } from "../parts/necromancy.ts"
import { fracture, variants } from "../parts/physical-impact.ts"

export const boneShard: FxRigDefinition = {
    ...variants,
    id: "bone-shard",
    seed: 151,
    palette: {
        edge: "#312635",
        shadow: "#888191",
        marrow: "#bc936d",
        ivory: "#ffe4b2",
        light: "#fffef0",
    },
    defs: () => "",
    layers: [
        { id: "split", draw: fracture },
        {
            id: "chip",
            draw: (t, r, p) => shard(-8, 9, 360 * t, 4 + r(), p.ivory),
            sx: 0.52,
        },
    ],
}
