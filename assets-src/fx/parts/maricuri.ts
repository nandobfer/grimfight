import { emit, type FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { gradients, poison, spray, filament, vapor } from "./poison.ts"
import { gasDefs } from "./poison-gas.ts"

export const alchemy = {
    anchor: { x: 0.5, y: 0.5 },
    orientation: "radial",
    palette: poison,
    defs: (p: Record<string, string>) =>
        gradients(p) +
        gasDefs(p) +
        `
        <linearGradient id="glass"><stop stop-color="#478aa5"/><stop offset=".2" stop-color="#e6ffff"/>
        <stop offset=".5" stop-color="#5096ad" stop-opacity=".65"/><stop offset=".85" stop-color="#a5faff"/><stop offset="1" stop-color="#325176"/></linearGradient>
        <linearGradient id="brass"><stop stop-color="#ab5023"/><stop offset=".33" stop-color="#fff692"/>
        <stop offset=".72" stop-color="#ed9b32"/><stop offset="1" stop-color="#76381b"/></linearGradient>`,
} as const

export const glass = {
    small: "M-4 -10 H4 V-6 L8 -2 V8 Q8 13 3 13 H-3 Q-8 13 -8 8 V-2 L-4 -6Z",
    large: "M-5 -12 H5 V-8 C20 -4 15 14 4 14 H-4 C-15 14 -20 -4 -5 -8Z",
}

export function flask(size: keyof typeof glass): FxRigDefinition {
    const big = size === "large",
        width = big ? 12 : 6,
        neck = big ? 6 : 4
    return {
        ...alchemy,
        id: `maricuri-flask-${size}`,
        seed: 135,
        width: 48,
        height: 48,
        resolution: 2,
        clip: {
            count: 24,
            fps: 24,
            loop: false,
            phases: [
                ["flight", 0],
                ["prime", 0.375],
            ],
        },
        layers: [
            {
                id: "pressure",
                opacity: [
                    [0, 0],
                    [0.375, 0],
                    [0.6, 0.65],
                    [0.72, 0.3],
                    [0.91, 1],
                ],
                draw: (t) => `<circle r="${20 + 2 * Math.sin(t * 32)}" fill="url(#billow)"/>`,
            },
            {
                id: "vessel",
                draw: () => `<path d="${glass[size]}" fill="url(#glass)" stroke="#102239" stroke-width="2.4"/>
                <clipPath id="inside"><path d="${glass[size]}" transform="translate(0 1) scale(.84 .81)"/></clipPath>`,
            },
            {
                id: "liquid",
                draw: (t, r, p) => {
                    const tilt = Math.sin(t * 26) * 3,
                        level = 2 - 5 * t
                    return `<g clip-path="url(#inside)"><path d="M-15 ${level + tilt} Q0 ${level - tilt * 2} 15 ${level - tilt} V15 H-15Z" fill="url(#gel)" stroke="${p.acid}" stroke-width="1.6"/>
                    ${emit(
                        { count: big ? 11 : 5, cycles: 3, spread: 1, life: 1 },
                        t,
                        r,
                        (age, a, b) =>
                            `<circle cx="${(2 * a - 1) * width}" cy="${10 - age * 14}" r="${0.6 + b}" fill="${p.glint}" opacity="${Math.sin(age * Math.PI)}"/>`
                    )}
                    <circle cy="3" r="${width}" fill="url(#curl)" opacity="${t * t}"/></g>`
                },
            },
            {
                id: "seal",
                draw: () => `<g stroke="#391f21" stroke-width="1.3" fill="url(#brass)">
                <rect x="${-neck}" y="${big ? -19 : -16}" rx="1" width="${neck * 2}" height="7"/>
                <rect x="${-neck - 2}" y="${big ? -14 : -12}" width="${neck * 2 + 4}" height="4" rx="1"/>
                ${big ? '<path d="M-13 -1 Q0 8 13 -1 L14 2 Q0 12 -14 2Z"/><path d="M0 0 L4 5 0 10 -4 5Z" fill="#f07729"/>' : ""}</g>
                <path d="${big ? "M-4 -6 Q-12 -4 -11 3 L-8 0Z M11 4 Q10 10 4 11Z" : "M-6 7 V-1 L-3 -4 -4 5Z"}" fill="white"/>`,
            },
            {
                id: "fracture",
                opacity: [
                    [0, 0],
                    [0.75, 0],
                    [0.9, 1],
                ],
                draw: () => '<path d="M-5 11 L0 6 -2 2 5 -4 M-2 2 L-7 1" fill="none" stroke="#fbffcc" stroke-width="1.5"/>',
            },
        ],
    }
}

export function burst(size: keyof typeof glass): FxRigDefinition {
    const big = size === "large",
        reach = big ? 56 : 30,
        jets = big ? 9 : 4
    return {
        ...alchemy,
        id: `maricuri-burst-${size}`,
        seed: big ? 351 : 153,
        width: reach * 3,
        height: reach * 3,
        resolution: 1,
        clip: {
            count: 10,
            fps: 50,
            loop: false,
            phases: [
                ["break", 0],
                ["spray", 0.2],
                ["mist", 0.6],
            ],
        },
        layers: [
            {
                id: "flash",
                sx: [
                    [0, 0.5],
                    [0.36, 1, "out"],
                    [1, 1.2],
                ],
                opacity: [
                    [0, 1],
                    [0.35, 0.9],
                    [1, 0],
                ],
                draw: () => `<circle r="${reach}" fill="url(#curl)"/>`,
            },
            {
                id: "jets",
                draw: (t, r, p) =>
                    Array.from(
                        { length: jets },
                        (_, i) => `<g transform="rotate(${(360 * i) / jets + r() * 24})">${filament(reach * (0.55 + r() * 0.4), 10)(t, r, p)}</g>`
                    ).join(""),
            },
            {
                id: "shards",
                draw: (t, r) =>
                    emit(
                        { count: big ? 15 : 7, spread: 0, life: 1 },
                        t,
                        r,
                        (age, a, b, i) =>
                            `<g transform="rotate(${i * 137.5}) translate(0 ${-(6 + reach * (0.4 + 0.6 * b) * age * (2 - age))}) rotate(${age * 430 * a}) scale(${(big ? 1.4 : 1) * (1 - age ** 2)})">
                <path d="M-3 -6 L4 -2 -1 5Z" fill="url(#glass)" stroke="#234456"/><path d="M-3 -6 L4 -2 -1 -2Z" fill="white"/></g>`
                    ),
            },
            { id: "droplets", draw: spray(jets * 2, reach * 0.8, reach * 0.5) },
            { id: "smoke", draw: vapor(reach * 0.7) },
        ],
    }
}
