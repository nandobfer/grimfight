import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { frost, helix } from "../parts/reno-frost.ts"
import { crystal, glint, mist } from "../parts/ice.ts"

export const lance: FxRigDefinition = {
    ...frost,
    id: "reno-frost-lance",
    width: 76,
    height: 36,
    anchor: { x: 0.75, y: 0.5 },
    orientation: "right",
    clip: { count: 12, fps: 36, loop: true, phases: [["flight", 0]] },
    layers: [
        { id: "mist", x: -19, sx: 34, sy: 16, draw: mist },
        { id: "currents", draw: helix },
        {
            id: "wings",
            draw: (_, r, p) =>
                [1, -1]
                    .map(
                        (side) => `<g transform="scale(1 ${side})">
            <path fill="${p.deep}" stroke="${p.frost}" d="M12 0L-12 -13L-8 -7L-21 -10L-9 -2Z"/>
            ${crystal(p, 5, -1, 6, 20, -55)}${crystal(p, -1, -3, 4, 20, -72)}
            <path fill="white" d="M12 0L-11 -12L-5 -7Z"/></g>`,
                    )
                    .join(""),
        },
        { id: "spear", draw: (_, r, p) => crystal(p, -16, 0, 12, 31, 90) },
        {
            id: "core",
            draw: (t) =>
                `<path fill="white" d="M15 0L-10 -2L-39 0L-10 2Z"/>${glint(-5, 0, 8 + 3 * Math.cos(t * 2 * Math.PI))}${glint(-15 + 24 * t, -2, 4 * Math.sin(t * Math.PI))}`,
        },
    ],
}
