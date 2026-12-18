import { Creature, type DamageEvents } from "../Creature"
import { feetLineOffset } from "../visual/FeetAnchor"
import { ItemRegistry } from "../../systems/Items/ItemRegistry"
import { DamageType } from "../../ui/DamageNumbers"
import { Game } from "../../scenes/Game"
import { Monster } from "./Monster"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import { SlimeSplitDecision, evaluateSlimeSplit } from "./SlimeSplitPolicy"

export const slimeSplitHealthThreshold = 0.5
const slimeMinimumDisplaySize = 16
const slimeBaseFrameSize = 64
const slimeGrowthPixelsPerCast = 16
const slimeBloomHealApRatio = 1.5
const slimeSplitSplashDurationMs = 1000
const slimeGrowthScalePerCast = slimeGrowthPixelsPerCast / slimeBaseFrameSize

/** Encounter stats a split clone inherits from its parent (boss flag, aura and CR are not inherited). */
const slimeInheritedBaseStats = [
    "baseAttackSpeed",
    "baseAttackDamage",
    "baseAbilityPower",
    "baseAttackRange",
    "baseMaxMana",
    "baseManaPerSecond",
    "baseManaPerAttack",
    "baseManaOnHit",
    "baseArmor",
    "baseSpeed",
    "baseCritChance",
    "baseCritDamageMultiplier",
    "baseLifesteal",
] as const

