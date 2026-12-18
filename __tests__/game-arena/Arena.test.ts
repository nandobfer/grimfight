import { describe, it, expect } from "vitest"
import { arenas, classic } from "../../src/game/systems/Arena/ArenaPresets"
import { ArenaGeometry } from "../../src/game/systems/Arena/ArenaGeometry"
import { transition } from "../../src/game/systems/Arena/ArenaTransition"
import { enemyPlacement } from "../../src/game/creature/monsters/EnemyPlacement"
import { cellToCenter, worldToCell, confirmedCell } from "../../src/game/creature/character/BoardPlacement"
import { calculateMaxCharactersInBoard } from "../../src/game/creature/character/boardLimit"
import { bodyExtentsOf, spawnPoint } from "../../src/game/systems/Movement/ArenaBounds"
import { canvasToClient } from "../../src/game/systems/Arena/ArenaProjection"
import { renderArena } from "../../src/game/systems/Arena/ArenaRenderer"
import type { Game } from "../../src/game/scenes/Game"

it("caches the painted floor by the position of its stones, not just the outer dimensions", () => {
    const preset = arenas[1]
    const { margins } = preset
    const original = new ArenaGeometry(preset)
    const shifted = new ArenaGeometry({ ...preset, margins: { ...margins, left: margins.left + 8, right: margins.right - 8 } })
    const floors = new Map<string, number[]>()
    const image = { setDisplaySize: () => image, setDepth: () => image, setPipeline: () => image }
    const scene = {
        textures: {
            exists: (key: string) => floors.has(key),
            get: () => ({ getSourceImage: () => ({}) }),
            createCanvas(key: string) {
                const stones: number[] = []
                floors.set(key, stones)
                return { context: { drawImage() {}, strokeRect: (x: number) => stones.push(x) }, refresh() {} }
            },
        },
        add: { image: () => image },
    } as unknown as Game
    renderArena(scene, original)
    renderArena(scene, shifted)
    renderArena(scene, original)
    expect(shifted.width).toBe(original.width)
    expect(floors.size).toBe(2)
    const [first, second] = [...floors.values()]
    expect(first).toHaveLength(preset.cols * preset.rows)
    expect(second).toEqual(first.map(x => x + 8))
})

it("preserves the effective classic board and inner wall faces independently of the texture", () => {
    const geometry = new ArenaGeometry(classic)
    expect(geometry.bounds.left).toBeCloseTo(173.8)
    expect(geometry.bounds.top).toBeCloseTo(169.8)
    expect(geometry.bounds.right).toBeCloseTo(594.2)
    expect(geometry.bounds.bottom).toBeCloseTo(576.2)
    expect(geometry.grid.left).toBeCloseTo(206.8)
    expect(geometry.grid.top).toBeCloseTo(236.8)
    expect(geometry.grid.cellW).toBeCloseTo(70.48)
    expect(geometry.grid.cellH).toBeCloseTo(66.48)
    expect(new ArenaGeometry({ ...classic, appearance: { texture: "different", tileFloor: true } }).grid).toEqual(geometry.grid)
})

it.each([
    { rows: 0 },
    { cols: NaN },
    { cols: 3.1 },
    { enemyRows: 0 },
    { enemyRows: 5 },
    { cellH: Infinity },
    { cellW: -1 },
    { capacity: { ...classic.capacity, enemies: 11 } },
    { margins: { ...classic.margins, top: -1 } },
])("rejects invalid geometry %o", (change) => {
    expect(() => new ArenaGeometry({ ...classic, ...change })).toThrow()
})

