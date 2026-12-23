import { createRequire } from "node:module"
import { vi } from "vitest"
import type { Game } from "../../src/game/scenes/Game"
import type { Creature } from "../../src/game/creature/Creature"
import type { Projectile } from "../../src/game/objects/Projectile/Projectile"
import { permissive } from "./phaserRuntimeStub"

type Sprite = Phaser.Physics.Arcade.Sprite
const FRAME_MS = 1000 / 60

// Phaser's worker path loads the engine module without DOM device probes.
function loadWorld() {
    const load = createRequire(import.meta.url)
    vi.stubGlobal("importScripts", () => {})
    try {
        return load("phaser/src/physics/arcade/World") as typeof Phaser.Physics.Arcade.World
    } finally {
        vi.unstubAllGlobals()
    }
}

/**
 * Runs the projectiles of a runtime-stub scene on Phaser's real Arcade world: real bodies,
 * velocities and registered overlaps. Only the sprites (texture and rendering) stay stubbed.
 */
export function installArcadeFlight(scene: Game, enemy: Creature) {
    const World = loadWorld()
    const world = new World({ sys: { scale: { width: 1200, height: 1200 } } } as unknown as Phaser.Scene, {})
    const enable = (sprite: Sprite) => {
        const { width, height } = sprite
        // What the world and Body read from a real sprite and the stub does not track.
        Object.assign(sprite, {
            body: null,
            hasTransformComponent: true,
            parentContainer: null,
            isParent: false,
            isBody: false,
            isTilemap: false,
            angle: 0,
            displayWidth: width * sprite.scaleX,
            displayHeight: height * sprite.scaleY,
            frame: { realWidth: width, realHeight: height },
        })
        world.enable(sprite)
        const body = sprite.body as Phaser.Physics.Arcade.Body
        sprite.setCircle = (radius, x, y) => {
            body.setCircle(radius, x, y)
            return sprite
        }
        sprite.once("destroy", () => body.destroy())
        return body
    }
    const { sourceWidth, sourceHeight, offset } = enemy.body
    enable(enemy).setSize(sourceWidth, sourceHeight, false).setOffset(offset.x, offset.y)

    const members = (group: unknown) => {
        const children: unknown = (group as Phaser.GameObjects.Group | undefined)?.getChildren?.()
        return Array.isArray(children) ? (children as Sprite[]) : []
    }
    Object.assign(scene, {
        physics: permissive({
            world,
            add: permissive({
                existing: (sprite: Sprite) => void enable(sprite),
                overlap: (sprite: Sprite, group: unknown, hit: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback) =>
                    world.addOverlap(sprite, members(group), hit),
            }),
            velocityFromRotation: (angle: number, speed: number, velocity: Phaser.Math.Vector2) => velocity.setToPolar(angle, speed),
        }),
    })

    /** Steps the world until the projectile is spent, or until it has flown well past the enemy. */
    return (projectile: Projectile) => {
        const reach = 2 * Math.hypot(enemy.x - projectile.x, enemy.y - projectile.y)
        const frames = Math.ceil(reach / ((projectile.speed * FRAME_MS) / 1000))
        let flown = 0
        while (projectile.active && flown < frames) {
            world.update(++flown * FRAME_MS, FRAME_MS)
            world.postUpdate()
        }
        return flown
    }
}
