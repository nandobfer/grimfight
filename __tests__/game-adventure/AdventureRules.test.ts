import { expect, it } from "vitest"
import { movement, cameraView, project, unit } from "../../src/game/systems/Adventure/AdventureProjection"
import { inside, clearLine, freeSpawn } from "../../src/game/systems/Adventure/AdventureGeometry"
import { velocity } from "../../src/game/systems/Adventure/AdventureController"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import { nearestTarget, selectTarget, type Aim } from "../../src/game/systems/Adventure/AdventureTargeting"
import { wallContact, flightPosition } from "../../src/game/systems/Adventure/AdventureFlight"

const clearFlight = (...args: Parameters<typeof wallContact>) => !wallContact(...args)

it("uses the Arcade circle radius when an arrow grazes the left edge of cover", () => {
    const walls = [{ x: 1500, y: 576, width: 96, height: 184 }]
    const arrow = { prev: { x: 1499.9, y: 800 }, position: { x: 1499.9, y: 540 }, width: 0.2, height: 0.2, isCircle: true, halfWidth: 0 }
    expect(clearFlight(arrow, walls)).toBe(true)
    expect(clearFlight({ ...arrow, isCircle: false }, walls)).toBe(false)
    expect(clearFlight({ ...arrow, position: { x: 1501, y: 540 } }, walls)).toBe(false)
})

it("sweeps a nonzero circle around the rounded corner, including tangency", () => {
    const walls = [{ x: 10, y: 10, width: 5, height: 5 }]
    const circle = { prev: { x: 0, y: 0 }, position: { x: 1, y: 1 }, width: 10, height: 10, isCircle: true, halfWidth: 5 }
    expect(clearFlight(circle, walls)).toBe(true)
    expect(clearFlight({ ...circle, position: { x: 2, y: 1 } }, walls)).toBe(false)
    expect(clearFlight({ ...circle, position: { x: 20, y: 20 } }, walls)).toBe(false)
})

it("allows interception beyond a corner even when the victim's center is hidden", () => {
    const walls = [{ x: 20, y: 20, width: 20, height: 20 }]
    const victim = { x: 50, y: 16, width: 16, height: 32 }
    const body = { prev: { x: 0, y: 18 }, position: { x: 55, y: 18 }, width: 1, height: 1 }
    expect(clearLine(body.prev, { x: 58, y: 32 }, walls)).toBe(false)
    expect(clearFlight(body, walls, victim)).toBe(true)
    expect(clearFlight({ ...body, height: 3 }, walls, victim)).toBe(false)
})

it("stops the sweep at the first contact within a single substep", () => {
    const body = { prev: { x: 0, y: 10 }, position: { x: 42, y: 10 }, width: 2, height: 2 }
    const victim = { x: 30, y: 0, width: 20, height: 20 }
    const wall = { x: 20, y: 0, width: 2, height: 20 }
    expect(wallContact(body, [{ ...wall, x: 28 }, wall], victim)).toEqual({ position: { x: 18, y: 10 }, impact: { x: 20, y: 11 } })
    expect(clearFlight(body, [wall], victim)).toBe(false)
    expect(clearFlight(body, [{ ...wall, x: 35 }], victim)).toBe(true)
})

it("projects Arcade displacement onto the visible projectile origin before postUpdate", () => {
    expect(flightPosition({ x: 10, y: 80 }, { x: 8, y: 70 }, { x: 48, y: 45 })).toEqual({ x: 50, y: 55 })
})

