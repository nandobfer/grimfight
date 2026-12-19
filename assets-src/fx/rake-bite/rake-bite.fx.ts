import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { nature, fangJaw, mirror, pollen } from "../parts/nature.ts"

export const rakeBite: FxRigDefinition = {
    ...nature,
    id: "rake-bite",
    seed: 127,
    width: 58,
    height: 60,
    resolution: 1.5,
    clip: {
        count: 11,
        fps: 50,
        loop: false,
        phases: [
            ["pierce", 0],
            ["release", 0.2],
            ["bleed", 0.6],
        ],
    },
    layers: [
        {
            id: "flash",
            opacity: [
                [0, 0.55],
                [0.1, 1],
                [0.2, 4 / 9],
                [0.36, 0],
            ],
            draw: () => '<ellipse rx="26" ry="15" fill="url(#dew)"/>',
        },
        {
            id: "jaws",
            rotation: -14,
            opacity: [
                [0, 1],
                [0.2, 1],
                [0.7, 0],
            ],
            draw: (t) => {
                // The first bleed tick can land on application. Release from contact.
                const gap = 3 + 10 * Math.max(0, t - 0.2)
                return `<g transform="translate(0 ${-gap})">${fangJaw()}</g><g transform="translate(0 ${gap}) scale(.82 -.75)">${fangJaw()}</g>`
            },
        },
        {
            id: "punctures",
            opacity: [
                [0, 1],
                [0.8, 1],
                [1, 0],
            ],
            draw: (t) =>
                mirror(
                    () =>
                        `<path fill="#ff3248" stroke="#771635" d="M11 -5Q16 1 10 ${7 + t * 11}Q12 7 7 4Z"/><circle cx="${8 + 15 * t}" cy="${-14 * t}" r="1.6" fill="#ff8690"/>`,
                ),
        },
        pollen(19, 35),
    ],
}
