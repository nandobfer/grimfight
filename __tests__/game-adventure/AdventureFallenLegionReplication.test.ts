import { it, expect, vi } from "vitest"
import { arena, legion } from "../support/legionArena"
import { AdventurePrediction } from "../../src/game/systems/Adventure/Multiplayer/AdventurePrediction"
import { AdventureFallenLegion } from "../../src/game/systems/Adventure/Multiplayer/AdventureFallenLegion"
import { FallenLegionFx } from "../../src/game/fx/FallenLegionFx"
import type { DungeonGeometry } from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
it("reconciles visible compact state, hides on omission and never invokes combat", () => {
    const host = arena()
    host.cast()
    const guest = arena(),
        net = new AdventureFallenLegion()
    const frame = JSON.parse(JSON.stringify(net.capture([host.u])))
    const draw = vi.spyOn(FallenLegionFx.prototype, "draw"),
        destroy = vi.spyOn(FallenLegionFx.prototype, "destroy")
    const apply = (visible: boolean) => {
        net.apply(frame, [guest.u], new Set(visible ? [guest.u] : []), { nearby: () => [] } as unknown as DungeonGeometry)
        net.redraw()
    }
    apply(true)
    apply(false)
    expect(destroy).toHaveBeenCalledOnce()
    apply(true)
    frame[0].count = Infinity
    apply(true)
    expect(draw).toHaveBeenCalledTimes(2)
    expect(guest.l.active).toBe(false)
    expect(guest.u.shield).toBe(0)
    net.dispose()
    vi.restoreAllMocks()
})
it("discards pending and held movement through waiting and order, then resumes prediction", () => {
    const { u, cast, hit, l } = arena()
    const prediction = new AdventurePrediction()
    const step = { sequence: 2, x: 50, y: 0 }
    const origin = { x: u.x, y: u.y }
    const reconcile = () => prediction.reconcile(origin, u, 0, u.body, [])
    cast()
    prediction.push(step)
    expect(reconcile().x).toBeGreaterThan(u.x)
    u.frozen = true
    hit()
    expect(AdventureFallenLegion.commands(u)).toBe(true)
    u.frozen = false
    l.tick(1)
    prediction.blocked = AdventureFallenLegion.commands(u)
    expect(prediction.blocked).toBe(true)
    prediction.push(step)
    l.tick(legion.prepare)
    prediction.blocked = AdventureFallenLegion.commands(u)
    expect(reconcile()).toEqual(origin)
    prediction.push(step)
    expect(reconcile().x).toBeGreaterThan(u.x)
})
it("follows presented positions between packets and keeps the announced origin fixed", () => {
    const { u, t, cast, hit } = arena()
    cast()
    const net = new AdventureFallenLegion(), actors = [u, t], seen = new Set(actors)
    const geo = { nearby: () => [] } as unknown as DungeonGeometry
    const draw = vi.spyOn(FallenLegionFx.prototype, "draw").mockImplementation(() => {})
    const star = { setFrame: vi.fn().mockReturnThis(), setPosition: vi.fn().mockReturnThis(),
        setDepth: vi.fn().mockReturnThis(), setVisible: vi.fn().mockReturnThis(), destroy: vi.fn() }
    Object.assign(t.scene, { textures: { exists: () => true } })
    t.scene.add.image = vi.fn(() => star) as never
    net.applyStuns([[1, 0]], actors, seen)
    const frames = net.capture(actors)
    net.apply(frames, actors, seen, geo)
    net.redraw()
    u.x += 16
    t.y += 20
    net.redraw()
    expect(draw.mock.calls.at(-1)![0].frame.x).toBe(u.x)
    expect(frames[0].x).not.toBe(u.x)
    expect(star.setPosition).toHaveBeenLastCalledWith(t.x, t.y - 42)
    hit()
    const order = net.capture(actors)
    net.apply(order, actors, seen, geo)
    u.x += 25
    net.redraw()
    expect(draw.mock.calls.at(-1)![0].frame.x).toBe(order[0].x)
    net.dispose()
    expect(star.destroy).toHaveBeenCalledOnce()
    vi.restoreAllMocks()
})
it("skips unchanged orders and rebuilds only when their layout or obstacles change", () => {
    const { u, cast, hit } = arena()
    cast()
    hit()
    const net = new AdventureFallenLegion(), actors = [u], seen = new Set(actors)
    const nearby = vi.fn(() => [])
    const geo = { nearby, revision: 0 } as unknown as DungeonGeometry
    const draw = vi.spyOn(FallenLegionFx.prototype, "draw").mockImplementation(() => {})
    const [frame] = net.capture(actors)
    const apply = () => net.apply([{ ...frame }], actors, seen, geo)
    apply()
    net.redraw()
    expect(nearby).toHaveBeenCalled()
    nearby.mockClear()
    net.redraw()
    apply()
    net.redraw()
    expect(draw).toHaveBeenCalledOnce()
    expect(nearby).not.toHaveBeenCalled()
    frame.age++
    apply()
    net.redraw()
    expect(draw).toHaveBeenCalledTimes(2)
    expect(nearby).not.toHaveBeenCalled()
    geo.revision++
    net.redraw()
    expect(nearby).toHaveBeenCalled()
    expect(draw).toHaveBeenCalledTimes(3)
    nearby.mockClear()
    frame.angle += 0.2
    apply()
    net.redraw()
    expect(nearby).toHaveBeenCalled()
    nearby.mockClear()
    draw.mockClear()
    net.redraw(1)
    net.redraw(1)
    expect(draw).toHaveBeenCalledOnce()
    expect(nearby).not.toHaveBeenCalled()
    net.dispose()
    vi.restoreAllMocks()
})
