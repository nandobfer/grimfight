// src/game/characters/monsters/Monster.ts

import { Game } from "../../scenes/Game"
import { Item } from "../../systems/Items/Item"
import { computeCR } from "../../tools/ChallengeRating"
import { PreferredPosition } from "../../tools/Grid"
import { Creature } from "../Creature"

export class Monster extends Creature {
    preferredPosition: PreferredPosition = "front"
    challengeRating = 1
    boss = false

    private shadowParticles?: Phaser.GameObjects.Particles.ParticleEmitter
    private smokeParticles?: Phaser.GameObjects.Particles.ParticleEmitter
    private smokeTimer?: Phaser.Time.TimerEvent
    private darkAura?: Phaser.FX.Glow

    constructor(scene: Game, texture: string) {
        super(scene, texture, Phaser.Utils.String.UUID())
    }

    calculateCR(): number {
        return computeCR(this, this.scene)
    }

    scaleStats(mult: number) {
        this.baseMaxHealth *= mult * 1.25
        this.health = this.baseMaxHealth

        // if (this.boss) {
        //     mult *= 0.75
        // }

        this.baseAttackDamage *= mult
        this.baseAbilityPower *= mult
        this.challengeRating = this.calculateCR()
        // this.baseAttackSpeed = this.baseAttackSpeed * 0.75
        // this.baseMaxHealth *= 1.5
    }

    scaleSize(mult: number) {
        this.baseScale = this.baseScale * (1.1 + Math.log2(mult + 1) * 0.25)
    }

    makeBoss(targetCR: number) {
        const base = Math.max(0.1, this.calculateCR())
        const mult = Math.max(1, targetCR / base)
        this.boss = true
        this.scaleStats(mult)
        this.scaleSize(mult)
        // this.baseResistance += 20
        this.baseManaOnHit = 1
        this.baseMaxMana *= 2

        this.addDarkAura()
    }

    private addDarkAura() {
        // Deep purple/black aura with shimmer effect
        this.addGlow(0x330033, Math.min(2, this.challengeRating / 5))
    }

    private addSmokeEffect() {
        // Dark smoke effect
        // ! preciso da sprite
        this.smokeParticles = this.scene.add.particles(this.x, this.y, "smoke", {
            lifespan: { min: 800, max: 1200 },
            speed: { min: 5, max: 15 },
            scale: { start: 0.4, end: 0.8 },
            alpha: { start: 0.3, end: 0 },
            quantity: 1,
            frequency: 200,
            blendMode: "SCREEN",
            tint: [0x222222, 0x444444, 0x666666],
            rotate: { min: -180, max: 180 },
        })

        this.smokeParticles.startFollow(this)

        // Occasional smoke bursts
        this.smokeTimer = this.scene.time.addEvent({
        delay: 3000,
        callback: () => {
            if (this.smokeParticles && this.active) {
                this.smokeParticles.explode(5)
            }
        },
        loop: true,
    })
    }

    clearFX() {
        super.clearFX()
        // Remove all existing FX
        if (this.darkAura) {
            this.postFX.remove(this.darkAura)
            this.darkAura = undefined
        }

        if (this.shadowParticles) {
            this.shadowParticles.stop()
            this.shadowParticles.destroy()
            this.shadowParticles = undefined
        }

        if (this.smokeParticles) {
            this.smokeParticles.stop()
            this.smokeParticles.destroy()
            this.smokeParticles = undefined
        }

        if (this.smokeTimer) {
            this.smokeTimer.remove(false)
            this.smokeTimer = undefined
        }

        return this
    }

    updateFx() {
        if (this.shadowParticles && this.shadowParticles.active) {
            this.shadowParticles.setPosition(this.x, this.y)
        }
        if (this.smokeParticles && this.smokeParticles.active) {
            this.smokeParticles.setPosition(this.x, this.y)
        }
    }

    override equipItem(item: Item, fromThiefsGloves = false): Item | undefined {
        const equipped = super.equipItem(item, fromThiefsGloves)
        if (!equipped) {
            // Monster items are always created for the monster itself: a refused one
            // has no other owner and is discarded.
            if (!item.user) item.sprite.destroy(true)
            return undefined
        }
        equipped.removeDragHandlers()
        equipped.snapToCreature(this)
        return equipped
    }

    /** Monster items are never rearranged by the player. */
    override requestEquip(_item: Item): Item | undefined {
        return undefined
    }

    override requestUnequip(_item: Item): boolean {
        return false
    }

    override unequipItem(item: Item, fromThiefsGloves = false): void {
        super.unequipItem(item, fromThiefsGloves)
        item.sprite.destroy(true)
    }

    // Clean up effects when monster is destroyed
    override destroy(fromScene?: boolean): void {
        this.clearFX()
        super.destroy(fromScene)
    }

    override update(time: number, delta: number): void {
        super.update(time, delta)

        this.updateFx()
    }

    override reset(): void {
        super.reset()
        this.applyAugments()
    }
}
