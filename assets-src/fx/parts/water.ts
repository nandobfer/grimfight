import { emit, type FxRigDefinition, type FxLayer } from "../../../scripts/fx-rig/compose.ts"
import { tau } from "./fire.ts"

export const water = { deep: "#1135ad", surf: "#27eaff", foam: "#eaffff" }
export const liquid: FxRigDefinition["defs"] = (
    p,
) => `<radialGradient id="sea" cx="33%" cy="25%" r="78%"><stop stop-color="${p.surf}"/><stop offset=".48" stop-color="#188fff"/><stop offset=".78" stop-color="${p.deep}"/><stop offset="1" stop-color="${p.surf}"/></radialGradient>
<linearGradient id="stream"><stop stop-color="#2477ff" stop-opacity=".1"/><stop offset=".68" stop-color="${p.surf}"/><stop offset="1" stop-color="white"/></linearGradient>`

export const drops =
    (burst: boolean): FxLayer["draw"] =>
    (t, r, p) =>
        emit(
            {
                count: burst ? 36 : 12,
                life: 0.78,
                spread: burst ? 0.22 : 1,
                cycles: burst ? 0 : 2,
            },
            t,
            r,
            (age, a, b, i) => {
                const x = burst ? (12 + 45 * age) * (0.55 + 0.45 * a) : -6 - age * 22
                const y = burst ? 0 : (b - 0.5) * (10 + age * 13)
                return `<g transform="translate(0 ${burst ? 8 * age * age : 0}) rotate(${burst ? (i + a) * 10 : 0}) translate(${x} ${y}) scale(${Math.sin(age * Math.PI) ** 0.5 * (burst ? 1.7 : 1)})"><ellipse rx="${1 + 2 * b}" ry="1.2" fill="${p.surf}"/><circle cx=".5" cy="-.4" r=".7" fill="white"/></g>`
            },
        )

export function waterFlight(large: boolean): FxRigDefinition {
    return {
        id: large ? "rodolfo-water-orb-large" : "rodolfo-water-orb",
        seed: 146,
        width: 52,
        height: 36,
        resolution: 2,
        orientation: "right",
        anchor: { x: 34 / 52, y: 0.5 },
        palette: water,
        defs: liquid,
        clip: { count: 16, fps: 32, loop: true, phases: [["flight", 0]] },
        layers: [
            {
                id: "wake",
                draw: (t) =>
                    Array.from({ length: large ? 5 : 2 }, (_, i) => {
                        const wave = Math.sin(t * tau * 2 + i * 4) * 5
                        return `<path fill="url(#stream)" d="M0 ${i - 5} Q-10 ${wave - 6} ${large ? -28 : -18} ${wave} Q-16 ${-wave} 0 6Z"/>`
                    }).join(""),
            },
            { id: "spray", draw: drops(false) },
            {
                id: "meniscus",
                draw: (
                    t,
                    _,
                    p,
                ) => `<ellipse rx="9.6" ry="${9 + 0.6 * Math.sin(t * tau)}" fill="url(#sea)" stroke="${p.foam}" stroke-width=".8"/>
 <path fill="${p.surf}" d="M-8 2Q-2 ${7 * Math.cos(t * tau)} 8 0Q2 13 -8 2"/><path fill="white" d="M-7 -3Q-4 -10 3 -7Q-2 -7 -4 -3Z"/><circle cx="4" cy="-4" r="1.3" fill="white"/>`,
            },
            ...(large
                ? [
                      {
                          id: "breakers",
                          draw: (t: number) =>
                              [0, 120, 240]
                                  .map(
                                      (a) =>
                                          `<g transform="rotate(${a + 360 * t})"><path fill="#39dfff" stroke="white" stroke-width=".8" d="M-14 1Q-12 -14 2 -11L0 -14Q9 -13 10 -5Q-3 -15 -14 1Z"/><circle cy="-14" cx="-4" r="1.2" fill="white"/></g>`,
                                  )
                                  .join(""),
                      },
                      {
                          id: "helix",
                          draw: (t: number) =>
                              [1, -1]
                                  .map(
                                      (sign) =>
                                          `<path fill="url(#stream)" d="M-26 0 Q-12 ${sign * 17} 9 ${sign * Math.sin(t * tau) * 5} Q-14 ${sign * 10} -26 0"/>`,
                                  )
                                  .join(""),
                      },
                  ]
                : []),
        ],
    }
}
