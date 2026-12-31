import { solarArena } from "../support/solarArena"
import { expect, it, vi } from "vitest"
import { FANDRAL_FLAME_SLASH_IMPACT_PROGRESS } from "../../src/game/creature/classes/FandralFlameSlash"

it.each(["up", "down", "left", "right"] as const)("lands a single physical sweep facing %s", (dir) => {
    const { hero, victim, enemy, damage, scene, tick, sprites } = solarArena()
    const emitLight=vi.fn()
    Object.assign(scene,{visualEmitter:{emitLight,signature:vi.fn()}})
    hero.facing = dir
    vi.spyOn(hero, "updateFacingDirection").mockImplementation(() => {})
    const side = dir === "up" || dir === "down"
    const x = 120 + (side ? 0 : dir === "left" ? -60 : 60),
        y = 120 + (side ? (dir === "up" ? -40 : 40) : 0)
    const adjacent = enemy(),
        outside = enemy()
    for (const [unit, a, b] of [
        [victim, x, y],
        [adjacent, x + (side ? 60 : 0), y + (side ? 0 : 40)],
        [outside, 500, 500],
    ] as const) {
        unit.teleportTo(a, b)
        Object.assign(unit.body!, { x: a - 8, y: b - 8, width: 16, height: 16 })
    }
    const hp = victim.health,
        begin = vi.spyOn(hero, "beginBasicHit")
    const other = vi.spyOn(adjacent, "takeDamage")
    vi.spyOn(hero, "tryCrit").mockReturnValueOnce(true).mockReturnValue(false)
    let run!: (v: number) => void
    Object.assign(scene.tweens, {
        addCounter: (c: { onUpdate: (t: { getValue(): number }) => void }) => {
            run ??= (v) => c.onUpdate({ getValue: () => v })
            return { stop: vi.fn() }
        },
    })
    expect(hero.getAttackingAnimation()).toBe("attacking1")
    hero.landAttack()
    expect(victim.health).toBe(hp)
    run(FANDRAL_FLAME_SLASH_IMPACT_PROGRESS)
    tick(1)
    const cut = sprites.find(s=>s.texture.key==="fx-uriel-cleave")
    expect(emitLight).toHaveBeenCalledWith(cut,expect.objectContaining({intensity:expect.any(Number)}))
    const peak=emitLight.mock.calls[0][1].intensity
    run(1)
    tick(1)
    expect(emitLight.mock.calls[0][1].intensity).toBeLessThan(peak)
    expect(damage).toHaveBeenCalledOnce()
    expect(other).toHaveBeenCalledOnce()
    expect(damage.mock.calls[0][3]).toBe(true)
    expect(other.mock.calls[0][3]).toBe(false)
    expect(damage.mock.calls[0].slice(5)).toEqual(["Celestial Cleave", "basic-attack"])
    expect(victim.health).toBeLessThan(hp)
    expect(adjacent.health).toBeLessThan(hp)
    expect(outside.health).toBe(hp)
    expect(begin).toHaveBeenCalledOnce()
    expect(hero.getAttackingAnimation()).toBe("attacking2")
})
