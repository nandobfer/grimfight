import { emit, type FxLayer } from "../../../scripts/fx-rig/compose.ts"
import { glow, lick, tau } from "./fire.ts"

// Mirror the open wings, but stagger the tongues and flecks on each side.
function wings(draw: (side: number) => string) {
    return [-1, 1].map((side) => `<g transform="scale(${side} 1)">${draw(side)}</g>`).join("")
}

export const mantle: FxLayer["draw"] = (t, _, p) =>
    wings(() => {
        const reach = 24 + 1.5 * Math.sin(tau * t)
        const arc = `M4 34 Q${reach + 9} 24 ${reach} -10 Q${reach + 1} 15 4 34`
        return `<g transform="translate(${reach - 3} 13) scale(15 33)" opacity=".46">${glow()}</g>
        <path d="${arc}" fill="${p.orange}" stroke="${p.ember}" stroke-width="2"/>
        <path d="${arc}" fill="${p.gold}" stroke="${p.sun}" stroke-width="1"/>
        <path d="M9 31 Q20 24 ${reach - 3} 11 Q20 21 9 31" fill="${p.hot}"/>`
    })

export const tongues: FxLayer["draw"] = (t, r, p) =>
    wings((side) =>
        Array.from({ length: 4 }, (_, i) => {
            const phase = tau * (t + r()) + side
            const lift = 0.5 - 0.5 * Math.cos(phase)
            const x = 15 + i * 4 + Math.sin(phase) * 1.4,
                y = 30 - i * 6 - 6 * lift
            const h = 14 + lift * 13,
                w = 8 - i * 0.55
            const angle = [-58, -78, -70, -96][i] + 5 * Math.sin(phase)
            return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${h} ${w})" opacity="${0.62 + lift * 0.35}">
            ${lick(phase, p.orange)}<g transform="scale(.79 .70)">${lick(phase, p.sun)}</g>
            <g transform="scale(.54 .42)">${lick(phase, p.hot)}</g></g>`
        }).join(""),
    )

export const blessings: FxLayer["draw"] = (t, r, p) =>
    emit({ count: 26, life: 0.92, spread: 1, cycles: 1 }, t, r, (age, a, b, i) => {
        const x = (i % 2 ? 1 : -1) * (19 + a * 11 + Math.sin(tau * age + b * tau) * 2 - 7 * age ** 3)
        const y = 23 - age * (52 + b * 18),
            size = 0.7 + b * 0.65
        const star = i % 4 === 0
        return `<g transform="translate(${x} ${y}) scale(${size})" opacity="${Math.sin(age * Math.PI) ** 0.7}">
            <g transform="scale(4 6)">${glow()}</g>
            <path fill="${star ? p.hot : p.gold}" d="${star ? "M0 -5 Q.3 -.6 3 0 Q.3 .6 0 5 Q-.3 .6 -3 0 Q-.3 -.6 0 -5" : "M0 -2 L1 0 0 2 -1 0Z"}"/></g>`
    })
