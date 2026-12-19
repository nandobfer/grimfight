import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { wave } from "../parts/vital-drain.ts"
import { paired, cinders } from "../parts/trait-effects.ts"

export const feralThreat: FxRigDefinition = {
    id: "feral-threat",
    seed: 1511,
    width: 84,
    height: 96,
    resolution: 1,
    orientation: "radial",
    anchor: { x: 0.5, y: 0.5 },
    clip: {
        count: 10,
        fps: 19,
        loop: true,
        phases: [
            ["stalk", 0],
            ["flare", 0.25],
            ["recoil", 0.62],
        ],
    },
    palette: { edge: "#ffcb48", flame: "#ff4813" },
    defs: () =>
        `<linearGradient id="fang" x2=".2" y2="1"><stop stop-color="#ff320d"/><stop offset=".55" stop-color="#ff7814"/><stop offset="1" stop-color="#fff19e"/></linearGradient>`,
    layers: [
        {
            id: "talons",
            draw: (t) =>
                paired((side) => {
                    const p = wave(t + side * 0.06)
                    return `<g transform="translate(${p * 1.7} ${-p * 2})">
            <path stroke="#591127" stroke-width="2" fill="url(#fang)" d="M13 29Q29 16 20 -8L26 -2L22 ${-24 - 5 * p}Q32 -16 31 2L36 -5Q33 18 13 29Z"/>
            <path fill="#ffed93" d="M14 28Q31 12 23 -4L29 4Q28 16 14 28M25 -16L29 -9L29 -2Z"/>
            <path fill="#b51518" d="M30 10L36 2L32 11L24 20Z"/></g>`
                }),
        },
        {
            id: "eyes",
            draw: (t) =>
                paired(
                    () =>
                        `<g transform="translate(9 ${-12 - wave(t)}) scale(.85)"><path fill="#530f20" stroke="#ff5612" stroke-width="1.4" d="M3 2L20 -7L15 3L7 5Z"/><path fill="#ffda48" d="M5 2L17 -4L13 2L9 3Z"/><path d="M11 -2L13 -3L11 4Z" fill="#691017"/></g>`,
                ),
        },
        cinders(true),
    ],
}
