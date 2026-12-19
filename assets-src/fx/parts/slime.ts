import { emit, type FxLayer } from "../../../scripts/fx-rig/compose.ts"
import { drop, gradients } from "./poison.ts"

export const gel = { shade: "#083680", deep: "#0866bf", gel: "#31beff", acid: "#a1faff", glint: "#f1ffff" }
export const gelGradients = gradients
type Draw = FxLayer["draw"]

// The base contracts towards the floor while the outside edge spreads sideways.
export const lip =
    (reach: number, height: number): Draw =>
    (t, _, p) => {
        const h = height * (0.4 + 0.6 * Math.sin(Math.min(1, t * 1.6) * Math.PI))
        const x = reach * (1 - 0.42 * Math.exp(-7 * t))
        return `<g transform="scale(${x / 40} ${h / 10})">
      <path d="M6 -1 Q18 -2 23 -8 C29 -16 27 -3 33 -5 C42 -8 44 -1 36 0 Q15 1 6 -1Z" fill="url(#gel)" stroke="${p.shade}" stroke-width="1.2"/>
      <path d="M18 -4 Q23 -7 25 -9 Q27 -9 26 -7 Q24 -5 18 -4 M32 -4 Q39 -7 39 -3 Q37 -4 32 -4" fill="${p.glint}"/>
      <path d="M16 -1 Q28 -3 37 -1 Q28 0 16 -1" fill="${p.acid}"/>
    </g>`
    }

const bead = drop(0.55)
// Local coordinates: the tip and its neck share a single ballistic path until rupture.
export const tendrils =
    (count: number, reach: number, height: number): Draw =>
    (t, random, p) =>
        emit({ count, life: 1, spread: 0.09 }, t, random, (age, a, b, i) => {
            const flight = 0.57 + b * 0.18
            const u = Math.min(1, age / flight)
            const x = 17 + i * 2 + (reach * (0.96 - 0.15 * i + 0.08 * a) - 17 - i * 2) * u
            const rise = height * (1 - (i / count) * 0.75) * (0.8 + 0.2 * b) * 4 * u * (1 - u)
            const r = (4.9 - (2.4 * i) / count) * (0.8 + a * 0.2)
            const settle = Math.max(0, age - flight)
            const squash = u < 1 ? 1 : 0.27 + 0.32 * Math.sin(Math.min(1, settle * 7) * Math.PI) ** 2
            const y = -rise - r * squash
            const width = Math.max(0, 1 - age / (0.31 + b * 0.1))
            const neck =
                width > 0
                    ? `<path d="M14 -1 Q${x - 5} -4 ${x} ${y} Q${x + 2} -2 ${x - 3} 0Z" fill="url(#gel)" transform="translate(${x} 0) scale(${width} 1) translate(${-x} 0)"/>`
                    : ""
            const angle = u < 1 ? -144 + 144 * u : 0
            return `<g opacity="${Math.min(1, age * 18, Math.max(0, (1 - t) * 6 - i * 0.12))}">${neck}
            <g transform="translate(${x} ${y}) rotate(${angle}) scale(${r * (1.7 - 0.7 * squash)} ${r * squash})">
                ${bead(width, random, p)}
            </g></g>`
        })
