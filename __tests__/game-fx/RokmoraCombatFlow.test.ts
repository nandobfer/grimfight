import { expect, it, vi } from "vitest"
import { rockArena, timedRockArena } from "../support/rokmoraArena"
import wave from "../../public/assets/particles/rig/rokmora-chalice-wave.json"
import { Heal } from "../../src/game/fx/Heal"
import { EventBus } from "../../src/game/tools/EventBus"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import {
    calculateRokmoraDragonShield,
    calculateRokmoraChaliceHealingPerAlly,
    ROKMORA_CONSTELLATION_DURATION_MS as duration,
    ROKMORA_CHALICE_TICK_MS as tick,
} from "../../src/game/creature/classes/RokmoraConstellations"

it("grants the pre-mitigation shield only in Dragon", () => {
    const { rock, target, frame } = rockArena()
    const shield = vi.spyOn(rock, "gainShield")
    rock.takeDamage(10, target, "normal")
    expect(shield).not.toHaveBeenCalled()
    frame(duration)
    rock.takeDamage(10, target, "normal")
    expect(shield).toHaveBeenCalledExactlyOnceWith(calculateRokmoraDragonShield(10, rock.armor), {
        healer: rock,
        source: rock.abilityName,
    })
})

it.each([0, 1, 2])("heals %i wounded members including a distant summon independently of wave size", (count) => {
    const { rock, scene, playerTeam, frame, partsOf } = rockArena()
    const summon = new Skeleton(scene, "skeleton")
    playerTeam.minions.add(summon)
    summon.refreshStats()
    summon.setPosition(700, 0)
    summon.update = () => {}
    const members = [rock, summon]
    const heals = members.map((u, i) => {
        u.health = u.maxHealth * (i < count ? 0.5 : 1)
        return vi.spyOn(u, "heal")
    })
    const fx = vi.spyOn(Heal.prototype, "initAnimation")
    frame(2 * duration + tick)
    expect(partsOf("chalice-wave")).toHaveLength(1)
    expect(fx).toHaveBeenCalledTimes(count)
    heals.forEach((heal, i) => {
        if (i < count)
            expect(heal).toHaveBeenCalledWith(calculateRokmoraChaliceHealingPerAlly(rock.maxHealth, count), {
                healer: rock,
                source: rock.abilityName,
            })
        else expect(heal).not.toHaveBeenCalled()
    })
    fx.mockRestore()
    EventBus.emit("gamestate", "idle")
    expect(partsOf("chalice-wave")).toHaveLength(0)
})

it("pauses and accelerates the real Chalice counter, then releases the active wave on finishRound", ({ onTestFinished }) => {
    vi.useFakeTimers()
    onTestFinished(() => {
        vi.useRealTimers()
    })
    const { scene, rock, frame, partsOf, events, advance } = timedRockArena()
    onTestFinished(() => {
        events.emit("shutdown")
    })
    frame(2 * duration)
    const subscriptions = () => [
        rock.listeners("died"),
        rock.listeners("destroy"),
        events.listeners("shutdown"),
        EventBus.listeners("gamestate"),
    ]
    const before = subscriptions()
    const counters = vi.spyOn(scene.tweens, "addCounter")
    frame(tick)
    const [sprite] = partsOf("chalice-wave")
    const added = subscriptions().map((list, i) => list.filter((fn) => !before[i].includes(fn)))
    for (const list of added) expect(list.length).toBeGreaterThan(0)
    expect(counters).toHaveBeenCalledOnce()
    const counter = counters.mock.results[0].value as Phaser.Tweens.Tween
    const { from, to } = counters.mock.calls[0][0]
    function sample(ms: number) {
        const progress = ms / counter.duration
        const radius = Number(from) + (Number(to) - Number(from)) * Math.sin((progress * Math.PI) / 2)
        expect(sprite.setFrame).toHaveBeenLastCalledWith(wave.animations.play[Math.floor(progress * wave.animations.play.length)])
        expect(sprite.scaleX * 50 * wave.meta.resolution).toBeCloseTo(radius)
    }
    // First manager update initializes the counter; subsequent steps each advance 20 ms.
    advance(7)
    sample(120)
    scene.game.pause()
    advance(45)
    sample(120)
    scene.game.resume()
    scene.setManualGameSpeed(2)
    advance(5)
    sample(320)
    scene.setManualGameSpeed(1)
    advance(3)
    sample(380)
    expect(sprite.active && counter.isPlaying()).toBe(true)
    const updates = vi.mocked(sprite.setFrame).mock.calls.length
    scene.finishRound()
    expect(scene.state).toBe("idle")
    expect(sprite.active).toBe(false)
    expect(scene.tweens.getTweens().includes(counter)).toBe(false)
    subscriptions().forEach((list, i) => expect(list.some((fn) => added[i].includes(fn))).toBe(false))
    advance(40)
    expect(sprite.setFrame).toHaveBeenCalledTimes(updates)
    expect(partsOf("chalice-wave")).toHaveLength(0)
})
