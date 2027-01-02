// src/game/characters/monsters/Monster.ts

import {inheritance} from "../classes/serginho/ShadowRules"
import { Game } from "../../scenes/Game"
import { Item } from "../../systems/Items/Item"
import { computeCR } from "../../tools/ChallengeRating"
import { PreferredPosition } from "../../tools/Grid"
import { Creature } from "../Creature"
import { BestiaryMovement } from "../../systems/Audio/BestiaryMovement"
import { scaleMonsterStats, scaledMonsterBaseScale } from "../CreatureProfile"

export class Monster extends Creature {
    private readonly footsteps = new BestiaryMovement()

    override markMovedOutsidePhysics() {
        this.footsteps?.reset()
        super.markMovedOutsidePhysics()
    }
    /** Largest base scale this kind reaches when scaled (planner and instance read the same cap). */
    static readonly maxScale?: number

    preferredPosition: PreferredPosition = "front"
    challengeRating = 1
    boss = false

    private shadowParticles?: Phaser.GameObjects.Particles.ParticleEmitter
    private darkAura?: Phaser.FX.Glow

    constructor(scene: Game, texture: string) {
        super(scene, texture, Phaser.Utils.String.UUID())
        this.challengeRating = this.calculateCR()
    }

    override refreshStats(){
        super.refreshStats()
        if(!this.royalShadow)return
        const factor=inheritance[this.royalShadow.data.quality]
        this.maxHealth*=factor
        this.health=this.maxHealth
        this.attributes.damage.subtotal*=factor
        this.attributes.power.subtotal*=factor
        this.hud?.showHealth()
    }

    calculateCR(): number {
        return computeCR(this)
    }

    scaleStats(mult: number) {
        scaleMonsterStats(this, mult)
        this.health = this.baseMaxHealth
        this.challengeRating = this.calculateCR()
    }

    scaleSize(mult: number) {
        this.baseScale = scaledMonsterBaseScale(this.baseScale, mult, (this.constructor as typeof Monster).maxScale)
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

        return this
    }

    updateFx() {
        if (this.shadowParticles && this.shadowParticles.active) {
            this.shadowParticles.setPosition(this.x, this.y)
        }
    }

    override equipItem(item: Item, fromThiefsGloves = false): Item | undefined {
        if(this.royalShadow&&!fromThiefsGloves)return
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
        if(this.royalShadow&&!fromThiefsGloves)return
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
        this.footsteps.update(this)

        this.updateFx()
    }

    override reset(): void {
        super.reset()
        this.applyAugments()
    }
}
