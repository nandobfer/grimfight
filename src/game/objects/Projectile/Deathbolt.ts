import type { Creature } from "../../creature/Creature"
import { configureDeathbolt, deathboltLaunchOffset } from "../../fx/DeathboltCombatGeometry"
import { necromancyVisuals } from "../../fx/visual/EffectVisualRegistry"
import type { Game } from "../../scenes/Game"
import { Projectile } from "./Projectile"

export class Deathbolt extends Projectile {
    protected override launchCue = "darkBolt" as const
    override speed = 400
    override destroyOnWallHit = true
    protected override readonly lightUpdateEvent = "postupdate"

    constructor(scene: Game, x: number, y: number, owner: Creature) {
        super(scene, x, y, owner, necromancyVisuals.bolt.textureKey, "dark", {
            autoPlayVisual: true,
            flipX: false,
            animation: { yoyo: true },
        })
        configureDeathbolt(this)
        this.addLightEffect({
            color: 0x8e40ff,
            intensity: 2,
            radius: 50,
            minRadius: 42,
            maxRadius: 50,
            minIntensity: 1.4,
            maxIntensity: 2,
            duration: 300,
        })
        const end = () => this.destroy()
        for (const event of ["shutdown", "destroy"]) {
            scene.events.once(event, end)
            this.lifecycle.track(() => scene.events.off(event, end))
        }
    }

    override fireAtAngle(angle: number, startX?: number, startY?: number): this {
        super.fireAtAngle(angle, startX, startY)
        if (this.active && !this.restoringFlight) this.setPosition(this.x + deathboltLaunchOffset, this.y + deathboltLaunchOffset)
        return this
    }

    override preUpdate(time: number, delta: number) {
        super.preUpdate(time, delta)
        const v = this.body?.velocity
        if (v && (v.x || v.y)) this.setRotation(Math.atan2(v.y, v.x))
    }
}
