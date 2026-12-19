import { expect, it, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const p = (await import("../support/phaserRuntimeStub")).createPhaserRuntimeStub()
    Object.assign(p.Math as object, { Easing: { Quadratic: { Out: (t: number) => t * (2 - t) } } })
    Object.assign(globalThis, { Phaser: p })
    return p
})
vi.mock("phaser", () => new Proxy({ default: runtime }, { get: (o, k) => (k === "default" ? o.default : runtime[k]), has: () => true }))
import { setup, detonation } from "../support/maricuriArena"
import {
    MARICURI_BIG_FLASK_FLIGHT_MS as flight,
    MARICURI_BIG_FLASK_CLOUD_TICK_RATE_MS as period,
} from "../../src/game/creature/classes/MaricuriAlchemy"
import { EventBus } from "../../src/game/tools/EventBus"

it.each(["idle", "dispose", "refresh", "owner", "shutdown", "destroy"])("releases overlapping effects once on %s", (reason) => {
    const { scene, unit, tick, live, events, target } = setup()
    const before = EventBus.listenerCount("gamestate")
    unit.landAttack()
    unit.castAbility()
    tick(detonation)
    tick(period / 2)
    unit.landAttack()
    tick(detonation - flight - 1)
    unit.castAbility() // still priming when the preceding flask breaks
    tick(flight)
    tick(1)
    unit.castAbility()
    unit.landAttack()
    tick(flight / 10)
    expect(live.size).toBeGreaterThan(2)
    const destroys = [...live].map((o) => vi.spyOn(o, "destroy"))
    const end = () => {
        switch (reason) {
            case "idle":
                EventBus.emit("gamestate", "idle")
                break
            case "dispose":
                scene.disposeRoundResources()
                break
            case "refresh":
                unit.refreshStats()
                break
            case "owner":
                unit.destroy()
                break
            default:
                events.emit(reason)
        }
    }
    end()
    const remaining = target.statusEffects.size
    tick(detonation + period)
    expect(target.statusEffects.size).toBe(remaining)
    expect(live.size).toBe(0)
    for (const name of ["update", "shutdown", "destroy"]) expect(events.listenerCount(name)).toBe(0)
    expect(EventBus.listenerCount("gamestate")).toBeLessThanOrEqual(before)
    events.emit("shutdown")
    events.emit("destroy")
    for (const destroy of destroys) expect(destroy).toHaveBeenCalledOnce()
})
