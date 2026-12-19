import { projectileScene, Zone } from "../support/projectileArcade"
import { EventEmitter } from "node:events"
import { expect, it, vi } from "vitest"
import type { Creature } from "../../src/game/creature/Creature"
import { WindRazor } from "../../src/game/objects/Projectile/WindRazor"
import atlas from "../../public/assets/particles/rig/wind-razor.json"
import { GraphicsQualityController } from "../../src/game/systems/Graphics/GraphicsQualityController"
import { projectileFlightLimitMs } from "../../src/game/objects/Projectile/ProjectileLifecycle"

function flight(angle: number) {
    const { scene, world } = projectileScene("fx-wind-razor", atlas, false)
    const events = new EventEmitter(),
        setPosition = vi.fn(),
        removeLight = vi.fn()
    const light = { setPosition }
    const stop = vi.fn()
    Object.assign(scene, {
        events,
        lights: { addLight: () => light, removeLight },
        tweens: { add: () => ({ stop }), remove: vi.fn() },
        onHitFx: vi.fn(),
    })
    const owner = { getEnemyTeam: () => ({}) } as unknown as Creature
    const orb = new WindRazor(scene, 100, 100, owner).fireAtAngle(angle, 200, 300)
    const tick = (i: number) => {
        orb.preUpdate((i * 1000) / 60, 1000 / 60)
        events.emit("update")
        world.update((i * 1000) / 60, 1000 / 60)
        world.postUpdate()
        events.emit("postupdate")
    }
    return { orb, events, setPosition, removeLight, stop, tick, world, scene }
}

it.each([0, Math.PI / 2, Math.PI * 1.25])("matches wind2 at every Arcade step, angle %s", (angle) => {
    const { orb, tick, world, setPosition, removeLight, events, stop } = flight(angle)
    try {
        const seen = new Set()
        for (let i = 1; i <= 80; i++) {
            tick(i)
            seen.add(orb.frame.name)
            expect(orb.body.width).toBe(2)
            expect(orb.body.center.x).toBeCloseTo(200 - 47 + (Math.cos(angle) * orb.speed * i) / 60, 6)
            expect(orb.body.center.y).toBeCloseTo(300 - 47 + (Math.sin(angle) * orb.speed * i) / 60, 6)
            expect(orb.x).toBeCloseTo(orb.body.center.x, 6)
            expect(orb.y).toBeCloseTo(orb.body.center.y, 6)
            expect(setPosition).toHaveBeenLastCalledWith(orb.x, orb.y)
        }
        expect(seen.size).toBe(atlas.clips.play.count)
        orb.body.velocity.set(-1, 1)
        tick(81)
        expect(orb.rotation).toBeCloseTo(Math.PI * 0.75)
        orb.onHitWall()
        expect(orb.active).toBe(false)
        expect(removeLight).toHaveBeenCalledOnce()
        expect(stop).toHaveBeenCalledOnce()
        expect(events.listenerCount("postupdate")).toBe(0)
    } finally {
        orb.destroy()
        world.destroy()
    }
})

it("preserves grazing contact at one pixel from the axis", () => {
    const { orb, tick, world, scene } = flight(0)
    try {
        tick(1)
        for (const gap of [0.99, 1.01]) {
            const zone = new Zone(scene, orb.x, orb.y + 5 + gap, 10, 10)
            world.enable(zone, 1)
            expect(world.overlap(orb, zone)).toBe(gap < 1)
            zone.destroy()
        }
    } finally {
        orb.destroy()
        world.destroy()
    }
})

it("revokes the light independently of the flight deadline", () => {
    const { scene, world } = projectileScene("fx-wind-razor", atlas, false)
    const events = new EventEmitter(),
        remove = vi.fn(),
        stop = vi.fn(),
        cancel = vi.fn()
    const quality = new GraphicsQualityController({
        bus: new EventEmitter(),
        lights: { add: () => ({ setPosition: vi.fn() }), remove },
        capabilities: { webgl: true },
    })
    quality.setPreset("high")
    const delayedCall = vi.fn((_ms: number, _end: () => void) => ({ remove: cancel }))
    Object.assign(scene, { events, time: { delayedCall }, graphicsQuality: quality, tweens: { add: () => ({ stop }), remove: vi.fn() } })
    const owner = { getEnemyTeam: () => ({}) } as unknown as Creature
    const orb = new WindRazor(scene, 10, 20, owner).fireAtAngle(0, 10, 20)
    try {
        expect(quality.lightBudget.inUse).toBe(1)
        quality.setPreset("low")
        expect(events.listenerCount("postupdate")).toBe(0)
        expect(orb.light).toBeUndefined()
        expect(stop).toHaveBeenCalledOnce()
        expect(orb.active).toBe(true)
        const [ms, end] = delayedCall.mock.calls[0]
        expect(ms).toBe(projectileFlightLimitMs(orb.speed, 0))
        end()
        expect(orb.active).toBe(false)
        expect(remove).toHaveBeenCalledOnce()
    } finally {
        orb.destroy()
        world.destroy()
        quality.dispose()
    }
})
