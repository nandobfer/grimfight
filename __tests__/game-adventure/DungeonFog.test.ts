import { it, expect, vi } from "vitest"
import { DungeonFog, floorPath } from "../../src/game/systems/Adventure/Dungeon/DungeonFog"
import { DungeonGeometry } from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
import { DungeonLayout, world, tile } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { DungeonVisibility } from "../../src/game/systems/Adventure/Dungeon/DungeonVisibility"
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

it.each(["canvas", "low", "normal"])("aplica o fade ao resultado final e só atualiza a faixa alterada em %s", (preset) => {
    const map = new DungeonLayout(9, 9, 1)
    map.carve(1, 1, 7, 7)
    const sight = new DungeonVisibility(new DungeonGeometry(map)),
        p = world({ x: 4, y: 4 })
    const image = {
        setOrigin: vi.fn().mockReturnThis(),
        setDepth: vi.fn().mockReturnThis(),
        setScale: vi.fn().mockReturnThis(),
        setTexture: vi.fn(),
        setPosition: vi.fn(),
    }
    const context = {
        canvas: {},
        fillRect: vi.fn(),
        getImageData: () => ({ data: new Uint8ClampedArray(4 * fogSize * fogSize) }),
        putImageData: vi.fn(),
        createImageData: (width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
    }
    const texture = {
        width: 0,
        height: 0,
        context,
        source: [{ glTexture: {} }],
        refresh: vi.fn(),
        setSize(width: number, height: number) {
            this.width = width
            this.height = height
        },
    }
    const gl = {
        getParameter: vi.fn(),
        isContextLost: () => false,
        bindTexture: vi.fn(),
        pixelStorei: vi.fn(),
        texSubImage2D: vi.fn(),
    }
    const scene = {
        add: { image: () => image },
        textures: { createCanvas: () => texture },
        game: { loop: { delta: 16 }, renderer: { gl: preset === "canvas" ? undefined : gl } },
    }
    const recall = vi.fn()
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }) })
    try {
        const fog = new DungeonFog(scene as never, sight, { recall } as never)
        const frame = () => fog.sync({ x: 3 * tile, y: 3 * tile, width: 3 * tile, height: 3 * tile }, preset !== "normal")
        sight.update(p)
        const k = 4 * map.width + 4,
            row = k * fogSize + 16
        sight.floorView[row] &= ~(1 << 16)
        sight.floorMemory[row] &= ~(1 << 16)
        for (let n = 0; n < 30; n++) frame()
        const coord = 2 * fogSize + 16
        const opacity = () => context.putImageData.mock.lastCall![0].data[4 * (coord * texture.width + coord) + 3]
        expect(opacity()).toBe(255)
        recall.mockClear()
        gl.texSubImage2D.mockClear()
        context.putImageData.mockClear()
        sight.floorView[row] |= 1 << 16
        sight.floorMemory[row] |= 1 << 16
        sight.revision++
        frame()
        const first = opacity()
        expect(first).toBeGreaterThan(128)
        expect(first).toBeLessThan(255)
        for (let n = 0; n < 30; n++) frame()
        expect(opacity()).toBeLessThan(50)
        expect(texture.refresh).toHaveBeenCalledOnce()
        expect(recall).not.toHaveBeenCalled()
        expect(context.putImageData.mock.calls.every((c) => c[5] === fogSize && c[6] === fogSize)).toBe(true)
        if (preset !== "canvas") expect(gl.texSubImage2D).toHaveBeenCalledTimes(context.putImageData.mock.calls.length)
        context.putImageData.mockClear()
        frame()
        expect(context.putImageData).not.toHaveBeenCalled()
    } finally {
        vi.unstubAllGlobals()
    }
})
