import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { aura, dissolve, fragments, radiance, sword } from "../parts/paladin.ts"
import { glint } from "../parts/holy.ts"

export const holySwords: FxRigDefinition = {
    ...aura,
    id: "holy-swords",
    seed: 126,
    clip: {
        fps: 15,
        count: 16,
        loop: false,
        phases: [
            ["draw", 0],
            ["strike", 0.25],
            ["shed", 0.7],
        ],
    },
    layers: [
        radiance,
        ...[-1, 1].map((side) => ({
            id: `sword${side}`,
            opacity: dissolve,
            draw: (t: number) => {
                const reach = Math.max(0, 1 - 4 * t),
                    fade = Math.max(0, t - 0.7) * 25
                return `<g transform="translate(${side * (fade - 17 * reach)} ${-fade}) rotate(${side * (45 - 36 * reach)})">${sword}</g>`
            },
        })),
        {
            id: "strike",
            opacity: [
                [0, 0],
                [0.2, 0],
                [0.25, 1],
                [0.46, 0],
            ],
            draw: (t, _, p) =>
                glint(0, 0, 10, p) +
                [0, 90, 180, 270].map((a) => `<path transform="rotate(${a})" fill="#fffbbb" d="M5 -1 L${8 + 55 * t} 0 L5 1Z"/>`).join(""),
        },
        fragments,
    ],
}
