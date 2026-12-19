import { halo } from '../rig/energy.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const ember = `<path d="M-37 14Q-42 -1 -25 -23L-22 -8C-4 -22 -18 -39 21 -45Q1 -29 18 -16L24 -31Q43 0 35 21L12 42 -14 40Z" fill="#ff4100" stroke="#41071c" stroke-width="4"/>
    <path d="M-32 7L-26 -9 -21 1C-5 -7 -13 -29 9 -39Q-3 -23 20 -7L26 -15 33 12 11 34 -14 33Z" fill="#ffab00"/>
    <path d="M-26 11Q-5 8 0 -21Q0 -8 12 6L24 1 8 17 9 35 -5 17Z" fill="#fffba0"/>`
const crust = `<path d="M-39 2L-14 15 -8 36 -29 30Z M-29 -4L-11 -13 -14 5Z M14 -8L29 -2 17 2Z M17 13L39 4 33 26 15 35Z M-6 23L4 19 10 43 -7 41Z" fill="url(#obsidian)" stroke="#350822" stroke-width="3"/>
    <path d="M-36 7L-17 18 -14 29Z M19 15L36 8 24 19Z M-5 25L3 21 6 35Z" fill="#f53317"/>
    <path d="M-12 9L-3 -2 13 2 5 15 -6 18Z" fill="url(#obsidian)" stroke="#ee3500" stroke-width="3"/>
    <path d="M-12 9L-3 -2 13 2 0 3Z" fill="#ff7b27"/>`

export const redbuff: ItemRig = {
    category: 'completed',
    parts: [
        { x: 50, y: 50, angle: -9, svg: ember + crust },
        { x: 40, y: 54, svg: halo('#ff8b00', 9, .25) + gleam(0, 0, 5) },
    ],
}