describe.each(arenas)("$name", (definition) => {
    const arena = new ArenaGeometry(definition),
        g = arena.grid
    it("round trips every center, separating rows by side", () => {
        for (let row = 0; row < g.rows; row++)
            for (let col = 0; col < g.cols; col++) {
                const cell = { col, row },
                    { x, y } = cellToCenter(g, cell)
                expect(worldToCell(g, x, y)).toEqual(cell)
                expect(confirmedCell(g, x, y)).toEqual(row < definition.enemyRows ? null : cell)
                const side = row < definition.enemyRows ? "enemy" : "player"
                expect(arena.band(row, side)).toBe(
                    row === 0 || row === g.rows - 1 ? "back" : row === definition.enemyRows || row === definition.enemyRows - 1 ? "front" : "middle"
                )
                expect(arena.band(row, side === "player" ? "enemy" : "player")).toBeNull()
            }
        expect(worldToCell(g, g.left - 1, g.top)).toBeNull()
        expect(worldToCell(g, g.left, g.top + g.rows * g.cellH)).toBeNull()
    })
    it.each(["front", "middle", "back", "mixed"])("fills a whole zone without overlap (%s)", (p) => {
        const prefs = Array.from({ length: g.cols * g.allowedRowStart }, (_, i) => (p === "mixed" ? ["front", "middle", "back"][i % 3] : p))
        const cells = enemyPlacement(g, prefs)
        expect(cells).toEqual(enemyPlacement(g, prefs))
        expect(new Set(cells.map((c) => JSON.stringify(c))).size).toBe(prefs.length)
        expect(cells.every(({ col, row }) => col >= 0 && col < g.cols && row >= 0 && row < g.allowedRowStart)).toBe(true)
        expect(() => enemyPlacement(g, [...prefs, "front"])).toThrow()
    })
    it("keeps full scaled bodies inside all corners and refuses impossible spawns", () => {
        const b = arena.bounds
        const e = bodyExtentsOf({
            originX: 0.5,
            originY: 0.75,
            scaleX: 1.5,
            scaleY: 1.5,
            width: 64,
            height: 64,
            body: { sourceWidth: 20, sourceHeight: 30, offset: { x: 20, y: 23 } },
        })
        for (const x of [b.left - 50, b.right + 50])
            for (const y of [b.top - 50, b.bottom + 50]) {
                const point = spawnPoint(x, y, e, b)!
                expect(point.x).toBeCloseTo(x < b.left ? b.left + 18 : b.right - 12)
                expect(point.y).toBeCloseTo(y < b.top ? b.top + 37.5 : b.bottom - 7.5)
            }
        expect(spawnPoint(0, 0, e, b, [b])).toBeNull()
        expect(spawnPoint(0, 0, { ...e, right: arena.width }, b)).toBeNull()
        expect(spawnPoint(300, 300, e, b, [{ left: 299, top: 280, right: 350, bottom: 350 }])?.x).toBe(287)
    })
})

it("preserves identifiers and gear across reservations and rejects incompatible reductions atomically", () => {
    const rect = new ArenaGeometry(arenas[2]),
        wide = new ArenaGeometry(arenas[1]),
        base = new ArenaGeometry(classic)
    const units = Array.from({ length: 12 }, (_, i) => {
        const { x, y } = cellToCenter(rect.grid, { col: i % 9, row: 4 + Math.floor(i / 9) })
        return { boardX: x, boardY: y, id: i, items: ["bow"], level: 1 }
    })
    const snapshot = structuredClone(units)
    const result = transition(rect.grid, wide, units, 9)
    expect(new Set(result.map((c) => JSON.stringify(confirmedCell(wide.grid, c.boardX, c.boardY)))).size).toBe(12)
    expect(result.map(({ id, items }) => ({ id, items }))).toEqual(units.map(({ id, items }) => ({ id, items })))
    expect(() => transition(rect.grid, base, units, 2)).toThrow()
    expect(() => transition(rect.grid, base, units.slice(0, 1), 8)).toThrow()
    expect(units).toEqual(snapshot)
    expect(calculateMaxCharactersInBoard(1, wide.definition.capacity)).toBe(12)
    expect(calculateMaxCharactersInBoard(99, rect.definition.capacity)).toBe(15)
})

it("uses the CSS size and offset of the canvas", () => {
    expect(canvasToClient({ x: 100, y: 300 }, { left: 31, top: 48, width: 384, height: 384 }, 768, 768)).toEqual({ x: 81, y: 198 })
})
