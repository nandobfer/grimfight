import { projectileScene, Zone } from "../support/projectileArcade"
import { expect, it, vi } from "vitest"
import { EventEmitter } from "node:events"
import water from "../../public/assets/particles/rig/rodolfo-water-orb.json"
import large from "../../public/assets/particles/rig/rodolfo-water-orb-large.json"
import drill from "../../public/assets/particles/rig/rodolfo-earth-drill.json"
import { WaterOrb } from "../../src/game/objects/Projectile/WaterOrb"
import { EarthDrill } from "../../src/game/objects/Projectile/EarthDrill"
import type { Creature } from "../../src/game/creature/Creature"

it.each([
    [water, -7, -7, 8.4, 8.4],
    [large, -15, -15, 18, 18],
    [drill, -6.8, -10, 52, 20],
] as const)("preserves $meta.id Arcade bounds through a turn", (atlas, left, top, w, h) => {
    const { scene, world } = projectileScene("fx-" + atlas.meta.id, atlas)
    Object.assign(scene, { events: new EventEmitter(), perRoundFx: { add: vi.fn() }, time: { delayedCall: () => ({ remove: vi.fn() }) } })
    const owner = { getEnemyTeam: () => ({}), once: vi.fn(), off: vi.fn() } as unknown as Creature
    const shot =
        atlas === drill
            ? new EarthDrill(scene, 100, 200, owner, 10, "test")
            : new WaterOrb(scene, 100, 200, owner, atlas === large ? { scale: 1.5, damage: 10 } : {})
    const target = new Zone(scene, 0, 0, 1, 1)
    world.enable(target)
    shot.fireAtAngle(0, 100, 200)
    const frames = new Set<string>(),
        dt = 1000 / 60
    try {
        for (let i = 1; i < Math.ceil(atlas.clips.play.duration / dt) + 3; i++) {
            if (i === 4) shot.setVelocity(0, -shot.speed)
            shot.preUpdate(i * dt, dt)
            world.update(i * dt, dt)
            world.postUpdate()
            scene.events.emit("postupdate")
            frames.add(shot.frame.name)
            expect(shot.rotation).toBeCloseTo(i < 4 ? 0 : -Math.PI / 2)
            const b = shot.body
            expect(b.width).toBeCloseTo(w)
            expect(b.height).toBeCloseTo(h)
            expect(b.x - shot.x).toBeCloseTo(left)
            expect(b.y - shot.y).toBeCloseTo(top)
            expect(b.isCircle).toBe(atlas !== drill)
            if (atlas !== drill) {
                const dx = (atlas.meta.anchor.x * shot.width - shot.displayOriginX) * shot.scaleX
                const dy = (atlas.meta.anchor.y * shot.height - shot.displayOriginY) * shot.scaleY
                const c = Math.cos(shot.rotation),
                    s = Math.sin(shot.rotation)
                expect(shot.x + c * dx - s * dy).toBeCloseTo(b.center.x)
                expect(shot.y + s * dx + c * dy).toBeCloseTo(b.center.y)
            }
            for (const gap of [-0.01, 0.01]) {
                target.body!.reset(b.center.x + Math.floor(w / 2) + 0.5 + gap, b.center.y)
                expect(world.overlap(shot, target)).toBe(gap < 0)
            }
        }
        expect(frames).toEqual(new Set(atlas.animations.play))
    } finally {
        shot.destroy()
        target.destroy()
        world.destroy()
    }
})
