import { emit, type FxLayer, type FxPalette } from "../../../scripts/fx-rig/compose.ts"

export const ice = { deep: "#103b85", blue: "#238bce", frost: "#71e7ff", light: "#eeffff", white: "#ffffff" }
export const gradients = (p: FxPalette) => `
<linearGradient id="glass" x2="35%" y2="100%"><stop stop-color="${p.white}"/><stop offset=".35" stop-color="${p.frost}"/><stop offset=".76" stop-color="${p.blue}"/><stop offset="1" stop-color="${p.deep}"/></linearGradient>
<radialGradient id="mist"><stop stop-color="${p.light}"/><stop offset=".42" stop-color="${p.frost}" stop-opacity=".5"/><stop offset="1" stop-color="${p.blue}" stop-opacity="0"/></radialGradient>`

export const mist: FxLayer["draw"] = () => '<circle r="1" fill="url(#mist)"/>'
export function glint(x: number, y: number, r: number) {
    return `<path transform="translate(${x} ${y}) scale(${r})" fill="white" d="M0 -1Q.06 -.08 .8 0Q.06 .08 0 1Q-.06 .08 -.8 0Q-.06 -.08 0 -1"/>`
}

// The root is (0,0), the needle tip is (0,-height). Asymmetric cleavage planes.
export function crystal(p: FxPalette, x: number, y: number, width: number, height: number, angle: number) {
    return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${width / 10} ${height / 24})">
    <path fill="url(#glass)" stroke="${p.frost}" stroke-width=".45" d="M0 -24L5 -7 3 -2 -1 0 -5 -4 -4 -14Z"/>
    <path fill="${p.deep}" opacity=".68" d="M0 -24L5 -7 1 -10 -1 0Z"/>
    <path fill="${p.light}" d="M0 -24L-4 -14 -3 -9Z M-4 -7L1 -10 -1 -6Z"/>
    <path fill="${p.frost}" d="M1 -10L5 -7 3 -2Z M-5 -4L-1 -6 -1 0Z"/>
    <path fill="white" d="M0 -24L1 -10 0 -7Z M-4 -14L-2 -17 0 -24Z"/></g>`
}

export function splinters(count: number, radius: number, loop = false): FxLayer["draw"] {
    return (t, r, p) =>
        emit({ count, spread: loop ? 1 : 0.18, life: loop ? 1 : 0.8, cycles: loop ? 1 : 0 }, t, r, (age, a, b) => {
            const angle = 360 * a,
                distance = radius * (0.5 + 0.5 * b) * Math.sqrt(age)
            const size = (1 - age) * radius * (0.08 + 0.14 * b)
            return `<g transform="rotate(${angle})" opacity="${Math.sin(Math.PI * age)}">${crystal(p, 0, -distance, size * 0.5, size, age * 75)}${glint(1, -distance, size * 0.55)}</g>`
        })
}
