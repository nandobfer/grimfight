import { EventEmitter } from "node:events"
import { describe, expect, it } from "vitest"
import { bindAuraListener, unbindAuraListener } from "../../src/game/systems/Aura/auraListeners"

class FakeCreature extends EventEmitter {
    eventHandlers: Record<string, Function> = {}
}

describe("aura listener binding", () => {
    it("re-applying the aura many times keeps exactly one listener and one destroy hook", () => {
        const creature = new FakeCreature()
        let calls = 0

        for (let index = 0; index < 10; index++) {
            bindAuraListener(creature, "aura_1", "healed", () => {
                calls += 1
            })
        }

        expect(creature.listenerCount("healed")).toBe(1)
        expect(creature.listenerCount("destroy")).toBe(1)

        creature.emit("healed")
        expect(calls).toBe(1)
    })

    it("unbinding removes both the listener and the destroy hook", () => {
        const creature = new FakeCreature()
        bindAuraListener(creature, "aura_1", "healed", () => {})

        unbindAuraListener(creature, "aura_1", "healed")

        expect(creature.listenerCount("healed")).toBe(0)
        expect(creature.listenerCount("destroy")).toBe(0)
        expect(Object.keys(creature.eventHandlers)).toEqual([])
    })

    it("destroying the creature releases everything", () => {
        const creature = new FakeCreature()
        bindAuraListener(creature, "aura_1", "dealt-damage-crit", () => {})

        creature.emit("destroy")

        expect(creature.listenerCount("dealt-damage-crit")).toBe(0)
        expect(creature.listenerCount("destroy")).toBe(0)
        expect(Object.keys(creature.eventHandlers)).toEqual([])
    })

    it("different auras keep independent listeners", () => {
        const creature = new FakeCreature()
        bindAuraListener(creature, "aura_1", "healed", () => {})
        bindAuraListener(creature, "aura_2", "healed", () => {})

        unbindAuraListener(creature, "aura_1", "healed")

        expect(creature.listenerCount("healed")).toBe(1)
        expect(creature.listenerCount("destroy")).toBe(1)
    })
})
