import { emit, type FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { glow, spectral, wave } from "../parts/vital-drain.ts"
import { shard } from "../parts/necromancy.ts"

export const deathbolt: FxRigDefinition = {
    ...spectral,
    id: "deathbolt",
    seed: 147,
    width: 64,
    height: 40,
    anchor: { x: 0.6875, y: 0.5 },
    orientation: "right",
    clip: { count: 8, fps: 15, loop: true, phases: [["flight", 0]] },
    layers: [
        { id: "halo", draw: (t) => glow(17 + wave(t)) },
        {
            id: "fire",
            draw: (t, _, p) =>
                [-1, 1]
                    .map((side) => {
                        const y = wave(t + side * 0.18) * 5
                        return `<g transform="scale(1 ${side})"><path fill="${p.void}" stroke="${p.arc}" stroke-width="1.5"
                d="M10 0 Q6 -13 -11 -9 L-7 -7 Q-19 -5 -28 ${-10 + y} L-22 -4 Q-30 ${y} -41 ${y} Q-25 6 -15 4 L1 5Z"/>
                <path fill="url(#blade)" d="M8 0 Q0 -9 -14 -5 Q-20 ${y} -34 ${y} Q-16 ${y + 5} -8 1Z"/>
                <path stroke="${p.flame}" fill="none" d="M5 -5 Q-5 -15 -15 -10 T-33 ${-8 + y}"/></g>`
                    })
                    .join(""),
        },
        {
            id: "heart",
            draw: (t, _, p) => `${glow(13)}<path fill="${p.edge}" d="M9 0 Q3 -7 -5 -4 L-17 0 -6 3 Q2 8 9 0Z"/>
            <path fill="white" d="M-2 -${9 + wave(t)} L1 -2 12 0 1 2 -2 9 -3 1 -10 0 -3 -1Z"/>`,
        },
        {
            id: "ash",
            draw: (t, r, p) =>
                emit(
                    { count: 14, life: 0.9, spread: 1 },
                    t,
                    r,
                    (age, a, b, i) =>
                        `<g opacity="${Math.sin(Math.PI * age)}" transform="translate(${-6 - age * 30} ${(i % 2 ? 1 : -1) * (6 + a * 8)}) scale(.4)">${shard(0, 0, -90, 5 + b * 7, p.flame)}</g>`,
                ),
        },
    ],
}
