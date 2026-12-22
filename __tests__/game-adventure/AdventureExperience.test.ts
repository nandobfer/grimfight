import { expect, it } from "vitest"
import {
    AdventureExperience,
    capturedFloor,
    companionLevel,
    entryProgress,
    gain,
    legacyCompanionLevel,
    memberProgress,
    requirement,
    validExperience,
    type Experience,
} from "../../src/game/systems/Adventure/Expedition/AdventureExperience"
import { progression } from "../../src/game/systems/Adventure/Expedition/AdventureBalance"
import { AdventurePersistence, AdventureRoster, validate } from "../../src/game/systems/Adventure/Expedition/AdventurePersistence"
import { advanceParty } from "../../src/game/systems/Adventure/Party/AdventureRecruitment"

const pack = [
    { id: "a", strong: false },
    { id: "b", strong: true },
]
it("credita cada encontro uma vez a todo o grupo, inclusive após recrutamento tardio e troca", () => {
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
    expect(x.member(1)!.total).toBe(a + b)
    expect(x.member(2)!.total).toBe(b)
    x.leave(1)
    expect(x.member(1)).toBeUndefined()
    x.join(3)
    const boss = x.claim("king")
    expect(x.claim("king")).toBe(0)
    expect(x.member(3)!.total).toBe(boss)
    expect(x.member(2)!.total).toBe(b + boss)
    expect(x.progress.total).toBe(a + b + boss)
    const next = new AdventureExperience(x.snapshot())
    next.join(2, x.member(2))
    expect(next.member(2)).toEqual(x.member(2))
    expect(next.claim("b")).toBe(0)
})
it.each([1, 2, 5])("companheiro entra um nível abaixo do grupo no nível %i, com a barra zerada", (level) => {
    expect(companionLevel(level)).toBe(Math.max(1, level - 1))
    expect(companionLevel.length).toBe(1)
    const x = new AdventureExperience({ level, xp: 0, total: 0 })
    x.join(7)
    expect(x.member(7)).toEqual({ level: Math.max(1, level - 1), xp: 0, total: 0 })
})
it("companheiro sobe pela própria barra, sem acompanhar o herói", () => {
    // The hero is one point away from the next level; the companion starts its bar empty.
    const x = new AdventureExperience({ level: 1, xp: requirement(1) - 1, total: requirement(1) - 1 }, { ...progression, boss: 1 })
    x.join(4)
    x.prepare(1, [])
    x.claim("king")
    expect(x.progress.level).toBe(2)
    expect(x.member(4)).toEqual({ level: 1, xp: 1, total: 1 })
    // Conversely, a companion whose bar fills levels up while the party does not.
    const y = new AdventureExperience({ level: 3, xp: 0, total: 50 }, { ...progression, boss: requirement(2) })
    y.join(5)
    y.prepare(1, [])
    y.claim("king")
    expect(y.progress.level).toBe(3)
    expect(y.member(5)).toEqual({ level: 3, xp: 0, total: requirement(2) })
})
it.each([0, 1])("atravessa requisitos completos e conserva resto %i", (rest) => {
    const boss = requirement(1) + requirement(2) + rest
    const x = new AdventureExperience(undefined, { ...progression, boss })
    x.join(1)
    x.prepare(1, [])
    x.claim("king")
    expect(x.progress).toEqual({ level: 3, xp: rest, total: boss })
    expect(x.member(1)).toEqual(gain({ level: 1, xp: 0, total: 0 }, boss))
    const u = {
            level: 1,
            advanceProfile() {
                this.level++
            },
        },
        npc = { ...u }
    expect(advanceParty(x.progress.level, [u], [{ unit: npc, level: x.member(1)!.level }])).toBe(true)
    expect(u.level).toBe(3)
    expect(npc.level).toBe(x.member(1)!.level)
    expect(validExperience({ ...x.progress, xp: requirement(3) })).toBe(false)
})
it.each([
    [1, 1],
    [2, 3],
    [7, 3],
])("save antigo do andar %i não ganha nível pelo número do andar", (floor, shown) => {
    const save = { config: { floor } }
    expect(entryProgress(save)).toEqual({ level: 1, xp: 0, total: 0 })
    const party: Experience = { level: 4, xp: 3, total: 300 }
    expect(memberProgress({ earned: 120 }, party, floor)).toEqual({ level: shown, xp: 0, total: 120 })
    expect(memberProgress({}, party, floor)).toEqual({ level: shown, xp: 0, total: 0 })
    expect(legacyCompanionLevel(4, floor)).toBe(shown)
    const own = { level: 2, xp: 5, total: 40 }
    expect(memberProgress({ experience: own, earned: 99 }, party, floor)).toEqual(own)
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
    expect(x.progress).toEqual({ level: 1, xp: 0, total: 0 })
    x.prepare(config.floor, pack)
    x.join(8)
    x.claim("a")
    roster.consume("i1", catalog, storage)
    expect(storage.read()?.spent).toEqual(["i1"])
    expect(entryProgress(storage.read()).total).toBe(0)
    const capture = () =>
        roster.snapshot({ ...config, floor: 3 }, [{ serial: 8, name: "grok", owner: "megumin", experience: x.member(8) }], x.snapshot())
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
    expect(loaded.members[0].experience).toEqual(x.member(8))
    expect(loaded.members[0].experience!.total).toBe(x.progress.total)
    expect(loaded.seats[0].wallet.equipped).toEqual(w.equipped)
})

