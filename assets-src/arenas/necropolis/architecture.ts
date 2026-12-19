import { repeat, svg } from "../shared/art.ts"
import { grain } from "./floor.ts"

export const materials = `<defs>
<linearGradient id="ash" x2=".18" y2="1"><stop stop-color="#a7a1ae"/><stop offset=".17" stop-color="#68637b"/><stop offset=".7" stop-color="#393249"/><stop offset="1" stop-color="#211c30"/></linearGradient>
<linearGradient id="ivory" x2=".3" y2="1"><stop stop-color="#ffebc9"/><stop offset=".48" stop-color="#c8b393"/><stop offset="1" stop-color="#665045"/></linearGradient>
<linearGradient id="bronze"><stop stop-color="#70402a"/><stop offset=".35" stop-color="#ffe29d"/><stop offset=".6" stop-color="#b77539"/><stop offset="1" stop-color="#593629"/></linearGradient>
<radialGradient id="ghost"><stop stop-color="#e5fff0"/><stop offset=".25" stop-color="#65ffc5" stop-opacity=".84"/><stop offset="1" stop-color="#04ef9b" stop-opacity="0"/></radialGradient></defs>`

export const skull = `<path fill="url(#ivory)" stroke="#29202a" d="M-5 0C-8-9 8-9 5 0L5 3 3 4 2 7H-2L-3 4-5 3Z"/><path fill="#261a21" d="M-4-1L-1 0Q-4 5-4-1M4-1L1 0Q4 5 4-1M0 1L1 4H-1Z"/>`
const grave = `<path d="M-13 0L-11-31Q-4-44 7-37L6-33 12-31 13 0Z" fill="url(#ash)" stroke="#151121" stroke-width="3"/>
<path d="M-10-3V-29Q-6-38 4-36M-7-14H7M-6-11H4M-4-8H5" stroke="#bcb4b8" fill="none"/><path d="M-2-32H2V-28H6V-25H2V-18H-2V-25H-6V-28H-2Z" fill="#282338"/>
<path d="M-17-4H15L19 3H-18Z" fill="url(#ash)" stroke="#171225"/>`
const bars = repeat(
    11,
    (i) =>
        `<g transform="translate(${i * 10} ${[6, 0, 4, 12, 8, 18, 1][i % 7]}) rotate(${i % 4 === 1 ? 12 : 0})"><path d="M0 42V8L-3 9 0 0 3 9 0 8" stroke="#81707a" stroke-width="2"/><path d="M1 42V8" stroke="#100c1a" stroke-width="2"/></g>`,
)
const railing = `${bars}<path d="M0 24H40L58 31M65 26L100 24M0 38H100" fill="none" stroke="#181220" stroke-width="4"/>`

function wall(side: string, i: number) {
    const lateral = side === "e" || side === "w"
    const corner = side.length === 2
    const blocks = repeat(6, (j) =>
        repeat(
            4,
            (k) =>
                `<g transform="translate(${(k - 1) * 34 + (j % 2) * 17} ${j * 17})"><path d="M0 3L3 0H30L33 4V16H1Z" fill="url(#ash)" opacity=".58"/><path d="M1 4L4 1H29" fill="none" stroke="#756880"/></g>`,
        ),
    )
    const graves = repeat(
        lateral ? 2 : 3,
        (j) =>
            `<g transform="translate(${lateral ? 26 + ((j + i) % 2) * 22 : 17 + j * 33} ${lateral ? 43 + j * 48 : 62 + ((i + j) % 3) * 6}) rotate(${(i + j) % 2 ? 13 : -11}) scale(${0.7 + ((i * 3 + j) % 4) * 0.12})">${grave}</g>`,
    )
    const ledge = `<path d="M0 78H100V97H0Z" fill="url(#ash)" stroke="#100d19" stroke-width="3"/><path d="M0 80H100M0 87H100" stroke="#898194"/><path d="M0 89H100M32 79V97M77 79V97" stroke="#201a2c" stroke-width="2"/>`
    const memorial = `<g transform="translate(0 10) scale(1 .64)">${railing}</g>
    <path d="M0 38H100V77H0" fill="url(#ash)"/><path d="M0 41H100M0 74H100" stroke="#211c32" stroke-width="3"/>
    <g transform="rotate(${i - 2} 50 58)"><path d="M10 58L22 44H78L90 58 78 72H22Z" fill="#262033" stroke="#938693" stroke-width="2"/>
    <path d="M30 51H71M26 56H${64 + i * 3}M26 61H68M36 66H60" stroke="#756774" stroke-width="2"/>
    <g transform="translate(${i % 2 ? 20 : 80} 58) scale(.78)">${skull}</g></g>`
    const decor = corner
        ? side === "nw"
            ? `<g transform="translate(52 66) scale(1.5)">${grave}</g>`
            : `<path d="M2 76V31L50 ${side === "ne" ? 5 : 20} 98 31V76Z" fill="url(#ash)" stroke="#130f1f" stroke-width="5"/><path d="M5 77V36H95V77" fill="#1a1427"/>`
        : side === "s"
          ? memorial
          : lateral
            ? `<g transform="translate(5 16) rotate(-10)">${railing}</g>${graves}`
            : `<g transform="translate(0 7)">${railing}</g>${graves}`
    return svg(
        80,
        80,
        `${materials}<g transform="scale(.8)"><path d="M0 0H100V100H0Z" fill="#110e1e"/>${blocks}<g transform="${side.endsWith("e") ? "translate(100) scale(-1 1)" : ""}">${decor}</g>${lateral ? "" : ledge}${grain(i, 100)}</g>`,
    )
}

