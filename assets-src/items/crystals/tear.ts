import { facet } from '../rig/crystals.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const drop = facet('M0 -46C-3 -29 -32 -5 -32 12A32 32 0 0 0 32 12C32 -8 10 -22 0 -46Z',
    'M0 -43Q-3 -30 -24 -6Q-38 13 -22 29Q-28 9 -13 -5Z',
    'M0 -34L-13 -5 -20 19 -3 38 20 29 28 10 11 -4Z', 'frost', '#1031ae')

export const tear: ItemRig = {
    category: 'component',
    parts: [
        { x: 51, y: 49, angle: 22, svg: drop + `
            <path fill="#071259" d="M-13 -5L11 -4 20 29 0 22Z M0 -34L26 4 11 -4Z"/>
            <path fill="#087bff" d="M-13 -5L0 22 -20 19Z M11 -4L28 10 20 29Z"/>
            <path fill="#23ffff" d="M-20 19L0 22 24 14 10 33 -3 38Z"/>
            <path fill="#efffff" d="M-20 19L-3 38 10 33 -6 32Z M-13 -5L0 -34 -6 -7Z"/>` },
        { svg: gleam(30, 39, 10) },
    ],
}
