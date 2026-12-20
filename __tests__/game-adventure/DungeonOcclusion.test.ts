import { expect, it, vi } from "vitest"
import { DungeonLayout, tile, world } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { DungeonGeometry, openingMs } from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
import { DungeonVisibility, fogSize } from "../../src/game/systems/Adventure/Dungeon/DungeonVisibility"
import { training } from "../../src/game/systems/Adventure/AdventureTypes"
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
    expect(slice(v.floorMemory, k).some(Boolean)).toBe(false)
    v.update(b, [b])
    expect(v.sources.get(b)).toBe(right)
    expect(v.sources.has(a)).toBe(false)
    g.tick(1, vi.fn())
    v.update(b, [b])
    expect(slice(right.floorView, k - 1).every(Boolean)).toBe(true)
    expect(slice(v.faceView, k).some(Boolean)).toBe(false)
})
