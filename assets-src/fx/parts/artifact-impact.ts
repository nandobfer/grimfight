import { emit, type FxPalette } from "../../../scripts/fx-rig/compose.ts"

export const interiorOpacity = 0.32
export const point = (a: number, d: number) => `${d * Math.cos(a)} ${d * Math.sin(a)}`
export const arc = (r: number, a: number, b: number) => `M${point(a, r)}A${r} ${r} 0 0 1 ${point(b, r)}`
export const inside = (svg: string) => `<g clip-path="url(#area)">${svg}</g>`
export function materials(p: FxPalette, shape: string) {
    return `<clipPath id="area">${shape}</clipPath>
        <linearGradient id="edge"><stop stop-color="${p.dark}"/><stop offset=".6" stop-color="${p.mid}"/><stop offset="1" stop-color="${p.light}"/></linearGradient>
        <radialGradient id="spark"><stop stop-color="white"/><stop offset=".38" stop-color="${p.light}"/><stop offset="1" stop-color="${p.mid}" stop-opacity="0"/></radialGradient>`
}

export function splinters(t: number, rand: () => number, p: FxPalette, radius: number, half: number) {
    return emit({ count: half === Math.PI ? 64 : 24, life: 0.65, spread: 0.34 }, t, rand, (age, a, b, i) => {
        const d = radius * (0.39 + 0.58 * (1 - (1 - age) ** 3)) * (0.86 + 0.14 * b)
        const size = (0.4 + b) * Math.sin(age * Math.PI) ** 0.55
        return `<g transform="rotate(${((2 * a - 1) * half * 180) / Math.PI}) translate(${d} 0) rotate(${age * (i % 2 ? 145 : -90)}) scale(${size})">
            <path d="M-7 0L1 -2 5 0 0 2Z" fill="${p.mid}"/><path d="M-7 0L1 -2 5 0Z" fill="${p.light}"/>
            </g>`
    })
}

export function blade(length: number, bend: number, width: number, p: FxPalette) {
    const spine = `M0 0Q${length * 0.65} ${bend} ${length} 0`
    return `<path d="${spine}Q${length * 0.75} ${bend + width} 0 0" fill="url(#edge)"/><path d="${spine}" stroke="${p.light}" stroke-width="1.6" fill="none"/>`
}
