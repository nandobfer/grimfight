import { emit, type FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { fire, gradients, glow, core, corona, sparks, tau, smoke, shockwave } from "../parts/fire.ts"
const center = { x: -41.475, y: -39 }
export const explosion: FxRigDefinition = {
    id: "explosion",
    seed: 133,
    width: 192,
    height: 208,
    anchor: { x: 0.6875, y: 0.75 },
    resolution: 1,
    orientation: "radial",
    palette: fire,
    defs: gradients,
    clip: {
        fps: 30,
        count: 27,
        loop: false,
        phases: [
            ["ignite", 0],
            ["rupture", 0.055],
            ["peak", 0.18],
            ["split", 0.3],
            ["cool", 0.48],
            ["smoke", 0.67],
        ],
    },
    layers: [
        {
            id: "smoke",
            ...center,
            opacity: [
                [0, 0],
                [0.27, 0.85],
                [0.72, 0.59],
                [1, 0],
            ],
            draw: smoke({ count: 15, life: 0.78, spread: 0.22 }),
        },
        {
            id: "ignite",
            sx: [
                [0, 36],
                [0.18, 0],
            ],
            draw: glow,
        },
        {
            id: "bridge",
            x: [
                [0, 0],
                [0.14, center.x, "out"],
            ],
            y: [
                [0, 0],
                [0.14, center.y, "out"],
            ],
            sx: [
                [0, 13],
                [0.14, 30],
                [0.27, 0],
            ],
            draw: core,
        },
        {
            id: "radiance",
            ...center,
            sx: [
                [0, 0],
                [0.16, 77, "out"],
                [0.7, 0],
            ],
            draw: glow,
        },
        {
            id: "pressure",
            ...center,
            sx: [
                [0, 0],
                [0.16, 28, "out"],
                [0.38, 57],
            ],
            opacity: [
                [0, 1],
                [0.18, 0.89],
                [0.38, 0],
            ],
            draw: shockwave("#fff7ac", "#ff8437"),
        },
        {
            id: "front",
            ...center,
            sx: [
                [0, 0],
                [0.16, 37, "out"],
                [0.38, 32],
                [0.69, 2],
            ],
            opacity: [
                [0, 1],
                [0.35, 1],
                [0.67, 0],
            ],
            draw: corona(19),
        },
        {
            id: "plumes",
            ...center,
            draw: (t, r, p) =>
                emit({ count: 14, life: 0.52, spread: 0.22 }, t, r, (age, a, b, i) => {
                    const angle = ((i + a) * tau) / 14,
                        d = age * (26 + 17 * b),
                        size = Math.sin(age * Math.PI) * (5 + b * 7)
                    return `<g transform="translate(${Math.cos(angle) * d} ${Math.sin(angle) * d - age * 22}) scale(${size})" opacity="${1 - age ** 2}">${core(t + a)}</g>`
                }),
        },
        {
            id: "heart",
            ...center,
            sx: [
                [0, 0],
                [0.16, 19],
                [0.49, 0],
            ],
            draw: core,
        },
        { id: "embers", ...center, draw: sparks(48, 75) },
    ],
}
