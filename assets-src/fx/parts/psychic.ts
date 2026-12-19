import { emit, type FxPalette } from "../../../scripts/fx-rig/compose.ts"

export const psychic = { shadow: "#440978", violet: "#902aff", flare: "#ff24c9", core: "#ff96ed", edge: "#fff6ff" }

export function gradients(p: FxPalette) {
    return `<linearGradient id="facet" x2="0" y2="1">
        <stop stop-color="${p.core}"/><stop offset=".45" stop-color="${p.flare}" stop-opacity=".6"/>
        <stop offset="1" stop-color="${p.violet}"/></linearGradient>
        <linearGradient id="tail"><stop stop-color="${p.violet}" stop-opacity="0"/>
        <stop offset=".65" stop-color="${p.violet}"/><stop offset="1" stop-color="${p.flare}"/></linearGradient>
        <radialGradient id="aura"><stop stop-color="${p.flare}" stop-opacity=".62"/>
        <stop offset="1" stop-color="${p.violet}" stop-opacity="0"/></radialGradient>`
}

const pulse = (t: number) => Math.sin(2 * Math.PI * t)
export const halo = () => '<ellipse cx="-4" rx="17" ry="8" fill="url(#aura)"/>'

export function streamers(t: number) {
    const bend = pulse(t) * 3
    return `<g fill="url(#tail)">
        <path d="M-8 -3 Q-17 ${bend} -24 -2 T-40 1 Q-32 ${-bend} -24 0 T-8 2Z"/>
        <path d="M-10 4 Q-18 ${-bend} -29 5 Q-22 ${3 - bend} -10 2Z"/>
        <path d="M-9 -3 Q-21 ${-4 + bend} -35 -6 Q-23 ${-2 + bend} -9 -1Z"/></g>`
}

export function splinters(t: number, random: () => number, p: FxPalette) {
    return emit({ count: 13, life: 0.65, spread: 1, cycles: 2 }, t, random, (age, a, b, i) => {
        const x = -11 - age * (14 + a * 12)
        const y = (i % 2 ? 1 : -1) * (1 + b * 4 + 2 * age)
        return `<path transform="translate(${x} ${y})" d="M-2 0 L0 -.7 2 0 0 .7Z" fill="${i % 3 ? p.core : p.edge}" opacity="${Math.sin(Math.PI * age)}"/>`
    })
}

// A hooked heel, a swept cutting edge and a fixed point on the flight axis.
const outline = "M-14 -4 L-9 -2.8 -6 -3.6 Q3 -2 11 0 Q-1 5 -10 3 L-14 5 -12 0Z"
export function blade(_t: number, _random: () => number, p: FxPalette) {
    return `<path d="${outline}" fill="url(#facet)" stroke="${p.shadow}" stroke-width="2" stroke-linejoin="round"/>
        <path d="M-10 3 L-5 .5 10 0 Q-1 5 -10 3" fill="${p.violet}"/>
        <path d="M-14 -4 L-8 0 -14 5 -12 0Z" fill="${p.flare}"/>`
}

export function core(t: number, _random: () => number, p: FxPalette) {
    return `<path d="M-10 0 L-6 -2 9 0 -6 1.7Z" fill="${p.core}" opacity="${0.48 + pulse(t) * 0.26}"/>
        <path d="M-10 0 L-6 -1 8 0 -6 .6Z" fill="${p.edge}" opacity="${0.7 + pulse(t) * 0.25}"/>`
}

export function edge(_t: number, _random: () => number, p: FxPalette) {
    return `<path d="${outline}" stroke="${p.flare}" stroke-width="1.25" fill="none" stroke-linejoin="round"/>
        <path d="M-14 5 L-10 3 Q-1 5 11 0 Q-3 2.5 -9 1.5Z" fill="${p.edge}"/>
        <path d="M-10 -2.6 L-6 -3.6 Q4 -2 11 0 L-6 -2Z" fill="${p.edge}"/>`
}
