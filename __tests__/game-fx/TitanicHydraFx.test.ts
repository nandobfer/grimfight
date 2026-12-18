import { EventEmitter } from "node:events"
import { expect, it, vi } from "vitest"
import { TitanicHydraFx } from "../../src/game/fx/TitanicHydraFx"
import { TitanicHydraCone } from "../../src/game/systems/Items/TitanicHydraCone"

it.each(["complete", "idle", "shutdown", "destroy", "timeout"])("draws one fixed sector and releases it on %s", reason => {
    const events = new EventEmitter()
    const children = new Set<EventEmitter>()
    const graphic = Object.assign(new EventEmitter(), {
        destroy: vi.fn(() => {
            children.delete(graphic)
            graphic.emit("destroy")
        }),
        setRotation: vi.fn().mockReturnThis(), setDepth: vi.fn().mockReturnThis(), setName: vi.fn().mockReturnThis(),
        beginPath: vi.fn().mockReturnThis(), closePath: vi.fn().mockReturnThis(), moveTo: vi.fn().mockReturnThis(),
        lineTo: vi.fn().mockReturnThis(), arc: vi.fn().mockReturnThis(), fillTriangle: vi.fn().mockReturnThis(),
        fillStyle: vi.fn().mockReturnThis(), lineStyle: vi.fn().mockReturnThis(),
        fillPath: vi.fn().mockReturnThis(), strokePath: vi.fn().mockReturnThis(),
    })
    const graphics = vi.fn((_position: { x: number; y: number }) => {
        children.add(graphic)
        return graphic
    })
    const timer = { remove: vi.fn() }
    const tween = { stop: vi.fn(), remove: vi.fn() }
    const add = vi.fn((_config: { onComplete: () => void }) => tween)
    const delayedCall = vi.fn((_delay: number, _end: () => void) => timer)
    const scene = { events, add: { graphics }, time: { delayedCall }, tweens: { add } }
    const victim = { x: 150, y: 110 }
    const cone = new TitanicHydraCone({ x: 180, y: 200 }, victim)
    new TitanicHydraFx(scene as unknown as Phaser.Scene, cone)
    victim.x += 100
    expect(children.size).toBe(1)
    expect(graphics).toHaveBeenCalledExactlyOnceWith({ x: cone.x, y: cone.y })
    expect(graphic.setRotation).toHaveBeenCalledWith(cone.angle)
    expect(graphic.arc).toHaveBeenCalledWith(0, 0, cone.radius, -cone.halfAngle, cone.halfAngle)
    expect(graphic.fillStyle.mock.calls[0][1]).toBeGreaterThan(0)
    expect(graphic.fillPath).toHaveBeenCalledOnce()
    expect(graphic.strokePath).toHaveBeenCalledTimes(3)
    for (const [width, , alpha = 1] of graphic.lineStyle.mock.calls) {
        expect(width).toBeGreaterThan(0)
        expect(alpha).toBeGreaterThan(0)
    }
    if (reason === "complete") add.mock.calls[0][0].onComplete()
    if (reason === "timeout") delayedCall.mock.calls[0][1]()
    if (reason === "destroy") graphic.destroy()
    if (reason === "shutdown") events.emit("shutdown")
    if (reason === "idle") events.emit("gamestate", "idle")
    expect(children.size).toBe(0)
    events.emit("shutdown")
    events.emit("gamestate", "idle")
    expect(graphic.destroy).toHaveBeenCalledOnce()
    expect(events.eventNames()).toEqual([])
    expect(tween.stop).toHaveBeenCalledOnce()
    expect(tween.remove).toHaveBeenCalledOnce()
    expect(timer.remove).toHaveBeenCalledOnce()
})
