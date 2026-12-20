import type { AdventureParty } from "../Party/AdventureParty"
import type { Game } from "../../../scenes/Game"
import { AdventureHealthPotion } from "./AdventureHealthPotion"

export function allyLabel(name: string, id: string) {
    return name[0].toUpperCase() + name.slice(1) + (id.startsWith("npc:") ? ` #${id.slice(4)}` : "")
}

export function potionTarget(game: Game, party: AdventureParty, x: number, y: number, portrait?: string) {
    const rect = game.game.canvas.getBoundingClientRect(),
        c = game.cameras.main
    const center = c.worldView
    let best = Infinity,
        result
    for (const row of party.view?.rows ?? []) {
        if (portrait && row.id !== portrait) continue
        const u = party.ally(row.id)
        if (!u || (!portrait && !u.visible)) continue
        const left = rect.left + ((u.x - center.x) * rect.width) / center.width
        const top = rect.top + ((u.y - center.y) * rect.height) / center.height
        const radius = Math.max(23, (29 * rect.width) / center.width)
        const distance = Math.hypot(x - left, y - top)
        if (!portrait && (distance > radius || distance >= best)) continue
        best = distance
        const amount = u.active && AdventureHealthPotion.amount(u.health, u.maxHealth)
        const hint = amount ? `Curar ${allyLabel(u.name, u.id)} · +${Math.ceil(amount)} PV` : u.active && u.health > 0 ? "Vida cheia" : "Aliado caído"
        result = { id: u.id, left, top, radius, hint, valid: !!amount, visible: u.visible }
    }
    return result
}
