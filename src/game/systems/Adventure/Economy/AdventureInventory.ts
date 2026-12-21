import { applyItemTransfer, planItemTransfer, type ItemTransferRules } from "../../Items/ItemTransfer"
import type { Catalog } from "./AdventureLoot"
import { humanLimit } from '../Party/PartyLimits'
import { economy } from "./AdventureEconomyBalance"
import { AdventureHealthPotion } from "./AdventureHealthPotion"

export type Copy = { id: string; key: string }
import {artifacts} from './AdventureArtifacts'
export const supportedItems = (catalog: Catalog) => new Set([...catalog.components(), ...catalog.completed(),...artifacts(catalog)])
export type Wallet = { playerId: string; gold: number; inventory: Copy[]; equipped: Copy[] }
export function transfer(catalog: Catalog, equipped: Copy[], item: Copy, commit?: (result: Copy[]) => void, resultId = "preview") {
    if (item.key === AdventureHealthPotion.key) return { kind: "reject", reason: "consumable" } as const
    const rules: ItemTransferRules<Copy> = {
        isComponent: (i) => catalog.components().includes(i.key),
        isThiefsGloves: (i) => i.key === "thiefsgloves",
        isThiefsGlovesKey: (k) => k === "thiefsgloves",
        combine: (a, b) => catalog.combinationResultFor(a.key, b.key),
    }
    const items = new Set(equipped)
    const owner = { items, detachItem: (i: Copy) => items.delete(i), attachItem: (i: Copy) => items.add(i), refreshStats: () => {} }
    const plan = planItemTransfer(item, undefined, owner, rules)
    if (commit && (plan.kind === "equip" || plan.kind === "merge")) {
        applyItemTransfer(item, undefined, owner, plan, {
            bag: new Set([item]),
            createItem: (key) => ({ id: resultId, key }),
            destroyItem: () => {},
            refresh: false,
        })
        commit([...items])
    }
    return plan
}
export type AdventureEconomyCarryDTO = { version: 1; players: Wallet[] }
export type Carry = AdventureEconomyCarryDTO
export function restore(data: Carry, catalog: Catalog, seen = new Set<string>()) {
    const players = new Map<string, Wallet>()
    if (data?.version !== 1 || !Array.isArray(data.players) || !data.players.length || data.players.length > humanLimit) throw Error("Expedição inválida")
    const keys = new Set(supportedItems(catalog))
    keys.add(AdventureHealthPotion.key)
    for (const p of data.players) {
        if (
            !p ||
            typeof p.playerId !== "string" ||
            !p.playerId ||
            players.has(p.playerId) ||
            !Number.isSafeInteger(p.gold) ||
            p.gold < 0 ||
            !Array.isArray(p.inventory) ||
            p.inventory.length > economy.capacity ||
            !Array.isArray(p.equipped)
        )
            throw Error("Inventário inválido")
        const copy = ({ id, key }: Copy) => {
            const format = key === AdventureHealthPotion.key ? /^p[1-9]\d{0,15}$/ : /^i[1-9]\d{0,15}$/
            if (typeof id !== "string" || !format.test(id) || seen.has(id) || !keys.has(key)) throw Error("Item inválido")
            seen.add(id)
            return { id, key }
        }
        const equipped: Copy[] = []
        for (const item of p.equipped) {
            if (transfer(catalog, equipped, item).kind !== "equip") throw Error("Equipamento inválido")
            equipped.push(copy(item))
        }
        players.set(p.playerId, { playerId: p.playerId, gold: p.gold, inventory: p.inventory.map(copy), equipped })
    }
    return players
}
