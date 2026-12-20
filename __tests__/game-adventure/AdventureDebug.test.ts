import { it, expect } from "vitest"
import { AdventureEconomy, requestValid, type Action } from "../../src/game/systems/Adventure/Economy/AdventureEconomy"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { economy } from "../../src/game/systems/Adventure/Economy/AdventureEconomyBalance"
import { restore } from "../../src/game/systems/Adventure/Economy/AdventureInventory"
import { AdventurePersistence, AdventureRoster, validate } from "../../src/game/systems/Adventure/Expedition/AdventurePersistence"

const catalog = { components: () => ["bow", "vest"], completed: () => ["armor", "thiefsgloves", "blade"], combinationResultFor: () => null }
const config = { floor: 2, seed: 42, size: "medium", theme: "dark-dungeon" } as const
const loot = new AdventureLoot(config, catalog)
const access = { position: { x: 0, y: 0 }, near: () => true, place: () => undefined }
it("autoriza a mochila pessoal, rejeita replay, preserva mercado e a sequência normal", () => {
    const make = () => new AdventureEconomy(loot, new Map(), ["host", "guest"])
    const a = make(),
        reference = make(),
        guest = a.players.get("guest")!
    const run = (seq: number, op: Action["op"] = "spawn", id = "armor") => a.run("guest", seq, { op, id }, access)
    expect(requestValid({ op: "spawn", id: "armor", player: "host" } as Action)).toBe(false)
    run(1)
    run(2, "debug", "")
    run(3, "spawn", "artifact")
    expect(guest.inventory).toEqual([])
    run(4)
    run(4)
    run(3)
    expect(guest.inventory).toHaveLength(1)
    for (let n = 1; n < economy.capacity; n++) run(4 + n)
    expect(run(4 + economy.capacity)).toBe("Mochila cheia.")
    expect(guest.gold).toBe(0)
    expect(guest.equipped).toEqual([])
    expect(restore(a.carry(), catalog).get("guest")!.inventory).toHaveLength(economy.capacity)
    expect(a.players.get("host")!.inventory).toEqual([])
    for (const e of [a, reference]) e.reward("treasure", "one", access)
    expect(a.market).toEqual(reference.market)
})
it("persiste somente gastos do checkpoint, com revisão e renovação na descida", () => {
    const db = new Map<string, string>()
    const storage = new AdventurePersistence(catalog, {
        getItem: (k) => db.get(k) ?? null,
        setItem: (k, v) => db.set(k, v),
        removeItem: (k) => db.delete(k),
    })
    const r = new AdventureRoster()
    r.seat("laherce").wallet.inventory.push({ id: "i2", key: "thiefsgloves" })
    storage.write(undefined, r.snapshot(config, []))
    const first = new AdventureRoster(storage.read()),
        other = new AdventureRoster(storage.read())
    first.consume("i7", catalog, storage)
    first.consume("i2~0", catalog, storage)
    expect(storage.read()!.spent).toEqual(["i2~0"])
    expect(() => other.consume("i2~1", catalog, storage)).toThrow(/aba/)
    expect(() => validate({ ...first.saved!, spent: ["i2~2"] }, catalog)).toThrow()
    expect(first.snapshot({ ...config, floor: config.floor + 1 }, []).spent).toBeUndefined()
})
