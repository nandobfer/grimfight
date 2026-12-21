import { sanctuary } from '../shared/sanctuary.ts'

export const infernalDungeon = (base: Record<string, Buffer>) => sanctuary(base, false, {
    light: '#ffb144', mid: '#80312a', shadow: '#210e1b',
    motif: `<path d="M-14 -21L-8 -9L0 -5L8 -9L14 -21L12 0L5 10L0 24L-5 10L-12 0Z" fill="#4f1720" stroke="#dc9042" stroke-width="2"/><path d="M0 -21L6 0L0 13L-6 0Z" fill="#fe4916"/><path d="M0 -8L2 1L0 8L-2 1Z" fill="#fff693"/>`
})
