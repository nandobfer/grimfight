import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { TitanicHydraCone } from "../../../src/game/systems/Items/TitanicHydraCone.ts"
import { arc, blade, inside, interiorOpacity, materials, point, splinters } from "../parts/artifact-impact.ts"

const { radius, halfAngle: half } = new TitanicHydraCone({ x: 0, y: 0 }, { x: 1, y: 0 })
const width = Math.ceil(radius) + 16
const sector = `${arc(radius, -half, half)}L0 0Z`
export const titanicHydra: FxRigDefinition = {
    id: "titanic-hydra",
    seed: 315,
    width,
    height: 2 * Math.ceil(radius * Math.sin(half) + 8),
    resolution: 1,
    anchor: { x: 8 / width, y: 0.5 },
    orientation: "right",
    palette: { dark: "#971429", mid: "#ff5923", light: "#ffeb91" },
    clip: {
        count: 10,
        fps: 40,
        loop: false,
        phases: [
            ["contact", 0],
            ["pressure", 0.1],
            ["break", 0.43],
            ["fade", 0.7],
        ],
    },
    defs: (p) => materials(p, `<path d="${sector}"/>`),
    layers: [
        {
            id: "pressure",
            opacity: [
                [0, interiorOpacity * 0.6],
                [0.1, interiorOpacity],
                [0.4, 0.3],
                [0.85, 0],
            ],
            draw: (t, r, p) =>
                inside(`
            <path d="${sector}" fill="#df2a18" opacity=".45"/><circle r="${Math.max(0, 26 - 60 * t)}" fill="url(#spark)"/>
            ${Array.from({ length: 7 }, (_, i) => {
                const d = radius * (0.68 + 0.32 * r())
                return `<g transform="rotate(${(i - 3) * half * 16}) translate(${d * t * 0.75} 0)">${blade(d * (1 - 0.6 * t), i % 2 ? -13 : 9, 14, p)}</g>`
            }).join("")}
            <path d="${arc(radius * (1 - 0.56 * (1 - t) ** 4), -half, half)}" fill="none" stroke="${p.light}" stroke-width="4"/>`),
        },
        {
            id: "cleave",
            opacity: [
                [0, 1],
                [0.3, 0.94],
                [1, 0],
            ],
            draw: (t, r, p) =>
                inside(`
            <path d="${sector}" fill="none" stroke="${p.mid}" stroke-width="4"/><path d="${sector}" fill="none" stroke="${p.light}" stroke-width="2"/>
            ${Array.from({ length: 7 }, (_, i) => {
                const a = half * ((2 * i) / 7 - 1),
                    b = a + ((half * 2) / 7) * (1 - t * t),
                    d = radius - 2
                return `<path d="${arc(d, a, b)}L${point(b - 0.06, d - (5 + 10 * r()) * (1 - t))}Z" fill="url(#edge)"/>
                    <path d="${arc(d, a, b)}L${point(b - 0.06, d - 4)}Z" fill="#fff4c1"/>`
            }).join("")}`),
        },
        {
            id: "chips",
            opacity: [
                [0, 0.68],
                [0.6, 0.6],
                [1, 0],
            ],
            draw: (t, r, p) => inside(splinters(t, r, p, radius, half)),
        },
    ],
}
