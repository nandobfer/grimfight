import { EventEmitter } from "node:events"
import { describe, expect, it, vi } from "vitest"

// Item.ts pulls the registry (every item) and the Phaser-backed EventBus; neither is used here.
vi.mock("../../src/game/systems/Items/ItemRegistry", () => ({ ItemRegistry: {} }))
vi.mock("../../src/game/tools/EventBus", () => ({ EventBus: new EventEmitter() }))

const { Crownguard } = await import("../../src/game/systems/Items/completed/Crownguard")
type CrownguardInstance = InstanceType<typeof Crownguard>
type Holder = Parameters<CrownguardInstance["applyModifier"]>[0]

class FakeHolder extends EventEmitter {
    eventHandlers: Record<string, Function> = {}
    baseAbilityPower = 100
    abilityPower = 100
    armor = 0
    shields: number[] = []

    gainShield(value: number) {
        this.shields.push(value)
    }
}

/** Real Crownguard wired to a fake scene emitter, without building its Phaser sprite. */
function equippedCrownguard() {
    const sceneEvents = new EventEmitter()
    const item = Object.create(Crownguard.prototype) as CrownguardInstance
    Object.assign(item, { id: "crownguard-test", name: "Crown Guard", scene: { events: sceneEvents } })
    const holder = new FakeHolder()
    const apply = () => item.applyModifier(holder as unknown as Holder)
    return { item, holder, sceneEvents, apply }
}

describe("Crownguard destroy cleanup (real item)", () => {
    it("reapplying the item keeps a single destroy hook and a single gamestate listener", () => {
        const { holder, sceneEvents, apply } = equippedCrownguard()

        for (let refresh = 0; refresh < 10; refresh++) apply()

        expect(holder.listenerCount("destroy")).toBe(1)
        expect(sceneEvents.listenerCount("gamestate")).toBe(1)
    })

    it("destroying the holder removes its gamestate listener, so the next combat grants nothing", () => {
        const { holder, sceneEvents, apply } = equippedCrownguard()
        apply()
        apply()

        sceneEvents.emit("gamestate", "fighting")
        expect(holder.shields).toHaveLength(1)

        holder.emit("destroy")

        expect(sceneEvents.listenerCount("gamestate")).toBe(0)
        expect(holder.listenerCount("destroy")).toBe(0)
        expect(Object.keys(holder.eventHandlers)).toEqual([])

        sceneEvents.emit("gamestate", "fighting")
        expect(holder.shields).toHaveLength(1)
    })
})
