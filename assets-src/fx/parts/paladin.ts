import { emit, type FxLayer, type FxPalette } from "../../../scripts/fx-rig/compose.ts"
import { gradients, holy, glint, halo } from "./holy.ts"

export const palette = { ...holy, shadow: "#461b24", ruby: "#cf1838", steel: "#486593" }
export function metal(p: FxPalette) {
    return (
        gradients(p) +
        `
    <linearGradient id="gilt" x2=".35" y2="1">
      <stop stop-color="#fffde0"/><stop offset=".25" stop-color="#ffca48"/><stop offset=".48" stop-color="#ae4b12"/>
      <stop offset=".55" stop-color="#fffab4"/><stop offset=".76" stop-color="#f9a21b"/><stop offset="1" stop-color="#ffe98f"/>
    </linearGradient>
    <linearGradient id="enamel" x2="1" y2=".5"><stop stop-color="${p.steel}"/><stop offset=".28" stop-color="#fff"/>
      <stop offset=".52" stop-color="${p.ivory}"/><stop offset=".53" stop-color="#a0bcdd"/><stop offset="1" stop-color="#fff"/></linearGradient>`
    )
}

export const kite = "M0 -17 Q6 -13 14 -14 L13 0 Q12 10 0 18 Q-12 10 -13 0 L-14 -14 Q-6 -13 0 -17Z"
export function shield(p: FxPalette, turn = 0) {
    const face = Math.cos(turn),
        edge = Math.sin(turn)
    const plate = `<path d="${kite}" fill="url(#gilt)" stroke="${p.shadow}" stroke-width="1.5"/>`
    const badge =
        face > 0
            ? `<path d="M-2 -12 H2 V-6 H10 V-2 H2 V9 L0 12 L-2 9 V-2 H-10 V-6 H-2Z" fill="${p.ruby}"/>
        <path d="M-1 -11 V-5 H-9" fill="none" stroke="#ff8274"/>`
            : `<path d="M-7 -8 V5 M7 -8 V5" stroke="#461823" stroke-width="4"/><path d="M-8 -7 H8 V-2 H-8Z" fill="url(#gilt)"/>`
    return `<g stroke-linejoin="round">
        <g transform="translate(${-edge * 2} 0) scale(${Math.max(0.17, Math.abs(face))} 1)">${plate}</g>
        <path d="M-2 -15 H2 L3 1 L0 17 L-3 1Z" fill="url(#gilt)"/>
        <g transform="translate(${edge * 2} 0) scale(${Math.max(0.1, Math.abs(face))} 1)">${plate}
        <path d="${kite}" transform="scale(.77)" stroke="#91431a" fill="${face > 0 ? "url(#enamel)" : "#873922"}"/>
        ${badge}<path d="M-13 -13 Q-7 -12 0 -16 L7 -13" stroke="white" fill="none"/></g></g>`
}

export const sword = `<g stroke="#472036" stroke-linejoin="round" stroke-width="1.6">
    <path d="M-2 10 H2 V22 H-2Z" fill="#be3431"/><path d="M0 -27 L4 -18 V11 H-4 V-18Z" fill="url(#enamel)"/>
    <path d="M0 -24 L3 -17 V9 H0Z" fill="#78a5d0" stroke="none"/>
    <path d="M-10 7 L0 10 L10 7 L8 13 H-8Z M0 19 L4 23 L0 27 L-4 23Z" fill="url(#gilt)"/>
    <path d="M0 8 L3 11 L0 14 L-3 11Z" fill="#dc3142" stroke="#fff29d"/></g>`

export const aura = {
    width: 80,
    height: 80,
    resolution: 1,
    orientation: "radial",
    anchor: { x: 0.5, y: 0.5 },
    palette,
    defs: metal,
} as const
export const radiance: FxLayer = {
    id: "radiance",
    draw: (t, r, p) =>
        halo(32, 32) +
        emit({ count: 12, life: 0.42, spread: 0.22 }, t, r, (age, a, b) => {
            const distance = 22 + 8 * age
            return glint(
                distance * Math.cos(a * 2 * Math.PI),
                distance * Math.sin(a * 2 * Math.PI),
                (1 + b * 2) * Math.sin(age * Math.PI),
                p,
            )
        }),
    sx: [
        [0, 0.6],
        [0.32, 1, "out"],
        [1, 0.7],
    ],
    opacity: [
        [0, 0.8],
        [0.28, 1],
        [0.9, 0],
    ],
}
export const fragments: FxLayer = {
    id: "fragments",
    draw: (t, r, p) =>
        emit({ count: 19, life: 0.34, spread: 0.1 }, t - 0.53, r, (age, a, b) => {
            const d = 9 + age * (13 + b * 10),
                angle = a * Math.PI * 2
            return glint(Math.cos(angle) * d, Math.sin(angle) * d, (2 + 2 * b) * Math.sin(Math.PI * age), p)
        }),
}
export const dissolve: FxLayer["opacity"] = [
    [0, 0],
    [0.23, 1],
    [0.68, 1],
    [0.925, 0],
]
