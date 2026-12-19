import { emit, type FxPalette } from "../../../scripts/fx-rig/compose.ts"

export const palette = { void: "#130827", ink: "#341164", arc: "#7633ff", flame: "#be83ff", edge: "#fcedff" }
export const defs = (p: FxPalette) => `
    <linearGradient id="blade" x2="0" y2="1">
        <stop stop-color="${p.edge}"/><stop offset=".25" stop-color="${p.flame}"/>
        <stop offset=".56" stop-color="${p.arc}"/><stop offset="1" stop-color="${p.ink}"/>
    </linearGradient>
    <radialGradient id="aura">
        <stop offset=".44" stop-color="${p.void}" stop-opacity="0"/>
        <stop offset=".72" stop-color="${p.void}" stop-opacity=".85"/>
        <stop offset=".87" stop-color="${p.arc}" stop-opacity=".6"/>
        <stop offset="1" stop-color="${p.arc}" stop-opacity="0"/>
    </radialGradient>`

// Local coordinates along the cutting edge. The hollow side tears into two barbs.
export function blade(t: number) {
    const bend = 32 - t * 27
    return `<path d="M-87 12 Q-13 ${-bend * 2} 86 -6 Q44 -2 11 ${16 - bend}
        L26 ${6 - bend} Q-12 ${19 - bend} -48 19 L-31 3 Z"/>`
}

export function shard(x: number, y: number, angle: number, length: number, tint: string) {
    return `<path transform="translate(${x} ${y}) rotate(${angle})" fill="${tint}" d="M0 ${-length} L3 0 0 4 -2 0Z"/>`
}

export const embers = (rising: boolean) => (t: number, random: () => number, p: FxPalette) =>
    emit({ count: rising ? 28 : 23, life: 0.55, spread: 0.44 }, t, random, (age, a, b, i) => {
        const angle = a * Math.PI * 2
        const radius = rising ? 58 + b * 19 : 10 + age * (36 + b * 33)
        const x = Math.cos(angle) * radius
        const y = rising ? Math.sin(angle) * radius * 0.42 - age * 38 : Math.sin(angle) * radius * 0.76
        const tilt = rising ? 0 : a * 360 + 90
        return `<g opacity="${Math.sin(age * Math.PI)}">${shard(x, y, tilt, 3 + b * 9, i % 3 ? p.flame : p.edge)}</g>`
    })

const glyphs = ["M-5 7V-7L5 0H-5", "M0 8V-7M-6 -5L0 2 6 -5", "M0 -8L6 0 0 8 -6 0Z", "M-6 -7L6 7V-7L-6 7"]

export function runes(t: number, _: () => number, p: FxPalette) {
    return Array.from({ length: 16 }, (_, i) => {
        const opacity = Math.max(0, Math.min(1, t * 9 - (i % 4) * 0.5, (1 - t) * 9 - (i % 4) * 0.55))
        return `<g transform="rotate(${22.5 * i}) translate(0 -64)" opacity="${opacity}">
            <path d="${glyphs[i % 4]}" stroke="${p.edge}" stroke-width="3.6" fill="none" stroke-linejoin="round"/>
        </g>`
    }).join("")
}
