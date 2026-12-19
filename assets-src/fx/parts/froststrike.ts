import type { FxLayer, FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { crystal, glint, gradients, ice, mist, splinters } from "./ice.ts"

// Sweep from the heel to the tip. The inner bevel breaks up faster than the cutting edge.
function blade(t: number, wide: boolean) {
    const thickness = (wide ? 32 : 17) * (1 - t)
    return `<path fill="url(#glass)" d="M-85 48Q30 43 76 -80Q46 ${43 + thickness} -85 48"/>
        <path fill="${ice.blue}" d="M-72 48Q29 42 76 -80L36 -3 45 -13 10 23 22 18Z"/>
        <path fill="white" d="M-85 48Q30 43 76 -80Q37 48 -85 48"/>
        <path fill="none" stroke="${ice.frost}" stroke-width="1.5" d="M-67 42Q18 35 64 -65"/>`
}

// The arc rotates, so frost along the inscribed circle marks the reach at every angle.
const rim: FxLayer = {
    id: "rim",
    opacity: [[0, 0.45], [0.18, 0.88], [0.52, 0.52], [1, 0.32]],
    draw: (t, random, p) => {
        const facets = Array.from({ length: 48 }, (_, i) => {
            const depth = 2 + random() * 8 * (1 - t)
            return `<path transform="rotate(${i * 7.5})" fill="${i % 3 ? p.frost : p.light}" d="M-5 -94L1 ${-94 + depth} 6 -94 0 -92Z"/>`
        })
        return `<circle r="94" fill="none" stroke="${p.frost}" stroke-width="1.5"/>${facets.join("")}`
    },
}

export function frostCut(wide: boolean): FxRigDefinition {
    return {
        id: wide ? "froststrike-wide" : "froststrike",
        width: 192,
        height: 192,
        resolution: 1,
        seed: wide ? 1192 : 1191,
        anchor: { x: 0.5, y: 0.5 },
        orientation: "radial",
        palette: ice,
        defs: gradients,
        clip: {
            count: 16,
            fps: 16,
            loop: false,
            phases: [
                ["strike", 0],
                ["sweep", 0.125],
                ["split", 0.25],
                ["thaw", 0.5],
            ],
        },
        layers: [
            ...(wide ? [rim] : []),
            {
                id: "haze",
                sx: [
                    [0, 32],
                    [0.25, 87, "out"],
                    [1, 60],
                ],
                opacity: [
                    [0, 0.8],
                    [0.3, 0.32],
                    [1, 0],
                ],
                draw: mist,
            },
            {
                id: "fractures",
                opacity: [
                    [0, 0],
                    [0.18, 0.88],
                    [0.5, 0.45],
                    [1, 0.28],
                ],
                draw: (t, r, p) =>
                    Array.from({ length: wide ? 14 : 7 }, (_, i) => {
                        const angle = (i * 360) / (wide ? 14 : 7) + r() * 12
                        const d = (42 + r() * 34) * Math.min(1, 0.25 + t * 3)
                        return `<g transform="rotate(${angle})"><path fill="${p.frost}" d="M0 0L4 ${-d / 2} 0 ${-d / 2} 5 ${-d} -2 ${-d / 2 + 3} 1 ${-d / 2 + 3}Z"/>
                        ${crystal(p, 5, -d, 6, 14 * (1 - t), 23)}</g>`
                    }).join(""),
            },
            {
                id: "edge",
                rotation: [
                    [0, -28],
                    [0.18, 0, "out"],
                    [0.52, 15],
                ],
                sx: [
                    [0, 0.47],
                    [0.18, 1, "out"],
                    [0.32, 1],
                    [0.52, 0.78],
                ],
                opacity: [
                    [0, 1],
                    [0.22, 1],
                    [0.52, 0],
                ],
                draw: (t) =>
                    blade(t, wide) +
                    (wide
                        ? `<g transform="rotate(174) scale(.87)">${blade(t, false)}</g>
                    <g transform="rotate(-12) scale(.72)">${blade(t, false)}</g>`
                        : ""),
            },
            {
                id: "teeth",
                opacity: [
                    [0, 0],
                    [0.19, 1],
                    [0.6, 0],
                ],
                draw: (t, r, p) =>
                    Array.from({ length: wide ? 13 : 7 }, (_, i) => {
                        const u = i / (wide ? 13 : 7)
                        const x = -72 + 138 * u,
                            y = 48 - 106 * u * u * u
                        return crystal(p, x, y, 4 + r() * 7, (9 + r() * 20) * (1 - t), 165 - 108 * u)
                    }).join(""),
            },
            { id: "chips", draw: splinters(wide ? 54 : 24, 89) },
            {
                id: "core",
                opacity: [
                    [0, 1],
                    [0.25, 0.8],
                    [0.42, 0],
                ],
                draw: (t) => glint(0, 0, 27) + glint(55 * t, 17, 14),
            },
        ],
    }
}
