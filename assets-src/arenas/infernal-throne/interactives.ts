import { facade, hand, lock, paint, trader } from "../shared/interactives.ts"
import { repeat } from "../shared/art.ts"
import { palace } from "../../../src/game/systems/Arena/themes/InfernalThrone.ts"
const basalt = "#302135",
    rim = "#893a2c"
const spikes = repeat(
    2,
    (i) =>
        `<g transform="translate(${i * 96}) scale(${i ? -1 : 1} 1)"><path d="M6 53L1 12L15 28L26 14L22 46L15 63Z" fill="${basalt}" stroke="#ae5539" stroke-width="2"/><path d="M6 24L16 38L21 26L15 53Z" fill="#ff4712"/></g>`,
)
const seams = repeat(5, (i) => `<path d="M${13 + i * 11} 48l4 4 -4 7" fill="none" stroke="#ff6613" stroke-width="2"/>`)
export const infernalArt = () =>
    paint(palace.interactives, {
        trim: rim,
        casks: "url(#rock)",
        shop:
            facade(basalt, rim, spikes) +
            `<ellipse cx="48" cy="48" rx="27" ry="22" fill="url(#fire)"/><path d="M22 61V38M74 61V38" stroke="#ff7621" stroke-width="4"/>`,
        wares: `<path d="M36 85H65L57 78L63 73L76 72L82 63H29L38 72L44 73L46 78Z" fill="url(#iron)" stroke="#100d19" stroke-width="2"/>`,
        tavern:
            facade(
                "#1c1226",
                rim,
                `<path d="M4 60L14 29L48 9L82 29L92 60L72 38L48 24L24 38Z" fill="${basalt}" stroke="#ae5033" stroke-width="3"/>` + spikes,
            ) +
            `<path d="M32 80V49L48 31L64 49V80Z" stroke="#ff7124" stroke-width="3" fill="#340f1a"/><path d="M38 48V79M48 37V79M58 48V79" stroke="#9b331e" stroke-width="4"/>`,
        merchant: trader(
            "#d74724",
            "#2e1521",
            '<path d="M41 34Q29 27 32 16L43 25L48 21L54 25L66 16Q67 27 56 34L49 31Z" fill="url(#gold)"/>',
            "#30131c",
        ),
        tool: hand(
            "#a8321a",
            '<path d="M68 54V30" stroke="#713725" stroke-width="5"/><path d="M57 24H79V36H57Z" fill="url(#iron)" stroke="#ff6c17" stroke-width="2"/>',
        ),
        box: `<path d="M6 37L68 37L63 64H11Z" fill="${basalt}" stroke="${rim}" stroke-width="4"/>${seams}`,
        lid: `<path d="M6 43L3 19L17 27L27 20H47L57 27L71 19L68 43Z" fill="url(#rock)" stroke="${rim}" stroke-width="3"/><path d="M9 31L23 38L37 29L51 38L65 31M7 43H67" fill="none" stroke="#ff7218" stroke-width="3"/>${lock("#ffae4a")}`,
        ambient: (t) =>
            `<ellipse cx="48" cy="74" rx="20" ry="${18 + t * 4}" fill="url(#fire)"/>` +
            repeat(6, (i) => `<circle cx="${36 + i * 5}" cy="${54 + (i % 3) * 8 + t * 6}" r="1.6" fill="#ffdd61"/>`),
    })
