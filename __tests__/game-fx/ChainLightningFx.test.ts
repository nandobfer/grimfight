import { expect, it, vi } from "vitest"
import { FakeScene } from "../support/fakePhaser"
import { installChainScene } from "../support/chainScene"
vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
const { ChainLightningFx } = await import("../../src/game/fx/ChainLightningFx")

it("connects every Rodolfo link immediately and retains the last valid contact", () => {
    const draws = vi.spyOn(Phaser.Math.RND, "between")
    const scene = new FakeScene(),
        fx = installChainScene(scene)
    const follow = [0, 60, 120].map((x) => ({ x, y: 20, active: true }))
    new ChainLightningFx(scene as never, follow[0], follow.slice(1), { follow })
    expect(fx.lines).toHaveLength(8)
    expect(fx.lines[0].slice(-2)).toEqual([60, 6])
    expect(fx.lines[4].slice(-2)).toEqual([120, 6])
    expect(fx.pulses.every((p) => p.texture === "fx-rodolfo-chain-pulse")).toBe(true)
    // The tween runs before Arcade publishes the displacement to the sprite.
    fx.counter().onUpdate({ getValue: () => 0.5 })
    follow[1].x = 80
    follow[2].active = false
    follow[2].x = -1
    scene.events.emit("postupdate")
    expect(fx.lines[0].slice(-2)).toEqual([80, 6])
    expect(fx.lines[4].slice(0, 2)).toEqual([80, 6])
    expect(fx.lines[4].slice(-2)).toEqual([120, 6])
    expect(fx.pulses.map((p) => p.x)).toEqual([0, 80, 120])
    expect(draws).not.toHaveBeenCalled()
    draws.mockRestore()
    fx.counter().onComplete()
    expect(scene.events.listenerCount("postupdate")).toBe(0)
})

it("draws every link at once, including coincident and short links, without random draws", () => {
    const draws = vi.spyOn(Phaser.Math.RND, "between")
    const scene = new FakeScene(),
        fx = installChainScene(scene)
    const random = vi.spyOn(Math, "random")
    new ChainLightningFx(scene as never, { x: 0, y: 20 }, [
        { x: 1, y: 14 },
        { x: 1, y: 14 },
        { x: 400, y: 114 },
    ])
    const anchors = [
        [0, 0],
        [1, 0],
        [1, 0],
        [400, 100],
    ]
    expect(fx.pulses.map((p) => [p.x, p.y])).toEqual(anchors)
    const draw = (progress: number) => {
        fx.counter().onUpdate({ getValue: () => progress })
        return structuredClone(fx.lines)
    }
    const first = structuredClone(fx.lines)
    const mid = draw(0.5)
    expect(draw(0)).toEqual(first)
    expect(mid).not.toEqual(first)
    for (const lines of [first, mid, draw(0.95)]) {
        expect(lines).toHaveLength(9)
        lines.forEach((line, i) => {
            const j = Math.floor(i / 3)
            expect(line.every(Number.isFinite)).toBe(true)
            expect(line.slice(0, 2)).toEqual(anchors[j])
            expect(line.slice(-2)).toEqual(anchors[j + 1])
            expect(line).toEqual(lines[j * 3])
        })
    }
    expect(random).not.toHaveBeenCalled()
    expect(draws).not.toHaveBeenCalled()
    draws.mockRestore()
    random.mockRestore()
    fx.counter().onComplete()
})
