import { it, expect, vi } from "vitest"
import { AdventureAutosave } from "../../src/game/systems/Adventure/Expedition/AdventureAutosave"
import { AdventurePersistence, AdventureRoster } from "../../src/game/systems/Adventure/Expedition/AdventurePersistence"

const catalog = { components: () => ["bow"], completed: () => ["armor"], combinationResultFor: () => null }
const config = { theme: "dark-dungeon", size: "small", floor: 1, seed: 12 } as const
function setup() {
    let raw: string | null = null
    const store = {
        getItem: () => raw,
        setItem: vi.fn((_: string, value: string) => {
            raw = value
        }),
        removeItem: () => {
            raw = null
        },
    }
    const storage = new AdventurePersistence(catalog, store),
        roster = new AdventureRoster(),
        report = vi.fn()
    const wallet = roster.seat("maximus").wallet
    const auto = new AdventureAutosave(() => {
        const next = roster.snapshot(config, [])
        storage.write(roster.saved, next)
        roster.saved = next
    }, report)
    return { auto, report, wallet, store, storage }
}
it("consolida alterações até o instante da escrita e relê em outra instância", () => {
    const { auto, wallet, store } = setup()
    wallet.gold = 5
    auto.tick(400)
    expect(auto.pending).toBe(true)
    wallet.gold = 7
    wallet.inventory.push({ id: "i1", key: "bow" })
    auto.tick(599)
    expect(store.setItem).not.toHaveBeenCalled()
    auto.tick(1)
    expect(auto.pending).toBe(false)
    expect(new AdventurePersistence(catalog, store).read()?.seats[0].wallet).toEqual(wallet)
    auto.request()
    auto.cancel()
    auto.tick(2000, true)
    auto.flush()
    expect(store.setItem).toHaveBeenCalledTimes(1)
})
it("preserva o último registro, avisa e permite repetir depois de uma falha de quota", () => {
    const { auto, wallet, store, storage, report } = setup()
    auto.tick(1, true)
    const first = storage.read()
    wallet.gold++
    store.setItem.mockImplementationOnce(() => {
        throw Error("quota")
    })
    auto.tick(1, true)
    expect(report).toHaveBeenLastCalledWith(expect.stringMatching(/Falha/))
    expect(storage.read()).toEqual(first)
    expect(auto.pending).toBe(true)
    expect(auto.flush()).toBe(true)
    expect(storage.read()?.seats[0].wallet.gold).toBe(wallet.gold)
    expect(report).toHaveBeenLastCalledWith("")
})
it("não recria o andar invalidado por outra aba", () => {
    const { auto, storage, report } = setup()
    auto.tick(1, true)
    auto.request()
    storage.discard(storage.read()!)
    expect(auto.flush()).toBe(false)
    expect(report).toHaveBeenLastCalledWith(expect.stringMatching(/outras abas/))
    expect(storage.read()).toBeUndefined()
})
it("grava mesmo quando a suavização de quadros atrasa o relógio de combate", () => {
    const clock = vi.spyOn(performance, "now").mockReturnValue(0)
    try {
        const { auto, wallet, storage } = setup()
        auto.tick(10)
        wallet.gold = 9
        expect(auto.pending).toBe(true)
        clock.mockReturnValue(1000)
        auto.tick(10)
        expect(storage.read()?.seats[0].wallet.gold).toBe(wallet.gold)
    } finally {
        clock.mockRestore()
    }
})
