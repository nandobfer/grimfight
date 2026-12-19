import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { ice, gradients, mist, glint } from "../parts/ice.ts"
import { powder } from "../parts/snow.ts"

export const snowball: FxRigDefinition = {
    id: "snowball",
    seed: 121,
    orientation: "right",
    width: 64,
    height: 36,
    resolution: 2,
    anchor: { x: 0.75, y: 0.5 },
    palette: ice,
    clip: {
        count: 16,
        fps: 30,
        loop: true,
        phases: [
            ["roll", 0],
            ["turn", 0.5],
        ],
    },
    defs: (p) =>
        gradients(p) +
        `<radialGradient id="packed" cx="32%" cy="25%" r="78%">
        <stop stop-color="white"/><stop offset=".5" stop-color="#e4ffff"/><stop offset=".83" stop-color="#84dafa"/><stop offset="1" stop-color="#4480cf"/></radialGradient>`,
    layers: [
        { id: "wake", x: -13, sx: 23, sy: 7, opacity: 0.52, draw: mist },
        { id: "halo", sx: 15, opacity: 0.62, draw: mist },
        { id: "dust", x: -5, draw: powder(35, -38, 13, 1.7, 2) },
        {
            id: "core",
            draw: () =>
                `<path fill="url(#packed)" stroke="#e2fcff" stroke-width="1.2" d="M-9 1Q-10 -3 -7 -5Q-6 -9 -2 -9Q2 -11 5 -8Q10 -6 9 -2Q11 2 8 5Q6 10 1 9Q-4 10 -6 7Q-10 5 -9 1"/>`,
        },
        {
            id: "turn",
            rotation: [
                [0, 0],
                [1, 360],
            ],
            draw: () => `<path fill="#438bc7" opacity=".8" d="M-8 2Q-4 -4 2 -3L5 -5Q4 -1 0 -1L-3 0L-4 3Z M-1 7L2 3L7 1Q6 6 -1 7 M-6 -5L-3 -7L-3 -5Z"/>
            <path fill="white" d="M-9 2L-5 1Q-4 -2 3 -2L-2 1L-3 4Z M0 6L4 4L7 1L6 5Z"/>`,
        },
        { id: "rim", draw: () => `<path fill="white" d="M-8 -2Q-7 -8 1 -8L-4 -6Z"/>${glint(-5, -6, 3)}${glint(7, 3, 1.8)}` },
    ],
}
