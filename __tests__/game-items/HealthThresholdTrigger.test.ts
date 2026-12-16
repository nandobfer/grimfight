import { describe, expect, it, vi } from "vitest"
import { armHealthThresholdTrigger, isAtOrBelowHealthRatio } from "../../src/game/systems/Items/HealthThresholdTrigger"
import { Lifetime } from "../../src/game/tools/Lifetime"
import { ResourceScopes } from "../../src/game/tools/ResourceScopes"
import { FakeEmitter } from "../support/fakePhaser"

const THRESHOLD = 0.5

function createHolder() {
    return Object.assign(new FakeEmitter(), { health: 100, maxHealth: 100 })
}

type Holder = ReturnType<typeof createHolder>

function hit(holder: Holder, ratio: number) {
    holder.health = holder.maxHealth * ratio
    holder.emit("damage-taken", 1)
}

describe("isAtOrBelowHealthRatio", () => {
    it("compares the health ratio inclusively", () => {
        expect(isAtOrBelowHealthRatio(100, 100, THRESHOLD)).toBe(false)
        expect(isAtOrBelowHealthRatio(100 * THRESHOLD, 100, THRESHOLD)).toBe(true)
        expect(isAtOrBelowHealthRatio(0, 100, THRESHOLD)).toBe(true)
    })

    it("never qualifies a holder without max health", () => {
        expect(isAtOrBelowHealthRatio(0, 0, THRESHOLD)).toBe(false)
        expect(isAtOrBelowHealthRatio(-5, -1, THRESHOLD)).toBe(false)
        expect(isAtOrBelowHealthRatio(0, Number.NaN, THRESHOLD)).toBe(false)
    })
})

describe("armHealthThresholdTrigger", () => {
    it("fires once on the first hit at or below the threshold and removes its own listener", () => {
        const holder = createHolder()
        const scope = new Lifetime()
        const onTrigger = vi.fn()
        armHealthThresholdTrigger(scope, holder, THRESHOLD, onTrigger)
        expect(holder.listenerCount("damage-taken")).toBe(1)

        hit(holder, THRESHOLD * 1.5)
        expect(onTrigger).not.toHaveBeenCalled()

        for (let index = 0; index < 5; index++) hit(holder, THRESHOLD * 0.5)

        expect(onTrigger).toHaveBeenCalledTimes(1)
        expect(holder.listenerCount("damage-taken")).toBe(0)
        expect(scope.size).toBe(0)
    })

    it("never removes other listeners of the same event", () => {
        const holder = createHolder()
        const other = vi.fn()
        holder.on("damage-taken", other)
        armHealthThresholdTrigger(new Lifetime(), holder, THRESHOLD, () => {})

        hit(holder, 0)
        hit(holder, 0)

        expect(holder.listenerCount("damage-taken")).toBe(1)
        expect(other).toHaveBeenCalledTimes(2)
    })

    it("disposing the scope before the trigger disarms it", () => {
        const holder = createHolder()
        const scope = new Lifetime()
        const onTrigger = vi.fn()
        armHealthThresholdTrigger(scope, holder, THRESHOLD, onTrigger)

        scope.dispose()
        hit(holder, 0)

        expect(onTrigger).not.toHaveBeenCalled()
        expect(holder.listenerCount("damage-taken")).toBe(0)
    })

    it("a disposed scope arms nothing", () => {
        const holder = createHolder()
        const scope = new Lifetime()
        scope.dispose()
        armHealthThresholdTrigger(scope, holder, THRESHOLD, () => {})

        expect(holder.listenerCount("damage-taken")).toBe(0)
    })

    it("a renewed scope (next round) arms a fresh single trigger", () => {
        const holder = createHolder()
        const scopes = new ResourceScopes()
        const onTrigger = vi.fn()

        for (let round = 1; round <= 3; round++) {
            holder.health = holder.maxHealth
            armHealthThresholdTrigger(scopes.renew("item:sterak"), holder, THRESHOLD, onTrigger)
            hit(holder, 0)
            hit(holder, 0)
            expect(onTrigger).toHaveBeenCalledTimes(round)
        }
        expect(holder.listenerCount("damage-taken")).toBe(0)
    })

    it("damage dealt from inside the effect does not fire it again", () => {
        const holder = createHolder()
        const onTrigger = vi.fn(() => hit(holder, 0))
        armHealthThresholdTrigger(new Lifetime(), holder, THRESHOLD, onTrigger)

        hit(holder, 0)

        expect(onTrigger).toHaveBeenCalledTimes(1)
    })

    it("a holder without max health never fires", () => {
        const holder = createHolder()
        holder.maxHealth = 0
        const onTrigger = vi.fn()
        armHealthThresholdTrigger(new Lifetime(), holder, THRESHOLD, onTrigger)

        holder.health = 0
        holder.emit("damage-taken", 1)

        expect(onTrigger).not.toHaveBeenCalled()
    })
})
