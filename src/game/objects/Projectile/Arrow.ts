import type { Creature } from "../../creature/Creature"
import type { Game } from "../../scenes/Game"
import { configureArrow, type ArrowVariant } from "../../fx/ArrowCombatGeometry"
import { arrowVisual } from "../../fx/visual/EffectVisualRegistry"
import { Projectile } from "./Projectile"

export class Arrow extends Projectile {
    protected override contactCue = "arrowHit" as const
    protected override launchCue = "arrow" as const
    protected override get specialLaunch() {
        return this.shot==="piercing" && this.owner.name==="skeleton_archer" ? "piercingShot" as const : undefined
    }
    protected override get individualShot() { return this.shot !== "volley" }
    protected override get techniqueShot(){return this.shot==="silver"?"silver" as const:undefined}
    shot:'basic'|'piercing'|'silver'|'volley'='basic'
    constructor(scene: Game, x: number, y: number, owner: Creature, variant: ArrowVariant = "basic", private readonly visual = arrowVisual) {
        super(scene, x, y, owner, visual.textureKey, "normal", { autoPlayVisual: true, flipX: false })
        configureArrow(this, variant)
        if(variant==="piercing") this.shot="piercing"
    }

    override preUpdate(time: number, delta: number) {
        super.preUpdate(time, delta)
        if (this.active && this.light) this.light.setPosition(this.x, this.y)
        const velocity = this.body?.velocity
        if (velocity && (velocity.x || velocity.y)) this.setRotation(Math.atan2(velocity.y, velocity.x))
    }

    protected override stickInWall() {
        this.anims.stop()
        this.setFrame(this.visual.firstFrame)
        super.stickInWall()
    }
}
