import { emit, type FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { GAS_RADIUS_RATIO } from "../../../src/game/fx/MaricuriFxGeometry.ts"
import { alchemy } from "../parts/maricuri.ts"
import { vaporBank } from "../parts/poison-gas.ts"
import { bubble } from "../parts/poison.ts"

const width = 128,
    radius = width * GAS_RADIUS_RATIO,
    turn = Math.PI * 2
const film = bubble(0.78)
const banks = vaporBank(radius, "billow", 12, 0.63, 0.35)

export const maricuriGas: FxRigDefinition = {
    ...alchemy,
    id: "maricuri-gas-cloud",
    width,
    height: width,
    resolution: 1,
    seed: 135,
    clip: { count: 18, fps: 15, loop: true, phases: [["drift", 0]] },
    layers: [
        {
            id: "shadow",
            draw: () => `<circle r="${radius}" fill="url(#haze)" opacity=".56"/>
            <clipPath id="field"><circle r="${radius - 1}"/></clipPath>`,
        },
        // Sample the middle of the plume cyclically so the loop never restarts its expansion.
        { id: "banks", opacity: 0.45, draw: (t, r, p) => `<g clip-path="url(#field)">${banks(0.5 + 0.21 * Math.cos(turn * t), r, p)}</g>` },
        {
            id: "eddies",
            draw: (t, r) =>
                Array.from({ length: 15 }, (_, i) => {
                    const a = turn * (i / 15 + 0.018 * Math.sin(turn * t + i)),
                        d = 18 + r() * 25
                    const swell = Math.sin(turn * t + i * 3)
                    return `<g transform="translate(${d * Math.cos(a)} ${d * Math.sin(a)}) rotate(${i * 67 + swell * 28})" opacity=".45">
                <ellipse rx="${19 + swell * 4}" ry="14" fill="url(#veil)"/>
                <path d="M-16 4 C-6 -22 23 -10 9 2 Q-1 8 -3 -1 Q1 4 5 0 C10 -6 -5 -10 -16 4" fill="url(#curl)"/></g>`
                }).join(""),
        },
        {
            id: "effervescence",
            draw: (t, r, p) =>
                emit({ count: 26, cycles: 1, spread: 1, life: 0.68 }, t, r, (age, a, b) => {
                    const lane = 9 + b * 35
                    return `<g transform="translate(${lane * Math.cos(a * turn)} ${lane * Math.sin(a * turn) + 9 - 18 * age}) scale(${1 + b * 2})" opacity="${Math.sin(Math.PI * age) * 0.8}">${film(age, r, p)}</g>`
                }),
        },
        {
            id: "rim",
            draw: (t, _, p) => `<g fill="none"><circle r="${radius}" stroke="${p.shade}" stroke-width="2" opacity=".68"/>
            <circle r="${radius}" stroke="${p.gel}" opacity=".76"/>
            <circle r="${radius}" stroke="${p.acid}" stroke-width="1.3" stroke-dasharray="12 ${(turn * radius) / 12 - 12}" stroke-dashoffset="${(-turn * radius * t) / 12}"/></g>`,
        },
    ],
}
