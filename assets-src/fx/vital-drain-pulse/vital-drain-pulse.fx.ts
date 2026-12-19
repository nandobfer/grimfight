import { emit, type FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { glow, spectral, wisp } from "../parts/vital-drain.ts"

export const drainPulse: FxRigDefinition = {
    ...spectral,
    id: "vital-drain-pulse",
    seed: 150,
    width: 32,
    height: 22,
    anchor: { x: 0.6875, y: 0.5 },
    orientation: "right",
    clip: { fps: 24, count: 12, loop: true, phases: [["flow", 0]] },
    layers: [
        { id: "halo", draw: () => glow(9) },
        { id: "soul", draw: wisp },
        {
            id: "droplets",
            draw: (t, r, p) => emit({ count: 8, life: 0.8, spread: 1, cycles: 1 }, t, r, (age, a, b, i) =>
                `<circle cx="${-3 - age * 16}" cy="${(i % 2 ? 1 : -1) * (3 + a * 4)}" r="${(0.6 + b) * Math.sin(age * Math.PI)}" fill="${p.ice}"/>`),
        },
    ],
}
