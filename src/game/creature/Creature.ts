// src/game/characters/Character.ts
import Phaser from "phaser"
import { Game } from "../scenes/Game"
import { ProgressBar } from "../ui/ProgressBar"
import { DamageType, showDamageText } from "../ui/DamageNumbers"
import { CreatureGroup } from "./CreatureGroup"
import { Heal } from "../fx/Heal"
import { burstBlood } from "../fx/Blood"
import { StatusEffect } from "../objects/StatusEffect/StatusEffect"
import { ConditionLedger } from "../objects/StatusEffect/ConditionLedger"
import { Item } from "../systems/Items/Item"
import type { ItemDeposit } from "../systems/Items/ItemDeposit"
import { ItemRegistry } from "../systems/Items/ItemRegistry"
import { applyItemTransfer, planItemTransfer, type ItemTransferRules } from "../systems/Items/ItemTransfer"
import { RNG } from "../tools/RNG"
import { Aura } from "../systems/Aura/Aura"
import { CreatureVisualRegistry } from "./visual/CreatureVisualRegistry"
import { calculateRageFromDamageTaken, calculateResourceRegen } from "./CreatureResources"
import { Lifetime } from "../tools/Lifetime"
import { OnDemandGlow } from "../fx/OnDemandGlow"
import { FlashRing } from "../fx/FlashRing"
import type { GraphicsProfile } from "../systems/Graphics/GraphicsQuality"
import { graphicsProfileOf } from "../systems/Graphics/SceneGraphics"
import { ResourceScopes } from "../tools/ResourceScopes"
import { creatureAnimationKey, ensureCreatureAnimation } from "./visual/CreatureAnimationLibrary"
import { computeCreatureSpeeds, computeCreatureStats, resolveCreatureProfile, type CreatureProfileOverrides } from "./CreatureProfile"

export type Direction = "left" | "up" | "down" | "right"
export type CreatureResourceType = "mana" | "rage" | "energy"

const resourceBarColors: Record<CreatureResourceType, number> = {
    mana: 0x3498db,
    rage: 0xe74c3c,
    energy: 0xf1c40f,
}

export type AttributeStatus =
    | "health"
    | "maxHealth"
    | "mana"
    | "maxMana"
    | "attackSpeed"
    | "attackDamage"
    | "abilityPower"
    | "armor"
    | "speed"
    | "critChance"
    | "critDamageMultiplier"
    | "lifesteal"
    | "manaPerSecond"
    | "manaPerAttack"
    | "manaOnHit"

export class Creature extends Phaser.Physics.Arcade.Sprite {
    facing: Direction = "down"
    target?: Creature
    moving: boolean = true
    attacking: boolean = false
    casting = false
    avoidanceRange = 64
    id: string
    team: CreatureGroup
    attackAnimationImpactFrame = 5
    private readonly attackAnimationImpactFrames = new Map<string, number>()
    minDamageMultiplier = 0.8
    maxDamageMultiplier = 1.2
    statusEffects = new Set<StatusEffect>()
    conditions = new ConditionLedger<keyof Creature>()
    items = new Set<Item>()
    master?: Creature
    /** Temporary clone spawned during combat (e.g. a slime split copy), not part of the encounter. */
    isClone = false
    canBeTargeted = true

    /** Root of the static profile chain; subclasses declare only the values they change. */
    static readonly profile: CreatureProfileOverrides = {
        baseScale: 1,
        baseMaxHealth: 500,
        baseAttackSpeed: 1,
        baseAttackDamage: 10,
        baseAbilityPower: 50,
        baseAttackRange: 1,
        baseMaxMana: 100,
        baseManaPerSecond: 10,
        baseManaPerAttack: 10,
        baseManaOnHit: 2,
        baseArmor: 0,
        baseSpeed: 50,
        baseCritChance: 10,
        baseCritDamageMultiplier: 2,
        baseLifesteal: 0,
        abilityName: "Ability",
    }

    level = 1
    health = 0
    // Base attributes come from the resolved static profile (see the constructor).
    baseScale!: number
    baseMaxHealth!: number
    baseAttackSpeed!: number
    baseAttackDamage!: number
    baseAbilityPower!: number
    baseAttackRange!: number
    mana = 0
    baseMaxMana!: number
    baseManaPerSecond!: number
    baseManaPerAttack!: number
    baseManaOnHit!: number
    resourceType: CreatureResourceType = "mana"
    rage = 0
    maxRage = 100
    energy = 100
    maxEnergy = 100
    energyPerSecond = 10
    /** incremental, base + x + y */
    baseArmor!: number
    baseSpeed!: number
    /** incremental, base + x + y */
    baseCritChance!: number
    baseCritDamageMultiplier!: number
    /** incremental, base + x + y */
    baseLifesteal!: number

    maxHealth = 0
    attackSpeed = 0
    attackDamage = 0
    attackRange = 0
    abilityPower = 0
    maxMana = 0
    manaPerSecond = 0
    manaPerAttack = 0
    /** incremental, base + x + y */
    armor = 0
    speed = 0
    /** incremental, base + x + y */
    critChance = 0
    critDamageMultiplier = 0
    /** incremental, base + x + y */
    lifesteal = 0
    manaOnHit = 0

    bonusAttackSpeed?: number
    bonusAttackDamage?: number

    manaLocked = false
    attackLocked = false
    moveLocked = false
    frozen = false
    isRefreshing = false

    boardX = 0
    boardY = 0

    shield = 0

    abilityName!: string

    declare scene: Game
    declare body: Phaser.Physics.Arcade.Body

    effectPool: Phaser.GameObjects.Particles.ParticleEmitter[] = []
    activeEffects: Set<Phaser.GameObjects.Particles.ParticleEmitter> = new Set()
    particles?: Phaser.GameObjects.Particles.ParticleEmitter

    private healthBar: ProgressBar
    private manaBar: ProgressBar
    auraGlow?: Phaser.FX.Glow
    // tempGlow?: Phaser.FX.Glow

    /** Listeners, timers and effects registered by items, traits and auras, one scope per source. */
    readonly resourceScopes = new ResourceScopes()
    /**
     * One-shot bonus hits armed for the next landing basic attack, one per source key
     * (an item copy, an ability). Sources arm and disarm only their own entry.
     */
    readonly pendingAttackBonuses = new Map<string, (victim: Creature) => number>()
    /** Pointer and drag listeners installed by `handleMouseEvents`, released by `clearMouseEvents`. */
    protected inputListeners = new Lifetime()
    buffs: Set<string> = new Set()
    auras = new Set<Aura>()

