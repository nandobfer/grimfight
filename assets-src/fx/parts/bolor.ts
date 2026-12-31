import type { FxLayer, FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"

function clip(name: string, width: number, height: number, draw: FxLayer["draw"], loop = false): FxRigDefinition {
    return {
        id: `bolor-${name}`,
        width,
        height,
        anchor: { x: 0.5, y: 0.5 },
        resolution: 2,
        seed: 263,
        orientation: name === "return" ? "right" : "radial",
        palette: { lime: "#dfff64", violet: "#944bab", moss: "#79bf40" },
        defs: () =>
            `<radialGradient id="mist"><stop stop-color="#deff79"/><stop offset="1" stop-color="#85f358" stop-opacity="0"/></radialGradient>`,
        clip: {
            fps: loop ? 16 : 30,
            count: 16,
            loop,
            phases: [
                [name, 0],
                ["release", 0.5],
            ],
        },
        layers: [
            {
                id: name,
                draw,
                opacity: loop
                    ? 1
                    : [
                          [0, 1],
                          [0.45, 0.95],
                          [1, 0, "smooth"],
                      ],
            },
        ],
    }
}
export const bolorEffects = [
    clip(
        "cap",
        20,
        20,
        (t, random, p) => `<g transform="scale(${0.94 + 0.1 * Math.sin(t * 2 * Math.PI)})" stroke="#241730" stroke-width="1.3">
        <path fill="#f4d9a1" d="M-3 7Q0 3 -2 -1H2L3 7Z"/>
        <ellipse rx="7" ry="2.5" fill="${p.lime}"/>
        <path d="M-7 0Q-1 -14 7 0Q0 -2 -7 0Z" fill="${p.violet}"/>
        <path transform="translate(${random() - 0.5} 0)" d="M-4 -2l2 -2M1 -4l2 1" stroke="${p.lime}" stroke-width="2"/></g>`,
        true,
    ),
    clip(
        "burst",
        72,
        72,
        (t, r, p) =>
            `<circle r="${14 + t * 18}" fill="url(#mist)"/>` +
            Array.from(
                { length: 20 },
                (_, i) => `<g transform="rotate(${i * 18}) translate(${(4 + 24 * Math.sqrt(t)) * (0.46 + r() * 0.54)})">
            <circle r="${3 + 4 * r()}" fill="${i % 2 ? p.violet : p.moss}" opacity=".6"/>
            <ellipse cx="4" rx="${3 - 2 * t}" ry="1" fill="${p.lime}"/></g>`,
            ).join(""),
    ),
    clip("return", 80, 26, (t, random, p) =>
        [-1, 1, 0]
            .map((i) => {
                const x = 70 * t - 35,
                    y = i * Math.sin(t * Math.PI) * (7 + 2 * random())
                return `<path d="M-35 0Q${x - 12} ${-y} ${x} ${y}" fill="none" stroke="${i ? p.moss : p.lime}" stroke-width="1.5"/>
        <ellipse cx="${x}" cy="${y}" rx="3" ry="1.6" fill="${p.lime}"/>`
            })
            .join(""),
    ),
    clip(
        "pulse",
        56,
        56,
        (t, random, p) =>
            `<circle r="${19 - 9 * t + 8 * Math.sin(Math.PI * t)}" fill="url(#mist)"/><circle r="${6 + 19 * t}" fill="none" stroke="${p.lime}" stroke-width="${3 - 2 * t}"/>` +
            Array.from(
                { length: 9 },
                (_, i) => `<path transform="rotate(${i * 40 + 6 * (random() - 0.5)}) translate(${17 - 14 * t})" d="M0 0L5 -2L8 0L5 2Z" fill="${p.lime}"/>`,
            ).join(""),
    ),
]
