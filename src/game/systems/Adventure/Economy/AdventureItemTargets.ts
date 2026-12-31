import type { AdventureParty } from "../Party/AdventureParty"
import type { Game } from "../../../scenes/Game"
import { AdventureHealthPotion } from "./AdventureHealthPotion"
import { characterDisplayName } from "../../../creature/CharacterDisplayName"

export function allyLabel(name: string, id: string) {
    return characterDisplayName(name) + (id.startsWith("npc:") ? ` #${id.slice(4)}` : "")
}

export function potionTarget(game: Game, party: AdventureParty, x: number, y: number, portrait?: string) {
    const rect = game.game.canvas.getBoundingClientRect(),
        c = game.cameras.main
    const center = c.worldView
    const radius = Math.max(23, (29 * rect.width) / center.width)
    let best = Infinity,
        result
    for (const row of party.view?.rows ?? []) {
        if (portrait && row.id !== portrait) continue
        const u = party.ally(row.id)
        if (!u || (!portrait && !u.visible)) continue
        const left = rect.left + ((u.x - center.x) * rect.width) / center.width
        const top = rect.top + ((u.y - center.y) * rect.height) / center.height
        const distance = Math.hypot(x - left, y - top)
        if (!portrait && (distance > radius || distance >= best)) continue
        best = distance
        const amount = u.active && AdventureHealthPotion.dose(u)
        const hint = amount && u.name === "abel" ? `Proteger Abel · +${Math.ceil(u.shieldGrant(amount))} de escudo` : amount ? `Curar ${allyLabel(u.name, u.id)} · +${Math.ceil(amount)} PV` : u.active && u.health > 0 ? "Vida cheia" : "Aliado caído"
        result = { id: u.id, left, top, radius, hint, valid: !!amount, visible: u.visible }
    }
    // A nearer enemy or a tie blocks the map gesture.
    if (!portrait) {
        for (const enemy of game.enemyTeam.getChildren()) {
            if (!enemy.active || !enemy.visible || enemy.alpha <= 0) continue
            const left = rect.left + ((enemy.x - center.x) * rect.width) / center.width
            const top = rect.top + ((enemy.y - center.y) * rect.height) / center.height
            if (Math.hypot(x - left, y - top) <= Math.min(radius, best)) return null
        }
    }
    return result
}
