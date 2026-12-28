import type { Creature } from "../../creature/Creature"
import type { Game } from "../../scenes/Game"
import { configureHolybolt } from "../../fx/HolyCombatGeometry"
import { holyVisuals } from "../../fx/visual/EffectVisualRegistry"
import { Projectile } from "./Projectile"

export class Holybolt extends Projectile {
    override speed = 400
    override destroyOnWallHit = true
    // Arcade commits the sprite displacement in its earlier postupdate listener.
    protected override readonly lightUpdateEvent = "postupdate"
    intendedTarget?: Creature

    constructor(scene: Game, x: number, y: number, owner: Creature) {
        super(scene, x, y, owner, holyVisuals.bolt.textureKey, "holy", {
            autoPlayVisual: true, flipX: false, animation: { yoyo: true },
        })
        configureHolybolt(this)
        if(owner.name==="melo")this.heroShot={launch:"holyFlight",contact:"holyTouch"}
        this.addLightEffect({
            color: 0xfff176,
            radius: 90,
            intensity: 1.7,
            minRadius: 70,
            maxRadius: 100,
            minIntensity: 1.4,
            maxIntensity: 2,
            duration: 300,
        })
    }

    override fire(target: Creature, startX?: number, startY?: number): this {
        // Projectile.fire delegates to fireAtAngle, so bind only after launch.
        super.fire(target, startX, startY)
        if (this.active) this.intendedTarget = target
        return this
    }

    override fireAtAngle(angle: number, startX?: number, startY?: number, victim?:Creature): this {
        this.intendedTarget = undefined
        return super.fireAtAngle(angle, startX, startY, victim)
    }

    protected override canHit(enemy: Creature): boolean {
        return super.canHit(enemy) && (!this.intendedTarget || enemy === this.intendedTarget)
    }

    override preUpdate(time: number, delta: number) {
        super.preUpdate(time, delta)
        const velocity = this.body?.velocity
        if (velocity && (velocity.x || velocity.y)) this.setRotation(Math.atan2(velocity.y, velocity.x))
    }
}
