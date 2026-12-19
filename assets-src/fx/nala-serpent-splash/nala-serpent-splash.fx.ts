import type { FxRigDefinition } from '../../../scripts/fx-rig/compose.ts'
import { poison, gradients, drop, filament, spray } from '../parts/poison.ts'

export const serpentSplash: FxRigDefinition = {
    id: 'nala-serpent-splash', seed: 133, width: 44, height: 46, resolution: 2,
    anchor: { x: .5, y: .5 }, orientation: 'right', palette: poison, defs: gradients,
    clip: { count: 13, fps: 50, loop: false, phases: [['bite', 0], ['scatter', .2], ['fade', .65]] },
    layers: [
        { id: 'fang', draw: filament(16, 3), rotation: 54, opacity: [[0, 1], [.55, 1], [1, 0]] },
        { id: 'fork', draw: filament(13, -3), rotation: 132, opacity: [[0, 1], [.4, 1], [1, 0]] },
        { id: 'venom', draw: drop(.8), rotation: 80, sx: [[0, 4], [.4, 0]] },
        { id: 'spray', draw: spray(7, 14, 8), rotation: -28 },
    ],
}
