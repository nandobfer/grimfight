import { dragonsLair } from "../../../src/game/systems/Arena/themes/DragonsLair.ts"
import { paint } from "../shared/interactives.ts"
import { repeat } from "../shared/art.ts"
import { gem, hoard, materials } from "./architecture.ts"

const merchant = `<g stroke="#24111a" stroke-width="2" stroke-linejoin="round">
<path d="M13 59L16 43 29 37H44L56 45 58 61Z" fill="url(#wood)"/>
${repeat(4, (i) => `<path transform="translate(${12 + i * 6} ${42 + i * 2})" d="M0 0L9 1 6 12 -1 9Z" fill="#26605b" stroke="#c99652"/>`)}
<path d="M21 27L45 23 46 39 36 48 24 40Z" fill="#c47743"/>
<path d="M17 32L23 20 35 16 47 20 50 29 33 26Z" fill="#11605d"/><path d="M19 31Q34 22 49 28" fill="none" stroke="#f9c364" stroke-width="4"/>
<path d="M23 35L33 40 41 38 47 33 46 46 38 55 29 49Z" fill="#43212a"/><path d="M27 33L33 34M40 33L45 31M33 43L41 42" stroke="#180d13"/>
<path d="M42 48L51 40 59 44 55 52 43 57Z" fill="#91422a"/><circle cx="57" cy="45" r="5" fill="#d6854c"/></g>${gem(33, 25, true)}`

function balance(angle: number, active: boolean) {
    const tilt = (active ? 0.32 : 0.12) * Math.sin(angle + 0.3)
    const dx = 14 * Math.cos(tilt),
        dy = 14 * Math.sin(tilt)
    return `<g transform="translate(70 32)" stroke="#ffd477" stroke-width="2"><path d="M0 25V-6M${-dx} ${-dy}L${dx} ${dy}"/><circle r="3" fill="#582429"/>
    ${[-1, 1].map((sign) => `<g transform="translate(${sign * dx} ${sign * dy})"><path d="M-8 13L0 0 8 13" fill="none" stroke-width="1"/><path d="M-9 13H9Q0 24 -9 13" fill="url(#brass)"/></g>`).join("")}</g>`
}

const sign = `<path d="M0 0V11" stroke="url(#iron)" stroke-width="4"/><path d="M-14 13L-8 8H10L15 13V32L0 38 -14 31Z" fill="#48221c" stroke="#f4b752" stroke-width="2"/>
<path d="M5 18Q19 17 6 28M-8 17H6V30H-8Z" fill="#d5761f" stroke="#fff5bc" stroke-width="3"/><path d="M-9 18Q-10 12 -5 14Q0 9 3 14Q8 12 7 18Z" fill="white"/>`
const door = "M32 84V45L49 34 65 45V84Z"
const claw = `<path d="M-10 0Q-13 11 -3 15L-5 6 0 18 5 6 3 15Q13 10 10 0Z" fill="url(#ivory)" stroke="#2a1717" stroke-width="1.5"/>`

export function establishments() {
    return paint(dragonsLair.interactives, {
        materials,
        trim: "url(#brass)",
        shop: `<path d="M4 76L4 38 12 24 36 17 62 30 76 21 92 40 87 79Z" fill="url(#basalt)"/><path d="M6 56L10 32 19 21 14 39 23 61Z" fill="url(#ivory)"/>`,
        counter: `<path d="M6 68L14 58H82L91 68 86 88H10Z" fill="url(#iron)" stroke="#20151a" stroke-width="3"/><path d="M6 68H91L84 83H12Z" fill="#26353b" stroke="#d8a45b" stroke-width="2"/>${repeat(6, (i) => `<circle cx="${18 + 12 * i}" cy="76" r="2" fill="url(#brass)"/>`)}`,
        wares: hoard(63, 65, 4) + gem(48, 63),
        merchant,
        tool: '<path d="M56 44L69 32" stroke="#ffc263" stroke-width="3"/>',
        gesture(body, tool, t, active) {
            return (
                `<g transform="translate(0 ${Math.sin(t) * 1.4 - (active ? 3 : 0)})">${body}${tool}${balance(t, active)}</g>` +
                (active ? '<path d="M8 69H89" stroke="#fff19c" stroke-width="4"/>' : "")
            )
        },
        tavern: `<path d="M3 81L10 50 6 33 23 29 40 16 60 24 74 21 94 51 87 86Z" fill="url(#basalt)" stroke="#160e17" stroke-width="3"/><path d="${door}" fill="url(#inside)"/>
        <path d="M24 84L26 36 50 21 73 33 76 85 65 85 62 42 48 35 35 45 34 84Z" fill="url(#wood)" stroke="#25131a" stroke-width="2"/>
        <path d="M8 42L47 15 88 39 82 45 48 26 14 50Z" fill="url(#wood)" stroke="#e6a461" stroke-width="2"/>`,
        accessories: `<path d="M68 61Q61 74 68 87Q78 91 88 87Q94 73 88 61Z" fill="url(#wood)" stroke="#210f13" stroke-width="2"/><ellipse cx="78" cy="61" rx="10" ry="4" fill="#55251b" stroke="#e79951"/><path d="M66 67Q78 72 90 67M65 80Q78 85 91 80" fill="none" stroke="url(#iron)" stroke-width="4"/>`,
        ambient: (t) => `<ellipse cx="48" cy="69" rx="19" ry="${23 + t * 2}" fill="url(#fire)" opacity=".62"/>`,
        entrance(light, t, active) {
            return (
                light +
                (active
                    ? `<path d="${door}" fill="#ffad25" fill-opacity=".6" stroke="#ffde7c" stroke-width="4"/><path d="M39 59L49 68 58 59" fill="none" stroke="#fffcd4" stroke-width="4"/>`
                    : "") +
                `<g transform="translate(20 34) rotate(${Math.sin(t) * (active ? 12 : 5)})">${sign}</g>`
            )
        },
        box:
            hoard(5, 61, 11) +
            `<path d="M7 42H67L62 59 38 65 12 59Z" fill="#164342" stroke="#22111a" stroke-width="3"/><path d="M13 44L17 58 56 58 61 44M24 44V60M50 44V60" fill="none" stroke="url(#iron)" stroke-width="6"/>` +
            hoard(9, 66, 4),
        lid: `<path d="M10 31L13 21 22 17 53 17 62 23 64 31Z" fill="#23675e" stroke="#21151b" stroke-width="3"/><path d="M20 31L24 18M54 31L50 18" stroke="url(#iron)" stroke-width="6"/>`,
        slide(lid, open) {
            const edge = 44 - 34 * open
            const lift = 0.75 * open
            return `<g transform="translate(0 ${-31 * lift}) scale(1 ${1 + lift})">${lid}</g>
            <path d="M11 31H63L67 ${edge}H7Z" fill="url(#iron)" stroke="#3c2020" stroke-width="2"/>
            <path d="M9 ${edge}H65" stroke="url(#brass)" stroke-width="5"/>
            <g transform="translate(37 ${edge - 4}) scale(1 ${1 - 0.75 * open})">${claw}</g>
            <g opacity="${open}"><ellipse cx="37" cy="38" rx="24" ry="6" fill="#ffdc72"/>${gem(24, 38) + gem(36, 36, true) + gem(49, 38)}</g>`
        },
    })
}
