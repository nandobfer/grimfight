import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { nature, leaf, mirror, pollen } from "../parts/nature.ts"

export const natureHeal: FxRigDefinition = {
    ...nature,
    id: "nature-heal",
    seed: 126,
    width: 86,
    height: 98,
    resolution: 0.5,
    clip: {
        count: 12,
        fps: 15,
        loop: false,
        phases: [
            ["pulse", 0],
            ["bloom", 0.25],
            ["rise", 0.65],
        ],
    },
    layers: [
        {
            id: "pulse",
            y: 18,
            sx: [
                [0, 0.36],
                [0.4, 1, "out"],
            ],
            opacity: [
                [0, 1],
                [0.65, 0],
            ],
            draw: () => `<ellipse rx="36" ry="13" fill="url(#dew)"/><path fill="#eaff91" d="M-31 -3Q0 11 31 -3Q0 17 -31 -3"/>`,
        },
        {
            id: "sprouts",
            y: [
                [0, 20],
                [0.5, 12],
                [1, -11],
            ],
            sx: [
                [0, 0.32],
                [0.35, 1, "out"],
            ],
            opacity: [
                [0, 1],
                [0.55, 1],
                [1, 0],
            ],
            draw: (t) =>
                mirror((side) => {
                    const open = Math.min(1, t * 3)
                    return (
                        `<path fill="url(#blade)" d="M3 9Q30 2 21 -23Q35 3 3 9"/><circle cx="21" cy="-21" r="13" fill="url(#dew)"/>` +
                        leaf(23, -11, 52 * open, 1) +
                        leaf(23, -15, -44 * open, 0.8) +
                        leaf(22, -20, side * 12, 1)
                    )
                }),
        },
        pollen(29, 69),
    ],
}
