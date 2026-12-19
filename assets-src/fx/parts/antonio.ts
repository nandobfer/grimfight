import { emit, type FxLayer } from "../../../scripts/fx-rig/compose.ts"
import { gradients, poison } from "./poison.ts"

export const brood = {
    anchor: { x: 0.5, y: 0.5 },
    resolution: 2,
    seed: 141,
    palette: { ...poison, shell: "#eaff88", ink: "#09151a", joint: "#375238" },
    defs: gradients,
}
type Draw = FxLayer["draw"]
const wave = (t: number) => Math.sin(t * Math.PI * 2)
export const membrane: Draw = (_, __, p) => `
    <path d="M0 -4.6 C3.4 -4.2 5 4.2 .4 4.4 C-5 4.7 -3.5 -4.6 0 -4.6Z" fill="url(#gel)" stroke="${p.ink}" stroke-width="1.5"/>
    <ellipse rx="2.9" ry="4" fill="url(#film)" stroke="${p.shell}" stroke-width=".75"/>`
export const embryo: Draw = (t, random, p) => `
    <circle cx="1.6" cy="${random()*2 - 1}" r=".58" fill="${p.shell}"/>
    <g transform="rotate(${wave(t) * 18})" fill="${p.deep}"><circle cx=".6" cy="-1" r="1.35"/><circle cy=".5" r=".9"/><ellipse cy="1.8" rx="1.35" ry="1"/></g>
    <path d="M-2.2 0 Q-2.7 -3 .1 -3.5 L-.6 -2Z" fill="${p.glint}"/>`

export const shard =
    (side: number): Draw =>
    (t, _, p) => `
    <g transform="scale(${side} 1) translate(${0.65 + 6 * t} ${7 * t * t - 4 * t}) rotate(${110 * t})">
    <path d="M0 -4.6 C4 -4 4 5 0 4 L1 2 -.2 .5 1 -1Z" fill="url(#gel)" stroke="${p.ink}" stroke-width="1"/>
    <path d="M0 -4.6 L1 -1 -.2 .5 1 2 0 4" fill="none" stroke="${p.glint}" stroke-width="1.1"/></g>`
export const droplets: Draw = (t, random, p) =>
    emit({ count: 9, life: 0.88, spread: 0.12 }, t, random, (age, a, b, i) => {
        const angle = a * 2 * Math.PI,
            distance = 2 + age * (6 + 5 * b)
        return `<ellipse transform="translate(${Math.cos(angle) * distance} ${Math.sin(angle) * distance + 4 * age * age}) rotate(${360 * a})" rx="${1.65 - age}" ry="${0.92 - 0.7 * age}" fill="${i % 2 ? p.acid : p.gel}"/>`
    })

export const legs: Draw = (t, _, p) =>
    [-1, 1]
        .map((side) =>
            [-1, 0, 1]
                .map((pair) => {
                    // Alternating tripods meet the ground on opposite half-cycles.
                    const stride = side * (pair === 0 ? -1 : 1) * wave(t)
                    const d = `M${pair} 0 L${pair * 3 + stride} ${side * 3} l${pair * 1.6 + stride} ${side * (2 + 0.65 * stride)}`
                    return `<path d="${d}" fill="none" stroke="${p.ink}" stroke-width="2"/><path d="${d}" fill="none" stroke="${p.shell}" stroke-width=".85"/>`
                })
                .join("")
        )
        .join("")
export const chitin: Draw = (t, random, p) => `
    <g fill="${p.ink}" stroke="${p.acid}" stroke-width=".85">
    <ellipse cx="-4.6" rx="3.3" ry="2.85"/><ellipse rx="2" ry="1.85"/>
    <path d="M2 -1 Q3 -4 6 -2 L7 -2.6 6 0 7 2.6 6 2 Q3 4 2 1Z"/></g>
    <path d="M-6 -2 Q-4.5 0 -6 2 M-4 -2 Q-2.6 0 -4 2" fill="none" stroke="${p.gel}" stroke-width="1"/>
    <ellipse rx="1.1" ry=".8" fill="${p.joint}"/><circle cx="${random()-.5}" cy="-.3" r=".48" fill="${p.shell}"/>
    ${[-1, 1].map((s) => `<g transform="scale(1 ${s})"><path d="M4 -2 Q5 -5 ${8 + wave(t)} -4" fill="none" stroke="${p.shell}" stroke-width=".8"/><circle cx="4.6" cy="-1.2" r=".85" fill="${p.glint}"/></g>`).join("")}`
