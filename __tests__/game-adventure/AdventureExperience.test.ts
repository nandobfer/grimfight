import { expect, it } from "vitest"
import {
    AdventureExperience,
    companionLevel,
    entryProgress,
    requirement,
    validExperience,
} from "../../src/game/systems/Adventure/Expedition/AdventureExperience"
import { progression } from "../../src/game/systems/Adventure/Expedition/AdventureBalance"
import { AdventurePersistence, AdventureRoster } from "../../src/game/systems/Adventure/Expedition/AdventurePersistence"
import { advanceParty } from "../../src/game/systems/Adventure/Party/AdventureRecruitment"

const pack = [
    { id: "a", strong: false },
    { id: "b", strong: true },
]
it("credita cada encontro uma vez, inclusive após recrutamento tardio e troca", () => {
    const x = new AdventureExperience()
    expect(x.progress).toEqual({ level: 1, xp: 0, total: 0 })
    x.prepare(1, pack)
    x.join(1)
    const a = x.claim("a")
    expect(a).toBeGreaterThan(0)
    expect(x.claim("a")).toBe(0)
    expect(x.claim("clone")).toBe(0)
    x.join(2)
    const b = x.claim("b")
    expect(b).toBeGreaterThan(a)
    expect(x.earned(1)).toBe(a + b)
    expect(x.earned(2)).toBe(b)
    x.leave(1)
    x.join(3)
    const boss = x.claim("king")
    expect(x.claim("king")).toBe(0)
    expect(x.earned(3)).toBe(boss)
    expect(x.earned(2)).toBe(b + boss)
    expect(x.progress.total).toBe(a + b + boss)
    const next = new AdventureExperience(x.snapshot())
    next.join(2, x.earned(2))
    expect(next.earned(2)).toBe(b + boss)
    expect(next.claim("b")).toBe(0)
})
it.each([0, 1])("atravessa requisitos completos e conserva resto %i", (rest) => {
    const boss = requirement(1) + requirement(2) + rest
    const x = new AdventureExperience(undefined, { ...progression, boss })
    x.prepare(1, [])
    x.claim("king")
    expect(x.progress).toEqual({ level: 3, xp: rest, total: boss })
    const u = {
            level: 1,
            advanceProfile() {
                this.level++
            },
        },
        npc = { ...u }
    for (const floor of [1, 2]) {
        expect(advanceParty(x.progress.level, [u], [npc], floor)).toBe(true)
        expect(npc.level).toBe(floor === 1 ? 1 : u.level - 1)
        expect(companionLevel(1, floor)).toBe(1)
    }
    expect(validExperience({ ...x.progress, xp: requirement(3) })).toBe(false)
})
it("migra o legado, registra consumo isolado e confirma progresso e equipamento juntos após falha", () => {
    let raw: string | null = null,
        fail = false
    const catalog = { components: () => ["bow"], completed: () => ["armor"], combinationResultFor: () => null }
    const storage = new AdventurePersistence(catalog, {
        getItem: () => raw,
        setItem: (_, s) => {
            if (fail) throw Error("quota")
            raw = s
        },
        removeItem: () => {
            raw = null
        },
    })
    const roster = new AdventureRoster(),
        config = { floor: 2, seed: 42, size: "medium", theme: "dark-dungeon" } as const
    const w = roster.seat("megumin").wallet
    w.equipped.push({ key: "armor", id: "i1" })
    const old = roster.snapshot(config, [])
    delete old.experience
    storage.write(undefined, old)
    roster.saved = storage.read()
    const x = new AdventureExperience(entryProgress(roster.saved))
    expect(x.progress).toEqual({ level: config.floor + 1, xp: 0, total: 0 })
    x.prepare(config.floor, pack)
    x.join(8)
    x.claim("a")
    roster.consume("i1", catalog, storage)
    expect(storage.read()?.spent).toEqual(["i1"])
    expect(entryProgress(storage.read()).total).toBe(0)
    const capture = () =>
        roster.snapshot({ ...config, floor: 3 }, [{ serial: 8, name: "grok", owner: "megumin", earned: x.earned(8) }], x.snapshot())
    fail = true
    expect(() => storage.write(roster.saved, capture())).toThrow()
    expect(storage.read()).toEqual(roster.saved)
    fail = false
    x.claim("b")
    w.equipped.push({ key: "bow", id: "i2" })
    const pending = capture()
    expect(entryProgress(storage.read()).total).toBe(0)
    storage.write(roster.saved, pending)
    const loaded = storage.read()!
    expect(entryProgress(loaded)).toEqual(x.progress)
    expect(loaded.members[0].earned).toBe(x.progress.total)
    expect(loaded.seats[0].wallet.equipped).toEqual(w.equipped)
})
