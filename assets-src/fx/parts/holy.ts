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
