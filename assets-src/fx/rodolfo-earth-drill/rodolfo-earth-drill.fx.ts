import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { flutes, mineral, rubble } from "../parts/earth-drill.ts"
const cone = "M0 -12 L9 -13 L32 -5 L45 0 L31 6 L5 14 L-2 10Z"
export const earthDrill: FxRigDefinition = {
    id: "rodolfo-earth-drill",
    width: 80,
    height: 48,
    resolution: 2,
    seed: 146,
    orientation: "right",
    anchor: { x: 0.35, y: 0.5 },
    palette: mineral,
    defs: (p) =>
        `<clipPath id="cone"><path d="${cone}"/></clipPath><linearGradient id="ore" x2="0" y2="1"><stop stop-color="${p.copper}"/><stop offset=".31" stop-color="${p.tip}"/><stop offset=".49" stop-color="${p.gold}"/><stop offset=".75" stop-color="${p.copper}"/><stop offset="1" stop-color="${p.shadow}"/></linearGradient>`,
    clip: { count: 10, fps: 50, loop: true, phases: [["flight", 0]] },
    layers: [
        { id: "dust", draw: rubble },
        {
            id: "basalt",
            draw: (_, __, p) =>
                `<path d="${cone}" fill="url(#ore)" stroke="${p.shadow}" stroke-width="2"/><path fill="${p.shadow}" opacity=".5" d="M0 9L6 1L43 0L4 13Z"/>`,
        },
        { id: "spiral", draw: flutes },
        {
            id: "point",
            draw: (t, _, p) =>
                `<path fill="${p.tip}" d="M31 -5L46 0L34 1Z"/><path fill="${p.copper}" stroke="${p.shadow}" stroke-width="2" d="M-5 -6L0 -13L6 -7L3 9L-3 12L-7 3Z"/><path stroke="${p.gold}" opacity="${0.7 + 0.3 * Math.cos(t * 6.283)}" stroke-width="2" fill="none" d="M-4 -6L1 -3L-2 1L3 5"/>`,
        },
    ],
}
