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
it.each([0, 1, 2])("recupera todas as devoluções com %i posições livres na entrada", (spaces) => {
    const a = new AdventureEconomy(loot, new Map(), ["host"])
    const bag = a.players.get("host")!.inventory
    bag.push(...Array.from({ length: economy.capacity - 1 }, (_, i) => ({ key: "bow", id: `i${100+i}` })))
    const pending = [{ ...item, id: "i3" }, { ...item, id: "i4" }]
    const extra = { ...item, id: "i2" }
    a.restoreReturns("host", pending, [item, extra], {
        ...access, place: (_, ground) => ground.length < spaces ? { x: ground.length, y: 1 } : undefined,
    })
    expect(bag.at(-1)).toEqual(item)
    expect(a.pendingReturns()).toEqual([...pending, extra])
    expect(a.market.ground).toHaveLength(spaces)
    if(!spaces){
        a.market.ground.push({id:'coins',x:1,y:1,kind:'gold',amount:1})
        a.run('host',1,{op:'use',id:'coins'},access)
        expect(a.market.ground).toHaveLength(1)
    }
    const first = a.market.ground[0]
    const use = (seq: number, id: string) => a.run("host", seq+1, { op: "use", id }, access)
    expect(use(1, first.id)).toContain("cheia")
    expect(a.pendingReturns()).toEqual([...pending, extra])
    bag.splice(0, 3)
    use(2, first.id)
    use(3, first.id)
    expect(a.pendingReturns()).toEqual([pending[1], extra])
    use(4, a.market.ground[0].id)
    use(5, a.market.ground[0].id)
    expect(a.pendingReturns()).toEqual([])
    expect(bag.slice(-3)).toEqual([...pending, extra])
})
