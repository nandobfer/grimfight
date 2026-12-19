import { emit, type FxLayer, type FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { core, fire, glow, gradients, lick, tau } from "../parts/fire.ts"

// Sweep a hooked flame along the tangent, curling the tip back around the core.
function tongues(count: number, front: boolean): FxLayer["draw"] {
    return (t, random, p) => Array.from({ length: count }, (_, i) => {
        const phase = tau * (2 * t + random())
        const angle = (i + random() * 0.25) * 360 / count + 8 * Math.sin(phase)
        const length = (front ? 8 : 10) + random() * 2 + Math.cos(phase)
        const radius = (front ? 8 : 10) + Math.sin(phase)
        return `<g transform="rotate(${angle}) translate(${radius} 0) rotate(104) scale(${length} ${front ? 4 : 7})">
            ${lick(phase, front ? p.sun : p.red)}
            <g transform="scale(.88 .7)">${lick(phase + .4, front ? p.gold : p.orange)}</g>
            <g transform="scale(.6 .32)">${lick(phase + .7, front ? p.hot : p.sun)}</g>
        </g>`
    }).join("")
}

export const flamingOrb: FxRigDefinition = {
    id: "flaming-orb", seed: 127, width: 48, height: 48, resolution: 1,
    anchor: { x: 0.5, y: 0.5 }, orientation: "radial",
    palette: fire, defs: gradients,
    clip: { count: 24, fps: 30, loop: true, phases: [["preparation", 0]] },
    layers: [
        { id: "halo", sx: [[0, 21], [.5, 22, "smooth"], [1, 21, "smooth"]], draw: glow },
        { id: "outer", rotation: [[0, 0], [1, 360]], draw: tongues(6, false) },
        { id: "mantle", sx: 11, rotation: [[0, 60], [1, 420]], draw: core },
        { id: "nucleus", sx: [[0, 9], [.5, 10], [1, 9]], draw: core },
        { id: "inner", rotation: [[0, 30], [1, 390]], draw: tongues(4, true) },
        {
            id: "embers",
            draw: (t, r, p) => emit({ count: 13, life: .85, spread: 1, cycles: 2 }, t, r, (age, a, b) =>
                `<g transform="rotate(${360 * a + age * 100}) translate(${11 + age * (6 + b * 3)} 0)" opacity="${Math.sin(age * Math.PI)}">
                    <path fill="${age < .6 ? p.gold : p.orange}" d="M0 -3 Q2 1 0 1 Q-1 1 0 -3"/>
                </g>`),
        },
    ],
}