    constructor(scene: Game, name: string, id: string) {
        const visual = CreatureVisualRegistry.get(name)
        super(scene, -1000, -1000, visual?.textureKey ?? name, visual?.initialFrame)

        Object.assign(this, resolveCreatureProfile(new.target))
        this.id = id
        this.name = name

        this.scene.add.existing(this)
        this.scene.physics.add.existing(this)
        this.setCollideWorldBounds(true)
        this.body.pushable = false
        this.setOrigin(0.5, 0.75)

        this.createAnimations()
        this.anims.play(`${this.name}-idle-down`)
        this.healthBar = new ProgressBar(this, { color: 0x2ecc71, offsetY: -50, interpolateColor: true })
        this.manaBar = new ProgressBar(this, { color: 0x3498db, offsetY: -45 })

        this.setPipeline("Light2D")
    }

    reset() {
        // Effects end before the stats are rebuilt, so their restorations never overwrite fresh values.
        this.expireStatusEffects()
        this.calculateStats()
        this.setScale(this.baseScale)

        this.health = this.maxHealth
        this.moveLocked = false
        this.attackLocked = false
				this.manaLocked = false
        this.frozen = false
        this.mana = 0
        this.rage = 0
        this.energy = this.maxEnergy
        this.setResourceType("mana")
        this.active = true
        this.setRotation(0)
        this.setAlpha(1)
        this.resetUi()
        this.updateFacingDirection()
        this.stopMoving()
        this.idle()
        this.updateDepth()
        this.items.forEach((item) => item.syncPosition(this))
        this.canBeTargeted = true

        this.target = undefined
    }

    /**
     * Single path that ends every status effect on this creature: each one expires (restoring
     * attributes, releasing listeners and FX) before the collections are emptied.
     */
    expireStatusEffects() {
        for (const effect of [...this.statusEffects]) {
            effect.expire()
        }

        this.statusEffects.clear()
        this.conditions.clear()
    }

    refreshStats() {
        if (this.isRefreshing) return
        this.isRefreshing = true
        try {
            this.reset()

            this.applyItems()
            this.applyAugments()
            this.applyAuras()
        } finally {
            this.isRefreshing = false
        }
    }

    applyItems() {
        this.items.forEach((item) => item.reapply(this))
    }

    applyAuras() {
        this.auras?.forEach((aura) => aura.tryApply(this))
        this.team?.auras?.forEach((aura) => aura.tryApply(this))
        this.master?.team.auras?.forEach((aura) => aura.tryApply(this))
    }

    applyAugments() {
        const team = this.master?.team || this.team
        team?.augments?.forEach((augment) => augment.applyModifier(this))
    }

    calculateSpeeds() {
        Object.assign(this, computeCreatureSpeeds(this))
    }

    calculateStats() {
        Object.assign(this, computeCreatureStats(this))
        this.calculateSpeeds()
    }

    getLevelMultiplier(min: number, base: number) {
        return Math.max(min, Math.pow(base, this.level - 1))
    }

    startChanneling() {
        this.attackLocked = true
        this.manaLocked = true
        this.moveLocked = true
    }

    stopChanneling() {
        this.attackLocked = false
        this.manaLocked = false
        this.moveLocked = false
    }

    resetUi() {
        this.healthBar.reset()
        this.healthBar.redrawBg()
        this.healthBar.setValue(this.maxHealth, this.maxHealth)
        this.healthBar.setShield(this.shield, this.health, this.maxHealth)
        this.manaBar.reset()
        this.manaBar.setColor(resourceBarColors[this.resourceType])
        this.manaBar.redrawBg()
        this.updateResourceUi()
    }

    setResourceType(resourceType: CreatureResourceType) {
        this.resourceType = resourceType
        this.manaBar?.setColor(resourceBarColors[resourceType])
        this.updateResourceUi()
    }

    protected getCurrentResourceValue(): number {
        if (this.resourceType === "rage") return this.rage
        if (this.resourceType === "energy") return this.energy
        return this.mana
    }

    protected getCurrentResourceMax(): number {
        if (this.resourceType === "rage") return this.maxRage
        if (this.resourceType === "energy") return this.maxEnergy
        return this.maxMana
    }

    protected updateResourceUi() {
        this.manaBar?.setValue(this.getCurrentResourceValue(), this.getCurrentResourceMax())
    }

    spendResource(value: number): boolean {
        if (this.resourceType === "rage") {
            if (this.rage < value) return false
            this.rage = Phaser.Math.Clamp(this.rage - value, 0, this.maxRage)
            this.updateResourceUi()
            return true
        }

        if (this.resourceType === "energy") {
            if (this.energy < value) return false
            this.energy = Phaser.Math.Clamp(this.energy - value, 0, this.maxEnergy)
            this.updateResourceUi()
            return true
        }

        if (this.mana < value) return false
        this.mana = Phaser.Math.Clamp(this.mana - value, 0, this.maxMana)
        this.updateResourceUi()
        return true
    }

    gainRage(rageGained: number) {
        if (this.resourceType !== "rage") return
        this.rage = Phaser.Math.Clamp(this.rage + rageGained, 0, this.maxRage)
        this.updateResourceUi()
    }

    gainEnergy(energyGained: number) {
        if (this.resourceType !== "energy") return
        this.energy = Phaser.Math.Clamp(this.energy + energyGained, 0, this.maxEnergy)
        this.updateResourceUi()
    }

    protected updateHealthUi() {
        this.healthBar.redrawBg()
        this.healthBar.setValue(this.health, this.maxHealth)
        this.healthBar.setShield(this.shield, this.health, this.maxHealth)
    }

    teleportTo(x: number, y: number) {
        this.setPosition(x, y)
        this.body.reset(x, y) // hard-sync body to sprite
        this.emit("move", this, x, y)
        // this.setVelocity(0, 0) // clear any residual velocity
        // this.body.setAcceleration(0) // clear acceleration if used
    }