const catalog = { components: () => [], completed: () => [], combinationResultFor: () => null }
function memoryStorage() {
    let raw: string | null = null,
        fail = false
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
    return { storage, failing: (f: boolean) => (fail = f) }
}
it("descer de andar mantém nível e XP de heróis e de cada NPC, mesmo com escrita falhada antes", () => {
    const { storage, failing } = memoryStorage()
    const roster = new AdventureRoster(),
        config = { floor: 1, seed: 42, size: "medium", theme: "dark-dungeon" } as const
    roster.seat("megumin")
    const boss = requirement(1) + requirement(2) + 3
    const x = new AdventureExperience(undefined, { ...progression, boss })
    x.prepare(1, pack)
    x.join(1)
    x.claim("a")
    x.join(2)
    x.claim("king")
    expect(x.member(1)).not.toEqual(x.member(2))
    const before = { party: x.snapshot(), members: [x.member(1), x.member(2)] }
    // The live party is captured when the stairs are taken, after the last pending credit.
    x.claim("b")
    const descend = () =>
        roster.snapshot(
            { ...config, floor: 2 },
            [1, 2].map((serial) => ({ serial, name: "grok" as const, owner: "megumin" as const, experience: x.member(serial) })),
            x.snapshot(),
        )
    failing(true)
    expect(() => storage.write(roster.saved, descend())).toThrow()
    expect(storage.read()).toBeUndefined()
    failing(false)
    const pending = descend()
    storage.write(roster.saved, pending)
    const loaded = storage.read()!
    expect(loaded.config.floor).toBe(2)
    const next = new AdventureExperience(entryProgress(loaded))
    for (const m of loaded.members) next.join(m.serial, memberProgress(m, next.progress, loaded.config.floor))
    expect(next.snapshot()).toEqual(x.snapshot())
    expect([next.member(1), next.member(2)]).toEqual([x.member(1), x.member(2)])
    expect(next.snapshot()).not.toEqual(before.party)
    expect(next.member(1)!.total).toBe(before.members[0]!.total + (x.progress.total - before.party.total))
})
it("valida o progresso salvo de cada NPC", () => {
    const roster = new AdventureRoster(),
        config = { floor: 2, seed: 42, size: "medium", theme: "dark-dungeon" } as const
    roster.seat("megumin")
    const party = { level: 3, xp: 4, total: 400 }
    const save = (experience: Experience) => roster.snapshot(config, [{ serial: 1, name: "grok", owner: "megumin", experience }], party)
    expect(() => validate(save({ level: 2, xp: 10, total: 300 }), catalog)).not.toThrow()
    expect(() => validate(save({ level: 2, xp: requirement(2), total: 300 }), catalog)).toThrow()
    expect(() => validate(save({ level: 2, xp: 10, total: party.total + 1 }), catalog)).toThrow()
    expect(() => validate(save({ level: 0, xp: 0, total: 0 }), catalog)).toThrow()
})
it.each([
    // [destination floor of the stair checkpoint, party level, level the companion showed when it was written]
    [2, 3, 1],
    [3, 5, 4],
])("checkpoint antigo da escada para o andar %i mantém o NPC no nível exibido na gravação, com XP zerado", (floor, level, shown) => {
    const { storage } = memoryStorage()
    const roster = new AdventureRoster(),
        config = { floor, seed: 42, size: "medium", theme: "dark-dungeon" } as const
    roster.seat("megumin")
    const party = { level, xp: 2, total: 600 }
    const old = roster.snapshot(config, [{ serial: 4, name: "yue", owner: "megumin", earned: 250 }], party)
    storage.write(undefined, old)
    const loaded = storage.read()!
    expect(loaded.floor).toBeUndefined()
    const x = new AdventureExperience(entryProgress(loaded))
    const m = loaded.members[0]
    x.join(m.serial, memberProgress(m, x.progress, capturedFloor(loaded)))
    expect(x.progress).toEqual(party)
    expect(x.member(4)).toEqual({ level: shown, xp: 0, total: 250 })
})
it("autosave antigo, com o andar já materializado, mantém o nível que o NPC exibia nesse andar", () => {
    const party = { level: 3, xp: 2, total: 600 }
    const first = { config: { floor: 1 }, floor: {} }, second = { config: { floor: 2 }, floor: {} }
    expect(capturedFloor(first)).toBe(1)
    expect(capturedFloor(second)).toBe(2)
    expect(memberProgress({ earned: 90 }, party, capturedFloor(first))).toEqual({ level: 1, xp: 0, total: 90 })
    expect(memberProgress({ earned: 90 }, party, capturedFloor(second))).toEqual({ level: 2, xp: 0, total: 90 })
    // The first floor's entry checkpoint has no floor state and still shows the minimum level.
    expect(memberProgress({}, party, capturedFloor({ config: { floor: 1 } }))).toEqual({ level: 1, xp: 0, total: 0 })
})
