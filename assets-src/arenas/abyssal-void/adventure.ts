import { sanctuary } from '../shared/sanctuary.ts'

export const voidDungeon = (base: Record<string, Buffer>) => sanctuary(base, false, {
    light: '#74f9ff', mid: '#493378', shadow: '#100d2a',
    doorLeaf: (width, phase) => Array.from({length:width/16}, (_,i) => {
        const sign = i % 2 ? 1 : -1
        return `<g transform="translate(${16*i+8} ${32+sign*(2+phase*2)}) rotate(${sign*phase})">
            <path d="M-7 -18L1 -23L7 -16V14L-2 23L-7 17Z" fill="#241341" stroke="#9e80ff"/>
            <path d="M-6 -17L1 -22L-2 -5L6 12L-2 19L-4 2Z" fill="#693dab"/>
            <path d="M0 -10L4 0L0 9L-4 0Z" fill="#55fafa" stroke="#201343"/>
            <path d="M-4 -25L0 -30L4 -26L0 -24ZM-3 26L2 24L0 30Z" fill="#bf98ff"/>
        </g>`
    }).join(''),
    motif: `<path d="M-13 -12L-4 -24L-8 -4L-2 12L-12 6ZM4 -17L13 -7L10 12L0 24L6 3Z" fill="#8b55cc" stroke="#99e9ff"/><path d="M0 -12L4 0L0 10L-4 0Z" fill="#6efffa" stroke="#272057"/>`,
})