    dashTo(x: number, y: number, onComplete?: Function, speed = 200) {
        this.scene.tweens.add({
            targets: this,
            duration: speed,
            repeat: 0,
            yoyo: false,
            x: x,
            y: y,
            ease: "Expo.easeOut",
            onComplete: () => {
                this.emit("move", this, x, y)
                try {
                    onComplete?.()
                } catch (error) {}
            },
        })
    }

    pounceToTarget(target: Creature, onComplete?: () => void) {
        const position = target.randomPointAround()
        const distance = Phaser.Math.Distance.Between(this.x, this.y, position.x, position.y)
        const duration = Phaser.Math.Clamp((distance / 1500) * 1000, 90, 220)
        let cleaned = false
        let tween: Phaser.Tweens.Tween | undefined

        const cleanup = () => {
            if (cleaned) return
            cleaned = true

            this.scene.events.off("gamestate", stopPounce)
            this.off("died", stopPounce)
            this.off("destroy", stopPounce)

            if (tween) {
                tween.stop()
                this.scene.tweens.remove(tween)
                tween = undefined
            }
        }

        const stopPounce = () => cleanup()

        this.scene.events.once("gamestate", stopPounce)
        this.once("died", stopPounce)
        this.once("destroy", stopPounce)

        tween = this.scene.tweens.add({
            targets: this,
            x: position.x,
            y: position.y,
            duration,
            ease: "Expo.easeOut",
            onComplete: () => {
                cleanup()
                this.body?.reset(position.x, position.y)
                this.emit("move", this, position.x, position.y)
                onComplete?.()
            },
            onStop: () => cleanup(),
        })
    }

    getPlacement(): "front" | "middle" | "back" | null {
        const grid = this.scene.grid
        if (!grid) return null

        // prefer board coordinates when set; fallback to current position
        const wx = this.boardX > 0 && this.boardY > 0 ? this.boardX : this.x
        const wy = this.boardY > 0 ? this.boardY : this.y
        const cell = grid.worldToCell(wx, wy)
        if (!cell) return null

        // player side if in playerTeam or its minions; otherwise enemy side
        const onPlayerSide = this.scene.playerTeam.contains(this.master || this)

        return grid.getBandForRow(cell.row, onPlayerSide ? "player" : "enemy")
    }

    // to be overriden by characters with placement-based systems
    onPlacementChange() {}

    createAnimations() {
        const visual = CreatureVisualRegistry.get(this.name)
        if (visual) {
            visual.createAnimations(this)
            return
        }

        this.extractAnimationsFromSpritesheet("walking", 104, 9)
        this.extractAnimationsFromSpritesheet("idle", 286, 2)
        this.extractAttackingAnimation()
    }
    // always 4 animations, top > left > down > right
    // 7) 0 - 52: spellcasting
    // 8) 53 - 103: thrusting
    // 9) 286 - 158: walking
    extractAnimationsFromSpritesheet(
        key: string,
        startingFrame: number,
        usedFramesPerRow: number,
        totalFramesPerRow = 13,
        texture = this.name,
        identifier = this.name
    ) {
        const directions: Direction[] = ["up", "left", "down", "right"]
        let currentFrameCount = startingFrame
        const offsetFrames = totalFramesPerRow - usedFramesPerRow
        const animations: Phaser.Animations.Animation[] = []
        const manager = this.scene.anims

        // Shared by every copy of this visual: registered once per action and direction.
        for (const direction of directions) {
            const animation = ensureCreatureAnimation(manager, {
                key: creatureAnimationKey(identifier, key, direction),
                frames: manager.generateFrameNumbers(texture, { start: currentFrameCount, end: currentFrameCount + usedFramesPerRow - 1 }),
                frameRate: usedFramesPerRow + 1,
                repeat: -1,
            })
            currentFrameCount += usedFramesPerRow + offsetFrames
            animations.push(animation)
        }

        return animations
    }

    extractAttackingAnimation() {
        this.extractAnimationsFromSpritesheet("attacking1", 52, 8)
        this.extractAnimationsFromSpritesheet("attacking2", 156, 6)
    }

    randomPointAround(frontOnly = false, backOnly = false) {
        // pick a radius in [min, max]
        const min = 40
        const max = 90
        const r = Phaser.Math.Between(min, max)

        // angle: either full 360° or a cone in front of the current facing
        let ang: number
        if (frontOnly) {
            const facingAngle = this.facing === "right" ? 0 : this.facing === "down" ? Math.PI / 2 : this.facing === "left" ? Math.PI : -Math.PI / 2
            const spread = Math.PI / 3 // ±60°
            ang = Phaser.Math.FloatBetween(facingAngle - spread, facingAngle + spread)
        } else if (backOnly) {
            const facingAngle = this.facing === "right" ? 0 : this.facing === "down" ? Math.PI / 2 : this.facing === "left" ? Math.PI : -Math.PI / 2
            const backAngle = facingAngle + Math.PI // opposite direction
            const spread = Math.PI / 3 // ±60°
            ang = Phaser.Math.FloatBetween(backAngle - spread, backAngle + spread)
        } else {
            ang = Phaser.Math.FloatBetween(0, Math.PI * 2)
        }

        return { x: this.x + Math.cos(ang) * r, y: this.y + Math.sin(ang) * r }
    }

    private auraGlowLifetime?: Lifetime
    /** Requested aura (color/intensity); kept so a preset switch can re-apply it in place. */
    private auraGlowSpec?: { color: number; maxIntensity: number }

    /**
     * Aura glow (boss marker). Its look follows the graphics profile: pulsing, static (no tween)
     * or off. The FX and tween live exactly as long as the creature (or until replaced/removed).
     */
    addGlow(color: number, maxIntensity: number) {
        this.auraGlowSpec = { color, maxIntensity }
        this.applyAuraGlow()
    }

    private applyAuraGlow() {
        this.removeAuraGlowFx()
        const spec = this.auraGlowSpec
        if (!spec || !this.postFX) return

        const mode = graphicsProfileOf(this.scene).glow.bossAura
        if (mode === "off") return

        const glow = this.postFX.addGlow(spec.color, 1, 0)
        glow.outerStrength = 6
        glow.innerStrength = 2
        this.auraGlow = glow

        const lifetime = new Lifetime()
        lifetime.add(() => {
            this.postFX?.remove(glow)
            glow.destroy()
            if (this.auraGlow === glow) this.auraGlow = undefined
        })
        if (mode === "pulse") {
            lifetime.addTween(
                this.scene.tweens.add({
                    targets: glow,
                    outerStrength: { from: 1, to: spec.maxIntensity },
                    innerStrength: { from: 1, to: spec.maxIntensity },
                    duration: 1500,
                    yoyo: true,
                    repeat: -1,
                    ease: "Sine.easeInOut",
                })
            )
        } else {
            const steady = (1 + spec.maxIntensity) / 2
            glow.outerStrength = steady
            glow.innerStrength = steady
        }
        lifetime.bindTo(this, ["destroy"])
        this.auraGlowLifetime = lifetime
    }

