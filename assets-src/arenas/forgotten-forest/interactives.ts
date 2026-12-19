import { facade, hand, lock, paint, trader } from "../shared/interactives.ts"
import { repeat } from "../shared/art.ts"
import { forest } from "../../../src/game/systems/Arena/themes/ForgottenForest.ts"
const moss = (x: number, y: number, n: number) =>
    repeat(
        n,
        (i) =>
            `<ellipse cx="${x + i * 4}" cy="${y + Math.cos(i * 3) * 2}" rx="5" ry="${4 + (i % 4)}" fill="${["#3e6525", "#708f29", "#94b346"][i % 3]}" stroke="#324819"/>`,
    )
const roots = repeat(
    2,
    (i) =>
        `<g transform="translate(${96 * i}) scale(${i ? -1 : 1} 1)"><path d="M2 88Q16 65 5 21L34 12Q12 53 31 87L16 76Z" fill="url(#wood)" stroke="#201611" stroke-width="2"/><path d="M6 82Q24 59 11 22M28 82Q12 54 24 20" fill="none" stroke="#512b1d" stroke-width="3"/></g>`,
)
export const forestArt = () =>
    paint(forest.interactives, {
        trim: "#735029",
        shop: facade("#51341b", "#966031", roots + moss(6, 21, 22)),
        wares: moss(55, 71, 7),
        tavern:
            facade("#644221", "#a46331", roots) +
            `<path d="M3 37L47 6L93 35L85 41L47 21L11 42Z" fill="#352219" stroke="#805425" stroke-width="3"/><path d="M31 79V49Q47 28 65 49V79Z" fill="url(#wood)" stroke="#371912" stroke-width="3"/><circle cx="48" cy="53" r="9" fill="#ffcd52" stroke="#411a12" stroke-width="3"/><path d="M48 45V61M40 53H56" stroke="#482519" stroke-width="3"/>` +
            moss(6, 30, 6) +
            moss(68, 30, 6),
        merchant: trader(
            "#cea269",
            "#3e641b",
            '<path d="M34 39Q34 20 62 17L58 36L48 30Z" fill="#527621"/><path d="M40 30Q26 14 33 13L45 25Z" fill="#e69632"/>',
            "#953916",
        ),
        tool: hand("#d6a574", '<path d="M64 46Q57 28 77 24Q82 43 64 46" fill="#bbdb3d" stroke="#3c5a20"/>'),
        box:
            `<path d="M7 37H66L65 64L41 61L10 65Z" fill="url(#wood)" stroke="#321e14" stroke-width="3"/><path d="M13 53L59 50M13 58L61 56" stroke="#4f2b16" stroke-width="2"/><path d="M58 43Q48 56 68 66L57 62L48 66L54 58L50 50Z" fill="#785429" stroke="#271412" stroke-width="2"/>` +
            moss(10, 61, 4),
        lid: `<path d="M6 44L9 23L51 20L65 26L68 43Z" fill="url(#wood)" stroke="#2c1612" stroke-width="3"/><path d="M16 23V44M56 23V44M7 42H67" stroke="#605747" stroke-width="5"/>${moss(12, 26, 8) + moss(51, 30, 4) + lock("#ad8647")}`,
        ambient: (t) => repeat(5, (i) => `<circle cx="${39 + i * 9 + t * 3}" cy="${29 + i * 8 - t * 4}" r="1.6" fill="#eeff74"/>`),
    })
