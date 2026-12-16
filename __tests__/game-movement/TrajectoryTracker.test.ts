import { describe, expect, it } from "vitest"
import { TrajectoryTracker } from "../../src/game/systems/Movement/TrajectoryTracker"
import { clampInsideArena, isInsideArena } from "../../src/game/systems/Movement/ArenaBounds"
import { CORRIDOR_OPENING, crowdObstacles } from "../../src/game/systems/Movement/CrowdLayouts"
import { DEFAULT_CROWD_ARENA, pushOutOfObstacle } from "../../src/game/systems/Movement/CrowdSimulation"

const bounds = { left: 0, top: 0, right: 960, bottom: 512 }
const band = crowdObstacles("corridor", DEFAULT_CROWD_ARENA)

describe("TrajectoryTracker", () => {
    it("counts reach per team, once per unit", () => {
        const tracker = new TrajectoryTracker<string>(bounds)
        tracker.sample("a", "player", 10, 10, 0, 0, true)
        tracker.sample("a", "player", 10, 10, 0, 0, true)
        tracker.sample("b", "player", 20, 10, 5, 0, false)
        tracker.sample("c", "enemy", 30, 10, 0, 0, true)
        expect(tracker.summary()).toMatchObject({ units: { player: 2, enemy: 1 }, reachedRange: { player: 1, enemy: 1 }, samples: 4 })
    })

    it("range across a wall block is not an arrival; range through the opening is", () => {
        const tracker = new TrajectoryTracker<string>(bounds, band)
        const above = band[0].top - 20
        const below = band[0].top + band[0].height + 20
        // archer right above the wall, target right below it: in range, wall in between
        tracker.sample("archer", "enemy", 100, above, 0, 0, true, 100, below)
        expect(tracker.summary().reachedRange.enemy).toBe(0)
        // same distance straight through the opening
        tracker.sample("archer", "enemy", 480, above, 0, 0, true, 480, below)
        expect(tracker.summary().reachedRange.enemy).toBe(1)
    })

    it("a step where the target leaves range while the line of sight opens is not an arrival", () => {
        const tracker = new TrajectoryTracker<string>(bounds, band)
        const range = 100
        const archer = { x: band[0].left + band[0].width - 30, y: band[0].top - 20 }
        // before the step: in range, wall in between
        const before = { x: archer.x, y: band[0].top + band[0].height + 20 }
        // after the step: line through the opening, but out of range
        const after = { x: archer.x + 200, y: band[0].top + band[0].height + 20 }
        const inRange = (target: { x: number; y: number }) => Math.hypot(target.x - archer.x, target.y - archer.y) <= range
        expect(inRange(before)).toBe(true)
        expect(inRange(after)).toBe(false)
        tracker.sample("archer", "enemy", archer.x, archer.y, 0, 0, inRange(before), before.x, before.y)
        tracker.sample("archer", "enemy", archer.x, archer.y, 0, 0, inRange(after), after.x, after.y)
        expect(tracker.summary().reachedRange.enemy).toBe(0)
    })

    it("tells units that got into the opening from units retained on their side, per team", () => {
        const tracker = new TrajectoryTracker<string>(bounds, band)
        const above = band[0].top - 20
        const inside = band[0].top + band[0].height / 2
        const below = band[0].top + band[0].height + 20
        tracker.sample("through", "player", 480, below, 0, -60, false)
        tracker.sample("through", "player", 480, inside, 0, -60, false)
        tracker.sample("crossed", "player", 470, below, 0, -60, false)
        tracker.sample("crossed", "player", 470, above, 0, -60, false)
        tracker.sample("stuck", "enemy", 100, above, 0, 60, false)
        tracker.sample("stuck", "enemy", 102, above, 0, 60, false)
        tracker.sample("fighter", "enemy", 480, above, 0, 0, true, 480, above + 30)
        expect(tracker.summary()).toMatchObject({
            passedOpening: { player: 2, enemy: 0 },
            held: { player: 0, enemy: 1 },
            reachedRange: { player: 0, enemy: 1 },
        })
    })

    it("counts heading reversals only between consecutive moving samples", () => {
        const tracker = new TrajectoryTracker<string>(bounds)
        tracker.sample("a", "player", 100, 100, 60, 0, false)
        tracker.sample("a", "player", 101, 100, -60, 0, false) // reversal
        tracker.sample("a", "player", 100, 100, 0, 0, true) // stops
        tracker.sample("a", "player", 100, 100, 60, 0, false) // resumes: not a reversal
        tracker.sample("a", "player", 101, 100, 60, 30, false) // small turn
        expect(tracker.summary().reversals).toBe(1)
    })

    it("flags positions outside the walls or inside a wall block", () => {
        const tracker = new TrajectoryTracker<string>(bounds, band)
        tracker.sample("a", "player", -5, 100, 0, 0, false)
        tracker.sample("b", "player", band[0].left + 10, band[0].top + 5, 0, 0, false)
        tracker.sample("c", "player", 480, 100, 0, 0, false)
        expect(tracker.summary().wallCrossings).toBe(2)
    })

    it("flags a unit that switched sides of a wall block away from the opening, not one walking through it", () => {
        const tracker = new TrajectoryTracker<string>(bounds, band)
        const above = band[0].top - 10
        const below = band[0].top + band[0].height + 10
        tracker.sample("tunnel", "player", 100, above, 0, 60, false)
        tracker.sample("tunnel", "player", 100, below, 0, 60, false)
        tracker.sample("door", "player", 480, above, 0, 60, false)
        tracker.sample("door", "player", 480, below, 0, 60, false)
        expect(tracker.summary().wallCrossings).toBe(1)

        // a teleport is not walking through the wall
        tracker.relocate("tunnel", 100, above)
        tracker.sample("tunnel", "player", 100, above, 0, 0, false)
        expect(tracker.summary().wallCrossings).toBe(1)
    })
})

describe("arena and wall geometry", () => {
    it("keeps a body of the given radius inside the walls", () => {
        const point = clampInsideArena(500, 600, 24, bounds)
        expect(point).toEqual({ x: 500, y: bounds.bottom - 24 })
        expect(isInsideArena(point.x, point.y, bounds)).toBe(true)
        expect(clampInsideArena(10, 10, 2000, bounds)).toEqual({ x: 480, y: 256 })
    })

    it("the corridor has a single opening in the middle of the wall band", () => {
        expect(band).toHaveLength(2)
        const opening = band[1].left - (band[0].left + band[0].width)
        expect(opening).toBe(CORRIDOR_OPENING)
    })

    it("pushes a body out of a wall block so it slides along it", () => {
        const block = band[0]
        const touching = pushOutOfObstacle(block.left + 50, block.top - 5, 20, block)
        expect(touching).toEqual({ x: block.left + 50, y: block.top - 20 })
        const inside = pushOutOfObstacle(block.left + 50, block.top + 2, 20, block)
        expect(inside.y).toBe(block.top - 20)
        expect(pushOutOfObstacle(block.left + 50, block.top - 40, 20, block)).toEqual({ x: block.left + 50, y: block.top - 40 })
    })
})
