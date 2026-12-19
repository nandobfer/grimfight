import { expect, it, vi } from "vitest"
import { rockArena, rockEngine } from "../support/rokmoraArena"
import { Game } from "../../src/game/scenes/Game"
import { HolyHit } from "../../src/game/fx/HolyHit"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import {
    ROKMORA_ARCHER_STAR_DELAY_MS as delay,
    ROKMORA_CONSTELLATION_DURATION_MS as duration,
} from "../../src/game/creature/classes/RokmoraConstellations"

it.each([0.5, 1.5])("keeps the locked target across transition at %f launch delays", (factor) => {
    const { scene, rock, target, addEnemy, frame, partsOf, events } = rockArena()
    const { World, Factory, Zone } = rockEngine()
    Object.assign(scene, { sys: { scale: { width: 768, height: 768 }, queueDepthSort() {} }, walls: [] })
    const world = new World(scene, {})
    Object.assign(scene.physics, { world, add: new Factory(world) })
    let zone!: Phaser.GameObjects.Zone
    scene.add.zone = (x, y, w, h) => (zone = new Zone(scene, x, y, w, h))
    const other = addEnemy(new Skeleton(scene, "skeleton"), 100, 0)
    other.update = () => {}
    frame(duration - factor * delay)
    rock.landAttack()
    rock.target = other
    frame(delay)
    const [sprite] = partsOf("star-flight")
    const body = zone.body as Phaser.Physics.Arcade.Body
    expect(body.isCircle).toBe(true)
    expect(body.radius).toBe(zone.width / 2)
    expect(zone.width).toBe(18)
    const v = body.velocity
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(500)
    expect(sprite.rotation).toBeCloseTo(Math.atan2(v.y, v.x))
    other.setPosition((zone.x + target.x) / 2, (zone.y + target.y) / 2)
    for (const enemy of [target, other]) {
        Object.assign(enemy, {
            body: null,
            hasTransformComponent: true,
            parentContainer: null,
            frame: null,
            displayWidth: enemy.width,
            displayHeight: enemy.height,
            angle: 0,
            isParent: false,
            isBody: false,
        })
        world.enable(enemy)
        enemy.body!.setSize(32, 32)
    }
    const initial = target.health,
        adjacent = other.health
    expect(scene.state).toBe("fighting")
    const contact = vi.spyOn(scene, "onHitFx").mockImplementation(Game.prototype.onHitFx.bind(scene))
    const hurt = vi.spyOn(target, "takeDamage"),
        onHit = vi.spyOn(rock, "onHit")
    let crossed = false
    const dt = 1000 / 60
    for (let i = 1; i <= 60; i++) {
        world.update(i * dt, dt)
        world.postUpdate()
        events.emit("postupdate")
        frame(dt)
        if (!zone.active) continue
        if (sprite.active) {
            expect(sprite.x).toBeCloseTo(body.center.x)
            expect(sprite.y).toBeCloseTo(body.center.y)
        }
        if (!crossed && world.overlap(zone, other)) {
            crossed = true
            expect(target.health).toBe(initial)
            expect(sprite.active).toBe(true)
            if (factor < 1) sprite.destroy()
        }
    }
    expect(crossed).toBe(true)
    expect(target.health).toBeLessThan(initial)
    expect(other.health).toBe(adjacent)
    expect(contact).toHaveBeenCalledExactlyOnceWith("holy", target.x, target.y, target)
    expect(contact.mock.results[0].value).toBeInstanceOf(HolyHit)
    expect(hurt).toHaveBeenCalledTimes(1)
    expect(onHit).toHaveBeenCalledExactlyOnceWith(target)
    expect(sprite.active).toBe(false)
    expect(zone.active).toBe(false)
    world.shutdown()
})
