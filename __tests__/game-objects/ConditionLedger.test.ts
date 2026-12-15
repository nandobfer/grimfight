import { describe, expect, it } from "vitest"
import { ConditionLedger } from "../../src/game/objects/StatusEffect/ConditionLedger"

/** Minimal attribute holder driven only through the ledger, as Condition does. */
function createHolder() {
    const holder = { speed: "base" as unknown, frozen: false as unknown }
    const ledger = new ConditionLedger<keyof typeof holder>()

    const apply = (owner: object, key: keyof typeof holder, value: unknown) => {
        holder[key] = ledger.apply(owner, key, holder[key], value)
    }
    const release = (owner: object, key: keyof typeof holder) => {
        const released = ledger.release(owner, key)
        if (released) holder[key] = released.value
    }

    return { holder, ledger, apply, release }
}

describe("ConditionLedger", () => {
    it("keeps the remaining condition when the first one applied expires first", () => {
        const { holder, ledger, apply, release } = createHolder()
        const first = {}
        const second = {}

        apply(first, "speed", "slowed")
        apply(second, "speed", "rooted")
        expect(holder.speed).toBe("rooted")

        release(first, "speed")
        expect(holder.speed).toBe("rooted")
        expect(ledger.has("speed")).toBe(true)

        release(second, "speed")
        expect(holder.speed).toBe("base")
        expect(ledger.has("speed")).toBe(false)
    })

    it("falls back to the earlier condition when the latest one expires first", () => {
        const { holder, ledger, apply, release } = createHolder()
        const first = {}
        const second = {}

        apply(first, "speed", "slowed")
        apply(second, "speed", "rooted")

        release(second, "speed")
        expect(holder.speed).toBe("slowed")

        release(first, "speed")
        expect(holder.speed).toBe("base")
        expect(ledger.size).toBe(0)
    })

    it("keeps attributes independent from each other", () => {
        const { holder, apply, release } = createHolder()
        const freeze = {}
        const slow = {}

        apply(freeze, "frozen", true)
        apply(slow, "speed", "slowed")
        release(freeze, "frozen")

        expect(holder.frozen).toBe(false)
        expect(holder.speed).toBe("slowed")
    })

    it("moves a reapplied owner to the top without duplicating it", () => {
        const { holder, ledger, apply, release } = createHolder()
        const first = {}
        const second = {}

        apply(first, "speed", "slowed")
        apply(second, "speed", "rooted")
        apply(first, "speed", "slowed")
        expect(holder.speed).toBe("slowed")

        release(first, "speed")
        expect(holder.speed).toBe("rooted")
        release(second, "speed")
        expect(holder.speed).toBe("base")
        expect(ledger.size).toBe(0)
    })

    it("ignores releases from owners that hold no layer", () => {
        const { holder, ledger, apply } = createHolder()
        apply({}, "speed", "slowed")

        expect(ledger.release({}, "speed")).toBeUndefined()
        expect(ledger.release({}, "frozen")).toBeUndefined()
        expect(holder.speed).toBe("slowed")
    })
})
