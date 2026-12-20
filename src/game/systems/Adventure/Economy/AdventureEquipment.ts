import type { Creature } from "../../../creature/Creature"
import { CreatureAttributes } from "../../../creature/components/CreatureAttributes"
import { CREATURE_PROFILE_KEYS } from "../../../creature/CreatureProfile"
import type { Item } from "../../Items/Item"
import { ItemRegistry } from "../../Items/ItemRegistry"
import { transfer, type Copy } from "./AdventureInventory"
import type { AdventureLoot } from "./AdventureLoot"

export const labels = {
    attackDamage: "Dano de ataque",
    abilityPower: "Poder de habilidade",
    armor: "Armadura",
    attackSpeed: "Ataques/s",
    maxHealth: "Vida máxima",
    maxMana: "Mana máxima",
    manaPerSecond: "Mana/s",
    manaPerAttack: "Mana/ataque",
    manaOnHit: "Mana ao sofrer dano",
    critChance: "Crítico (%)",
    critDamageMultiplier: "Dano crítico (×)",
    lifesteal: "Roubo de vida (%)",
    armorPenetration: "Penetração (fração)",
}
export const statKeys = Object.keys(labels) as (keyof typeof labels)[]
export function stats(u: Creature) {
    return Object.fromEntries(statKeys.map((k) => [k, u[k]])) as Record<keyof typeof labels, number>
}
export type Stats = ReturnType<typeof stats>
export type Progress = Record<string, number>
const layer = (k: string) => ["guinsoo", "quicksilver", "strikersflail"].indexOf(k)
function ordered(list: Copy[]) {
    return [...list].sort((a, b) => layer(a.key) - layer(b.key) || a.key.localeCompare(b.key))
}
function compose(u: Creature, items: Item[]) {
    u.attributes.calculateStats()
    u.attributes.calculateSpeeds()
    for (const i of items) i.applyModifier(u)
    u.maxMana = Math.max(1, u.maxMana)
}
function make(u: Creature, i: Copy, preview: boolean, hits = 0) {
    const item = ItemRegistry.create(i.key, u.scene, true)
    item.id = i.id
    item.expedition = { hits, preview, spent: false, elapsed: 0 }
    if (i.id.includes("~")) item.temporarySource = "thiefsgloves"
    return item
}
// Only immutable profile values cross into a preview. No Phaser sprite, emitter or resource scope.
export function projectStats(u: Creature, list: Copy[], progress: Progress) {
    const sheet = Object.fromEntries(CREATURE_PROFILE_KEYS.map((k) => [k, u[k]])) as unknown as Creature
    const attributes = new CreatureAttributes(sheet)
    Object.defineProperties(sheet, {
        attributes: { value: attributes },
        attackDamage: { get: () => attributes.damage.effective },
        abilityPower: { get: () => attributes.power.effective },
    })
    sheet.addStatValue = attributes.addValue.bind(attributes)
    sheet.addStatPercent = attributes.addPercent.bind(attributes)
    sheet.health = 0
    compose(
        sheet,
        ordered(list).map((i) => make(u, i, true, progress[i.id])),
    )
    return stats(sheet)
}
export function preview(u: Creature, equipped: Copy[], item: Copy, hits: Progress) {
    let next: Copy[] | undefined, result: string | undefined
    if (equipped.some((i) => i.id === item.id)) next = equipped.filter((i) => i.id !== item.id)
    else {
        const plan = transfer(ItemRegistry, equipped, item, (r) => (next = r))
        if (plan.kind === "merge") result = plan.resultKey
    }
    return { result, stats: next && projectStats(u, next, hits) }
}

export class AdventureEquipment {
    private spent = new Set<string>()
    constructor(private loot: AdventureLoot) {}
    temporary(list: Copy[]) {
        return list[0]?.key === "thiefsgloves" ? this.loot.gloves(list[0].id) : []
    }
    sync(u: Creature, list: Copy[]) {
        const next = ordered([...list, ...this.temporary(list)]),
            old = [...u.items]
        if (old.length === next.length && old.every((i, n) => i.id === next[n].id)) return
        const fraction = u.health / u.maxHealth,
            mana = u.mana,
            shield = u.shield
        const items = next.map((i) => old.find((o) => o.id === i.id) ?? make(u, i, false))
        for (const i of old) {
            if (i.expedition?.spent) this.spent.add(i.id)
            if (!items.includes(i)) u.equipment.detach(i)
        }
        u.attributes.refresh(() => {
            for (const i of items) if (i.user === u) i.removeFrom(u)
            u.items.clear()
            for (const i of items) {
                i.expedition!.spent = this.spent.has(i.id)
                u.equipment.attach(i)
            }
            compose(u, items)
            u.health = fraction * u.maxHealth
            u.shield = shield
            u.mana = Math.min(mana, u.maxMana)
        })
        u.hud?.showHealth()
        u.hud?.showResource(u.mana, u.maxMana)
        u.hud?.showShield()
    }
}
