import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { SAULO_GAS_RADIUS as r } from "../../../src/game/creature/classes/SauloPoisonGas.ts"
import { SAULO_GAS_ATLAS_SPAN } from "../../../src/game/fx/SauloPoisonGasGeometry.ts"
import { poison } from "../parts/poison.ts"
import { gasDefs, vaporBank } from "../parts/poison-gas.ts"

const haze = vaporBank(r, 'haze', 7, .39, .55)
const body = vaporBank(r, 'billow', 6, .34, .46)
const folds = vaporBank(r, 'fringe', 9, .46, .33)
const eddies = vaporBank(r, 'curl', 7, .38, .24)
const fringe = vaporBank(r, 'veil', 12, .72, .32)
const drifting = vaporBank(r, 'smoke', 12, .62, .45)

export const sauloPoisonGas: FxRigDefinition = {
    id: "saulo-poison-gas",
    seed: 134,
    width: SAULO_GAS_ATLAS_SPAN,
    height: SAULO_GAS_ATLAS_SPAN,
    resolution: 1,
    anchor: { x: 0.5, y: 0.5 },
    orientation: "radial",
    palette: poison,
    defs: gasDefs,
    clip: {
        count: 20, fps: 20, loop: false,
        phases: [["emission", 0], ["expansion", .08], ["hold", .28], ["dissipation", .78]],
    },
    layers: [{
        id: 'fragments',
        opacity: [[0, .2], [.55, .19], [.78, .18], [.95, .12], [1, 0]],
        draw: (t, random) => `<g filter="url(#drift)">${Array.from({length: 32}, (_, i) => {
            const phase = random() * 6 + t * 5
            const angle = i * 360 / 32 + 6 * Math.sin(phase)
            const offset = r * (.58 + random() * .22 + .05 * Math.cos(phase))
            return `<ellipse transform="rotate(${angle})" cx="${offset}" rx="${9 + Math.sin(phase)}" ry="${8 + 6 * random()}" fill="url(#smoke)"/>`
        }).join('')}</g>`,
    }, {
        id: 'vapor',
        sx: .93,
        opacity: [[0, .45], [.16, .52], [.78, .44], [.95, .22], [1, 0]],
        rotation: [[0, -17], [1, 19]],
        draw: (t, random, p) => `<g filter="url(#drift)">
            <g opacity=".38">${haze(t,random,p)}</g>
            <g transform="translate(${-r * .24 * Math.max(0, 1 - t / .3)} 0)" opacity=".46">${body(t,random,p)}</g>
            <g opacity=".52">${folds(t,random,p)}</g>
            <g opacity=".24">${eddies(t,random,p)}</g>
            <g opacity=".48">${drifting(t,random,p)}</g>
            <g opacity=".33">${fringe(t,random,p)}</g>
        </g>`,
    }],
}
