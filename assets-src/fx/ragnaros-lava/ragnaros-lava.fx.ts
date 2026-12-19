import { emit, type FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { glow, tau } from "../parts/fire.ts"
import { drop, lava, lavaDefs, shard } from "../parts/lava.ts"

export const ragnarosLava: FxRigDefinition = {
    id: "ragnaros-lava",
    seed: 131,
    width: 80,
    height: 72,
    resolution: 1,
    orientation: "radial",
    anchor: { x: 0.5, y: 0.75 },
    palette: lava,
    defs: lavaDefs,
    clip: {
        count: 24,
        fps: 20,
        loop: true,
        phases: [
            ["flow", 0],
            ["drip", 0.5],
        ],
    },
    layers: [
        { id: "heat", y: -3, sx: 30, sy: 9, opacity: 0.68, draw: glow },
        {
            id: "streams",
            draw: (t, r, p) =>
                Array.from({ length: 6 }, (_, i) => {
                    const phase = (t + r()) % 1,
                        side = i % 2 ? 1 : -1
                    const x = 8 + Math.floor(i / 2) * 5,
                        y = -19 - r() * 12
                    const bend = 3 * Math.sin(phase * tau),
                        length = 6 + phase * (-y - 6)
                    return `<g transform="scale(${side} 1) translate(${x} ${y})" opacity="${Math.sin(phase * Math.PI) ** 0.45}">
              <path fill="url(#melt)" d="M-3 0Q2 -3 3 2 C1 6 ${bend + 4} ${length - 3} ${bend} ${length} Q${bend - 4} ${length - 2} -3 0"/>
              <path fill="${p.gold}" d="M-1 1Q1 -1 1 2L${bend} ${length - 2}Z"/>
              ${shard(bend * 0.6, length * 0.62, 2.4, phase * 110)}
              <g transform="translate(${bend} ${length}) rotate(90) scale(1.8)">${drop(phase)}</g></g>`
                }).join(""),
        },
        {
            id: "embers",
            draw: (t, r) =>
                emit(
                    { count: 15, cycles: 2, spread: 1, life: 0.9 },
                    t,
                    r,
                    (age, a, b, i) =>
                        `<g transform="translate(${(i % 2 ? 1 : -1) * (9 + 14 * a + 5 * age)} ${-3 - age * (18 + b * 24)}) rotate(-80) scale(${1.55 * Math.sin(age * Math.PI)})">${drop(age)}</g>`,
                ),
        },
    ],
}
