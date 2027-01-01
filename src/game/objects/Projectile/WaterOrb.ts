import { Creature } from "../../creature/Creature"
import { Game } from "../../scenes/Game"
import { Projectile } from "./Projectile"

import { waterBody } from "../../fx/RodolfoCombatGeometry"
import { rodolfoVisuals, tideVisuals } from "../../fx/visual/EffectVisualRegistry"
import { RodolfoWaterSplashFx } from "../../fx/RodolfoWaterSplashFx"

export interface WaterOrbConfig {
    scale?: number
    /** When set, the orb deals this raw ability damage instead of a basic attack. */
    damage?: number
    splashDamage?: number
    splashRadius?: number
    source?: string
}

export class WaterOrb extends Projectile {
    protected override launchSound() { return this.config.damage===undefined ? "fateOrb" as const : "fateWater" as const }
    protected override contactSound() { return this.config.damage===undefined ? "fateDrop" as const : "fateSplash" as const }
    override speed = 420
    protected override readonly lightUpdateEvent = "postupdate"
    override destroyOnWallHit = true

    readonly config: WaterOrbConfig

    constructor(scene: Game, x: number, y: number, owner: Creature, config: WaterOrbConfig = {}) {
        const visual = owner.name === "neryssa" ? tideVisuals.orb : config.damage === undefined ? rodolfoVisuals.water : rodolfoVisuals.large
        super(scene, x, y, owner, visual.textureKey, "normal", { flipX: false, autoPlayVisual: true })

        this.config = config
        const align = waterBody(this, config.scale ?? 0.7)
        align(0)
        const follow = () => {
            const { x, y } = this.body.velocity
            if (x || y) this.setRotation(Math.atan2(y, x))
            align(this.rotation)
        }
        scene.events.on("postupdate", follow)
        this.lifecycle.track(() => scene.events.off("postupdate", follow))
        this.addLightEffect({ color: 0x66ccff, intensity: 2.5, radius: 40, minIntensity: 1.2, maxIntensity: 4, duration: 400 })
    }

    override onHit(target: Creature): void {
        if (!target) {
            this.destroy()
            return
        }

        const splash = () => new RodolfoWaterSplashFx(this.scene, target.x, target.y - 12, this.config.splashRadius)
        if (this.config.damage === undefined) {
            this.owner.onAttackLand(this.damageType, target, undefined, splash)
            this.destroy()
            return
        }

        splash()
        const source = this.config.source ?? this.owner.abilityName
        const { value, crit } = this.owner.calculateDamage(this.config.damage)
        target.takeDamage(value, this.owner, "normal", crit, true, source)

        this.applySplash(target, source)

        this.destroy()
    }

    private applySplash(origin: Creature, source: string): void {
        const radius = this.config.splashRadius ?? 0
        const splashDamage = this.config.splashDamage ?? 0
        if (radius <= 0 || splashDamage <= 0) return

        for (const enemy of this.owner.getEnemyTeam().getChildren(true, true)) {
            if (enemy === origin || !enemy.canBeTargeted) continue
            if(this.owner.control?.clearLine(origin,enemy)===false)continue
            if (Phaser.Math.Distance.Between(origin.x, origin.y, enemy.x, enemy.y) > radius) continue

            const { value, crit } = this.owner.calculateDamage(splashDamage)
            enemy.takeDamage(value, this.owner, "normal", crit, true, source)
        }
    }
}
