import type { FxRigDefinition, FxCurve } from '../../../scripts/fx-rig/compose.ts'
import { arcs, gradients, membrane, motes, reflections, shield } from '../parts/shield.ts'

const surface: FxCurve = [[0,.66],[.36,1,'out'],[.44,1.035],[.58,1],[1,1.02]]
const fade: FxCurve = [[0,.12],[.36,1],[.66,.84],[.97,0,'smooth']]

export const magicShield: FxRigDefinition = {
    id: 'magic-shield', seed: 116,
    width: 192, height: 192, resolution: 1,
    orientation: 'radial', anchor: { x: .5, y: .5 },
    palette: shield, defs: gradients,
    clip: {
        count: 18, fps: 30, loop: false,
        phases: [['manifest',0],['form',.15],['pulse',.35],['hold',.5],['dissolve',.7]],
    },
    layers: [
        { id: 'halo', sx: surface, opacity: fade, draw: () => '<circle r="89" fill="url(#aura)"/>' },
        { id: 'shell', sx: surface, opacity: fade, draw: membrane },
        { id: 'glints', sx: surface, opacity: fade, rotation: [[0,-40],[.54,8,'out'],[1,30]], draw: reflections },
        { id: 'seal', sx: surface, opacity: [[0,.9],[.42,1],[.65,.6],[.98,0]], rotation: [[0,0],[.42,72,'out'],[1,120]], draw: arcs(74,4,4) },
        { id: 'wave', sx: [[0,.51],[.42,1],[.7,1.1]], rotation: [[0,155],[.7,0]], opacity: [[0,0],[.26,.1],[.42,1],[.61,0]], draw: arcs(78,3,5) },
        { id: 'sparks', draw: motes },
    ],
}
