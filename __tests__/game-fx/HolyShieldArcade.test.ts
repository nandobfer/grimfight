import { projectileScene } from "../support/projectileArcade"
import { expect, it } from "vitest"
import { EventEmitter } from "node:events"
import { HolyShield } from "../../src/game/objects/Projectile/HolyShield"
import type { Creature } from "../../src/game/creature/Creature"
import atlas from "../../public/assets/particles/rig/holy-shield.json"

it.each([atlas.meta.resolution, 1, 4])("preserves the measured legacy rectangle and follows Arcade at density %i", (resolution) => {
    const variant = structuredClone(atlas)
    variant.meta.resolution = resolution
    const { scene, world } = projectileScene("holy_shield", variant)
    const events = new EventEmitter()
    Object.assign(scene, {
        events,
        lights: {
            addLight: () => ({
                setPosition(x: number, y: number) {
                    Object.assign(this, { x, y })
                },
            }),
            removeLight() {},
        },
        tweens: { add: () => ({ stop() {} }), remove() {} },
    })
    const shot = new HolyShield(scene, 100, 200, { getEnemyTeam: () => ({}) } as unknown as Creature).fireAtAngle(0, 100, 200)
    const frames = new Set<string>()
    try {
        expect(shot.anims.currentAnim).toMatchObject({ yoyo: false, repeat: -1 })
        for (let i = 1; i <= 70; i++) {
            if (i === 18) shot.body.velocity.set(0, shot.speed)
            if (i === 33) shot.fireAtAngle(Math.PI, shot.x, shot.y)
            if (i === 65) shot.anims.stop()
            shot.preUpdate((i * 1000) / 60, 1000 / 60)
            world.update((i * 1000) / 60, 1000 / 60)
            events.emit("update")
            world.postUpdate()
            events.emit("postupdate")
            expect(shot.light).toMatchObject({ x: shot.x, y: shot.y })
            expect(shot.body).toMatchObject({ width: 5.44, height: 5.44, halfWidth: 2, halfHeight: 2, isCircle: false })
            expect(shot.body.x).toBeCloseTo(shot.x - 2.72, 7)
            expect(shot.body.y).toBeCloseTo(shot.y - 2.72, 7)
            expect(Math.cos(shot.rotation - shot.body.velocity.angle())).toBeCloseTo(1)
            expect(shot.active).toBe(true)
            frames.add(shot.frame.name)
        }
        expect(frames).toEqual(new Set(atlas.animations.play))
    } finally {
        shot.destroy()
        world.destroy()
    }
    expect(events.listenerCount("postupdate")).toBe(0)
})
