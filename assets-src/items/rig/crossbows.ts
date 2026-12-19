import type { Draw } from './strings.ts'

export function crossbow({ span, draw }: Draw) {
    const wing = `<path d="M5 -24L25 -21 ${span} 0 29 -4 15 -10 7 -7Z" fill="url(#marine)" stroke="#091023" stroke-width="3"/>
        <path d="M9 -23L26 -21 ${span} 0 23 -15 11 -15Z" fill="#72fff1"/>
        <path d="M21 -23L29 -19 23 -8 17 -10Z" fill="url(#gold)" stroke="#20112b" stroke-width="2"/>`
    return `${wing}<g transform="scale(-1 1)">${wing}</g>
        <path d="M-12 -23H12L9 ${draw} 15 44 10 52H-10L-15 44 -9 ${draw}Z" fill="url(#marine)" stroke="#0b0d28" stroke-width="4"/>
        <path d="M-13 -20L-10 29 -5 24 -6 -20Z" fill="#adfff1"/>
        <path d="M-6 -20H6L4 ${draw}H-4Z" fill="#081927"/>
        <path d="M-12 35L0 40 12 35 15 44 0 49 -15 44Z" fill="url(#gold)" stroke="#25132b" stroke-width="3"/>`
}
