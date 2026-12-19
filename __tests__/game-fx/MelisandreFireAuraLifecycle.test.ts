import { natureArena } from "../support/natureArena"
import { EventEmitter } from "node:events"
import { expect, it, vi } from "vitest"
import { EventBus } from "../../src/game/tools/EventBus"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { FireEmpowerment } from "../../src/game/objects/StatusEffect/FireEmpowerment"
import { fireVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { fxTextures } from "../support/fxTextures"

function start() {
    const { scene, hero } = natureArena()
    const events = new EventEmitter(),
        add = vi.fn()
    Object.assign(scene, { events, perRoundFx: { add, clear: vi.fn() } })
    const { animations, clips, meta } = fxTextures.get(fireVisuals.empowerment.textureKey)!.customData
    const effect = new FireEmpowerment(hero, hero, clips.play.duration * 4, 0.1, 0.2)
    const initial = EventBus.listenerCount("gamestate")
    const baseSpeed = hero.attackSpeed
    effect.start()
    const sprite = add.mock.calls[0][0] as Phaser.GameObjects.Sprite
    const setFrame = vi.fn().mockReturnValue(sprite)
    sprite.setFrame = setFrame
    return { scene, hero, effect, events, sprite, setFrame, frames: animations.play, clip: clips.play, meta, initial, baseSpeed }
}

it("advances the aura and expires the bonus through the group's combat clock after switching to 2x", () => {
    const { scene, hero, effect, setFrame, frames, clip, sprite, baseSpeed } = start()
    const clock = new CombatClock()
    scene.combatClock = clock
    let now = 0
    const step = (rawDelta: number) => {
        now += rawDelta
        clock.advance(rawDelta)
        scene.playerTeam.preUpdate(now, rawDelta)
    }
    const dt = 1000 / clip.fps
    step(1.25 * dt)
    expect(setFrame).toHaveBeenLastCalledWith(frames[1])
    clock.setSpeed(2)
    step(dt)
    expect(setFrame).toHaveBeenLastCalledWith(frames[3])
    step((effect.duration - clock.nowMs - dt) / 2)
    expect(sprite.active).toBe(true)
    expect(hero.attackSpeed).toBeGreaterThan(baseSpeed)
    step(dt / 2)
    expect(effect.isActive).toBe(false)
    expect(sprite.active).toBe(false)
    expect(hero.attackSpeed).toBeCloseTo(baseSpeed)
})

it("samples combat time once, including wrap, pause and refresh", () => {
    const pick = vi.spyOn(Phaser.Math.RND, "pick"),
        weighted = vi.spyOn(Phaser.Math.RND, "weightedPick")
    const { effect, sprite, setFrame, frames, clip } = start()
    const dt = 1000 / clip.fps
    effect.update(dt * 1.2)
    effect.update(0)
    expect(setFrame).toHaveBeenCalledExactlyOnceWith(frames[1])
    effect.update(dt * 2)
    expect(setFrame).toHaveBeenLastCalledWith(frames[3])
    effect.update(clip.duration - 3 * dt)
    expect(setFrame).toHaveBeenLastCalledWith(frames[0])
    sprite.emit("animationcomplete")
    expect(effect.isActive && sprite.active).toBe(true)
    effect.update(3 * dt)
    effect.resetDuration()
    effect.update(dt / 2)
    expect(setFrame).toHaveBeenLastCalledWith(frames[0])
    expect(pick).not.toHaveBeenCalled()
    expect(weighted).not.toHaveBeenCalled()
    effect.cancel()
})

it("reuses the clip across rounds with equivalent elapsed time and no leftover subscriptions", () => {
    const { scene, hero, events, effect, initial, clip, frames } = start()
    effect.cancel()
    const create = vi.spyOn(scene.anims, "create")
    const add = vi.mocked(scene.perRoundFx.add)
    for (const steps of [1, 3, 17]) {
        effect.start()
        const sprite = add.mock.calls.at(-1)![0] as Phaser.GameObjects.Sprite
        const setFrame = vi.fn().mockReturnValue(sprite)
        sprite.setFrame = setFrame
        const elapsed = clip.duration * 1.37
        for (let i = 0; i < steps; i++) effect.update(elapsed / steps)
        expect(setFrame).toHaveBeenLastCalledWith(frames[Math.floor(clip.count * 0.37)])
        scene.disposeRoundResources()
        expect(hero.statusEffects.size).toBe(0)
        expect(sprite.active).toBe(false)
        expect(events.eventNames()).toEqual([])
        expect(EventBus.listenerCount("gamestate")).toBe(initial)
    }
    expect(create).not.toHaveBeenCalled()
})

it("follows the final transform after physics independently of the crop", () => {
    const { hero, events, sprite, effect, meta, clip } = start()
    for (let i = 0; i < clip.count; i++) {
        effect.update(1000 / clip.fps)
        hero.setPosition(100 + i, 250 - i)
            .setDepth(i)
            .setScale(i % 2 ? -1.4 : 0.5)
        events.emit("postupdate")
        expect([sprite.x, sprite.y, sprite.depth, sprite.scaleX]).toEqual([
            hero.x,
            hero.y - 18,
            i + 2,
            (i % 2 ? 1.4 : 0.75) / meta.resolution,
        ])
    }
    effect.cancel()
})

it.each(["expire", "cancel", "reset", "death", "sprite", "idle", "shutdown", "round"])("disposes once on %s", (end) => {
    const { scene, hero, effect, events, sprite, setFrame, initial } = start()
    const destroy = vi.spyOn(sprite, "destroy")
    expect(events.listenerCount("postupdate")).toBe(1)
    if (end === "expire") effect.update(effect.duration)
    if (end === "cancel") effect.cancel()
    if (end === "reset") hero.reset()
    if (end === "death") hero.die()
    if (end === "sprite") sprite.destroy()
    if (end === "idle") EventBus.emit("gamestate", "idle")
    if (end === "shutdown") events.emit("shutdown")
    if (end === "round") scene.disposeRoundResources()
    expect(sprite.active).toBe(false)
    expect(events.listenerCount("postupdate") + events.listenerCount("shutdown")).toBe(0)
    expect(EventBus.listenerCount("gamestate")).toBe(initial)
    if (end === "sprite") expect(effect.isActive).toBe(true)
    effect.update(effect.duration / 3)
    effect.expire()
    expect(setFrame).not.toHaveBeenCalled()
    expect(destroy).toHaveBeenCalledOnce()
})