export class Slime extends Monster {
    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth: 180,
        baseAttackDamage: 18,
        baseAttackSpeed: 1,
        baseAbilityPower: 45,
        baseMaxMana: 90,
        baseManaPerAttack: 12,
        baseManaPerSecond: 6,
        abilityName: "Ooze Bloom",
    }

    /** 0 for the encounter Slime; both halves of a split move to the next generation. */
    splitGeneration = 0

    private isSplitting = false
    private splitSplashTimer?: Phaser.Time.TimerEvent
    private bloom?: Phaser.GameObjects.Sprite
    private splitSplash?: Phaser.GameObjects.Graphics
    private originalBaseScale?: number
    private originalBaseMaxHealth?: number

    constructor(scene: Game) {
        super(scene, "slime")
        this.preferredPosition = "front"
    }

    override get isInvulnerable(): boolean {
        return this.isSplitting
    }

    override takeDamage(damage: number, attacker: Creature, type: DamageType, crit = false, emit: DamageEvents = true, source = "Attack") {
        if (this.isInvulnerable) return 0

        const wasAboveSplitThreshold = this.health > this.maxHealth * slimeSplitHealthThreshold
        const result = super.takeDamage(damage, attacker, type, crit, emit, source)

        if (this.active && wasAboveSplitThreshold && this.health > 0 && this.health <= this.maxHealth * slimeSplitHealthThreshold) {
            const decision = this.evaluateSplit(this.baseScale)
            if (decision?.allowed) this.split(decision.nextGeneration)
        }

        return result
    }

    override landAttack(): void {
        if (this.isSplitting) return

        super.landAttack()
    }

    override destroy(fromScene?: boolean): void {
        this.clearSplash()
        this.bloom?.destroy()
        this.splitSplashTimer?.remove(false)
        this.splitSplashTimer = undefined
        super.destroy(fromScene)
    }

    override reset(): void {
        this.glow.stopFlash()
        this.clearSplash()
        this.bloom?.destroy()
        this.bloom = undefined
        this.splitSplashTimer?.remove(false)
        this.splitSplashTimer = undefined
        this.isSplitting = false
        this.canBeTargeted = true

        if (!this.isClone) {
            this.splitGeneration = 0
            this.originalBaseScale ??= this.baseScale
            this.originalBaseMaxHealth ??= this.baseMaxHealth
            this.baseScale = this.originalBaseScale
            this.baseMaxHealth = this.originalBaseMaxHealth
        }

        super.reset()
    }

    /**
     * Ooze Bloom: grows, heals and splits while the lineage may still split; once the
     * split is refused (generation limit, clone cap or size) it only heals.
     */
    override castAbility(): boolean {
        // a lethal hit can still fill the mana of the victim (on-hit mana comes after the damage)
        if (!this.active) return false

        const decision = this.evaluateSplit(this.baseScale + slimeGrowthScalePerCast)

        if (decision?.allowed) {
            const floor = this.groundY()
            this.grow()
            this.playBloom(floor)
        } else {
            // Follow the moving unit without replacing a pending attack's animation.
            this.glowTemporarily(0x4dc9ff, 3, 400)
        }
        this.heal(this.abilityPower * slimeBloomHealApRatio, { healer: this, source: this.abilityName })
        if (decision?.allowed) this.split(decision.nextGeneration)

        return true
    }

    private grow(): void {
        this.baseScale += slimeGrowthScalePerCast
        this.setScale(this.baseScale)
        this.items.forEach((item) => item.syncPosition(this))
    }

    private groundY(): number {
        // The procedural shadow is centred on the same row as the rig's feet.
        return this.y + feetLineOffset(this.visualFeetRow ?? 56, this.originY, this.height, this.scaleY)
    }

    private playBloom(floor: number): void {
        const key = this.animator.keyFor("casting")
        const animation = this.scene.anims.get(key)
        if (!animation) {
            console.warn(`Missing ${key}; keeping the current attack or idle`)
            if (!this.attacking) this.idle()
            return
        }
        // Growth and division happen in the same tick. Leave the grown bell melting on the
        // floor, independent of the halves' Arcade bodies.
        this.bloom?.destroy()
        const first = animation.frames[0]
        const bloom = this.scene.add.sprite(this.x, floor, first.textureKey, first.textureFrame)
        this.bloom = bloom
        this.scene.perRoundFx.add(bloom)
        bloom.setOrigin(this.originX, (this.visualFeetRow ?? 56) / this.height)
        bloom.setScale(this.scaleY)
        bloom.setDepth(this.depth + 1)
        bloom.setAlpha(0.85)
        bloom.once("animationcomplete", () => bloom.destroy())
        bloom.once("destroy", () => {
            if (this.bloom === bloom) this.bloom = undefined
        })
        bloom.play({ key, repeat: 0 })
        this.play({ key, repeat: 0 })
    }

    /** Single gate for every split, evaluated before any clone is created; undefined when the Slime cannot split right now. */
    private evaluateSplit(scaleAtSplit: number): SlimeSplitDecision | undefined {
        if (this.isSplitting || !this.team || !this.active || this.scene.state !== "fighting") return undefined

        return evaluateSlimeSplit({
            generation: this.splitGeneration,
            activeClones: this.countActiveSplitClones(),
            displaySize: slimeBaseFrameSize * scaleAtSplit,
            minimumDisplaySize: slimeMinimumDisplaySize,
        })
    }

    private countActiveSplitClones(): number {
        let count = 0
        for (const creature of this.team.getChildren()) {
            if (creature instanceof Slime && creature.isClone && creature.active) count++
        }
        return count
    }

    private split(nextGeneration: number): void {
        const splitHealth = Math.max(1, this.health)
        const splitScale = this.baseScale / 2
        const clone = new Slime(this.scene)
        const position = this.randomPointAround()
        clone.isClone = true
        clone.inheritEncounterStatsFrom(this)
        this.team.add(clone)

        this.copyItemsTo(clone)
        // same stat pipeline the parent went through at round start: base, items, augments, auras
        clone.refreshStats()
        this.splitGeneration = nextGeneration
        clone.splitGeneration = nextGeneration
        this.applySplitStats(splitHealth, splitScale)
        clone.applySplitStats(splitHealth, splitScale)
        clone.teleportTo(position.x, position.y)
        clone.boardX = this.boardX
        clone.boardY = this.boardY
        clone.target = this.target?.active ? this.target : undefined
        clone.idle()

        this.enterSplitSplashState()
        clone.enterSplitSplashState()
    }

    private inheritEncounterStatsFrom(parent: Slime): void {
        for (const stat of slimeInheritedBaseStats) {
            this[stat] = parent[stat]
        }
    }

    private applySplitStats(splitHealth: number, splitScale: number): void {
        this.baseScale = splitScale
        this.baseMaxHealth = splitHealth
        this.maxHealth = splitHealth
        this.health = splitHealth
        this.setActive(true)
        this.setVisible(true)
        this.attackLocked = false
        this.moveLocked = false
        this.manaLocked = false
        this.frozen = false
        this.body.enable = true
        this.body.stop()
        this.setScale(splitScale)
        this.updateHealthUi()
        this.items.forEach((item) => item.syncPosition(this))
    }

    private enterSplitSplashState(): void {
        this.splitSplashTimer?.remove(false)
        this.isSplitting = true
        this.attackLocked = true
        this.moveLocked = true
        this.manaLocked = true
        this.attacking = false
        this.casting = false
        this.stopMoving()
        this.body.stop()
        this.removeFromEnemyTarget(slimeSplitSplashDurationMs)
        this.playSplitSplashFx()

        this.splitSplashTimer = this.scene.time.delayedCall(slimeSplitSplashDurationMs, () => {
            this.splitSplashTimer = undefined
            if (!this.active) return

            this.isSplitting = false
            this.attackLocked = false
            this.moveLocked = false
            this.manaLocked = false
            this.canBeTargeted = true
            this.idle()
        })
    }

    private copyItemsTo(clone: Slime): void {
        for (const item of this.items) {
            const itemCopy = ItemRegistry.create(item.key, this.scene)
            clone.equipItem(itemCopy, true)
        }
    }

    private clearSplash(): void {
        this.splitSplash?.destroy()
        this.splitSplash = undefined
    }

    private playSplitSplashFx(): void {
        this.clearSplash()
        const splash = this.scene.add.graphics({ x: this.x, y: this.groundY() }).setDepth(this.depth + 2).setBlendMode(Phaser.BlendModes.ADD)
        this.splitSplash = splash
        this.scene.perRoundFx.add(splash)

        splash.fillStyle(0x4dc9ff, 0.48)
        splash.fillEllipse(0, 0, 64 * this.scale, 24 * this.scale)
        splash.lineStyle(4, 0xa9ecff, 0.9)
        splash.strokeEllipse(0, 0, 72 * this.scale, 28 * this.scale)
        splash.lineStyle(2, 0xffffff, 0.7)
        splash.strokeEllipse(0, 0, 42 * this.scale, 15 * this.scale)
        splash.fillStyle(0xa9ecff, 0.8)

        for (let i = 0; i < 12; i++) {
            const angle = (Math.PI * 2 * i) / 12
            splash.fillCircle(Math.cos(angle) * 22 * this.scale, Math.sin(angle) * 10 * this.scale, 3 * this.scale)
        }

        const tween = this.scene.tweens.add({
            targets: splash,
            alpha: 0,
            scale: 2,
            duration: slimeSplitSplashDurationMs,
            ease: "Sine.easeOut",
            onComplete: () => splash.destroy(true),
        })
        splash.once("destroy", () => {
            tween.stop()
            if (this.splitSplash === splash) this.splitSplash = undefined
        })
    }
}
