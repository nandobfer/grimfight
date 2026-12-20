import { it, expect } from "vitest"
import { AdventureCompanionEquipment } from "../../src/game/systems/Adventure/Economy/AdventureCompanionEquipment"
import { AdventureEconomy } from "../../src/game/systems/Adventure/Economy/AdventureEconomy"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { economy } from "../../src/game/systems/Adventure/Economy/AdventureEconomyBalance"

const loot = new AdventureLoot(
    { theme: "dark-dungeon", size: "medium", seed: 44, floor: 1 },
    { components: () => ["bow"], completed: () => ["armor"], combinationResultFor: () => null },
)
const item = { key: "armor", id: "i1" }
const n = new AdventureCompanionEquipment()
const access = {
    position: { x: 1, y: 1 },
    place: () => ({ x: 1, y: 1 }),
    near: () => true,
    companion: (id: string) => (id === "npc:1" ? n : undefined),
}
it("equipa uma instância, recusa outro humano, substituto e mochila cheia e resolve a disputa", () => {
    const a = new AdventureEconomy(loot, new Map(), ["host", "guest"])
    const w = a.players.get("host")!,
        v = a.players.get("guest")!
    for (const id of a.players.keys()) a.panels.set(id, "bag")
    v.inventory.push(item)
    const equip = { op: "equip", id: item.id, target: "npc:1" } as const
    a.run("guest", 1, { ...equip, target: "host" }, access)
    a.run("guest", 2, { ...equip, target: "npc:2" }, access)
    expect(v.inventory).toEqual([item])
    a.run("guest", 3, equip, access)
    expect(v.inventory).toEqual([])
    expect(n.equipped).toEqual([item])
    const remove = { ...equip, op: "remove" } as const
    w.inventory = Array.from({ length: economy.capacity }, (_, i) => ({ id: `i${i + 2}`, key: "armor" }))
    expect(a.run("host", 1, remove, access)).toContain("cheia")
    expect(n.equipped).toEqual([item])
    w.inventory.pop()
    a.run("host", 2, remove, access)
    a.run("guest", 4, remove, access)
    expect(w.inventory.at(-1)).toEqual(item)
    expect(n.equipped).toEqual([])
    expect(v.inventory).toEqual([])
})
it("reserva espaço para a devolução inteira antes de alterar a formação", () => {
    const gear = new AdventureCompanionEquipment([item, { ...item, id: "i2" }])
    const bag = Array(economy.capacity - 1).fill({ key: "bow", id: "i3" })
    expect(gear.plan(bag, [], { ...access, place: () => undefined })).toBeUndefined()
    expect(gear.equipped).toHaveLength(2)
    const plan = gear.plan(bag, [], access)!
    expect(plan.returned).toEqual([item])
    expect(plan.drops).toMatchObject([{ item: { id: "i2" } }])
    expect(gear.plan([], [], access)?.drops).toEqual([])
})
it("reserva o chão da entrada para pendências e excedentes de dispensas na retomada", () => {
    const pending = [{ ...item, id: "i3" }]
    const gear = new AdventureCompanionEquipment([item, { ...item, id: "i2" }])
    const bag = Array(economy.capacity - 1).fill({ key: "bow", id: "i4" })
    const plan = gear.plan(bag, [], { ...access, place: (_, ground) => ({ x: ground.length, y: 1 }) }, pending)!
    expect(plan.returned).toEqual([item])
    expect(plan.drops).toMatchObject([{ x: 0, item: pending[0] }, { x: 1, item: { id: "i2" } }])
    expect(gear.plan(bag, [], { ...access, place: (_, ground) => ground.length ? undefined : access.position }, pending)).toBeUndefined()
    expect(gear.equipped).toHaveLength(2)
    expect(pending).toHaveLength(1)
})
