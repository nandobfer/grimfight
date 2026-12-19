import { expect, it, vi } from "vitest"
import { arena } from "../support/robiltonArena"
import { Projectile } from "../../src/game/objects/Projectile/Projectile"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { GraphicsQualityController } from "../../src/game/systems/Graphics/GraphicsQualityController"
import { robiltonVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { calculateRobiltonBlackHoleRadius, ROBILTON_BLACK_HOLE_DURATION_MS } from "../../src/game/creature/classes/RobiltonNeutronStar"

it("pulls globally after owner death and visual loss; only active projectiles with bodies are deflected", () => {
    const { s, r, target, enemy, timers, sprites } = arena(),
        x = target.x
    const far = enemy(x + calculateRobiltonBlackHoleRadius(r.abilityPower) * 3),
        near = enemy(x + 2)
    far.boss = true
    const minion = enemy(x + calculateRobiltonBlackHoleRadius(r.abilityPower))
    s.enemyTeam.remove(minion)
    s.enemyTeam.minions.add(minion)
    const minionX = minion.x
    const shot = (active: boolean, dx: number) =>
        Object.assign(Object.create(Projectile.prototype) as Projectile, { active, x: x + dx, y: target.y, body: { velocity: { x: 0, y: 0 } } })
    const left = shot(true, -500),
        right = shot(true, 500),
        inactive = shot(false, 2)
    Object.assign(s.children, { list: [left, right, inactive, Object.assign(shot(true, 5), { body: null })] })
    const before = far.x,
        listeners = s.events.listenerCount("update")
    r["createBlackHole"](x, target.y)
    sprites[0].destroy()
    r.active = false
    r.emit("died")
    s.events.emit("update", 200, 200)
    expect(far.x).toBeLessThan(before)
    expect(minionX - minion.x).toBeCloseTo(before - far.x)
    expect(target.x).toBe(x)
    expect(near.x).toBe(x)
    expect(left.body!.velocity.x).toBeGreaterThan(0)
    expect(left.body!.velocity.x).toBe(-right.body!.velocity.x)
    expect(inactive.body!.velocity.x).toBe(0)
    const timer = timers.find((t) => t.delay === ROBILTON_BLACK_HOLE_DURATION_MS)!
    timer.callback()
    timer.callback()
    expect(s.events.listenerCount("update")).toBe(listeners)
    expect(sprites.every((p) => !p.active)).toBe(true)
})

it("changes trail density mid-flight, preserving the path, hits and marks at every quality", () => {
    const { s, r, target, sprites, overlaps, counters, enemy } = arena()
    const clock = new CombatClock()
    const quality = new GraphicsQualityController({ capabilities: { webgl: false }, bus: s.events, lights: { add: vi.fn(), remove: vi.fn() } })
    Object.assign(s, { graphicsQuality: quality, combatClock: clock, particleBursts: undefined })
    const far = enemy(900)
    r["addGravityOrb"](far)
    r.regenMana(1e6)
    Reflect.apply(counters.at(-1)!.onComplete!, null, [])
    const shot = overlaps.at(-1)!,
        zone = shot.projectile as unknown as Phaser.GameObjects.Zone
    const count = sprites.length,
        visible = []
    for (const preset of ["low", "normal", "high"] as const) {
        quality.setPreset(preset)
        for (let i = 0; i < 15; i++) {
            const x = zone.x,
                y = zone.y
            zone.x += 2
            zone.y += Math.sin(i)
            clock.advance(12)
            s.events.emit("postupdate")
            expect(sprites.some((p) => p.texture.key === robiltonVisuals.trail.textureKey && p.visible && p.x === x && p.y === y)).toBe(true)
        }
        visible.push(sprites.filter((p) => p.active && p.visible && p.texture.key === robiltonVisuals.trail.textureKey).length)
        expect(sprites.length).toBe(count)
        expect(r["gravityOrbs"].get(far)?.stacks).toBe(1)
    }
    expect(visible[0]).toBeLessThan(visible[1])
    expect(visible[1]).toBeLessThan(visible[2])
    shot.callback(zone, target)
    expect(target.health).toBeLessThan(target.maxHealth)
    s.events.emit("gamestate", "idle")
    quality.dispose()
})

it("cleans an expired arrow without damage or a mark and ignores the stale overlap", () => {
    const { r, s, target, timers, overlaps, sprites } = arena()
    r.landAttack()
    timers.at(-1)!.callback()
    const shot = overlaps.at(-1)!
    shot.callback(shot.projectile, target)
    expect([shot.destroyed, shot.projectile.active, sprites[0].active]).toEqual([true, false, false])
    expect(target.health).toBe(target.maxHealth)
    expect(r["gravityOrbs"].size).toBe(0)
    expect(s.events.listenerCount("postupdate")).toBe(0)
})

it("stops both pulls on direct round disposal while still fighting", () => {
    const { r, s, target, timers } = arena()
    const shot = Object.assign(Object.create(Projectile.prototype) as Projectile, {
        active: true, x: target.x, y: target.y, body: { velocity: { x: 0, y: 0 } },
    })
    Object.assign(s.children, { list: [shot] })
    const listeners = s.events.listenerCount("update")
    r["createBlackHole"](r.x, r.y)
    s.events.emit("update", 16, 16)
    const x = target.x, vx = shot.body!.velocity.x
    expect(vx).toBeLessThan(0)
    s.disposeRoundResources()
    expect(s.state).toBe("fighting")
    s.events.emit("update", 32, 16)
    expect([target.x, shot.body!.velocity.x]).toEqual([x, vx])
    expect(s.events.listenerCount("update")).toBe(listeners)
    expect(timers.at(-1)!.remove).toHaveBeenCalledOnce()
})

it.each(["shutdown", "idle", "death", "refresh", "dispose"])("interrupts charge without releasing on %s", (reason) => {
    const { s, r, overlaps, counters, sprites } = arena()
    r.regenMana(1e6)
    expect(r.casting).toBe(true)
    if (reason === "idle") s.events.emit("gamestate", "idle")
    else if (reason === "refresh") r.refreshStats()
    else if (reason === "death") r.emit("died")
    else if (reason === "dispose") {
        s.disposeRoundResources()
        expect(s.state).toBe("fighting")
    }
    else s.events.emit("shutdown")
    Reflect.apply(counters.at(-1)!.onComplete!, null, [])
    expect(overlaps).toHaveLength(0)
    expect([r.casting, r.attackLocked, r.moveLocked, r.manaLocked]).toEqual([false, false, false, false])
    expect(s.events.listenerCount("postupdate")).toBe(0)
    expect(sprites.every((p) => !p.active)).toBe(true)
})

it("orbits moving targets independently; shares animations without new random draws", () => {
    const { r, s, target, enemy, sprites } = arena(),
        other = enemy(300)
    const phase = vi.spyOn(Phaser.Math, "FloatBetween")
    for (const u of [target, target, other]) r["addGravityOrb"](u)
    s.events.emit("postupdate")
    const positions = sprites.map((p) => p.x)
    target.x += 20
    s.events.emit("postupdate")
    expect(sprites.map((p) => p.x)).toEqual(positions.map((x, i) => (i === 2 ? x : x + 20)))
    expect(phase).toHaveBeenCalledTimes(2)
    phase.mockRestore()
    target.emit("destroy")
    expect(sprites.map((p) => p.active)).toEqual([false, false, true])
    s.events.emit("gamestate", "idle")
    expect(s.events.listenerCount("postupdate")).toBe(0)
})

it.each(["wall", "timeout", "enemy"])("retargets at release and resolves only once: %s", (reason) => {
    const { r, target, s, enemy, counters, overlaps, timers, sprites } = arena(),
        replacement = enemy(50)
    let wall = () => {}
    Object.assign(s.physics.add, {
        collider: (_: unknown, __: unknown, callback: () => void) => {
            wall = callback
            return { destroy() {} }
        },
    })
    r.regenMana(1e6)
    target.active = false
    Reflect.apply(counters.at(-1)!.onComplete!, null, [])
    expect(r.target === replacement).toBe(true)
    const shot = overlaps.at(-1)!,
        resolve = vi.spyOn(r as unknown as { detonateNeutronStar(): void }, "detonateNeutronStar"),
        expire = timers.at(-1)!.callback
    sprites.forEach((p) => p.destroy())
    if (reason === "wall") wall()
    else if (reason === "timeout") expire()
    else shot.callback(shot.projectile, replacement)
    expect(resolve).toHaveBeenCalledTimes(1)
    wall()
    expire()
    expect(resolve).toHaveBeenCalledTimes(1)
    expect(shot.destroyed).toBe(true)
    s.events.emit("gamestate", "idle")
    expect(sprites.every((p) => !p.active)).toBe(true)
})
