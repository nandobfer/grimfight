import { emit, type FxLayer, type FxPalette, type FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"

export const corona = (p: FxPalette) =>
    `<radialGradient id="corona"><stop stop-color="white"/><stop offset=".32" stop-color="${p.rim}" stop-opacity=".94"/><stop offset="1" stop-color="${p.glow}" stop-opacity="0"/></radialGradient>`
export const halo = () => '<circle r="1" fill="url(#corona)"/>'

const flecks =
    (count: number): FxLayer["draw"] =>
    (t, random, p) =>
        emit(
            { count, life: 0.8, spread: 0.19 },
            t,
            random,
            (age, a, b) =>
                `<path transform="rotate(${(a - 0.5) * 145}) translate(${4 + age * (10 + 12 * b)}) scale(${1 - age * 0.75})" d="M-4 0 0 -1.1 2 0 0 1Z" fill="${b > 0.4 ? "white" : p.rim}" opacity="${1 - age}"/>`,
        )

export function flash(id: string, palette: FxPalette, silver: boolean): FxRigDefinition {
    const size = silver ? 15 : 10
    return {
        id,
        palette,
        seed: 122,
        width: 64,
        height: 56,
        resolution: 2,
        anchor: { x: 0.375, y: 0.5 },
        orientation: "right",
        defs: corona,
        clip: {
            fps: 50,
            count: 7,
            loop: false,
            phases: [
                ["snap", 0],
                ["scatter", 0.3],
                ["fade", 0.65],
            ],
        },
        layers: [
            {
                id: "glow",
                draw: halo,
                sx: [
                    [0, size],
                    [0.22, size * 1.35],
                    [1, size],
                ],
                opacity: [
                    [0, 1],
                    [0.2, 0.95],
                    [0.9, 0],
                ],
            },
            {
                id: "string",
                draw: (t, _, p) =>
                    [-1, 1]
                        .map(
                            (side) => `<g transform="scale(1 ${side})" fill="${p.rim}">
                ${
                    silver
                        ? `<path d="M-6 2Q${10 + t * 15} 4 -3 ${10 + t * 9}Q${4 + t * 15} 5 -6 2Z"/><path d="M-4 4L7 6 -5 8 2 6Z"/>`
                        : `<path d="M0 2 Q8 5 17 3 Q9 7 0 2Z"/>`
                }</g>`,
                        )
                        .join(""),
                x: [
                    [0, 0],
                    [1, 11],
                ],
                opacity: [
                    [0, 1],
                    [0.35, 1],
                    [1, 0],
                ],
            },
            {
                id: "snap",
                draw: (_, __, p) =>
                    `<path fill="white" stroke="${p.rim}" stroke-linejoin="round" d="${
                        silver
                            ? "M-10 0 -3 -2 -6 -7 -1 -4 0 -13 2 -3 10 -6 6 -2 24 0 5 2 10 6 2 3 0 13 -2 3 -7 7 -4 2Z"
                            : "M-6 0 -2 -1 -4 -6 2 -2 8 -3 5 -1 16 0 3 1 -1 5 -2 1Z"
                    }"/>`,
                sx: [
                    [0, 0.8],
                    [0.15, 1],
                    [1, 1.3],
                ],
                sy: [
                    [0, 1],
                    [0.8, 0.1],
                ],
                opacity: [
                    [0, 1],
                    [0.28, 1],
                    [0.8, 0],
                ],
            },
            { id: "chips", draw: flecks(silver ? 15 : 8) },
        ],
    }
}
