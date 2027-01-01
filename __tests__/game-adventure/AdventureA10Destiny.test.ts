import { expect, it, vi } from "vitest"
import { AdventureEconomy } from "../../src/game/systems/Adventure/Economy/AdventureEconomy"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { restore, transfer } from "../../src/game/systems/Adventure/Economy/AdventureInventory"
import { SORITA_DROP_ROLLS } from "../../src/game/creature/classes/SoritaDice"
import {maxOfRolls} from '../../src/game/tools/Destiny'

const config = { theme: "dark-dungeon", size: "small", floor: 1, seed: 42 } as const
const catalog = {
    components: () => ["sword"],
    completed: () => ["deathblade", "guinsoo", "thiefsgloves"],
    artifacts: () => ["sinergizer", "dawncore"],
    combinationResultFor: () => null,
}
const access = { near: () => true, position: { x: 100, y: 100 }, place: () => ({ x: 90, y: 100 }) }
const loot = new AdventureLoot(config, catalog)
const create = () => new AdventureEconomy(loot, new Map(), ["a", "b"])

it.each([5,6])('Sorita recebe um único artefato com o maior de %i resultados',n=>{
    const economy=create(),values=[...Array(n-1).fill(1),100]
    const roll=vi.fn(()=>maxOfRolls(n,()=>values.shift()!))
    expect(economy.destiny('npc:1:king',roll,access)?.item?.key).toBe('dawncore')
    expect(economy.destiny('npc:1:king',roll,access)).toBeUndefined()
    expect(roll).toHaveBeenCalledOnce()
    expect(values).toEqual([])
})

it("o chefe deixa uma única peça para o grupo, independente do artefato de Sorita", () => {
    const floor = { ...config, seed: 4 }
    const bossLoot = new AdventureLoot(floor, catalog)
    const a = new AdventureEconomy(bossLoot, new Map(), ["a", "b"])
    const bonus = a.destiny("npc:1:king", () => 100, access)?.item
    a.prize(access.position)
    a.prize(access.position)
    expect(a.market.ground).toMatchObject([
        { kind: "item", item: bonus },
        { kind: "item", item: { key: "dawncore" } },
    ])
    expect(a.market.ground[1].id).not.toBe(a.market.ground[0].id)
    expect(new AdventureLoot(floor, catalog).king()).toBe("dawncore")
    const unsupported = { ...catalog, artifacts: () => ["sinergizer"] }
    expect(catalog.completed()).toContain(new AdventureLoot(floor, unsupported).king())
})
it("Sorita: um prêmio por instância e morte, com coleta compartilhada e retomada", () => {
    const a = create(),
        roll = vi.fn(() => 100)
    const reward = a.destiny("npc:1:king", roll, access)
    expect(reward?.item?.key).toBe("dawncore")
    const b = create()
    b.resume(JSON.parse(JSON.stringify(a.snapshot())))
    expect(b.destiny("npc:1:king", roll, access)).toBeUndefined()
    expect(roll).toHaveBeenCalledOnce()
    const id = b.market.ground[0].id
    for (const player of ["a", "b"]) b.run(player, 1, { op: "use", id }, access)
    expect(b.players.get("a")?.inventory).toEqual([reward?.item])
    expect(b.players.get("b")?.inventory).toEqual([])
    b.run("a", 2, { op: "bag", id: "" }, access)
    b.run("a", 3, { op: "equip", id: reward!.item!.id }, access)
    expect(restore(b.carry(), catalog).get("a")?.equipped).toEqual([reward?.item])
    expect(b.destiny("npc:2:king", roll, access)?.item?.id).not.toBe(reward?.item?.id)
    expect(transfer(catalog, [reward!.item!], { id: "i2", key: "sword" }).kind).toBe("equip")
})
it("os três conjuntos de prêmios preservam loja, sequência de loot e luvas", () => {
    const a = create(),
        b = create()
    for (const [name, faces] of Object.entries(SORITA_DROP_ROLLS))
        for (const face of faces) {
            const item = b.destiny(String(face), () => face, access)?.item
            const pool = name === "component" ? catalog.components() : name === "completed" ? catalog.completed() : ["dawncore"]
            expect(pool).toContain(item?.key)
        }
    expect(b.destiny("miss", () => 1, access)?.item).toBeUndefined()
    expect(b.market.offers).toEqual(a.market.offers)
    const n = b.market.ground.length
    for (const e of [a, b]) e.reward("treasure", "chest:1", access)
    expect(b.market.ground.slice(n)).toEqual(a.market.ground)
    expect(loot.gloves("i" + a.snapshot().serial)).toEqual(loot.gloves("i" + b.snapshot().serial))
})
it("um chão lotado preserva a cópia na fila", () => {
    const a = create(),
        b = create()
    const reward = a.destiny("king", () => 100, { ...access, place: () => undefined })
    b.resume(a.snapshot())
    expect(b.pendingReturns()).toEqual([reward?.item])
    expect(b.market.ground).toHaveLength(0)
})
