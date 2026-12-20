import { describe, it, expect } from "vitest"
import "./partyTraitsSupport"
import { candidates, draw } from "../../src/game/systems/Adventure/Party/AdventureRecruitment"
import { memberships } from "../../src/game/systems/Adventure/Party/AdventureTraits"
const config = { seed: 42, floor: 1, size: "small", theme: "dark-dungeon" } as const
describe("oferta", () => {
    it.each(["maximus", "laherce", "megumin"])("cobre %s e só os seus traits", (h) => {
        const eligible = candidates([h], memberships).map((c) => c.name)
        expect(eligible.length).toBeGreaterThan(0)
        const pick = draw(config, [h], [], memberships)
        expect(eligible).toContain(pick)
        expect(draw(config, [h], eligible, memberships)).toBe(pick)
        expect(draw(config, [h], ["grok", "yue"], memberships)).not.toBe(h)
    })
    it("prioriza Attacker e depois Incendiary antes de repetir", () => {
        const humans = ["laherce", "vania", "megumin"]
        const traits=memberships.map(t=>({...t,comp:t.comp.filter(n=>[...humans,'arthas','grok','yue','maximus'].includes(n))}))
        for (let seed = 1; seed <= 25; seed++) {
            expect(draw({ ...config, seed }, humans, [], traits)).toBe("grok")
            expect(draw({ ...config, seed }, humans, ["grok"], traits)).toBe("yue")
        }
        expect(draw(config, [], ["grok"], memberships)).toBeUndefined()
        expect(draw(config, ["maximus"], ["grok"], traits)).toBe("arthas")
    })
})
