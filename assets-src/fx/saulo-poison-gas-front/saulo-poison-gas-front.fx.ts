import type { FxRigDefinition } from '../../../scripts/fx-rig/compose.ts'
import { poison } from '../parts/poison.ts'
import { gasDefs, risingVapor, rollingBank } from '../parts/poison-gas.ts'

export const sauloPoisonGasFront: FxRigDefinition = {
    id: 'saulo-poison-gas-front', seed: 341,
    width: 64, height: 64, resolution: 1,
    anchor: { x: .5, y: .75 }, orientation: 'radial', palette: poison, defs: gasDefs,
    clip: {
        count: 20, fps: 20, loop: false,
        phases: [['emission', 0], ['expansion', .08], ['hold', .28], ['dissipation', .78]],
    },
    layers: [{
        id: 'lowerBank', opacity: [[0, .52], [.18, .61], [.78, .55], [.95, .08], [1, 0]],
        draw: rollingBank('smoke', 10, 16, 1, 10),
    }, {
        id: 'rollingVapor', opacity: [[0, .38], [.2, .48], [.78, .42], [.95, .1], [1, 0]],
        draw: rollingBank('veil', 8, 15, -14, 11),
    }, {
        id: 'risingVapor', sx: .78, sy: .85, opacity: [[0, .36], [.18, .44], [.78, .35], [.95, .15], [1, 0]],
        draw: (t, random, palette) => `<g filter="url(#drift)">${risingVapor(t, random, palette)}</g>`,
    }, {
        id: 'frontEddies', opacity: [[0, .13], [.38, .23], [.78, .16], [1, 0]],
        draw: rollingBank('billow', 6, 13, -4, 7),
    }, {
        id: 'residualVapor', opacity: [[0, 0], [.72, .025], [.9, .15], [1, 0]],
        draw: rollingBank('fringe', 5, 12, -13, 8),
    }],
}
