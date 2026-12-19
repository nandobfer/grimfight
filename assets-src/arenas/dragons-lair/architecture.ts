import { svg, repeat } from "../shared/art.ts"
import { grain } from "./floor.ts"

export const materials = `<defs>
<linearGradient id="ivory" x2=".26" y2="1"><stop stop-color="#fff2be"/><stop offset=".24" stop-color="#dabb87"/><stop offset=".52" stop-color="#96704e"/><stop offset=".8" stop-color="#604135"/><stop offset="1" stop-color="#e7af62"/></linearGradient>
<linearGradient id="brass" x2=".2" y2="1"><stop stop-color="#fff8a1"/><stop offset=".3" stop-color="#e79e2f"/><stop offset=".68" stop-color="#763319"/><stop offset="1" stop-color="#efa943"/></linearGradient>
<linearGradient id="basalt" x2=".5" y2="1"><stop stop-color="#6a5144"/><stop offset=".28" stop-color="#41363a"/><stop offset=".55" stop-color="#26212a"/><stop offset="1" stop-color="#0d0c14"/></linearGradient></defs>`

export const gem = (x: number, y: number, red = false) =>
    `<g transform="translate(${x} ${y})"><path d="M-5 -1L-2 -5 3 -4 5 0 1 5Z" fill="${red ? "#a52037" : "#066459"}" stroke="#28141a"/><path d="M-5 -1L-2 -5 3 -4 1 0 1 5Z" fill="${red ? "#fa5661" : "#37e6ba"}"/><path d="M-4 -1L-2 -4 2 -4Z" fill="#fffbd2"/></g>`

export function hoard(x: number, y: number, n: number) {
    return `<g transform="translate(${x} ${y})">${repeat(n, (i) => `<g transform="translate(${i * 6} ${Math.sin(i * 8) * 2})">${repeat(2 + ((i * 7 + n) % 5), (j) => `<g transform="translate(${Math.sin(i + j)} ${-2 * j})"><ellipse rx="4.6" ry="2.4" fill="#713517" stroke="#32181a"/><ellipse cy="-1" rx="4.4" ry="1.65" fill="url(#brass)"/><path d="M-3 -1h3" stroke="#fff4a2" opacity=".7"/></g>`)}</g>`)}</g>`
}

function wall(seed: number, side: string) {
    const north = side.startsWith("n"),
        south = side.startsWith("s")
    const ledges = repeat(5, (row) =>
        repeat(4, (i) => {
            const k = (seed * 17 + row * 13 + i * 7 + i * row * seed) % 23
            return `<g transform="translate(${i * 27 - 10 + k * 0.5} ${row * 19 - 6 + k * 0.25}) rotate(${k * 2 - 22} 13 12) scale(${0.86 + k * 0.017} 1)">
        <path d="M-4 9L3 1 ${10 + k / 2} -2 31 5 28 21 15 29 -2 22Z" stroke="#110d15" fill="url(#basalt)"/>
        <path d="M-3 9L3 1 ${10 + k / 2} -2 31 5 13 3 5 6Z" fill="#826550" opacity=".48"/>
        <path d="M13 3L31 5 28 21 19 23 22 12Z" fill="#0c0c17" opacity=".48"/>
        <path d="M2 11L12 6 7 11 16 10 -1 18Z" fill="#b1845a" opacity=".16"/></g>`
        }),
    )
    const deposits = [
        hoard(17, 29, 7) + gem(31, 21, true),
        `<path d="M4 56Q20 6 72 20L89 32 73 30Q34 23 4 56" fill="url(#ivory)" stroke="#271519" stroke-width="2"/>` + hoard(60, 42, 5),
        hoard(18, 32, 11) + hoard(31, 23, 6) + gem(42, 19, true) + gem(66, 26) + hoard(13, 42, 9),
        hoard(48, 22, 6),
    ]
    const treasure =
        side.length === 1 && !north
            ? south
                ? deposits[seed % 4]
                : hoard(15 + (seed % 16), 65, 6 + (seed % 4)) + gem(39 + (seed % 19), 60, seed % 2 === 0)
            : ""
    return svg(
        96,
        96,
        materials +
            `<rect width="96" height="96" fill="#14111a"/>${ledges}${grain(seed, 96)}
    <g opacity="${north ? 0.25 : 0.85}" transform="translate(${12 + ((seed * 17) % 48)} ${north ? 68 : south ? 62 : 39}) rotate(${(seed % 4) * 22 - 33})">${repeat(3 + (seed % 5), (i) => `<path transform="translate(${(i % 3) * 8 - 3 * Math.floor(i / 3)} ${Math.floor(i / 3) * 7})" d="M0 0Q5 -5 11 0L8 11Q0 9 0 0" fill="#283235" stroke="#84634c"/>`)}</g>${treasure}
    ${north ? '<rect width="96" height="96" fill="#0d0a13" opacity=".55"/>' : ""}`,
    )
}