export const pillar = `<path d="M-9 0V-46H9V0" fill="url(#ash)" stroke="#130e20" stroke-width="2"/><path d="M-6-43V-4M-1-43V-4M4-43V-4" stroke="#30283f" stroke-width="3"/><path d="M-12-48H12L9-40H-9ZM-9-6H9L13 1H-13Z" fill="url(#ash)" stroke="#211a2e"/>`
const ossuary = svg(
    60,
    100,
    `${materials}<path d="M6 92V27L30 4 54 27V92Z" fill="#181220" stroke="url(#ash)" stroke-width="6"/>
${repeat(3, (j) => `<g transform="translate(30 ${33 + j * 22})"><path d="M-18 4V-5Q0-26 18-5V4Z" fill="#090814"/>${repeat(3, (k) => `<g transform="translate(${(k - 1) * 11} ${k === 1 ? -4 : 0}) rotate(${(k - 1) * 17}) scale(.85)">${skull}</g>`)}<path d="M-21 5H21V11H-21Z" fill="url(#ash)"/></g>`)}
${repeat(2, (i) => `<g transform="translate(${6 + 48 * i} 88) scale(.45 1.38)">${pillar}</g>`)}<path d="M2 87H58V97H2ZM1 27L30 1 59 27 30 12Z" fill="url(#ash)" stroke="#1f1729"/>`,
)

const mausoleum = svg(
    178,
    77,
    `${materials}<path d="M5 68V29L38 11 52 18 89 1 126 18 140 11 173 29V68Z" fill="url(#ash)" stroke="#110e1a" stroke-width="2"/>
${repeat(2, (i) => `<g transform="translate(${i * 178}) scale(${i ? -1 : 1} 1)"><path d="M2 32L32 6 60 29H10Z" fill="url(#ash)" stroke="#241b33" stroke-width="2"/><path d="M12 31L32 14 51 31Z" fill="#221b32"/><g transform="translate(32 24) scale(.78)">${skull}</g><g transform="translate(16 66) scale(.8 .75)">${pillar}</g><g transform="translate(49 65)">${pillar}</g><path d="M27 64V43Q32 30 37 43V64Z" fill="#131021"/></g>`)}
<path d="M59 63V38A30 30 0 0 1 119 38V63Z" stroke="#211829" stroke-width="6" fill="#0e1720"/><ellipse cx="89" cy="46" rx="28" ry="20" fill="url(#ghost)"/>
${repeat(9, (i) => `<path d="M${65 + 6 * i} 63v-${29 + 14 * Math.sin((i * Math.PI) / 8)}" stroke="#100f1d" stroke-width="4"/>`)}
<path d="M62 38H116M62 55H116M89 20V65" stroke="#171221" stroke-width="5"/><path d="M62 36H116M62 53H116" stroke="#aa8a71"/>
${repeat(15, (i) => `<g transform="translate(89 40) rotate(${(i - 7) * 12})"><path d="M-2-37Q-6-40-5-35L-2-33V-24Q-6-20-1-20L2-21Q6-20 2-25V-33Q6-39 2-37Z" fill="url(#ivory)" stroke="#4c3935"/></g>`)}
${repeat(2, (i) => `<g transform="translate(${59 + i * 60} 43)">${skull}<g transform="translate(0 13)">${skull}</g></g>`)}
<circle cx="89" cy="43" r="12" fill="url(#ash)" stroke="#191324" stroke-width="3"/><circle cx="89" cy="43" r="9" fill="none" stroke="#cfa268"/><g transform="translate(89 43)">${skull}</g>
${repeat(3, (i) => `<path d="M${51 - 7 * i} ${62 + i * 5}h${76 + 14 * i}l6 5H${45 - 7 * i}Z" fill="url(#ash)" stroke="#171121"/>`)}`,
)

const soulNiche = svg(24, 96, `<path d="M4 0H20V96H4Z" fill="#120e21"/><path d="M5 0V96M19 0V96" stroke="#746887" stroke-width="2"/>
    <path transform="translate(12 80)" d="M-8 5V-7Q0-19 8-7V5Z" fill="#070913" stroke="#9585a3"/>`)

export function architecture() {
    const fetters = svg(
        87,
        37,
        materials +
            repeat(
                15,
                (i) =>
                    `<ellipse transform="translate(${4 + i * 5.6} ${5 + 22 * Math.sin((i * Math.PI) / 14)}) rotate(${48 * Math.cos((i * Math.PI) / 14)})" rx="5" ry="${i % 2 ? 1.7 : 3}" stroke="url(#bronze)" stroke-width="1.7" fill="none"/>`,
            ),
    )
    const pieces: Record<string, Buffer> = { mausoleum, ossuary, fetters, soulNiche }
    for (const side of ["n", "s", "e", "w"]) for (let i = 0; i < 4; i++) pieces[side + i] = wall(side, i)
    for (const side of ["nw", "ne", "sw", "se"]) pieces[side] = wall(side, 4)
    return pieces
}
