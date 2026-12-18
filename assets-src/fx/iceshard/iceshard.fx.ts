import { emit, type FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { crystal, glint, gradients, ice, mist } from "../parts/ice.ts"

export const iceshard: FxRigDefinition = {
    id: "iceshard",
    seed: 112,
    width: 56,
    height: 24,
    resolution: 4,
    anchor: { x: 0.68, y: 0.5 },
    orientation: "right",
    palette: ice,
    defs: gradients,
    clip: { count: 3, fps: 5, loop: true, phases: [["flight", 0]] },
    layers: [
        { id: "aura", x: -6, sx: 22, sy: 10, opacity: 0.66, draw: mist },
        {
            id: "wake",
            draw: (t, r, p) =>
                emit({ count: 16, spread: 1, cycles: 1, life: 1 }, t, r, (age, a, b) => {
                    const x = -8 - age * 24,
                        y = (a - 0.5) * 15
                    return `<path d="M${x} ${y}l${4 + b * 5} ${-y * 0.32} -3 1Z" opacity="${1 - age}" fill="${p.light}"/>`
                }),
        },
        {
            id: "ribbons",
            sy: [
                [0, 1],
                [0.33, 0.8],
                [0.66, 1.15],
                [1, 1],
            ],
            draw: (_, r, p) =>
                `<path fill="${p.frost}" opacity=".68" d="M-35 -3Q-14 -1 -5 -5L1 0 -29 5 -14 1Z"/><path fill="white" d="M-26 0L-6 -2 -3 2Z"/>`,
        },
        { id: "barbs", draw: (_, r, p) => crystal(p, -12, -5, 4, 12, 108) + crystal(p, -11, 6, 4, 10, 66) },
        { id: "lance", draw: (_, r, p) => crystal(p, -9, 0, 10, 24, 90) },
        { id: "shine", draw: (t) => glint(-5 + 16 * t, -2 + 2 * t, 3.4) },
    ],
}
