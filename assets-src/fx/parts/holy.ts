import { emit, type FxLayer, type FxPalette } from "../../../scripts/fx-rig/compose.ts"

export const holy = { ivory: "#fffef1", lemon: "#fff488", gold: "#ffbe33", amber: "#d96613" }

export function gradients(p: FxPalette) {
    return `<radialGradient id="aureole"><stop stop-color="${p.lemon}"/><stop offset=".42" stop-color="${p.gold}" stop-opacity=".55"/><stop offset="1" stop-color="${p.amber}" stop-opacity="0"/></radialGradient>
    <linearGradient id="silk"><stop stop-color="${p.amber}" stop-opacity="0"/><stop offset=".5" stop-color="${p.gold}"/><stop offset="1" stop-color="${p.ivory}"/></linearGradient>
    <linearGradient id="ray" x2="0" y2="1"><stop stop-color="${p.lemon}" stop-opacity="0"/><stop offset=".35" stop-color="${p.ivory}"/><stop offset="1" stop-color="${p.gold}"/></linearGradient>`
}

export function halo(rx: number, ry: number) {
    return `<ellipse rx="${rx}" ry="${ry}" fill="url(#aureole)"/>`
}

export function glint(x: number, y: number, size: number, p: FxPalette) {
    return `<g transform="translate(${x} ${y}) scale(${size})">${halo(1.4, 1.4)}<path fill="${p.ivory}" d="M0 -1.45 Q.1 -.09 1 0 Q.1 .09 0 1.45 Q-.1 .09 -1 0 Q-.1 -.09 0 -1.45"/></g>`
}

export function filament(path: string, width: number, p: FxPalette) {
    return `<path d="${path}" stroke="${p.gold}" stroke-width="${width * 2.5}" opacity=".35" fill="none"/><path d="${path}" stroke="${p.ivory}" stroke-width="${width}" fill="none"/>`
}

// The bolt plays backwards on alternate passes: its sparks twinkle in place.
export function sparks(count: number, rise: number, size: number): FxLayer["draw"] {
    return (t, r, p) =>
        emit({ count, life: rise ? 0.55 : 0.85, spread: rise ? 0.4 : 1, cycles: rise ? 0 : 1 }, t, r, (age, a, b, i) => {
            const x = rise ? (i % 2 ? 1 : -1) * (12 + 18 * a) : -8 - 38 * a
            const y = rise ? 31 - 12 * b - rise * age : (i % 2 ? 1 : -1) * (3 + 6 * b)
            return glint(x, y, size * (0.45 + b) * Math.sin(Math.PI * age), p)
        })
}
export function rupture(size: number): FxLayer["draw"] {
    return (_, __, p) => `<g transform="scale(${size})">
        <g transform="rotate(45) scale(.58)" opacity=".85">${glint(0, 0, 1, p)}</g>
        <path fill="${p.gold}" stroke="${p.amber}" stroke-width=".025" d="M0 -1.2 Q.08 -.16 1 0 Q.1 .1 0 1.2 Q-.08 .16 -1 0 Q-.1 -.1 0 -1.2"/>
        ${glint(0, 0, 0.8, p)}</g>`
}

export function brokenRing(radius: number): FxLayer["draw"] {
    return (_, __, p) => `<circle r="${radius}" fill="none" stroke="${p.lemon}" stroke-width="1.2" stroke-dasharray="14 4 3 6"/>`
}

export function streaks(count: number): FxLayer["draw"] {
    return (t, r, p) =>
        Array.from({ length: count }, (_, i) => {
            const angle = ((i + r() * 0.45) * 360) / count
            const tip = 14 + r() * 9
            return `<g transform="rotate(${angle})">${filament(`M${tip * t} 0 Q${tip * 0.85} 2 ${tip} -2`, 0.85, p)}</g>`
        }).join("")
}

export function radialSparks(count: number, radius: number, size: number): FxLayer["draw"] {
    return (t, r, p) =>
        emit({ count, life: 0.8, spread: 0.2 }, t, r, (age, a, b, i) => {
            const angle = ((i + a) * Math.PI * 2) / count
            const distance = radius * (0.6 + 0.4 * b) * (1 - (1 - age) ** 3)
            return glint(Math.cos(angle) * distance, Math.sin(angle) * distance, size * (0.5 + a) * Math.sin(Math.PI * age), p)
        })
}
