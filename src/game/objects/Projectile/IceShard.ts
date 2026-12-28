import { applyCombatBounds } from "../../fx/CombatGeometry"
import { largeShardBounds, shardBounds } from "../../fx/IceCombatGeometry"
import { iceVisuals } from "../../fx/visual/EffectVisualRegistry"
import { Creature } from "../../creature/Creature"
import { Game } from "../../scenes/Game"
import { Projectile } from "./Projectile"

export class IceShard extends Projectile {
    protected override contactCue = "shatter" as const
    protected override launchCue = "iceCast" as const
    lance=false
    protected override launchSound(){
        if(this.owner.name==="reno") return this.lance?"renoLance" as const:"renoShot" as const
        return this.owner.name==="jadis"?"jadisShard" as const:undefined
    }
    protected override contactSound(){
        return this.lance?"pierceIce" as const:super.contactSound()
    }
    consumed=false
    /** Ice shatters on the arena walls instead of lodging in them. */
    override destroyOnWallHit = true

    constructor(scene: Game, x: number, y: number, owner: Creature, speed = 300, visual = iceVisuals.iceshard) {
        super(scene, x, y, owner, visual.textureKey, "cold", { flipX: false, autoPlayVisual: true })
        this.speed = speed
        applyCombatBounds(this, shardBounds)
        this.addLightEffect({ color: 0x66ddff, intensity: 10, radius: 45 })
    }

    enlarge() {
        // Move the pivot toward the tip so the extra length trails the collision front.
        const tip = 15 // logical pixels from the atlas anchor, before enlargement
        const magnification = 2
        const shift = tip - largeShardBounds.width / (2 * magnification)
        this.setOrigin(this.originX + shift / this.displayWidth, this.originY)
        this.setScale(this.scaleX * magnification)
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
