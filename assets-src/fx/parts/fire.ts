import { emit, type FxEmitter, type FxPalette, type FxLayer } from "../../../scripts/fx-rig/compose.ts"
export const fire = {
    hot: "#fffdec",
    gold: "#ffe878",
    sun: "#ffb329",
    orange: "#ff681c",
    red: "#dd3218",
    ember: "#87251d",
    ash: "#98604a",
    cold: "#44343d",
}
export function gradients(p: FxPalette) {
    return `<radialGradient id="halo"><stop stop-color="${p.gold}"/><stop offset=".42" stop-color="${p.orange}" stop-opacity=".57"/><stop offset="1" stop-color="${p.red}" stop-opacity="0"/></radialGradient>
 <radialGradient id="heat"><stop stop-color="white"/><stop offset=".48" stop-color="${p.hot}"/><stop offset=".73" stop-color="${p.gold}"/><stop offset=".91" stop-color="${p.sun}"/><stop offset="1" stop-color="${p.orange}"/></radialGradient>
 <linearGradient id="tail"><stop stop-color="${p.red}" stop-opacity=".15"/><stop offset=".55" stop-color="${p.orange}"/><stop offset="1" stop-color="${p.gold}"/></linearGradient>
 <radialGradient id="coal" cy="90%"><stop stop-color="${p.orange}"/><stop offset=".49" stop-color="${p.ash}"/><stop offset="1" stop-color="${p.cold}"/></radialGradient>`
}
export const tau = Math.PI * 2

export const trailRibbons: FxLayer["draw"] = (t, r, p) =>
    Array.from({ length: 9 }, (_, i) => {
        const phase = t * tau * (2 + (i % 3)) + r() * tau
        const length = (71 - i * 4) * (1 + 0.1 * Math.sin(phase))
        return `<g transform="rotate(${180 + (i % 2 ? 1 : -1) * (5 + i * 1.7) + 5 * Math.sin(phase)}) scale(${length} ${23 - i * 0.85})">${lick(phase, i < 3 ? p.red : "url(#tail)")}</g>`
    }).join("")

export const trailWake: FxLayer["draw"] = (t, _, p) =>
    [p.orange, p.gold, p.hot]
        .map(
            (color, i) =>
                `<g transform="translate(${6 - i * 2} 0) rotate(180) scale(${49 - i * 10} ${34 - i * 8})">${lick(t * tau * 3 + i * 0.37, color)}</g>`,
        )
        .join("")

export function shockwave(inner: string, outer: string): FxLayer["draw"] {
    return () =>
        `<ellipse rx="1" ry=".94" stroke="${inner}" stroke-width=".062" fill="none"/><ellipse rx="1.12" ry="1.05" stroke="${outer}" stroke-width=".023" fill="none"/>`
}

export function smoke(emitter: FxEmitter): FxLayer["draw"] {
    return (t, r, p) =>
        emit(emitter, t, r, (age, a, b, i) => {
            const angle = ((i + a) * tau) / emitter.count,
                dist = 12 + age * 24
            const size = (7 + b * 14) * Math.sin(age * Math.PI) ** 0.6
            return `<g transform="translate(${Math.cos(angle) * dist} ${Math.sin(angle) * dist - age * 36}) scale(${size}) rotate(${age * 90 + i * 57})" opacity="${1 - age}"><path fill="${age > 0.6 ? p.cold : "url(#coal)"}" d="M-1 0 Q-1.16 -.75 -.6 -.68 C-.41 -1.28 .52 -1.16 .61 -.64 Q1.4 -.5 .9 .32 Q1 .87 .33 .84 C-.17 1.36 -1 .78 -1 0"/></g>`
        })
}
export const glow = () => '<circle r="1" fill="url(#halo)"/>'
export const core = (t: number) =>
    `<path fill="url(#heat)" d="M1 0 Q.87 -1 -.19 -.94 Q-1.7 ${-0.3 + 0.3 * Math.sin(t * tau * 3)} -1 .45 Q.42 1.7 1 0"/>`
// A hooked licking flame; its two shoulders roll at different rates.
export function lick(phase: number, color: string) {
    const s = Math.sin(phase),
        c = Math.cos(phase)
    return `<path fill="${color}" d="M0 0 C.15 -.63 .35 ${-0.34 + s * 0.17} .55 -.42 Q.5 -.21 .44 -.16 C.7 -.33 .78 ${c * 0.23} ${1 + s * 0.1} ${s * 0.32} C.85 ${0.45 * c} .63 .41 .33 .2 Q.43 .36 .51 .44 Q.07 .42 0 0"/>`
}
export function corona(count: number): FxLayer["draw"] {
    return (t, r, p) =>
        Array.from({ length: count }, (_, i) => {
            const phase = t * tau * 2 + r() * tau,
                length = 0.65 + 0.35 * r(),
                width = 0.3 + 0.45 * r()
            return `<g transform="rotate(${((i + r() * 0.55) * 360) / count + 8 * Math.sin(phase)}) scale(${length} ${width})">${lick(phase, p.red)}<g transform="scale(.88 .8)">${lick(phase + 0.35, p.sun)}</g><g transform="scale(.65 .52)">${lick(phase + 0.6, p.hot)}</g></g>`
        }).join("")
}
export function sparks(count: number, reach: number, loop = false): FxLayer["draw"] {
    return (t, r, p) =>
        emit({ count, life: loop ? 0.96 : 0.68, spread: loop ? 1 : 0.32, cycles: loop ? 2 : 0 }, t, r, (age, a, b, i) => {
            const angle = loop ? 160 + a * 40 : ((i + a) * 360) / count
            const distance = reach * (0.55 + 0.45 * b) * (loop ? age : 1 - (1 - age) ** 2)
            const opacity = Math.min(1, age * 15, 4 * (1 - age))
            return `<g transform="rotate(${angle}) translate(${distance} ${loop ? Math.sin(age * tau + a * 4) * 3 : 0})" opacity="${opacity}"><ellipse rx="4" ry="2.4" fill="url(#halo)"/><path fill="${age > 0.6 ? p.orange : p.hot}" d="M1 0L0 -.85L${-6 * (1 - age) - 1} 0L0 .85Z"/></g>`
        })
}
