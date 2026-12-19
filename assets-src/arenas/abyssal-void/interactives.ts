import { abyssalVoid } from "../../../src/game/systems/Arena/themes/AbyssalVoid.ts"
import { paint } from "../shared/interactives.ts"
import { repeat } from "../shared/art.ts"
import { light } from "./architecture.ts"

const brass = "url(#brass)"
const materials =
    light +
    `<defs><linearGradient id="brass" x2=".22" y2="1"><stop stop-color="#fff7b9"/><stop offset=".37" stop-color="#eeaf42"/><stop offset=".7" stop-color="#773725"/><stop offset="1" stop-color="#ffd880"/></linearGradient>
<linearGradient id="hearth" x2="0" y2="1"><stop stop-color="#38172b"/><stop offset=".6" stop-color="#ef642a"/><stop offset="1" stop-color="#ffe091"/></linearGradient></defs>`
const portal = `<ellipse cx="47" cy="52" rx="37" ry="35" fill="url(#aura)"/>
<path d="M19 71A33 33 0 1 1 76 71" stroke="#8ae9ff" stroke-width="6" fill="none"/>
${repeat(10, (i) => `<path transform="rotate(${i * 27 - 122} 47 52)" d="M39 20L41 13 52 11 55 20 50 24 41 23Z" fill="url(#rim)" stroke="#c4adff"/>`)}
<path d="M6 81L9 51 16 44 24 82M73 82L81 44 87 51 91 81" fill="url(#rim)" stroke="${brass}" stroke-width="3"/>`
const counter = `<path d="M10 65H86L79 87H16Z" fill="url(#cliff)" stroke="${brass}" stroke-width="3"/>
<path d="M4 67L15 59H81L92 67V72H4Z" fill="url(#rim)" stroke="${brass}" stroke-width="3"/>
<path d="M18 75L48 84 78 75M8 67H88" stroke="#ffe4a6" fill="none" stroke-width="2"/>`
const merchant = `<path d="M21 60L27 46 34 42 32 33Q40 12 51 28L57 42 65 51 60 61Z" fill="url(#rim)" stroke="#100c22" stroke-width="2"/>
<path d="M33 40L41 29 51 36 49 46 41 49Z" fill="#09051d" stroke="${brass}" stroke-width="2"/>
<path d="M36 38L41 39M44 39L49 37" stroke="#92ffff" stroke-width="2.5"/>
<path d="M27 47L44 58 57 46M30 59L36 52M52 54L64 46" stroke="${brass}" stroke-width="4" fill="none"/>`

function gesture(body: string, tool: string, angle: number, active: boolean) {
    const t = Math.sin(angle),
        lift = (active ? 7 : 0) + t
    return `<g transform="translate(0 ${t})">${body}<path d="M55 53L68 ${47 - lift}" stroke="#f7ce92" stroke-width="5"/></g>
    <g transform="translate(68 ${37 - lift})">${tool}<path d="M-15 ${-3 * t}L15 ${3 * t}" stroke="#ffe283" stroke-width="3"/>
    ${[-1, 1].map((sign) => `<g transform="translate(${sign * 14} ${sign * 3 * t})"><path d="M-7 13L0 0 7 13" stroke="#ffde86" stroke-width="1.4" fill="none"/><path d="M-8 12H8Q6 23 -8 12" fill="${brass}" stroke="#ffe693"/></g>`).join("")}</g>
    ${repeat(3, (j) => `<ellipse cx="${17 + j * 5}" cy="${53 - j * 9 + 3 * Math.sin(angle + j)}" rx="4" ry="3" fill="${brass}" stroke="#ffe589"/>`)}
    ${active ? '<path d="M7 69H89" stroke="#fff69e" stroke-width="4"/>' : ""}`
}

const door = "M37 81V51Q52 28 67 51V81Z"
const tavern = `<path d="M10 80L15 38 49 22 83 37 89 80 73 91 21 88Z" fill="url(#cliff)" stroke="#817ab5" stroke-width="2"/>
${repeat(5, (j) => `<path d="M15 ${43 + j * 8}H84m-14 0v7m-44 -7v7" stroke="#090921" stroke-width="2"/>`)}
<path d="M6 43L18 29 51 17 84 31 91 45 52 33Z" fill="url(#rim)" stroke="${brass}" stroke-width="3"/>
<path d="${door}" fill="url(#hearth)" stroke="${brass}" stroke-width="5"/>
<path d="M51 45L40 56V79L51 74ZM54 45L64 55V79L54 74Z" fill="#371d39"/>
<path d="M34 78H70L80 87H25Z" fill="url(#rim)" stroke="#fcb867" stroke-width="2"/>`

function entrance(ambient: string, angle: number, active: boolean) {
    return (
        ambient +
        (active
            ? `<path d="${door}" stroke="#fff2a2" stroke-width="4" fill="#ffaf33" fill-opacity=".45"/><path d="M42 55L52 65 62 55M42 65L52 75 62 65" fill="none" stroke="white" stroke-width="4"/>`
            : "") +
        `
    <g transform="rotate(${Math.sin(angle) * (active ? 10 : 5)} 20 31)"><path d="M20 30V43" stroke="${brass}" stroke-width="4"/>
    <path d="M4 43L20 38 36 43V67L20 73 4 67Z" fill="#341731" stroke="${brass}" stroke-width="3"/>
    <path d="M24 51Q38 50 26 61H23" fill="none" stroke="#fff1bf" stroke-width="3"/><path d="M10 49H24V65H12Z" fill="#ffab21" stroke="#fff0a4" stroke-width="2"/>
    <path d="M9 52Q6 45 13 46Q17 39 22 46Q29 46 25 52Z" fill="#fffbe7"/></g>`
    )
}

// Each half retracts outwards and upwards; the clasp travels with the left plate.
function slide(plate: string, open: number) {
    // Draw the clasp last so it overlaps both halves when closed.
    return [1, -1]
        .map(
            (sign) => `<g transform="translate(${37 + sign * 6 * open} ${-open * 12}) scale(${sign} 1)">${plate}
        ${sign < 0 ? '<path d="M0 31L-8 39 0 51 8 39Z" fill="#ac51ff" stroke="#ffe193" stroke-width="2"/><path d="M0 33L-4 39 0 46 2 39Z" fill="#fff0ff"/>' : ""}</g>`,
        )
        .join("")
}

export function establishments() {
    return paint(abyssalVoid.interactives, {
        materials,
        trim: brass,
        shop: portal,
        counter,
        merchant,
        gesture,
        tool: '<path d="M0 -5V12" stroke="#ffd66a" stroke-width="3"/>',
        tavern,
        entrance,
        accessories: '<path d="M74 51H82V65H74Z" fill="url(#hearth)"/>',
        ambient: (t) => `<ellipse cx="52" cy="74" rx="14" ry="6" opacity="${0.35 + t * 0.15}" fill="#ffb63b"/>`,
        box: `<path d="M6 36L68 36 64 59 54 64H17L9 57Z" fill="url(#cliff)" stroke="${brass}" stroke-width="3"/>
        <path d="M15 43L19 59H55L59 43M7 47H66" fill="none" stroke="url(#iron)" stroke-width="4"/>`,
        lid: `<path d="M0 17H18L27 25 29 42H0Z" fill="url(#rim)" stroke="${brass}" stroke-width="2"/>
        <path d="M0 29H27M12 17L18 28V42" stroke="${brass}" stroke-width="4" fill="none"/><path d="M3 33H14" stroke="#adeaff" stroke-width="2"/>`,
        slide,
    })
}
