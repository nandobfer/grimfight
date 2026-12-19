import { projectileScene, Zone } from "../support/projectileArcade"
import { expect, it, vi } from "vitest"
import Phaser from "phaser"
import { HolyShield } from "../../src/game/objects/Projectile/HolyShield"
import atlas from "../../public/assets/particles/rig/holybolt.json"
import type { Creature } from "../../src/game/creature/Creature"
import { Holybolt } from "../../src/game/objects/Projectile/Holybolt"
import { HolyHit } from "../../src/game/fx/HolyHit"
import { EdnoSpectralShield } from "../../src/game/fx/EdnoSpectralShield"
import { EventEmitter } from "node:events"
import hitAtlas from "../../public/assets/particles/rig/holy-hit.json"

it.each(["wall", "interception"])("anchors %s at the current Arcade step before postUpdate", (surface) => {
    const { scene, world } = projectileScene("holybolt", atlas, false)
    const fx = projectileScene("fx-holyhit", hitAtlas, false)
    const hits: HolyHit[] = []
    const group = { add() {}, remove() {} }
    Object.assign(fx.scene, { grid: { worldToCell() {} }, perRoundFx: group })
    Object.assign(scene, {
        events: new EventEmitter(), perRoundFx: group,
        onHitFx: (type: string, x: number, y: number) => {
            if (type === "holy") hits.push(new HolyHit(fx.scene, x, y))
        },
    })
    const owner = { team: {}, getEnemyTeam: () => ({}) } as unknown as Creature
    const bolt = new Holybolt(scene, 100, 200, owner).fire({ x: 220, y: 320 } as Creature, 100, 200)
    const wall = new Zone(scene, 120, 220, 6, 6)
    let barrier: EdnoSpectralShield | undefined
    if (surface === "wall") {
        world.enable(wall, 1)
        world.addCollider(bolt, wall, () => bolt.onHitWall())
    } else {
        Object.assign(scene, { projectiles: bolt, time: { now: 0 } })
        Object.assign(scene.add, {
            graphics: () => new Proxy({}, { get: () => () => {} }),
            zone: (x: number, y: number, w: number, h: number) => new Zone(scene, x, y, w, h),
        })
        Object.assign(scene.physics.add, {
            existing: (zone: Phaser.GameObjects.Zone) => world.enable(zone, 1),
            overlap: world.addOverlap.bind(world),
        })
        barrier = new EdnoSpectralShield({ scene, team: {}, facing: "left", x: 160, y: 220, depth: 1 } as unknown as Creature, 1, () => {})
    }
    const body = bolt.body
    try {
        for (let i = 1; bolt.active && i <= 24; i++) {
            const previous = [bolt.x, bolt.y]
            world.update(i * 1000 / 60, 1000 / 60)
            if (!bolt.active) {
                expect(hits).toHaveLength(1)
                expect([hits[0].x, hits[0].y]).not.toEqual(previous)
                expect(hits[0].x).toBeCloseTo(body.center.x, 6)
                expect(hits[0].y).toBeCloseTo(body.center.y, 6)
            }
            world.postUpdate()
        }
        expect(bolt.active).toBe(false)
    } finally {
        barrier?.cleanup()
        for (const hit of hits) hit.destroy()
        bolt.destroy()
        wall.destroy()
        world.destroy()
        fx.world.destroy()
    }
})

it("anchors Edno's interception to the incoming HolyShield when it bounces during the same Arcade step", () => {
    const { scene, world } = projectileScene("holy_shield", { ...atlas, frames: {}, meta: { size: { w: 1024, h: 128 } } }, false)
    const texture = scene.textures.get("holy_shield")
    for (let i = 0; i < 8; i++) texture.add(i, 0, i * 128, 0, 128, 128)
    const victim = Object.assign(new Zone(scene, 130, 208, 22, 30), { takeDamage: vi.fn() })
    world.enable(victim, 1)
    const next = { x: 130, y: 300, takeDamage: vi.fn() }
    const team = { getChildren: () => [victim, next] }
    const owner = { team: {}, getEnemyTeam: () => team, calculateDamage: () => ({ value: 1, crit: false }) } as unknown as Creature
    const contact = vi.fn()
    Object.assign(scene, { events: new EventEmitter(), perRoundFx: { add() {}, remove() {} }, onHitFx: contact })
    Object.assign(scene.physics.add, {
        overlap: (shot: HolyShield, group: unknown, callback: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback) =>
            group === team ? world.addOverlap(shot, victim, callback) : undefined,
    })
    const shield = new HolyShield(scene, 100, 200, owner).fireAtAngle(0, 100, 200)
    Object.assign(scene, { projectiles: shield, time: { now: 0 } })
    Object.assign(scene.add, {
        graphics: () => new Proxy({}, { get: () => () => {} }),
        zone: (x: number, y: number, w: number, h: number) => new Zone(scene, x, y, w, h),
    })
    Object.assign(scene.physics.add, {
        existing: (zone: Phaser.GameObjects.Zone) => world.enable(zone, 1),
        overlap: world.addOverlap.bind(world),
    })
    const barrier = new EdnoSpectralShield({ scene, team: {}, facing: "left", x: 160, y: 220, depth: 1 } as unknown as Creature, 1, () => {})
    const body = shield.body
    vi.stubGlobal("Phaser", Phaser)
    try {
        for (let i = 1; i <= 10; i++) {
            const { x, y } = shield
            world.update(i * 1000 / 60, 1000 / 60)
            if (victim.takeDamage.mock.calls.length) {
                expect(shield.startX).toBe(victim.x)
                expect(shield.startY).toBe(victim.y)
                expect(shield.active).toBe(false)
                expect(contact).toHaveBeenCalledExactlyOnceWith(
                    "holy",
                    x + (body.position.x - body.prevFrame.x),
                    y + (body.position.y - body.prevFrame.y),
                )
                break
            }
            world.postUpdate()
        }
        expect(victim.takeDamage).toHaveBeenCalledOnce()
        expect(next.takeDamage).not.toHaveBeenCalled()
    } finally {
        vi.unstubAllGlobals()
        barrier.cleanup()
        shield.destroy()
        victim.destroy()
        world.destroy()
    }
})

