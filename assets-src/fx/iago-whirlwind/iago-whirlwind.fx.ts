import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { ki, turn } from "../parts/ki.ts"
import { filings, helix, metal, steel, vortex } from "../parts/steel-tempest.ts"

const count = 12
export const whirlwind: FxRigDefinition = {
    ...ki,
    id: "iago-whirlwind",
    width: 64,
    height: 64,
    seed: 137,
    palette: steel,
    defs: (p) => ki.defs(p) + metal,
    clip: { count, fps: (count * 20) / turn, loop: true, phases: [["spin", 0]] },
    layers: [
        { id: "air", draw: () => '<circle r="27" fill="url(#ki)"/>', opacity: 0.38 },
        vortex("foot", 21, 15),
        helix(false),
        {
            id: "funnel",
            draw: (t) => {
                const x = 4 * Math.sin(t * turn)
                return `<path d="M-21 -16 Q${x + 5} 4 -5 22 Q0 25 6 21 Q${x} 6 22 -16 Q3 -7 -21 -16" fill="url(#steel)" opacity=".7"/>
                <ellipse cy="-16" rx="21" ry="5.5" fill="#12365b" stroke="#a9edff" stroke-width="1.6"/>
                <ellipse cx="${x}" cy="-16" rx="12" ry="2.8" fill="url(#ki)"/>`
            },
        },
        vortex("crown", -16, 26),
        helix(true),
        filings,
    ],
}
