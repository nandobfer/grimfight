import { emit, type FxLayer, type FxPalette } from "../../../scripts/fx-rig/compose.ts"

export const shadow = { ink: "#070912", charcoal: "#202335", mist: "#535e80", rim: "#95caff", spark: "#d1edff" }

export function smokeDefs(p: FxPalette) {
    return `<radialGradient id="shadow" cy="74%" r="72%"><stop stop-color="${p.ink}"/><stop offset=".62" stop-color="${p.charcoal}"/><stop offset=".94" stop-color="${p.mist}"/><stop offset="1" stop-color="${p.rim}" stop-opacity=".6"/></radialGradient>`
}

// A rolling crest folds over a dark pocket; the lip unwinds as the smoke thins.
export function billows(inward: boolean, count: number): FxLayer["draw"] {
    return (t, random, p) =>
        Array.from({ length: count }, (_, i) => {
            const side = i % 2 ? 1 : -1
            const travel = inward ? (1 - t) ** 2 : 1 - (1 - t) ** 3
            const band = Math.floor(i / 2) / (count / 2 - 1)
            const phase = random() * 5 + t * 5
            const x = inward ? travel * (2 + random() * 17) + 4 * Math.sin(phase) : 14 + travel * (4 + 13 * random())
            const y = (inward ? -12 + band * 27 : 5 + band * 12) - t * (8 + random() * 10) + 4 * Math.sin(phase)
            const scale = (0.65 + random() * 0.65) * (inward ? 1 - 0.68 * t : 0.7 + 0.4 * Math.sin(t * Math.PI))
            const lip = -9 + Math.cos(phase) * 2
            return `<g transform="translate(${side * x} ${y}) scale(${side * scale} ${scale}) rotate(${(inward ? 1 : -1) * (t * 100 + band * 30) + 55 * Math.cos(phase)})">
            <path fill="url(#shadow)" d="M-10 5 Q-4 2 -7 -2 C-10 -9 2 ${lip - 5} 6 -5 Q13 -2 9 5 Q6 10 -1 8 Q-9 7 -13 11Z"/>
            <path fill="${p.ink}" opacity=".84" d="M-12 9 C-4 5 -9 -3 -1 -5 Q5 -6 4 -1 Q2 -5 -1 -2 C-4 3 6 6 9 1 Q9 9 -1 7Z"/>
            <path fill="${p.rim}" opacity=".65" d="M-7 -2 Q-6 ${lip - 4} 3 ${lip + 2} Q-4 ${lip - 1} -7 -2"/>
        </g>`
        }).join("")
}

export function wisps(inward: boolean, reach: number): FxLayer["draw"] {
    return (t, r, p) =>
        emit({ count: 18, life: 0.78, spread: 0.22 }, t, r, (age, a, b, i) => {
            const u = inward ? 1 - age : age
            const x = (inward ? 0 : 13) + reach * u * (0.55 + 0.45 * b)
            const y = (inward ? -15 : 0) + a * 29 - age * 20
            const size = 0.4 + b * 0.7
            return `<g transform="translate(${i % 2 ? x : -x} ${y}) scale(${i % 2 ? size : -size} ${size}) rotate(${u * 55})" opacity="${Math.sin(age * Math.PI)}">
            <path fill="${p.charcoal}" d="M-6 3 Q1 2 1 -3 Q7 -6 4 -10 C10 -3 6 2 -6 3"/>
            <path fill="${i % 3 ? p.mist : p.spark}" d="M1 -3 Q4 -6 4 -9 Q6 -5 1 -3"/>
        </g>`
        })
}

export function smokeLayers(inward: boolean): FxLayer[] {
    return [
        {
            id: "veil",
            draw: billows(inward, 8),
            opacity: [
                [0, inward ? 0.28 : 0.45],
                [0.35, 0.65],
                [0.9, 0, "smooth"],
            ],
            sx: 1.12,
            sy: 1.1,
        },
        {
            id: "curl",
            draw: billows(inward, 10),
            opacity: [
                [0, inward ? 0.78 : 1],
                [0.08, 1],
                [0.28, 1],
                [0.94, 0, "smooth"],
            ],
        },
        {
            id: "shreds",
            draw: wisps(inward, inward ? 30 : 22),
            opacity: [
                [0, 1],
                [0.65, 1],
                [1, 0],
            ],
        },
    ]
}
