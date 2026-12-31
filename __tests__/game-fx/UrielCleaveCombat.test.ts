import { solarArena } from "../support/solarArena"
import { expect, it, vi } from "vitest"
import {
    FANDRAL_FLAME_SLASH_DURATION_MS,
    FANDRAL_FLAME_SLASH_IMPACT_PROGRESS,
    getFandralFlameSlashVisualSweepDistance,
} from "../../src/game/creature/classes/FandralFlameSlash"
import { installAnimationClock } from "../support/phaserAnimationClock"

it.each([0.75, 1.5])("hits on the cut and return poses at %s attacks/s", (speed) => {
    const { hero, victim, scene, sprites, damage } = solarArena()
    victim.teleportTo(180, 120)
    Object.assign(victim.body!, { x: 172, y: 112, width: 16, height: 16 })
    hero.attackSpeed = speed
    hero.facing = "right"
    const actions = ["attacking1", "attacking2"]
    const clips = actions.map((action) => {
        const key = `${hero.getAnimationTextureName()}-${action}-right`
        return { key, frames: scene.anims.get(key).frames.length }
    })
    const clock = installAnimationClock(hero, clips)
    const sweeps: ((ms: number) => void)[] = []
    Object.assign(scene.tweens, {
        addCounter(c: { duration: number; ease: string; onUpdate(t: { getValue(): number }): void }) {
            if (c.duration !== FANDRAL_FLAME_SLASH_DURATION_MS) return { stop: vi.fn() }
            let elapsed = 0
            sweeps.push((ms) => {
                elapsed += ms
                const t = Math.min(1, elapsed / c.duration)
                c.onUpdate({ getValue: () => (c.ease === "Linear" ? t : (1 - Math.cos(Math.PI * t)) / 2) })
            })
            return { stop: vi.fn() }
        },
    })
    for (const [index, action] of actions.entries()) {
        const hp = victim.health
        hero.startAttack()
        expect(clock.state.currentAnim?.key).toBe(clips[index].key)
        for (let ms = 0; ms < 2000 && hero.attacking; ms += 5) {
            clock.step(5)
            const before = victim.health
            sweeps.forEach((step) => step(5))
            if (victim.health < before) {
                const frame = clock.state.currentFrame!.index
                const impact = hero.getAttackAnimationImpactFrame(action)
                expect(frame).toBeGreaterThanOrEqual(impact)
                expect(frame).toBeLessThan(impact + (index ? 1 : 2))
                const trail = sprites.filter((s) => s.texture.key === "fx-uriel-cleave")[index]
                expect(trail.x).toBe(victim.x)
                const span = getFandralFlameSlashVisualSweepDistance("right", scene.grid.cellW, scene.grid.cellH)
                expect(Math.abs(trail.y - victim.y)).toBeLessThan(span * 0.2)
            }
        }
        expect(victim.health).toBeLessThan(hp)
        expect(damage).toHaveBeenCalledTimes(index + 1)
    }
})

it.each(["up", "down", "left", "right"] as const)("lands a single physical sweep facing %s", (dir) => {
    const { hero, victim, enemy, damage, scene, tick, sprites } = solarArena()
    const emitLight = vi.fn()
    Object.assign(scene, { visualEmitter: { emitLight, signature: vi.fn() } })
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
    const cut = sprites.find((s) => s.texture.key === "fx-uriel-cleave")
    expect(emitLight).toHaveBeenCalledWith(cut, expect.objectContaining({ intensity: expect.any(Number) }))
    const peak = emitLight.mock.calls[0][1].intensity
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
