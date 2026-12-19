import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { arcs, gradients, halo, lightning } from "../parts/lightning.ts"
import { fade } from "../parts/rodolfo.ts"
export const fatePulse: FxRigDefinition = {
    id: "rodolfo-chain-pulse",
    width: 56,
    height: 56,
    seed: 146,
    resolution: 1,
    orientation: "radial",
    anchor: { x: 0.5, y: 0.5 },
    palette: { ...lightning, core: "#ffffff", edge: "#865fff" },
    defs: gradients,
    clip: {
        count: 19,
        fps: 50,
        loop: false,
        phases: [
            ["connect", 0],
            ["fade", 0.66],
        ],
    },
    layers: [
        { id: "halo", sx: 26, opacity: fade, draw: halo },
        { id: "filaments", sx: 0.96, opacity: fade, draw: arcs },
        {
            id: "orbits",
            rotation: [
                [0, 0],
                [1, 240],
            ],
            opacity: fade,
            draw: (_, __, p) =>
                [0, 120, 240]
                    .map(
                        (a) =>
                            `<g transform="rotate(${a})"><path d="M-15 10Q-23 -7 -6 -18L-9 -10L0 -15" fill="none" stroke="${p.edge}" stroke-width="3"/><path d="M-15 10Q-22 -5 -7 -16L-9 -10L0 -15" fill="none" stroke="white"/></g>`,
                    )
                    .join(""),
        },
        {
            id: "flash",
            opacity: fade,
            draw: (t) => `<circle fill="white" r="${5 + 2 * Math.sin(t * Math.PI * 8)}"/><path fill="white" d="M-2 0L0 -20L2 0L0 20Z"/>`,
        },
    ],
}
