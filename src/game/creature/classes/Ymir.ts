import { MagicShieldFx } from "../../fx/MagicShieldFx"
import { Freeze } from "../../objects/StatusEffect/Freeze"
import { Game } from "../../scenes/Game"
import { RNG } from "../../tools/RNG"
import { Character } from "../character/Character"
import { Creature } from "../Creature"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

export class Ymir extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth: 425,
        baseArmor: 10,
        baseAttackDamage: 15,
        baseMaxMana: 100,
        abilityName: "Freezing Nova",
    }

    constructor(scene: Game, id: string) {
        super(scene, "ymir", id)

        this.on("damage-taken", this.tryFreezeAttacker, this)
        this.once("destroy", () => this.off("damage-taken", this.tryFreezeAttacker, this))
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Passive: When attacked, has a 10% chance to freeze the attacker for 1 second.

Emits a freezing wave that expands around you. For each enemy hit and frozen, gains a shield that absorbs [success.main:${Math.round(
            sheet.abilityPower * 0.75
        )}] [info.main:(75% AP)]`
    }

    castAbility(): void {
        this.casting = true
        this.playCastingAnimation()

        const enemiesFrozen = new Set<Creature>()

        const graphic = this.scene.add
            .graphics()
            .setDepth(this.depth + 5)
            .setBlendMode(Phaser.BlendModes.ADD) // nice icy glow
        const ringWidth = 16
        const maxRadius = 260
        const duration = 420

        // keep him still during cast
        this.moveLocked = true

        const resolveShield = () => {
            graphic.destroy(true)
            this.moveLocked = false
            this.casting = false

            new MagicShieldFx(this.scene, this.x, this.y, 0.4)
            this.gainShield(this.abilityPower * 0.75 * enemiesFrozen.size, { healer: this, source: this.abilityName })
            this.manaLocked = true
            this.once("shield-broken", () => {
                this.manaLocked = false
            })
        }

        const tween = this.scene.tweens.addCounter({
            from: 0,
            to: maxRadius,
            duration,
            ease: "Cubic.easeOut",
            // ease: 'Expo.easeOut'
            onUpdate: (tween: Phaser.Tweens.Tween) => {
                const radius = tween.getValue() as number

                graphic.clear()
                graphic.lineStyle(ringWidth, 0x99ddff, 1)
                graphic.strokeCircle(this.x, this.y, radius)

                const enemies = this.scene.enemyTeam.getChildren(true, true)
                for (const enemy of enemies) {
                    if (!enemy.active || enemiesFrozen.has(enemy)) continue

                    const distance = Phaser.Math.Distance.Between(this.x, this.y, enemy.x, enemy.y)
                    if (distance <= radius) {
                        enemiesFrozen.add(enemy)
                        new Freeze(enemy, this, 1000).start()
                    }
                }
            },
            onComplete: resolveShield,
            onStop: resolveShield,
        })

        this.scene.events.once("gamestate", () => {
            tween.stop()
        })
    }

    /**
     * The rig atlas has a channel clip for the nova (arms out inside a ring of frost). The LPC sheet
     * has no casting row: without the animation he keeps playing what he was playing, as before.
     *
     * A full mana bar can start the nova in the middle of a basic attack. Replacing that animation
     * would stop it before its impact frame and drop the hit, so the clip is left pending until the
     * attack has ended (impact landed, or another animation replaced it) and is decided at the end of
     * his frame update, after any animation swap of that frame (a new target plays idle) is done.
     */
    private playCastingAnimation(): void {
        if (!this.scene.anims.exists(this.castingAnimationKey())) return
        if (this.attacking) {
            this.castingClipPending = true
            return
        }
        this.play({ key: this.castingAnimationKey(), repeat: 0 }, true)
    }

    private castingClipPending = false

    private castingAnimationKey(): string {
        return `${this.getAnimationTextureName()}-casting-${this.facing}`
    }

    override update(time: number, delta: number): void {
        super.update(time, delta)
        if (!this.castingClipPending || this.attacking) return

        this.castingClipPending = false
        // Only while he is still alive and the wave is still expanding.
        if (this.active && this.casting && this.scene.anims.exists(this.castingAnimationKey())) this.play({ key: this.castingAnimationKey(), repeat: 0 }, true)
    }

    tryFreezeAttacker(damage: number, attacker: Creature) {
        if (RNG.chance() <= 10) {
            const freeze = new Freeze(attacker, this, 1000)
            freeze.start()
        }
    }
}
