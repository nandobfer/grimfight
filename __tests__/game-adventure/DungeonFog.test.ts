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
    const image = () => ({
        setOrigin: vi.fn().mockReturnThis(),
        setDepth: vi.fn().mockReturnThis(),
        setScale: vi.fn().mockReturnThis(),
        setTexture: vi.fn(),
        setPosition: vi.fn(),
        setVisible: vi.fn(),
        setCrop: vi.fn(),
        destroy: vi.fn(),
    })
    const images: ReturnType<typeof image>[] = []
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
        add: {
            image: () => {
                const part = image()
                images.push(part)
                return part
            },
        },
        textures: { createCanvas: () => texture, remove: vi.fn() },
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
        const opacity = () => {
            const pixels = context.putImageData.mock.lastCall![0]
            return pixels.data[4 * (coord * pixels.width + coord) + 3]
        }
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
        const paint = vi.spyOn(fog as unknown as { paint: () => void }, "paint")
        for (const [x, y, count] of [
            [4, 3, 6],
            [4, 4, 6],
            [3, 3, 11],
            [2, 2, 11],
        ]) {
            gl.texSubImage2D.mockClear()
            context.putImageData.mockClear()
            paint.mockClear()
            const view = { x: x * tile, y: y * tile, width: 3 * tile, height: 3 * tile }
            fog.sync(view, preset !== "normal")
            expect(paint).toHaveBeenCalledTimes(count)
            expect(texture.refresh).toHaveBeenCalledOnce()
            // A newly entered edge includes its one-texel copy and the two end caps.
            const strip = (fogSize + 1) * (6 * fogSize + 2)
            const area = count === 6 ? strip : 2 * strip - (fogSize + 1) ** 2
            expect(context.putImageData.mock.calls.reduce((n, c) => n + c[5] * c[6], 0)).toBe(area)
            if (preset !== "canvas") expect(gl.texSubImage2D.mock.calls.reduce((n, c) => n + c[4] * c[5], 0)).toBe(area)
            expect(opacity()).toBeLessThan(50)
            // Each world tile must be drawn exactly once, including across both seams.
            const drawn = new Set<string>()
            for (const part of images) {
                if (!part.setVisible.mock.lastCall![0]) continue
                const [px, py] = part.setPosition.mock.lastCall!
                const [cx, cy, w, h] = part.setCrop.mock.lastCall!
                for (let j = cy; j < cy + h; j += fogSize)
                    for (let i = cx; i < cx + w; i += fogSize) {
                        const wx = px / tile + i / fogSize,
                            wy = py / tile + j / fogSize
                        expect(wx >= x - 1 && wx < x + 5 && wy >= y - 1 && wy < y + 5).toBe(true)
                        expect(drawn.has(`${wx}:${wy}`)).toBe(false)
                        drawn.add(`${wx}:${wy}`)
                        if (wx === 4 && wy === 4) expect([i, j]).toEqual([1 + 2 * fogSize, 1 + 2 * fogSize])
                    }
            }
            expect(drawn.size).toBe(36)
            // Let newly entered tiles finish their own reveal before the next crossing.
            for (let n = 0; n < 30; n++) fog.sync(view, preset !== "normal")
        }
        fog.dispose()
        for (const part of images) expect(part.destroy).toHaveBeenCalledOnce()
    } finally {
        vi.unstubAllGlobals()
    }
})
