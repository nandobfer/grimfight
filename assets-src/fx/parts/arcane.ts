import type { FxLayer, FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"

export const turn = Math.PI * 2
export function arcane(id: string, size: number, seed: number, color: string): FxRigDefinition {
    return {
        id: `dranho-${id}`,
        seed,
        width: size,
        height: size,
        resolution: 2,
        anchor: { x: 0.5, y: 0.5 },
        orientation: "radial",
        clip: { fps: 20, count: 16, loop: true, phases: [["flow", 0]] },
        palette: { color },
        defs: ({
            color,
        }) => `<radialGradient id="bloom"><stop stop-color="#fff"/><stop offset=".32" stop-color="${color}" stop-opacity=".78"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>
            <linearGradient id="stream"><stop stop-color="${color}" stop-opacity="0"/><stop offset=".68" stop-color="${color}"/><stop offset="1" stop-color="#fff"/></linearGradient>`,
        layers: [],
    }
}

export function bloom(rx: number, ry = rx): FxLayer {
    return {
        id: "bloom",
        opacity: [
            [0, 0.62],
            [0.5, 1, "smooth"],
            [1, 0.62, "smooth"],
        ],
        draw: () => `<ellipse rx="${rx}" ry="${ry}" fill="url(#bloom)"/>`,
    }
}

/** Stable per-layer seeds; each spark fades out before wrapping to its origin. */
export function dust(count: number, span: number, tail = false): FxLayer {
    return {
        id: "dust",
        draw: (t, random) => {
            let svg = ""
            for (let i = 0; i < count; i++) {
                const u = (random() + t) % 1
                const angle = tail ? (random() - 0.5) * 22 : random() * 360
                const radius = (tail ? -1 : 1) * span * (0.2 + 0.8 * u)
                svg += `<path transform="rotate(${angle}) translate(${radius} 0)" opacity="${Math.sin(Math.PI * u)}" fill="#ebfaff" d="M-1.4 0 0 -.55 1 0 0 .55Z"/>`
            }
            return svg
        },
    }
}
