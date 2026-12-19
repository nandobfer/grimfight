import { emit, type FxLayer } from "../../../scripts/fx-rig/compose.ts"
import { glow, wave } from "./vital-drain.ts"

export const paired = (half: (side: number) => string) =>
    [-1, 1].map((side) => `<g transform="scale(${side} 1)">${half(side)}</g>`).join("")

export function cinders(loop: boolean): FxLayer {
    return {
        id: "cinders",
        draw: (t, r, p) =>
            emit({ count: loop ? 12 : 30, life: 0.64, spread: loop ? 1 : 0.45, cycles: loop ? 1 : 0 }, t, r, (age, a, b, i) => {
                const x = (i % 2 ? 1 : -1) * (loop ? 19 + 14 * a : 16 + 30 * a + 9 * age)
                const y = loop ? 26 - 62 * age + 5 * b : 38 - 106 * age - 10 * b
                return `<path transform="translate(${x} ${y}) rotate(${wave(age + a) * 22}) scale(${(0.6 + b) * Math.sin(age * Math.PI)})" fill="${i % 3 ? p.edge : p.flame}" d="M0 -4L1.6 0L0 2L-1.6 1Z"/>`
            }),
    }
}

export function hood(t: number) {
    return (
        `<path fill="#140d25" stroke="#9a71ed" stroke-width="2" d="M0 -53 Q35 -46 36 -10L44 22L32 16L34 39L13 30L0 50L-14 31L-37 41L-32 14L-42 22Q-37 -43 0 -53Z"/>` +
        paired((side) => {
            const tip = wave(t + side * 0.2) * 10
            return `<path fill="url(#veil)" d="M-1 -52Q36 -47 35 -7Q39 15 48 ${20 + tip}L31 12L34 ${40 + tip}L8 25L30 28Q21 14 26 -4Q21 -32 -1 -39Z"/>
        <path fill="#ab83ff" d="M0 -51Q30 -46 33 -16Q23 -40 0 -45M20 -30Q36 -12 26 9Q29 -15 20 -30"/>
        <path fill="#6037ac" d="M0 50L2 30L25 19L13 34L24 29Z"/>
        <path fill="#7eefff" d="M35 6Q44 -3 41 ${-32 + tip}Q55 -6 35 6"/>`
        })
    )
}

export function skull(t: number) {
    const gape = Math.max(0, wave(t - 0.19)) * 6
    return (
        `<path fill="url(#bone)" stroke="#1d1331" stroke-width="2" d="M-22 -7C-30 -42 29 -44 22 -7L24 3L17 9L13 8L11 17H-11L-13 8L-17 9L-24 3Z"/>
    <path fill="#301d3c" d="M0 -1L5 8L1 6L-4 8ZM-8 -33L-4 -23L-8 -25L-5 -16L-11 -27L-7 -26L-11 -32Z"/>
    <g transform="translate(0 ${gape})"><path fill="#bc947f" stroke="#231431" stroke-width="2" d="M-17 8L-10 18H10L17 8L14 22L6 27H-6L-14 22Z"/></g>` +
        paired(
            () => `<path fill="#fff8d8" d="M1 -28Q14 -33 19 -17L14 -21L9 -19Z M12 5L22 -1L19 5Z"/>
        <path fill="#22122e" d="M2 -9L20 -16Q23 -3 13 1Q3 4 2 -9"/>
        <path fill="#674469" d="M1 -11L5 -18L4 -14L19 -19Z M13 7L21 5L14 11Z"/>
        <g transform="translate(11 -7) scale(${0.8 + gape * 0.08})">${glow(10)}<path fill="#bbffff" d="M-7 1L6 -5L3 1L-3 3Z"/></g>
        ${[0, 1, 2].map((i) => `<path transform="translate(${i * 3.7} ${-i})" fill="#fff2cd" stroke="#472741" stroke-width=".8" d="M0 10H3.6V17H0Z M0 ${18 + gape}h3.6v4H0Z"/>`).join("")}`,
        )
    )
}