it.each([
    [200, 200, 170, 178, false, false], // old offset crossed the neighbor
    [200, 200, 170, 207, false, false],
    [200, 200, 170, 193, false, false],
    [200, 200, 200, 200, false, false],
    [200, 200, 200, 200, true, false],
    [200, 300, 150, 250, false, false],
    [200, 200, 150, 200, false, true],
    [200, 200, 150, 200, true, true],
] as const)("hits only (%i,%i) past (%i,%i), target first=%s, split groups=%s", (x, y, nx, ny, first, split) => {
    const { scene, world } = projectileScene("holybolt", atlas, false)
    const target = new Zone(scene, x, y, 20, 20)
    const neighbor = new Zone(scene, nx, ny, 20, 20)
    world.enable([target, neighbor], 1)
    const order = first ? [target, neighbor] : [neighbor, target]
    const team = Object.assign(split ? order.slice(0, 1) : order, { minions: split ? order.slice(1) : [] })
    const onAttackLand = vi.fn()
    const owner = { getEnemyTeam: () => team, onAttackLand } as unknown as Creature
    Object.assign(scene.physics.add, { overlap: world.addOverlap.bind(world) })
    const bolt = new Holybolt(scene, 100, 200, owner).fire(target as unknown as Creature, 100, 200)
    try {
        for (let i = 1; bolt.active && i <= 30; i++) {
            world.update(i * 1000 / 60, 1000 / 60)
            world.postUpdate()
        }
        expect(onAttackLand).toHaveBeenCalledOnce()
        expect(onAttackLand.mock.calls[0][1] === target).toBe(true)
        expect(bolt.active).toBe(false)
    } finally {
        bolt.destroy()
        target.destroy()
        neighbor.destroy()
        world.destroy()
    }
})

it.each([0, 1, 2, 3, 4, 5, 6, 7])("centers contact through the full loop at %i eighth turns", (n) => {
    const { scene, world } = projectileScene("holybolt", atlas, n !== 0)
    const angle = (n * Math.PI) / 4
    const owner = { getEnemyTeam: () => ({}) } as unknown as Creature
    const bolt = new Holybolt(scene, 100, 200, owner).fireAtAngle(angle, 100, 200)
    const target = new Zone(scene, 0, 0, 1, 1)
    world.enable(target)
    const frames = new Set<string>()
    const delta = 1000 / 60
    try {
        expect(bolt.anims.currentAnim).toMatchObject({ yoyo: true, repeat: -1, frameRate: 15 })
        for (let i = 1; i <= Math.ceil((2 * atlas.clips.play.duration) / delta); i++) {
            bolt.preUpdate(i * delta, delta)
            world.update(i * delta, delta)
            world.postUpdate()
            frames.add(bolt.frame.name)
            const x = 100 + ((400 * i) / 60) * Math.cos(angle)
            const y = 200 + ((400 * i) / 60) * Math.sin(angle)
            expect([bolt.displayWidth, bolt.displayHeight]).toEqual([40, 20])
            expect(bolt.body.center.x).toBeCloseTo(bolt.x, 6)
            expect(bolt.body.center.y).toBeCloseTo(bolt.y, 6)
            expect(bolt.body.center.x).toBeCloseTo(x, 6)
            expect(bolt.body.center.y).toBeCloseTo(y, 6)
            expect(bolt.body).toMatchObject({ isCircle: true, width: 1.4, height: 1.4, halfWidth: 0 })
            expect(Math.cos(bolt.rotation - angle)).toBeCloseTo(1)
            for (const d of [-0.51, -0.49, 0.49, 0.51])
                for (const [dx, dy] of [
                    [d, 0],
                    [0, d],
                ]) {
                    target.body!.reset(x + dx, y + dy)
                    expect(world.overlap(bolt, target)).toBe(Math.abs(d) < 0.5)
                }
        }
        expect(frames).toEqual(new Set(atlas.animations.play))
    } finally {
        bolt.destroy()
        target.destroy()
        world.destroy()
    }
})

it.each([1, 4])("keeps first contact at density %i with a different origin and slower clip", (resolution) => {
    const variant = structuredClone(atlas)
    variant.meta.resolution = resolution
    variant.meta.anchor = { x: 0.35, y: 0.8 }
    variant.clips.play.fps /= 2
    const { scene, world } = projectileScene("holybolt", variant)
    const owner = { getEnemyTeam: () => ({}) } as unknown as Creature
    const bolt = new Holybolt(scene, 100, 200, owner).fireAtAngle(0, 100, 200)
    expect(bolt.scaleX).toBe(0.5 / resolution)
    const target = new Zone(scene, 200, 200, 1, 1)
    world.enable(target)
    const delta = 1000 / 60
    try {
        for (let i = 1; i <= 15; i++) {
            bolt.preUpdate(i * delta, delta)
            world.update(i * delta, delta)
            world.postUpdate()
            expect(world.overlap(bolt, target)).toBe(i === 15)
        }
    } finally {
        bolt.destroy()
        target.destroy()
        world.destroy()
    }
})
