import {fireballLight} from "../../fx/FireLights"
import type { Creature } from "../../creature/Creature"
import type { Game } from "../../scenes/Game"
import { applyFireBounds, fireballBounds } from "../../fx/FireCombatGeometry"
import { fireVisuals } from "../../fx/visual/EffectVisualRegistry"
import { Projectile } from "./Projectile"

export class Fireball extends Projectile {
    asOrb() {
        this.contactCue = "orbHit"
        return this
    }
    protected override launchCue = "fireball" as const
    infernalVolley = false
    protected override get specialLaunch() {
        return this.infernalVolley ? "hellVolley" as const : undefined
    }
    override speed = 400
    override destroyOnWallHit = true
    constructor(scene: Game, x: number, y: number, owner: Creature, visualScale = 1) {
        super(scene, x, y, owner, fireVisuals.fireball.textureKey, "fire", { flipX: false, autoPlayVisual: true })
        this.setScale(this.scaleX * visualScale, this.scaleY * visualScale)
        applyFireBounds(this, fireballBounds)
        this.addLightEffect(fireballLight)
    }
    override preUpdate(time: number, delta: number) {
        super.preUpdate(time, delta)
        const v = this.body?.velocity
        if (v && (v.x || v.y)) this.setRotation(Math.atan2(v.y, v.x))
    }
    override onHit(target: Creature) {
        if (!target) return this.destroy()
        super.onHit(target)
    }
}
