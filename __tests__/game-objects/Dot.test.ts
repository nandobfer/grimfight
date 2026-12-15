import { describe, expect, it, vi } from "vitest"
import type { Creature } from "../../src/game/creature/Creature"
import { Dot } from "../../src/game/objects/StatusEffect/Dot"

function createDotDoubles() {
    const target = {
        takeDamage: vi.fn(),
        statusEffects: new Set(),
        once: vi.fn(),
        off: vi.fn(),
    } as unknown as Creature

    const user = {
        calculateDamage: vi.fn((damage: number) => ({ value: damage, crit: false })),
    } as unknown as Creature

    return { target, user }
}

describe("Dot", () => {
    it("emits damage events by default", () => {
        const { target, user } = createDotDoubles()
        const dot = new Dot({ abilityName: "Poison", damageType: "poison", duration: 1000, target, tickDamage: 10, tickRate: 100, user })

        dot.tick()

        expect(target.takeDamage).toHaveBeenCalledWith(10, user, "poison", false, true, "Poison")
    })

    it("can suppress damage events for passive burns", () => {
        const { target, user } = createDotDoubles()
        const dot = new Dot({
            abilityName: "Morellonomicon",
            damageType: "fire",
            duration: 1000,
            emitDamageEvents: false,
            target,
            tickDamage: 10,
            tickRate: 100,
            user,
        })

        dot.tick()

        expect(target.takeDamage).toHaveBeenCalledWith(10, user, "fire", false, false, "Morellonomicon")
    })
})

describe("Dot pulses inside a long frame", () => {
    function lethalTarget() {
        const listeners = new Map<string, () => void>()
        const target = {
            active: true,
            statusEffects: new Set(),
            once: vi.fn((event: string, fn: () => void, context: unknown) => listeners.set(event, fn.bind(context))),
            off: vi.fn(),
            takeDamage: vi.fn(() => {
                // Lethal hit: the creature dies synchronously and emits "died".
                target.active = false
                listeners.get("died")?.()
            }),
        }
        return target
    }

    it("stops pulsing once the first pulse kills the target and expires only once", () => {
        const target = lethalTarget()
        const user = { calculateDamage: vi.fn((damage: number) => ({ value: damage, crit: false })) }
        const onTick = vi.fn()
        const onExpire = vi.fn()
        const tickRate = 100
        const dot = new Dot({
            abilityName: "Drain",
            damageType: "dark",
            duration: tickRate * 3,
            tickDamage: 10,
            tickRate,
            target: target as unknown as Creature,
            user: user as unknown as Creature,
            onTick,
            onExpire,
        })
        dot.start()

        // One frame spans every pulse and the whole duration (very high game speed).
        dot.update(tickRate * 5)

        expect(target.takeDamage).toHaveBeenCalledTimes(1)
        expect(onTick).toHaveBeenCalledTimes(1)
        expect(onExpire).toHaveBeenCalledTimes(1)
        expect(target.statusEffects.has(dot)).toBe(false)

        dot.expire()
        expect(onExpire).toHaveBeenCalledTimes(1)
    })

    it("delivers every pulse of a long frame to a surviving target, then expires once", () => {
        const { target, user } = createDotDoubles()
        Object.assign(target, { active: true })
        const onExpire = vi.fn()
        const tickRate = 100
        const dot = new Dot({ abilityName: "Poison", damageType: "poison", duration: tickRate * 3, tickDamage: 10, tickRate, target, user, onExpire })
        dot.start()

        dot.update(tickRate * 5)

        // Pulse on application plus one per whole period strictly inside its lifetime: the pulse due at
        // the very end belongs to an effect that already ended.
        expect(target.takeDamage).toHaveBeenCalledTimes(3)
        expect(onExpire).toHaveBeenCalledTimes(1)
    })
})
