import { emit, type FxLayer, type FxPalette } from "../../../scripts/fx-rig/compose.ts"

export const nature = {
    anchor: { x: 0.5, y: 0.5 },
    orientation: "radial",
    resolution: 1,
    palette: { deep: "#053639", jade: "#00ce86", bud: "#aaff43", light: "#ffffdc" },
    defs: (p: FxPalette) => `
        <radialGradient id="vapor"><stop stop-color="#acffda"/><stop offset=".52" stop-color="#12cf90" stop-opacity=".76"/><stop offset="1" stop-color="#005356" stop-opacity="0"/></radialGradient>
        <radialGradient id="dew"><stop stop-color="${p.light}"/><stop offset=".32" stop-color="${p.bud}" stop-opacity=".8"/><stop offset="1" stop-color="${p.jade}" stop-opacity="0"/></radialGradient>
        <linearGradient id="blade" x2="0" y2="1"><stop stop-color="${p.light}"/><stop offset=".45" stop-color="${p.bud}"/><stop offset="1" stop-color="${p.jade}"/></linearGradient>
        <linearGradient id="mist" x2=".3" y2="1"><stop stop-color="#72ffcd"/><stop offset=".36" stop-color="${p.jade}" stop-opacity=".5"/><stop offset="1" stop-color="${p.deep}" stop-opacity=".08"/></linearGradient>`,
} as const

export function leaf(x: number, y: number, angle: number, size: number) {
    return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${size})">
        <path fill="url(#blade)" stroke="#08644a" stroke-width=".6" d="M0 0Q-8 -6 2 -14Q7 -3 0 0"/>
        <path fill="#ffffdc" d="M0 0Q-2 -5 2 -12Q0 -7 0 0"/></g>`
}

export function pollen(radius: number, rise: number): FxLayer {
    return {
        id: "pollen",
        draw: (t, r, p) =>
            emit({ count: 26, life: 0.52, spread: 0.48 }, t, r, (age, a, b, i) => {
                const x = (a - 0.5) * radius * 2 + 3 * Math.sin(age * 6 + i),
                    y = rise * (0.32 - age * 0.9) + 6 * b
                return `<g transform="translate(${x} ${y}) scale(${Math.sin(Math.PI * age) * (0.55 + b * 0.5)})"><circle r="4" fill="url(#dew)"/><path fill="${p.light}" d="M0 -3L1 -1L3 0L1 1L0 3L-1 1L-3 0L-1 -1Z"/></g>`
            }),
    }
}

export const mirror = (draw: (side: number) => string) =>
    [-1, 1].map((side) => `<g transform="scale(${side} 1)">${draw(side)}</g>`).join("")

export function fangJaw() {
    return mirror(
        () => `<path fill="#40172d" stroke="#7fffcd" stroke-width="1" d="M0 -9Q10 -10 20 -3Q17 7 9 11L10 0L6 4L4 -1L0 2"/>
        <path fill="#ffffe7" d="M0 -6Q9 -7 18 -3Q16 4 11 8L12 -2L9 -3L6 2L5 -4L2 -1L0 -3"/>
        <path fill="#ff4454" d="M11 8L12 2L14 4Z"/>`,
    )
}

export function clawFan(t: number) {
    return [-1, 0, 1]
        .map((i) => {
            const tip = 92 - Math.abs(i) * 12,
                arc = -13 + i * 3 + 6 * t
            return `<g transform="translate(${i * 4} ${i * 9})"><path fill="#042632" stroke="#50ffc1" stroke-width="1.2" d="M-${tip} -22Q-12 ${arc} ${tip} 24Q-14 ${arc + 16} -${tip} -22"/>
        <path fill="#ffffeb" d="M-${tip} -22Q-12 ${arc + 2} ${tip} 24Q-12 ${arc + 10} -${tip} -22"/></g>`
        })
        .join("")
}
