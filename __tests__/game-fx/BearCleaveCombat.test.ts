import { natureArena } from "../support/natureArena"
import { EventEmitter } from "node:events"
import { BearCleaveFx } from "../../src/game/fx/BearCleaveFx"
import { Freeze } from "../../src/game/objects/StatusEffect/Freeze"
import { fxTextures } from "../support/fxTextures"
import { getFandralFlameSlashVisualSweepDistance } from "../../src/game/creature/classes/FandralFlameSlash"
import { expect, it, vi } from "vitest"
import {
    FANDRAL_FLAME_SLASH_IMPACT_PROGRESS as impact,
    expandFandralFlameSlashBoundsForVisualSweep,
} from "../../src/game/creature/classes/FandralFlameSlash"

interface Counter {
    onUpdate(t: { getValue(): number }): void
    onComplete(): void
    onStop(): void
}
function sweep(direction: "up" | "down" | "left" | "right", edge = false) {
    const { scene, hero, victim, enemy } = natureArena()
    const other = enemy(),
        outside = enemy(),
        inactive = enemy()
    Object.assign(scene, { events: new EventEmitter() })
    inactive.setActive(false)
    const cellToCenter = vi.fn((col: number, row: number) => ({ x: col * 60, y: row * 40 }))
    Object.assign(scene.grid, {
        cols: 6,
        rows: 5,
        cellW: 60,
        cellH: 40,
        worldToCell: () => ({ col: edge ? 0 : 2, row: edge ? 0 : 2 }),
        cellToCenter,
    })
    let timer!: Counter
    const stop = vi.fn()
    Object.assign(scene.tweens, {
        addCounter: (c: Counter) => {
            timer ??= c
            return { stop }
        },
    })
    vi.spyOn(hero, "getPlacement").mockReturnValue("front")
    hero.castAbility()
    hero.facing = direction
    vi.spyOn(hero, "updateFacingDirection").mockImplementation(() => {})
    const onHit = vi.spyOn(hero, "onHit").mockImplementation(() => {})
    type Bounds = Parameters<typeof expandFandralFlameSlashBoundsForVisualSweep>[0]
    const sweep = hero as unknown as { drawBearCleave(bounds: Bounds): void }
    const draw = vi.spyOn(sweep, "drawBearCleave")
    const sprites: Phaser.GameObjects.Sprite[] = []
    Object.assign(scene, { perRoundFx: { add: (sprite: Phaser.GameObjects.Sprite) => sprites.push(sprite) } })
    hero.landAttack()
    expect(sprites).toHaveLength(1)
    const [sprite] = sprites
    expect(sprite.active).toBe(true)
    const destroyed = vi.fn()
    sprite.on("destroy", destroyed)
    const expectDisposed = () => {
        expect(destroyed).toHaveBeenCalledOnce()
        expect(sprite.active).toBe(false)
    }
    const [bounds] = draw.mock.calls[0]
    const center = edge ? 0 : 2
    const transverse = edge ? [0, 1] : [1, 2, 3]
    expect(cellToCenter.mock.calls).toEqual(
        transverse.map((cell) => direction === "up" || direction === "down" ? [cell, center] : [center, cell]),
    )
    const area = expandFandralFlameSlashBoundsForVisualSweep(bounds, direction, 60, 40)
    const move = (unit: typeof victim, delta: number) =>
        Object.assign(unit, { body: { x: area.maxX + delta, y: area.maxY, width: 4, height: 4 } })
    move(victim, 0)
    move(other, 1)
    move(outside, -1)
    move(inactive, -1)
    const advance = (p: number) => timer.onUpdate({ getValue: () => p })
    advance(impact / 2)
    expect(onHit).not.toHaveBeenCalled()
    move(other, -1)
    move(outside, 0.001)
    return { timer, advance, hero, onHit, victim, other, stop, scene, expectDisposed }
}

it("discards a prepared cleave even if its impact and completion arrive after freeze", () => {
    const { hero, victim, other, timer, stop, advance, onHit, expectDisposed } = sweep("right")
    const hp = [victim.health, other.health]
    const freeze = new Freeze(hero, victim, 100)
    freeze.start()
    advance(impact)
    expect([victim.health, other.health]).toEqual(hp)
    expect(stop).toHaveBeenCalledOnce()
    expectDisposed()
    freeze.cancel()
    advance(1)
    timer.onComplete()
    expect([victim.health, other.health]).toEqual(hp)
    expect(onHit).not.toHaveBeenCalled()
})

it.each(["up", "down", "left", "right"] as const)("intersects live bodies once facing %s", (direction) => {
    for (const edge of [true, false]) {
        const { timer, advance, onHit, victim, other, expectDisposed } = sweep(direction, edge)
        advance(impact)
        expect(onHit.mock.calls.map(([u]) => (u === victim ? "primary" : u === other ? "secondary" : "outside"))).toEqual([
            "primary",
            "secondary",
        ])
        advance(1)
        timer.onComplete()
        expectDisposed()
        expect(onHit).toHaveBeenCalledTimes(2)
    }
})
it.each(["up", "down", "left", "right"] as const)("samples the transverse sweep facing %s without its own timer", (direction) => {
    const { scene } = natureArena()
    Object.assign(scene.grid, { cellW: 65, cellH: 40 })
    const fx = new BearCleaveFx(scene, { minX: 10, maxX: 170, minY: 5, maxY: 95 }, direction, 8)
    const sprite = fx.sprite
    const frame = vi.fn()
    Object.assign(sprite, { setFrame: frame })
    const names = fxTextures.get("fx-bear-cleave")!.customData.animations.play
    const distance = getFandralFlameSlashVisualSweepDistance(direction, 65, 40)
    const angle = { up: 0, down: Math.PI, left: -Math.PI / 2, right: Math.PI / 2 }[direction]
    expect(sprite.rotation).toBe(angle)
    for (const t of [0, 0.5, 0.5, 1]) {
        fx.sample(t)
        expect(sprite.x).toBeCloseTo(90 + Math.cos(angle) * distance * (2 * t - 1))
        expect(sprite.y).toBeCloseTo(50 + Math.sin(angle) * distance * (2 * t - 1))
        expect(frame).toHaveBeenLastCalledWith(names[Math.min(names.length - 1, Math.floor(t * names.length))])
    }
    fx.sprite.destroy()
})
it("lands once when the tween jumps to completion", () => {
    const { timer, onHit, expectDisposed } = sweep("up")
    timer.onComplete()
    expectDisposed()
    expect(onHit).toHaveBeenCalledTimes(2)
})
it("disposes the sprite before impact on round end without a group clear", () => {
    const { scene, stop, advance, timer, onHit, expectDisposed } = sweep("down")
    scene.events.emit("gamestate", "idle")
    expectDisposed()
    expect(stop).toHaveBeenCalledOnce()
    advance(1)
    timer.onComplete()
    expect(onHit).not.toHaveBeenCalled()
    expectDisposed()
})
it("interrupts the counter on death", () => {
    const { hero, onHit, stop, timer, advance } = sweep("left")
    hero.emit("died")
    advance(1)
    timer.onComplete()
    expect(stop).toHaveBeenCalledOnce()
    expect(onHit).not.toHaveBeenCalled()
})
it("keeps a committed attack on form change and ignores callbacks after shutdown", () => {
    const { hero, onHit, timer, advance, scene } = sweep("right")
    Reflect.get(hero, "returnToHuman").call(hero)
    advance(impact)
    expect(onHit).toHaveBeenCalledTimes(2)
    scene.events.emit("shutdown")
    advance(1)
    timer.onComplete()
    expect(onHit).toHaveBeenCalledTimes(2)
})
