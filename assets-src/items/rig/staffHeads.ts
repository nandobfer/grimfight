import type { Material } from './materials.ts'

function pair(svg: string) {
    return `<g transform="scale(-1 1)">${svg}</g>${svg}`
}

export function orbClasp(span: number, metal: Material) {
    return `<circle cy="-21" r="17" fill="url(#amethyst)" stroke="#100c29" stroke-width="3"/>
        <path d="M-15 -22Q-9 -42 9 -33Q-3 -33 -15 -22" fill="#ffcfff"/>
        <path d="M-10 -12Q8 -8 15 -27Q15 -1 -10 -12" fill="#4b0b99"/>` +
        pair(`<path d="M-2 5L-1 -6Q17 -9 ${span} -26L${span+1} -10 9 2Z" fill="url(#${metal})" stroke="#100c29" stroke-width="2"/>
            <path d="M5 -5L${span-1} -18 14 -9Z" fill="#fff"/>`)
}

export function wings(span: number, bend: number) {
    return pair(`<g transform="scale(${span/35} 1)">
        <path d="M0 6Q${bend} 3 32 -17L24 -16Q34 -24 35 -36L28 -30 30 -45Q22 -36 17 -31C11 -21 17 -12 0 -7Z" fill="url(#gold)" stroke="#401127" stroke-width="2.8"/>
        <path d="M2 -4Q18 -9 18 -27L28 -40Q23 -14 2 -4M11 -6L32 -31Q27 -14 11 -6" fill="#fff8ac"/>
        <path d="M5 0L29 -15Q16 2 5 0M18 -15L28 -30 24 -19Z" fill="#a1360d"/></g>`) +
        `<path d="M0 -47C-2 -37 -22 -18 0 -11C22 -18 2 -37 0 -47Z" fill="url(#frost)" stroke="#141043" stroke-width="2.5"/>
         <path d="M0 -39L-6 -23 0 -17 3 -24Z" fill="white"/>`
}

export function brokenRing(metal: Material) {
    return `<g fill="url(#${metal})" stroke="#08051a" stroke-width="2.6">
        <path d="M-8 4L-27 -12 -29 -33 -16 -46 -6 -47 -16 -33 -15 -17 0 -9 14 -14 25 -26 24 -7 9 4 5 0Z"/>
        <path d="M1 -52L19 -46 30 -32 17 -35 11 -41 -3 -43Z"/></g>
        <path d="M-28 -32L-13 -45 -22 -31 -21 -13Z M1 -51L17 -46 23 -39Z" fill="#dacaff"/>
        <path d="M-16 -33L-13 -19 2 -11 15 -17 7 -8 -5 -6 -18 -16Z M19 -15L24 -22 22 -9 9 1Z" fill="#bd40ff"/>
        <path d="M13 -31C-3 -51 -23 -22 -2 -16C16 -11 23 -34 6 -36C-6 -38 -11 -22 1 -22C9 -22 8 -31 3 -30" fill="#200039" stroke="url(#amethyst)" stroke-width="5"/>`
}

export function crystalFork(span: number, metal: Material) {
    return pair(`<g transform="scale(${span/26} 1)">
        <path d="M-2 5L-1 -6 13 -18 12 -35 24 -52 29 -27 22 -10Z" fill="url(#${metal})" stroke="#0a092e" stroke-width="3"/>
        <path d="M0 -1L18 -15 24 -46 25 -22 21 -11Z" fill="#4216a9"/>
        <path d="M13 -34L23 -47 15 -16Z M22 -14L27 -30 26 -21Z" fill="#d6ffff"/>
        <path d="M0 6L0 -3 22 -11 13 2Z" fill="url(#gold)" stroke="#36112b" stroke-width="2"/></g>`) +
        `<path d="M0 -42L10 -29 0 -15 -10 -29Z" fill="url(#amethyst)" stroke="#95ffff" stroke-width="2"/>`
}
