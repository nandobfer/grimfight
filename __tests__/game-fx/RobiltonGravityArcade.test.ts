import { createRequire } from "node:module"
import { it, expect } from "vitest"
import { projectileScene, Zone } from "../support/projectileArcade"
import Phaser from "phaser"
import atlas from "../../public/assets/particles/rig/robilton-gravity-arrow.json"
import { RobiltonGravityArrowFx } from "../../src/game/fx/RobiltonGravityArrowFx"
import { robiltonVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"

it("keeps the trimmed arrow registered to the physical centre after the first Arcade step and shares the live animation", () => {
    const load = createRequire(import.meta.url)
    const Emitter = load("phaser/src/events/EventEmitter.js") as typeof Phaser.Events.EventEmitter
    const events = new Emitter(),
        key = robiltonVisuals.arrow.textureKey
    const { scene, world } = projectileScene(key, atlas)
    const sprites: Phaser.Physics.Arcade.Sprite[] = []
    Object.assign(scene, {
        events,
        perRoundFx: { add() {} },
        add: {
            sprite: (x: number, y: number, key: string, frame: string) => {
                const sprite = new Phaser.Physics.Arcade.Sprite(scene, x, y, key, frame)
                sprites.push(sprite)
                return sprite
            },
        },
    })
    const zone = new Zone(scene, 300, 280, 12, 12)
    world.enable(zone)
    const body = zone.body as Phaser.Physics.Arcade.Body
    body.setCircle(6)
    body.setVelocity(120, 80)
    const angle = Math.atan2(80, 120)
    new RobiltonGravityArrowFx(scene, zone, angle, 2)
    new RobiltonGravityArrowFx(scene, zone, angle, 2)
    world.update(0, 1000 / 60)
    world.postUpdate()
    events.emit("postupdate")
    expect(zone.x).toBeGreaterThan(300)
    const [a, b] = sprites
    expect([a.x, a.y]).toEqual([body.center.x, body.center.y])
    expect(a.rotation).toBeCloseTo(angle, 12)
    expect(a.originX).toBe(atlas.meta.anchor.x)
    expect(a.anims.currentAnim === b.anims.currentAnim).toBe(true)
    const duration = a.anims.currentAnim!.duration
    expect(duration).toBeCloseTo((1000 * atlas.animations.play.length) / atlas.clips.play.fps)
    a.preUpdate(0, 1000 / atlas.clips.play.fps + 0.01)
    expect(a.frame.name).toBe(atlas.animations.play[1])
    events.emit("gamestate", "idle")
    expect(events.listenerCount("postupdate")).toBe(0)
})
