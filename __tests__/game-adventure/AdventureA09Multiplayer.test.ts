import { it, expect } from "vitest"
import { validLine, shareLines, linesOf } from "../../src/game/systems/Adventure/Multiplayer/AdventureLines"
it("espelha a geometria atual e descarta as ligações quando o FX termina", () => {
    const scene = {} as Phaser.Scene
    let dispose = () => {}
    const g = {
        once: (event: string, fn: () => void) => {
            expect(event).toBe("destroy")
            dispose = fn
        },
    } as unknown as Phaser.GameObjects.Graphics
    const line = {
        width: 2,
        depth: 1,
        color: 3,
        alpha: 1,
        points: [
            { x: 0, y: 1 },
            { x: 10, y: 20 },
        ],
    }
    shareLines(scene, g, [line])
    expect(linesOf(scene)).toEqual([line])
    expect(validLine(line)).toBe(true)
    expect(validLine({ ...line, points: [{ x: Infinity, y: 1 }] })).toBe(false)
    dispose()
    expect(linesOf(scene)).toEqual([])
})
