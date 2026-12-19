import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { aura, dissolve, fragments, kite, radiance, shield } from "../parts/paladin.ts"
import { glint } from "../parts/holy.ts"

export const holyShieldAura: FxRigDefinition = {
    ...aura,
    id: "holy-shield-aura",
    seed: 125,
    clip: {
        fps: 15,
        count: 16,
        loop: false,
        phases: [
            ["trace", 0],
            ["guard", 0.25],
            ["scatter", 0.7],
        ],
    },
    layers: [
        radiance,
        {
            id: "trace",
            opacity: [
                [0, 1],
                [0.35, 1],
                [0.6, 0],
            ],
            draw: (t) =>
                [-1, 1]
                    .map(
                        (side) =>
                            `<path transform="scale(${side} 1)" d="${kite}" fill="none" stroke="#fffba3" stroke-width="2" stroke-dasharray="${Math.min(54, 6 + t * 215)} 120"/>`,
                    )
                    .join(""),
        },
        { id: "guard", opacity: dissolve, draw: (t, _, p) => shield(p) + glint(13 * Math.sin((t - 0.44) * 5), -13, 4, p) },
        ...[-1, 1].map((side) => ({
            id: `wing${side}`,
            opacity: dissolve,
            draw: (t: number) =>
                `<path transform="scale(${side} 1) translate(${12 * Math.max(0, 1 - t * 3)} 0)" d="M17 -8 L24 -14 Q24 9 6 18 Q19 6 17 -8" fill="url(#gilt)" stroke="#fff6be"/>`,
        })),
        fragments,
    ],
}
