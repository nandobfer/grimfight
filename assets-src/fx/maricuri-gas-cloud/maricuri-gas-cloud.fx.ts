import { emit, type FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { GAS_RADIUS_RATIO } from "../../../src/game/fx/MaricuriFxGeometry.ts"
import { alchemy } from "../parts/maricuri.ts"
import { vaporBank } from "../parts/poison-gas.ts"
import { bubble } from "../parts/poison.ts"

const width = 128,
    radius = width * GAS_RADIUS_RATIO,
    turn = Math.PI * 2
const film = bubble(0.78)
const shadow = vaporBank(radius, "haze", 10, 0.42, 0.53)
const body = vaporBank(radius, "billow", 8, 0.3, 0.49)
const folds = vaporBank(radius, "smoke", 14, 0.56, 0.39)
const banks = vaporBank(radius, "billow", 16, 0.61, 0.31)

export const maricuriGas: FxRigDefinition = {
    ...alchemy,
    id: "maricuri-gas-cloud",
    width,
    height: width,
    resolution: 1,
    seed: 135,
    defs: (p) => `${alchemy.defs(p)}
        <filter id="wisp">
            <feTurbulence type="fractalNoise" baseFrequency=".085" numOctaves="3" seed="135" result="noise"/>
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="6" xChannelSelector="R" yChannelSelector="G"/>
            <feGaussianBlur stdDeviation="1"/>
        </filter>`,
    clip: { count: 18, fps: 15, loop: true, phases: [["drift", 0]] },
    layers: [
        {
            id: "wisps",
            opacity: 0.73,
            draw: (t, random) => {
                const wisps = Array.from({ length: 35 }, (_, i) => {
                    const phase = turn * (random() + t)
                    const angle = (360 * (i + random() * 0.8)) / 35 + 3 * Math.sin(phase)
                    const lane = radius * (0.69 + random() * 0.09 + 0.025 * Math.cos(phase))
                    const rx = 12 + 3 * random() + Math.sin(phase)
                    const ry = 10 + 8 * random() + 2 * Math.cos(phase)
                    return `<ellipse transform="rotate(${angle})" cx="${lane}" rx="${rx}" ry="${ry}"
                        opacity="${0.35 + random() * 0.28 + 0.16 * Math.sin(phase)}" fill="url(#${i % 3 ? "tips" : "billow"})"/>`
                })
                return `<g filter="url(#wisp)">${wisps.join("")}</g>`
            },
        },
        {
            id: "banks",
            opacity: 0.43,
            draw: (t, r, p) => {
                // Offset the rolling banks so they never all reverse direction together.
                const roll = (phase: number) => 0.53 + 0.21 * Math.cos(turn * t + phase)
                return `<g filter="url(#drift)">
                    <g opacity=".58">${shadow(roll(0), r, p)}</g>
                    <g opacity=".55">${body(roll(1), r, p)}</g>
                    <g opacity=".53">${folds(roll(2), r, p)}</g>
                    <g opacity=".49">${banks(roll(3), r, p)}</g></g>`
            },
        },
        {
            id: "eddies",
            opacity: 0.66,
            draw: (t, r) =>
                Array.from({ length: 15 }, (_, i) => {
                    const a = turn * (i / 15 + 0.018 * Math.sin(turn * t + i)),
                        d = 9 + r() * 30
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
    ],
}
