import { svg, repeat } from "./art.ts"
export function facade(color: string, trim: string, roof: string) {
    return `<path d="M7 85V28L48 14L89 28V85Z" fill="${color}" stroke="#100c17" stroke-width="4"/>
 ${repeat(7, (i) => `<path d="M8 ${32 + i * 7}h80m-${i % 2 ? 12 : 5} 0v7m-${i % 2 ? 55 : 69} 0v-7" stroke="#090512" opacity=".7"/>`)}
 <path d="M24 82V47Q24 23 48 23Q72 23 72 47V82Z" fill="url(#inside)" stroke="#130d16" stroke-width="8"/>
 <path d="M23 82V47Q23 23 48 23Q73 23 73 47V82" stroke="${trim}" stroke-width="4" fill="none"/>
 ${repeat(2, (i) => `<g transform="translate(${i ? 96 : 0}) scale(${i ? -1 : 1} 1)"><path d="M12 78V33H19V78" fill="${trim}" stroke="#170e1d" stroke-width="2"/><path d="M13 38V69" stroke="#fff" opacity=".4"/><path d="M9 36H21L24 30H7Z" fill="${trim}" stroke="#241421"/></g>`)}${roof}`
}
export function trader(skin: string, coat: string, head: string, beard: string) {
    return `<g stroke="#190e19" stroke-width="1.6" stroke-linejoin="round"><path d="M28 59L32 46L45 42H54L65 48L68 59Z" fill="${coat}"/><path d="M31 51L40 56L38 61H24Z" fill="${coat}"/><ellipse cx="39" cy="58" rx="5" ry="3" fill="${skin}"/><path d="M37 31Q48 21 59 31L57 44L48 49L39 44Z" fill="${skin}"/>${head}<path d="M38 39L43 44L48 42L54 44L58 38L57 50L51 56L48 54L46 58L38 50Z" fill="${beard}"/><path d="M40 35L46 37M50 37L56 35M44 47Q48 45 52 47" fill="none"/><path stroke="#fff3b5" stroke-width="2" d="M42 39h3M51 39h3"/><path d="M48 37L46 42H50" stroke="#632e23" fill="none"/></g>`
}
export function hand(skin: string, item: string) {
    return `<path d="M57 48L66 44L72 51L60 56Z" fill="${skin}" stroke="#1f101a" stroke-width="2"/>${item}<circle cx="68" cy="48" r="4" fill="${skin}" stroke="#361624"/>`
}
export function lock(metal: string) {
    return `<path d="M29 39H45V51L37 56L29 51Z" stroke="#211325" stroke-width="2" fill="${metal}"/><path d="M37 44v7" stroke="#241626" stroke-width="3"/><circle cx="37" cy="45" r="3" fill="#251727"/>`
}
import { roles, phases, type ArenaInteractives } from "../../../src/game/systems/Arena/ArenaInteractives.ts"

