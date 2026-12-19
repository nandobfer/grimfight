import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { SAULO_GAS_RADIUS as r } from "../../../src/game/creature/classes/SauloPoisonGas.ts"
import { SAULO_GAS_ATLAS_SPAN } from "../../../src/game/fx/SauloPoisonGasGeometry.ts"
import { poison } from "../parts/poison.ts"
import { gasDefs, vaporBank } from "../parts/poison-gas.ts"

const haze = vaporBank(r, 'haze', 7, .39, .55)
const body = vaporBank(r, 'billow', 6, .34, .46)
const folds = vaporBank(r, 'fringe', 9, .46, .33)
const eddies = vaporBank(r, 'curl', 7, .38, .24)
const fringe = vaporBank(r, 'fringe', 19, .73, .27)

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
        // A soft floor of vapor spans the active area even before the billows expand.
        id: 'diffuse',
        opacity: [[0, 1], [.78, 1], [1, .88]],
        draw: () => `<rect x="${-r-1}" y="${-r-1}" width="${2*r+2}" height="${2*r+2}" fill="url(#mist)"/>`,
    }, {
        id: 'vapor',
        opacity: [[0, .58], [.16, .72], [.78, .62], [.95, .27], [1, 0]],
        rotation: [[0, -17], [1, 19]],
        draw: (t, random, p) => `<g filter="url(#drift)">
            <g opacity=".51">${haze(t,random,p)}</g>
            <g transform="translate(${-r * .24 * Math.max(0, 1 - t / .3)} 0)" opacity=".46">${body(t,random,p)}</g>
            <g opacity=".52">${folds(t,random,p)}</g>
            <g opacity=".46">${eddies(t,random,p)}</g>
            <g opacity=".62">${fringe(t,random,p)}</g>
        </g>`,
    }],
}
