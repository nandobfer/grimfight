import { it, expect, vi } from "vitest"
import { advanceParty, AdventureRecruitment, capacity } from "../../src/game/systems/Adventure/Party/AdventureRecruitment"
it("aplica o nível do grupo aos heróis e o próprio nível a cada NPC, sem rebaixar ninguém", () => {
    const unit = (level: number) => ({
        level,
        advanceProfile() {
            this.level++
        },
    })
    const h = unit(2),
        n = unit(1),
        m = unit(1)
    for (const [target, own, other] of [
        [2, 1, 1],
        [3, 1, 2],
        [3, 3, 2],
        [5, 3, 4],
    ]) {
        expect(advanceParty(target, [h], [{ unit: n, level: own }, { unit: m, level: other }])).toBe(true)
        expect(h.level).toBe(target)
        expect(n.level).toBe(own)
        expect(m.level).toBe(other)
    }
    expect(advanceParty(2, [h], [])).toBe(false)
    expect(advanceParty(5, [h], [{ unit: n, level: 2 }])).toBe(false)
    expect(advanceParty(5, [h], [{ unit: n, level: 0 }])).toBe(false)
    expect([h.level, n.level, m.level]).toEqual([5, 3, 4])
})
it.each([1, 2, 3, 4])("exige troca explícita se há %d humanos e grupo cheio", (count) => {
    const r = new AdventureRecruitment(),
        join = vi.fn(() => true)
    r.set("yue")
    const key = r.key,
        ids = Array.from({ length: capacity - count }, (_, i) => `npc:${i}`)
    for (const invalid of ["accept", "host", "npc:105"]) expect(r.decide(key, invalid, count, ids, join)).toBe(false)
    expect(join).not.toHaveBeenCalled()
    expect(r.decide(key, ids[0], count, ids, join)).toBe(true)
    expect(join).toHaveBeenCalledWith("yue", ids[0])
    expect(r.offer).toBeUndefined()
})
