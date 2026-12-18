import { emit, type FxLayer, type FxPalette } from "../../../scripts/fx-rig/compose.ts"

type Draw = FxLayer["draw"]
export const poison = { shade: "#062c30", deep: "#006044", gel: "#19de73", acid: "#bdff35", glint: "#fcffbc" }
export const gradients = (p: FxPalette) => `
    <linearGradient id="gel" x2=".35" y2="1">
        <stop stop-color="${p.acid}"/><stop offset=".32" stop-color="${p.gel}"/>
        <stop offset=".78" stop-color="${p.deep}"/><stop offset="1" stop-color="${p.gel}"/>
    </linearGradient>
    <radialGradient id="film" cx=".42" cy=".36" r=".65">
        <stop stop-color="${p.deep}" stop-opacity=".12"/><stop offset=".58" stop-color="${p.gel}" stop-opacity=".38"/>
        <stop offset=".87" stop-color="${p.acid}"/><stop offset="1" stop-color="${p.deep}"/>
    </radialGradient>
    <radialGradient id="vapor"><stop stop-color="${p.gel}" stop-opacity=".48"/><stop offset="1" stop-color="${p.gel}" stop-opacity="0"/></radialGradient>`

// Stretch the neck while keeping the weight in the rounded lower lobe.
export const drop = (stretch: number): Draw => (t, _, p) => {
    const neck = 1 + stretch * t
    return `<path d="M0 ${-neck} C.08 -.4 1.1 -.17 .79 .59 C.53 1.26 -.83 1.14 -.81 .29 Q-.83 -.13 0 ${-neck}Z"
        fill="url(#gel)" stroke="${p.shade}" stroke-width=".12"/>
        <path d="M-.57 .45 Q-.68 .09 -.14 -.36 Q-.34 .2 -.57 .45 M.65 .36 Q.5 1 -.21 .8 Q.4 .75 .65 .36" fill="${p.glint}"/>`
}

export const filament = (length: number, bend: number): Draw => (t, r, p) => {
    const y = length * t * (2 - t), x = bend * Math.sin(t * Math.PI)
    const width = 2.2 * Math.max(0, 1 - t * 1.6)
    return `<path d="M-3 0 Q${x + width} ${y * .28} ${x - width} ${y} L${x + width} ${y} Q${x - width} ${y * .3} 3 0 Q0 -5 -3 0Z" fill="url(#gel)" opacity="${Math.max(0, Math.min(1, (0.64-t)*7))}"/>
        <g transform="translate(${x} ${y}) scale(2.6)">${bead(t, r, p)}</g>`
}
const bead = drop(.55)

export const bubble = (burst: number): Draw => (t, _, p) => {
    const k = Math.max(0, (t - burst) / (1 - burst))
    const size = .58 + .42 * Math.sin(Math.min(1, t / burst) * Math.PI / 2) + k * .16
    return `<g transform="scale(${size})" opacity="${1 - k}">
        <circle r="1" stroke="${p.shade}" stroke-width=".13" fill="url(#film)" opacity="${Math.max(0, 1 - k * 5)}"/>
        <path fill="${p.glint}" d="M-.8 -.17 Q-.72 -.82 -.03 -.78 Q-.29 -.46 -.8 -.17 M.26 .79 Q.8 .58 .77 .1 Q1 .77 .26 .79"/>
        <circle cx=".32" cy="-.6" r=".12" fill="${p.acid}"/></g>`
}

export const spray = (count: number, reach: number, fall: number): Draw => (t, r, p) =>
    emit({ count, spread: .24, life: .7 }, t, r, (age, a, b, i) => {
        const side = i % 2 ? -1 : 1
        const x = side * reach * (.42 + .58 * a) * (1 - (1 - age) ** 3)
        const y = fall * age ** 2 - reach * (.35 + b) * Math.sin(age * Math.PI * .85)
        const size = (.9 + b * 1.8) * (1 - age ** 3)
        return `<g transform="translate(${x} ${y}) rotate(${side * (120 * age - 112)}) scale(${size})">${bead(age, r, p)}</g>`
    })

export const vapor = (rise: number): Draw => (t, r) =>
    emit({ count: 4, spread: .28, life: .8 }, t, r, (age, a, b) => {
        const x = (a - .5) * rise + 3 * Math.sin(6 * age + a * 5)
        return `<ellipse cx="${x}" cy="${-rise * age}" rx="${3 + 6 * age}" ry="${4 + 6 * b}" opacity="${Math.sin(age * Math.PI)}" fill="url(#vapor)"/>`
    })
