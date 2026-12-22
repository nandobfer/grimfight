import { sanctuary } from '../shared/sanctuary.ts'
import { repeat, svg } from '../shared/art.ts'

const tusks = `<path d="M-14 -14Q-6 -13 -3 9L-9 2Z M14 -14Q6 -13 3 9L9 2Z" fill="#f1d6a0" stroke="#462722"/>
<path d="M-12 -14L0 -20L12 -14L0 -6Z" fill="#905334" stroke="#ffb447"/>
<path d="M-4 -14L0 -18L4 -14L0 -9Z" fill="#ff6821"/>`

export async function lairDungeon(base: Record<string, Buffer>) {
const pieces=await sanctuary(base, false, {
    light: '#ffbd59', mid: '#855132', shadow: '#25171c', motif: tusks,
    doorLeaf: width => Array.from({length: width / 32}, (_, i) => `
        <g transform="translate(${i*32+16} 34)">
          <path d="M-16 -28L-5 -32L16 -28V27L6 30L-16 27Z" fill="#483436" stroke="#180f1b"/>
          <path d="M-14 -24L-2 -27L12 -22L-6 -6L-13 16Z" fill="#71504a"/>
          <path d="M-16 -23H16M-16 17H16" stroke="#b77534" stroke-width="5"/>
          ${tusks}<circle cy="17" r="3" fill="#ffd378"/>
        </g>`).join(''),
})
pieces.hoard=svg(64,64,`<path d="M1 43L14 28L29 18L43 24L63 46L47 52L16 52Z" fill="#492216"/>
    ${repeat(73,i=>{
        const x=5+i*37%54,y=20+Math.abs(32-x)*.65+i*19%15
        return `<ellipse cx="${x}" cy="${y}" rx="4" ry="2.2" fill="url(#gold)" stroke="#592410"/><path d="M${x-3} ${y}q3 -3 6 0" stroke="${i%3?'#ffbf41':'#ffed90'}" fill="none"/>`
    })}
    <path d="M17 31L22 27L29 29L24 37Z" fill="#0bb994" stroke="#90ffdd"/><path d="M40 38L46 35L51 39L44 44Z" fill="#c31d46" stroke="#ff9c64"/>`)
pieces.claws=svg(64,64,`<g opacity=".53">${repeat(3,i=>`<path transform="translate(${i*7} ${i*3})" d="M9 49L22 21L40 7L25 23Z" fill="#140e18" stroke="#ad6842" stroke-width=".65"/>`)}</g>`)
return pieces
}
