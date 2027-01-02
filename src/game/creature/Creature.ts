// src/game/creature/Creature.ts
import { profile as audioProfile } from "../systems/Audio/CombatAudioProfiles"
import Phaser from "phaser"
import { Game } from "../scenes/Game"
import { DamageType } from "../ui/DamageNumbers"
import { CreatureGroup } from "./CreatureGroup"
import { Heal } from "../fx/Heal"
import { burstBlood } from "../fx/Blood"
import { BloodPoolFx } from '../fx/BloodPoolFx'
import { StatusEffect } from "../objects/StatusEffect/StatusEffect"
import { ConditionLedger } from "../objects/StatusEffect/ConditionLedger"
import { Item } from "../systems/Items/Item"
import type { ItemDeposit } from "../systems/Items/ItemDeposit"
import { bodyExtentsOf, clampBodyInsideArena } from "../systems/Movement/ArenaBounds"
import { Aura } from "../systems/Aura/Aura"
import { calculateResourceRegen } from "./CreatureResources"
import { CreatureVisualRegistry } from "./visual/CreatureVisualRegistry"
import { feetAnchor } from "./visual/FeetAnchor"
import { Lifetime } from "../tools/Lifetime"
import { AvoidanceController, headingOf, obstacleRadius, SteeringResult } from "./CreatureSteering"
import { legacyAvoidance } from "./LegacyAvoidance"
import { combatNow } from "../systems/CombatClock"
import type { GraphicsProfile } from "../systems/Graphics/GraphicsQuality"
import { ResourceScopes } from "../tools/ResourceScopes"
import { resolveCreatureProfile, type CreatureProfileOverrides } from "./CreatureProfile"
import { CreatureAttributes } from "./components/CreatureAttributes"
import { CreatureEquipment } from "./components/CreatureEquipment"
import { CreatureStatus } from "./components/CreatureStatus"
import { CreatureTargeting } from "./components/CreatureTargeting"
import { CreatureCombat, type HealingPlot } from "./components/CreatureCombat"
import type { DamageOrigin } from "./components/CreatureDamage"
import { CreatureAnimator } from "./components/CreatureAnimator"
import { CreatureHud } from "./components/CreatureHud"
import { CreatureGlow } from "./components/CreatureGlow"
import { deathPose, facingFromAngle, oppositeDirection, type Direction } from "./components/CreatureFacing"

export type { Direction } from "./components/CreatureFacing"
export type CreatureResourceType = "mana" | "rage" | "energy"
export type DamageEvents = boolean | "received-only"
export type CastPositions = Map<Creature, { x: number; y: number }>
/** Share of the walking speed a webbed unit keeps (same slow as the Adventure). */
export const WEB_SPEED_FACTOR = 0.4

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

/**
 * Base of every combatant. Its public methods are the stable entry points used by the
 * subclasses, items, traits, auras and FX; the work is done by the components below, which
 * call back into the creature for every overridable step. The state other classes read or
 * write (stats, locks, target, facing, shield, items, status effects, auras, armed bonuses)
 * stays on the creature; each component is created on first use.
 *
 * - `attributes`: round stats, the refresh pass, aura and augment layers;
 * - `equipment`: equipped items and transfers;
 * - `status`: status effects and condition ledger;
 * - `targeting`: enemy team, target choice, range and area queries;
 * - `combat`: attack start and impact, damage taken, healing and shields;
 * - `animator`: shared animations and one-shot plays;
 * - `hud`: health and resource bars;
 * - `glow`: aura glow and flash.
 *
 * Movement (avoidance, teleport, dash, pounce) and resources (mana, rage, energy) stay here,
 * on the shared steering and resource services.
 */
