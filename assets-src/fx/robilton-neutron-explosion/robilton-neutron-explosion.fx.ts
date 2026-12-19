import { gravity } from "../parts/gravity.ts"
import { bloom } from "../parts/arcane.ts"
import { emit } from "../../../scripts/fx-rig/compose.ts"
export const explosion = gravity(
    "neutron-explosion",
    152,
    [
        {
            ...bloom(71),
            opacity: [
                [0, 0.68],
                [0.09, 1],
                [0.38, 0.35],
                [1, 0],
            ],
        },
        {
            id: "shock",
            opacity: [
                [0, 1],
                [1, 0],
            ],
            sx: [
                [0, 1],
                [1, 0.24, "smooth"],
            ],
            draw: (t, r, p) =>
                emit(
                    { count: 42, spread: 0, life: 1 },
                    t,
                    r,
                    (age, a, b, i) =>
                        `<path transform="rotate(${(i * 360) / 42 + age * 30})" fill="${i % 2 ? p.hot : p.light}" d="M${a * 38} 0L${48 + b * 19} -3L${i % 3 ? 48 + b * 20 : 70} 0L${38 + b * 10} 1Z"/>`,
                ) + `<circle r="69" stroke="white" stroke-width="${2 * (1 - t)}" fill="none"/>`,
        },
        {
            id: "flash",
            opacity: [
                [0, 1],
                [0.5, 0],
            ],
            draw: () => '<path fill="white" d="M-73 0L-10 -6 0 -60 10 -6 73 0 10 6 0 60 -10 6Z"/>',
        },
    ],
    12,
    false,
)
explosion.clip.fps = explosion.clip.count / 0.32
explosion.clip.phases = [
    ["impact", 0],
    ["collapse", 0.25],
    ["fade", 0.7],
]
