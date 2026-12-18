import { describe, expect, it, vi } from "vitest"
import { armHealthThresholdTrigger, BattleChargeLedger, isAtOrBelowHealthRatio } from "../../src/game/systems/Items/HealthThresholdTrigger"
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
    it("distinguishes hits that round to the same health using pre-hit health and effective armor", () => {
        const hit = { healthBefore: 75, damage: 50, type: "normal" as const, armor: 100, armorPenetration: 0.5, shield: 0 }
        expect(isAtOrBelowHealthRatio(50, 100, THRESHOLD, hit)).toBe(true)
        expect(isAtOrBelowHealthRatio(50, 100, THRESHOLD, { ...hit, damage: 49.99999999999999 })).toBe(false)
        expect(isAtOrBelowHealthRatio(50, 100, THRESHOLD, { ...hit, type: "true", damage: 25 })).toBe(true)
    })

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

    it("with a battle charge, re-arming in the same battle never fires again; the next battle does", () => {
        const holder = createHolder()
        const scopes = new ResourceScopes()
        let battle = 1
        const ledger = new BattleChargeLedger(() => battle)
        const onTrigger = vi.fn()
        const arm = () => armHealthThresholdTrigger(scopes.renew("item:sterak"), holder, THRESHOLD, onTrigger, ledger.charge(holder))

        arm()
        hit(holder, 0)
        expect(onTrigger).toHaveBeenCalledTimes(1)

        // Mid-battle stat refresh: the listener is armed again, the charge stays spent.
        arm()
        hit(holder, 0)
        hit(holder, 0)
        expect(onTrigger).toHaveBeenCalledTimes(1)
        expect(holder.listenerCount("damage-taken")).toBe(0)

        battle = 2
        arm()
        hit(holder, 0)
        hit(holder, 0)
        expect(onTrigger).toHaveBeenCalledTimes(2)
    })

    it("battle charges are per holder, and without a battle identity every arming is fresh", () => {
        const first = createHolder()
        const second = createHolder()
        const ledger = new BattleChargeLedger(() => 1)
        const onTrigger = vi.fn()
        armHealthThresholdTrigger(new Lifetime(), first, THRESHOLD, onTrigger, ledger.charge(first))
        armHealthThresholdTrigger(new Lifetime(), second, THRESHOLD, onTrigger, ledger.charge(second))
        hit(first, 0)
        hit(second, 0)
        expect(onTrigger).toHaveBeenCalledTimes(2)

        const noBattle = new BattleChargeLedger(() => undefined)
        const holder = createHolder()
        const fresh = vi.fn()
        for (let arming = 0; arming < 2; arming++) {
            armHealthThresholdTrigger(new Lifetime(), holder, THRESHOLD, fresh, noBattle.charge(holder))
            hit(holder, 0)
        }
        expect(fresh).toHaveBeenCalledTimes(2)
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
