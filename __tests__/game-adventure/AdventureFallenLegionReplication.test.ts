import { it, expect, vi } from "vitest"
import { arena, legion, legionImages } from "../support/legionArena"
import { tile } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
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
it("draws the first guard packet at presented height and restores it on reconnection", () => {
    const { u, t, cast, scene } = arena()
    t.setPosition(u.x, u.y - tile)
    cast()
    const net = new AdventureFallenLegion()
    const frames = net.capture([u])
    Object.defineProperty(scene, "usesBoard", { value: false })
    const { visible } = legionImages(scene)
    const geo = { nearby: () => [] } as unknown as DungeonGeometry
    const apply = () => {
        net.apply(frames, [u], new Set([u]), geo)
        net.redraw()
    }
    apply()
    const pair = visible("guard")
    expect(pair).toHaveLength(2)
    const initial = pair.map(i => i.depth)
    u.y += tile / 2
    net.redraw()
    pair.forEach((image, i) => expect(image.depth).toBeCloseTo(initial[i] + 0.5))
    net.apply([], [u], new Set(), geo)
    for (const image of pair) expect(image.destroy).toHaveBeenCalledOnce()
    expect(visible("guard")).toHaveLength(0)
    apply()
    expect(visible("guard").map(i => i.depth)).toEqual(pair.map(i => i.depth))
    net.dispose()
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
    net.dispose()
    vi.restoreAllMocks()
})

function renderedReplica(marching: boolean, partial = false) {
    const { u, scene, cast, hit, l } = arena()
    u.attributes.power.subtotal = u.baseAbilityPower * 2
    cast()
    hit()
    if (marching) l.tick(legion.prepare + legion.advance / 2)
    const net = new AdventureFallenLegion()
    const [frame] = net.capture([u])
    expect(frame.phase).toBe(marching ? "march" : "order")
    expect(frame.count).toBeGreaterThan(8)
    const nearby = vi.fn(() => [])
    if (partial) frame.angle = 0
    const observer = { x: partial ? 690 : 200 }
    const sight = vi.fn((p: { x: number }) => Math.abs(p.x - observer.x) < 500)
    Object.assign(scene, { legionSight: sight, textures: { exists: () => true } })
    Object.defineProperty(scene, "usesBoard", { value: false })
    u.updateDepth()
    const images: { depth: number; visible: boolean }[] = []
    const writes = vi.fn()
    scene.add.image = vi.fn(() => {
        const image = { depth: 0, visible: true }
        images.push(image)
        return new Proxy(image, {
            get: (obj, key, proxy) => key in obj ? Reflect.get(obj, key) : (value: number | boolean) => {
                writes(key)
                if (key === "setDepth") obj.depth = Number(value)
                if (key === "setVisible") obj.visible = Boolean(value)
                return proxy
            },
        })
    }) as never
    const geo = { nearby, revision: 0 } as unknown as DungeonGeometry
    const apply = () => net.apply([frame], [u], new Set([u]), geo)
    apply()
    net.redraw()
    if (!partial) expect(images.length).toBeGreaterThanOrEqual(frame.count * 2)
    nearby.mockClear()
    writes.mockClear()
    sight.mockClear()
    return { u, net, images, nearby, observer, sight, writes, frame, apply }
}

it("defers unseen ranks until sight expands between packets and reuses their images", () => {
    const { net, images, nearby, observer, writes, frame, apply } = renderedReplica(false, true)
    // One visible row with guard, spear and dust per soldier, plus the command pulse.
    expect(images).toHaveLength(8 * 3 + 1)
    frame.age++
    apply()
    net.redraw()
    expect(nearby).toHaveBeenCalledTimes(8)
    nearby.mockClear()
    observer.x = 200
    net.redraw(1)
    expect(nearby).toHaveBeenCalledTimes(frame.count - 8)
    expect(images).toHaveLength(frame.count * 3 + 1)
    expect(images.every(image => image.visible)).toBe(true)
    observer.x = 690
    net.redraw(2)
    expect(images.filter(image => image.visible)).toHaveLength(8 * 3 + 1)
    nearby.mockClear()
    writes.mockClear()
    frame.age++
    apply()
    net.redraw(2)
    expect(nearby).toHaveBeenCalledTimes(8)
    expect(writes.mock.calls.filter(([key]) => key === "setVisible")).toHaveLength(8 * 3 + 1)
    observer.x = 200
    net.redraw(3)
    expect(images).toHaveLength(frame.count * 3 + 1)
    expect(images.every(image => image.visible)).toBe(true)
    net.dispose()
})

it("rechecks sight without repeating spear sweeps or image writes as another hero walks", () => {
    const { net, images, nearby, observer, sight, writes } = renderedReplica(false)
    observer.x += 10
    net.redraw(1)
    expect(sight).toHaveBeenCalled()
    expect(nearby).not.toHaveBeenCalled()
    expect(writes).not.toHaveBeenCalled()
    observer.x += 1000
    net.redraw(2)
    expect(images[0].visible).toBe(false)
    observer.x -= 1000
    net.redraw(3)
    expect(images[0].visible).toBe(true)
    expect(nearby).not.toHaveBeenCalled()
    net.dispose()
})

it("keeps marching depths tied to the soldiers as NPC Maximus interpolates vertically", () => {
    const { u, net, images, nearby, writes } = renderedReplica(true)
    const depths = images.map(image => image.depth)
    u.y += 15
    net.redraw()
    expect(images.map(image => image.depth)).toEqual(depths)
    expect(nearby).not.toHaveBeenCalled()
    expect(writes).not.toHaveBeenCalled()
    net.dispose()
})
