import { expect, it, vi } from "vitest"
import { AdventureEconomy } from "../../src/game/systems/Adventure/Economy/AdventureEconomy"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
const config = { theme: "dark-dungeon", size: "small", seed: 12, floor: 1 } as const
const catalog = { components: () => ["bow"], completed: () => ["armor", "cloak"], combinationResultFor: () => null }
it("consome mortes vazias, mantém origens independentes e só posiciona recompensas físicas", () => {
    const loot = new AdventureLoot(config, catalog),
        a = new AdventureEconomy(loot, new Map(), ["host"])
    const cases = new Set<string>(),
        position = { x: 1, y: 1 },
        place = vi.fn(() => position)
    for (let n = 0; n < 100000 && cases.size < 12; n++) {
        const id = String(n),
            { gold, keys, potion } = loot.roll("strong", id)
        const key = [!!gold, potion, keys.length ? (keys[0] === "bow" ? "component" : "complete") : "empty"].join(":")
        if (cases.has(key)) continue
        cases.add(key)
        place.mockClear()
        const before = a.market.ground.length,
            revision = a.revision
        const expected = Number(!!gold) + Number(potion) + keys.length
        expect(a.reward("strong", id, { position, place, near: () => true })).toBe(expected > 0)
        expect(a.reward("strong", id, { position, place, near: () => true })).toBe(false)
        expect(place).toHaveBeenCalledTimes(expected)
        expect(a.market.ground.length - before).toBe(expected)
        expect(a.revision - revision).toBe(Number(expected > 0))
        expect(a.consumed).toBe(cases.size)
    }
    expect(cases.size).toBe(12)
})
it("a ausência de moedas não desloca a cópia e o sorteio das luvas", () => {
    const collect = (gold: number) => {
        const loot = new AdventureLoot(config, catalog),
            a = new AdventureEconomy(loot, new Map(), ["host"])
        vi.spyOn(loot, "roll").mockReturnValue({ gold, keys: ["thiefsgloves"], potion: false })
        a.reward("common", "1:1", { position: { x: 1, y: 1 }, place: (p) => p, near: () => true })
        const item = a.market.ground.find((d) => d.kind === "item")!.item
        return [item, loot.gloves(item.id), loot.stock(), loot.king()]
    }
    expect(collect(0)).toEqual(collect(1))
})
