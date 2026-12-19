import { emit, type FxLayer } from "../../../scripts/fx-rig/compose.ts"
import { drop, poison } from "./poison.ts"

type Draw = FxLayer["draw"]
export const palette = { ...poison, plum: "#49245e", iris: "#c48aff" }
const wave = (t: number, phase = 0) => Math.sin(t * Math.PI * 2 + phase)

// The leading lobe stays rounded while the trailing edge buckles under pressure.
export const membrane: Draw = (t, _, p) => {
    const k = wave(t),
        neck = 4 * wave(t, 1.3)
    const outline = `M0 -19 C26 -19 26 19 0 19 C-13 19 -18 ${10 + neck} -20 ${neck} Q${-19 + neck} -18 0 -19Z`
    return `<g transform="scale(${1 + 0.065 * k} ${1 - 0.065 * k})">
        <path d="${outline}" fill="url(#film)" stroke="${p.plum}" stroke-width="3.6"/>
        <path d="${outline}" fill="none" stroke="${p.gel}" stroke-width="1.4"/>
        <path d="M-18 1 Q-14 22 6 17 Q-12 24 -18 1" fill="${p.iris}"/>
        <path d="M2 -18 Q18 -17 18 1 Q15 -14 2 -18" fill="${p.glint}"/>
    </g>`
}

export const liquid: Draw = (t, random, p) => {
    const h = 7 * wave(t, 0.8)
    return `<path d="M-15 3 C-8 ${3 + h} 3 ${10 - h} 15 3 Q14 15 0 16 Q-13 15 -15 3" fill="url(#gel)" opacity=".72"/>
        <path d="M-14 4 C-8 ${3 + h} 3 ${10 - h} 14 4" stroke="${p.acid}" stroke-width="1.2" fill="none"/>
        <circle cx="${6 + wave(t, random() * Math.PI)}" cy="${-4 + h * 0.45}" r="2.5" fill="url(#film)" stroke="${p.acid}"/>
        <circle cx="-5" cy="${9 - h * 0.22}" r="2" fill="${p.deep}"/>`
}

export const reflection: Draw = (t, _, p) => `<g transform="rotate(${wave(t, 2) * 10})">
    <path d="M-16 -3 Q-13 -17 0 -15 Q-7 -13 -11 -6 Q-14 -1 -16 -3" fill="${p.glint}"/>
    <circle cx="4" cy="-14" r="1.6" fill="white"/>
    <path d="M7 14 Q13 11 15 4 Q16 12 7 14" fill="${p.iris}"/></g>`

const bead = drop(0.9)
export const rupture: Draw = (t, random, p) =>
    emit({ count: 14, life: 1, spread: 0 }, t, random, (age, a, b, i) => {
        const distance = 13 + (13 + 16 * b) * (1 - (1 - age) ** 3)
        const size = (2 + 3 * a) * (1 - age * age)
        return `<g transform="rotate(${(360 * i) / 14 + a * 10}) translate(0 ${distance})">
        <path d="M-5 0 Q0 5 6 -1 Q0 1 -5 0" fill="${i % 3 ? p.acid : p.iris}" opacity="${Math.max(0, 1 - 2 * age)}"/>
        <g transform="scale(${size})">${bead(age, random, p)}</g></g>`
    })
