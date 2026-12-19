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
    defs: p => `${gasDefs(p)}
        <filter id="edgeDrift">
            <feTurbulence type="fractalNoise" baseFrequency=".085" numOctaves="3" seed="134" result="noise"/>
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="6" xChannelSelector="R" yChannelSelector="G"/>
            <feGaussianBlur stdDeviation="1"/>
        </filter>`,
    clip: {
        count: 20, fps: 20, loop: false,
        phases: [["emission", 0], ["expansion", .08], ["hold", .28], ["dissipation", .78]],
    },
    layers: [{
        id: 'fragments',
        opacity: [[0, .22], [.55, .2], [.78, .19], [.95, .13], [1, 0]],
        draw: (t, random) => `<g filter="url(#edgeDrift)">${Array.from({length: 36}, (_, i) => {
            const phase = random() * 6 + t * 5
            const angle = i * 10 + 3 * Math.sin(phase)
            // Let neighboring wisps reach the edge at different times, with gaps between their tips.
            const offset = r * (.73 + random() * .105 + .025 * Math.cos(phase))
            const density = .74 - .26 * Math.sin(t * 2 + angle * Math.PI / 90)
            return `<ellipse transform="rotate(${angle})" cx="${offset}" rx="${10 + Math.sin(phase)}" ry="${10 + 5 * random()}" opacity="${density}" fill="url(#veil)"/>`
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
