import { expect, it, vi } from "vitest"
import { FakeScene, FakeSprite } from "../support/fakePhaser"
import { installChainScene } from "../support/chainScene"
import { EventBus } from "../../src/game/tools/EventBus"
import { RagnarosLavaConeFx } from "../../src/game/fx/RagnarosLavaConeFx"
import { RagnarosLavaFx } from "../../src/game/fx/RagnarosLavaFx"

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)

it.each(["destroy", "shutdown"])("follows the owner after movement, suspends and releases on %s", (end) => {
    const scene = new FakeScene()
    const { pulses } = installChainScene(scene)
    const owner = Object.assign(new FakeSprite(scene), { alpha: 1 })
    const random = vi.spyOn(Math, "random")
    try {
        new RagnarosLavaFx(owner as never)
        const [body] = pulses
        for (const state of ["idle", "fighting", "idle"]) {
            EventBus.emit("gamestate", state)
            owner.setPosition(owner.x + 20, owner.y + 30).setDepth(owner.depth + 1)
            scene.events.emit("postupdate")
            expect([body.x, body.y, body.depth]).toEqual([owner.x, owner.y, owner.depth + 7])
            for (const flag of ["active", "visible"] as const) {
                owner[flag] = false
                scene.events.emit("postupdate")
                expect([body.visible, body.active]).toEqual([false, false])
                owner[flag] = true
                scene.events.emit("postupdate")
                expect([body.visible, body.active]).toEqual([true, true])
            }
        }
        expect(pulses).toHaveLength(1)
        expect(random).not.toHaveBeenCalled()
        if (end === "destroy") owner.destroy()
        else scene.events.emit("shutdown")
        expect(body.active).toBe(false)
        expect(scene.events.listenerCount("postupdate")).toBe(0)
        expect(scene.events.listenerCount("shutdown")).toBe(0)
        expect(owner.listenerCount("destroy")).toBe(0)
    } finally {
        random.mockRestore()
    }
})

it.each(["animationstop", "animationcomplete", "idle", "shutdown", "destroy"])("releases the stationary cone on %s", (end) => {
    const scene = new FakeScene()
    const { pulses } = installChainScene(scene)
    const count = EventBus.listenerCount("gamestate")
    const origin = { x: 9, y: 17 }
    new RagnarosLavaConeFx(scene as never, origin, -2, 7)
    origin.y += 30
    scene.events.emit("postupdate")
    const [cone] = pulses
    expect([cone.x, cone.y, cone.rotation, cone.depth]).toEqual([9, 17, -2, 7])
    if (end === "idle") EventBus.emit("gamestate", "idle")
    else if (end === "shutdown") scene.events.emit(end)
    else if (end === "destroy") cone.destroy()
    else cone.emit(end)
    expect(cone.active).toBe(false)
    expect(EventBus.listenerCount("gamestate")).toBe(count)
    expect(scene.events.listenerCount("shutdown")).toBe(0)
    expect(scene.tweens.getTweens()).toHaveLength(0)
})