    /** Flash glow, attached only during the flash. */
    private flashGlow?: OnDemandGlow
    private savedPipeline?: string
    /** Fallback flash drawn with Graphics (visible in WebGL and Canvas). */
    private flashRing?: FlashRing

    /**
     * Short highlight (augment pick, untargetable phase...). Uses a glow flash when the graphics
     * profile allows post FX, otherwise a ring drawn around the unit so the signal stays readable
     * in every preset and in Canvas.
     */
    glowTemporarily(color: number, intensity: number, duration: number) {
        if (graphicsProfileOf(this.scene).glow.flashGlow && this.postFX) {
            if (!this.flashGlow) this.flashGlow = new OnDemandGlow(this, { color })
            this.flashGlow.setColor(color)

            // avoid doing Lights + Glow at once
            if (!this.savedPipeline) this.savedPipeline = this.getPipelineName() ?? undefined
            this.resetPipeline() // drop Light2D for the flash to halve passes

            const started = this.flashGlow.flash(intensity, duration, () => {
                if (!this.active) return
                this.restoreFlashPipeline()
            })
            if (started) return
            this.restoreFlashPipeline()
        }

        if (!this.scene) return
        if (!this.flashRing) this.flashRing = new FlashRing(this)
        this.flashRing.play(color, duration)
    }

    private restoreFlashPipeline() {
        const pipeline = this.savedPipeline
        this.savedPipeline = undefined
        if (pipeline) this.setPipeline(pipeline)
    }

    removeAuraGlow() {
        this.auraGlowSpec = undefined
        this.removeAuraGlowFx()
    }

    private removeAuraGlowFx() {
        if (this.auraGlowLifetime) {
            this.auraGlowLifetime.dispose()
            this.auraGlowLifetime = undefined
        } else {
            this.auraGlow?.destroy()
        }
        this.auraGlow = undefined
    }

    /**
     * Re-applies the visual-only parts of the creature after a graphics preset switch. Never
     * touches stats or combat state. Subclasses with their own visuals extend it.
     */
    applyGraphicsProfile(profile: GraphicsProfile): void {
        if (this.auraGlowSpec) this.applyAuraGlow()
        if (!profile.glow.flashGlow && this.flashGlow?.attached) {
            this.flashGlow.detach()
            if (this.active) this.restoreFlashPipeline()
        }
    }

    onHealFx() {
        new Heal(this)
    }

    resetMouseEvents() {
        this.clearMouseEvents()
        this.handleMouseEvents()
    }

    /**
     * Removes only the input listeners this creature installed itself (`inputListeners`),
     * never listeners other systems registered on the same events.
     */
    clearMouseEvents() {
        this.inputListeners.dispose()
        this.inputListeners = new Lifetime()
    }

    handleMouseEvents() {
        this.setInteractive({ useHandCursor: true })
        // this.scene.input.enableDebug(this)
    }

    getOppositeDirection(): Direction {
        switch (this.facing) {
            case "down":
                return "up"
            case "up":
                return "down"
            case "left":
                return "right"
            case "right":
                return "left"
        }
    }

    private findEnemyByDistance(closest = true): Creature | undefined {
        const enemyTeam = this.getEnemyTeam()
        const enemies = enemyTeam.getChildren(true, true)
        let chosenEnemy: Creature | undefined = undefined
        let closestEnemyDistance = 0
        for (const enemy of enemies) {
            if (!enemy.active || !enemy.canBeTargeted) {
                continue
            }
            const distance = Phaser.Math.Distance.Between(this.x, this.y, enemy.x, enemy.y)
            if (!chosenEnemy) {
                chosenEnemy = enemy
                closestEnemyDistance = distance
                continue
            }

            if (closest) {
                if (distance < closestEnemyDistance) {
                    chosenEnemy = enemy
                    closestEnemyDistance = distance
                }
            } else {
                if (distance > closestEnemyDistance) {
                    chosenEnemy = enemy
                    closestEnemyDistance = distance
                }
            }
        }

        return chosenEnemy
    }

    getClosestEnemy() {
        return this.findEnemyByDistance(true)
    }

    getFartestEnemy() {
        return this.findEnemyByDistance(false)
    }

    newTarget() {
        this.stopMoving()
        this.idle()

        this.target = this.getClosestEnemy()
        this.updateFacingDirection()
    }

    taunt(target: Creature): void {
        if (!this.active || !this.canBeTargeted || !target.active) return

        target.stopMoving()
        target.target = this
        target.updateFacingDirection()
    }

    idle() {
        this.play(`${this.getAnimationTextureName()}-idle-${this.facing}`, true)
    }

    stopMoving() {
        this.moving = false
        this.setVelocity(0, 0)
    }

    moveToTarget() {
        if (!this.target || !this.target.active) {
            this.target = undefined
            this.idle()
            return
        }

        if (this.moveLocked || this.frozen) return

        const angle = Phaser.Math.Angle.Between(this.x, this.y, this.target.x, this.target.y)

        // Set velocity based on direction
        this.scene.physics.velocityFromAngle(Phaser.Math.RadToDeg(angle), this.speed, this.body?.velocity)
        this.updateFacingDirection()
        this.play(`${this.getAnimationTextureName()}-walking-${this.facing}`, true)
    }

    getEnemyTeam() {
        return this.scene.playerTeam.contains(this.master || this) ? this.scene.enemyTeam : this.scene.playerTeam
    }

    removeFromEnemyTarget(untargetable?: number) {
        for (const enemy of this.getEnemyTeam().getChildren(true)) {
            if (enemy.target === this) {
                enemy.target = undefined
            }
        }

        if (untargetable) {
            this.canBeTargeted = false
            this.scene.scheduleRoundCall(untargetable, () => {
                if (this) this.canBeTargeted = true
            })
        }
    }

