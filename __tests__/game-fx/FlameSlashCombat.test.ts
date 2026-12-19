import { slashArena } from "../support/flameSlashArena"
import { expect, it, vi } from "vitest"
import { Dot } from "../../src/game/objects/StatusEffect/Dot"
import {
    FANDRAL_FLAME_SLASH_IMPACT_PROGRESS as impact,
    FANDRAL_FLAME_SLASH_BURN_SOURCE as source,
    expandFandralFlameSlashBounds,
    expandFandralFlameSlashBoundsForVisualSweep,
    calculateFandralFlameSlashBurnTickDamage,
    calculateFandralFlameSlashDirectDamage,
    getFandralFlameSlashBurnTickCount,
} from "../../src/game/creature/classes/FandralFlameSlash"

it.each(["up", "down", "left", "right"] as const)("uses live bodies at contact, facing %s", (direction) => {
    for (const cell of [0, 2, 4]) {
        const { hero, target, enemy, advance, counters, sprites, overlaps } = slashArena(direction, cell)
        const horizontal = direction === "up" || direction === "down"
        const x = cell * 60,
            y = cell * 40
        const bounds = expandFandralFlameSlashBounds({
            minX: x - 30 - (horizontal && cell > 0 ? 60 : 0),
            maxX: x + 30 + (horizontal && cell < 4 ? 60 : 0),
            minY: y - 20 - (!horizontal && cell > 0 ? 40 : 0),
            maxY: y + 20 + (!horizontal && cell < 4 ? 40 : 0),
        })
        const area = expandFandralFlameSlashBoundsForVisualSweep(bounds, direction, 60, 40)
        const touch = enemy(),
            entering = enemy(),
            leaving = enemy(),
            inactive = enemy(),
            immune = enemy()
        inactive.setActive(false)
        immune.canBeTargeted = false
        const move = (u: typeof touch, gap: number) => Object.assign(u.body!, { x: area.maxX + gap, y: area.maxY })
        move(touch, 0)
        move(entering, 1)
        const victims = [target, touch, entering, leaving, inactive, immune]
        const hits = victims.map((u) => vi.spyOn(u, "takeDamage"))
        hero.castAbility(1.5)
        expect(sprites).toHaveLength(1)
        expect(overlaps).toHaveLength(0)
        advance(impact - 0.001)
        for (const hit of hits) expect(hit).not.toHaveBeenCalled()
        move(entering, -1)
        move(leaving, 0.001)
        target.setPosition(1000, 1000) // The body, not the sprite centre, decides contact.
        advance(impact)
        advance(impact)
        advance(1)
        counters[0].onComplete()
        expect(hits.map((h) => h.mock.calls.length)).toEqual([1, 1, 1, 0, 0, 0])
        expect(victims.map((u) => [...u.statusEffects].filter((s) => s instanceof Dot).length)).toEqual([1, 1, 1, 0, 0, 0])
    }
})

it("keeps direct and periodic damage separate even after Fandral dies", () => {
    const { hero, target, advance } = slashArena()
    const rolls = vi.spyOn(hero, "calculateDamage"),
        hits = vi.spyOn(target, "takeDamage")
    const multiplier = 1.5
    hero.castAbility(multiplier)
    advance(impact + 0.12)
    expect(rolls.mock.calls[0][0]).toBe(calculateFandralFlameSlashDirectDamage(hero.abilityPower, multiplier))
    const dot = [...target.statusEffects].find((s) => s instanceof Dot)!
    expect(dot.tickDamage).toBe(calculateFandralFlameSlashBurnTickDamage(hero.abilityPower, multiplier))
    hero.emit("died")
    dot.update(dot.tickRate / 3)
    dot.update(dot.duration)
    dot.update(dot.duration)
    expect(hits.mock.calls.map((c) => c[5])).toEqual([hero.abilityName, ...Array(getFandralFlameSlashBurnTickCount()).fill(source)])
    expect(dot.active).toBe(false)
})

it("drops remaining pulses after target death", () => {
    const { hero, target, advance } = slashArena()
    hero.castAbility()
    advance(impact)
    const dot = [...target.statusEffects].find((s) => s instanceof Dot)!
    const hit = vi.spyOn(target, "takeDamage")
    // Node's EventEmitter stub ignores Phaser's listener context. Bind the real expiration explicitly.
    target.off("died", dot.expire)
    target.once("died", dot.expire.bind(dot))
    dot.onTick = () => target.emit("died")
    dot.update(dot.duration)
    expect(hit).toHaveBeenCalledOnce()
})
