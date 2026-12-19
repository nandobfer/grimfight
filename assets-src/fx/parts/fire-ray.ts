import { emit, type FxLayer } from "../../../scripts/fx-rig/compose.ts"
import { lick, tau } from "./fire.ts"

// Taper the ripples at the joins so neighbouring strips can use different phases.
export function ribbon(halfWidth: number, color: string): FxLayer["draw"] {
    return (t, random) => {
        const phase = random() * tau
        const edge = (side: number) =>
            Array.from({ length: 65 }, (_, i) => {
                const x = side === 1 ? i : 64 - i
                const wave = tau * (x / 32 - t) + phase
                const ripple = Math.sin((Math.PI * x) / 64) * (0.25 * Math.sin(wave) + 0.15 * Math.cos(2 * wave + side))
                return `${x - 32},${halfWidth * (side + ripple)}`
            }).join(" ")
        return `<polygon fill="${color}" points="${edge(1)} ${edge(-1)}"/>`
    }
}

export const stream: FxLayer["draw"] = (t, random, p) =>
    emit({ count: 14, life: 0.95, spread: 1, cycles: 1 }, t, random, (age, a, b, i) => {
        const side = i % 2 ? 1 : -1
        const size = Math.sin(Math.PI * age)
        const x = -28 + 48 * age
        const y = side * (2 + a * 3)
        return `<g transform="translate(${x} ${y}) rotate(${side * (5 + b * 16)}) scale(${size * (10 + b * 11)} ${3 + a * 4})" opacity="${size}">
            ${lick(t * tau + a, p.orange)}<g transform="scale(.82 .52)">${lick(t * tau + b, p.gold)}</g></g>`
    })

export const cinders: FxLayer["draw"] = (t, random, p) =>
    emit(
        { count: 12, life: 0.8, spread: 1, cycles: 1 },
        t,
        random,
        (age, a, b, i) =>
            `<path transform="translate(${age * 53 - 26} ${(i % 2 ? 1 : -1) * (6 + a * 7)})" opacity="${Math.sin(age * Math.PI)}" fill="${b > 0.5 ? p.sun : p.gold}" d="M-5 0L1 -.8 3 0 1 .8Z"/>`,
    )
