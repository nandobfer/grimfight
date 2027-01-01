import { it, expect } from "vitest"
import { AdventureEconomy, type Access } from "../../src/game/systems/Adventure/Economy/AdventureEconomy"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { AdventureHealthPotion as Potion } from "../../src/game/systems/Adventure/Economy/AdventureHealthPotion"
import { economy } from "../../src/game/systems/Adventure/Economy/AdventureEconomyBalance"

const catalog = { components: () => ["bow"], completed: () => ["armor"], combinationResultFor: () => null }
it("comprar poção não desloca a identidade usada pelas luvas", () => {
    const next = (withPotion: boolean) => {
        const a = new AdventureEconomy(loot, new Map(), ["a"])
        const w = a.players.get("a")!
        w.gold = economy.complete.price * 2
        a.panels.set("a", "shop")
        if (withPotion) a.run("a", 1, { op: "buy", id: "potion" }, access)
        a.run("a", 2, { op: "buy", id: "complete0" }, access)
        return w.inventory.at(-1)
    }
    expect(next(true)).toEqual(next(false))
})
const loot = new AdventureLoot({ theme: "dark-dungeon", size: "medium", seed: 44, floor: 1 }, catalog)
const access: Access = { position: { x: 1, y: 1 }, place: (p) => p, near: () => true }

it("sorteia uma vez por fonte, em fluxo independente", () => {
    for (const source of ["common", "strong", "chest", "treasure"] as const) {
        let count = 0
        for (let i = 0; i < 10000; i++) if (loot.roll(source, String(i)).potion) count++
        expect(Math.abs(count / 10000 - economy.potion.chance[source])).toBeLessThan(0.01)
    }
    const a = new AdventureEconomy(loot, new Map(), ["a"])
    expect(a.reward("treasure", "chest:17", access)).toBe(true)
    expect(a.reward("treasure", "chest:17", access)).toBe(false)
    expect(a.market.ground.filter((d) => d.kind === "item" && d.item.key === Potion.key)).toHaveLength(1)
})

it("estoque compartilhado, posse, repetição e cura efetiva", () => {
    const a = new AdventureEconomy(loot, new Map(), ["a", "b"])
    const w = a.players.get("a")!,
        v = a.players.get("b")!
    w.gold = v.gold = 3 * economy.complete.price
    for (const id of ["a", "b"]) a.panels.set(id, "shop")
    const buy = { op: "buy", id: "potion" } as const
    for (const n of [1, 1, 2, 3]) a.run("a", n, buy, access)
    a.run("b", 1, buy, access)
    expect(w.inventory).toHaveLength(3)
    expect(w.gold).toBe(0)
    expect(v.gold).toBe(3 * economy.complete.price)
    const id = w.inventory[0].id
    const u = {
        active: true,
        health: 50,
        maxHealth: 100,
        heal(n: number) {
            this.health += n
        },
    }
    const ctx = { ...access, patient: (target?: string) => (target === "npc:1" ? u : undefined) }
    const drink = { op: "drink", id, target: "npc:1" } as const
    a.run("b", 2, drink, ctx)
    a.run("a", 4, { ...drink, target: "enemy" }, ctx)
    for (const [i, op] of (["sell", "equip", "drop", "combine"] as const).entries()) a.run("a", 5 + i, { op, id }, ctx)
    expect(w.inventory).toHaveLength(3)
    expect(u.health).toBe(50)
    a.run("a", 9, drink, ctx)
    a.run("a", 9, { ...drink, id: w.inventory[0].id }, ctx)
    expect(u.health).toBe(50 + 100 * economy.potion.heal)
    expect(w.inventory).toHaveLength(2)
    expect(v.inventory).toEqual([])
    for (const [i, hp] of [0, 100, 99].entries()) {
        u.health = hp
        a.run("a", 10 + i, { ...drink, id: w.inventory[0].id }, ctx)
        expect(w.inventory).toHaveLength(hp === 99 ? 1 : 2)
        expect(u.health).toBe(hp ? 100 : 0)
    }
    const abel = { name:"abel", active:true, health:100, maxHealth:100, shield:0, heal(n:number){ this.shield += n } }
    const last = { ...drink, id: w.inventory[0].id }
    const target = { ...access, patient: () => abel }
    a.run("a", 13, last, target)
    a.run("a", 14, last, target)
    expect(abel.health).toBe(abel.maxHealth)
    expect(abel.shield).toBe(abel.maxHealth * economy.potion.heal)
    expect(w.inventory).toHaveLength(0)
})