    updateFacingDirection() {
        if (!this.target) {
            this.facing = "down"
            return
        }

        const angle = Phaser.Math.Angle.Between(this.x, this.y, this.target.x, this.target.y)

        // Convert angle to degrees (0-360) for easier direction calculation
        const degrees = Phaser.Math.RadToDeg(angle)

        // Determine facing direction based on angle sectors
        if (degrees >= -45 && degrees < 45) {
            this.facing = "right"
        } else if (degrees >= 45 && degrees < 135) {
            this.facing = "down"
        } else if (degrees >= 135 || degrees < -135) {
            this.facing = "left"
        } else {
            this.facing = "up"
        }
    }

    startMoving() {
        this.moving = true
    }

    calculateAttackRange() {
        return this.attackRange * 64
    }

    isInAttackRange(): boolean {
        if (!this.target) return false

        const distance = Phaser.Math.Distance.Between(this.x, this.y, this.target.x, this.target.y)

        return distance <= this.calculateAttackRange()
    }

    // - Prefers straight line if clear
    // - Chooses the side (left/right) with more clearance (shorter, safer detour)
    // - Small separation so units don’t stick together
    avoidOtherCharacters() {
        if (!this.target || this.moveLocked || this.frozen) return

        // ---------------- tuneables ----------------
        const FRONT_PROBE = 56 // how far ahead to check for direct path (px)
        const SIDE_PROBE = 72 // how far we check for detour feelers (px)
        const SIDE_ANGLE = Phaser.Math.DegToRad(45) // feeler spread
        const CLEAR_PAD = 8 // extra safety radius (px)
        const SEP_RANGE = 30 // start separating when closer than this (px)
        const SEP_WEIGHT = 0.6 // how strongly we apply separation (0..1)
        // -------------------------------------------

        const pos = new Phaser.Math.Vector2(this.x, this.y)
        const angToTarget = Phaser.Math.Angle.Between(this.x, this.y, this.target.x, this.target.y)
        const fwd = new Phaser.Math.Vector2(Math.cos(angToTarget), Math.sin(angToTarget))

        // collect potential obstacles (alive, not self, roughly in front)
        const all = [...this.scene.playerTeam.getChildren(true), ...this.scene.enemyTeam.getChildren(true)].filter(
            (c: Creature) => c !== this && c.active
        ) as Creature[]

        // helper: radius for a creature
        const radiusOf = (c: Creature) => (c.body ? Math.max(c.body.width, c.body.height) / 2 : 16)

        // distance from segment p->q to point s (circle center)
        const segDist = (p: Phaser.Math.Vector2, q: Phaser.Math.Vector2, s: Phaser.Math.Vector2) => {
            const pq = q.clone().subtract(p)
            const ps = s.clone().subtract(p)
            const len2 = Math.max(1e-6, pq.lengthSq())
            const t = Phaser.Math.Clamp(ps.dot(pq) / len2, 0, 1)
            const proj = p.clone().add(pq.scale(t))
            return proj.distance(s)
        }

        // returns "clearance score" along a ray; >0 means clear by that many px (min over obstacles)
        const clearanceScore = (angle: number, probeDist: number) => {
            const dir = new Phaser.Math.Vector2(Math.cos(angle), Math.sin(angle))
            const to = pos.clone().add(dir.scale(probeDist))
            let minClear = Number.POSITIVE_INFINITY
            let any = false

            for (const o of all) {
                // only consider obstacles roughly in front (avoid weird back detours)
                const toO = new Phaser.Math.Vector2(o.x - this.x, o.y - this.y)
                if (toO.dot(dir) < -8) continue

                const d = segDist(pos, to, new Phaser.Math.Vector2(o.x, o.y))
                const needed = radiusOf(o) + CLEAR_PAD
                const clear = d - needed
                if (clear < minClear) minClear = clear
                any = true
            }

            return any ? minClear : probeDist // if no obstacles, pretend fully clear
        }

        // 1) try straight path first
        const straightClear = clearanceScore(angToTarget, FRONT_PROBE)
        if (straightClear > 0) {
            const vel = fwd.scale(this.speed)
            this.setVelocity(vel.x, vel.y)
            this.updateFacingDirection()
            this.play(`${this.getAnimationTextureName()}-walking-${this.facing}`, true)
            return
        }

        // 2) evaluate left/right detours; choose the side with more clearance
        const leftAng = angToTarget - SIDE_ANGLE
        const rightAng = angToTarget + SIDE_ANGLE
        const leftScore = clearanceScore(leftAng, SIDE_PROBE)
        const rightScore = clearanceScore(rightAng, SIDE_PROBE)

        let steerAng: number
        if (leftScore === rightScore) {
            // tie-breaker: smaller turn from current heading (reduces “long” detours)
            const curVelAng = this.body?.velocity?.angle() ?? angToTarget
            const dl = Math.abs(Phaser.Math.Angle.Wrap(leftAng - curVelAng))
            const dr = Math.abs(Phaser.Math.Angle.Wrap(rightAng - curVelAng))
            steerAng = dl <= dr ? leftAng : rightAng
        } else {
            steerAng = leftScore > rightScore ? leftAng : rightAng
        }

        // 3) build desired velocity toward chosen steer angle
        const steer = new Phaser.Math.Vector2(Math.cos(steerAng), Math.sin(steerAng)).scale(this.speed)

        // 4) add a bit of separation to avoid clumping (local repulsion)
        const sep = new Phaser.Math.Vector2()
        for (const o of all) {
            const to = new Phaser.Math.Vector2(this.x - o.x, this.y - o.y)
            const d = to.length()
            if (d > 1 && d < SEP_RANGE) {
                sep.add(to.scale((SEP_RANGE - d) / SEP_RANGE / d))
            }
        }
        if (sep.lengthSq() > 0) {
            sep.normalize().scale(this.speed * SEP_WEIGHT)
            steer.add(sep)
        }

        this.setVelocity(steer.x, steer.y)
        this.updateFacingDirection()
        this.play(`${this.getAnimationTextureName()}-walking-${this.facing}`, true)
    }

    startCastingAbility() {
        this.mana = 0
        this.manaBar.setValue(this.mana, this.maxMana)

        const didCast = this.castAbility()
        if (didCast === false) return

        this.emit("cast")
    }

