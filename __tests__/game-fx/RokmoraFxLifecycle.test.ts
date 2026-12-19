import { expect, it, vi } from "vitest"
import { rockArena } from "../support/rokmoraArena"
import { RokmoraChaliceWaveFx } from "../../src/game/fx/RokmoraChaliceWaveFx"
import { GraphicsQualityController } from "../../src/game/systems/Graphics/GraphicsQualityController"
import wave from "../../public/assets/particles/rig/rokmora-chalice-wave.json"
import { ROKMORA_ARCHER_STAR_DELAY_MS as delay } from "../../src/game/creature/classes/RokmoraConstellations"

it.each(["low", "normal", "high"] as const)("keeps the %s flight when the light budget runs out", (preset) => {
    const { scene, shoot, events, partsOf, zones } = rockArena()
    const light = { setPosition: vi.fn() },
        remove = vi.fn()
    const quality = new GraphicsQualityController({
        capabilities: { webgl: true },
        bus: { on: vi.fn(), off: vi.fn(), emit: vi.fn() },
        lights: { add: () => light, remove },
    })
    quality.setPreset(preset)
    Object.assign(scene, { graphicsQuality: quality })
    shoot()
    const owned = quality.lightBudget.owns(light)
    if (preset === "high") expect(owned).toBe(true)
    quality.lightBudget.setLimit(0)
    zones[0].setPosition(31, 44)
    events.emit("postupdate")
    expect(partsOf("star-flight")[0].x).toBe(31)
    expect(light.setPosition).not.toHaveBeenCalled()
    events.emit("gamestate", "idle")
    expect(remove).toHaveBeenCalledTimes(Number(owned))
    quality.dispose()
})

it("samples the wave from the current value's progress before the parent tween catches up", () => {
    const { scene, rock, partsOf } = rockArena()
    const stop = vi.fn()
    const addCounter = vi.fn(() => ({ stop }))
    Object.assign(scene.tweens, { addCounter })
    new RokmoraChaliceWaveFx(rock)
    const [sprite] = partsOf("chalice-wave")
    const [config] = Reflect.get(addCounter.mock.calls, 0)
    for (const progress of [0, 0.13, 0.26, 0.52, 0.78]) {
        const radius = config.from + (config.to - config.from) * progress
        rock.x += 1
        config.onUpdate({ progress: 0, data: [{ progress }], getValue: () => radius })
        expect(sprite.setFrame).toHaveBeenLastCalledWith(wave.animations.play[Math.floor(progress * wave.animations.play.length)])
        expect(sprite.x).toBe(rock.x)
        expect(sprite.scaleX * 50 * wave.meta.resolution).toBeCloseTo(radius)
    }
    config.onStop()
    expect(stop).toHaveBeenCalledOnce()
    expect(sprite.active).toBe(false)
})

it.each(["owner", "target", "wall", "idle", "shutdown", "zone", "expiry"])("disposes flight on %s", (reason) => {
    const { scene, shoot, rock, target, frame, partsOf, zones, events } = rockArena()
    let wall = () => {}
    const destroy = vi.fn()
    Object.assign(scene.physics.add, {
        collider: (_: unknown, __: unknown, cb: () => void) => {
            wall = cb
            return { destroy }
        },
    })
    const hit = shoot()
    expect(partsOf("star-flight")).toHaveLength(1)
    switch (reason) {
        case "owner":
            rock.emit("died")
            break
        case "target":
            target.emit("died")
            break
        case "wall":
            wall()
            break
        case "idle":
            events.emit("gamestate", "idle")
            break
        case "zone":
            zones[0].destroy()
            break
        case "expiry":
            frame(3000)
            break
        default:
            events.emit(reason)
    }
    expect.soft(hit?.destroyed).toBe(true)
    expect(destroy).toHaveBeenCalledOnce()
    expect(events.listenerCount("postupdate")).toBe(0)
    expect(partsOf("star-flight")).toHaveLength(0)
    expect(zones[0].active).toBe(false)
})

it("cancels a charge and wave on death and recreates one orbit on return", () => {
    const { rock, frame, partsOf, zones } = rockArena()
    rock.landAttack()
    frame(1)
    new RokmoraChaliceWaveFx(rock)
    rock.active = false
    rock.emit("died")
    expect(partsOf("star")).toHaveLength(0)
    expect(partsOf("chalice-wave")).toHaveLength(0)
    rock.active = true
    frame(delay)
    expect(zones).toHaveLength(0)
    expect(partsOf("star")).toHaveLength(6)
})
