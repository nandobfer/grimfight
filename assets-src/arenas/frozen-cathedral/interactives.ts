import { facade, hand, lock, paint, trader } from "../shared/interactives.ts"
import { repeat } from "../shared/art.ts"
import { cathedral } from "../../../src/game/systems/Arena/themes/FrozenCathedral.ts"
const ice = "#66c5ec",
    silver = "#e2fcff"
const gothic = `<path d="M3 49L12 9L19 27L48 8L77 27L84 9L93 49L77 38L48 19L19 38Z" fill="#497397" stroke="${silver}" stroke-width="2"/>`
const shard = '<path d="M0 0L-6 -14L1 -26L7 -13Z" fill="#339fe9" stroke="#ddffff"/><path d="M0 0L1 -26L7 -13Z" fill="#9fffff"/>'
export const frozenArt = () =>
    paint(cathedral.interactives, {
        trim: "#6784a7",
        shop: facade("#283955", ice, gothic),
        wares:
            `<path d="M12 72H84L82 87H14Z" fill="#394963" stroke="#9dbddb"/><path d="M13 79H83M34 72V79M54 79V87M67 72V79" stroke="#151831" stroke-width="2"/>` +
            repeat(4, (i) => `<g transform="translate(${54 + i * 8} 67) rotate(${i * 12 - 16}) scale(${i % 2 ? 0.65 : 0.44})">${shard}</g>`),
        tavern:
            facade(
                "#313b59",
                silver,
                gothic + repeat(11, (i) => `<path d="M${5 + i * 8} ${35 - Math.min(i, 10 - i) * 4}h8l-5 ${(i % 3) * 4 + 6}Z" fill="${ice}"/>`),
            ) +
            `<path d="M30 81V47L48 27L66 47V81Z" fill="#3341a2" stroke="#abdffe" stroke-width="2"/><path d="M48 29V80M31 47L65 73M65 47L31 73M31 61H65" stroke="${silver}" stroke-width="2"/>`,
        merchant: trader("#efc5ac", "#394991", '<path d="M34 41L37 25L48 17L59 25L62 41L48 29Z" fill="#4598bd" stroke="#deffff"/>', "#ece8dc"),
        tool: hand("#ddc3b1", `<g transform="translate(68 46) scale(.78)">${shard}</g>`),
        box: `<path d="M6 40H68L63 59L55 65H18L11 60Z" fill="#276fae" stroke="${silver}" stroke-width="2"/><path d="M11 45L19 62L31 47L43 63L61 45L54 62H20Z" fill="${ice}"/>`,
        lid: `<path d="M6 43V32L20 20H54L68 32V43Z" stroke="${silver}" stroke-width="3" fill="${ice}"/><path d="M7 33L21 22L28 34L36 21L46 34L53 21L67 33Z" fill="${silver}"/><path d="M6 42H68" stroke="#385187" stroke-width="5"/>${lock(silver)}`,
        ambient: (t) => `<path d="M48 39L60 55L48 68L36 55Z" fill="#95ffff" opacity="${0.64 + t * 0.3}"/>`,
    })