    castAbility(rawMultiplier = 1): boolean | void {
        void rawMultiplier
        // each character and monster will have it's own
    }

    // current attack speed used in combat, can be overriden for "locked" attack speed characters
    getAttackingSpeed() {
        return this.attackSpeed
    }

    /** Local animation of this sprite, or the shared one registered for its visual. */
    getAnimation(key: string): Phaser.Animations.Animation | undefined {
        return this.anims.get(key) ?? (this.scene.anims.exists(key) ? this.scene.anims.get(key) : undefined)
    }

    onAnimationFrame(key: string, executeOnFrame: number, callback: Function, onCleanup?: Function, override?: boolean) {
        const anim = this.getAnimation(key)
        if (!anim) {
            // A missing animation must not leave the unit stuck mid-attack.
            console.warn(`Missing creature animation: ${key}`)
            callback()
            onCleanup?.()
            return
        }

        const onUpdate = (animation: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
            if (animation.key !== key) return

            if (frame.index === executeOnFrame) {
                callback()
            }
        }

        this.on("animationupdate", onUpdate)

        this.play({ key: key, frameRate: anim.frames.length * this.getAttackingSpeed(), repeat: 0 }, !override)

        const cleanup = () => {
            this.off("animationupdate", onUpdate)
            onCleanup?.()
        }
        this.once("animationcomplete", cleanup)
        this.once("animationstop", cleanup)
    }

    getAttackingAnimation() {
        const spriteVariant = Phaser.Math.RND.weightedPick([1, 2])
        return `attacking${spriteVariant}`
    }

    setAttackAnimationImpactFrame(animation: string, frame: number): void {
        this.attackAnimationImpactFrames.set(animation, frame)
    }

    getAttackAnimationImpactFrame(animation: string): number {
        return this.attackAnimationImpactFrames.get(animation) ?? this.attackAnimationImpactFrame
    }

    getAnimationTextureName() {
        return this.name
    }

    startAttack() {
        if (this.attacking || this.casting || !this.target?.active || this.attackLocked || this.frozen) {
            return
        }

        this.updateFacingDirection()
        this.attacking = true
        const attackingAnimation = this.getAttackingAnimation()
        const animationKey = `${this.getAnimationTextureName()}-${attackingAnimation}-${this.facing}`

        this.onAnimationFrame(
            animationKey,
            this.getAttackAnimationImpactFrame(attackingAnimation),
            () => this.landAttack(),
            () => (this.attacking = false)
        )
    }

    landAttack() {
        this.onAttackLand("normal")
    }

    tryCrit(bonus = 0) {
        return RNG.chance() <= this.critChance + bonus
    }

    calculateDamage(rawValue: number, forceCrit = false) {
        const crit = forceCrit || this.tryCrit()
        let multiplier = 0

        if (crit) {
            multiplier += this.critDamageMultiplier
        }

        const value = rawValue * Phaser.Math.FloatBetween(this.minDamageMultiplier, this.maxDamageMultiplier)
        return { value: value * Math.max(1, multiplier), crit }
    }

    onAttackLand(damagetype: DamageType, target?: Creature, attackDamage?: number) {
        const victim = target ?? this.target
        const bonusDamage = this.consumeAttackBonuses(victim)
        if (!victim?.active) return bonusDamage

        const { value: damage, crit: isCrit } = this.calculateDamage(attackDamage || this.attackDamage)

        victim.takeDamage(damage, this, damagetype, isCrit)
        this.onHit(victim)
        return damage + bonusDamage
    }

    /** Fires every armed bonus once (the landing attack consumes them, even on a missing victim). */
    private consumeAttackBonuses(victim: Creature | undefined) {
        if (this.pendingAttackBonuses.size === 0) return 0

        const bonuses = Array.from(this.pendingAttackBonuses.values())
        this.pendingAttackBonuses.clear()

        let total = 0
        for (const bonus of bonuses) {
            if (victim?.active) total += bonus(victim)
        }
        return total
    }

    onHit(target = this.target) {
        target?.gainMana(target.manaOnHit)
        this.gainMana(this.manaPerAttack)
        this.emit("afterAttack", target)
    }

    gainShield(value: number, plot?: { healer: Creature; source: string }) {
        if (this.isOutOfBattle()) return

        this.shield = Phaser.Math.Clamp(this.shield + value, 0, this.maxHealth)
        this.healthBar.setShield(this.shield, this.health, this.maxHealth)

        if (plot) {
            if (plot.healer.team === this.scene.playerTeam || plot.healer.team === this.scene.playerTeam.minions) {
                this.scene.playerTeam.damageChart.plotHealing(plot.healer, value, "shielded", plot.source)
            }
        }

        this.emit("gain-shield", value, plot?.healer)
    }

    /**
     * Removes shield directly (not through damage). Emits `shield-broken` when
     * the shield is fully depleted, matching the normal shield consumption flow.
     */
    loseShield(value: number) {
        if (!this.active || value <= 0 || this.shield <= 0) return

        this.shield = Math.max(0, this.shield - value)
        this.healthBar?.setShield(this.shield, this.health, this.maxHealth)

        if (this.shield === 0) {
            this.emit("shield-broken")
        }
    }

    heal(value: number, plot?: { healer: Creature; source: string }) {
        if (!this.active || this.isOutOfBattle()) return

        const beforeHealingHealth = this.health
        this.health = Math.min(this.maxHealth, this.health + value)
        this.healthBar.setValue(this.health, this.maxHealth)
        const healedValue = this.health - beforeHealingHealth

        if (plot) {
            if (plot.healer.team === this.scene.playerTeam || plot.healer.team === this.scene.playerTeam.minions) {
                this.scene.playerTeam.damageChart.plotHealing(plot.healer, healedValue, "healed", plot.source)
            }

            this.emit("healed", healedValue, plot.healer)
        }
    }

    /** Between battles no leftover callback may damage, heal or shield a creature. */
    isOutOfBattle() {
        return this.scene?.state === "idle"
    }

