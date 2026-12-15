import { describe, expect, it } from "vitest"
import { CombatProximity, PROXIMITY_MOVE_MARGIN, ProximityCombatant } from "../../src/game/systems/Movement/CombatProximity"

interface Unit extends ProximityCombatant {
    name: string
}

const unit = (name: string, x: number, y: number): Unit => ({ name, x, y, active: true, avoidanceRadius: 20 })

function setup(initial: Unit[]) {
    const world = { frame: 1, units: [...initial] }
    const proximity = new CombatProximity<Unit>({
        currentFrame: () => world.frame,
        forEachCombatant: (visit) => world.units.forEach(visit),
    })
    const near = (x: number, y: number, radius = 50) => proximity.queryCircle(x, y, radius, []).map((found) => found.name).sort()
    return { world, proximity, near }
}

describe("CombatProximity", () => {
    it("rebuilds at most once per frame while nothing is invalidated", () => {
        const { world, proximity, near } = setup([unit("a", 0, 0), unit("b", 30, 0)])
        near(0, 0)
        near(30, 0)
        proximity.queryAvoidanceNeighbors(0, 0, [])
        expect(proximity.stats.rebuilds).toBe(1)

        world.frame += 1
        near(0, 0)
        expect(proximity.stats.rebuilds).toBe(2)
    })

    it("sees a summon or a split clone in the same frame once invalidated", () => {
        const { world, proximity, near } = setup([unit("a", 0, 0)])
        expect(near(0, 0)).toEqual(["a"])

        world.units.push(unit("summon", 10, 10))
        proximity.invalidate()
        expect(near(0, 0)).toEqual(["a", "summon"])
    })

    it("finds a teleported unit at its new position and no longer at the old one", () => {
        const { world, proximity, near } = setup([unit("a", 0, 0), unit("jumper", 10, 0)])
        near(0, 0)

        const jumper = world.units[1]
        jumper.x = 600
        jumper.y = 400
        proximity.invalidate()

        expect(near(0, 0)).toEqual(["a"])
        expect(near(600, 400)).toEqual(["jumper"])
    })

    it("needs the invalidation for a jump longer than the move margin within one frame", () => {
        const { world, near } = setup([unit("jumper", 0, 0)])
        near(0, 0)
        world.units[0].x = 400 + PROXIMITY_MOVE_MARGIN
        // without invalidate the index still has it in its old cell, too far to be visited
        expect(near(400 + PROXIMITY_MOVE_MARGIN, 0, 10)).toEqual([])
        world.frame += 1
        expect(near(400 + PROXIMITY_MOVE_MARGIN, 0, 10)).toEqual(["jumper"])
    })

    it("never returns dead or removed units", () => {
        const { world, proximity, near } = setup([unit("a", 0, 0), unit("dying", 10, 0), unit("removed", 20, 0)])
        near(0, 0)

        world.units[1].active = false
        // filtered even before the index is rebuilt
        expect(near(0, 0)).toEqual(["a", "removed"])

        world.units.splice(2, 1)
        proximity.invalidate()
        expect(near(0, 0)).toEqual(["a"])
        expect(proximity.size).toBe(1)
    })

    it("does not bring neighbors from the previous round after a clear", () => {
        const { world, proximity, near } = setup([unit("old-a", 0, 0), unit("old-b", 10, 0)])
        near(0, 0)

        // same frame: the round restarts with other units
        world.units = [unit("new", 5, 0)]
        proximity.clear()
        expect(proximity.size).toBe(0)
        expect(near(0, 0)).toEqual(["new"])
    })

    it("answers avoidance queries wide enough for the largest unit", () => {
        const big = { ...unit("big", 0, 0), avoidanceRadius: 120 }
        const { proximity } = setup([big, unit("far", 260, 0), unit("self", 0, 0)])
        const found = proximity.queryAvoidanceNeighbors(0, 0, []).map((found) => found.name)
        expect(found).toContain("far")
    })
})