export class Creature extends Phaser.Physics.Arcade.Sprite {
    adventureCombat?: import('../systems/Adventure/AdventureCombatState').AdventureCombatState
    stance?: import('../systems/Adventure/Heroes/AdventureA08').Stance
    control?: {
        readonly encounterId?: string
        readonly encounterGroup?: string
        readonly engaged?: boolean
        ritesCandidate?(target: Creature): boolean
        ritesPath?(point: {x:number;y:number}): boolean
        cancelPendingAttack?(): void
        bossDamage?: import('../tools/RecountLedger').RecountLedger
        warning?:import('../systems/Adventure/Expedition/AdventureStrike').Strike
        approach?(unit:Creature, target:Creature):void
        canPull?(unit:Creature, point:{x:number;y:number}):boolean
        flightWaypoint?(goal: Creature): { x: number; y: number } | undefined
        canDiveTo?(goal: Creature): boolean
        provoke?(unit:Creature):void
        offensive?(unit:Creature):boolean
        destination?: {x:number;y:number}
        motion?: import('../systems/Adventure/Heroes/AdventureDisplacement').AdventureDisplacement
        local?(target:Creature):boolean
        decide(): void
        obstacles?:import("../systems/Adventure/AdventureGeometry").Obstacles
        legionAim?():{x:number;y:number}|undefined
        canCast(): boolean
        guardClear?(guard: Creature, point: {x:number;y:number}): boolean
        /** Whether the unit may gain mana now (regeneration and contact); absent means always. */
        canGainMana?(): boolean
        validFollowUp?(target: Creature): boolean
        beginAttack(target: Creature): () => void
        clearLine(from: { x: number; y: number }, to: { x: number; y: number }): boolean
        wallContact(body: import('../systems/Adventure/AdventureFlight').FlightBody, victim?: Phaser.Physics.Arcade.Body): import("../systems/Adventure/AdventureFlight").WallContact | undefined
    }
    facing: Direction = "down"
    target?: Creature
    priorityTarget?: Creature
    moving: boolean = true
    attacking: boolean = false
    casting = false
    avoidanceRange = 64
    id: string
    team: CreatureGroup
    attackAnimationImpactFrame = 5
    /** Ground row of the current visual's frames (rig atlas `meta.feet.y`). */
    visualFeetRow?: number
    minDamageMultiplier = 0.8
    maxDamageMultiplier = 1.2
    statusEffects = new Set<StatusEffect>()
    conditions = new ConditionLedger<keyof Creature>()
    items = new Set<Item>()
    /** Species reaction after a telegraphed boss strike completes in either mode. */
    onBossStrike?(): void
    army?: import('./classes/serginho/ShadowArmy').ShadowArmy
    royalShadow?: import('./classes/serginho/ShadowBinding').ShadowBinding
    shadowSummoner?: Creature
    bossRoot?: Creature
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
    get attackDamage() {
        return this.attributes.damage.effective
    }

    /** For conversions and form snapshots only. Combat and presentation read attackDamage. */
    get unamplifiedAttackDamage() {
        return this.attributes.damage.subtotal
    }

    set unamplifiedAttackDamage(value: number) {
        this.attributes.damage.subtotal = value
    }
    attackRange = 0
    get abilityPower(): number {
        return this.attributes.power.effective
    }
    maxMana = 0
    manaPerSecond = 0
    manaPerAttack = 0
    /** incremental, base + x + y */
    armor = 0
    /** Fraction of the victim's armor ignored by this creature's damage. */
    armorPenetration = 0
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
    rooted=false
    webbed=false
    recoverUntil=0
    moveLocked = false
    private frozenState = false
    private previousMotion?: { moves: boolean; immovable: boolean }

    get frozen() {
        return this.frozenState === true
    }

    set frozen(value: boolean) {
        if (this.frozen === value) return
        this.frozenState = value
        if (value) {
            this.animator.freeze()
            this.emit("frozen")
            this.onFrozen()
            if (this.body) {
                this.previousMotion = { moves: this.body.moves, immovable: this.body.immovable }
                this.stopMoving()
                // Interrupting an ability may have returned the sprite to its origin.
                this.body.reset(this.x, this.y)
                this.body.moves = false
                this.body.immovable = true
            }
        } else {
            if (this.body && this.previousMotion) Object.assign(this.body, this.previousMotion)
            this.previousMotion = undefined
            this.anims?.stop?.()
            this.onThawed()
            if (this.active && this.health > 0 && this.scene?.state === "fighting") this.idle()
        }
        this.markMovedOutsidePhysics()
    }

    protected onFrozen(): void {}
    protected onThawed(): void {}

    /** True while a refresh pass runs (items and traits skip nested refreshes). */
    isRefreshing = false

    boardX = 0
    boardY = 0

    shield = 0

    abilityName!: string

    declare scene: Game
    declare body: Phaser.Physics.Arcade.Body

    // Avoidance scratch and cadence, reused every frame (see CreatureSteering / CombatProximity).
    private readonly avoidanceNeighbors: Creature[] = []
    private readonly avoidance = new AvoidanceController()

    effectPool: Phaser.GameObjects.Particles.ParticleEmitter[] = []
    activeEffects: Set<Phaser.GameObjects.Particles.ParticleEmitter> = new Set()
    particles?: Phaser.GameObjects.Particles.ParticleEmitter

    /** Health and resource bars, created with the sprite and released once by `destroy`. */
    hud?: CreatureHud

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
    private disposed = false

    // Components, created on first use (also by hooks that run while constructing).
    private attributesComponent?: CreatureAttributes
    private equipmentComponent?: CreatureEquipment
    private statusComponent?: CreatureStatus
    private targetingComponent?: CreatureTargeting
    private combatComponent?: CreatureCombat
    private animatorComponent?: CreatureAnimator
    private glowComponent?: CreatureGlow

    /** Round stats, refresh pass, aura and augment layers. */
    get attributes(): CreatureAttributes {
        return (this.attributesComponent ??= new CreatureAttributes(this))
    }

    /** Equipped items and item transfers. */
    get equipment(): CreatureEquipment {
        return (this.equipmentComponent ??= new CreatureEquipment(this))
    }

    /** Ending and advancing status effects. */
    get status(): CreatureStatus {
        return (this.statusComponent ??= new CreatureStatus(this))
    }

    /** Enemy team, target choice, attack range and area queries. */
    get targeting(): CreatureTargeting {
        return (this.targetingComponent ??= new CreatureTargeting(this))
    }

