import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { ice, gradients } from "../parts/ice.ts"
import { frostFront, fallingChips } from "../parts/freezing-nova.ts"
import { NOVA_FRONT_RATIO } from "../../../src/game/fx/NovaGeometry.ts"

const width = 320
const radius = width * NOVA_FRONT_RATIO
export const freezingNova: FxRigDefinition = {
    id: "freezing-nova",
    seed: 120,
    width,
    height: width,
    resolution: 1,
    anchor: { x: 0.5, y: 0.5 },
    orientation: "radial",
    palette: ice,
    clip: {
        count: 10,
        fps: 24,
        loop: false,
        phases: [
            ["formation", 0],
            ["crest", 0.3],
            ["fracture", 0.7],
        ],
    },
    defs: (p) =>
        gradients(p) +
        `<radialGradient id="rime">
        <stop offset=".56" stop-color="${p.blue}" stop-opacity="0"/>
        <stop offset=".87" stop-color="${p.blue}" stop-opacity=".25"/>
        <stop offset="1" stop-color="${p.frost}" stop-opacity=".86"/></radialGradient>`,
    layers: [...frostFront(radius, 72), fallingChips(radius, 220)],
}
