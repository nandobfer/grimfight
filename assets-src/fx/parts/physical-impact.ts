import type { FxPalette, FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"

export const blood = {
    rim: "#46081c",
    wet: "#ff3142",
    core: "#940922",
    shine: "#ffb394",
}
export const gradients = (p: FxPalette) => `<radialGradient id="wet" cx="40%" cy="30%" r="70%">
    <stop stop-color="${p.wet}"/><stop offset=".74" stop-color="${p.core}"/><stop offset="1" stop-color="${p.rim}"/></radialGradient>`

export function drop(x: number, y: number, size: number, angle: number, p: FxPalette) {
    return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${size})">
        <path d="M-5 -.7 Q-2 -.5 .6 -2 C6 -4 6 3 .7 2.2 Q-1 1.8 -5 -.7Z" stroke="${p.rim}" stroke-width=".65" fill="url(#wet)"/>
        <path d="M-.6 -.9 Q2 -2.7 3 -.9 Q1 -1.6 -.6 -.9" fill="${p.shine}"/></g>`
}

// The emitter samples these views individually. The velocity supplies the world rotation.
export const variants = {
    width: 20,
    height: 20,
    resolution: 3,
    orientation: "right",
    anchor: { x: 0.5, y: 0.5 },
    symmetricTrim: true,
    clip: { count: 6, fps: 10, loop: false, phases: [["variants", 0]] },
} satisfies Pick<FxRigDefinition, "width" | "height" | "resolution" | "orientation" | "anchor" | "symmetricTrim" | "clip">

export function fracture(t: number, random: () => number, p: FxPalette) {
    const tip = 4 + random() + Math.cos(t * Math.PI * 2)
    const notch = 1 + random() * 2
    return `<g transform="rotate(${t * 310}) scale(1 ${0.8 + 0.4 * Math.sin(t * 6.28)})">
        <path d="M-6 -1 L-4 -3 1 -1.8 ${tip} -3 4 1 5 3 0 2 -2 ${notch} -3 1 -6 2Z" fill="${p.shadow}" stroke="${p.edge}" stroke-width="1.2" stroke-linejoin="round"/>
        <path d="M-6 -1 L-4 -3 1 -1.8 ${tip} -3 3 0 0 1 -2 0 -6 2Z" fill="${p.ivory}"/>
        <path d="M-4 -3 L1 -1.8 ${tip} -3 1 -.5Z" fill="${p.light}"/>
        <path d="M3 0 L4 1 5 3 0 2Z" fill="${p.marrow}"/>
        <path d="M-3 1 L-1 -1 -1.6 1Z" fill="${p.edge}"/></g>`
}

export function stain(t: number, random: () => number, p: FxPalette) {
    const spread = 0.32 + 0.68 * (1 - (1 - t) ** 3)
    const points = Array.from({ length: 32 }, (_, i) => {
        const a = (i * Math.PI) / 16,
            r = (22 + 14 * random()) * spread
        return [r * Math.cos(a), 0.68 * r * Math.sin(a)]
    })
    const mid = (i: number) => points[i].map((v, j) => (v + points[(i + 1) % points.length][j]) / 2).join(" ")
    const d = `M${mid(31)}${points.map((pt, i) => `Q${pt.join(" ")} ${mid(i)}`).join("")}Z`
    return `<path d="${d}" fill="${p.core}" stroke="${p.rim}" stroke-width="2"/>
        <path d="${d}" transform="scale(.86 .82)" fill="${p.rim}" opacity=".78"/>
        <path d="M-19 6 q6 6 13 5 q-9 3 -13 -5 M8 -11 q9 1 10 6 l-4 -3Z" transform="scale(${spread})" fill="${p.wet}" opacity=".55"/>`
}