const skull = svg(
    178,
    77,
    materials +
        `<g transform="translate(88 0) rotate(-4 0 42)" stroke-linejoin="round">
<g fill="url(#ivory)" stroke="#21171b" stroke-width="2">
<path d="M-24 33Q-64 31 -79 1Q-51 17 -33 12L-19 18Z M22 20Q60 26 82 7Q75 34 27 37Z"/>
<path d="M-33 28L-58 25 -47 37 -58 41 -29 51 -9 48 34 53 54 39 44 37 62 26 25 31Z"/>
<path d="M-35 12L-18 19 -10 7 1 13 10 5 16 16 42 10 35 30 30 40 19 44 17 61 6 68 -12 65 -22 59 -21 46 -34 39 -39 24Z"/>
</g>
${[-1, 1]
    .map(
        (sign) => `<g transform="scale(${sign} 1)">
<path d="M15 33Q19 21 33 22L28 36 19 41 14 39Z" fill="#100d13" stroke="#503224" stroke-width="2"/>
<path d="M5 31L14 19 38 13 27 23 13 31 17 44Z" fill="url(#ivory)"/><path d="M9 28L16 20 34 15M38 29L50 30M40 21Q57 24 70 17" fill="none" stroke="#ffe5a9" stroke-width="1.6"/>
<path d="M22 42Q34 39 39 45Q38 63 ${sign === 1 ? 18 : 14} 74Q30 58 22 42" fill="url(#ivory)" stroke="#2b1918" stroke-width="1.6"/>
<path d="M35 44Q36 55 25 67Q32 54 31 45Z" fill="#ffdc91"/>
<path d="M14 53L22 48 19 66 15 62 11 70 8 61 5 71 3 60Z" fill="#dbc294" stroke="#42291e"/>
</g>`,
    )
    .join("")}
<path d="M-6 23L0 14 6 23 4 35 13 48 17 56 7 62 -11 60 -20 54 -9 41Z" fill="url(#ivory)" stroke="#6c4735"/>
<path d="M-16 52L-9 46 -6 56Z M5 56L9 47 14 51Z" fill="#170d12"/>
<path d="M-7 42L-2 23 4 41 0 37Z" fill="#ecd69c"/><path d="M-21 17L-17 22 -21 21 -15 30M7 11L2 18 6 20 1 25M-16 57L-8 56 -10 61" stroke="#644332" fill="none"/></g>`,
)

const ribs = svg(
    60,
    100,
    materials +
        repeat(
            3,
            (i) => `<g transform="translate(3 ${i * 23 + 1}) scale(${1 - i * 0.1} 1)">
<path d="M2 11Q25 -4 39 7Q58 16 49 49Q44 15 28 16L8 24Z" fill="url(#ivory)" stroke="#1b1218" stroke-width="2"/>
<path d="M10 10Q40 -4 48 22Q38 5 10 10" fill="#ffe0a4"/><path d="M17 6L23 11 19 11 24 17" fill="none" stroke="#492f2a"/></g>`,
        ) +
        hoard(10, 90, 5),
)

export function architecture(): Record<string, Buffer> {
    const pieces: Record<string, Buffer> = {
        dragonSkull: skull,
        ribFormation: ribs,
        fangArch: svg(
            87,
            37,
            materials +
                `<path d="M1 4Q42 16 86 2L83 13 70 16Q70 27 54 36Q62 26 59 17L40 18 36 24 32 18 24 16Q22 27 9 31Q17 23 13 14L4 13Z" fill="url(#ivory)" stroke="#241319" stroke-width="2"/><path d="M6 6Q38 15 78 5Q56 16 26 12Z" fill="#eed497"/><path d="M48 9L43 12 49 12 45 17M17 8L21 14" fill="none" stroke="#563724"/>`,
        ),
        treasureBed: svg(
            24,
            96,
            materials +
                `<path d="M3 3L22 8 19 48 24 82 8 94 1 71 5 41Z" fill="#1b1216"/>${hoard(5, 24, 3)}${gem(14, 16)}${hoard(6, 36, 3)}${hoard(4, 77, 3)}${gem(9, 72, true)}${hoard(7, 86, 3)}<path d="M2 57L11 52 20 54 13 55Z" fill="#e77d31"/>`,
        ),
    }
    for (const [j, side] of ["n", "s", "e", "w"].entries()) for (let i = 0; i < 4; i++) pieces[side + i] = wall(j * 4 + i, side)
    for (const [i, key] of ["nw", "ne", "sw", "se"].entries()) pieces[key] = wall(i + 16, key)
    return pieces
}
