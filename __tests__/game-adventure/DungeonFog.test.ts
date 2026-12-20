import { it, expect, vi } from "vitest"
import { floorPath } from "../../src/game/systems/Adventure/Dungeon/DungeonFog"
import { fogSize, validSurface, mergeSurface } from "../../src/game/systems/Adventure/Dungeon/DungeonSurfaceMask"

it("recorta duas faixas descobertas sem preencher o intervalo desconhecido", () => {
    const mask = new Int32Array(fogSize),
        memory = mask.slice(),
        view = mask.slice()
    mask.fill(0x80000003, 2, 6)
    expect(mergeSurface(0, mask, view, memory)).toBe(3)
    expect(mergeSurface(0, mask, view, memory)).toBe(0)
    const rect = vi.fn()
    floorPath({ rect } as unknown as CanvasRenderingContext2D, memory, 0, 32, 64, 32)
    expect(rect.mock.calls).toEqual([
        [63, 66, 1, 4],
        [32, 66, 2, 4],
    ])
})
it("valida os dois planos e palavras assinadas antes da reposição remota", () => {
    const row = [1, ...new Int32Array(fogSize * 2)]
    row[64] = -2147483648
    expect(validSurface(row, 2)).toBe(true)
    for (const value of [null, NaN, 0.5, 2147483648, "1"]) expect(validSurface([...row.slice(0, -1), value], 2)).toBe(false)
    expect(validSurface(row, 1)).toBe(false)
    expect(validSurface(row.slice(0, -1), 2)).toBe(false)
})
