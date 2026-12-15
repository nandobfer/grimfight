import { describe, expect, it, vi } from "vitest"
import { bindItemSpriteLifecycle, GAME_OVER_EVENT } from "../../src/game/systems/Items/ItemSpriteLifecycle"

type Fn = (...args: never[]) => void

class FakeEmitter {
    private readonly map = new Map<string, Fn[]>()

    once(event: string, fn: Fn) {
        const wrapped: Fn = ((...args: never[]) => {
            this.off(event, wrapped)
            fn(...args)
        }) as Fn
        ;(wrapped as unknown as { original: Fn }).original = fn
        this.map.set(event, [...(this.map.get(event) ?? []), wrapped])
        return this
    }

    off(event: string, fn?: Fn) {
        this.map.set(
            event,
            (this.map.get(event) ?? []).filter((entry) => entry !== fn && (entry as unknown as { original?: Fn }).original !== fn)
        )
        return this
    }

    emit(event: string) {
        for (const fn of [...(this.map.get(event) ?? [])]) (fn as () => void)()
    }

    listenerCount(event: string) {
        return this.map.get(event)?.length ?? 0
    }
}

class FakeSprite extends FakeEmitter {
    destroyed = false
    destroy = vi.fn(() => {
        if (this.destroyed) return
        this.destroyed = true
        this.emit("destroy")
    })
}

describe("Item sprite lifecycle", () => {
    it("keeps the scene gameover listeners flat across successive encounter rebuilds", () => {
        const sceneEvents = new FakeEmitter()
        const baseline = sceneEvents.listenerCount(GAME_OVER_EVENT)

        for (let rebuild = 0; rebuild < 25; rebuild++) {
            // Rebuild an equipped encounter: new item copies, then the floor is cleared.
            const sprites = Array.from({ length: 3 }, () => new FakeSprite())
            for (const sprite of sprites) bindItemSpriteLifecycle(sprite, sceneEvents)
            expect(sceneEvents.listenerCount(GAME_OVER_EVENT)).toBe(baseline + sprites.length)

            for (const sprite of sprites) sprite.destroy()
            expect(sceneEvents.listenerCount(GAME_OVER_EVENT)).toBe(baseline)
        }
    })

    it("still destroys live item sprites on game over and runs the destroy cleanup once", () => {
        const sceneEvents = new FakeEmitter()
        const sprite = new FakeSprite()
        const onDestroy = vi.fn()
        bindItemSpriteLifecycle(sprite, sceneEvents, onDestroy)

        sceneEvents.emit(GAME_OVER_EVENT)

        expect(sprite.destroy).toHaveBeenCalledWith(true)
        expect(onDestroy).toHaveBeenCalledOnce()
        expect(sceneEvents.listenerCount(GAME_OVER_EVENT)).toBe(0)
    })
})