    takeDamage(damage: number, attacker: Creature, type: DamageType, crit = false, emit = true, source = "Attack") {
        if (this.isOutOfBattle()) return 0

        const incomingDamage = damage
        const resistanceMultiplier = 1 - this.armor / 100
        let finalDamage = type === "true" ? damage : Math.max(0, incomingDamage * resistanceMultiplier)

        if (finalDamage <= 0) {
            type = "block"
        }

        try {
            showDamageText(this.scene, this.x, this.y, Math.round(finalDamage), { crit, type })
            if (finalDamage > 0 && (attacker.team === this.scene.playerTeam || attacker.team === this.scene.playerTeam.minions)) {
                const sourceName = attacker.team === this.scene.playerTeam.minions ? `${attacker.name.replace("_", " ")}: ${source}` : source
                this.scene.playerTeam.damageChart.plotDamage(attacker.master || attacker, finalDamage, type, sourceName)
            }
        } catch (error) {}

        let hpDamage = Math.max(0, finalDamage)
        let absorbed = 0

        if (this.shield > 0 && hpDamage > 0) {
            absorbed = Math.min(this.shield, hpDamage)
            this.shield -= absorbed // consume shield
            hpDamage -= absorbed // remainder hits HP

            if (this.shield === 0) {
                this.emit("shield-broken")
            }
        }

        // HP update
        this.health -= hpDamage
        this.healthBar.setValue(this.health, this.maxHealth)
        this.healthBar.setShield(this.shield, this.health, this.maxHealth)

        this.scene.onHitFx(type, this.x, this.y, this)

        if (attacker?.lifesteal > 0 && finalDamage > 0) {
            attacker.heal(finalDamage * (attacker.lifesteal / 100), { healer: attacker, source: "Lifesteal" })
        }

        if (this.health <= 0) {
            this.die()
            attacker.emit("kill", this)
            return finalDamage
        }

        if (emit) {
            attacker.emit("dealt-damage", this, finalDamage, type, source)
            this.emit("damage-taken", finalDamage, attacker)

            if (crit) {
                attacker.emit("dealt-damage-crit", this, finalDamage)
            }
        }

        if (finalDamage > 0 && this.resourceType === "rage") {
            this.gainRage(calculateRageFromDamageTaken(finalDamage, this.maxHealth, this.maxRage))
        }

        return finalDamage
    }

    onNormalHit() {
        burstBlood(this.scene, this.x, this.y)
    }

    revive() {
        this.health = 1
        this.active = true
        this.heal(1)
        this.updateDepth()
        this.setRotation(0)
        this.resetUi()
    }

    die() {
        if (this.facing === "left" || this.facing === "up") {
            this.facing = "left"
            this.setRotation(1.571)
        }

        if (this.facing === "right" || this.facing === "down") {
            this.facing = "right"
            this.setRotation(-1.571)
        }

        this.expireStatusEffects()
        this.stopMoving()
        this.idle()
        this.anims.stop()
        this.active = false
        this.setDepth(this.depth - 1)
        this.onDieFx()
        this.healthBar.fadeOut()
        this.manaBar.fadeOut()

        this.team.emit("died", this)
        this.emit("died")
        this.wipeCheck()
    }

    wipeCheck() {
        if (this.team.isWiped()) {
            if (this.master) {
                if (this.master.team.isWiped()) {
                    this.scene.finishRound()
                }
            } else {
                this.scene.finishRound()
            }
        }
    }

    onDieFx() {
        const poolSize = Phaser.Math.FloatBetween(0.3, 0.8)

        const bloodPool = new Phaser.GameObjects.Image(this.scene, this.x, this.y + 10, "blood")
        this.scene.perRoundFx.add(bloodPool, true)

        bloodPool
            .setDepth(this.depth - 1)
            .setScale(poolSize)
            .setAlpha(0)
            .setRotation(Phaser.Math.FloatBetween(0, 2 * 3.14))
        bloodPool.setPipeline("Light2D")
        bloodPool.state = this.scene.floor

        this.scene.tweens.add({
            targets: bloodPool,
            alpha: 0.95,
            duration: Phaser.Math.FloatBetween(500, 1000),
            ease: "Sine.easeIn",
        })
    }

    gainMana(manaGained: number) {
        if (this.resourceType !== "mana") return
        if (this.manaLocked) return

        this.mana = Phaser.Math.Clamp(this.mana + manaGained, 0, this.maxMana)
        this.manaBar?.setValue(this.mana, this.maxMana)

        if (this.mana === this.maxMana && !this.casting && !this.frozen) {
            this.startCastingAbility()
        }
    }

    regenMana(delta: number) {
        if (this.casting) return
        if (this.resourceType !== "mana") return

        this.gainMana(calculateResourceRegen(this.manaPerSecond, delta))
    }

    regenEnergy(delta: number) {
        if (this.resourceType !== "energy") return
        if (this.casting) return

        this.gainEnergy(calculateResourceRegen(this.energyPerSecond, delta))
    }

    getMissingHealthFraction() {
        if (this.maxHealth <= 0) return 1
        // 1 at full HP → 2 at 0 HP
        const missingHealthPercent = this.health / this.maxHealth
        return missingHealthPercent
    }

    /**
     * Combination preview for dropping `item` here. It uses the same transfer plan as
     * the drop, so the tooltip only announces combinations that will happen.
     */
    getMergeResult(item: Item) {
        const plan = planItemTransfer<Item>(item, item.user, this, this.itemTransferRules())
        if (plan.kind !== "merge") return

        const mergeResult = Item.getMergeResult([item, plan.component])
        if (mergeResult) return { component: plan.component, result: mergeResult }
    }

    /** Item rules shared by the combination preview and the actual transfer. */
    private itemTransferRules(fromThiefsGloves = false): ItemTransferRules<Item> {
        return {
            isComponent: (candidate) => ItemRegistry.isComponent(candidate),
            isThiefsGloves: (candidate) => Item.isThiefsGloves(candidate),
            isThiefsGlovesKey: (key) => Item.isThiefsGlovesKey(key),
            combine: (first, second) => ItemRegistry.getCombinationResult([first, second]),
            ignoreThiefsGlovesRestriction: fromThiefsGloves,
        }
    }

    hasThiefsGloves() {
        for (const item of this.items) {
            if (Item.isThiefsGloves(item)) {
                return true
            }
        }

        return false
    }