it("normalizes eight directions, combines aliases, cancels opposites and respects locks", () => {
    for (const x of [-1, 0, 1])
        for (const y of [-1, 0, 1]) {
            const move = movement(new Set([x < 0 ? "KeyA" : x ? "ArrowRight" : "", y < 0 ? "ArrowUp" : y ? "KeyS" : ""]))
            expect(Math.sign(move.x)).toBe(x)
            expect(Math.sign(move.y)).toBe(y)
            expect(Math.hypot(move.x, move.y)).toBeCloseTo(x || y ? 1 : 0)
        }
    expect(movement(new Set(["KeyD", "ArrowRight", "KeyA", "KeyS", "ArrowUp"]))).toEqual({ x: 0, y: 0 })
    expect(velocity(1, 0, 12, false).x).toBe(2 * velocity(1, 0, 6, false).x)
    expect(velocity(1, 0, 12, true).x).toBe(0)
})
const rect = { x: 20, y: 20, width: 40, height: 40 }
it("blocks diagonal, tangent, inside and corner contact but permits a clear parallel path", () => {
    for (const [a, b] of [
        [0, 80],
        [80, 0],
        [30, 30],
        [20, 20],
    ])
        expect(clearLine({ x: a, y: a }, { x: b, y: b }, [rect])).toBe(false)
    expect(clearLine({ x: 0, y: 40 }, { x: 40, y: 0 }, [rect])).toBe(false)
    expect(clearLine({ x: 0, y: 19 }, { x: 80, y: 19 }, [rect])).toBe(true)
    expect(freeSpawn({ ...rect, x: -1 }, rect, [])).toBe(false)
    expect(freeSpawn(rect, rect, [rect])).toBe(false)
})
it("centers, clamps and follows with the same half-life at different frame rates", () => {
    const hero = { x: 1400, y: 900 },
        world = { x: 2200, y: 1600 }
    for (const screen of [
        { x: 1920, y: 1080 },
        { x: 800, y: 600 },
        { x: 1280, y: 540 },
    ]) {
        const step = (x: number, dt: number, prev?: typeof rect) => cameraView({ ...hero, x }, world, screen, 100, dt, prev)
        const start = step(1000, 0)
        expect(start.x + start.width / 2).toBe(1000)
        expect(step(1400, 50, step(1400, 50, start)).x).toBeCloseTo(step(1400, 100, start).x)
        expect(step(-50, 0).x).toBe(0)
        expect(step(3000, 0).x + start.width).toBe(world.x)
    }
})
it("keeps visible regions within the cache even beyond 32:9 and in portrait", () => {
    for (const screen of [{ x: 7680, y: 1080 }, { x: 1080, y: 7680 }]) {
        // Without the horizontal zoom limit, the ultrawide view spans three rows here.
        const center = { x: 3050, y: screen.x > screen.y ? 2304 : 2030 }
        const view = cameraView(center, { x: 6144, y: 4608 }, screen, 100, 0)
        const columns = Math.ceil((view.x + view.width) / 512) - Math.floor(view.x / 512)
        const rows = Math.ceil((view.y + view.height) / 512) - Math.floor(view.y / 512)
        expect(rows * columns).toBeLessThanOrEqual(16)
    }
})
it("reprojects a stationary pointer after camera changes, page offsets and resize", () => {
    const mouse = { x: 40, y: 50 },
        view = { x: 100, y: 80, width: 200, height: 100 }
    expect(project(mouse, rect, view)).toEqual({ x: 200, y: 155 })
    expect(project(mouse, { ...rect, width: 80 }, { ...view, x: 400 })).toEqual({ x: 450, y: 155 })
    expect(project({ x: 0, y: 40 }, rect, view)).toBeUndefined()
    expect(unit(0, 0)).toEqual({ x: 0, y: 0 })
    expect(inside({ x: 60, y: 60 }, rect)).toBe(true)
})
const command = { encounterId: "1", playerId: "player", sequence: 1, aimX: 1, aimY: 0, moveX: 0, moveY: 0 }
it("rejects old attempts and repeated commands, suspends input, ends once", () => {
    const e = new AdventureEncounter("1", "player")
    e.submit(command)
    e.submit({ ...command, moveX: 1 })
    expect(e.command).toBe(command)
    e.toggle()
    e.submit({ ...command, sequence: 2 })
    expect(e.command).toBeUndefined()
    e.toggle()
    e.finish(true)
    e.toggle()
    e.finish(false)
    expect(e.phase).toBe("victory")
    const next = new AdventureEncounter("2", "player")
    next.submit(command)
    expect(next.command).toBeUndefined()
    next.finish(false)
    expect(next.phase).toBe("defeat")
})
it("prioritizes alignment, keeps eligible targets within margin and breaks ties by ID", () => {
    const aim: Aim = {
        origin: { x: 0, y: 25 },
        command,
        range: 100,
        view: { x: 0, y: 0, width: 90, height: 100 },
        walls: [],
        halfAngle: 0.5,
        alignment: 0.8,
        margin: 0.05,
    }
    const a = { id: "a", x: 60, y: 25, active: true, visible: true, health: 5, canBeTargeted: true },
        b = { ...a, id: "b", x: 61 }
    const boundary = { ...aim, range: Math.hypot(a.x - aim.origin.x, a.y - aim.origin.y) }
    expect(selectTarget([a], boundary)).toBe(a)
    expect(selectTarget([{ ...a, x: a.x + 0.001 }], boundary)).toBeUndefined()
    expect(selectTarget([b, a], aim)).toBe(a)
    expect(selectTarget([b, a], aim, b)).toBe(b)
    expect(selectTarget([b], aim, undefined, [a])).toBe(a)
    expect(selectTarget([a], aim, b, [b])).toBe(b)
    expect(selectTarget([{ ...a, id: 'z' }], aim, undefined, [a])).toBe(a)
    expect(selectTarget([{ ...a, id: "z" }, a], aim)).toBe(a)
    expect(selectTarget([{ ...b, x: 25, y: 35 }, a], aim)).toBe(a)
    for (const invalid of [{ health: 0 }, { visible: false }, { active: false }, { canBeTargeted: false }, { x: 91 }, { y: 80 }]) {
        const old = { ...b, ...invalid }
        expect(selectTarget([old, a], aim, old)).toBe(a)
    }
    for (const change of [{ walls: [rect] }, { range: 55 }, { command: { ...command, aimX: 0 } }])
        expect(selectTarget([a], { ...aim, ...change }, a)).toBeUndefined()
})
it("automatic choice ignores the aim, keeps the current target while reachable and breaks ties by ID", () => {
    const aim: Aim = {
        origin: { x: 0, y: 25 },
        command: { ...command, aimX: 0, aimY: 0 },
        range: 100,
        view: { x: 0, y: 0, width: 90, height: 100 },
        walls: [],
        halfAngle: 0.5,
        alignment: 0.8,
        margin: 0.05,
    }
    const a = { id: "a", x: 60, y: 25, active: true, visible: true, health: 5, canBeTargeted: true },
        b = { ...a, id: "b", x: 0, y: 75 }
    const boundary = { ...aim, range: Math.hypot(a.x - aim.origin.x, a.y - aim.origin.y) }
    expect(nearestTarget([a], boundary)).toBe(a)
    expect(nearestTarget([{ ...a, x: a.x + 0.001 }], boundary)).toBeUndefined()
    expect(nearestTarget([a, b], aim)).toBe(b)
    expect(nearestTarget([b, a], aim, a)).toBe(a)
    expect(nearestTarget([a], aim, undefined, [b])).toBe(b)
    expect(nearestTarget([b], aim, a, [a])).toBe(a)
    expect(nearestTarget([{ ...a, id: 'z' }], aim, undefined, [a])).toBe(a)
    expect(nearestTarget([a, b], { ...aim, command: { ...command, aimX: -1 } })).toBe(b)
    expect(nearestTarget([{ ...a, id: "z", x: 50 }, { ...a, x: 50 }], aim)?.id).toBe("a")
    for (const invalid of [{ health: 0 }, { visible: false }, { active: false }, { canBeTargeted: false }, { x: 91 }, { y: 140 }]) {
        const old = { ...a, ...invalid }
        expect(nearestTarget([old, b], aim, old)).toBe(b)
    }
    expect(nearestTarget([a], { ...aim, walls: [rect] }, a)).toBeUndefined()
    expect(nearestTarget([a], { ...aim, range: 55 }, a)).toBeUndefined()
    expect(nearestTarget([{ ...a, visible: false }], { ...aim, personalSight: true })).toBeDefined()
})
