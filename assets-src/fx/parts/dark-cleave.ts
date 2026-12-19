import { emit, type FxPalette } from "../../../scripts/fx-rig/compose.ts"
import { shard } from "./necromancy.ts"

// Right-facing arc, relative to the launch pivot. Only the hollow side ripples.
export const edge = "M-10 -32 Q30 0 -10 32"
const wave = (t: number) => Math.sin(2 * Math.PI * t)

export const gradients = (p: FxPalette) => `
    <linearGradient id="wake">
        <stop stop-color="${p.arc}" stop-opacity="0"/>
        <stop offset=".68" stop-color="${p.arc}" stop-opacity=".65"/>
        <stop offset="1" stop-color="${p.flame}"/>
    </linearGradient>
    <linearGradient id="obsidian" x2="0" y2="1">
        <stop stop-color="${p.arc}"/><stop offset=".25" stop-color="${p.ink}"/>
        <stop offset=".5" stop-color="${p.void}"/><stop offset=".75" stop-color="${p.ink}"/>
        <stop offset="1" stop-color="${p.arc}"/>
    </linearGradient>`

export function ribbons(t: number) {
    return [-1, 1]
        .map((side) => {
            const tail = -27 + wave(t + side * 0.15) * 4
            return `<g transform="scale(1 ${side})" fill="url(#wake)">
            <path d="M6 0 Q4 16 -9 30 L-24 32 Q-11 26 -7 18 L${tail} 23 Q-10 13 -6 8 L-19 11 L-31 3Z"/>
            <path d="M-4 6 Q-14 14 ${tail} 15 L-12 10Z"/>
        </g>`
        })
        .join("")
}

export function crescent(t: number, _: () => number, p: FxPalette) {
    return `<path fill="url(#obsidian)" stroke="${p.void}" stroke-width="2" stroke-linejoin="round"
        d="${edge} Q0 18 -12 10 L-5 11 L${-13 + wave(t) * 3} 0 L-5 -11 L-12 -10 Q0 -18 -10 -32Z"/>`
}

export function veins(t: number, _: () => number, p: FxPalette) {
    return [-1, 1]
        .map(
            (side) => `<g transform="scale(1 ${side})">
        <path fill="${p.arc}" d="M-8 28 Q5 10 1 5 L3 13 Q1 20 -8 28 M-17 24 Q-4 15 -10 6 Q-1 13 -17 24"/>
        <path fill="${p.flame}" d="M5 1 L-3 ${6 + 2 * wave(t * 2)} L0 5 L-9 8 L-1 3 L-3 3Z"/>
    </g>`,
        )
        .join("")
}

export function splinters(t: number, random: () => number, p: FxPalette) {
    return emit({ count: 22, life: 0.64, spread: 1, cycles: 2 }, t, random, (age, a, b, i) => {
        const y = (i % 2 ? 1 : -1) * (3 + 25 * a + age * 5)
        return `<g transform="translate(${-5 - 23 * age} ${y}) scale(${0.65 - 0.4 * age})" opacity="${Math.sin(age * Math.PI)}">
            ${shard(0, 0, -90 - y * 0.55, 4 + b * 8, i % 3 ? p.flame : p.edge)}</g>`
    })
}
