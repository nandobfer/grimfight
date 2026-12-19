import { emit, type FxLayer } from "../../../scripts/fx-rig/compose.ts"
import { glint } from "./ice.ts"

// Signed travel: a wake falls behind the core, airborne snow races ahead.
export function powder(count: number, travel: number, spread: number, size: number, cycles: number): FxLayer["draw"] {
    return (t, random, p) =>
        emit({ count, spread: 1, life: 0.94, cycles }, t, random, (age, a, b, i) => {
            const x = travel * age
            const y = spread * ((a * 2 - 1) * (0.46 + 0.5 * age) + 0.1 * Math.sin(age * 7 + i))
            const r = size * (0.45 + 0.65 * b) * (1 - 0.55 * age)
            const grain = i % 5 === 0 ? glint(0, 0, 2.1) : `<path fill="${i % 3 ? p.white : p.frost}" d="M-1.6 0Q0 -1.9 1 .1Q.3 1.6 -1.6 0"/>`
            return `<g transform="translate(${x} ${y}) rotate(${age * 110}) scale(${r})" opacity="${Math.sin(Math.PI * age)}">${grain}</g>`
        })
}

export function drift(phase: number, thickness: number): FxLayer["draw"] {
    return (t, _, p) => {
        const wave = Math.sin((t + phase) * 2 * Math.PI) * 11
        const apex = -15 + wave
        return `<path fill="url(#wind)" d="M-117 7C-46 ${wave - 41} 14 39 76 ${apex}Q99 ${apex - 12} 110 ${wave}C63 ${apex - 9} 57 48 -25 ${thickness}Q-70 ${wave - 22} -117 7"/>
        <path fill="${p.light}" d="M-97 -3C-45 ${wave - 27} 26 38 82 ${apex - 3}C28 43 -46 ${wave - 24} -97 -3"/>`
    }
}
