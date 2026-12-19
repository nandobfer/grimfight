import { paint } from "../shared/interactives.ts"
import { repeat } from "../shared/art.ts"
import { necropolis } from "../../../src/game/systems/Arena/themes/Necropolis.ts"
import { materials, pillar, skull } from "./architecture.ts"

const pair = (body: string) => body + `<g transform="translate(96) scale(-1 1)">${body}</g>`
const crypt = `<path d="M8 82V46Q10 16 48 15Q86 16 88 46V82Z" fill="url(#ash)" stroke="#130d1d" stroke-width="3"/>
<path d="M23 82V51A25 25 0 0 1 73 51V82Z" fill="#0c0a18" stroke="#2d243b" stroke-width="6"/>
${repeat(11, (i) => `<path transform="rotate(${(i - 5) * 16} 48 51)" d="M43 16H53L51 25H45Z" fill="url(#ash)" stroke="#171526"/>`)}
${pair(`<g transform="translate(15 81) scale(.89 .95)">${pillar}</g><path d="M7 31L15 18 23 31Z" fill="url(#ash)"/>`)}<g transform="translate(48 22)">${skull}</g>`

const merchant = `<ellipse cx="42" cy="45" rx="33" ry="24" fill="url(#ghost)"/>
<g fill="#396565" stroke="#98ffda" stroke-width="1.5" opacity=".88"><path d="M16 60Q20 47 30 45Q28 22 43 19Q55 21 56 45L64 58 44 62 31 55Z"/>
<path d="M31 43Q35 27 43 26L53 42 43 52Z" fill="#151427"/><path d="M36 36L41 38M45 38L49 36M26 49L42 60 55 50" fill="none" stroke-width="2.5"/>
<path d="M20 52Q28 46 30 51L34 58 31 56 29 60 26 56 24 60Z M56 53L61 47 65 48 68 43 71 48 67 54Z" fill="#9dffcf"/></g>`
const scales = `<path d="M70 49V24M54 30H86" stroke="#ffcf72" stroke-width="3"/><circle cx="70" cy="27" r="3" fill="url(#bronze)"/>
${repeat(2, (i) => `<g transform="translate(${57 + 26 * i} 30)"><path d="M-8 12L0 0 8 12" stroke="#ffdfa3" fill="none"/><path d="M-9 12Q0 24 9 12Z" fill="url(#bronze)" stroke="#ffdb7f"/></g>`)}`
const sign = `<path d="M21 24V43" stroke="url(#bronze)" stroke-width="4"/><path d="M5 40L20 31 37 40V60L21 68 5 60Z" fill="#241731" stroke="url(#bronze)" stroke-width="3"/>
<path d="M25 46Q37 45 26 56M13 44H25V59H13Z" stroke="#ffdf96" stroke-width="3" fill="#bc742b"/><path d="M11 45Q9 40 15 41Q20 35 24 41Q30 39 27 46Z" fill="#fff1d5"/>`

export function establishments() {
    return paint(necropolis.interactives, {
        materials,
        trim: "#b58652",
        shop: crypt,
        counter: `<path d="M8 68L15 59H81L88 68 83 87H13Z" fill="url(#ash)" stroke="#120f1c" stroke-width="3"/><path d="M8 68H88M13 84H83" stroke="#c1b9bd" stroke-width="2"/>${pair(`<path d="M19 70H26V86H19Z" fill="url(#bronze)"/>`)}<g transform="translate(48 77)">${skull}</g>`,
        merchant,
        tool: scales,
        gesture: (body, tool, a, active) =>
            `<g transform="translate(0 ${1.6 * Math.sin(a)})">${body}<g transform="translate(0 ${active ? -7 : 0}) rotate(${Math.cos(a) * (active ? 12 : 4)} 70 30)">${tool}</g></g>${active ? '<path d="M8 68H88" stroke="#afffe1" stroke-width="4"/>' : ""}`,
        tavern:
            crypt + repeat(4, (i) => `<path d="M${28 - i * 3} ${70 + 5 * i}h${40 + i * 6}l4 5H${24 - i * 3}Z" fill="url(#ash)" stroke="#171125"/>`),
        accessories: pair(`<path d="M9 82L5 67H22L18 82Z" fill="url(#bronze)"/><ellipse cx="14" cy="66" rx="11" ry="14" fill="url(#ghost)"/>`),
        ambient: (t) => `<ellipse cx="48" cy="68" rx="26" ry="${24 + t * 5}" fill="url(#ghost)" opacity=".63"/>`,
        entrance: (light, a, active) =>
            `${light}${active ? '<path d="M25 80V51A23 23 0 0 1 71 51V80Z" fill="url(#ghost)" stroke="#73ffbd" stroke-width="4"/><path d="M40 48L49 57 58 48M40 57L49 66 58 57" stroke="white" stroke-width="3" fill="none"/>' : ""}<g transform="rotate(${Math.cos(a) * (active ? 11 : 5)} 21 24)">${sign}</g>`,
        box: `<path d="M5 42L12 30H62L69 42 63 63H11Z" fill="url(#ash)" stroke="#130e1c" stroke-width="3"/><path d="M8 45H66M11 60H63" stroke="#8dffcf" stroke-width="2"/>${repeat(2, (i) => `<path transform="translate(${i * 42})" d="M12 44H20V62H14Z" fill="url(#bronze)"/>`)}`,
        lid: `<path d="M3 39L11 24H63L71 39V44H3Z" fill="url(#ash)" stroke="#22182a" stroke-width="2"/><path d="M4 39H70M13 26H61" stroke="#ded3c8" stroke-width="2"/><path d="M13 36L18 28H56L61 36Z" fill="#342940" stroke="#c99659"/><path d="M29 38H45V50L37 55 29 50Z" fill="url(#bronze)" stroke="#251921" stroke-width="2"/><path d="M37 43V50" stroke="#261622" stroke-width="3"/><g transform="translate(37 31)">${skull}</g>`,
        slide: (lid, open) => `<g transform="translate(0 ${-20 * open})">${lid}</g>`,
    })
}
