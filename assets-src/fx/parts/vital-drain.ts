import { emit, type FxPalette } from "../../../scripts/fx-rig/compose.ts"
import { palette, defs, shard } from "./necromancy.ts"

export const spectral = {
    palette: { ...palette, ice: "#74faff" },
    defs: (p: FxPalette) =>
        defs(p) +
        `
        <radialGradient id="glow"><stop stop-color="${p.edge}"/><stop offset=".3" stop-color="${p.flame}"/>
        <stop offset=".55" stop-color="${p.arc}" stop-opacity=".7"/><stop offset="1" stop-color="${p.arc}" stop-opacity="0"/></radialGradient>
        <linearGradient id="spirit"><stop stop-color="${p.arc}" stop-opacity="0"/><stop offset=".54" stop-color="#7caaff"/>
        <stop offset=".82" stop-color="${p.ice}"/><stop offset="1" stop-color="white"/></linearGradient>`,
    anchor: { x: 0.5, y: 0.5 },
    resolution: 2,
}
export const wave = (t: number) => Math.sin(t * Math.PI * 2)
export const glow = (r: number) => `<circle r="${r}" fill="url(#glow)"/>`

// Local +X follows the tangent; the split tip of the tail curls behind the head.
export function wisp(t: number) {
    const y = wave(t) * 4
    return `${glow(6)}<path fill="url(#spirit)" d="M-17 ${y} Q-11 ${-6 + y} -5 -2 C5 -9 8 6 -2 4 Q-9 ${y - 1} -13 ${y + 4} L-9 ${y}Z"/>
        <ellipse rx="2.8" ry="1.9" fill="white"/>`
}

export const splinters = (inward: boolean) => (t: number, random: () => number, p: FxPalette) =>
    emit({ count: 12, life: 0.78, spread: 1, cycles: 1 }, t, random, (age, a, b, i) => {
        const r = 6 + (inward ? 1 - age : age) * 15
        return `<g transform="rotate(${360 * a + age * 42}) translate(0 ${-r}) scale(.45)" opacity="${Math.sin(age * Math.PI)}">
            ${shard(0, 0, 20, 5 + b * 6, i % 2 ? p.ice : p.flame)}</g>`
    })
