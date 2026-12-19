import { expect, it, vi } from "vitest"
import { FakeScene } from "../support/fakePhaser"
import { installChainScene } from "../support/chainScene"
import { EventBus } from "../../src/game/tools/EventBus"
import { ProtectiveFrostFx } from "../../src/game/fx/ProtectiveFrostFx"
import type { Game } from "../../src/game/scenes/Game"

vi.mock("phaser", async () => ({ Events: await import("node:events") }))

it.each([
    [300, 200, 480, 380],
    [580, 400, 1030, 720],
])("sweeps independently around arena center %i,%i", (x, y, width, height) => {
    const scene = Object.assign(new FakeScene(), { arena: { x, y, width, height } })
    const { pulses } = installChainScene(scene)
    const cancel = vi.fn(),
        baseline = EventBus.listenerCount("gamestate")
    const first = new ProtectiveFrostFx(scene as unknown as Game, 55, cancel)
    const bands = pulses.slice()
    const second = new ProtectiveFrostFx(scene as unknown as Game, 55, cancel)
    first.update(0, 0.5)
    expect(bands.every((s) => s.x < x - width / 2)).toBe(true)
    first.update(0.5, 0.5)
    expect(bands.every((s) => Math.abs(s.x - x) < width / 4 && Math.abs(s.y - y) < height / 2)).toBe(true)
    first.update(1, 0.5)
    expect(bands.every((s) => s.x > x + width / 2)).toBe(true)
    first.destroy()
    first.destroy()
    expect(bands.every((s) => s.destroyed)).toBe(true)
    expect(pulses.slice(bands.length).every((s) => s.active)).toBe(true)
    EventBus.emit("gamestate", "idle")
    second.update(0.6, 0.5)
    expect(cancel).toHaveBeenCalledTimes(2)
    expect(pulses.every((s) => s.destroyed)).toBe(true)
    expect(EventBus.listenerCount("gamestate")).toBe(baseline)
})
