import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"

const rays = (count: number, draw: (i: number) => string) =>
    Array.from({ length: count }, (_, i) => `<g transform="rotate(${(360 * i) / count})">${draw(i)}</g>`).join("")
const ring = (r: number, w = 1) => `<circle r="${r}" stroke="#fff1a3" stroke-width="${w}" fill="none"/>`
const halo = `<circle r="60" fill="url(#sun)"/>`
const star = `<path fill="#fff9d6" d="M0 -6L1 -1L5 0L1 1L0 6L-1 1L-5 0L-1 -1Z"/>`
const fire = (t: number, count: number) =>
    rays(count, (i) => {
        const phase = (t + i * 0.618) % 1
        return `<g transform="translate(0 -51) scale(${0.62 + 0.22 * Math.cos(phase * 6.28)} ${0.65 + 0.36 * Math.sin(phase * 6.28)})">
        <circle r="10" fill="url(#sun)"/><path fill="url(#flare)" d="M0 -10Q1 -5 4 -4Q6 0 0 3Q-6 1 -3 -6L-2 -3Z"/>
        <path fill="white" d="M0 -5L2 0L0 2L-2 0Z"/></g>`
    })
const sparks = (t: number, random: () => number) =>
    rays(29, (i) => {
        const age = (i * 0.37 + t) % 1
        const drift = (random() - 0.5) * 4
        return `<g transform="translate(${drift} ${-25 - 29 * age}) scale(${Math.sin(age * Math.PI) * (i % 4 ? 0.28 : 0.76)})">${star}</g>`
    })
function clip(name: string, loop: boolean, draw: (t: number, random: () => number) => string): FxRigDefinition {
    return {
        id: `uriel-${name}`,
        seed: 270,
        width: 128,
        height: 128,
        resolution: 1,
        orientation: "radial",
        anchor: { x: 0.5, y: 0.5 },
        palette: { gold: "#ffbd32" },
        clip: { count: 16, fps: 20, loop, phases: [["fire", 0]] },
        defs: () => `<radialGradient id="sun"><stop stop-color="white"/><stop offset=".45" stop-color="#ffcc35" stop-opacity=".65"/><stop offset="1" stop-color="#ff7800" stop-opacity="0"/></radialGradient>
            <linearGradient id="flare" x2="0" y2="1"><stop stop-color="#ff6700"/><stop offset=".5" stop-color="#ffcf24"/><stop offset="1" stop-color="white"/></linearGradient>`,
        layers: [{ id: "light", draw }],
    }
}
export const urielEffects = [
    clip(
        "cleave",
        false,
        (t, random) => `<g opacity="${Math.min(1, 3 * (1 - t))}" transform="translate(${(t - 0.5) * 7} 0)">
        <path stroke="#ff9a24" opacity=".36" stroke-width="10" fill="none" d="M-54 27 Q-14 -62 55 10"/>
        <path fill="url(#flare)" d="M-59 36 Q-16 -79 58 12 Q-8 -42 -59 36"/>
        ${rays(1, () => `<g transform="translate(0 -21) scale(${0.15 + 0.39 * Math.sin(t * Math.PI)})">${halo}${star}</g>`)}
        ${Array.from({ length: 13 }, (_, i) => `<path transform="translate(${i * 7 - 42} ${-21 + (i - 6) ** 2 * 0.66 - i * 0.42}) scale(1 ${0.4 + 0.55 * Math.sin(t * 5 + i) ** 2})" fill="url(#flare)" d="M0 0Q-5 -4 0 -14Q-1 -5 6 0Z"/>`).join("")}
        <path stroke="white" fill="none" stroke-width="4" d="M-54 27 Q-14 -62 55 10"/>
        <path stroke="#ff9c12" fill="none" stroke-width="2" d="M-51 10 Q-14 -68 50 -2"/>${sparks(t, random)}</g>`,
    ),
    clip(
        "radiant-heat",
        true,
        (t, random) => `<g opacity=".64">${fire(t, 19)}${ring(56, 1.5)}${ring(46 + 8 * t)}
        ${rays(13, (i) => `<path transform="translate(0 ${Math.sin(i + t * 6.28) * 3})" d="M0 -51L3 -42L-2 -40L2 -32" fill="none" stroke="#ffb52d"/>`)}</g>${sparks(t, random)}`,
    ),
    clip(
        "wing-glow",
        true,
        (t, random) => `<g opacity="${0.82 + 0.16 * Math.cos(t * 6.28)}">${[-1, 1]
            .map(
                (s) => `<g transform="scale(${s} 1)">
        ${[-46, -8, 32].map((a) => `<g transform="rotate(${a}) translate(33 0)"><g transform="scale(.41 .17)">${halo}</g>${star}</g>`).join("")}</g>`,
            )
            .join("")}
        <g transform="translate(0 -41) scale(.51 .17)">${halo}</g>${sparks(t, random)}</g>`,
    ),
    clip(
        "light-pillar",
        false,
        (
            t,
            random,
        ) => `<g opacity="${0.25 + 0.75 * t}">${halo}${[-22, -13, 13, 22].map((x) => `<path stroke="#ffe680" stroke-width="1.5" d="M${x} -58L${x * 0.64} 54"/>`).join("")}
        <g transform="translate(0 ${42 - 82 * t}) scale(2)">${star}</g><path d="M-6 -60H6L21 55H-21Z" fill="url(#flare)"/><path d="M0 -58V55" stroke="white" stroke-width="5"/>${sparks(t, random)}</g>`,
    ),
    clip(
        "celestial-wrath",
        false,
        (t, random) => `<g opacity="${1 - t}"><g transform="scale(.64)">${halo}</g>
        <g transform="scale(${7 * (1 - t) ** 3})">${star}</g>${sparks(t, random)}${ring(56, 2)}${ring(9 + 46 * t, 5)}${rays(18, () => '<path fill="url(#flare)" d="M0 -56L3 -14L-3 -14Z"/>')}</g>`,
    ),
    clip(
        "consecrated-ground",
        true,
        (t, random) => `<g opacity=".73">${fire(t, 12)}${ring(56)}${ring(49)}${ring(22)}
        ${rays(6, () => `<g transform="translate(0 -22)">${star}</g><path stroke="white" fill="none" d="M-3 -38L0 -43L3 -38L0 -30Z"/>`)}
        ${rays(6, () => '<path stroke="#ffd339" stroke-width="1.4" fill="none" d="M0 -46L19 -11L0 -18L-19 -11Z M0 -45V-12"/>')}
        ${rays(36, (i) => `<path transform="translate(0 -49) scale(1 ${1 + 0.36 * Math.sin(t * 6.28 + i)})" fill="url(#flare)" d="M0 -9Q6 -1 0 1Q-3 1 0 -9"/>`)}</g>${sparks(t, random)}`,
    ),
    clip(
        "ground-end",
        false,
        (t, random) =>
            `<g opacity="${1 - t}">${sparks(t, random)}<g transform="scale(${1 - 0.4 * t})">${fire(t, 12)}${ring(56)}</g>${Array.from({ length: 60 }, (_, i) => `<path fill="#ffe47a" transform="translate(${47 * Math.cos(i)} ${32 * Math.sin(i) - 25 * t})" d="M0 -4L2 0L0 2L-1 0Z"/>`).join("")}</g>`,
    ),
]
