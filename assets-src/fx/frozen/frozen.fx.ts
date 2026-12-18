import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { crystal, glint, gradients, ice, mist, splinters } from "../parts/ice.ts"

export const frozen: FxRigDefinition = {
    id: "frozen",
    seed: 412,
    width: 64,
    height: 64,
    resolution: 2,
    anchor: { x: 0.5, y: 0.5 },
    orientation: "radial",
    palette: ice,
    defs: gradients,
    clip: {
        count: 9,
        fps: 15,
        loop: false,
        phases: [
            ["root", 0],
            ["rise", 1 / 9],
            ["lock", 5 / 9],
            ["hold", 8 / 9],
        ],
    },
    layers: [
        { id: "floor", y: 16, sx: 24, sy: 6, opacity: 0.8, draw: mist },
        {
            id: "shell",
            y: 16,
            sy: [
                [0, 0.05],
                [0.56, 1, "out"],
            ],
            sx: 1,
            draw: (
                _,
                r,
                p,
            ) => `<path fill="url(#glass)" fill-opacity=".22" stroke="${p.frost}" stroke-width=".7" d="M-15 0L-18 -25 -10 -35 -4 -33 4 -40 14 -32 17 -15 14 0Z"/>
            <path fill="${p.light}" opacity=".4" d="M-18 -25L-10 -35 -13 -21 -7 -24 -14 -12Z M4 -40L14 -32 10 -18 9 -30Z M-15 0L-4 -6 13 -17 2 -4Z"/>`,
        },
        {
            id: "spires",
            y: 16,
            draw: (t, r, p) =>
                [-1, 1]
                    .map((side) => {
                        const h = Math.min(1, 0.12 + 2 * t)
                        return `<g transform="scale(${side} ${h})">${crystal(p, 12, 0, 8, 28 + 5 * r(), 6)}${crystal(p, 13, 0, 6, 22, 26)}${crystal(p, 8, 1, 5, 13, -6)}</g>`
                    })
                    .join(""),
        },
        {
            id: "base",
            y: 17,
            draw: (_, r, p) => Array.from({ length: 10 }, (_, i) => crystal(p, i * 3 - 14, r() * 2, 5, 4 + r() * 5, (i - 5) * 9)).join(""),
        },
        { id: "shards", draw: splinters(18, 26) },
        {
            id: "sparkle",
            opacity: [
                [0, 0],
                [0.55, 1],
                [0.88, 0.46],
            ],
            draw: () => glint(15, -11, 6) + glint(-14, 5, 4) + glint(4, -23, 4),
        },
    ],
}
