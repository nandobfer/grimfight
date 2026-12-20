import { emit, type FxLayer } from "../../../scripts/fx-rig/compose.ts"
import { crystal, glint, gradients, ice } from "./ice.ts"

export const frost = {
    palette: ice,
    defs: gradients,
    resolution: 2,
    anchor: { x: 0.5, y: 0.5 },
    orientation: "radial",
    seed: 197,
} as const

const turn = Math.PI * 2

// A broken halo, open over the face. The right side gathers at the bow.
export const converge: FxLayer["draw"] = (t, random, p) => {
    const pulse = Math.cos(turn * t)
    const crescents = [1, -1]
        .map(
            (side) => `<g transform="scale(1 ${side}) rotate(${10 * pulse})">
        <path fill="${p.blue}" opacity=".6" d="M-31 5Q-23 -33 16 -20Q-18 -26 -31 5"/>
        <path fill="${p.light}" d="M-28 1Q-19 -29 9 -21Q-17 -25 -28 1"/>
        <path fill="${p.frost}" d="M-15 -16Q13 -35 28 -2Q11 -28 -15 -16"/></g>`,
        )
        .join("")
    return (
        crescents +
        emit({ count: 16, spread: 1, cycles: 1, life: 1 }, t, random, (age, a, b, i) => {
            const angle = (i % 2 ? 1 : -1) * (1 - age) * Math.PI
            const x = (22 + 10 * a - 6 * age) * Math.cos(angle),
                y = (21 + 9 * b) * Math.sin(angle)
            const size = (6 + 7 * b) * Math.sin(Math.PI * age)
            return `<g opacity="${Math.sin(Math.PI * age)}">${crystal(p, x, y, size * 0.5, size, (angle * 180) / Math.PI + 90)}${glint(x, y, size * 0.45)}</g>`
        })
    )
}

export const helix: FxLayer["draw"] = (t, random, p) => {
    const bend = 13 * Math.sin(turn * t)
    const ribbons = [1, -1]
        .map(
            (side) => `<g transform="scale(1 ${side})">
        <path fill="${side === 1 ? p.frost : p.blue}" d="M-55 0C-31 ${bend * 2} -24 ${-bend * 2} 2 -2L2 4C-23 ${5 - bend * 2} -32 ${bend * 2} -55 0"/>
        <path fill="white" d="M-53 0C-31 ${bend * 2} -24 ${-bend * 2} 0 -2L0 0C-24 ${2 - bend * 2} -31 ${bend * 2} -53 0"/></g>`,
        )
        .join("")
    return (
        ribbons +
        emit({ count: 24, spread: 1, cycles: 1, life: 1 }, t, random, (age, a, b) => {
            const x = -9 - 43 * age,
                y = (a - 0.5) * 24
            return `<g opacity="${1 - age}">${crystal(p, x, y, 2, 3 + b * 6, 90 + y)}${glint(x, y, 2)}</g>`
        })
    )
}

export const rupture: FxLayer["draw"] = (t, random, p) =>
    Array.from({ length: 12 }, (_, i) => {
        const radius = Math.sqrt(t) * 25
        const length = (i % 2 ? 15 : 22) * (1 - t)
        return `<g transform="rotate(${30 * i + random() * 12})">${crystal(p, 0, -radius, length * 0.43, length, 0)}${glint(0, -radius - 3, length * 0.25)}</g>`
    }).join("")
