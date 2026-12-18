import { applyCombatBounds } from "../../fx/CombatGeometry"
import { largeShardBounds, shardBounds } from "../../fx/IceCombatGeometry"
import { iceVisuals } from "../../fx/visual/EffectVisualRegistry"
import { Creature } from "../../creature/Creature"
import { Game } from "../../scenes/Game"
import { Projectile } from "./Projectile"

export class IceShard extends Projectile {
    /** Ice shatters on the arena walls instead of lodging in them. */
    override destroyOnWallHit = true

    constructor(scene: Game, x: number, y: number, owner: Creature, speed = 300) {
        super(scene, x, y, owner, iceVisuals.iceshard.textureKey, "cold", { flipX: false, autoPlayVisual: true })
        this.speed = speed
        applyCombatBounds(this, shardBounds)
        this.addLightEffect({ color: 0x66ddff, intensity: 10, radius: 45 })
    }

    enlarge() {
        this.setScale(this.scaleX * 5)
        applyCombatBounds(this, largeShardBounds)
    }

    override preUpdate(time: number, delta: number) {
        super.preUpdate(time, delta)
        const velocity = this.body?.velocity
        if (velocity && (velocity.x || velocity.y)) this.setRotation(Math.atan2(velocity.y, velocity.x))
    }

    override onHit(target: Creature) {
        if (!target) {
            this.destroy()
            return
        }

        super.onHit(target)
    }
}
