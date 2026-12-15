import { describe, expect, it, vi } from "vitest"
import type { Creature } from "../../src/game/creature/Creature"
import type { FxSprite } from "../../src/game/fx/FxSprite"
import { Condition } from "../../src/game/objects/StatusEffect/Condition"
import { ConditionLedger } from "../../src/game/objects/StatusEffect/ConditionLedger"
import { Dot } from "../../src/game/objects/StatusEffect/Dot"
import { Hot } from "../../src/game/objects/StatusEffect/Hot"
import { FakeEmitter } from "../support/fakePhaser"

/** Scenario timings (fixtures, not game balance): every duration is a multiple of one step. */
const STEP = 10
const SHORT = STEP * 3
const LONG = STEP * 7

class FakeTarget extends FakeEmitter {
    active = true
    frozen = false
    statusEffects = new Set<{ expire(): void }>()
    conditions = new ConditionLedger()
    damage: number[] = []
    healing: number[] = []

    takeDamage(value: number) {
        this.damage.push(value)
        return value
    }
    heal(value: number) {
        this.healing.push(value)
    }
    /** Mirrors Creature.expireStatusEffects. */
    expireStatusEffects() {
        for (const effect of [...this.statusEffects]) effect.expire()
        this.statusEffects.clear()
        this.conditions.clear()
    }
}

function createUser() {
    return Object.assign(new FakeEmitter(), {
        active: true,
        calculateDamage: (value: number) => ({ value, crit: false }),
    })
}

function freeze(target: FakeTarget, duration: number, fx?: { cleanup: () => void }) {
    return new Condition({
        target: target as unknown as Creature,
        user: createUser() as unknown as Creature,
        duration,
        attributes: ["frozen"],
        values: [true],
        renderFx: fx ? () => fx as unknown as FxSprite : undefined,
    })
}

function advance(target: FakeTarget, ms: number) {
    for (let elapsed = 0; elapsed < ms; elapsed += STEP) {
        for (const effect of [...target.statusEffects] as unknown as { update(delta: number): void }[]) effect.update(STEP)
    }
}

function lifeListeners(target: FakeTarget) {
    return target.listenerCount("died") + target.listenerCount("destroy")
}

describe("Overlapping conditions", () => {
    it.each([
        ["the shorter one applied first", SHORT, LONG],
        ["the shorter one applied last", LONG, SHORT],
    ])("keep the attribute while any is active and restore it after the last one (%s)", (_label, firstDuration, secondDuration) => {
        const target = new FakeTarget()
        freeze(target, firstDuration).start()
        freeze(target, secondDuration).start()
        expect(target.frozen).toBe(true)

        advance(target, Math.min(firstDuration, secondDuration))
        expect(target.statusEffects.size).toBe(1)
        expect(target.frozen).toBe(true)

        advance(target, Math.abs(firstDuration - secondDuration))
        expect(target.statusEffects.size).toBe(0)
        expect(target.frozen).toBe(false)
        expect(target.conditions.size).toBe(0)
    })

    it("can be cancelled and applied again, releasing its life listeners each time", () => {
        const target = new FakeTarget()
        const baseline = lifeListeners(target)
        const condition = freeze(target, LONG)

        condition.start()
        expect(lifeListeners(target)).toBeGreaterThan(baseline)

        condition.cancel()
        expect(target.frozen).toBe(false)
        expect(condition.isActive).toBe(false)
        expect(lifeListeners(target)).toBe(baseline)

        condition.start()
        expect(target.frozen).toBe(true)
        advance(target, LONG)
        expect(target.frozen).toBe(false)
        expect(lifeListeners(target)).toBe(baseline)
    })

    it("restores and cleans its FX only once when expired repeatedly", () => {
        const target = new FakeTarget()
        const fx = { cleanup: vi.fn() }
        const condition = freeze(target, LONG, fx)
        const other = freeze(target, LONG)

        condition.start()
        other.start()
        condition.expire()
        condition.expire()
        target.emit("died")

        expect(fx.cleanup).toHaveBeenCalledTimes(1)
        // the second expiry must not release the other condition's layer
        expect(target.frozen).toBe(false)
        expect(target.statusEffects.size).toBe(0)
    })

    it("keeps the other condition when the first one is cancelled", () => {
        const target = new FakeTarget()
        const first = freeze(target, LONG)
        const second = freeze(target, LONG)
        first.start()
        second.start()

        first.cancel()
        first.cancel()
        expect(target.frozen).toBe(true)

        second.cancel()
        expect(target.frozen).toBe(false)
    })
})

describe("Damage and healing over time", () => {
    function createDot(target: FakeTarget, user = createUser()) {
        return new Dot({
            abilityName: "Scenario",
            damageType: "poison",
            duration: SHORT,
            target: target as unknown as Creature,
            tickDamage: 1,
            tickRate: STEP,
            user: user as unknown as Creature,
        })
    }

    it("does not tick on the frame it expires nor after it", () => {
        const target = new FakeTarget()
        const dot = createDot(target)
        const tickTimes: number[] = []
        dot.onTick = () => tickTimes.push(dot.totalTimePassed)
        dot.start()

        advance(target, SHORT * 4)
        const ticks = target.damage.length
        expect(ticks).toBeGreaterThan(0)
        expect(dot.isActive).toBe(false)
        // every tick happened while the effect was still within its duration
        expect(tickTimes.every((time) => time < dot.duration)).toBe(true)

        dot.update(STEP)
        expect(target.damage.length).toBe(ticks)
    })

    it("does not heal on the frame it expires nor after it", () => {
        const target = new FakeTarget()
        const hot = new Hot({
            abilityName: "Scenario",
            duration: SHORT,
            target: target as unknown as Creature,
            user: createUser() as unknown as Creature,
            value: 1,
            tickRate: STEP,
            valueType: "perTick",
        })
        const tickTimes: number[] = []
        const heal = target.heal.bind(target)
        target.heal = (value: number) => {
            tickTimes.push(hot.totalTimePassed)
            heal(value)
        }
        hot.start()

        advance(target, hot.duration * 4)
        const ticks = target.healing.length
        expect(ticks).toBeGreaterThan(0)
        expect(hot.isActive).toBe(false)
        expect(tickTimes.every((time) => time < hot.duration)).toBe(true)

        hot.update(STEP)
        expect(target.healing.length).toBe(ticks)
    })

    it("keeps ticking after the caster dies and ends with the target's death", () => {
        const target = new FakeTarget()
        const user = createUser()
        const dot = createDot(target, user)
        dot.start()

        user.active = false
        user.emit("died")
        advance(target, STEP)
        expect(dot.isActive).toBe(true)
        expect(target.damage.length).toBeGreaterThan(0)

        target.emit("died")
        const ticks = target.damage.length
        expect(dot.isActive).toBe(false)
        dot.update(STEP)
        expect(target.damage.length).toBe(ticks)
        expect(lifeListeners(target)).toBe(0)
    })

    it("ends every effect through the creature's single expiry path", () => {
        const target = new FakeTarget()
        const fx = { cleanup: vi.fn() }
        createDot(target).start()
        freeze(target, LONG, fx).start()
        freeze(target, SHORT).start()

        target.expireStatusEffects()

        expect(target.statusEffects.size).toBe(0)
        expect(target.conditions.size).toBe(0)
        expect(target.frozen).toBe(false)
        expect(fx.cleanup).toHaveBeenCalledTimes(1)
        expect(lifeListeners(target)).toBe(0)

        advance(target, LONG)
        expect(target.damage).toHaveLength(0)
    })
})
