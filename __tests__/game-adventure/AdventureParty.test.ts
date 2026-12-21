import { it, expect, vi } from "vitest"
import { advanceParty, AdventureRecruitment, capacity } from "../../src/game/systems/Adventure/Party/AdventureRecruitment"
it("mantém o desnível e não repete níveis", () => {
    const unit = (level: number) => ({
        level,
        advanceProfile() {
            this.level++
        },
    })
    const h = unit(2),
        n = unit(1)
    for (const target of [2, 3, 3, 5]) {
        expect(advanceParty(target, [h], [n])).toBe(true)
        expect(h.level).toBe(target)
        expect(n.level).toBe(h.level - 1)
    }
    expect(advanceParty(2, [h], [n])).toBe(false)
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
