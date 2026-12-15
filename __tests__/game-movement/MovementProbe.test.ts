import { describe, expect, it, vi } from "vitest"

vi.mock("phaser", async () => (await import("../game-items/phaserDeepMock")).createDeepPhaserMock())
await vi.hoisted(async () => {
    const { createDeepPhaserMock } = await import("../game-items/phaserDeepMock")
    ;(globalThis as Record<string, unknown>).Phaser = createDeepPhaserMock().default
})

// loaded first, as in the game (items before the classes that use them)
import "../../src/game/systems/Items/ItemRegistry"
import { readGameMovementTotals } from "../../src/game/systems/Performance/GamePerformanceProbe"
import { CombatProximity, PROXIMITY_CELL_SIZE } from "../../src/game/systems/Movement/CombatProximity"
import type { Game } from "../../src/game/scenes/Game"
import type { MovementCounterTotals } from "../../src/game/systems/Performance/PerformanceMetrics"

interface Unit {
    x: number
    y: number
    active: boolean
    avoidanceRadius: number
}

function scene() {
    const units: Unit[] = [{ x: 10, y: 10, active: true, avoidanceRadius: 20 }]
    let frame = 1
    const proximity = new CombatProximity<Unit>({ currentFrame: () => frame, forEachCombatant: (visit) => units.forEach(visit) })
    const game = {
        combatProximity: proximity,
        legacyMovementCounters: { pairs: 0, allocations: 0 },
        movementStrategy: "indexed",
    } as unknown as Game
    return { game, proximity, units, nextFrame: () => (frame += 1) }
}

const read = (game: Game) => readGameMovementTotals(game, { strategy: "", queries: 0, pairs: 0, rebuilds: 0, allocations: 0 } as MovementCounterTotals)

describe("movement totals read by the performance monitor", () => {
    it("count the buckets the index creates when units reach cells it never used", () => {
        const { game, proximity, units, nextFrame } = scene()
        proximity.queryCircle(10, 10, 5, [])
        const first = read(game).allocations
        expect(first).toBe(proximity.stats.bucketsCreated)
        expect(first).toBeGreaterThan(0)

        // same cell again: nothing new
        nextFrame()
        proximity.queryCircle(10, 10, 5, [])
        expect(read(game).allocations).toBe(first)

        // a cell never visited: one more bucket, and the monitor sees it
        units[0].x += PROXIMITY_CELL_SIZE * 3
        nextFrame()
        proximity.queryCircle(units[0].x, 10, 5, [])
        expect(read(game).allocations).toBe(first + 1)
    })

    it("add the legacy avoidance objects on top of the index buckets", () => {
        const { game, proximity } = scene()
        proximity.queryCircle(10, 10, 5, [])
        ;(game.legacyMovementCounters as { allocations: number }).allocations = 40
        expect(read(game).allocations).toBe(40 + proximity.stats.bucketsCreated)
    })
})
