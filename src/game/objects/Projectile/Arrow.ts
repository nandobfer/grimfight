import type { Creature } from "../../creature/Creature"
import type { Game } from "../../scenes/Game"
import { configureArrow, type ArrowVariant } from "../../fx/ArrowCombatGeometry"
import { arrowVisual } from "../../fx/visual/EffectVisualRegistry"
import { Projectile } from "./Projectile"

export class Arrow extends Projectile {
    constructor(scene: Game, x: number, y: number, owner: Creature, variant: ArrowVariant = "basic") {
        super(scene, x, y, owner, arrowVisual.textureKey, "normal", { autoPlayVisual: true, flipX: false })
        configureArrow(this, variant)
        this.resetPipeline()
    }

    override preUpdate(time: number, delta: number) {
        super.preUpdate(time, delta)
        const velocity = this.body?.velocity
        if (velocity && (velocity.x || velocity.y)) this.setRotation(Math.atan2(velocity.y, velocity.x))
    }

    protected override stickInWall() {
        this.anims.stop()
        this.setFrame(arrowVisual.firstFrame)
        super.stickInWall()
    }
}
