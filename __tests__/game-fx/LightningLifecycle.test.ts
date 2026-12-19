import { expect, it, vi } from "vitest"
import { FakeEmitter, FakeScene } from "../support/fakePhaser"
import { installChainScene } from "../support/chainScene"
import { GraphicsQualityController } from "../../src/game/systems/Graphics/GraphicsQualityController"

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
vi.mock("../../src/game/tools/EventBus", async () => ({ EventBus: new (await import("../support/fakePhaser")).FakeEmitter() }))
const { LightningHit } = await import("../../src/game/fx/LightningHit")
const { ChainLightningFx } = await import("../../src/game/fx/ChainLightningFx")
const { EventBus } = await import("../../src/game/tools/EventBus")

for (const fate of [false, true])
    it.each(["idle", "reset", "complete", "stop", "shutdown", "pulse", "graphic", "budget"])(
        `releases ${fate ? "Rodolfo" : "Statikk"} chain and contact on %s`,
        (mode) => {
            const scene = new FakeScene()
            const fx = installChainScene(scene)
            const quality = new GraphicsQualityController({
                capabilities: { webgl: true },
                bus: new FakeEmitter(),
                storage: { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() },
                lights: { add: () => scene.lights.addLight(), remove: (light) => scene.lights.removeLight(light as never) },
            })
            Object.assign(scene, { graphicsQuality: quality })
            quality.setPreset("high")
            if (mode === "budget") quality.lightBudget.setLimit(1)
            const snapshot = () => ({
                ...scene.snapshot(),
                shutdown: scene.events.listenerCount("shutdown"),
                bus: EventBus.listenerCount("gamestate"),
            })
            const before = snapshot()
            const hit = new LightningHit(scene as never, 20, 20)
            const caster = { x: 0, y: 0, active: true },
                target = { x: 20, y: 20, active: true }
            new ChainLightningFx(scene as never, caster, [target], fate ? { follow: [caster, target] } : undefined)
            expect(scene.snapshot().lights).toBe(mode === "budget" ? 1 : 2)
            if (mode === "budget" || mode === "complete") {
                quality.setPreset("low")
                expect(scene.snapshot().lights).toBe(0)
                expect(fx.pulses.every((p) => p.visible && p.active)).toBe(true)
            }
            if (mode === "idle") EventBus.emit("gamestate", "idle")
            else if (mode === "reset") scene.perRoundFx.clear(true, true)
            else {
                hit.emit(mode === "stop" ? "animationstop" : "animationcomplete")
                expect(fx.graphic.active).toBe(true)
                if (mode === "shutdown") scene.events.emit("shutdown")
                else if (mode === "pulse") fx.pulses[0].destroy()
                else if (mode === "graphic") fx.graphic.destroy()
                else if (mode === "stop") fx.counter().onStop()
                else fx.counter().onComplete()
            }
            expect(hit.active).toBe(false)
            expect(fx.graphic.destroyed).toBe(true)
            expect(fx.pulses.every((p) => p.destroyed)).toBe(true)
            expect(snapshot()).toEqual(before)
            scene.perRoundFx.clear(true, true)
            expect(snapshot()).toEqual(before)
            quality.dispose()
        },
    )
