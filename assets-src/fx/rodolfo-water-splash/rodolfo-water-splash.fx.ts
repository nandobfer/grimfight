import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { water, liquid, drops } from "../parts/water.ts"
export const waterSplash: FxRigDefinition = {
    id: "rodolfo-water-splash",
    width: 144,
    height: 144,
    resolution: 1,
    seed: 146,
    anchor: { x: 0.5, y: 0.5 },
    orientation: "radial",
    defs: liquid,
    palette: water,
    clip: {
        count: 12,
        fps: 36,
        loop: false,
        phases: [
            ["burst", 0],
            ["foam", 0.35],
        ],
    },
    layers: [
        {
            id: "rim",
            sx: [
                [0, 10],
                [1, 63, "out"],
            ],
            opacity: [
                [0, 1],
                [1, 0],
            ],
            draw: () => '<circle r="1" fill="none" stroke="#62eaff" stroke-width=".055"/>',
        },
        {
            id: "crown",
            sx: [
                [0, 0.32],
                [1, 1, "out"],
            ],
            opacity: [
                [0, 1],
                [0.4, 0.95],
                [0.95, 0],
            ],
            draw: (t, r) =>
                Array.from(
                    { length: 13 },
                    (_, i) =>
                        `<g transform="rotate(${(i * 360) / 13}) scale(${0.55 + r() * 0.45} ${1 - t})"><path fill="url(#stream)" stroke="white" d="M${t * 35} 0 Q35 -13 43 -3 Q46 2 52 -7 Q49 6 40 1 Q32 -3 ${t * 39} 8Z"/></g>`,
                ).join(""),
        },
        { id: "foam", draw: drops(true) },
    ],
}