    /** Attack start and impact, damage taken, healing and shields. */
    get combat(): CreatureCombat {
        return (this.combatComponent ??= new CreatureCombat(this))
    }

    /** Shared animations, looping and one-shot plays, impact frames. */
    get animator(): CreatureAnimator {
        return (this.animatorComponent ??= new CreatureAnimator(this))
    }

    /** Aura glow and flash. */
    get glow(): CreatureGlow {
        return (this.glowComponent ??= new CreatureGlow(this))
    }

    constructor(scene: Game, name: string, id: string) {
        const visual = CreatureVisualRegistry.get(name)
        if (!visual) throw new Error(`Missing creature visual: ${name}`)
        super(scene, -1000, -1000, visual.textureKey, visual.initialFrame)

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
        this.hud = new CreatureHud(this)

        this.setPipeline("Light2D")
    }

    get auraGlow(): Phaser.FX.Glow | undefined {
        return this.glowComponent?.auraGlow
    }

    // ---- stats and refresh ----

    /** Multiplicative trait contribution, independent of the current form and growth. */
    traitScale = 1

    reset() {
        // Effects end before the stats are rebuilt, so their restorations never overwrite fresh values.
        this.expireStatusEffects()
        this.calculateStats()
        this.traitScale = 1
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
        this.equipment.syncPositions()
        this.canBeTargeted = true

        this.target = undefined
        this.markMovedOutsidePhysics()
    }

    /** Collision radius used by the other units' avoidance. */
    get avoidanceRadius(): number {
        return obstacleRadius(this.body)
    }

    /**
     * The unit changed position or presence outside the physics step (teleport, dash,
     * pounce, death, revive, reset): neighbors are re-indexed and its own avoidance
     * decision is taken again on its next move.
     */
    markMovedOutsidePhysics() {
        this.avoidance.markMoved()
        this.scene?.combatProximity?.invalidate()
    }

    /** Single path that ends every status effect on this creature (see `CreatureStatus`). */
    expireStatusEffects() {
        this.status.expireAll()
    }

    refreshStats() {
        this.attributes.refresh(() => {
            this.reset()

            this.applyItems()
            this.applyAugments()
            this.applyAuras()
        })
    }

    applyItems() {
        this.equipment.reapplyAll()
    }

    applyAuras() {
        this.attributes.applyAuras()
    }

    applyAugments() {
        this.attributes.applyAugments()
    }

    calculateSpeeds() {
        this.attributes.calculateSpeeds()
    }

    calculateStats() {
        this.attributes.calculateStats()
        this.calculateSpeeds()
    }

