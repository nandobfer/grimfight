import { projectileScene, Zone } from "../support/projectileArcade"
import { expect, it } from "vitest"
import atlas from "../../public/assets/particles/rig/holybolt.json"
import type { Creature } from "../../src/game/creature/Creature"
import { Holybolt } from "../../src/game/objects/Projectile/Holybolt"

it.each([0, 1, 2, 3, 4, 5, 6, 7])("preserves legacy tangencies and velocity at %i eighth turns", (n) => {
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
            const x = 100 + ((400 * i) / 60) * Math.cos(angle) - 22.4
            const y = 200 + ((400 * i) / 60) * Math.sin(angle) - 22.4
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
    const target = new Zone(scene, 100 + 100 - 22.4, 200 - 22.4, 1, 1)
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
