import { EventEmitter } from "node:events"
import { describe, expect, it } from "vitest"
import { FxLifecycle, registerLightResources } from "../../src/game/fx/FxLifecycle"

class FakeClock {
    timers: Array<{ at: number; callback: () => void; removed: boolean }> = []
    now = 0

    delayedCall(delayMs: number, callback: () => void) {
        const timer = { at: this.now + delayMs, callback, removed: false }
        this.timers.push(timer)
        return { remove: () => (timer.removed = true) }
    }

    advance(ms: number) {
        this.now += ms
        for (const timer of this.timers) {
            if (!timer.removed && timer.at <= this.now) {
                timer.removed = true
                timer.callback()
            }
        }
    }

    get activeTimers() {
        return this.timers.filter((timer) => !timer.removed).length
    }
}

/** An FX wired like FxSprite: ending releases the lifecycle (destroy). */
function createFx() {
    const bus = new EventEmitter()
    const clock = new FakeClock()
    const resources = { lightRemoved: 0, tweenStopped: 0, updateListeners: 1 }
    let ended = 0
    const lifecycle: FxLifecycle = new FxLifecycle(bus, () => {
        ended += 1
        lifecycle.release()
    })
    lifecycle.start()
    lifecycle.addDisposer(() => {
        resources.updateListeners -= 1
        resources.tweenStopped += 1
        resources.lightRemoved += 1
    })

    return { bus, clock, resources, lifecycle, ended: () => ended }
}

describe("FxLifecycle", () => {
    it("survives the start of combat and ends at round end, releasing listener, light and tween", () => {
        const fx = createFx()

        fx.bus.emit("gamestate", "fighting")
        expect(fx.ended()).toBe(0)
        expect(fx.bus.listenerCount("gamestate")).toBe(1)

        fx.bus.emit("gamestate", "idle")

        expect(fx.ended()).toBe(1)
        expect(fx.bus.listenerCount("gamestate")).toBe(0)
        expect(fx.resources).toEqual({ lightRemoved: 1, tweenStopped: 1, updateListeners: 0 })
    })

    it("ends by itself after its maximum lifetime even if the animation never completes", () => {
        const fx = createFx()
        const lifetime = 1000
        fx.lifecycle.setMaxLifetime(fx.clock, lifetime)

        fx.clock.advance(lifetime - 1)
        expect(fx.ended()).toBe(0)

        fx.clock.advance(1)
        expect(fx.ended()).toBe(1)
        expect(fx.bus.listenerCount("gamestate")).toBe(0)
        expect(fx.resources.lightRemoved).toBe(1)
    })

    it("destroying early removes the lifetime timer and the round listener; releasing twice is harmless", () => {
        const fx = createFx()
        fx.lifecycle.setMaxLifetime(fx.clock, 1000)

        fx.lifecycle.release()
        fx.lifecycle.release()

        expect(fx.clock.activeTimers).toBe(0)
        expect(fx.bus.listenerCount("gamestate")).toBe(0)
        expect(fx.resources).toEqual({ lightRemoved: 1, tweenStopped: 1, updateListeners: 0 })

        fx.bus.emit("gamestate", "idle")
        fx.clock.advance(5000)
        expect(fx.ended()).toBe(0)
    })

    it("round end releases the production light resources: update listener, tween and light", () => {
        const bus = new EventEmitter()
        const lifecycle: FxLifecycle = new FxLifecycle(bus, () => lifecycle.release())
        lifecycle.start()

        const light = { id: "light" }
        const tween = { stopped: 0, stop() { this.stopped += 1 } }
        const removedTweens: unknown[] = []
        const removedLights: unknown[] = []
        const events = new EventEmitter()
        let released = 0
        let followed = 0

        registerLightResources(
            lifecycle,
            {
                events,
                tweens: { remove: (value: typeof tween) => removedTweens.push(value) },
                lights: { removeLight: (value: typeof light) => removedLights.push(value) },
            },
            light,
            tween,
            () => (followed += 1),
            () => (released += 1)
        )

        events.emit("update")
        expect(followed).toBe(1)
        expect(events.listenerCount("update")).toBe(1)

        bus.emit("gamestate", "fighting")
        expect(events.listenerCount("update")).toBe(1)

        bus.emit("gamestate", "idle")
        events.emit("update")

        expect(events.listenerCount("update")).toBe(0)
        expect(followed).toBe(1)
        expect(tween.stopped).toBe(1)
        expect(removedTweens).toEqual([tween])
        expect(removedLights).toEqual([light])
        expect(released).toBe(1)
        expect(bus.listenerCount("gamestate")).toBe(0)
    })

    it("resetting the lifetime keeps a single timer", () => {
        const fx = createFx()
        fx.lifecycle.setMaxLifetime(fx.clock, 1000)
        fx.lifecycle.setMaxLifetime(fx.clock, 2000)

        expect(fx.clock.activeTimers).toBe(1)
    })
})
