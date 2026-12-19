import { facade, hand, lock, paint, trader } from "../shared/interactives.ts"
import { repeat } from "../shared/art.ts"
import { dungeon } from "../../../src/game/systems/Arena/themes/DarkDungeon.ts"
const oak = "url(#wood)",
    iron = "url(#iron)"
export const dungeonArt = () =>
    paint(dungeon.interactives, {
        trim: "#ae703a",
        wares: `<path d="M61 65V59L65 56V50H70V56L74 59V65Z" fill="#6b9948" stroke="#252115" stroke-width="2"/><path d="M62 60H71M65 52H70" stroke="#ffffa2" stroke-width="2"/><path d="M36 74H60L58 85H38Z" fill="#402020" stroke="#f6aa58"/><circle cx="48" cy="79" r="4" fill="#ffe96d"/>`,
        shop: facade(
            "#554644",
            oak,
            repeat(7, (i) => `<path d="M${6 + i * 12} 30l4 -14h11l-3 14q-6 8 -12 0" fill="${i % 2 ? "#ffcf84" : "#b42d20"}" stroke="#3a1917"/>`),
        ),
        tavern: facade(
            "#615651",
            "#908676",
            `<path d="M3 34L48 9L93 34L88 41L48 22L7 41Z" fill="${oak}" stroke="#2b1613" stroke-width="3"/><path d="M29 79V48Q48 21 67 48V79Z" fill="${oak}"/><path d="M35 44V78M42 39V78M49 36V78M56 39V78M63 44V78M32 57H64M32 72H64" stroke="#371b1a" stroke-width="2"/><circle cx="56" cy="63" r="3" fill="#ffcf77"/>`,
        ),
        merchant: trader(
            "#e9a265",
            "#692725",
            '<path d="M35 34Q35 21 47 21L62 26L59 34Q48 30 35 34Z" fill="#ae3428"/><path d="M38 31L57 30" stroke="#ffcd59" stroke-width="3"/>',
            "#48251c",
        ),
        tool: hand("#eca871", '<circle cx="68" cy="41" r="6" fill="url(#gold)" stroke="#ffe596" stroke-width="2"/>'),
        box: `<rect x="7" y="38" width="60" height="25" rx="3" fill="${oak}" stroke="#140e15" stroke-width="3"/><path d="M9 50H65M9 57H65" stroke="#341611"/><path d="M17 43V62M57 43V62" stroke="${iron}" stroke-width="7"/>`,
        lid: `<path d="M6 43V32Q6 20 17 20H57Q68 20 68 32V43Z" fill="${oak}" stroke="#28191c" stroke-width="3"/><path d="M7 31H67M7 38H67" stroke="#593019"/><path d="M17 21V43M57 21V43M6 42H68" stroke="${iron}" stroke-width="6"/>${repeat(4, (i) => `<circle cx="${i % 2 ? 57 : 17}" cy="${i < 2 ? 27 : 41}" r="1.6" fill="#fff5b0"/>`)}${lock("url(#gold)")}`,
        ambient: (t) => `<path d="M78 59q${t * 7} -6 0 -16" stroke="#fff4cf" fill="none" stroke-width="3" opacity=".65"/>`,
    })