    /**
     * Equips `item` on this creature, wherever it currently is (backpack, another
     * creature or nowhere). The transfer is planned before anything is consumed: a
     * refused item stays exactly where it was, and a combination removes each
     * component once and creates a single result here.
     */
    equipItem(item: Item, fromThiefsGloves = false): Item | undefined {
        const source = item.user
        const plan = planItemTransfer<Item>(item, source, this, this.itemTransferRules(fromThiefsGloves))

        const owned = applyItemTransfer<Item>(item, source, this, plan, {
            bag: this.scene.availableItems,
            createItem: (key) => ItemRegistry.create(key, this.scene),
            destroyItem: (consumed) => consumed.sprite.destroy(true),
            refresh: !fromThiefsGloves,
        })

        if (plan.kind === "merge") Item.resetTooltip()

        return owned
    }

    /** Player intent: equip or combine an item. Ignored outside the preparation phase. */
    requestEquip(item: Item): Item | undefined {
        if (!this.scene.canRearrangeItems()) return undefined

        return this.equipItem(item)
    }

    /** Player intent: send an equipped item back to the backpack. Ignored during combat. */
    requestUnequip(item: Item, deposit?: ItemDeposit): boolean {
        if (!this.scene.canRearrangeItems() || !this.items.has(item)) return false

        this.unequipItem(item, false, deposit)
        return true
    }

    /** Takes ownership of the item, keeping a single movement listener for it. */
    attachItem(item: Item) {
        this.items.add(item)
        item.user = this

        this.off("move", item.syncPosition, item)
        this.on("move", item.syncPosition, item)
        item.snapToCreature(this)
    }

    /**
     * Removes the item and undoes its effects without sending it anywhere: used to
     * move it to another owner or to consume it in a combination.
     */
    detachItem(item: Item) {
        this.items.delete(item)
        item.user = undefined
        item.removeFrom(this)

        this.off("move", item.syncPosition, item)
        this.items.forEach((item) => item.syncPosition(this))
    }

    /**
     * Removes the item from this creature. `deposit` carries the visual context of the
     * transfer: subclasses that own the player backpack (`Character`) forward it so the
     * item flies in from the right spot, the others ignore it.
     */
    unequipItem(item: Item, silent = false, _deposit?: ItemDeposit) {
        this.detachItem(item)

        if (!silent && !this.isRefreshing) this.refreshStats()
    }

    addStatPercent(stat: AttributeStatus, percent: number) {
        const baseValue = this[stat]
        this[stat] += (baseValue * percent) / 100
    }

    addStatValue(stat: AttributeStatus, value: number) {
        this[stat] += value
    }

    private getCreaturesInNeighborCells(group: CreatureGroup, includeCurrentCell = false) {
        const grid = this.scene.grid
        const cell = grid.worldToCell(this.x, this.y)
        if (!cell) return []

        const creatures: Creature[] = []
        for (const creature of group.getChildren(true, true)) {
            if (creature === this) continue

            const creatureCell = grid.worldToCell(creature.x, creature.y)
            if (!creatureCell) continue

            const colDistance = Math.abs(creatureCell.col - cell.col)
            const rowDistance = Math.abs(creatureCell.row - cell.row)
            if (colDistance > 1 || rowDistance > 1) continue
            if (!includeCurrentCell && colDistance === 0 && rowDistance === 0) continue

            creatures.push(creature)
        }

        return creatures
    }

    getAdjacentAllies() {
        return this.getCreaturesInNeighborCells(this.team)
    }

    getAdjacentEnemies(includeCurrentCell = false) {
        return this.getCreaturesInNeighborCells(this.getEnemyTeam(), includeCurrentCell)
    }

    getEnemiesInRange(range: number) {
        const enemyTeam = this.getEnemyTeam()
        const enemies = enemyTeam.getChildren(true, true)
        const inRange: Creature[] = []

        for (const enemy of enemies) {
            if (!enemy.active) continue

            const distance = Phaser.Math.Distance.Between(this.x, this.y, enemy.x, enemy.y)
            if (distance <= range) {
                inRange.push(enemy)
            }
        }

        return inRange
    }

    getAlliesInRange(range: number) {
        const allies = this.team.getChildren(true, true)
        const inRange: Creature[] = []

        for (const ally of allies) {
            if (!ally.active || ally === this) continue

            const distance = Phaser.Math.Distance.Between(this.x, this.y, ally.x, ally.y)
            if (distance <= range) {
                inRange.push(ally)
            }
        }

        return inRange
    }

    addAura(aura: Aura) {
        this.auras.add(aura)
        aura.tryApply(this)
    }

    removeAura(aura: Aura) {
        aura.removeFrom(this)
        this.auras.delete(aura)
    }

    /** Undoes every modifier still applied (items, auras) when the creature goes away. */
    protected releaseModifiers() {
        this.items?.forEach((item) => item.removeFrom(this))
        this.auras?.forEach((aura) => aura.removeFrom(this))
    }

    /** Releases every modifier resource exactly once, before Phaser drops the object. */
    override destroy(fromScene?: boolean): void {
        // Phaser ignores a second destroy (the scene is gone by then): so do we.
        if (this.scene) {
            this.releaseModifiers()
            this.resourceScopes?.releaseAll()
        }
        super.destroy(fromScene)
    }

    destroyUi() {
        this.healthBar.destroy()
        this.manaBar.destroy()
    }

    updateDepth() {
        const currentRow = this.scene.grid.worldToCell(this.x, this.y)?.row
        if (currentRow && this.active) {
            this.setDepth(currentRow)
        }
    }

    selfUpdate(delta: number) {
        if (this.health <= 0 && this.active) {
            this.die()
            return
        }

        this.updateDepth()
        this.regenMana(delta)
        this.regenEnergy(delta)

        for (const effect of this.statusEffects) {
            effect.update(delta)
        }
    }

    withTargetUpdate() {
        if (!this.target?.active) {
            this.newTarget()
            return
        }

        if (this.isInAttackRange()) {
            this.stopMoving()
            this.startAttack()
        } else {
            if (!this.attacking && !this.moveLocked && !this.frozen) {
                this.moveToTarget()
                this.avoidOtherCharacters()
                this.emit("move", this)
            }
        }
    }

    updateCharUi() {
        this.healthBar.updatePosition()
        this.manaBar.updatePosition()
    }

    override update(time: number, delta: number): void {
        void time
        this.updateCharUi()

        if (this.scene.state === "idle") {
            return
        }

        if (this.target) {
            this.withTargetUpdate()
        } else {
            this.newTarget()
        }

        this.selfUpdate(delta)
    }
}
