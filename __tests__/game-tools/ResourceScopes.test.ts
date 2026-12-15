import { EventEmitter } from "node:events"
import { describe, expect, it, vi } from "vitest"
import { Lifetime } from "../../src/game/tools/Lifetime"
import { ResourceScopes } from "../../src/game/tools/ResourceScopes"

describe("Lifetime listeners", () => {
    it("removes only its own listener, never a third-party listener on the same event", () => {
        const emitter = new EventEmitter()
        const thirdParty = vi.fn()
        const own = vi.fn()
        emitter.on("hit", thirdParty)

        const lifetime = new Lifetime().on(emitter, "hit", own)
        expect(emitter.listenerCount("hit")).toBe(2)

        lifetime.dispose()
        lifetime.dispose()

        emitter.emit("hit")
        expect(own).not.toHaveBeenCalled()
        expect(thirdParty).toHaveBeenCalledTimes(1)
        expect(emitter.listenerCount("hit")).toBe(1)
    })

    it("once listeners fire a single time and are dropped on dispose when they never fired", () => {
        const emitter = new EventEmitter()
        const handler = vi.fn()
        const fired = new Lifetime().once(emitter, "end", handler)
        emitter.emit("end")
        emitter.emit("end")
        expect(handler).toHaveBeenCalledTimes(1)
        fired.dispose()

        new Lifetime().once(emitter, "end", handler).dispose()
        expect(emitter.listenerCount("end")).toBe(0)
    })

    it("does not register anything once disposed", () => {
        const emitter = new EventEmitter()
        const lifetime = new Lifetime()
        lifetime.dispose()

        lifetime.on(emitter, "hit", () => {})
        lifetime.once(emitter, "hit", () => {})

        expect(emitter.listenerCount("hit")).toBe(0)
    })

    it("removes timers and tweens exactly once", () => {
        const timer = { remove: vi.fn() }
        const tween = { stop: vi.fn(), remove: vi.fn() }
        const lifetime = new Lifetime().addTimer(timer).addTween(tween)

        lifetime.dispose()
        lifetime.dispose()

        expect(timer.remove).toHaveBeenCalledTimes(1)
        expect(tween.stop).toHaveBeenCalledTimes(1)
        expect(tween.remove).toHaveBeenCalledTimes(1)
    })
})

describe("ResourceScopes", () => {
    it("renewing a key many times keeps a single scope and a single listener", () => {
        const owner = new EventEmitter()
        const scopes = new ResourceScopes()
        const handler = vi.fn()

        for (let refresh = 0; refresh < 100; refresh++) {
            scopes.renew("item:a").on(owner, "damage-taken", handler)
        }

        expect(scopes.size).toBe(1)
        expect(owner.listenerCount("damage-taken")).toBe(1)
        owner.emit("damage-taken")
        expect(handler).toHaveBeenCalledTimes(1)
    })

    it("keeps distinct keys independent", () => {
        const owner = new EventEmitter()
        const scopes = new ResourceScopes()
        const first = vi.fn()
        const second = vi.fn()
        scopes.renew("item:a").on(owner, "cast", first)
        scopes.renew("item:b").on(owner, "cast", second)

        scopes.release("item:a")
        owner.emit("cast")

        expect(first).not.toHaveBeenCalled()
        expect(second).toHaveBeenCalledTimes(1)
        expect(scopes.keys()).toEqual(["item:b"])
    })

    it("releases by prefix and all at once, idempotently", () => {
        const owner = new EventEmitter()
        const scopes = new ResourceScopes()
        scopes.renew("trait:Holy").on(owner, "cast", () => {})
        scopes.renew("trait:Holy:extra").on(owner, "cast", () => {})
        scopes.renew("aura:x").on(owner, "healed", () => {})

        scopes.releaseWhere("trait:")
        expect(scopes.keys()).toEqual(["aura:x"])
        expect(owner.listenerCount("cast")).toBe(0)

        scopes.releaseAll()
        scopes.releaseAll()
        expect(scopes.release("aura:x")).toBe(false)
        expect(scopes.size).toBe(0)
        expect(owner.listenerCount("healed")).toBe(0)
    })

    it("a disposer may renew another key while everything is being released", () => {
        const scopes = new ResourceScopes()
        const late = vi.fn()
        scopes.renew("item:a").add(() => scopes.renew("item:a:refresh").add(late))

        scopes.releaseAll()

        expect(late).toHaveBeenCalledTimes(1)
        expect(scopes.size).toBe(0)
    })
})
