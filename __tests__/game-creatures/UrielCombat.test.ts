import { solarArena } from "../support/solarArena"
import { expect, it, vi } from "vitest"
import { solarDamage, slamMs } from "../../src/game/creature/classes/UrielRules"
import { readFileSync } from "node:fs"

it("matches the captured damage numbers, health and independent effects in the browser run", () => {
    const run = JSON.parse(readFileSync("docs/evidence/gri-270/report.json", "utf8"))
    expect(run.id).toMatch(/^gri270-\d+$/)
    expect(run.after).toEqual({lights:0,sprites:0})
    expect(run.samples.slam.lights).toBeGreaterThan(0)
    expect(run.samples.away.occupants).toBe(0)
    expect(run.samples.end.keys).toContain("ground-end")
    expect(run.casts.length).toBeGreaterThanOrEqual(2)
    for (const cast of run.casts) {
        expect(cast.manaAtTrigger).toBe(100)
        expect(cast.mana).toBe(0)
        expect(cast.area.holy).toBe(118.75)
        expect(cast.area.damage).toBe(23.75)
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
    expect(Object.values(solarDamage).map((fn) => fn(s))).toEqual([213.75, 72.2, 665, 133])
    const { hero } = solarArena()
    expect(Object.values(solarDamage).map(fn => fn(hero))).toEqual([40.375, 13.775, 118.75, 23.75])
    const text = hero.getAbilityDescription()
    for (const fn of Object.values(solarDamage)) expect(text).toContain(fn.ratios)
    expect(text).toContain("71,25% AD")
    expect(text).toContain("0,95% da vida máxima")
    for (const [name, fn] of Object.entries(solarDamage)) {
        expect(fn({ ...s, attackDamage: 201 })).toBeGreaterThan(fn(s))
        expect(fn({ ...s, abilityPower: 301 })).toBeGreaterThan(fn(s))
        expect(fn({ ...s, maxHealth: 2100 }) > fn(s)).toBe(name === "heat")
    }
})
it("only casts on full mana, spending it before each real slam", () => {
    const { hero, fill, tick, victim, damage, scene, sprites } = solarArena()
    const numbers: (Phaser.GameObjects.Sprite & { front: Phaser.GameObjects.Sprite & { text: string } })[] = []
    Object.assign(scene.add, {
        text: () => Object.assign(new Phaser.GameObjects.Sprite(scene, 0, 0, ""), {
            text: "",
            setShadow() { return this },
            setText(value: string) { this.text = value; return this },
        }),
        container: () => {
            const entry = new Phaser.GameObjects.Sprite(scene, 0, 0, "") as (typeof numbers)[number]
            numbers.push(entry)
            return entry
        },
    })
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
        const { x, y, holy } = hero.solar.cast!
        hero.teleportTo(x + 5, y + 2)
        const before = victim.health
        const firstSprite = sprites.length
        const firstNumber = numbers.length
        tick(slamMs)
        expect(before - victim.health).toBeCloseTo(holy)
        const displayed = numbers.slice(firstNumber)
        expect(displayed).toHaveLength(1)
        expect(displayed[0].visible, "damage container").toBe(true)
        expect(displayed[0].front.visible, "damage text").toBe(true)
        expect(displayed[0].front.text).toBe(String(Math.round(before - victim.health)))
        expect(Math.abs(displayed[0].x - victim.x)).toBeLessThanOrEqual(2)
        expect(displayed[0].y).toBe(victim.y - 18)
        for (const key of ["fx-uriel-celestial-wrath", "fx-uriel-consecrated-ground"]) {
            const created = sprites.slice(firstSprite).filter(s => s.texture.key === key)
            expect(created).toHaveLength(1)
            expect(created[0].visible, key).toBe(true)
            expect([created[0].x, created[0].y, created[0].active]).toEqual([x, y, true])
        }
        expect(damage.mock.calls.filter((c) => c[2] === "holy")).toHaveLength(i + 1)
    }
    expect(hero.solar.seals).toHaveLength(2)
    tick(5000)
    expect(damage.mock.calls.filter((c) => c[5] === "Solo Consagrado")).toHaveLength(10)
})
