import { expect, it, vi } from "vitest"
import { DungeonLayout, tile, world } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { DungeonGeometry, openingMs } from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
import { DungeonVisibility, fogSize } from "../../src/game/systems/Adventure/Dungeon/DungeonVisibility"
import { training } from "../../src/game/systems/Adventure/AdventureTypes"
import { DungeonShadowAtlas } from "../../src/game/systems/Adventure/Dungeon/DungeonShadowAtlas"
import { EventEmitter } from "node:events"
const slice = (a: Int32Array, k: number) => a.slice(k * fogSize, (k + 1) * fogSize)
it("primeira descoberta parcial sem o centro, recuo e previsão sem escrita", () => {
    const map = new DungeonLayout(20, 8, 1)
    map.carve(1, 2, 9, 3)
    const g = new DungeonGeometry(map),
        v = new DungeonVisibility(g),
        guest = new DungeonVisibility(g, false)
    const p = { x: 10 * tile - training.sight + 10, y: tile * 3.5 },
        k = 3 * map.width + 10
    v.update(p)
    guest.update(p)
    const first = slice(v.faceView, k)
    expect(v.visible[k]).toBe(0)
    expect(first.some(Boolean)).toBe(true)
    expect(first.includes(-1)).toBe(false)
    expect(slice(guest.faceView, k)).toEqual(first)
    expect(guest.faceMemory.some(Boolean)).toBe(false)
    p.x += 8
    v.update(p)
    const more = slice(v.faceView, k)
    expect(more).not.toEqual(first)
    v.update(p, [])
    expect(v.faceView.some(Boolean)).toBe(false)
    expect(slice(v.faceMemory, k)).toEqual(more)
    v.clearMemory()
    expect(v.faceMemory.some(Boolean)).toBe(false)
})
it.each([true, false])("fontes opostas e abertura física do portão=%s", (gate) => {
    const map = new DungeonLayout(12, 6, 1)
    map.carve(1, 1, 10, 3)
    map.doors.push({ id: 0, x: 5 * tile, y: tile, width: tile, height: 3 * tile, gate })
    const g = new DungeonGeometry(map),
        v = new DungeonVisibility(g),
        a = world({ x: 4, y: 2 }),
        b = world({ x: 6, y: 2 }),
        k = 2 * map.width + 5
    g.doors[0].activate()
    g.tick(openingMs - 1, vi.fn())
    v.update(a, [a, b])
    const left = v.sources.get(a)!,
        right = v.sources.get(b)!
    expect(slice(left.floorView, k + 1).some(Boolean)).toBe(false)
    expect(slice(right.floorView, k - 1).some(Boolean)).toBe(false)
    expect(slice(left.face, k)[12] & 1).toBe(1)
    expect(slice(right.face, k)[12] & 1).toBe(0)
    expect(slice(left.face, k).every((row, i) => (row & right.face[k * fogSize + i]) === 0)).toBe(true)
    expect(slice(v.floorMemory, k).some(Boolean)).toBe(false)
    v.update(b, [b])
    expect(v.sources.get(b)).toBe(right)
    expect(v.sources.has(a)).toBe(false)
    g.tick(1, vi.fn())
    v.update(b, [b])
    expect(slice(right.floorView, k - 1).every(Boolean)).toBe(true)
    expect(slice(v.faceView, k).some(Boolean)).toBe(false)
})
it("cruza a tangente oeste sem apagar uma faixa da quina", () => {
    const map = new DungeonLayout(10, 10, 1)
    map.carve(1, 1, 4, 8)
    map.carve(5, 5, 4, 4)
    const v = new DungeonVisibility(new DungeonGeometry(map)),
        p = { x: 0, y: tile * 5.5 }
    const sample = (dx: number) => {
        p.x = tile * 5 + dx
        v.update(p)
        return slice(v.sources.get(p)!.face, 4 * map.width + 5).slice(0, fogSize / 2)
    }
    expect(sample(-24)[0]).toBeGreaterThan(sample(-8)[0])
    expect(sample(-8)[0]).toBeGreaterThan(0)
    expect(sample(-0.01)).toEqual(sample(0.01))
    const weight = (dx: number) => {
        sample(dx)
        return v.sources.get(p)!.faceWeight(4 * map.width + 5, 0, 0)
    }
    expect(weight(-2.1)).toBeGreaterThan(weight(-2))
    expect(weight(-2)).toBeGreaterThan(weight(-1.9))
    expect(weight(-0.01)).toEqual(weight(0.01))
})
it("mantém a penumbra contínua nos bytes enviados ao WebGL ao avançar a face oeste", () => {
    const map = new DungeonLayout(10, 10, 1)
    map.carve(1, 1, 4, 8)
    const v = new DungeonVisibility(new DungeonGeometry(map)),
        p = { x: 0, y: tile * 4.5 }
    const texture = { source: [{ glTexture: {} }], setFilter: vi.fn(), destroy: vi.fn() }
    const atlas = new DungeonShadowAtlas(
        { game: { renderer: new EventEmitter() }, textures: { addUint8Array: () => texture } } as never,
        1,
        2,
    )
    const upload = vi.fn()
    const gl = { activeTexture: vi.fn(), bindTexture: vi.fn(), texSubImage2D: upload }
    const sample = (distance: number) => {
        p.x = 5 * tile - distance
        v.update(p)
        atlas.sync(gl as never, v.sources as never)
        const { left, top } = atlas.slots.get(p as never)!
        const call = upload.mock.lastCall!
        const start = (top + p.y / atlas.step) * call[4] + left + (5 * tile) / atlas.step
        return [11, 12, 13].map((col) => call[8][(start + col) * 4] as number)
    }
    const before = sample(24.99),
        after = sample(25.01),
        middle = sample(26),
        full = sample(27)
    expect(before[0]).toBeGreaterThan(0)
    expect(Math.abs(after[0] - before[0])).toBeLessThanOrEqual(2)
    expect(middle[0]).toBeGreaterThan(after[0])
    expect(middle[0]).toBeLessThan(full[0])
    expect(before[1]).toBe(0)
    expect(middle[1]).toBeGreaterThan(0)
    expect(full[2]).toBe(0)
    atlas.dispose()
})
it("reenvia o atlas após restaurar WebGL com as fontes paradas e remove o listener", () => {
    const map = new DungeonLayout(10, 10, 1)
    map.carve(1, 1, 8, 8)
    const v = new DungeonVisibility(new DungeonGeometry(map)),
        a = world({ x: 2, y: 2 }),
        b = world({ x: 7, y: 7 })
    v.update(a, [a, b])
    const renderer = new EventEmitter()
    const texture = { source: [{ glTexture: {} }], setFilter: vi.fn(), destroy: vi.fn() }
    const atlas = new DungeonShadowAtlas({ game: { renderer }, textures: { addUint8Array: () => texture } } as never, 2, 4)
    const masks: Uint8Array[] = []
    const gl = {
        activeTexture: vi.fn(),
        bindTexture: vi.fn(),
        texSubImage2D: (...args: unknown[]) => masks.push((args.at(-1) as Uint8Array).slice()),
    }
    const sync = () => atlas.sync(gl as never, v.sources as never)
    sync()
    sync()
    expect(masks).toHaveLength(2)
    renderer.emit("restorewebgl")
    sync()
    sync()
    expect(masks).toHaveLength(4)
    for (let i = 0; i < 2; i++) {
        expect(masks[i].some(Boolean)).toBe(true)
        expect(masks[i].every((b, k) => b === masks[i + 2][k])).toBe(true)
    }
    atlas.dispose()
    expect(renderer.listenerCount("restorewebgl")).toBe(0)
})
