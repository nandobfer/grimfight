import { emit, type FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { fire, glow, sparks, smoke } from "../parts/fire.ts"
import { lantern, pumpkinDefs, fireFront, shards } from "../parts/pumpkin.ts"

const split = 32 / 48
const age = (t: number) => (t - split) / (1 - split)
const embers = sparks(46, 103)
const soot = smoke({ count: 8, life: 0.65, spread: 0.3 })
export const explosivePumpkin: FxRigDefinition = {
    id: "explosive-pumpkin",
    seed: 148,
    width: 240,
    height: 240,
    resolution: 1,
    orientation: "radial",
    anchor: { x: 0.5, y: 0.5 },
    palette: fire,
    defs: pumpkinDefs,
    clip: {
        fps: 24,
        count: 48,
        loop: false,
        phases: [
            ["entry", 0],
            ["charge", 0.12],
            ["warning", 0.48],
            ["rupture", split],
            ["front", 0.71],
            ["scatter", 0.84],
        ],
    },
    layers: [
        {
            id: "heat",
            sx: [
                [0, 19],
                [0.49, 34],
                [0.64, 44],
                [split, 31],
                [0.78, 86],
                [0.91, 0],
            ],
            opacity: 0.69,
            draw: glow,
        },
        {
            id: "cinders",
            draw: (t, r, p) =>
                emit(
                    { count: 24, life: 0.23, spread: 0.58 },
                    t,
                    r,
                    (u, a, b) =>
                        `<path transform="translate(${(a - 0.5) * 65} ${-10 - u * (25 + 31 * b)}) rotate(${a * 50 - 25})" d="M0 0 Q-3 -1 1 -7 L2 -1Z" fill="${p.gold}" opacity="${1 - u}"/>`
                ),
        },
        {
            id: "shell",
            y: [
                [0, -45],
                [0.09, 3],
                [0.13, 0],
            ],
            rotation: [
                [0, -24],
                [0.1, 6],
                [0.15, 0],
                [0.54, 0],
                [0.59, -5],
                [0.64, 4],
            ],
            sx: [
                [0, 0.68],
                [0.09, 1.13],
                [0.13, 1],
                [0.49, 1.06],
                [0.6, 1.16],
                [0.65, 1.24],
            ],
            sy: [
                [0, 0.86],
                [0.09, 0.73],
                [0.13, 1],
                [0.49, 1.06],
                [0.6, 1.18],
                [0.65, 0.78],
            ],
            draw: (t) => (t < split ? lantern(t / split) : ""),
        },
        {
            id: "flash",
            sx: [
                [0, 0],
                [split, 0],
                [0.6875, 48],
                [0.76, 0],
            ],
            draw: (t) => (t < split ? "" : `<circle r="1" fill="url(#heat)"/>`),
        },
        { id: "soot", opacity: 0.36, draw: (t, r, p) => (t < split ? "" : soot(age(t), r, p)) },
        {
            id: "front",
            opacity: [
                [0, 1],
                [0.77, 1],
                [0.9, 0],
            ],
            draw: (t, r, p) => (t < split ? "" : fireFront(age(t), r, p)),
        },
        { id: "chips", draw: (t, r, p) => (t < split ? "" : shards(age(t), r, p)) },
        { id: "sparks", draw: (t, r, p) => (t < split ? "" : embers(age(t), r, p)) },
    ],
}
