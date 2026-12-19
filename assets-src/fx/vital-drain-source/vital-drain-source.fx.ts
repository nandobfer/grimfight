import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { spectral, splinters, wave } from "../parts/vital-drain.ts"

export const drainSource: FxRigDefinition = {
    ...spectral,
    id: "vital-drain-source",
    seed: 148,
    width: 54,
    height: 54,
    orientation: "radial",
    clip: { fps: 24, count: 12, loop: true, phases: [["tear", 0]] },
    layers: [
        { id: "rift", draw: (t) => `<ellipse rx="${16 + wave(t)}" ry="13" fill="url(#aura)"/>` },
        {
            id: "cracks",
            draw: (t, _, p) =>
                Array.from(
                    { length: 6 },
                    (_, i) =>
                        `<g transform="rotate(${60 * i + 6 * wave(t)})"><path fill="${p.ink}" stroke="${p.flame}" stroke-width=".8"
            d="M4 0 L13 -5 12 -2 ${21 + wave(t + i * 0.25) * 2} -3 9 2 10 -1Z"/>
            <path stroke="${p.edge}" fill="none" d="M4 0L12 -3 11 0 17 -2"/></g>`,
                ).join(""),
        },
        { id: "chips", draw: splinters(false) },
    ],
}
