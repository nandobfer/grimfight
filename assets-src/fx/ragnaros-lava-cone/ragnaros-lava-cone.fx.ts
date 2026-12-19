import { emit, type FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import {
    RAGNAROS_LAVA_RETALIATION_RANGE as radius,
    RAGNAROS_LAVA_RETALIATION_HALF_ANGLE as half,
    RAGNAROS_LAVA_RETALIATION_FX_DURATION_MS as duration,
} from "../../../src/game/creature/classes/RagnarosLavaRetaliation.ts"
import { drop, lava, lavaDefs, shard } from "../parts/lava.ts"

const count = 9
const width = Math.ceil((radius + 20) / 4) * 4
const height = Math.ceil((radius * Math.sin(half) + 12) / 2) * 4
const degrees = (half * 180) / Math.PI
const point = (a: number, d: number) => `${Math.cos(a) * d} ${Math.sin(a) * d}`
const sector = `M0 0L${point(-half, radius)}A${radius} ${radius} 0 0 1 ${point(half, radius)}Z`
const inside = (body: string) => `<g clip-path="url(#sector)">${body}</g>`

export const ragnarosLavaCone: FxRigDefinition = {
    id: "ragnaros-lava-cone",
    seed: 131,
    width,
    height,
    resolution: 0.75,
    orientation: "right",
    anchor: { x: 10 / width, y: 0.5 },
    palette: lava,
    defs: (p) => lavaDefs(p) + `<clipPath id="sector"><path d="${sector}"/></clipPath>`,
    clip: {
        count,
        fps: (1000 * count) / duration,
        loop: false,
        phases: [
            ["eruption", 0],
            ["jets", 0.1],
            ["crest", 0.33],
            ["cool", 0.55],
        ],
    },
    layers: [
        { id: "flash", sx: [[0, 30], [.3, 0]], draw: () => inside('<circle r="1" fill="url(#heat)"/>') },
        {
            id: "opening",
            opacity: [
                [0, 1],
                [0.4, 0.88],
                [0.8, 0],
            ],
            draw: (_, __, p) =>
                inside(`
            <path d="${sector}" fill="url(#halo)" fill-opacity=".08" stroke="${p.red}" stroke-width="10"/>
            <path d="${sector}" fill="none" stroke="${p.gold}" stroke-width="4"/>`),
        },
        {
            id: "surge",
            // Limit the composited jets together so intersections stay translucent.
            opacity: [
                [0, 0.55],
                [0.18, 0.27],
                [0.4, 0.23],
                [0.84, 0],
            ],
            draw: (t, r, p) =>
                inside(
                    Array.from({ length: 13 }, (_, i) => {
                        const angle = degrees * ((i + 0.1 + r() * 0.8) / 6.5 - 1)
                        const reach = radius * Math.min(1, 0.22 + t * (1.65 + r())) * (0.78 + 0.22 * r())
                        const w = (9 + 8 * r()) * (1 - 0.7 * t),
                            bend = 16 * Math.sin(12 * t + i * 4)
                        return `<g transform="rotate(${angle}) scale(${reach / 100} 1)">
                <path fill="url(#melt)" d="M0 0 C35 ${bend},66 ${-w},84 ${-w * 0.65} Q99 ${-w} 100 0 Q96 ${w} 81 ${w * 0.46} C53 ${w},41 ${-bend},0 0"/>
                <path fill="${t < 0.45 ? p.hot : p.sun}" d="M0 0 Q62 ${bend} 94 0 Q79 ${-w * 0.62} 65 0Z"/>
                ${shard(80, bend * 0.42, 4 + r() * 4, i * 47 + t * 200)}</g>`
                    }).join(""),
                ),
        },
        {
            id: "lip",
            opacity: [
                [0, 0],
                [0.3, 0.68],
                [0.5, 0.62],
                [0.83, 0],
            ],
            draw: (t, r, p) =>
                inside(
                    Array.from({ length: 32 }, (_, i) => {
                        const a = half * ((i + r()) / 16 - 1),
                            d = radius * (0.98 - 0.035 * r() - 0.12 * Math.max(0, 0.32 - t) * 4)
                        return `<g transform="translate(${point(a, d)}) rotate(${(a * 180) / Math.PI + 100*r()-50})">
                <ellipse rx="${5 + r() * 5}" ry="7" fill="url(#melt)"/>
                <path d="M-11 -3 Q6 -9 7 1 Q2 -4 -11 -3" fill="${p.gold}"/></g>`
                    }).join(""),
                ),
        },
        {
            id: "spatter",
            opacity: 0.58,
            draw: (t, r) =>
                inside(
                    emit({ count: 86, spread: 0.42, life: 0.62 }, t, r, (age, a, b, i) => {
                        const size = (2 + 4 * b) * Math.sin(age * Math.PI) ** 0.55
                        return `<g transform="rotate(${degrees * (2 * a - 1)}) translate(${radius * (0.25 + 0.74 * (1 - (1 - age) ** 3))} 0)">${i % 4 === 0 ? shard(0, 0, size, age * 320) : `<g transform="scale(${size})">${drop(age)}</g>`}</g>`
                    }),
                ),
        },
    ],
}
