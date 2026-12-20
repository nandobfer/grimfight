import { GameObjects } from "phaser"
import { Creature } from "../creature/Creature"
import { FxSprite } from "./FxSprite"
import { combatDelta } from "../systems/CombatClock"
import { applyCombatBounds } from "./CombatGeometry"
import { frostStrikeBounds } from "./IceCombatGeometry"
import { LegacyFrameWindow } from "./LegacyFrameWindow"
import { iceVisuals } from "./visual/EffectVisualRegistry"

export class FrostStrike extends FxSprite {
    private readonly damagedEnemies = new Set<Creature>()
    // Measured ice_slash playback: 15 frames at 15 fps for both scales.
    private readonly window = new LegacyFrameWindow(15, 1000 / 15)
    private finished = false

    constructor(readonly caster: Creature, target: Creature, baseDamage: number, scaleFactor: number) {
        const visual = scaleFactor > 1 ? iceVisuals.froststrikeWide : iceVisuals.froststrike
        super(target.scene, target.x, target.y, visual.textureKey, 1)
        // Keep the reference without subscribing to target movement in FxSprite.
        this.target = target
        this.setScale(this.scaleX * scaleFactor)
        applyCombatBounds(this, frostStrikeBounds(scaleFactor))

        this.setRotation(Phaser.Math.FloatBetween(0, Math.PI * 2))
        if (visual === iceVisuals.froststrikeWide) {
            // The damage square stays axis-aligned while the blade turns. Keep
            // the last rim frame until the same clock releases the overlaps.
            const definition = iceVisuals.froststrikeRim
            const rim = new GameObjects.Sprite(this.scene, this.x, this.y, definition.textureKey, definition.firstFrame)
            this.scene.add.existing(rim)
            rim.play(definition.createAnimation(rim))
            rim.setScale(rim.scaleX * scaleFactor).setDepth(this.depth).setPipeline("Light2D")
            this.lifecycle.addDisposer(() => rim.destroy())
        }

        this.addLightEffect({
            color: 0x66ddff,
            intensity: 10,
            radius: 45,
            duration: 300,
        })

        const hit: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback = (_, enemyObj) => {
            const enemy = enemyObj as Creature
            if(this.caster.control?.local?.(enemy)===false)return
            if (this.damagedEnemies.has(enemy) || !this.window.active || !this.active) return

            const { value: damage, crit } = this.caster.calculateDamage(baseDamage)
            if (enemy.active) {
                enemy.takeDamage(damage, this.caster, "cold", crit, true, this.caster.abilityName)
                this.damagedEnemies.add(enemy)
            }
        }
        this.addOverlap(target.team, hit)
        if (target.team.minions) this.addOverlap(target.team.minions, hit)
    }

    override onAnimationComplete() {
        if (!this.window.active) return super.onAnimationComplete()
        // Keep the last frame through the final overlap (one extra step at 50 Hz).
        this.finished = true
    }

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
