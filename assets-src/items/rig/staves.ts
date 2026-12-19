import { handle } from './handles.ts'
import type { Material } from './materials.ts'

// Socket at (0,0); the grip ends at (0,length). Width is the shaft diameter.
export function shaft(length: number, width: number, metal: Material, flare: number) {
    const r = width / 2
    const grip = length - 25
    return `<g transform="translate(0 ${grip}) scale(.76)">${handle(metal)}</g>
        <path d="M${-r} 0H${r}L4 ${grip+3}H-4Z" fill="url(#${metal})" stroke="#0b071c" stroke-width="2.8"/>
        <path d="M${-r+1} 0L-2 ${grip}L1 0Z" fill="#dcfaff"/>
        <path d="M${-flare} -5H${flare}L6 9 0 14 -6 9Z" fill="url(#${metal})" stroke="#10081c" stroke-width="2"/>
        <path d="M-6 7L0 11 6 7M-6 ${grip}H6" fill="none" stroke="#ffefcb" stroke-width="2.5"/>`
}
