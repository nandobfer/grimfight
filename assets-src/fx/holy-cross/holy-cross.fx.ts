import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { aura, dissolve, fragments, radiance } from "../parts/paladin.ts"
import { glint } from "../parts/holy.ts"

export const holyCross: FxRigDefinition = {
    ...aura,
    id: "holy-cross",
    seed: 127,
    clip: {
        fps: 15,
        count: 10,
        loop: false,
        phases: [
            ["open", 0],
            ["pulse", 0.4],
            ["fade", 0.7],
        ],
    },
    layers: [
        radiance,
        {
            id: "wings",
            opacity: dissolve,
            draw: () =>
                [-1, 1]
                    .map(
                        (s) =>
                            `<path transform="scale(${s} 1)" fill="url(#gilt)" stroke="#fff9a0" d="M22 1 L29 -6 Q28 11 9 16 L21 7 L16 8Z"/>`,
                    )
                    .join(""),
        },
        {
            id: "arms",
            opacity: dissolve,
            sx: [
                [0, 0.12],
                [0.3, 1.09, "out"],
                [0.5, 1],
                [0.7, 1.06],
                [1, 0.6],
            ],
            draw: () =>
                [0, 90, 180, 270]
                    .map(
                        (a) =>
                            `<g transform="rotate(${a})"><path d="M-5 0 L-7 -17 L0 -20 L7 -17 L5 0" fill="url(#gilt)" stroke="#76321d" stroke-width="1.5"/><path fill="#fffde1" d="M-3 0 L-4 -15 L0 -17 L4 -15 L3 0Z"/></g>`,
                    )
                    .join(""),
        },
        {
            id: "jewel",
            opacity: dissolve,
            draw: () => '<path fill="#1a9d98" stroke="#ffbf24" stroke-width="2" d="M0 -6 L6 0 L0 6 L-6 0Z"/>',
        },
        { id: "pulse", draw: (t, _, p) => glint(0, 0, 5 + 4 * Math.cos(t * 3 * Math.PI), p) },
        fragments,
    ],
}
