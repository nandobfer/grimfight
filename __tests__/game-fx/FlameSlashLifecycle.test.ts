import { slashArena } from "../support/flameSlashArena"
import { createRequire } from "node:module"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { expect, it, vi } from "vitest"
import { fxTextures } from "../support/fxTextures"
import { FlameSlashFx } from "../../src/game/fx/FlameSlashFx"
import {
    FANDRAL_FLAME_SLASH_IMPACT_PROGRESS as impact,
    FANDRAL_FLAME_SLASH_DURATION_MS as duration,
    getFandralFlameSlashVisualSweepDistance,
    expandFandralFlameSlashBoundsForVisualSweep,
} from "../../src/game/creature/classes/FandralFlameSlash"

const buildCounter = createRequire(import.meta.url)("phaser/src/tweens/builders/NumberTweenBuilder") as (
    parent: Phaser.Tweens.TweenManager,
    config: object,
) => Phaser.Tweens.Tween
const stepMs = 5

it.each([1, 2, "switch"])("follows scene time with Phaser's number tween at %s", (speed) => {
    const { scene, hero, sprites, target } = slashArena()
    Object.assign(scene, { combatClock: new CombatClock(), children: { list: [] } })
    scene.setGameSpeed(speed === "switch" ? 1 : speed)
    let counter!: Phaser.Tweens.Tween
    Object.assign(scene.tweens, {
        addCounter(config: object) {
            const tween = buildCounter(scene.tweens, config)
            tween.reset()
            // Damage numbers create additional counters on contact.
            counter ??= tween
            return tween
        },
    })
    const hit = vi.spyOn(target, "takeDamage")
    hero.castAbility()
    counter.update(0)
    let elapsed = 0
    for (let i = 0; hero.casting && i < duration / stepMs + 2; i++) {
        if (speed === "switch" && i === 10) scene.setGameSpeed(2)
        if (i === 4) {
            counter.pause()
            const value = counter.getValue()
            counter.update(duration)
            expect(counter.getValue()).toBe(value)
            counter.resume()
        }
        counter.update(stepMs)
        elapsed += stepMs * (speed === "switch" ? (i >= 10 ? 2 : 1) : speed)
    }
    expect(Math.abs(elapsed - duration)).toBeLessThanOrEqual(stepMs)
    expect(hit).toHaveBeenCalledOnce()
    expect(sprites[0].active).toBe(false)
})

it.each(["up", "down", "left", "right"] as const)("fits every frame to the sweep facing %s without RNG", (dir) => {
    const { scene } = slashArena(dir)
    const rng = vi.spyOn(Phaser.Math.RND, "pick")
    const sprite = scene.add.sprite(0, 0, "fx-flame-slash")
    const frame = vi.fn(),
        scale = vi.spyOn(sprite, "setScale")
    Object.assign(sprite, { setFrame: frame })
    Object.assign(scene.add, { sprite: () => sprite })
    const bounds = { minX: 10, maxX: 170, minY: 5, maxY: 95 }
    const area = expandFandralFlameSlashBoundsForVisualSweep(bounds, dir, 60, 40)
    const fx = new FlameSlashFx(scene, bounds, dir, 8)
    const { meta, animations, clips } = fxTextures.get("fx-flame-slash")!.customData
    const flash = clips.play.phases.find(([id]: [string, number]) => id === "contact")[1] * animations.play.length
    const angle = { up: 0, down: Math.PI, left: -Math.PI / 2, right: Math.PI / 2 }[dir]
    const distance = getFandralFlameSlashVisualSweepDistance(dir, 60, 40)
    expect(sprite.rotation).toBe(angle)
    const [sx, sy] = scale.mock.calls.at(-1)!
    const w = sx * meta.logical.w * meta.resolution,
        h = sy! * meta.logical.h * meta.resolution
    const horizontal = dir === "up" || dir === "down"
    const [width, height] = horizontal ? [w, h] : [h, w]
    expect(width).toBeCloseTo(160)
    expect(height).toBeCloseTo(90)
    for (let i = 0; i <= 100; i++) {
        const t = i / 100
        fx.sample(t)
        expect(sprite.x).toBeCloseTo(90 + Math.cos(angle) * distance * (2 * t - 1))
        expect(sprite.y).toBeCloseTo(50 + Math.sin(angle) * distance * (2 * t - 1))
        expect(sprite.x - width / 2 >= area.minX && sprite.x + width / 2 <= area.maxX).toBe(true)
        expect(sprite.y - height / 2 >= area.minY && sprite.y + height / 2 <= area.maxY).toBe(true)
        const index = animations.play.indexOf(frame.mock.lastCall![0])
        expect(index).toBeGreaterThanOrEqual(0)
        if (t < impact) expect(index).toBeLessThan(flash)
        if (t === impact) expect(index).toBe(flash)
    }
    expect(frame.mock.lastCall![0]).toBe(animations.play.at(-1))
    fx.sample(impact / 2)
    fx.sample(0.9)
    expect(frame.mock.lastCall![0]).toBe(animations.play[flash])
    expect(rng).not.toHaveBeenCalled()
})

