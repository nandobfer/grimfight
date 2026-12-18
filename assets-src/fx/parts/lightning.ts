import { emit, type FxLayer, type FxPalette } from "../../../scripts/fx-rig/compose.ts"

export const lightning = { core: "#f5ffff", ice: "#69faff", edge: "#197bff", fringe: "#7350ff" }
export const gradients = (p: FxPalette) => `
    <radialGradient id="corona">
        <stop stop-color="${p.ice}" stop-opacity=".98"/>
        <stop offset=".35" stop-color="${p.edge}" stop-opacity=".76"/>
        <stop offset="1" stop-color="${p.fringe}" stop-opacity="0"/>
    </radialGradient>
`
export const halo = () => '<circle r="1" fill="url(#corona)"/>'
export const flash = () => '<path fill="white" d="M-11 0 -2 -1 0 -8 1 -1 7 0 1 1 0 8 -2 1Z"/><circle r="2.6" fill="white"/>'

type Point = [number, number]
type Draw = FxLayer["draw"]
const tau = Math.PI * 2
const wave = (t: number, phase: number) => Math.sin(tau * t + phase)

function filament(points: Point[], p: FxPalette, width: number, core: string) {
    const line = `M${points.join(" L")}`
    // Narrow the free ends to needles instead of terminating the strokes squarely.
    const taper = (w: number) => {
        const sides = points.map(([x, y], i) => {
            const [a, b] = points[Math.max(0, i - 1)],
                [c, d] = points[Math.min(points.length - 1, i + 1)]
            const radius = (i === 0 || i === points.length - 1 ? 0.05 : w / 2) / Math.hypot(c - a, d - b)
            return [
                [x + (b - d) * radius, y + (c - a) * radius],
                [x - (b - d) * radius, y - (c - a) * radius],
            ]
        })
        return `M${[...sides.map((s) => s[0]), ...sides.reverse().map((s) => s[1])].join(" L")}Z`
    }
    return `<g>
        <path d="${line}" fill="none" stroke-linejoin="bevel" stroke="${p.fringe}" stroke-width="${width * 3}" opacity=".18"/>
        <path d="${taper(width * 2.5)}" fill="${p.edge}"/>
        <path d="${taper(width * 1.3)}" fill="${core}"/></g>`
}

export const arcs: Draw = (t, random, p) =>
    Array.from({ length: 7 }, (_, i) => {
        const length = 12 + 9 * random(),
            bend = 3 + 3 * wave(t, i)
        return `<g transform="rotate(${i * 51 + 19 * random()})">${filament(
            [
                [0, 0],
                [8, -bend],
                [9, 1],
                [length, -bend],
            ],
            p,
            1.4,
            p.core,
        )}</g>`
    }).join("")

export const sparks: Draw = (t, random, p) =>
    emit({ count: 16, life: 0.64, spread: 0.32, cycles: 0 }, t, random, (age, a, b) => {
        const transform = `rotate(${360 * a}) translate(${6 + age * (12 + 7 * b)} 0)`
        return `<path transform="${transform}" opacity="${1 - age}" fill="${b > 0.5 ? p.ice : p.core}" d="M-6 0 0 -1 2 0 0 1Z"/>`
    })