export function paint(
    set: ArenaInteractives,
    art: {
        shop: string
        tavern: string
        merchant: string
        tool: string
        box: string
        lid: string
        trim: string
        materials?: string
        counter?: string
        accessories?: string
        gesture?: (merchant: string, tool: string, angle: number, active: boolean) => string
        entrance?: (ambient: string, angle: number, active: boolean) => string
        slide?: (lid: string, open: number) => string
        wares?: string
        casks?: string
        ambient: (t: number) => string
    },
) {
    const pieces: Record<string, Buffer> = {}
    const defs = `<defs>
 <linearGradient id="wood" x2="0" y2="1"><stop stop-color="#dc9250"/><stop offset=".24" stop-color="#8e4727"/><stop offset="1" stop-color="#341c21"/></linearGradient>
 <linearGradient id="iron"><stop stop-color="#2d2937"/><stop offset=".38" stop-color="#a9b3bc"/><stop offset=".6" stop-color="#525367"/><stop offset="1" stop-color="#242330"/></linearGradient>
 <radialGradient id="inside"><stop stop-color="${set.shop.accent}"/><stop offset="1" stop-color="#160e18"/></radialGradient></defs>`
    const shadow = '<ellipse cx="48" cy="86" rx="47" ry="9" fill="#09040d" opacity=".86"/>'
    const c = set.shop.accent
    const barrel = `<g stroke="#190f12" stroke-width="1.4"><path d="M1 0Q-3 10 1 20Q9 24 17 20Q21 10 17 0Z" fill="${art.casks ?? "url(#wood)"}"/><ellipse cx="9" rx="8" ry="3" fill="${art.trim}"/><path d="M5 3L5 21M12 3V21"/><path d="M0 5Q9 9 18 5M0 15Q9 19 18 15" stroke="url(#iron)" stroke-width="3"/></g>`
    const opening = "M26 83V48Q26 25 48 25Q70 25 70 48V83Z"
    const counter = `<path d="M10 66H86L82 87H14Z" fill="url(#wood)" stroke="#160d16" stroke-width="3"/><path d="M7 68L15 60H81L89 68V72H7Z" fill="${art.trim}" stroke="#25151b" stroke-width="2"/><path d="M9 68H87M14 85H82" stroke="${c}"/><path d="M19 73V85M74 73V85" stroke="url(#iron)" stroke-width="5"/>`
    const coins = repeat(
        11,
        (i) =>
            `<ellipse cx="${17 + (i % 4) * 3}" cy="${66 - Math.floor(i / 4) * 2}" rx="4" ry="1.8" fill="#ffc635" stroke="#943a11"/><path d="M${14 + (i % 4) * 3} ${65 - Math.floor(i / 4) * 2}h5" stroke="#fffcac"/>`,
    )
    const bases = {
        shop: shadow + art.shop + (art.counter ?? counter) + coins,
        tavern: shadow + art.tavern + (art.accessories ?? `<g transform="translate(5 66)">${barrel}</g><g transform="translate(72 68) scale(.92)">${barrel}</g>`),
        chest: `<ellipse cx="37" cy="63" rx="36" ry="8" fill="#080510" opacity=".88"/>${art.box}<path d="M7 43L13 31H61L67 43Z" stroke="${art.trim}" stroke-width="3" fill="url(#inside)"/>`,
    }
    for (const role of roles) {
        const p = set[role]
        const frame = (body: string) => svg(p.size, p.size, defs + (art.materials ?? "") + body)
        pieces[p.base] = frame(bases[role] + (role === "shop" ? (art.wares ?? "") : ""))
        for (const state of role === "chest" ? (["active"] as const) : (["idle", "active"] as const)) {
            p[state].forEach((name, i) => {
                const angle = (i * Math.PI * 2) / phases,
                    t = Math.sin(angle),
                    action = state === "active",
                    lift = action ? 0.8 + t * 0.2 : 0
                if (role === "shop" && art.gesture) pieces[name] = frame(art.gesture(art.merchant, art.tool, angle, action))
                else if (role === "shop")
                    pieces[name] = frame(
                        `<g transform="translate(0 ${t * 1.25}) rotate(${t * 2} 48 58)">${art.merchant}<g transform="rotate(${lift * 44 + t * 4} 58 52)">${art.tool}</g></g>${action ? `<path d="M8 68H88V72H8Z" fill="${c}" stroke="#fff8cb" stroke-width="2"/>` : ""}`,
                    )
                if (role === "tavern" && art.entrance) pieces[name] = frame(art.entrance(art.ambient(t), angle, action))
                else if (role === "tavern")
                    pieces[name] =
                        frame(`${art.ambient(t)}${action ? `<path d="${opening}" stroke="${c}" stroke-width="4" fill="${c}" fill-opacity=".23"/><path d="M39 51L48 59L57 51M39 60L48 68L57 60" fill="none" stroke="#fff9cf" stroke-width="4"/>` : ""}
 <g transform="rotate(${t * (action ? 9 : 4)} 21 25)"><path d="M21 24V38" stroke="url(#iron)" stroke-width="4"/><circle cx="21" cy="44" r="15" fill="#341a14" stroke="url(#gold)" stroke-width="3"/><path d="M26 41Q39 41 26 50" stroke="#ffedbd" stroke-width="3" fill="none"/><path d="M14 39H26V52H14Z" fill="#e98c19" stroke="#fff6cc" stroke-width="2"/><path d="M18 42V49M22 42V49" stroke="#ffe07b"/><path d="M14 39Q13 35 18 36Q20 32 24 36Q29 36 26 39Z" fill="white"/></g>`)
                if (role === "chest") {
                    const open = i / (phases - 1)
                    pieces[name] = frame(art.slide?.(art.lid, open) ??
                        `<g transform="translate(0 ${-open * 4}) scale(1 ${1 - open * 0.36})">${art.lid}</g>${open > 0.65 ? `<ellipse cx="37" cy="38" rx="20" ry="5" fill="${c}" opacity=".7"/>` : ""}`,
                    )
                }
            })
        }
    }
    return pieces
}