it.each(["died", "destroy", "gamestate", "shutdown", "dispose", "stop", "sprite"])("cancels stale callbacks after %s", (reason) => {
    for (const jump of [true, false]) {
        if (jump && reason === "sprite") continue
        const { scene, hero, target, events, land, advance, sprites, counters, stop, stopJump } = slashArena("up", 2, jump)
        const hit = vi.spyOn(target, "takeDamage")
        expect(hero.castAbility()).toBe(true)
        expect(hero.castAbility()).toBe(false)
        expect(sprites.length).toBe(jump ? 0 : 1)
        if (reason === "dispose") scene.disposeRoundResources()
        else if (reason === "sprite") sprites[0].destroy()
        else if (reason === "stop") {
            if (jump) stopJump()
            else counters[0].onStop()
        } else if (reason === "died" || reason === "destroy") hero.emit(reason)
        else events.emit(reason, "idle")
        if (jump) {
            land()
            expect(counters).toHaveLength(0)
        } else {
            advance(1)
            counters[0].onComplete()
            expect(stop).toHaveBeenCalledOnce()
            expect(sprites[0].active).toBe(false)
        }
        expect(hit).not.toHaveBeenCalled()
        expect(hero.casting).toBe(false)
        expect(events.listenerCount("gamestate") + events.listenerCount("shutdown")).toBe(0)
    }
})

it.each(["render", "shutdown", "gamestate", "dispose", "destroy"])("releases lethal contact on %s without extending combat", (end) => {
    const { scene, hero, target, events, advance, sprites, counters, stop } = slashArena()
    const hit = vi.spyOn(target, "takeDamage").mockImplementation(() => {
        events.emit("gamestate", "idle")
        return 1
    })
    hero.castAbility()
    const sprite = sprites[0]
    const destroy = vi.spyOn(sprite, "destroy")
    const frame = vi.fn()
    Object.assign(sprite, { setFrame: frame })
    if (end === "shutdown") counters[0].onComplete() // fallback without an intermediate sample
    else advance(impact)
    expect(hero.casting).toBe(false)
    expect(stop).toHaveBeenCalledOnce()
    expect(sprite.active).toBe(true)
    advance(1)
    counters[0].onComplete()
    expect(hit).toHaveBeenCalledOnce()
    expect(frame).toHaveBeenLastCalledWith("flame-slash-6")
    if (end === "dispose") scene.disposeRoundResources()
    else if (end === "destroy") sprite.destroy()
    else events.emit(end, "fighting")
    expect(sprite.active).toBe(false)
    for (const event of ["render", "shutdown", "gamestate"]) expect(events.listenerCount(event)).toBe(0)
    events.emit("render")
    expect(destroy).toHaveBeenCalledOnce()
})

it.each([true, false])("revalidates a lost target on landing (replacement %s)", (replacement) => {
    const { hero, target, enemy, land, counters, sprites } = slashArena("right", 2, true)
    hero.castAbility()
    expect(sprites).toHaveLength(0)
    target.canBeTargeted = false
    const next = replacement ? enemy() : undefined
    vi.spyOn(hero, "getClosestEnemy").mockReturnValue(next)
    land()
    expect(hero.target).toBe(next)
    expect(hero.casting).toBe(replacement)
    expect(counters).toHaveLength(replacement ? 1 : 0)
    if (next) {
        const hit = vi.spyOn(next, "takeDamage")
        expect(counters[0]).toMatchObject({ duration, ease: "Sine.easeInOut" })
        counters[0].onComplete()
        counters[0].onComplete()
        expect(hit).toHaveBeenCalledOnce()
    }
})
