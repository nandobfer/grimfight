import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { waterFlight, drops } from "./water.ts"
import { waterSplash } from "../rodolfo-water-splash/rodolfo-water-splash.fx.ts"

function flight(id: string, deep: string, surf: string): FxRigDefinition {
    const orb = id === "orb"
    return {
        ...waterFlight(false),
        id: `neryssa-${id}`,
        seed: 262,
        ...(orb ? {} : { width: 112, height: 52, anchor: { x: 86 / 112, y: 0.5 } }),
        palette: { deep, surf },
        defs: () =>
            `<radialGradient id="flow" cx=".67" cy=".28" r=".7"><stop stop-color="white"/><stop offset=".25" stop-color="${surf}"/><stop offset=".8" stop-color="${deep}"/><stop offset="1" stop-color="${surf}"/></radialGradient>`,
        layers: [
            {
                id: "curl",
                draw: (t) => {
                    const y = Math.sin(t * Math.PI * 2) * 12
                    return `<g transform="scale(${orb ? 0.32 : 1})">
                <path d="M0 -12C-32 -15 -42 ${y} -79 0Q-44 ${y + 16} -25 8Q17 26 15 -2Z" fill="${deep}"/>
                <path d="M-77 0Q-55 ${y} -31 -2T7 -6M-60 5Q-40 ${y + 10} -9 5" stroke="${surf}" stroke-width="4" fill="none"/>
                <circle r="15" fill="url(#flow)"/>
                <path d="M-55 -1Q-37 ${y} -16 -9T13 -5M10 9Q1 18 -18 8" fill="none" stroke="white" stroke-width="2"/></g>`
                },
            },
            { id: "foam", draw: drops(false) },
        ],
    }
}
function halo(id: string): FxRigDefinition {
    return {
        ...waterSplash,
        id: `neryssa-${id}`,
        width: 84,
        height: 84,
        resolution: 2,
        layers: [
            {
                id: "film",
                opacity: [
                    [0, 1],
                    [0.6, 0.85],
                    [1, 0],
                ],
                draw: (t, random) =>
                    `<g transform="scale(${0.55 + 0.45 * Math.sin((t * Math.PI) / 2)})"><circle r="33" fill="#48ffdc" fill-opacity=".2" stroke="#40ffe4" stroke-width="3"/>
            <path d="M-29 -7Q-22 -29 3 -30M22 19L16 24" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>
            <ellipse rx="39" ry="9" transform="rotate(${t * 100 - 65 + random() * 10})" stroke="#c4ffff" fill="none"/></g>`,
            },
        ],
    }
}
export const tides: FxRigDefinition[] = [
    flight("orb", "#0075b2", "#65ffff"),
    flight("deep", "#082796", "#39aeff"),
    flight("surf", "#00898a", "#58ffdc"),
    halo("bubble"),
    halo("pearl"),
    {
        ...waterSplash,
        id: "neryssa-burst",
        layers: [
            ...waterSplash.layers,
            {
                id: "ice",
                draw: (t) =>
                    Array.from(
                        { length: 9 },
                        (_, i) =>
                            `<path transform="rotate(${i * 40 + t * 17}) translate(${5 + t * 45} 0) scale(${1 - t})" d="M0 0L12 -5L21 0L12 3Z" fill="#baffff" stroke="white"/>`,
                    ).join(""),
            },
        ],
    },
]
