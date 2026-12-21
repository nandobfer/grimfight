import { sanctuary } from '../shared/sanctuary.ts'

export const funeraryDungeon = (base: Record<string, Buffer>) => sanctuary(base, false, {
    light: '#78e5c3', mid: '#465066', shadow: '#101327', grille: true,
    motif: `<path d="M0 -24L15 -9V12L0 24L-15 12V-9Z" fill="#192736" stroke="#729693"/><path d="M-11 1V-7Q0 -19 11 -7V1L6 6V12H-6V6Z" fill="#bbbda5"/><path d="M-9 -5L-1 -2L-6 2ZM9 -5L1 -2L6 2Z" fill="#052a30" stroke="#59ffbf"/><path d="M0 4V13M-3 7V12M3 7V12" stroke="#30333c"/>`
})
