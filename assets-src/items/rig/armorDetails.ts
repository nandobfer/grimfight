import { at } from './hands.ts'
import { claw } from './gauntlets.ts'
import { mechanicalPlate } from './firearms.ts'
import type { Material } from './materials.ts'

export function scaleMail(rows: number, columns: number, pitch: number, metal: Material) {
    const scale = mechanicalPlate('M-7 -3H7Q8 7 0 11Q-8 7 -7 -3Z',metal,[]) +
        '<path d="M-6 0L1 7 -4 6Z" fill="#dbffff"/><path d="M0 9L6 0V6Z" fill="#081023"/>'
    let mail = ''
    for (let row=rows-1; row>=0; row--) {
        const count = columns - row%2
        for (let i=0; i<count; i++) mail += at((i-(count-1)/2)*pitch,row*10,0,scale)
    }
    return mail
}

export function thorn(length: number, width: number, bend: number) {
    return `<g transform="scale(${width/15} 1)">${claw(length,bend)}<path d="M0 1 L${bend} -${length} 6 0Z" fill="#ffad64"/></g>`
}

export function leafPlate(w: number, length: number, bend: number) {
    return `<path d="M0 0Q-${w*2} -${length*.5} ${bend} -${length}Q${w*2} -${length*.4} 0 0Z" fill="#538511" stroke="#192009" stroke-width="4"/>
        <path d="M0 0Q-${w*2} -${length*.5} ${bend} -${length}L-2 -${length*.48}Z" fill="#b8ef35"/>
        <path d="M0 0L${w} -${length*.57} 1 -${length*.4}Z" fill="#123917"/>
        <path d="M0 0Q-4 -${length*.4} ${bend} -${length}" fill="none" stroke="url(#gold)" stroke-width="4"/>`
}

export function coldFlame(height: number) {
    return `<g transform="scale(${height/36})"><path d="M0 17 Q-15 10 -10 -4 L-5 1 Q3 -6 -2 -19 Q9 -13 6 -2 L11 -7 Q14 11 0 17Z" fill="#159bff"/>
        <path d="M0 15Q-9 9 0 -3L2 -10Q11 7 0 15Z" fill="#4affff"/><path d="M0 13L-3 6 3 0 4 8Z" fill="white"/></g>`
}
