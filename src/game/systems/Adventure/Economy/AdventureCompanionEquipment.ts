import type { Access, Ground } from "./AdventureEconomy"
import type { Copy } from "./AdventureInventory"
import { economy } from "./AdventureEconomyBalance"

export class AdventureCompanionEquipment {
    constructor(public equipped: Copy[] = []) {}

    // Stage every position before removing the companion or modifying the bag.
    plan(bag: Copy[], ground: Ground[], access: Access, pending: Copy[] = []) {
        const returned = this.equipped.slice(0, economy.capacity - bag.length)
        const drops: Ground[] = []
        for (const item of [...pending, ...this.equipped.slice(returned.length)]) {
            const point = access.place(access.position, [...ground, ...drops])
            if (!point) return
            drops.push({ x: point.x, y: point.y, kind: "item", item, id: "return:" + item.id })
        }
        return { returned, drops }
    }
}
