import { emit, type FxLayer, type FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { SORITA_CRIT_FACE, soritaDicePips } from "../../../src/game/creature/classes/SoritaDice.ts"

const top = "M-16 0 Q-16 -1 -14 -2.4 L-2 -10 Q0 -11.2 2 -10 L14 -2.4 Q18 0 14 2.4 L2 10 Q0 11.2 -2 10 L-14 2.4 Q-16 1 -16 0Z"
const star = "M0 -9 Q1 -1 7 0 Q1 1 0 9 Q-1 1 -7 0 Q-1 -1 0 -9Z"
const pose: Pick<FxLayer, "rotation" | "y"> = {
    rotation: [
        [0, -32],
        [0.17, 8, "out"],
        [0.24, -4, "smooth"],
        [0.34, 0, "smooth"],
        [0.755, 0],
        [1, 15],
    ],
    y: [
        [0, 3],
        [0.09, -5, "out"],
        [0.17, 2],
        [0.245, -2, "out"],
        [0.32, 0, "smooth"],
    ],
}

function gradient(id: string, ...colors: string[]) {
    return `<linearGradient id="${id}" x2=".35" y2="1">${colors.map((color, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${color}"/>`).join("")}</linearGradient>`
}

function sparks(t: number, random: () => number, critical: boolean) {
    return emit({ count: critical ? 12 : 6, life: 0.24, spread: 0.07 }, t - (t > 0.7 ? 0.74 : 0.1), random, (age, a, b, i) => {
        const angle = (i % 2 ? 1 : -1) * (0.4 + a * 1.9),
            r = 14 + age * (10 + b * 6)
        return `<path transform="translate(${Math.sin(angle) * r} ${5 - Math.cos(angle) * r - 9 * age}) rotate(${angle * 57}) scale(${0.15 * (1 - age)})" d="${star}" fill="#fffbd4" stroke="#ffac35" stroke-width="3"/>`
    })
}

export function soritaDie(face: number): FxRigDefinition {
    const gold = face === SORITA_CRIT_FACE
    const count = 26
    return {
        id: `sorita-dice-${face}`,
        seed: 140,
        width: 72,
        height: 84,
        resolution: 2,
        orientation: "radial",
        anchor: { x: 0.5, y: 0.5 },
        clip: {
            count,
            fps: (count * 1000) / 1060,
            loop: false,
            phases: [
                ["entry", 0],
                ["bounce", 180 / 1060],
                ["read", 0.35],
                ["fade", 800 / 1060],
            ],
        },
        palette: gold
            ? { ink: "#622005", rim: "#ffb219", light: "#fff9a4", dark: "#a73a08", mid: "#ff960a" }
            : { ink: "#472038", rim: "#d7aa77", light: "#fffdea", dark: "#815365", mid: "#dbac8a" },
        defs: (p) =>
            gradient("top", "#ffffff", p.light, gold ? "#ffce35" : "#f5debb") +
            gradient("side", p.dark, p.mid, p.light, p.mid, p.dark) +
            gradient("shade", p.mid, p.dark, p.ink) +
            `<clipPath id="lid"><path d="${top}"/></clipPath><radialGradient id="halo"><stop stop-color="#fff78a"/><stop offset="1" stop-color="#ff9500" stop-opacity="0"/></radialGradient>`,
        layers: [
            {
                id: "shadow",
                sx: [
                    [0, 0.65],
                    [0.17, 1.2],
                    [0.32, 1],
                    [0.755, 1],
                    [1, 0.4],
                ],
                opacity: 0.45,
                draw: () => '<ellipse cy="22" rx="15" ry="4" fill="#24122d"/>',
            },
            {
                id: "crown",
                sx: [
                    [0, 0.8],
                    [0.17, 1.15],
                    [0.36, 1],
                    [0.755, 1],
                    [1, 0.8],
                ],
                draw: () =>
                    gold
                        ? `
                <circle r="27" fill="url(#halo)"/>
                <path d="M-10 -5L-21 -22L-5 -11L0 -30L5 -11L21 -22L10 -5Z" fill="#ffba29" opacity=".73"/>
                <path d="${star}" transform="translate(0 -24)" stroke="#9b4908" stroke-width="3" fill="#fffce2"/>
                <path d="${star}" transform="translate(0 -24)" stroke="#ffdb39" stroke-width="1.5" fill="#ffffff"/>`
                        : "",
            },
            {
                id: "body",
                ...pose,
                // The sides dissolve first, keeping the face readable through the last flash.
                opacity: [[0, 1], [0.85, 1], [1, 0.3, "smooth"]],
                draw: (_, __, p) => `
                <path d="M-16 0V11Q-16 14 -13 16L-2 23Q0 24 2 23L13 16Q16 14 16 11V0Z" stroke="${p.ink}" stroke-width="3" fill="url(#shade)"/>
                <path d="M0 8V23L13 15Q16 13 16 11V0Z" fill="url(#side)"/>
                <path d="M-14 3V12L-1 21V11M1 11V21L14 12V3" stroke="${p.rim}" fill="none"/>
                <path d="M0 10V22M15 2V11" stroke="${p.light}" stroke-width="1.5"/>
                ${gold ? '<path d="M-8 8L-5 14L-8 15L-11 10ZM8 8L5 14L8 15L11 10Z" fill="#ba320b" stroke="#ffdf65"/>' : ""}`,
            },
            {
                id: "lid",
                ...pose,
                draw: (t, _, p) => `
                <path d="${top}" fill="url(#top)" stroke="${p.ink}" stroke-width="2.6"/>
                <path d="${top}" transform="scale(.97)" fill="none" stroke="${p.light}" stroke-width="1.6"/>
                <g clip-path="url(#lid)"><path transform="translate(${Math.min(30, t * 135 - 25)} 0)" d="M0 -12H8L-4 12H-12Z" fill="white" opacity=".7"/></g>`,
            },
            {
                id: "pips",
                ...pose,
                draw: () =>
                    soritaDicePips(face)
                        .map(
                            ({ x, y }) => `
                <g transform="translate(${(x - y) * 7.55} ${(x + y) * 5.1})">
                    <ellipse cy=".6" rx="2.1" ry="1.9" fill="#fffcea"/>
                    <ellipse rx="2.05" ry="1.8" fill="#281328"/>
                    <ellipse cx="-.4" cy=".75" rx=".95" ry=".38" fill="#9c5047"/>
                </g>`,
                        )
                        .join(""),
            },
            { id: "chips", draw: (t, r) => sparks(t, r, gold) },
        ],
    }
}
