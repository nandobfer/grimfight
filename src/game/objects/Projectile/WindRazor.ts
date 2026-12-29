import type { Creature } from "../../creature/Creature"
import type { Game } from "../../scenes/Game"
import { Projectile } from "./Projectile"
import { chichiVisuals } from "../../fx/visual/EffectVisualRegistry"
import { configureWindRazor, windRazorLaunchOffset } from "../../fx/WindRazorCombatGeometry"

export class WindRazor extends Projectile {
    protected override get techniqueShot(){return this.owner.name==="chichi"?"ki" as const:undefined}
    override destroyOnWallHit = true
    protected override readonly lightUpdateEvent = "postupdate"

    constructor(scene: Game, x: number, y: number, owner: Creature) {
        super(scene, x, y, owner, chichiVisuals.razor.textureKey, "normal", {
            autoPlayVisual: true,
            flipX: false,
            animation: { yoyo: true },
        })
        this.resetPipeline()
        configureWindRazor(this)
        this.addLightEffect({
            color: 0x00ff88,
            intensity: 2,
            radius: 50,
            minRadius: 42,
            maxRadius: 50,
            minIntensity: 1.6,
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
        // Aim from the original roll, then move the pivot to wind2's contact center.
        super.fireAtAngle(angle, startX, startY)
        if (this.active) this.setPosition(this.x + windRazorLaunchOffset, this.y + windRazorLaunchOffset)
        return this
    }

    override preUpdate(time: number, delta: number) {
        super.preUpdate(time, delta)
        const v = this.body?.velocity
        if (v && (v.x || v.y)) this.setRotation(Math.atan2(v.y, v.x))
    }
}
