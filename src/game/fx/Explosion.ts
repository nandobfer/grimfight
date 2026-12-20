import type { Creature } from "../creature/Creature"
import { combatDelta } from "../systems/CombatClock"
import { FxSprite } from "./FxSprite"
import { fireVisuals } from "./visual/EffectVisualRegistry"
import { applyFireBounds, explosionBounds } from "./FireCombatGeometry"
import { ExplosionDamageWindow } from "./ExplosionDamageWindow"

export class Explosion extends FxSprite {
    private readonly window = new ExplosionDamageWindow<Creature>()
    private finished = false
    constructor(
        private readonly caster: Creature,
        target: Creature,
        private readonly baseDamage: number,
        x = target.x,
        y = target.y,
    ) {
        super(caster.scene, x, y, fireVisuals.explosion.textureKey, 1)
        this.target = target
        applyFireBounds(this, explosionBounds)
        this.addLightEffect({
            color: 0xff6600,
            intensity: 3,
            radius: 300,
            duration: 300,
            minIntensity: 1,
            maxIntensity: 10,
            maxRadius: 300,
            minRadius: 120,
            repeat: 0,
            yoyo: true,
        })
        const hit: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback = (_, object) => {
            const enemy = object as Creature
            if (caster.control && !caster.control.clearLine({x,y}, enemy)) return
            if (!enemy.active || !this.window.accept(enemy, target)) return
            const { value, crit } = this.caster.calculateDamage(this.baseDamage)
            enemy.takeDamage(value, this.caster, "fire", crit, true, this.caster.abilityName)
        }
        this.addOverlap(target.team, hit)
        // A summon belongs to the minion subgroup itself. Do not expand to its owner's team.
        if (target.team.minions) this.addOverlap(target.team.minions, hit)
    }
    override onAnimationComplete() {
        if (!this.window.active) return super.onAnimationComplete()
        this.finished = true
        this.setVisible(false)
    }
    // Same phase of the scene step as the former animationcomplete callback.
    override preUpdate(time: number, delta: number) {
        super.preUpdate(time, delta)
        if (!this.active || !this.window.active) return
        this.window.advance(combatDelta(this.scene, delta))
        if (!this.window.active) {
            this.releaseOverlaps()
            if (this.finished) this.cleanup()
        }
    }
}
