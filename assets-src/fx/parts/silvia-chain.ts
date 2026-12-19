import { emit, type FxLayer, type FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"

export function chain(part: string, width: number, height: number, count: number, layers: FxLayer[]): FxRigDefinition {
    return {
        id: `silvia-chain-${part}`,
        seed: 142,
        width,
        height,
        resolution: 2,
        anchor: { x: 0.5, y: 0.5 },
        orientation: part === "contact" ? "radial" : "right",
        clip:
            part === "link"
                ? {
                      count,
                      fps: 30,
                      loop: true,
                      phases: [
                          ["front", 0],
                          ["edge", 0.5],
                      ],
                  }
                : {
                      count,
                      fps: 30,
                      loop: false,
                      phases: [
                          [part, 0],
                          [part === "hook" ? "locked" : "fade", 0.5],
                      ],
                  },
        palette: { ink: "#1e0e39", silver: "#efeaff", hot: "#ffbaff", magic: "#a347ff" },
        defs: (p) => `<linearGradient id="steel" x2="0" y2="1">
            <stop stop-color="${p.silver}"/><stop offset=".32" stop-color="#bb95fa"/>
            <stop offset=".52" stop-color="#503485"/><stop offset=".82" stop-color="#8550df"/>
            <stop offset="1" stop-color="${p.hot}"/></linearGradient>
            <radialGradient id="aura"><stop stop-color="white"/><stop offset=".32" stop-color="${p.hot}"/>
            <stop offset=".58" stop-color="${p.magic}" stop-opacity=".8"/><stop offset="1" stop-color="#6300ff" stop-opacity="0"/></radialGradient>`,
        layers,
    }
}

export const halo = (radius: number): FxLayer => ({
    id: "halo",
    draw: (t) => `<circle r="${radius * (0.86 + 0.14 * Math.sin(2 * Math.PI * t))}" fill="url(#aura)"/>`,
})

export const shards = (radius: number, spread: number): FxLayer => ({
    id: "shards",
    draw: (t, r, p) =>
        emit(
            { count: 15, life: 0.85, spread: 0.15 },
            t,
            r,
            (age, a, b, i) =>
                `<path transform="rotate(${spread * (a - 0.5)}) translate(${(radius - 5) * (0.3 + 0.7 * age) * (0.55 + 0.45 * b)} 0) scale(${1 - age * 0.8})"
        d="M-4 0L0 -1.1 3 0 0 .9Z" fill="${i % 2 ? p.hot : p.silver}" opacity="${1 - age}"/>`,
        ),
})
