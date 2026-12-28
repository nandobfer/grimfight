import type { Creature } from "../../creature/Creature"
import type { Game } from "../../scenes/Game"
import { configureSoulKnife } from "../../fx/SoulKnifeCombatGeometry"
import { soulKnifeVisual } from "../../fx/visual/EffectVisualRegistry"
import { Projectile } from "./Projectile"

export class SoulKnife extends Projectile {
    protected override launchSound() { return "psiThrow" as const }
    protected override contactSound() { return "psiCut" as const }
    constructor(scene: Game, x: number, y: number, owner: Creature) {
        super(scene, x, y, owner, soulKnifeVisual.textureKey, "dark", { autoPlayVisual: true, flipX: false })
        configureSoulKnife(this)
        this.addLightEffect({ color: 0xff33ff, intensity: 7, radius: 70 })
    }

    override preUpdate(time: number, delta: number) {
        super.preUpdate(time, delta)
        const velocity = this.body?.velocity
        if (velocity && (velocity.x || velocity.y)) this.setRotation(Math.atan2(velocity.y, velocity.x))
    }

    protected override stickInWall() {
        this.anims.stop()
        this.setFrame(soulKnifeVisual.firstFrame)
        super.stickInWall()
    }
}
