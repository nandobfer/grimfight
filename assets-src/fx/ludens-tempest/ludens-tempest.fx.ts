import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { arc, blade, inside, interiorOpacity, materials, point, splinters } from "../parts/artifact-impact.ts"
import { MANA_ART_RADIUS } from "../../../src/game/fx/ArtifactGeometry.ts"

const radius = MANA_ART_RADIUS
const disc = `<circle r="${radius}"/>`
export const ludensTempest: FxRigDefinition = {
    id: "ludens-tempest",
    seed: 152,
    width: 272,
    height: 272,
    resolution: 0.75,
    orientation: "radial",
    anchor: { x: 0.5, y: 0.5 },
    clip: {
        count: 14,
        fps: 40,
        loop: false,
        phases: [
            ["impact", 0],
            ["surge", 0.12],
            ["fracture", 0.48],
            ["fade", 0.72],
        ],
    },
    palette: { dark: "#5113ce", mid: "#338aff", light: "#a5ffff" },
    defs: (p) =>
        materials(p, disc) +
        `<radialGradient id="mana"><stop stop-color="#112aff" stop-opacity="0"/><stop offset=".74" stop-color="#2327ff" stop-opacity=".15"/><stop offset="1" stop-color="#951fff"/></radialGradient>`,
    layers: [
        {
            id: "plasma",
            opacity: [
                [0, interiorOpacity],
                [0.5, 0.32],
                [0.88, 0],
            ],
            draw: (t, r, p) => {
                const wave = radius * (1 - 0.62 * (1 - Math.min(1, t * 1.7)) ** 3)
                const rays = Array.from({ length: 16 }, (_, i) => {
                    const reach = wave + (radius - wave) * r() ** 2 - 12 * r(),
                        start = reach * t * 0.9,
                        len = reach - start,
                        bend = 36 * r() - 18
                    const bolt = `M0 0l${len * 0.4} ${bend} l${len * 0.14} ${-bend - 6} L${len * 0.65} -2 L${len} 0 M${len * 0.54} -6l${len * 0.22} -12`
                    return `<g transform="rotate(${22.5 * i + 10 * r() + t * 12}) translate(${start} 0)">${blade(len, bend, 16, p)}
                    <path d="${bolt}" stroke="#632fff" stroke-width="6" fill="none"/><path d="${bolt}" stroke="#caffff" stroke-width="2" fill="none"/></g>`
                }).join("")
                return inside(
                    `<circle r="${wave}" fill="url(#mana)" stroke="${p.light}" stroke-width="3"/>${rays}<circle r="${Math.max(0, 42 - 95 * t)}" fill="url(#spark)"/>`,
                )
            },
        },
        {
            id: "corona",
            opacity: [
                [0, 0.85],
                [0.52, 1],
                [1, 0],
            ],
            draw: (t, r, p) =>
                inside(`
            <circle r="${radius - 3}" stroke="${p.dark}" fill="none" stroke-width="6" opacity="${1 - t}"/>
            <circle r="${radius - 1.5}" stroke="${p.light}" fill="none" stroke-width="2.5" opacity="${1 - t}"/>
            ${Array.from({ length: 21 }, (_, i) => {
                const a = (i * Math.PI * 2) / 21 + 0.3 * t,
                    end = a + (0.1 + r() * 0.38) * (1 - t * t),
                    d = radius - 3 - r() * 9
                return `<path d="${arc(d, a, end)}" stroke="${p.mid}" stroke-width="4" fill="none"/>
                    <path d="${arc(d, a, end)}L${point(a + 0.04, d - 4 - r() * 11)} ${point(a + 0.08, d - 2)}Z" fill="${i % 3 ? "#ad7aff" : p.light}"/>`
            }).join("")}`),
        },
        {
            id: "crystals",
            opacity: [
                [0, 0.7],
                [0.65, 0.7],
                [1, 0],
            ],
            draw: (t, r, p) => inside(splinters(t, r, p, radius, Math.PI)),
        },
    ],
}
