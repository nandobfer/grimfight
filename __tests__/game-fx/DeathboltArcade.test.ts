import { projectileScene, Zone } from "../support/projectileArcade"
import { EventEmitter } from "node:events"
import { expect, it, vi } from "vitest"
import { Deathbolt } from "../../src/game/objects/Projectile/Deathbolt"
import type { Creature } from "../../src/game/creature/Creature"
import atlas from "../../public/assets/particles/rig/deathbolt.json"
import { GraphicsQualityController } from "../../src/game/systems/Graphics/GraphicsQualityController"
import { EdnoSpectralShield } from "../../src/game/fx/EdnoSpectralShield"
import { EventBus } from "../../src/game/tools/EventBus"

function setup() {
    const { scene, world } = projectileScene("deathbolt", atlas, false)
    const events = new EventEmitter(),
        stop = vi.fn(),
        remove = vi.fn(),
        onAttackLand = vi.fn()
    const quality = new GraphicsQualityController({
        bus: new EventEmitter(),
        lights: { add: () => ({ setPosition: vi.fn() }), remove },
        capabilities: { webgl: true },
    })
    quality.setPreset("high")
    const delayedCall = vi.fn((_ms: number, _end: () => void) => ({ remove: vi.fn() }))
    Object.assign(scene, {
        events,
        time: { delayedCall },
        graphicsQuality: quality,
        tweens: { add: () => ({ stop }), remove: vi.fn() },
        onHitFx: vi.fn(),
    })
    const team = { minions: {} }
    const owner = { x: 200, y: 300, getEnemyTeam: () => team, onAttackLand } as unknown as Creature
    const tick = (i: number) => {
        world.update((i * 1000) / 60, 1000 / 60)
        world.postUpdate()
        events.emit("postupdate")
    }
    return { scene, world, team, owner, tick, onAttackLand, events, stop, remove, quality, delayedCall }
}

it.each([0, Math.PI / 2, Math.PI * 1.25])("keeps the measured center and diameter at %s across trims", (angle) => {
    const { scene, owner, world, quality, tick, events, stop, remove } = setup()
    const shot = new Deathbolt(scene, 200, 300, owner).fireAtAngle(angle)
    try {
        const seen = new Set()
        for (let i = 1; i <= 80; i++) {
            shot.preUpdate((i * 1000) / 60, 1000 / 60)
            tick(i)
            seen.add(shot.frame.name)
            expect(shot.body.width).toBe(2)
            expect(shot.body.center.x).toBeCloseTo(200 - 31 + (Math.cos(angle) * shot.speed * i) / 60, 6)
            expect(shot.body.center.y).toBeCloseTo(300 - 31 + (Math.sin(angle) * shot.speed * i) / 60, 6)
            expect(shot.x).toBeCloseTo(shot.body.center.x, 6)
            expect(shot.y).toBeCloseTo(shot.body.center.y, 6)
        }
        expect(seen.size).toBe(atlas.clips.play.count)
        quality.setPreset("low")
        expect(stop).toHaveBeenCalledOnce()
        expect(remove).toHaveBeenCalledOnce()
        expect(events.listenerCount("postupdate")).toBe(0)
        expect(shot.active).toBe(true)
        shot.onHitWall()
        expect(shot.active).toBe(false)
    } finally {
        shot.destroy()
        world.destroy()
        quality.dispose()
    }
})

it("lets Edno intercept before a unit is hit", () => {
    const { scene, owner, tick, world, quality, onAttackLand } = setup()
    const shot = new Deathbolt(scene, 200, 300, owner).fireAtAngle(0)
    Object.assign(scene, { projectiles: shot, perRoundFx: { add: vi.fn() } })
    Object.assign(scene.add, { zone: (x: number, y: number, w: number, h: number) => new Zone(scene, x, y, w, h) })
    Object.assign(scene.physics.add, { overlap: world.addOverlap.bind(world) })
    const shield = new EdnoSpectralShield({ x: 320, y: 269, facing: "left", scene, team: {}, depth: 1 } as unknown as Creature, 1, vi.fn())
    try {
        for (let i = 1; i <= 25; i++) tick(i)
        expect(shot.active).toBe(false)
        expect(onAttackLand).not.toHaveBeenCalled()
        expect(scene.onHitFx).toHaveBeenCalledOnce()
    } finally {
        shield.cleanup()
        shot.destroy()
        world.destroy()
        quality.dispose()
    }
})

it.each(["team", "minions", "wall", "timeout", "shutdown", "idle"])("ends once on %s even when animation stops", (kind) => {
    const { scene, world, team, owner, tick, quality, events, delayedCall, onAttackLand } = setup()
    const obstacle = new Zone(scene, 195, 269, 10, 10)
    world.enable(obstacle, 1)
    Object.assign(scene.physics.add, {
        overlap: (shot: Deathbolt, group: unknown, cb: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback) =>
            (kind === "team" && group === team) || (kind === "minions" && group === team.minions) ? world.addOverlap(shot, obstacle, cb) : undefined,
        collider: (shot: Deathbolt, _walls: unknown, cb: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback) =>
            kind === "wall" ? world.addCollider(shot, obstacle, cb) : undefined,
    })
    const shot = new Deathbolt(scene, 200, 300, owner).fire({ x: 400, y: 300 } as Creature)
    try {
        shot.anims.stop()
        if (kind === "timeout") delayedCall.mock.calls[0][1]()
        if (kind === "shutdown") events.emit("shutdown")
        if (kind === "idle") EventBus.emit("gamestate", "idle")
        for (let i = 1; i <= 10; i++) tick(i)
        expect(shot.active).toBe(false)
        if (kind === "team" || kind === "minions") expect(onAttackLand).toHaveBeenCalledExactlyOnceWith("dark", obstacle)
        else expect(onAttackLand).not.toHaveBeenCalled()
        expect(quality.lightBudget.inUse).toBe(0)
    } finally {
        shot.destroy()
        obstacle.destroy()
        world.destroy()
        quality.dispose()
    }
})
