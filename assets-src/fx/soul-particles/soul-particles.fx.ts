import { emit, type FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { glow, spectral, wisp } from "../parts/vital-drain.ts"

export const soulParticles: FxRigDefinition = {
    ...spectral,
    id: "soul-particles",
    seed: 151,
    width: 168,
    height: 168,
    resolution: 1,
    orientation: "radial",
    clip: {
        fps: 15,
        count: 11,
        loop: false,
        phases: [
            ["rise", 0],
            ["converge", 0.54],
            ["fade", 0.8],
        ],
    },
    layers: [
        {
            id: "souls",
            draw: (t) =>
                Array.from({ length: 6 }, (_, i) => {
                    const age = Math.max(0, Math.min(1, (t + 0.07 - Math.floor(i / 2) * 0.12) / 0.78))
                    const x = 17 * (1 - age) + Math.sin(age * Math.PI) * (28 + i * 1.5)
                    const y = 38 - 75 * age
                    const angle = (Math.atan2(-75, -17 + Math.cos(age * Math.PI) * 100) * 180) / Math.PI
                    return `<g opacity="${Math.sin(age * Math.PI) ** 0.5}" transform="scale(${i % 2 ? 1 : -1} 1) translate(${x} ${y}) rotate(${angle}) scale(1.52)">${wisp(age + i * 0.35)}</g>`
                }).join(""),
        },
        {
            id: "dust",
            draw: (t, r, p) =>
                emit(
                    { count: 34, life: 0.55, spread: 0.43 },
                    t,
                    r,
                    (age, a, b, i) =>
                        `<circle cx="${(i % 2 ? 1 : -1) * (25 + 34 * a) * (1 - age * 0.5)}" cy="${38 - 86 * age - 20 * b}" r="${(1 + b * 2) * Math.sin(age * Math.PI)}" fill="${p.ice}"/>`,
                ),
        },
        {
            id: "flare",
            y: -37,
            opacity: [
                [0, 0],
                [0.4, 0],
                [0.68, 1],
                [0.93, 0],
            ],
            sx: [
                [0, 0.2],
                [0.68, 1],
                [1, 0.45],
            ],
            draw: () => glow(27) + '<path fill="#ceffff" d="M-38 0L-5 -4 0 -22 5 -4 38 0 5 4 0 22 -5 4Z"/>',
        },
    ],
}
