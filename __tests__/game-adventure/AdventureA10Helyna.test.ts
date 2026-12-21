import { it, expect, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            { get: (o, k) => (k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k)), has: () => true },
        ),
)
import { createCreatureScene } from "../support/creatureWorld"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import type { Helyna } from "../../src/game/creature/classes/Helyna"

it.each(["bear", "cat"] as const)("retoma %s sem cura ou salto e retorna com a fração de vida atual", (form) => {
    const { scene } = createCreatureScene({ state: "fighting", events: new Phaser.Events.EventEmitter() })
    const u = CharacterRegistry.create("helyna", scene, "hero") as Helyna
    const timer = vi.fn((ms: number) => ({ getRemaining: () => ms, remove: vi.fn() }))
    Object.assign(scene, { time: { delayedCall: timer } })
    u.refreshStats()
    const max = u.maxHealth,
        heal = vi.spyOn(u, "heal"),
        jump = vi.spyOn(u, "pounceToTarget")
    const saved = { form, remaining: 1234, pending: false, rake: 234, energy: 21, rage: 17 }
    u.restoreForm(saved)
    expect(u.formState()).toEqual(saved)
    expect(u.resourceType).toBe(form === "bear" ? "rage" : "energy")
    expect(heal).not.toHaveBeenCalled()
    expect(jump).not.toHaveBeenCalled()
    u.health = u.maxHealth / 3
    scene.events.emit("gamestate", "idle")
    expect(u.maxHealth).toBe(max)
    expect(u.health).toBeCloseTo(max / 3)
    expect(u.formState()).toBeUndefined()
    expect(u.resourceType).toBe("mana")
})
