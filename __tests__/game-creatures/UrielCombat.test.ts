import { solarArena } from "../support/solarArena"
import { expect, it, vi } from "vitest"
import { solarDamage, slamMs } from "../../src/game/creature/classes/UrielRules"
import { readFileSync } from "node:fs"

it("matches the captured damage numbers, health and independent effects in the browser run", () => {
    const run = JSON.parse(readFileSync("docs/evidence/gri-270/report.json", "utf8"))
    expect(run.id).toMatch(/^gri270-\d+$/)
    expect(run.casts.length).toBeGreaterThanOrEqual(2)
    for (const cast of run.casts) {
        expect(cast.manaAtTrigger).toBe(100)
        expect(cast.mana).toBe(0)
    }
    const hits = run.hits.filter((h: { source: string; i: number }) => h.source === "Ira Celestial" && h.i === 0)
    expect(hits).toHaveLength(run.casts.length)
    for (const [i, h] of hits.entries()) {
        expect(h.before - h.after).toBeCloseTo(run.casts[i].area.holy)
        expect(h.display).toEqual([String(Math.round(h.before - h.after))])
    }
    for (const key of ["fx-uriel-light-pillar", "fx-uriel-celestial-wrath", "fx-uriel-consecrated-ground"]) {
        expect(run.effects.filter((e: { key: string }) => e.key === key)).toHaveLength(hits.length)
    }
})

it("keeps the approved four independent contributions", () => {
    const s = { attackDamage: 200, abilityPower: 300, maxHealth: 2000 }
    expect(Object.values(solarDamage).map((fn) => fn(s))).toEqual([225, 76, 700, 140])
    for (const [name, fn] of Object.entries(solarDamage)) {
        expect(fn({ ...s, attackDamage: 201 })).toBeGreaterThan(fn(s))
        expect(fn({ ...s, abilityPower: 301 })).toBeGreaterThan(fn(s))
        expect(fn({ ...s, maxHealth: 2100 }) > fn(s)).toBe(name === "heat")
    }
})
it("only casts on full mana, spending it before each real slam", () => {
    const { hero, fill, tick, victim, damage } = solarArena()
    expect(hero.mana).toBe(30)
    const start = hero.startCastingAbility.bind(hero),
        at: number[] = []
    vi.spyOn(hero, "startCastingAbility").mockImplementation(() => {
        at.push(hero.mana)
        start()
    })
    for (let i = 0; i < 2; i++) {
        hero.regenMana(100)
        expect(at).toHaveLength(i)
        fill()
        expect(at[i]).toBe(hero.maxMana)
        expect(hero.mana).toBe(0)
        const before = victim.health
        tick(slamMs)
        expect(victim.health).toBeLessThan(before)
        expect(damage.mock.calls.filter((c) => c[2] === "holy")).toHaveLength(i + 1)
    }
    expect(hero.solar.seals).toHaveLength(2)
    tick(5000)
    expect(damage.mock.calls.filter((c) => c[5] === "Solo Consagrado")).toHaveLength(10)
})
