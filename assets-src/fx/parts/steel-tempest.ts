import { emit, type FxLayer } from "../../../scripts/fx-rig/compose.ts"
import { arcs, turn } from "./ki.ts"

export const steel = { edge: "#102e57", jade: "#368bd2", mint: "#99edff", heart: "#fcffff" }
export const metal = `<linearGradient id="steel">
    <stop stop-color="#1b4679"/><stop offset=".24" stop-color="#78c5ef"/>
    <stop offset=".4" stop-color="#ffffff"/><stop offset=".51" stop-color="#bad9f4"/>
    <stop offset=".53" stop-color="#4378ad"/><stop offset=".82" stop-color="#6adfff"/>
    <stop offset="1" stop-color="#ffffff"/></linearGradient>`

// Project tapered strips around the cone. Split at the equator so the far side
// passes behind the translucent core and the near edge catches the light.
export function helix(front: boolean): FxLayer {
    return {
        id: front ? "cutting-edges" : "far-wind",
        draw(t) {
            let paths = ""
            for (let i = 0; i < 4; i++) {
                const points = (offset: number) =>
                    Array.from({ length: 41 }, (_, j) => {
                        const u = j / 40
                        const angle = (u + (front ? 0 : 1)) * Math.PI
                        const h = (i + angle / turn) / 4
                        const wave = Math.sin(angle - turn * t + i * 1.6)
                        const radius = 6 + 17 * h + wave * 1.6
                        const x = radius * Math.cos(angle) + 2.3 * Math.sin(turn * (h - t))
                        const y = 21 - h * 40 + radius * 0.24 * Math.sin(angle) + wave * 1.3
                        const width = (3 + 4 * h) * Math.sin(u * Math.PI) ** 0.55 * (0.78 + wave * 0.22)
                        return `${x},${y + offset * width}`
                    })
                const strip = (a: number, b: number) => `M${points(a).join(" ")} L${points(b).reverse().join(" ")}Z`
                paths += `<path d="${strip(-0.5, 0.5)}" fill="url(#steel)" stroke="${steel.edge}" stroke-width="1.1"/>
                    <path d="${strip(0.08, 0.46)}" fill="${steel.heart}"/>`
            }
            return paths
        },
        opacity: front ? 1 : 0.65,
    }
}

export function vortex(id: string, y: number, radius: number): FxLayer {
    return { id, y, draw: (t) => `<g transform="scale(${radius / 14} ${radius / 46})">${arcs(3, t, 1, steel.edge)}</g>` }
}

export const filings: FxLayer = {
    id: "filings",
    draw: (t, random) =>
        emit({ count: 16, spread: 1, life: 1, cycles: 1 }, t, random, (age, a, b) => {
            const theta = turn * (a + t),
                size = (0.6 + b * 0.6) * Math.sin(Math.PI * age)
            const x = (13 + age * 13) * Math.cos(theta),
                y = 21 - 39 * age + 3 * Math.sin(theta)
            return `<path transform="translate(${x} ${y}) rotate(${360 * t + a * 180}) scale(${size})" d="M-3 1L2 -1L1 1Z" fill="white" stroke="#65ceff" stroke-width=".65"/>`
        }),
}
