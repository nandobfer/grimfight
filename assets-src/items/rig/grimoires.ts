import type { Material } from './materials.ts'

// The near edge of each leaf lifts away from the lower cover.
export function grimoire(cover: Material, trim: Material, fan: number) {
    const leaves = [0, 1, 2].map(i => `<path d="M-29 ${34-3*i}L${30+i*fan} ${42-i*6} 34 -25 -24 -32Z"
        fill="${['#edac5d','#ffe4a1','#fff9cb'][i]}" stroke="#542631" stroke-width="1.6"/>`).join('')
    const corner = `<path d="M0 16V0H17L12 5H7L5 12Z" fill="url(#${trim})" stroke="#241439" stroke-width="1.5"/>`
    return `<path d="M-36 -29L26 -36 37 -25 34 42 -31 37Q-39 34 -38 24Z" fill="url(#leather)" stroke="#10091b" stroke-width="4"/>
        ${leaves}
        <path d="M-36 -30Q-36 -36 -28 -36L24 -37 22 18 -28 25Q-35 25 -37 35Z" fill="url(#${cover})" stroke="#10091b" stroke-width="3"/>
        <path d="M-33 27V-30Q-31 -36 -23 -34V27Z" fill="url(#steel)"/>
        <path d="M-36 -24H-21V-16H-36ZM-36 12H-21V20H-36Z" fill="url(#${trim})" stroke="#191031" stroke-width="2"/>
        <g transform="translate(-20 -36)">${corner}</g><g transform="translate(24 -37) rotate(90)">${corner}</g>
        <g transform="translate(22 18) rotate(180)">${corner}</g>
        <path d="M36 8L16 5 10 -1 16 -10 20 -5 24 -13 28 -8 34 -13Z" fill="url(#${trim})" stroke="#120d28" stroke-width="3"/>
        <path d="M16 0L33 -4" stroke="#69ffb2" stroke-width="3"/>`
}
