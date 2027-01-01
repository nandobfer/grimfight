import { expect, it, vi } from "vitest"
import { eclipseArena, setup } from "../support/lunaArena"
import { ECLIPSE_SHIELD_DURATION_MS as duration } from "../../src/game/creature/classes/luna/LunaAspects"
import { inEclipse } from "../../src/game/creature/classes/luna/LunaEclipse"
import { Luna } from "../../src/game/creature/classes/Luna"
import { showDamageText } from "../../src/game/ui/DamageNumbers"
import { FxSprite } from "../../src/game/fx/FxSprite"
import { readFileSync, writeFileSync } from "node:fs"
it("holds a full bar through a basic attack and plays Eclipse before the next attack", () => {
    const { u, t, lastPlay, playAnimation } = setup("front")
    u.startAttack()
    const basic = lastPlay(u)
    expect(basic).toContain("attacking")
    const shield = vi.spyOn(u, "gainShield")
    const hits = vi.spyOn(t, "takeDamage")
    for (let i = 0; i < 200 && u.mana < u.maxMana; i++) u.regenMana(100)
    expect(u.mana).toBe(u.maxMana)
    expect(lastPlay(u)).toBe(basic)
    expect(shield).not.toHaveBeenCalled()
    expect(hits).not.toHaveBeenCalled()
    playAnimation(u)
    expect(u.attacking).toBe(false)
    expect(u.mana).toBe(u.maxMana)
    expect(shield).not.toHaveBeenCalled()
    const before = t.health
    u.withTargetUpdate()
    u.regenMana(16)
    expect(lastPlay(u)).toContain("luna_warrior-casting-")
    expect(u.mana).toBe(0)
    expect(shield).toHaveBeenCalledTimes(1)
    expect(t.health).toBeLessThan(before)
    expect(hits.mock.calls.filter((c) => c[5] === "Eclipse de Prata")).toHaveLength(1)
})
it.each(["front", "middle", "back"] as const)("basic attack in %s uses the equipped weapon", (stance) => {
    const { u, t, overlaps, resolveProjectiles } = setup(stance)
    const hit = vi.spyOn(t, "takeDamage")
    u.landAttack()
    expect(overlaps.length > 0).toBe(stance !== "front")
    resolveProjectiles()
    expect(hit).toHaveBeenCalledTimes(1)
    expect(hit.mock.calls[0][2]).toBe(stance === "back" ? "holy" : "normal")
})
it("heals the lowest fraction at any distance and excludes dead allies", () => {
    const { u, scene, addPlayer } = setup("back")
    const ally = addPlayer(new Luna(scene, "ally"), 3000, 100)
    const dead = addPlayer(new Luna(scene, "dead"), 120, 100)
    const outside = addPlayer(new Luna(scene, "outside"), 120, 110)
    Object.assign(u, { control: { encounterId: "A", canCast: () => true } })
    Object.assign(outside, { control: { encounterId: "B" } })
    outside.health = 1
    dead.health = 0
    u.health = 100
    ally.maxHealth = 1000
    ally.health = 200
    u.addStatValue("abilityPower", 100 - u.abilityPower)
    const created = vi.fn((o: unknown) => o)
    Object.assign(scene.add, { existing: created })
    const start = u.startCastingAbility.bind(u)
    const mana: number[] = []
    vi.spyOn(u, "startCastingAbility").mockImplementation(() => {
        mana.push(u.mana)
        return start()
    })
    for (let i = 0; i < 200 && !ally.shield; i++) u.regenMana(100)
    expect(mana).toEqual([u.maxMana])
    expect(u.mana).toBe(0)
    expect([ally.health, ally.shield, u.health, dead.health]).toEqual([400, 150, 100, 0])
    const blessings = created.mock.calls.map(([o]) => o).filter(o => o instanceof FxSprite && o.sprite === "luna-blessing")
    expect(blessings).toEqual([expect.objectContaining({ x: ally.x, y: ally.y })])
})
it("includes both edges but excludes the rear and beyond the radius", () => {
    expect([inEclipse(0, 160, 0), inEclipse(0, -160, 0), inEclipse(-1, 0, 0), inEclipse(161, 0, 0)]).toEqual([true, true, false, false])
})
it("scales the Holy cut with AD and self protection with AP independently", () => {
    const measure = (ad: number, ap: number) => {
        const { u, t, other, cast } = eclipseArena()
        u.addStatValue("attackDamage", ad - u.attackDamage)
        u.addStatValue("abilityPower", ap - u.abilityPower)
        other.setPosition(t.x, t.y + 20)
        const primary = vi.spyOn(t, "takeDamage")
        const secondary = vi.spyOn(other, "takeDamage")
        const shield = cast()
        expect(primary).toHaveBeenCalledOnce()
        expect(secondary).toHaveBeenCalledOnce()
        expect(secondary.mock.calls[0][2]).toBe("holy")
        return [primary.mock.calls[0][0], shield]
    }
    const [damage, shield] = measure(50, 50)
    expect(measure(100, 50)).toEqual([damage * 2, shield])
    expect(measure(50, 100)).toEqual([damage, shield * 2])
})
it("regenerates twice and shields once per sweep", () => {
    const { u, t, other, scene, advance, clock } = eclipseArena()
    const created = vi.fn((obj: unknown) => obj)
    Object.assign(scene.add, { existing: created })
    const effects = new Set<FxSprite>()
    const measurements = []
    u.addStatValue("attackDamage", 100 - u.attackDamage)
    u.addStatValue("abilityPower", 100 - u.abilityPower)
    const hits = vi.spyOn(t, "takeDamage"),
        shields = vi.spyOn(u, "gainShield"),
        triggers: number[] = []
    const can = u.startCastingAbility.bind(u)
    vi.spyOn(u, "startCastingAbility").mockImplementation(() => {
        triggers.push(u.mana)
        return can()
    })
    for (let i = 1; i <= 2; i++) {
        const hp = t.health
        created.mockClear()
        vi.mocked(showDamageText).mockClear()
        advance(1)
        u.regenMana(1)
        expect(hits).toHaveBeenCalledTimes(i - 1)
        for (let j = 0; j < 200 && hits.mock.calls.length < i; j++) {
            advance(100)
            u.regenMana(100)
        }
        expect(u.mana).toBe(0)
        expect(hits).toHaveBeenCalledTimes(i)
        expect(hits.mock.calls[i - 1][0]).toBe(250)
        expect(hits.mock.calls[i - 1].slice(1, 6)).toEqual([u, "holy", false, true, "Eclipse de Prata"])
        expect(shields.mock.calls[i - 1][0]).toBe(200)
        expect(other.health).toBe(10000)
        const loss = hp - t.health
        expect(loss).toBeGreaterThan(0)
        const numbers = vi.mocked(showDamageText).mock.calls.filter((c) => c[1] === t.x && c[2] === t.y)
        expect(numbers.map((c) => c[3])).toEqual([Math.round(loss)])
        const graphics = created.mock.calls
            .map((c) => c[0])
            .filter((fx): fx is FxSprite => fx instanceof FxSprite && fx.sprite === "luna-eclipse")
        expect(graphics).toHaveLength(1)
        effects.add(graphics[0])
        expect(effects.size).toBe(i)
        expect(numbers[0][4]).toMatchObject({ type: "holy" })
        const shield = u.shield
        const at = clock.nowMs
        advance(duration - 1)
        expect(u.shield).toBe(shield)
        advance(1)
        expect(u.shield).toBe(0)
        measurements.push({
            mana: triggers[i - 1],
            after: u.mana,
            loss,
            displayed: numbers[0][3],
            effects: effects.size,
            type: hits.mock.calls[i - 1][2],
            shield,
            elapsedMs: clock.nowMs - at,
            remainingShield: u.shield,
        })
    }
    expect(triggers).toEqual([u.maxMana, u.maxMana])
    if (process.env.LUNA_EVIDENCE) {
        const file = "docs/evidence/gri-265/eclipse.json"
        const evidence = { run: process.env.LUNA_EVIDENCE, measurements }
        writeFileSync(file, JSON.stringify(evidence, null, 2) + "\n")
        expect(JSON.parse(readFileSync(file, "utf8"))).toEqual(evidence)
    }
})
it("waits for a wound and shields the same ally even on overheal", () => {
    const { u } = setup("back")
    u.addStatValue("abilityPower", 100 - u.abilityPower)
    for (let j = 0; j < 200; j++) u.regenMana(100)
    expect(u.mana).toBe(u.maxMana)
    u.health--
    u.regenMana(10)
    expect(u.health).toBe(u.maxHealth)
    expect(u.shield).toBe(150)
    expect(u.mana).toBe(0)
})