    getLevelMultiplier(min: number, base: number) {
        return this.attributes.levelMultiplier(min, base)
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

    addStatPercent(stat: AttributeStatus, percent: number) {
        this.attributes.addPercent(stat, percent)
    }

    addStatValue(stat: AttributeStatus, value: number) {
        this.attributes.addValue(stat, value)
    }

    /** Growth that survives form changes until the next stat rebuild. */
    applyCombatGrowth(bonuses: readonly { stat: AttributeStatus; extra: number }[], scaleMultiplier: number) {
        for (const { stat, extra } of bonuses) this.addStatValue(stat, extra)
        this.setScale(this.scale * scaleMultiplier)
    }

    addAura(aura: Aura) {
        this.attributes.addAura(aura)
    }

    removeAura(aura: Aura) {
        this.attributes.removeAura(aura)
    }

    // ---- resources (mana, rage, energy) ----

    resetUi() {
        this.hud?.reset({ type: this.resourceType, value: this.getCurrentResourceValue(), max: this.getCurrentResourceMax() })
    }

    setResourceType(resourceType: CreatureResourceType) {
        this.resourceType = resourceType
        this.hud?.setResourceType(resourceType)
        this.updateResourceUi()
    }

    getCurrentResourceValue(): number {
        if (this.resourceType === "rage") return this.rage
        if (this.resourceType === "energy") return this.energy
        return this.mana
    }

    getCurrentResourceMax(): number {
        if (this.resourceType === "rage") return this.maxRage
        if (this.resourceType === "energy") return this.maxEnergy
        return this.maxMana
    }

    protected updateResourceUi() {
        this.hud?.showResource(this.getCurrentResourceValue(), this.getCurrentResourceMax())
    }

    spendResource(value: number): boolean {
        if (this.frozen) return false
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
        if (this.frozen) return
        if (this.resourceType !== "energy") return
        this.energy = Phaser.Math.Clamp(this.energy + energyGained, 0, this.maxEnergy)
        this.updateResourceUi()
    }

    gainMana(manaGained: number) {
        if (this.frozen) return
        if (this.resourceType !== "mana") return
        if (this.manaLocked) return
        if (this.control?.canGainMana?.() === false) return

        this.mana = Phaser.Math.Clamp(this.mana + manaGained, 0, this.maxMana)
        this.hud?.showResource(this.mana, this.maxMana)

        this.tryFullManaCast()
    }

    private tryFullManaCast() {
        if (this.active && this.health > 0 && this.maxMana > 0 && this.mana === this.maxMana && !this.casting && this.scene.state === "fighting") {
            this.startCastingAbility()
        }
    }

    regenMana(delta: number) {
        if (this.casting || this.frozen || this.manaLocked) return
        if (this.resourceType !== "mana") return
        if (this.mana === this.maxMana) return this.tryFullManaCast()
        if (this.control?.canGainMana?.() === false) return

        this.gainMana(calculateResourceRegen(this.manaPerSecond, delta))
    }

    regenEnergy(delta: number) {
        if (this.frozen) return
        if (this.resourceType !== "energy") return
        if (this.casting) return

        this.gainEnergy(calculateResourceRegen(this.energyPerSecond, delta))
    }

    startCastingAbility() {
        if (this.frozen || !this.active || this.health <= 0) return
        if (this.control && !this.control.canCast()) return
        // An ability that cannot start yet keeps its full bar and tries again on the next frame.
        if (!this.canStartAbility()) return
        const positions = this.captureCastPositions()
        this.mana = 0
        this.hud?.showResource(this.mana, this.maxMana)

        const didCast = this.castAbility()
        if (didCast === false) return

        this.publishCast(positions)
    }

    // Only registered observers need a snapshot. Keep it local to this attempt, even for nested casts.
    private captureCastPositions(): CastPositions | null {
        if (!this.scene.events.listenerCount("capture-cast-positions")) return null
        const positions: CastPositions = new Map([[this, { x: this.x, y: this.y }]])
        this.scene.events.emit("capture-cast-positions", positions)
        return positions
    }

    protected publishCast(positions = this.captureCastPositions()): void {
        this.emit("cast")
        this.scene.events.emit("creature-cast", this, positions)
    }

    /** Checked before any mana is spent; abilities that need a valid board state override it. */
    canStartAbility(): boolean {
        return true
    }

    castAbility(rawMultiplier = 1): boolean | void {
        void rawMultiplier
        // each character and monster will have it's own
    }

    protected updateHealthUi() {
        this.hud?.redrawHealth()
    }

    // ---- movement ----

    teleportTo(x: number, y: number, restoringPosition = false) {
        if (this.frozen && !restoringPosition) return
        if(Number.isFinite(this.scene.arenaBounds?.left) && this.scene.state==='fighting') ({x,y}=clampBodyInsideArena(x,y,bodyExtentsOf(this),this.scene.arenaBounds))
        this.setPosition(x, y)
        this.body.reset(x, y) // hard-sync body to sprite
        // Draw order follows the new row at once, not on the next update (no frame behind/over the wrong units).
        this.updateDepth()
        this.markMovedOutsidePhysics()
        this.emit("move", this, x, y)
    }

    dashTo(x: number, y: number, onComplete?: Function, speed = 200) {
        if (this.frozen) return
        if(Number.isFinite(this.scene.arenaBounds?.left)) ({x,y}=clampBodyInsideArena(x,y,bodyExtentsOf(this),this.scene.arenaBounds))
        this.markMovedOutsidePhysics()
        const life = new Lifetime().bindTo(this, ["destroy", "died", "frozen"]).bindTo(this.scene.events, ["gamestate"])
        const tween = this.scene.tweens.add({
            targets: this,
            duration: speed,
            repeat: 0,
            yoyo: false,
            x: x,
            y: y,
            ease: "Expo.easeOut",
            onStop: () => life.dispose(),
            onComplete: () => {
                if (life.disposed) return
                life.release(cancel).dispose()
                this.markMovedOutsidePhysics()
                this.emit("move", this, x, y)
                if (!this.frozen) onComplete?.()
            },
        })
        function cancel() { tween.stop() }
        life.add(cancel)
        return life
    }

    pounceToTarget(target: Creature, onComplete?: () => void, followRange?: number) {
        if (this.frozen) return () => {}
        const followTarget = followRange !== undefined
        const position = target.randomPointAround()
        // A transformation can resize the holder between launch and impact.
        const bounds = Number.isFinite(this.scene.arenaBounds?.left) && this.scene.arenaBounds
        if(bounds && !followTarget) Object.assign(position,clampBodyInsideArena(position.x,position.y,bodyExtentsOf(this),bounds))
        let extents = bounds && bodyExtentsOf(this)
        let min = bounds && extents && clampBodyInsideArena(bounds.left, bounds.top, extents, bounds)
        let max = bounds && extents && clampBodyInsideArena(bounds.right, bounds.bottom, extents, bounds)
        const refreshLimits = () => {
            if (!bounds || !extents) return
            const next = bodyExtentsOf(this)
            if (next.left === extents.left && next.right === extents.right && next.top === extents.top && next.bottom === extents.bottom) return
            extents = next
            min = clampBodyInsideArena(bounds.left, bounds.top, extents, bounds)
            max = clampBodyInsideArena(bounds.right, bounds.bottom, extents, bounds)
        }
        // Aim at the reachable contact point from the first frame, not just on reset.
        if (bounds && extents && followRange !== undefined) {
            const point = clampBodyInsideArena(position.x, position.y, extents, bounds)
            const contact = Math.hypot(point.x - target.x, point.y - target.y) > followRange + 1e-6
                ? clampBodyInsideArena(target.x, target.y, extents, bounds)
                : point
            position.x = contact.x
            position.y = contact.y
        }
        const offsetX = position.x - target.x
        const offsetY = position.y - target.y
        const contactAxis = (key: "x" | "y") => {
            const offset = key === "x" ? offsetX : offsetY
            if (!min || !max || followRange === undefined) return target[key] + offset
            // If the target approaches a wall in flight, shorten only the parallel
            // offset as the gap on the other axis grows, without snapping to zero.
            const other = key === "x" ? "y" : "x"
            const gap = target[other] - Phaser.Math.Clamp(target[other], min[other], max[other])
            const reach = Math.sqrt(Math.max(0, followRange * followRange - gap * gap))
            return Phaser.Math.Clamp(target[key] + Phaser.Math.Clamp(offset, -reach, reach), min[key], max[key])
        }
        const distance = Phaser.Math.Distance.Between(this.x, this.y, position.x, position.y)
        const duration = Phaser.Math.Clamp((distance / 1500) * 1000, 90, 220)
        let cleaned = false
        let tween: Phaser.Tweens.Tween | undefined

        const cleanup = () => {
            if (cleaned) return
            cleaned = true

            this.scene.events.off("gamestate", stopPounce)
            this.off("died", stopPounce)
            this.off("frozen", stopPounce)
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
        this.once("frozen", stopPounce)
        this.once("destroy", stopPounce)

        this.markMovedOutsidePhysics()
        tween = this.scene.tweens.add({
            targets: this,
            x: position.x,
            y: position.y,
            duration,
            // Phaser's Expo.Out ends at 1 - 2^-10. Normalize the tracked arc so
            // its last update and the physics reset use exactly the same point.
            ease: followTarget ? (t: number) => (1 - 2 ** (-10 * t)) / (1 - 2 ** -10) : "Expo.easeOut",
            // Keep the contact offset in the target's moving frame of reference.
            onUpdate: (_tween, _unit, key, current) => {
                if (!followTarget || cleaned) return
                if (key !== "x" && key !== "y") return
                refreshLimits()
                const value = current + (contactAxis(key) - position[key])
                this[key] = min && max ? Phaser.Math.Clamp(value, min[key], max[key]) : value
            },
            onComplete: () => {
                if (cleaned) return
                cleanup()
                refreshLimits()
                const x = followTarget ? contactAxis("x") : position.x
                const y = followTarget ? contactAxis("y") : position.y
                this.body?.reset(x, y)
                this.markMovedOutsidePhysics()
                this.emit("move", this, x, y)
                if (!this.frozen) onComplete?.()
            },
            onStop: () => cleanup(),
        })
        return stopPounce
    }

    getPlacement(): "front" | "middle" | "back" | null {
        if(this.stance)return this.stance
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

    stopMoving() {
        this.moving = false
        this.setVelocity(0, 0)
    }

    startMoving() {
        this.moving = true
    }

    /** Walking speed under the current conditions: a web slows the unit, a root holds it in place. */
    get movementSpeed(): number {
        if (this.rooted) return 0
        const pace=this.royalShadow?.walkingSpeed??this.speed
        return this.webbed ? pace * WEB_SPEED_FACTOR : pace
    }

    moveToTarget() {
        if (!this.target || !this.target.active) {
            this.target = undefined
            this.idle()
            return
        }

        if (this.moveLocked || this.frozen) return
        if (this.rooted) return this.stopMoving()

        const angle = Phaser.Math.Angle.Between(this.x, this.y, this.target.x, this.target.y)

        // Set velocity based on direction
        this.scene.physics.velocityFromAngle(Phaser.Math.RadToDeg(angle), this.movementSpeed, this.body?.velocity)
        this.updateFacingDirection()
        this.animator.walk()
    }

    /**
     * Local avoidance on top of `moveToTarget`:
     * - prefers the straight line while it is clear;
     * - otherwise steers to the side (left/right) with more clearance, plus a small separation.
     *
     * Only nearby units are examined (CombatProximity). The full side decision is taken again
     * at a fixed game-time cadence or right away when the straight line opens or closes, the
     * target changes, the unit resumes moving or moved outside physics; between decisions the
     * velocity still follows the target's current direction every frame.
     */
    avoidOtherCharacters() {
        if (!this.target || this.moveLocked || this.frozen || this.rooted) return

        const velocity = this.body?.velocity
        const heading = velocity ? headingOf(velocity.x, velocity.y) : undefined

        // Debug crowd scenario only: before/after comparison with the original algorithm.
        if (this.scene.movementStrategy === "legacy") {
            this.applyAvoidanceVelocity(this.legacyAvoidance(heading))
            return
        }

        const proximity = this.scene.combatProximity
        const neighbors = proximity.queryAvoidanceNeighbors(this.x, this.y, this.avoidanceNeighbors)
        const steer = this.avoidance.steer(
            this,
            this.x,
            this.y,
            this.target,
            this.movementSpeed,
            heading,
            neighbors,
            combatNow(this.scene),
            this.scene.game.loop.frame,
            this.id,
            proximity.steeringCounter,
            this.scene.physicsProgress?.nowMs
        )
        // keep no references to other units between frames
        neighbors.length = 0

        this.applyAvoidanceVelocity(steer)
    }

    private applyAvoidanceVelocity(steer: SteeringResult) {
        this.setVelocity(steer.vx, steer.vy)
        this.updateFacingDirection()
        this.animator.walk()
    }

    /** The pre-GRI-30 algorithm: whole field, new arrays and vectors on every call. */
    private legacyAvoidance(heading: number | undefined): SteeringResult {
        const target = this.target as Creature
        const field = [...this.scene.playerTeam.getChildren(true), ...this.scene.enemyTeam.getChildren(true)]
        return legacyAvoidance(
            this,
            { x: this.x, y: this.y, targetX: target.x, targetY: target.y, speed: this.royalShadow?this.movementSpeed:this.speed, velocityAngle: heading },
            field,
            this.scene.legacyMovementCounters
        )
    }

    // ---- targeting ----

    getEnemyTeam() {
        return this.targeting.enemyTeam()
    }

    getClosestEnemy() {
        return this.targeting.findEnemyByDistance(true)
    }

    getFartestEnemy() {
        return this.targeting.findEnemyByDistance(false)
    }

    newTarget() {
        if (this.frozen) return
        this.stopMoving()
        this.idle()

        this.target = this.getClosestEnemy()
        this.updateFacingDirection()
    }

    taunt(target: Creature): void {
        this.targeting.taunt(target)
    }

    removeFromEnemyTarget(untargetable?: number) {
        this.targeting.dropFromEnemyTargets(untargetable)
    }

    calculateAttackRange() {
        return this.attackRange * 64
    }

    isInAttackRange(): boolean {
        return this.targeting.isTargetWithin(this.calculateAttackRange())
    }

    getAdjacentAllies() {
        return this.targeting.creaturesInNeighborCells(this.team)
    }

    getAdjacentEnemies(includeCurrentCell = false) {
        return this.targeting.creaturesInNeighborCells(this.getEnemyTeam(), includeCurrentCell)
    }

    getEnemiesInRange(range: number) {
        return this.targeting.enemiesInRange(range)
    }

    getAlliesInRange(range: number) {
        return this.targeting.alliesInRange(range)
    }

    // ---- facing and animation ----

    updateFacingDirection() {
        if (!this.target) {
            this.facing = "down"
            return
        }

        this.facing = facingFromAngle(Phaser.Math.Angle.Between(this.x, this.y, this.target.x, this.target.y))
    }

    /** Turns the animation playing now toward `facing`, on the same frame (see `CreatureAnimator`). */
    faceCurrentDirection() {
        this.animator.faceCurrentDirection()
    }

    getOppositeDirection(): Direction {
        return oppositeDirection(this.facing)
    }

    createAnimations() {
        this.animator.createAnimations()
    }

    idle() {
        this.animator.idle()
    }

    /** A moving unit may need to finish an action pose before showing its walk cycle. */
    get canPlayWalkAnimation(): boolean {
        return true
    }

    /** Local animation of this sprite, or the shared one registered for its visual. */
    getAnimation(key: string): Phaser.Animations.Animation | undefined {
        return this.animator.get(key)
    }

    onAnimationFrame(key: string, executeOnFrame: number, callback: Function, onCleanup?: Function, override?: boolean) {
        this.animator.playOnce(key, executeOnFrame, callback, onCleanup, override)
    }

    getAttackingAnimation() {
        const spriteVariant = Phaser.Math.RND.weightedPick([1, 2])
        return `attacking${spriteVariant}`
    }

    /** `texture` scopes the frame to an extra texture the creature switches to (a form). */
    setAttackAnimationImpactFrame(animation: string, frame: number, texture?: string): void {
        this.animator.setImpactFrame(animation, frame, texture)
    }

    getAttackAnimationImpactFrame(animation: string): number {
        return this.animator.impactFrame(animation)
    }

    setVisualFeetRow(row: number | undefined): void {
        this.visualFeetRow = row
    }

    /**
     * Keeps the feet line still while a visual scale change runs (`FeetAnchor`): the origin follows
     * the scale and the body offset compensates it, so position, body and hitbox do not move. `rest`
     * is the origin, body offset and scale captured when the change started. Visuals without a known
     * feet row keep scaling around the origin, as before.
     */
    anchorScaleOnFeet(rest: { originY: number; bodyOffsetY: number; scale: number }): void {
        if (this.visualFeetRow === undefined) return
        const anchor = feetAnchor({
            feetRow: this.visualFeetRow,
            frameHeight: this.height,
            restOriginY: rest.originY,
            restBodyOffsetY: rest.bodyOffsetY,
            fromScale: rest.scale,
            scale: this.scaleY,
        })
        this.setOrigin(this.originX, anchor.originY)
        this.body?.setOffset(this.body.offset.x, anchor.bodyOffsetY)
    }

    getAnimationTextureName() {
        return this.name
    }

    // current attack speed used in combat, can be overriden for "locked" attack speed characters
    getAttackingSpeed() {
        return this.attackSpeed
    }

    // ---- combat ----

    startAttack() {
        this.combat.startAttack()
    }

    landAttack() {
        this.onAttackLand("normal")
    }

    tryCrit(bonus = 0, _victim?: Creature) {
        return this.combat.tryCrit(bonus)
    }

    calculateDamage(rawValue: number, forceCrit = false, victim?: Creature) {
        return this.combat.rollDamage(rawValue, forceCrit, victim)
    }

    onAttackLand(...args: Parameters<CreatureCombat["landAttack"]>) {
        return this.combat.landAttack(...args)
    }

    /** Custom basic attacks call this at contact, before damage, mana and on-hit effects. */
    defendBasicHit(_attacker: Creature): import("./components/BasicAttackDefense").BasicAttackDefense | undefined { return undefined }
    followUpFrame?(): number | undefined
    followUpHit?(): void

    beginBasicHit(target: Creature): boolean {
        this.combat.consumeAttackBonuses(target)
        return this.combat.canLandAttack(target)
    }

    /** A confirmed primary contact, including blocked and lethal blows, before mana reactions. */
    onBasicContact(_opponent: Creature) {}

    /** Attacker only, after the primary basic hit has resolved. */
    onBasicAttackLanded?(victim: Creature): void

    onHit(target = this.target) {
        this.combat.onHit(target)
    }

    get shieldLimit() { return this.maxHealth }
    shieldGrant(value: number) { return value }

    gainShield(value: number, plot?: HealingPlot) {
        this.combat.gainShield(value, plot)
    }

    /** Portion of a hit spent on a personal barrier before allied shields. */
    consumePriorityShield(_amount: number): number {
        return 0
    }

    /**
     * Removes shield directly (not through damage). Emits `shield-broken` when
     * the shield is fully depleted, matching the normal shield consumption flow.
     */
    loseShield(value: number) {
        this.combat.loseShield(value)
    }

    heal(value: number, plot?: HealingPlot) {
        this.combat.heal(value, plot)
    }

    /** Between battles no leftover callback may damage, heal or shield a creature. */
    isOutOfBattle() {
        return this.combat.isOutOfBattle()
    }

    /** Untargetable creatures can still take area damage unless they are invulnerable. */
    revivalProtectionUntil=0
    get isInvulnerable(): boolean {
        return this.revivalProtectionUntil>0&&this.scene.combatClock.nowMs<this.revivalProtectionUntil
    }

    takeDamage(damage: number, attacker: Creature, type: DamageType, crit = false, emit: DamageEvents = true, source = "Attack", origin?: DamageOrigin) {
        if(this.isInvulnerable)return 0
        return this.combat.takeDamage(damage, attacker, type, crit, emit, source, origin)
    }

    /** Optional visual replacement for a normal basic hit, independent of damage and events. */
    get basicAttackHitFx(): DamageType | undefined {
        return undefined
    }

    onNormalHit() {
        burstBlood(this.scene, this.x, this.y)
    }

    getMissingHealthFraction() {
        if (this.maxHealth <= 0) return 1
        // 1 at full HP → 2 at 0 HP
        const missingHealthPercent = this.health / this.maxHealth
        return missingHealthPercent
    }

    // ---- death ----

    revive(deatheater=false) {
        this.health = 1
        this.active = true
        this.emit("revived")
        this.markMovedOutsidePhysics()
        if (!deatheater && this.name !== "abel") this.heal(1)
        this.updateDepth()
        this.setRotation(0)
        this.resetUi()
    }

    prepareAssimilation(_ally:Creature): (()=>void)|undefined {return undefined}

    die() {
        if (this.active && this.health <= 0) this.scene.audioDirector?.emit(audioProfile(this).death,this,this,false,this)
        const recipients = this.active && !this.master && !this.isClone && this.scene.playerTeam===this.team && this.scene.state==="fighting"
            ? this.team.getChildren(true,true).filter(u=>u!==this && u.name==="remulo" && !u.master && !u.isClone) : []
        const grants = recipients.map(u=>u.prepareAssimilation(this))
        const pose = deathPose(this.facing)
        this.facing = pose.facing
        this.setRotation(pose.rotation)

        this.expireStatusEffects()
        this.stopMoving()
        this.idle()
        this.animator.stop()
        this.active = false
        this.markMovedOutsidePhysics()
        this.setDepth(this.depth - 1)
        this.onDieFx()
        this.hud?.fadeOut()

        if (recipients.length) this.team.emit("died", this, (unit:Creature)=>!!grants[recipients.indexOf(unit)])
        else this.team.emit("died", this)
        for(const grant of grants)grant?.()
        this.emit("died")
        this.army?.died()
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
        new BloodPoolFx(this.scene, this.x, this.y, this.depth)
    }

    // ---- items ----

    /**
     * Combination preview for dropping `item` here. It uses the same transfer plan as
     * the drop, so the tooltip only announces combinations that will happen.
     */
    getMergeResult(item: Item) {
        return this.equipment.mergePreview(item)
    }

    hasThiefsGloves() {
        return this.equipment.hasThiefsGloves()
    }

    /**
     * Equips `item` on this creature, wherever it currently is (backpack, another
     * creature or nowhere). The transfer is planned before anything is consumed: a
     * refused item stays exactly where it was, and a combination removes each
     * component once and creates a single result here.
     */
    equipItem(item: Item, fromThiefsGloves = false): Item | undefined {
        return this.equipment.equip(item, fromThiefsGloves)
    }

    /** Player intent: equip or combine an item. Ignored outside the preparation phase. */
    requestEquip(item: Item): Item | undefined {
        return this.equipment.requestEquip(item)
    }

    /** Player intent: send an equipped item back to the backpack. Ignored during combat. */
    requestUnequip(item: Item, deposit?: ItemDeposit): boolean {
        return this.equipment.requestUnequip(item, deposit)
    }

    /** Takes ownership of the item, keeping a single movement listener for it. */
    attachItem(item: Item) {
        this.equipment.attach(item)
    }

    /**
     * Removes the item and undoes its effects without sending it anywhere: used to
     * move it to another owner or to consume it in a combination.
     */
    detachItem(item: Item) {
        this.equipment.detach(item)
    }

    /**
     * Removes the item from this creature. `deposit` carries the visual context of the
     * transfer: subclasses that own the player backpack (`Character`) forward it so the
     * item flies in from the right spot, the others ignore it.
     */
    unequipItem(item: Item, silent = false, _deposit?: ItemDeposit) {
        this.equipment.unequip(item, silent)
    }

    // ---- UI and FX ----

    /**
     * Aura glow (boss marker). Its look follows the graphics profile: pulsing, static (no tween)
     * or off. The FX and tween live exactly as long as the creature (or until replaced/removed).
     */
    addGlow(color: number, maxIntensity: number) {
        this.glow.addAura(color, maxIntensity)
    }

    /**
     * Short highlight (augment pick, untargetable phase...). Uses a glow flash when the graphics
     * profile allows post FX, otherwise a ring drawn around the unit.
     */
    glowTemporarily(color: number, intensity: number, duration: number) {
        this.glow.flash(color, intensity, duration)
    }

    removeAuraGlow() {
        this.glow.removeAura()
    }

    /**
     * Re-applies the visual-only parts of the creature after a graphics preset switch. Never
     * touches stats or combat state. Subclasses with their own visuals extend it.
     */
    applyGraphicsProfile(profile: GraphicsProfile): void {
        this.glow.applyGraphicsProfile(profile)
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
    }

    updateDepth() {
        if (this.scene.usesBoard === false) {
            if (this.active) this.setDepth(this.y / 64)
            return
        }
        const currentRow = this.scene.grid.worldToCell(this.x, this.y)?.row
        // Row 0 is a real row: only a position off the grid keeps the last depth.
        if (currentRow !== undefined && this.active) {
            this.setDepth(currentRow)
        }
    }

    updateCharUi() {
        this.hud?.updatePosition()
    }

    /** Destroys the bars; idempotent, so group teardown and `destroy` may both call it. */
    destroyUi() {
        this.hud?.destroy()
    }

    // ---- lifecycle ----

    /** Undoes every modifier still applied (items, auras) when the creature goes away. */
    protected releaseModifiers() {
        this.equipment.releaseAll()
        this.attributes.releaseAuras()
    }

    /**
     * Releases every helper exactly once, before Phaser drops the object: modifiers (items,
     * auras and, in `Character`, traits), modifier scopes and bars. Status effects and glows
     * (aura and flash) end on the `destroy` event they listen to; Phaser then drops the
     * sprite's own listeners (pending one-shot animation plays included).
     */
    override destroy(fromScene?: boolean): void {
        if (!this.disposed && this.scene) {
            this.disposed = true
            this.releaseModifiers()
            this.resourceScopes?.releaseAll()
            this.hud?.destroy()
        }
        super.destroy(fromScene)
    }

    // ---- update loop ----

    selfUpdate(delta: number) {
        if (this.health <= 0 && this.active) {
            this.die()
            return
        }

        this.updateDepth()
        this.regenMana(delta)
        this.regenEnergy(delta)
        this.status.tick(delta)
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
            if (this.rooted) this.stopMoving()
            else if (!this.attacking && !this.moveLocked && !this.frozen) {
                this.moveToTarget()
                this.avoidOtherCharacters()
                this.emit("move", this)
            }
        }
    }

    override update(time: number, delta: number): void {
        void time
        this.updateCharUi()

        if (this.scene.state === "idle") {
            return
        }

        if (this.frozen) {
            this.selfUpdate(delta)
            return
        }
        if (this.control) {
            this.control.decide()
        } else if (this.target) {
            this.withTargetUpdate()
        } else {
            this.newTarget()
        }

        this.selfUpdate(delta)
    }
}

