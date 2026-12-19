import { emit, type FxLayer, type FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"

export const violet = ["#844aff", "#e3d6ff"] as const
export const jade = ["#19cb91", "#acffda"] as const
export const tau = Math.PI * 2

export function celestial(id: string, seed: number, colors: readonly [string, string], layers: FxLayer[]): FxRigDefinition {
    return {
        id: `rokmora-${id}`,
        seed,
        width: 56,
        height: 36,
        resolution: 1,
        anchor: { x: 0.5, y: 0.5 },
        orientation: "radial",
        clip: { count: 12, fps: 12, loop: true, phases: [["shine", 0]] },
        palette: { edge: colors[0], light: colors[1] },
        defs: (
            p,
        ) => `<radialGradient id="halo"><stop stop-color="${p.light}"/><stop offset=".28" stop-color="${p.edge}" stop-opacity=".75"/><stop offset="1" stop-color="${p.edge}" stop-opacity="0"/></radialGradient>
            <linearGradient id="facet" x2=".3" y2="1"><stop stop-color="white"/><stop offset=".55" stop-color="${p.light}"/><stop offset="1" stop-color="${p.edge}"/></linearGradient>`,
        layers,
    }
}

export function star(x: number, y: number, r: number) {
    return `<g transform="translate(${x} ${y}) scale(${r / 5})">
        <circle r="9" fill="url(#halo)"/>
        <path fill="url(#facet)" d="M0 -6 1 -1 5 0 1 1 0 6 -1 1 -5 0 -1 -1Z"/>
        <path fill="white" d="M-2 -2 0 -1 2 -2 1 0 2 2 0 1 -2 2 -1 0Z"/></g>`
}

export function figure(
    name: string,
    seed: number,
    colors: readonly [string, string],
    path: string,
    points: number[][],
    ornament: FxLayer,
) {
    return celestial(name, seed, colors, [
        { id: "sky", draw: () => '<ellipse rx="23" ry="15" fill="url(#halo)" opacity=".44"/>' },
        {
            id: "tracery",
            draw: (_, __, p) => `<g fill="none" stroke-linecap="round" stroke-linejoin="round">
            <path d="${path}" stroke="#170f34" stroke-width="3.4" opacity=".83"/>
            <path d="${path}" stroke="${p.edge}" stroke-width="2.4"/>
            <path d="${path}" stroke="${p.light}" stroke-width="1.15"/></g>`,
        },
        ornament,
        { id: "nodes", draw: (t) => points.map(([x, y], i) => star(x, y, 1.65 + 0.6 * Math.cos(t * tau - i))).join("") },
        {
            id: "dust",
            draw: (t, r) =>
                emit({ count: 14, life: 0.75, spread: 1, cycles: 1 }, t, r, (age, a, b) =>
                    star((a - 0.5) * 44, (b - 0.5) * 16 - age * 5, 1.2 * Math.sin(Math.PI * age)),
                ),
        },
    ])
}
