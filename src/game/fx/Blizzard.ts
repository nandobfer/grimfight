import { Creature } from "../creature/Creature"
import { Dot } from "../objects/StatusEffect/Dot"
import { Freeze } from "../objects/StatusEffect/Freeze"
import { FxSprite } from "./FxSprite"
import { combatDelta } from "../systems/CombatClock"

/** Interval between the cold damage ticks applied to each enemy caught by the storm. */
export const BLIZZARD_DOT_TICK_RATE_MS = 490

export class Blizzard extends FxSprite {
    target: Creature
    caster: Creature
    tickDamage: number
    damagedEnemies = new Set<Creature>()
    damageDuration = 0
    freezeDuration = 0
    damageInstances = 5
    /** Combat time the storm has been active, on the same clock that advances the Dot it applies. */
    elapsed = 0
    private casterReleased = false

    constructor(caster: Creature, target: Creature, tickDamage: number, scaleFactor: number, damageDuration = 2500, freezeDuration = 1000) {
        super(target.scene, target.x, target.y, "blizzard", scaleFactor)
        this.target = target
        this.caster = caster
        this.tickDamage = tickDamage
        this.damageDuration = damageDuration
        this.freezeDuration = freezeDuration
        // this.setSize(this.width * 0.2, this.height * 0.2) // Adjust size as needed
        // this.setOffset(this.width * 0.25, this.height * 0.25) // Center the hitbox

        this.addLightEffect({
            color: 0x66ddff,
            intensity: 1,
            radius: 500,
            duration: this.damageDuration,
            minIntensity: 1,
            maxIntensity: 2,
            repeat: 0,
            yoyo: true,
        })

        this.addOverlap(this.target.team, (_blizzard, enemyObj) => this.onOverlap(enemyObj as Creature))
        this.addOverlap(this.target.team.minions, (_blizzard, enemyObj) => this.onOverlap(enemyObj as Creature))

        // The storm has its own lifespan, independent of the damage effects applied to whoever it hits.
        // It advances with the combat clock, like status effects in Creature.selfUpdate, so the hit window
        // and the damage it applies follow the same game speed.
        this.scene.events.on("update", this.onSceneUpdate, this)
    }

    private onSceneUpdate(_time: number, delta: number) {
        if (!this.active) return

        this.elapsed += combatDelta(this.scene, delta)
        if (this.elapsed >= this.damageDuration) {
            this.cleanup()
        }
    }

    private onOverlap(enemy: Creature) {
        if (this.damagedEnemies.has(enemy) || !enemy.active) return

        this.damagedEnemies.add(enemy)
        this.hit(enemy)
    }

    /** Ends the caster's channel exactly once, whichever path ends the storm. */
    private releaseCaster() {
        if (this.casterReleased) return
        this.casterReleased = true
        if (this.caster?.scene) this.caster.stopChanneling()
    }

    override destroy(fromScene = true): void {
        this.scene?.events.off("update", this.onSceneUpdate, this)
        this.releaseCaster()
        super.destroy(fromScene)
    }

    override initAnimation() {
        if (!this.scene.anims.exists(this.sprite)) {
            this.scene.anims.create({
                key: this.sprite,
                frames: this.anims.generateFrameNumbers(this.sprite),
                frameRate: this.frameRate,
                repeat: -1,
            })
        }

        this.play(this.texture)
    }

    override onAnimationComplete(): void {}

    hit(target: Creature) {
        new Dot({
            damageType: "cold",
            duration: this.damageDuration,
            target: target,
            tickDamage: this.tickDamage,
            tickRate: BLIZZARD_DOT_TICK_RATE_MS,
            user: this.caster,
            abilityName: this.caster.abilityName,
        }).start()

        new Freeze(target, this.caster, this.freezeDuration).start()
    }
}
