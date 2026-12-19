import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { filament, glint, gradients, halo, holy, sparks } from "../parts/holy.ts"

export const holybolt: FxRigDefinition = {
    id: "holybolt",
    width: 80,
    height: 40,
    anchor: { x: 0.7, y: 0.5 },
    resolution: 2,
    orientation: "right",
    seed: 117,
    palette: holy,
    defs: gradients,
    clip: { fps: 15, count: 8, loop: true, phases: [["flight", 0]] },
    layers: [
        { id: "bloom", draw: (t) => halo(21, 14 + 2 * Math.cos(2 * Math.PI * t)) },
        {
            id: "tail",
            draw: (t, r, p) => {
                const bend = 4 * Math.sin(2 * Math.PI * t)
                return (
                    `<path fill="url(#silk)" d="M-53 0 Q-26 ${bend} -4 -5 L6 0 -4 5 Q-26 ${bend} -53 0"/>` +
                    [-1, 1].map((side) => filament(`M-39 ${side * 4 + bend} Q-24 ${-side * 8} -12 ${side * 3} T6 0`, 0.85, p)).join("")
                )
            },
        },
        {
            id: "facet",
            draw: (_, r, p) => `<path d="M-14 0 L-3 -6 17 0 -3 6Z" fill="${p.gold}" stroke="${p.amber}"/>
            <path d="M-13 0 L-3 -5 16 0 -4 2Z" fill="${p.ivory}"/><path d="M-4 2 L16 0 -3 5Z" fill="${p.lemon}"/>`,
        },
        { id: "flare", draw: (t, r, p) => glint(-3, 0, 7 + Math.cos(t * 2 * Math.PI), p) },
        { id: "motes", draw: sparks(13, 0, 2.6) },
    ],
}
