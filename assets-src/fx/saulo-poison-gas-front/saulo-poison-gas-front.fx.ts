import type { FxRigDefinition } from '../../../scripts/fx-rig/compose.ts'
import { poison } from '../parts/poison.ts'
import { gasDefs, risingVapor } from '../parts/poison-gas.ts'

export const sauloPoisonGasFront: FxRigDefinition = {
    id: 'saulo-poison-gas-front', seed: 341,
    width: 64, height: 64, resolution: 1,
    anchor: { x: .5, y: .75 }, orientation: 'radial', palette: poison, defs: gasDefs,
    clip: {
        count: 20, fps: 20, loop: false,
        phases: [['emission', 0], ['expansion', .08], ['hold', .28], ['dissipation', .78]],
    },
    layers: [{
        id: 'ascending', sx: .81, sy: .87, opacity: [[0, .55], [.18, .75], [.78, .7], [.95, .23], [1, 0]],
        draw: (t, random, palette) => `<g filter="url(#drift)">${risingVapor(t, random, palette)}</g>`,
    }],
}
