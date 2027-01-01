import { solarArena } from "../support/solarArena"
import { expect, it, vi } from "vitest"
import { FANDRAL_FLAME_SLASH_DURATION_MS, getFandralFlameSlashVisualSweepDistance } from "../../src/game/creature/classes/FandralFlameSlash"
import { installAnimationClock } from "../support/phaserAnimationClock"
import { createRequire } from "node:module"

const buildCounter = createRequire(import.meta.url)("phaser/src/tweens/builders/NumberTweenBuilder.js") as (
    parent: { timeScale: number },
    config: Phaser.Types.Tweens.NumberTweenBuilderConfig,
) => Phaser.Tweens.Tween

it.each([
    { speed: 0.75, scale: 1, step: 5 },
    { speed: 1.5, scale: 1, step: 5 },
    { speed: 1.5, scale: 2, step: 40 },
])("hits on both poses at $speed attacks/s, $scale×, $step ms frames", ({ speed, scale, step }) => {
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
    clock.state.timeScale = scale
    const sweeps = new Set<Phaser.Tweens.Tween>()
    Object.assign(scene.tweens, {
        remove: (t: Phaser.Tweens.Tween) => sweeps.delete(t),
        addCounter(c: Phaser.Types.Tweens.NumberTweenBuilderConfig) {
            if (c.duration !== FANDRAL_FLAME_SLASH_DURATION_MS) return { stop: vi.fn() }
            const tween = buildCounter({ timeScale: scale }, c)
            tween.reset()
            sweeps.add(tween)
            return tween
        },
    })
    for (const [index, action] of actions.entries()) {
        const hp = victim.health
        hero.startAttack()
        expect(clock.state.currentAnim?.key).toBe(clips[index].key)
        for (let ms = 0; ms < 2000 && hero.attacking; ms += step) {
            const before = victim.health
            clock.step(step)
            const frame = clock.state.currentFrame!.index
            const impact = hero.getAttackAnimationImpactFrame(action)
            if (frame === impact && before === hp) {
                expect(victim.health).toBeLessThan(hp)
                if (index && scale === 2) expect((ms + step) * scale).toBe(400)
                const trail = sprites.filter((s) => s.texture.key === "fx-uriel-cleave")[index]
                expect(trail.x).toBe(victim.x)
                const span = getFandralFlameSlashVisualSweepDistance("right", scene.grid.cellW, scene.grid.cellH)
                expect(Math.abs(trail.y - victim.y)).toBeLessThan(span * 0.2)
            } else expect(victim.health).toBe(before)
            const afterPose = victim.health
            for (const tween of sweeps) tween.update(step)
            expect(victim.health).toBe(afterPose)
        }
        expect(victim.health).toBeLessThan(hp)
        expect(damage).toHaveBeenCalledTimes(index + 1)
    }
    for (let ms = 0; ms <= FANDRAL_FLAME_SLASH_DURATION_MS; ms += step * scale) for (const tween of sweeps) tween.update(step)
    expect(sweeps.size).toBe(0)
    expect(damage).toHaveBeenCalledTimes(actions.length)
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
    expect(victim.health).toBeLessThan(hp)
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
