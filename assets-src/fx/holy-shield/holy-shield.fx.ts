import { emit, type FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { filament, glint, halo } from "../parts/holy.ts"
import { metal, palette, shield } from "../parts/paladin.ts"

const tau = Math.PI * 2
export const holyShield: FxRigDefinition = {
    id: "holy-shield",
    seed: 124,
    width: 80,
    height: 56,
    resolution: 2,
    anchor: { x: 0.675, y: 0.5 },
    orientation: "right",
    palette,
    defs: metal,
    // Eight intervals of the legacy five-frame ping-pong, now turning in one direction.
    clip: {
        count: 16,
        fps: 30,
        loop: true,
        phases: [
            ["face", 0],
            ["edge", 0.25],
            ["back", 0.5],
            ["return", 0.75],
        ],
    },
    layers: [
        {
            id: "wake",
            draw: (t) => `<path fill="url(#silk)" d="M-51 0 Q-18 ${-4 + 3 * Math.sin(t * tau)} 2 -14 V14 Q-16 5 -51 0"/>
          <path fill="url(#silk)" d="M-43 -11 L3 -16 V-11Z M-46 10 L2 16 V10Z"/>${halo(24, 24)}`,
        },
        {
            id: "sparks",
            draw: (t, r, p) =>
                emit({ count: 16, life: 0.8, cycles: 2, spread: 1 }, t, r, (age, a, b, i) =>
                    glint(-8 - 39 * age, (i % 2 ? 1 : -1) * (4 + a * 12), Math.sin(age * Math.PI) * (1 + b * 2), p),
                ),
        },
        { id: "plate", draw: (t, _, p) => `<g transform="rotate(-90) skewX(${9 * Math.sin(tau * t)})">${shield(p, tau * t)}</g>` },
        {
            id: "orbit",
            draw: (t, _, p) => `<g transform="rotate(${360 * t})">${filament("M-19 -3 Q-15 -23 7 -18", 1.2, p)}${glint(7, -18, 4, p)}</g>`,
        },
    ],
}
