import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { palette } from "../parts/necromancy.ts"
import { crescent, edge, gradients, ribbons, splinters, veins } from "../parts/dark-cleave.ts"

export const darkCleave: FxRigDefinition = {
    id: "dark-cleave",
    seed: 138,
    width: 64,
    height: 80,
    resolution: 2,
    anchor: { x: 35 / 64, y: 0.5 },
    orientation: "right",
    palette,
    defs: gradients,
    clip: {
        count: 16,
        fps: 30,
        loop: true,
        phases: [
            ["flight", 0],
            ["surge", 0.5],
        ],
    },
    layers: [
        { id: "wake", draw: ribbons },
        { id: "halo", draw: () => `<path d="${edge}" fill="none" stroke="${palette.arc}" stroke-width="10" opacity=".26"/>` },
        { id: "blade", draw: crescent },
        { id: "veins", draw: veins },
        {
            id: "rim",
            draw: (t) => `<g fill="none">
            <path d="${edge}" stroke="${palette.arc}" stroke-width="5"/>
            <path d="${edge}" stroke="${palette.edge}" stroke-width="${2 + 0.35 * Math.cos(4 * Math.PI * t)}"/>
            <path d="${edge}" stroke="white" stroke-dasharray="8 32" stroke-dashoffset="${-80 * t}" stroke-width="3"/>
        </g>`,
        },
        { id: "shards", draw: splinters },
    ],
}
