import { Creature } from "../Creature"
import { Freeze } from "../../objects/StatusEffect/Freeze"
import { SlimeSplitSplashFx } from "../../fx/SlimeSplitSplashFx"
import { feetLineOffset } from "../visual/FeetAnchor"
import { ItemRegistry } from "../../systems/Items/ItemRegistry"
import { Game } from "../../scenes/Game"
import {resolveSpawn} from '../../systems/Movement/Spawn'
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
    private splitSplash?: Phaser.GameObjects.Sprite
    private originalBaseScale?: number
    private originalBaseMaxHealth?: number

    constructor(scene: Game) {
        super(scene, "slime")
        this.preferredPosition = "front"
    }

    override get isInvulnerable(): boolean {
        return this.isSplitting
    }

    override takeDamage(...args: Parameters<Creature["takeDamage"]>) {
        if (this.isInvulnerable) return 0

        const wasAboveSplitThreshold = this.health > this.maxHealth * slimeSplitHealthThreshold
        const result = super.takeDamage(...args)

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
        this.scene.audioDirector?.emit("gelBloom",this,this)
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

    /** Allied halves stay bound to the conquered Slime even when a clone splits again. */
    bindHalf(clone: Slime): void {
        clone.isClone = true
        clone.bossRoot=this.boss?this:this.bossRoot
        if(this.master)clone.master=this.master
        if(this.master?.army){
            const root=this.shadowSummoner??this
            clone.shadowSummoner=root
            const remove=()=>clone.destroy(true)
            root.once('destroy',remove)
            clone.once('destroy',()=>root.off('destroy',remove))
        }
        clone.inheritEncounterStatsFrom(this)
        this.team.add(clone)

        this.copyItemsTo(clone)
        // same stat pipeline the parent went through at round start: base, items, augments, auras
        clone.refreshStats()
    }

    private split(nextGeneration: number): void {
        const splitHealth = Math.max(1, this.health)
        const splitScale = this.baseScale / 2
        const clone = new Slime(this.scene)
        const position = this.randomPointAround()
        this.bindHalf(clone)
        clone.splitGeneration = nextGeneration
        clone.applySplitStats(splitHealth, splitScale)
        const spawn=resolveSpawn(clone,position)
        if(!spawn) return
        this.splitGeneration = nextGeneration
        this.applySplitStats(splitHealth, splitScale)
        clone.teleportTo(spawn.x,spawn.y)
        clone.boardX = this.boardX
        clone.boardY = this.boardY
        clone.target = this.target?.active ? this.target : undefined
        if(clone.master?.control)this.scene.events.emit("adventure-summon",clone)
        clone.idle()

        this.enterSplitSplashState()
        clone.enterSplitSplashState()
        Freeze.inherit(this, clone)
        // Encounter owners (the Adventure boss lineage) adopt the new half; the Tower ignores it.
        this.scene.audioDirector?.emit("gelSplit",this,this)
        this.emit("split", clone, this)
    }

    /** Rebuilds a saved split body: generation, size and health pool, without a new split. */
    restoreSplit(generation: number, scale: number, maxHealth: number, clone = true): void {
        this.isClone = clone
        this.splitGeneration = generation
        this.applySplitStats(maxHealth, scale)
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
        this.body.enable = true
        this.body.stop()
        this.setScale(splitScale)
        this.emit("scale-rebuilt")
        this.updateHealthUi()
        this.items.forEach((item) => item.syncPosition(this))
    }

    get splitRemaining() {
        return this.splitSplashTimer?.getRemaining() ?? 0
    }

    resumeDivision(remaining: number) {
        this.enterSplitSplashState(Math.min(remaining, slimeSplitSplashDurationMs), false)
    }

    private enterSplitSplashState(duration = slimeSplitSplashDurationMs, playSplash = true): void {
        this.splitSplashTimer?.remove(false)
        this.isSplitting = true
        this.attackLocked = true
        this.moveLocked = true
        this.manaLocked = true
        this.attacking = false
        this.casting = false
        this.stopMoving()
        this.body.stop()
        this.removeFromEnemyTarget(duration)
        if (playSplash) this.playSplitSplashFx()

        this.splitSplashTimer = this.scene.time.delayedCall(duration, () => {
            this.splitSplashTimer = undefined
            if (!this.active && !this.royalShadow?.absorbed) return

            this.isSplitting = false
            this.attackLocked = false
            this.moveLocked = false
            this.manaLocked = false
            if (this.royalShadow?.absorbed) return
            this.canBeTargeted = true
            if (!this.frozen) this.idle()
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
        const splash = SlimeSplitSplashFx.play(this, this.groundY())
        if (!splash) return
        this.splitSplash = splash
        splash.once("destroy", () => {
            if (this.splitSplash === splash) this.splitSplash = undefined
        })
    }
}
