import { emit, type FxRigDefinition, type FxLayer } from "../../../scripts/fx-rig/compose.ts"
import { crystal, glint, gradients, ice } from "../parts/ice.ts"

// Four independent frost fronts. Keep the corners in play and the center clear.
const rim: FxLayer["draw"] = (t, r, p) =>
    [0, 90, 180, 270]
        .map((angle) => {
            let cracks = ""
            for (let i = 0; i < 38; i++) {
                const x = -94 + i * 5,
                    h = 2 + r() ** 3 * 12
                cracks += `<path d="M${x} -96l-2 ${h * 0.5} 4 -1 -5 ${h * 0.6} 3 ${-h * 0.45} -4 1Z" fill="${p.frost}" opacity="${0.2 + r() * 0.45}"/>`
                if (i % 5 === 0) cracks += crystal(p, x, -94, 2 + r() * 2, h * 0.7, 145 + r() * 30)
            }
            return `<g transform="rotate(${angle})">${cracks}${glint(-92 + 184 * t, -95, 3)}</g>`
        })
        .join("")

function snow(count: number, size: number, drift: number): FxLayer["draw"] {
    return (t, r, p) =>
        emit({ count, life: 1, spread: 1, cycles: 1 }, t, r, (age, a, b, i) => {
            const x = (a - 0.5) * (184 - drift) + (age - 0.5) * drift,
                y = (b - 0.5) * 150 + 30 * (age - 0.5)
            const scale = size * (0.4 + 0.6 * a)
            return `<g transform="translate(${x} ${y}) scale(${scale})" opacity="${Math.sin(age * Math.PI) * 0.92}">
            <path fill="${p.light}" d="M-6 -4 Q2 -1 1 1Q0 2 -6 -4"/>${i % 4 === 0 ? glint(0, 0, 3) : ""}</g>`
        })
}

export const blizzard: FxRigDefinition = {
    id: "blizzard",
    seed: 312,
    width: 208,
    height: 208,
    resolution: 2,
    anchor: { x: 0.5, y: 0.5 },
    orientation: "radial",
    palette: ice,
    defs: (p) =>
        gradients(p) +
        `<linearGradient id="bank" x2="0" y2="100%"><stop stop-color="${p.frost}" stop-opacity=".3"/><stop offset="1" stop-color="${p.blue}" stop-opacity="0"/></linearGradient>`,
    clip: { count: 5, fps: 15, loop: true, phases: [["squall", 0]] },
    layers: [
        {
            id: "ground",
            draw: (_, r, p) =>
                `<rect x="-96" y="-96" width="192" height="192" rx="3" fill="${p.blue}" fill-opacity=".12" stroke="${p.light}" stroke-opacity=".65"/>` +
                [0, 90, 180, 270].map((a) => `<path transform="rotate(${a})" d="M-96 -96H96L78 -78H-78Z" fill="url(#bank)"/>`).join(""),
        },
        { id: "rime", draw: rim },
        { id: "fine", draw: snow(200, 0.47, 24) },
        {
            id: "wind",
            draw: (t, r, p) =>
                emit(
                    { count: 14, life: 1, spread: 1, cycles: 1 },
                    t,
                    r,
                    (age, a, b) =>
                        `<path transform="translate(${(a - 0.5) * 90 + (age - 0.5) * 32} ${(b - 0.5) * 130 + age * 11})" d="M-29 -17 Q-10 1 28 9 Q-4 5 -29 -17" fill="${p.frost}" opacity="${0.28 * Math.sin(age * Math.PI)}"/>`,
                ),
        },
        { id: "snow", draw: snow(72, 1, 38) },
    ],
}
