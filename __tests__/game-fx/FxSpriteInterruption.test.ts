import { describe, expect, it, vi } from "vitest"
import { FakeEmitter, FakeScene } from "../support/fakePhaser"

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)

const { EventBus } = await import("../../src/game/tools/EventBus")
const { FxSprite } = await import("../../src/game/fx/FxSprite")

type FxSpriteInstance = InstanceType<typeof FxSprite> & { destroyed: boolean }

function createFx(scene: FakeScene, target?: unknown) {
    return new FxSprite(scene as never, 0, 0, "fx-test", 1, target as never) as FxSpriteInstance
}

describe("FxSprite end conditions", () => {
    it("an animation stopped before completing ends the effect and releases its listeners", () => {
        const scene = new FakeScene()
        const target = new FakeEmitter()
        const baseline = EventBus.listenerCount("gamestate")

        const fx = createFx(scene, target)
        expect(EventBus.listenerCount("gamestate")).toBe(baseline + 1)
        expect(target.listenerCount("move")).toBe(1)

        fx.emit("animationstop")

        expect(fx.destroyed).toBe(true)
        expect(EventBus.listenerCount("gamestate")).toBe(baseline)
        expect(target.listenerCount("move")).toBe(0)
    })

    it("a frame callback already queued never runs once the effect was interrupted", () => {
        const scene = new FakeScene()
        const fx = createFx(scene)
        let executed = 0
        fx.executeFrameCallback = () => executed++
        fx.frameIndexCallback = 3

        fx.emit("animationupdate", {}, { index: 3 })
        expect(scene.time.pending).toBe(1)

        fx.emit("animationstop")
        scene.time.advance(16)

        expect(executed).toBe(0)
        expect(scene.time.pending).toBe(0)
    })

    it("a frame callback runs once while the effect is alive", () => {
        const scene = new FakeScene()
        const fx = createFx(scene)
        let executed = 0
        fx.executeFrameCallback = () => executed++
        fx.frameIndexCallback = 3

        fx.emit("animationupdate", {}, { index: 3 })
        scene.time.advance(16)
        scene.time.advance(16)

        expect(executed).toBe(1)
        expect(fx.destroyed).toBe(false)
    })

    it("completing and then being destroyed releases the effect only once", () => {
        const scene = new FakeScene()
        const baseline = EventBus.listenerCount("gamestate")
        const fx = createFx(scene)
        let released = 0
        fx.lifecycle.addDisposer(() => released++)

        fx.emit("animationcomplete")
        fx.destroy()
        fx.emit("animationstop")

        expect(released).toBe(1)
        expect(EventBus.listenerCount("gamestate")).toBe(baseline)
    })
})
