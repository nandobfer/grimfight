import { expect, it, vi } from "vitest"
import { FakeScene } from "../support/fakePhaser"
import type { Game } from "../../src/game/scenes/Game"
import { HolyShieldFx } from "../../src/game/fx/HolyShieldFx"
import { HolyCrossFx } from "../../src/game/fx/HolyCrossFx"
import { HolySwordsFx } from "../../src/game/fx/HolySwordsFx"
import { EventBus } from "../../src/game/tools/EventBus"
vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
vi.mock("../../src/game/tools/EventBus", async () => ({ EventBus: new (await import("../support/fakePhaser")).FakeEmitter() }))

it.each(["animationcomplete", "animationstop", "idle", "floor", "destroy", "timeout"])(
    "releases the three announcements on %s",
    (reason) => {
        const scene = new FakeScene(),
            initial = scene.snapshot()
        const listeners = EventBus.listenerCount("gamestate")
        const effects = [HolyShieldFx, HolySwordsFx, HolyCrossFx].map((Fx) => new Fx(scene as unknown as Game, 45, 80).setMaxLifetime(2000))
        expect(scene.perRoundFx.children.size).toBe(3)
        if (reason === "idle") EventBus.emit("gamestate", "idle")
        else if (reason === "floor") scene.perRoundFx.clear(true, true)
        else if (reason === "timeout") scene.frame(2100)
        else for (const fx of effects) reason === "destroy" ? fx.destroy() : fx.emit(reason)
        for (const fx of effects) expect(fx.lifecycle.isReleased).toBe(true)
        expect(scene.snapshot()).toEqual(initial)
        expect(EventBus.listenerCount("gamestate")).toBe(listeners)
    },
)
