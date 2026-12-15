import { EventEmitter } from "node:events"
import { describe, expect, it, vi } from "vitest"
import { Lifetime } from "../../src/game/tools/Lifetime"

class FakeTweenManager {
    private tweens = new Set<FakeTween>()

    add() {
        const tween = new FakeTween(this)
        this.tweens.add(tween)
        return tween
    }

    remove(tween: FakeTween) {
        this.tweens.delete(tween)
    }

    get count() {
        return this.tweens.size
    }
}

class FakeTween {
    stopped = false
    constructor(private manager: FakeTweenManager) {}
    stop() {
        this.stopped = true
    }
    remove() {
        this.manager.remove(this)
    }
}

/** Mirrors the boss aura glow: an infinite tween tied to the owner's lifetime. */
function createGlowingOwner(tweens: FakeTweenManager) {
    const owner = new EventEmitter()
    const lifetime = new Lifetime()
    lifetime.addTween(tweens.add())
    lifetime.bindTo(owner, ["destroy"])
    return owner
}

describe("Lifetime", () => {
    it("runs every disposer exactly once even when disposed repeatedly", () => {
        const first = vi.fn()
        const second = vi.fn()
        const lifetime = new Lifetime().add(first).add(second)

        lifetime.dispose()
        lifetime.dispose()

        expect(first).toHaveBeenCalledTimes(1)
        expect(second).toHaveBeenCalledTimes(1)
        expect(lifetime.disposed).toBe(true)
        expect(lifetime.size).toBe(0)
    })

    it("disposes in reverse order and keeps going when a disposer throws", () => {
        const calls: string[] = []
        const lifetime = new Lifetime()
            .add(() => calls.push("first"))
            .add(() => {
                throw new Error("boom")
            })
            .add(() => calls.push("last"))

        lifetime.dispose()

        expect(calls).toEqual(["last", "first"])
    })

    it("runs disposers added after disposal immediately", () => {
        const lifetime = new Lifetime()
        lifetime.dispose()

        const late = vi.fn()
        lifetime.add(late)

        expect(late).toHaveBeenCalledTimes(1)
    })

    it("forgets released disposers without running them", () => {
        const handedOff = vi.fn()
        const lifetime = new Lifetime().add(handedOff)

        lifetime.release(handedOff)
        lifetime.dispose()

        expect(handedOff).not.toHaveBeenCalled()
    })

    it("stops and removes tweens and timers", () => {
        const tweens = new FakeTweenManager()
        const tween = tweens.add()
        const timer = { remove: vi.fn() }
        const lifetime = new Lifetime().addTween(tween).addTimer(timer)

        lifetime.dispose()

        expect(tween.stopped).toBe(true)
        expect(tweens.count).toBe(0)
        expect(timer.remove).toHaveBeenCalledWith(false)
    })

    it("disposes when the bound owner emits any bound event and leaves no listeners behind", () => {
        for (const event of ["destroy", "died"]) {
            const owner = new EventEmitter()
            const dispose = vi.fn()
            new Lifetime().add(dispose).bindTo(owner, ["destroy", "died"])

            owner.emit(event)
            owner.emit(event)

            expect(dispose).toHaveBeenCalledTimes(1)
            expect(owner.listenerCount("destroy")).toBe(0)
            expect(owner.listenerCount("died")).toBe(0)
        }
    })

    it("removes owner listeners when disposed by another path", () => {
        const owner = new EventEmitter()
        const lifetime = new Lifetime().bindTo(owner, ["destroy", "died"])

        lifetime.dispose()

        expect(owner.listenerCount("destroy")).toBe(0)
        expect(owner.listenerCount("died")).toBe(0)
    })

    it("disposes on matching emitter payloads and removes the listener", () => {
        const bus = new EventEmitter()
        const dispose = vi.fn()
        new Lifetime().add(dispose).listen<string>(bus, "gamestate", (state) => state === "idle")

        bus.emit("gamestate", "fighting")
        expect(dispose).not.toHaveBeenCalled()

        bus.emit("gamestate", "idle")
        expect(dispose).toHaveBeenCalledTimes(1)
        expect(bus.listenerCount("gamestate")).toBe(0)
    })

    it("does not accumulate glow tweens when owners are created and destroyed repeatedly", () => {
        const tweens = new FakeTweenManager()

        for (let cycle = 0; cycle < 25; cycle++) {
            const owner = createGlowingOwner(tweens)
            expect(tweens.count).toBe(1)
            owner.emit("destroy")
            expect(tweens.count).toBe(0)
        }
    })
})
