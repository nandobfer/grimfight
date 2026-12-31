import { solarArena } from "../support/solarArena"
import { expect, it, vi } from "vitest"
import { pendingCombat, resumeCombat } from "../../src/game/systems/Adventure/Expedition/AdventurePendingCombat"
import { validSolar, slamMs } from "../../src/game/creature/classes/UrielRules"

function sweepArena() {
    const a = solarArena()
    const { hero, victim, scene } = a
    Object.assign(hero, { control: { local: () => true, clearLine: () => true } })
    victim.teleportTo(180, 120)
    Object.assign(victim.body!, { x: 172, y: 112, width: 16, height: 16 })
    let step!: (v: number) => void
    Object.assign(scene.tweens, {
        addCounter: (config: { onUpdate: (t: { getValue(): number }) => void }) => {
            step ??= (v) => config.onUpdate({ getValue: () => v })
            return { stop: vi.fn() }
        },
    })
    return { ...a, advance: (v: number) => step(v) }
}

it.each([false, true])("resumes a sweep exactly once (already landed: %s)", (landed) => {
    const a = sweepArena(),
        b = sweepArena()
    a.hero.getAttackingAnimation()
    a.hero.landAttack()
    a.advance(landed ? 0.99 : 0.01)
    const save = pendingCombat(a.hero, new Map([[a.victim, "target"]]), 0)
    expect(save.cleaves?.[0].impacted).toBe(landed)
    const before = b.victim.health
    resumeCombat(b.hero, save, new Map([["target", b.victim]]))
    b.advance(1)
    expect(b.victim.health < before).toBe(!landed)
    expect(a.damage.mock.calls.length + b.damage.mock.calls.length).toBe(1)
    expect(b.hero.getAttackingAnimation()).toBe("attacking2")
})
it("resumes preparation and overlapping seals without replaying casts or past hits", () => {
    const a = solarArena()
    a.fill()
    a.tick(slamMs + 1250)
    a.fill()
    a.tick(123)
    const saved = pendingCombat(a.hero, new Map(), 0)
    expect(validSolar(saved.solar!, () => true)).toBe(true)
    expect(validSolar({ ...saved.solar!, heat: -1 }, () => true)).toBe(false)
    const b = solarArena(),
        cast = vi.fn()
    b.hero.on("cast", cast)
    resumeCombat(b.hero, saved, new Map())
    b.tick(slamMs - 124)
    expect(b.damage).not.toHaveBeenCalled()
    b.tick(1)
    expect(b.damage.mock.calls[0][2]).toBe("holy")
    b.tick(5000)
    expect(b.damage.mock.calls.filter((c) => c[5] === "Solo Consagrado")).toHaveLength(9)
    expect(cast).not.toHaveBeenCalled()
})
