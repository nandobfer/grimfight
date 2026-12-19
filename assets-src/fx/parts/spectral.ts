import { emit, type FxLayer, type FxPalette } from "../../../scripts/fx-rig/compose.ts"
import {
    EDNO_SHIELD_BULGE as bow,
    EDNO_SHIELD_DEPTH as depth,
    EDNO_SHIELD_WIDTH,
} from "../../../src/game/creature/classes/EdnoAegis.ts"

export const spectral = { abyss: "#062e42", tide: "#00aeac", mint: "#50ffde", pearl: "#e9fff6", gold: "#ffce63", heart: "#c1ff69" }
export const defs = (p: FxPalette) => `
    <linearGradient id="veil" x2="100%" y2="0%">
        <stop stop-color="${p.mint}" stop-opacity=".35"/><stop offset=".7" stop-color="${p.tide}" stop-opacity=".15"/>
        <stop offset="1" stop-color="${p.mint}" stop-opacity=".65"/>
    </linearGradient>
    <radialGradient id="halo"><stop stop-color="${p.pearl}"/><stop offset=".28" stop-color="${p.mint}" stop-opacity=".8"/>
        <stop offset="1" stop-color="${p.tide}" stop-opacity="0"/></radialGradient>`

const span = EDNO_SHIELD_WIDTH / 2
const x = (y: number, inset = 0) => (bow - inset) * (1 - (y / span) ** 2) - bow / 2
// A quadratic Bézier follows the same parabola used for contact projection.
function arc(a: number, b: number, inset = 0) {
    const mid = (a + b) / 2
    return `Q${2 * x(mid, inset) - (x(a, inset) + x(b, inset)) / 2} ${mid} ${x(b, inset)} ${b}`
}
const edge = `M${x(-span)} ${-span}${arc(-span, span)}`
export const veil: FxLayer["draw"] = (_, __, p) => `
    <path d="${edge}${arc(span, -span, depth)}Z" fill="url(#veil)" stroke="${p.tide}" stroke-width=".9"/>
    <path d="${edge}" fill="none" stroke="${p.mint}" stroke-width="7" opacity=".19"/>
    <path d="${edge}" fill="none" stroke="${p.abyss}" stroke-width="3.8"/>`

export const facets: FxLayer["draw"] = (t, _, p) =>
    [1, -1]
        .map(
            (sign) => `<g transform="scale(1 ${sign})">
    ${[0, 19, 39, 58, 76]
        .map((a, i) => {
            const b = [19, 39, 58, 76, span][i]
            const shine = 0.5 + 0.5 * Math.cos(2 * Math.PI * (t - i / 5))
            return `<path d="M${x(a)} ${a}${arc(a, b)} L${x(b - 5) - 3} ${b - 5} L${x(b - 2)} ${b - 2} L${x(a) - 2} ${a + 4}Z" fill="${p.mint}"/>
            <path d="M${x(a) + 0.6} ${a} L${x(a + 5) + 2} ${a + 5} L${x(b)} ${b}" fill="none" stroke="${p.pearl}" stroke-width="${0.8 + shine}"/>
            <path d="M${x(a) - 2} ${a + 2} L${x(a + 8, depth)} ${a + 8} L${x(b) - 2} ${b}" fill="${p.mint}" opacity="${0.12 + 0.25 * shine}"/>
            <path d="M${x(a) - 1} ${a} l-3 4 4 -2Z" fill="${p.gold}"/>`
        })
        .join("")}
    <path d="M3 0 L6 18 L9 9 L6 25 L1 8Z" fill="${p.abyss}" stroke="${p.gold}" stroke-width=".9"/>
</g>`,
        )
        .join("")

export const jewel: FxLayer["draw"] = (t, _, p) => `<g transform="translate(${x(0, depth / 2)} 0)">
    <path d="M0 -12 L4.6 0 0 12 -4.6 0Z" stroke="${p.abyss}" stroke-width="1.5" fill="${p.gold}"/>
    <path d="M0 -8 L3 0 0 8 -3 0Z" fill="${p.abyss}"/>
    <ellipse rx="8" ry="14" fill="url(#halo)" opacity="${0.45 + 0.25 * Math.cos(2 * Math.PI * t)}"/>
    <path d="M0 -6 L2 0 0 6 -2 0Z" fill="${p.heart}"/><path d="M0 -5 L2 0 0 1Z" fill="${p.pearl}"/>
</g>`

export function shards(loop: boolean): FxLayer["draw"] {
    return (t, r, p) =>
        emit(
            { count: loop ? 28 : 18, life: loop ? 0.45 : 0.66, spread: loop ? 1 : 0.2, cycles: loop ? 1 : 0 },
            t,
            r,
            (age, a, b, i) => {
                const y = loop ? (a * 2 - 1) * (span - 10 + age * 8) : (a * 2 - 1) * age * 26
                const u = loop ? x(y) + age * 7 - 3 : age * (6 + b * 18)
                return `<path transform="translate(${u} ${y}) rotate(${loop ? 0 : (Math.atan2(y, u) * 180) / Math.PI - 90}) scale(${Math.sin(Math.PI * age)})" d="M0 -3 L1 0 0 2 -1 0Z" fill="${i % 3 ? p.pearl : p.gold}"/>`
            },
        )
}

export const wave: FxLayer["draw"] = (t, _, p) => `<ellipse rx="13" ry="23" fill="url(#halo)"/>
    <path d="M0 -29 Q1 -3 5 -2 L20 0 4 2 Q1 3 0 29 Q-1 3 -4 2 L-8 0 -4 -2Z" fill="${p.pearl}" opacity="${Math.max(0, 1 - t * 3)}"/>
    <path d="M-4 -29 Q${5 + t * 6} 0 -4 29 Q${11 + t * 6} 0 -4 -29" fill="${p.mint}" stroke="${p.pearl}"/>`
