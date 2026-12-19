import type { Draw } from './strings.ts'

const heads = {
    leaf: 'M0 0L10 22 0 18 -10 22Z',
    crescent: 'M0 0L14 27 4 20 0 26 -4 20 -14 27Z',
    bolt: 'M0 0L12 23 7 30 0 26 -7 30 -12 23Z',
    harpoon: 'M0 0L17 27 7 22 12 35 0 28 -12 35 -7 22 -17 27Z',
}

export function arrow({ draw }: Draw, head: keyof typeof heads, length: number, width: number, feather: string) {
    const tip = draw - length
    return `<path d="M0 ${draw}V${tip + 12}" stroke="#16091b" stroke-width="${width + 4}"/>
        <path d="M0 ${draw}V${tip + 12}" stroke="${feather}" stroke-width="${width}"/>
        <path d="M-1 ${draw}V${tip + 12}" stroke="white" stroke-width="2"/>
        ${head === 'harpoon' ? '' : `<g transform="translate(0 ${draw})"><path d="M-2 -17L-8 -11 -9 4 0 -1 9 4 8 -11 2 -17 0 -4Z" fill="${feather}" stroke="#211128" stroke-width="2"/><path d="M-7 -2L-5 -10 -2 -13Z" fill="white"/></g>`}
        <g transform="translate(0 ${tip})"><path d="${heads[head]}" fill="url(#steel)" stroke="#100c24" stroke-width="3"/>
        <path d="M0 0L-9 20 0 16Z" fill="white"/><path d="M0 2L8 19 0 16Z" fill="#366194"/></g>`
}
