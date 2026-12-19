import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { glow, spectral, splinters, wave } from "../parts/vital-drain.ts"

export const drainReceiver: FxRigDefinition = {
    ...spectral,
    id: "vital-drain-receiver",
    seed: 149,
    width: 54,
    height: 54,
    orientation: "radial",
    clip: { fps: 24, count: 16, loop: true, phases: [["absorb", 0]] },
    layers: [
        {
            id: "vortex",
            rotation: [
                [0, 0],
                [1, 120],
            ],
            draw: (_, r, p) =>
                [0, 120, 240]
                    .map(
                        (a) =>
                            `<g transform="rotate(${a})"><path fill="url(#blade)" stroke="${p.ink}" d="M-20 3 C-17 -21 13 -16 3 1 Q-3 -16 -20 3Z"/>
            <path fill="none" stroke="${p.ice}" stroke-width="1.4" d="M-15 -5 Q0 -17 3 0"/></g>`,
                    )
                    .join(""),
        },
        { id: "chips", draw: splinters(true) },
        { id: "eye", draw: (t) => glow(10 + wave(t)) + `<path fill="white" d="M-7 0L-2 -2 0 -8 2 -2 7 0 2 2 0 8 -2 2Z"/>` },
    ],
}
