import { emit, type FxLayer } from "../../../scripts/fx-rig/compose.ts"
import { lick, tau } from "./fire.ts"

// Lenticular cuts with a hooked leading edge. The inner arc stays sharp as the wake tears away.
export const talons: FxLayer["draw"] = (t, random, p) =>
    [-1, 0, 1]
        .map((i) => {
            const bend = 14 + 4 * i
            const blade = (width: number, color: string) =>
                `<path fill="${color}" d="M-110 20 Q-14 ${-bend - width} 110 -21 Q-6 ${-bend + width} -110 20Z"/>`
            const flames = Array.from({ length: 10 }, (_, j) => {
                const u = (j + random()) / 11 + 0.04
                const y = 20 - 41 * u - 2 * bend * u * (1 - u)
                const phase = tau * (random() + t * 2)
                return `<g transform="translate(${216 * u - 108} ${y}) rotate(${150 + random() * 22}) scale(${8 + random() * 16} 7)">${lick(phase, p.orange)}<g transform="scale(.65 .6)">${lick(phase, p.gold)}</g></g>`
            }).join("")
            return `<g transform="translate(0 ${i * 10}) scale(${1 - 0.09 * Math.abs(i)} 1)">
        <g opacity=".44">${blade(15, p.red)}</g>${flames}${blade(8, "url(#tail)")}${blade(5, p.gold)}${blade(2.7, p.hot)}
    </g>`
        })
        .join("")

export const embers: FxLayer["draw"] = (t, random, p) =>
    emit({ count: 76, life: 0.43, spread: 0.26 }, t - 0.32, random, (age, a, b, i) => {
        const x = (a - 0.5) * 170 + 14 * age
        const y = (i % 2 ? 1 : -1) * x * 0.18 + (b - 0.5) * (15 + 24 * age)
        const length = 1 + 10 * (1 - age)
        return `<g transform="translate(${x} ${y}) rotate(${b * 65 - 35})" opacity="${Math.min(1, age * 8, (1 - age) * 2)}">
            <ellipse rx="6" ry="4" fill="url(#halo)"/><path fill="${age < 0.4 ? p.hot : age < 0.7 ? p.gold : p.orange}" d="M2 0L0 -1.4L-${length} 0L0 1.4Z"/>
        </g>`
    })
