import { emit, type FxLayer } from "../../../scripts/fx-rig/compose.ts"
import { crystal, glint } from "./ice.ts"

/** The outer lip stays registered while separate plates grow and break behind it. */
export function frostFront(radius: number, plates: number): FxLayer[] {
    return [
        {
            id: "wake",
            opacity: [
                [0, 0.62],
                [0.32, 1],
                [0.68, 0.95],
                [0.9, 0.14, "smooth"],
            ],
            draw: () => `<circle r="${radius}" fill="url(#rime)"/>`,
        },
        {
            id: "facets",
            opacity: [
                [0, 0.85],
                [0.25, 1],
                [0.7, 1],
                [0.9, 0.38],
            ],
            draw: (t, random, p) =>
                Array.from({ length: plates }, (_, i) => {
                    const arc = (2 * Math.PI * radius) / plates
                    const pulse = Math.sin(Math.PI * (t + random())) ** 2
                    const depth = 5 + pulse * 11 + random() * 7
                    const height = depth + random() * 6
                    return `<g transform="rotate(${(i * 360) / plates}) translate(0 ${-radius})">
                    <path fill="${p.blue}" opacity=".54" d="M-1 0L${arc + 1} 1 ${arc * 0.58} ${depth}Z"/>
                    <path fill="${p.frost}" opacity=".82" d="M0 0L${arc} 1 ${arc * 0.58} ${depth} ${arc * 0.4} 5Z"/>
                    ${crystal(p, arc * 0.6, depth, arc * 0.66, height, random() * 24 - 12)}
                    ${i % 3 === 0 ? glint(0, 2, 1 + 6 * pulse) : ""}</g>`
                }).join(""),
        },
        { id: "lip", draw: (_, __, p) => `<circle r="${radius}" fill="none" stroke="${p.light}" stroke-width="2.4"/>` },
    ]
}

export function fallingChips(radius: number, count: number): FxLayer {
    return {
        id: "chips",
        draw: (t, random, p) =>
            emit({ count, spread: 0.85, life: 0.38 }, t, random, (age, a, b) => {
                const size = (1 - age) * (4 + 9 * b)
                const trail = radius * (1 - age * (0.16 + 0.29 * b))
                return `<g transform="rotate(${360 * a})" opacity="${1 - age}">${crystal(p, 0, -trail + size, size * 0.55, size, age * 120)}${glint(3, -trail, size * 0.34)}</g>`
            }),
    }
}
