import { Creature } from "../../creature/Creature"
import { Game } from "../../scenes/Game"
import { Projectile } from "./Projectile"

import { drillBody } from "../../fx/RodolfoCombatGeometry"
import { rodolfoVisuals } from "../../fx/visual/EffectVisualRegistry"
const earthDrillLifetime = 4000

export class EarthDrill extends Projectile {
    protected override launchSound() { return "fateDrill" as const }
    protected override contactSound() { return "fateStone" as const }
    override speed = 720
    protected override readonly lightUpdateEvent = "postupdate"
    override destroyOnWallHit = true

    readonly baseDamage: number
    get remaining(){return this.lifespan?.getRemaining()??0}
    private readonly source: string
    private lifespan?: Phaser.Time.TimerEvent
    private readonly stopDrill = () => this.destroy()

    constructor(scene: Game, x: number, y: number, owner: Creature, baseDamage: number, source: string,remaining=earthDrillLifetime) {
        super(scene, x, y, owner, rodolfoVisuals.drill.textureKey, "normal", { flipX: false, autoPlayVisual: true })

        this.baseDamage = baseDamage
        this.source = source
        drillBody(this)
        const follow = () => {
            const { x, y } = this.body.velocity
            if (x || y) this.setRotation(Math.atan2(y, x))
        }
        scene.events.on("postupdate", follow)
        this.lifecycle.track(() => scene.events.off("postupdate", follow))
        this.addLightEffect({ color: 0xc98a3c, intensity: 2, radius: 40, minIntensity: 1, maxIntensity: 3, duration: 400 })

        scene.perRoundFx.add(this)
        this.lifespan = scene.time.delayedCall(remaining, this.stopDrill)
        owner.once("died", this.stopDrill)
        owner.once("destroy", this.stopDrill)
    }

    /** The drill pierces: it keeps travelling after each hit instead of despawning. */
    override onHit(target: Creature): void {
        if (!target.active) return

        const { value, crit } = this.owner.calculateDamage(this.baseDamage)
        target.takeDamage(value, this.owner, "normal", crit, true, this.source)
    }

    override destroy(fromScene?: boolean): void {
        if (!this.scene) return

        this.lifespan?.remove(false)
        this.lifespan = undefined
        this.owner?.off("died", this.stopDrill)
        this.owner?.off("destroy", this.stopDrill)

        super.destroy(fromScene)
    }
}
