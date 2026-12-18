import type { FxCurve, FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { arcs, gradients, halo, lightning } from "../parts/lightning.ts"

const fade: FxCurve = [
    [0, 1],
    [0.66, 1],
    [1, 0],
]

export const chainlightning: FxRigDefinition = {
    id: "chainlightning",
    seed: 113,
    width: 32,
    height: 32,
    resolution: 1,
    anchor: { x: 0.5, y: 0.5 },
    orientation: "radial",
    palette: { ...lightning, core: "#dbeafe", edge: "#3b82f6" },
    defs: gradients,
    clip: {
        fps: 50,
        count: 19,
        loop: false,
        phases: [
            ["connect", 0],
            ["fade", 0.66],
        ],
    },
    layers: [
        { id: "glow", sx: 13, opacity: fade, draw: halo },
        { id: "filaments", sx: 0.58, opacity: fade, draw: arcs },
        {
            id: "pulse",
            opacity: fade,
            draw: (t, _, p) => {
                const radius = 4 + Math.sin(t * Math.PI * 6) * 1.5
                return `<circle r="${radius}" fill="${p.core}" opacity=".85"/><circle r="${radius + 3}" fill="none" stroke="${p.edge}" stroke-width="2" opacity=".7"/>`
            },
        },
    ],
}
