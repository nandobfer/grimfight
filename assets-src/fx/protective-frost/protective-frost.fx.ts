import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { ice, gradients, mist, crystal } from "../parts/ice.ts"
import { drift, powder } from "../parts/snow.ts"

export const protectiveFrost: FxRigDefinition = {
    id: "protective-frost",
    seed: 1217,
    orientation: "right",
    width: 256,
    height: 112,
    resolution: 1,
    anchor: { x: 0.6, y: 0.5 },
    palette: ice,
    clip: {
        count: 16,
        fps: 24,
        loop: true,
        phases: [
            ["rise", 0],
            ["curl", 0.5],
        ],
    },
    defs: (p) =>
        gradients(p) +
        `<linearGradient id="wind"><stop stop-color="${p.blue}" stop-opacity="0"/>
        <stop offset=".55" stop-color="${p.frost}" stop-opacity=".4"/><stop offset=".85" stop-color="white" stop-opacity=".95"/><stop offset="1" stop-color="${p.frost}" stop-opacity="0"/></linearGradient>`,
    layers: [
        { id: "fog", x: -26, sx: 121, sy: 48, opacity: 0.33, draw: mist },
        { id: "far", x: -138, opacity: 0.8, draw: powder(64, 225, 47, 2, 1) },
        { id: "undertow", x: -12, y: 11, sx: 0.91, sy: -0.88, opacity: 0.5, draw: drift(0.43, 9) },
        { id: "crest", x: -14, draw: drift(0, 15) },
        {
            id: "needles",
            draw: (t, _, p) =>
                Array.from({ length: 6 }, (_, i) => {
                    const age = (t + i / 6) % 1
                    return `<g opacity="${Math.sin(Math.PI * age)}">${crystal(p, -118 + age * 183, 28 * Math.sin(i * 4 + age * 6), 4, 13, 85 + 18 * Math.cos(age * 6))}</g>`
                }).join(""),
        },
        { id: "near", x: -118, draw: powder(32, 202, 44, 3.6, 2) },
    ],
}
