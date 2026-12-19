import { emit, type FxLayer, type FxPalette } from "../../../scripts/fx-rig/compose.ts"
import { gradients, tau } from "./fire.ts"

export function pumpkinDefs(p: FxPalette) {
    return (
        gradients(p) +
        `<radialGradient id="skin" cx="42%" cy="27%" r="77%">
        <stop stop-color="#ffbd38"/><stop offset=".36" stop-color="#ff7412"/><stop offset=".82" stop-color="#b6330a"/><stop offset="1" stop-color="#551525"/></radialGradient>
        <linearGradient id="cut" x2="0" y2="1"><stop stop-color="#ff8610"/><stop offset=".55" stop-color="#fffabb"/><stop offset="1" stop-color="#ffac09"/></linearGradient>`
    )
}

const face =
    "M-16 -8 L-3 -3 Q-13 4 -16 -8 M16 -8 L3 -3 Q13 4 16 -8 M0 -2 L-2 2 H2 Z M-17 1 L-10 6 L-8 4 L-3 8 L0 5 L4 8 L9 4 L11 6 L17 1 Q14 10 7 11 L6 9 L3 12 L-3 12 L-6 9 L-8 11 Q-15 8 -17 1"

export function lantern(t: number) {
    const pulse = (1 - Math.cos(tau * (t + 3 * t ** 3))) / 2
    const heat = Math.min(1, 0.12 + pulse * 0.83 + t ** 6)
    return `<ellipse rx="26" ry="17" cy="4" fill="#210f20" opacity=".45"/>
        <path d="M-5 -10 Q-7 -22 5 -26 L11 -23 L7 -20 Q1 -22 4 -10Z" stroke="#301624" stroke-width="2.5" fill="#64412a"/>
        <path d="M-3 -14 Q-4 -23 6 -24" stroke="#d89a47" stroke-width="2" fill="none"/>
        ${[-2, 2, -1, 1, 0].map((i) => `<ellipse cx="${i * 7}" cy="1" rx="10" ry="${17 - Math.abs(i) * 1.3}" fill="url(#skin)" stroke="${Math.abs(i) === 2 ? "#341222" : "#972510"}" stroke-width="${Math.abs(i) === 2 ? 2.5 : 1.4}" transform="rotate(${i * 5})"/>`).join("")}
        <path d="${face}" fill="#270d1c" stroke="#361020" stroke-width="3" stroke-linejoin="round"/>
        <path d="${face}" fill="url(#cut)" opacity="${heat}"/>
        <path d="M-6 -15 L-9 -11 L-6 -9 L-8 -5 M14 13 L13 9 L17 7 L19 2 M-18 10 L-15 5 L-19 0 L-17 -3 M4 -14 L7 -11 L4 -7 L6 -4" stroke="#fff59b" stroke-width="${0.6 + t}" opacity="${t ** 4}" fill="none"/>
        <ellipse cy="1" rx="32" ry="24" fill="url(#halo)" opacity="${heat * 0.34}"/>`
}

/** Curved wedges tumble away from the split, with the cut edge still burning. */
export const shards: FxLayer["draw"] = (t, r, p) =>
    emit({ count: 11, life: 1, spread: 0 }, t, r, (age, a, b, i) => {
        const angle = ((i + a * 0.55) * tau) / 11,
            d = 10 + (56 + 39 * b) * (1 - (1 - age) ** 2)
        const x = d * Math.cos(angle),
            y = d * Math.sin(angle) * 0.83 - 65 * age * (1 - age) + 19 * age ** 3
        const size = (0.62 + a * 0.52) * (1 - age ** 3)
        return `<g transform="translate(${x} ${y}) rotate(${i * 33 + age * (a - 0.5) * 850}) scale(${size})">
        <path d="M-6 -7 Q6 -9 8 5 L3 3 L0 8 Q-1 -2 -8 -3Z" stroke="#431320" stroke-width="1.6" fill="url(#skin)"/>
        <path d="M-8 -3 Q-1 -4 2 6 L-1 8 L-3 2Z" fill="${age < 0.45 ? p.gold : p.orange}"/>
        <path d="M-4 -6 Q2 -6 5 1" fill="none" stroke="#ffaf36"/></g>`
    })

export const fireFront: FxLayer["draw"] = (t, r, p) => {
    const radius = 14 + 88 * (1 - (1 - Math.min(1, t * 2.4)) ** 3)
    return Array.from({ length: 32 }, (_, i) => {
        const a = r(),
            b = r(),
            h = (10 + 26 * a) * (1 - t),
            w = (3 + radius * 0.095) * (0.45 + 0.75 * b)
        const bend = Math.sin(i * 2.3 + 12 * t) * 0.6
        const tongue = `M-1 0 Q-1.2 -.3 -.68 -.65 Q-.7 -.35 -.36 -.4 C-.6 -.7 ${bend} -.7 ${bend} -1 Q.9 -.63 .46 -.36 Q.8 -.43 .94 -.61 C1.22 .06 .56 .34 0 .18Z`
        return `<g transform="rotate(${i * 11.25 + 4 * t + 2 * a}) translate(0 ${-radius + h * 0.74 + 9 * b}) scale(${w} ${h})" opacity="${Math.min(1, 1.5 - 1.6 * t + b * 0.46)}">
            <ellipse rx="1.45" ry=".91" cy="-.23" fill="url(#halo)"/>
            <path d="${tongue}" fill="${p.red}"/><path d="${tongue}" transform="scale(.86 .86)" fill="url(#cut)"/>
            <path d="${tongue}" transform="scale(.54 .36)" fill="${t < 0.42 ? p.hot : p.orange}"/></g>`
    }).join("")
}
