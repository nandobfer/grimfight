import { expect, it, vi } from "vitest"
import { FakeScene } from "../support/fakePhaser"
import { installChainScene } from "../support/chainScene"
vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
const { ChainLightningFx } = await import("../../src/game/fx/ChainLightningFx")

it("draws every link at once, including coincident and short links, without random draws", () => {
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
    random.mockRestore()
    fx.counter().onComplete()
})
