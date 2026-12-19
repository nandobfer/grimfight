import type { FxRigDefinition, FxCurve } from "../../../scripts/fx-rig/compose.ts"
import { defs, embers, palette, runes, shard } from "../parts/necromancy.ts"

const fade: FxCurve = [
    [0, 0.75],
    [0.29, 1],
    [0.64, 1],
    [0.97, 0, "smooth"],
]
const floor = {
    sx: [
        [0, 0.6],
        [0.34, 1, "out"],
        [0.6, 1],
        [1, 1.05],
    ],
    sy: [
        [0, 0.28],
        [0.34, 0.48, "out"],
        [1, 0.5],
    ],
    opacity: fade,
} satisfies Record<string, FxCurve>

// Rotate inside the projection so the ellipse always lies flat on the floor.
function ring(radius: number, count: number, speed: number) {
    const segment = (2 * Math.PI * radius) / count
    return (t: number) => {
        const length = segment * Math.min(0.93, 0.26 + 2 * t, 3 * (1 - t))
        return `<g transform="rotate(${speed * t})" fill="none" stroke-dasharray="${length} ${segment - length}">
            <circle r="${radius}" stroke="${palette.arc}" stroke-width="10"/>
            <circle r="${radius}" stroke="${palette.edge}" stroke-width="3.5"/></g>`
    }
}

export const magicCircle: FxRigDefinition = {
    id: "magic-circle",
    seed: 1181,
    width: 192,
    height: 192,
    resolution: 1,
    anchor: { x: 0.5, y: 0.5 },
    orientation: "radial",
    palette,
    defs,
    clip: {
        count: 17,
        fps: 15,
        loop: false,
        phases: [
            ["open", 0],
            ["inscribe", 3 / 17],
            ["pulse", 7 / 17],
            ["settle", 11 / 17],
            ["fade", 14 / 17],
        ],
    },
    layers: [
        { id: "ground", ...floor, draw: () => `<circle r="64" stroke="${palette.void}" stroke-width="33" opacity=".7" fill="none"/>` },
        {
            id: "halo",
            ...floor,
            opacity: [
                [0, 0.3],
                [0.44, 1],
                [0.75, 0.5],
                [0.95, 0],
            ],
            draw: () => '<circle r="90" fill="url(#aura)"/>',
        },
        { id: "outer", ...floor, draw: ring(79, 8, 68) },
        { id: "inner", ...floor, draw: ring(49, 6, -117) },
        { id: "glyphs", ...floor, draw: (t, r, p) => `<g transform="rotate(${t * 38})">${runes(t, r, p)}</g>` },
        {
            id: "points",
            ...floor,
            draw: () =>
                [0, 90, 180, 270]
                    .map(
                        (angle) => `<g transform="rotate(${angle})">
            <path fill="${palette.arc}" d="M0 -90L10 -79 0 -68 -10 -79Z"/>${shard(0, -78, 0, 9, palette.edge)}</g>`,
                    )
                    .join(""),
        },
        { id: "spirits", draw: embers(true) },
    ],
}
