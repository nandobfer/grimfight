import type { Creature } from "../../../creature/Creature"
import { contactFraction } from "../AdventureFlight"
import type { Point } from "../AdventureTypes"

/** Resolve a Zone at physics frequency, before Arcade writes the sprite position. */
export function sweepZone(
    owner: Creature,
    body: Phaser.Physics.Arcade.Body,
    target: Creature | undefined,
    hit: (t: Creature) => void,
    wall: (p: Point) => void,
) {
    const control = owner.control!
    const world = owner.scene.physics.world
    const step = () => {
        let first = Infinity,
            victim: Creature | undefined
        for (const t of target ? [target] : owner.getEnemyTeam().getChildren(true, true)) {
            if (!t.active || !t.canBeTargeted || !t.body) continue
            const f = contactFraction(body, t.body)
            if (f < first) {
                first = f
                victim = t
            }
        }
        const obstacle = control.wallContact(body, victim?.body)
        if (obstacle) wall({ x: obstacle.position.x + body.halfWidth, y: obstacle.position.y + body.halfHeight })
        else if (victim) hit(victim)
    }
    world.on("worldstep", step)
    const dispose = () => {
        world.off("worldstep", step)
        body.gameObject?.off("destroy", dispose)
    }
    body.gameObject.once("destroy", dispose)
    return { destroy: dispose }
}
