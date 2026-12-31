import { collective, healingPlot } from "../../systems/Audio/HeroAbilityAudio"
import { during } from "../../systems/Audio/CombatAudio"
import { BearCleaveFx } from "../../fx/BearCleaveFx"
import { RakeBiteFx } from "../../fx/RakeBiteFx"
import { DruidMistFx } from "../../fx/DruidMistFx"
import { Heal } from "../../fx/Heal"
import { Arrow } from "../../objects/Projectile/Arrow"
import { Dot } from "../../objects/StatusEffect/Dot"
import { Hot } from "../../objects/StatusEffect/Hot"
import { Game } from "../../scenes/Game"
import type { AttributeStatus, Direction } from "../Creature"
import { Creature } from "../Creature"
import { Character } from "../character/Character"
import {
    calculateHelynaBearAttackDamage,
    calculateHelynaBearMaxHealth,
    calculateHelynaCatAttackDamage,
    calculateHelynaFrenziedRegenerationHealing,
    calculateHelynaRakeTickDamage,
    calculateHelynaRakeTotalDamage,
    calculateHelynaRegrowthHealing,
    calculateHelynaRejuvenationHealing,
    HELYNA_BEAR_ATTACK_DAMAGE_AP_RATIO,
    HELYNA_BEAR_MAX_HEALTH_AP_RATIO,
    HELYNA_CAT_ATTACK_DAMAGE_AP_RATIO,
    HELYNA_CAT_ATTACK_SPEED_MULTIPLIER,
    HELYNA_CAT_CRIT_CHANCE_AP_RATIO,
    HELYNA_CAT_SPEED_MULTIPLIER,
    HELYNA_ENERGY_MAX,
    HELYNA_ENERGY_REGEN_PER_SECOND,
    HELYNA_FRENZIED_REGENERATION_AP_RATIO,
    HELYNA_FRENZIED_REGENERATION_DURATION_MS,
    HELYNA_FRENZIED_REGENERATION_HEALTH_THRESHOLD,
    HELYNA_FRENZIED_REGENERATION_MAX_HEALTH_RATIO,
    HELYNA_FRENZIED_REGENERATION_RAGE_COST,
    HELYNA_FRENZIED_REGENERATION_TICK_RATE_MS,
    HELYNA_HUMAN_REGROWTH_AP_RATIO,
    HELYNA_HUMAN_REJUVENATION_AP_RATIO,
    HELYNA_RAGE_MAX,
    HELYNA_RAKE_COOLDOWN_MS,
    HELYNA_RAKE_ATTACK_DAMAGE_RATIO,
    HELYNA_RAKE_DURATION_MS,
    HELYNA_RAKE_ENERGY_COST,
    HELYNA_RAKE_TICK_RATE_MS,
    HELYNA_TRANSFORMATION_DURATION_MS,
    HelynaForm,
    selectHelynaHealingTargets,
} from "./HelynaForms"
import {
    doFandralFlameSlashBoundsIntersect,
    expandFandralFlameSlashBounds,
    expandFandralFlameSlashBoundsForVisualSweep,
    FANDRAL_FLAME_SLASH_DURATION_MS,
    FANDRAL_FLAME_SLASH_IMPACT_PROGRESS,
    FandralFlameSlashBounds,
    FandralGridCell,
    getFandralFlameSlashCells,
} from "./FandralFlameSlash"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"
import { CreatureVisualRegistry } from "../visual/CreatureVisualRegistry"
import { ShapeshiftCreatureVisualDefinition } from "../visual/ShapeshiftCreatureVisualDefinition"

type HelynaSheet = CharacterSheet & { attackDamageMultiplier?: number }

const humanRegrowthSource = "Regrowth"
const humanRejuvenationSource = "Rejuvenation"
const bearAbilitySource = "Regeneração Frenética"
const HELYNA_BEAR_CLEAVE_SIZE_MULTIPLIER = 0.75
const HELYNA_BEAR_ARMOR = 10

type BearSweep = { bounds: FandralFlameSlashBounds; facing: Direction; remaining: number; impacted: boolean }

export class Helyna extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 1,
        baseAttackDamage: 20,
        baseMaxMana: 120,
        baseAttackRange: 3,
        baseMaxHealth: 400,
        abilityName: "Druidism",
    }

    private baseFormMaxHealth = 0
    private baseFormScale = 1
    private baseFormAD = 0
    private baseFormSpeed = 0
    private baseFormAttackSpeed = 0
    private baseFormCriticalChance = 0
    private baseFormAttackRange = 0
    private rakeCooldownMs = 0

    druidForm: HelynaForm = "human"
    private transformationTimer?: Phaser.Time.TimerEvent
    private stopTransformationOnStateChange?: () => void

    constructor(scene: Game, id: string) {
        super(scene, "helyna", id)
        this.once("destroy", () => this.clearTransformationTimer())
    }

    static override describeAbility(sheet: HelynaSheet): string {
        const placement = sheet.placement
        const formBonus = (ratio: number) => {
            const bonus = sheet.abilityPower * ratio
            const multiplier = sheet.attackDamageMultiplier ?? 1
            const gain = multiplier === 1 ? Math.round(bonus) : Number((bonus * multiplier).toFixed(2))
            const factor = multiplier === 1 ? "" : ` × ${multiplier}`
            return `[error.main:${gain}] [info.main:(${ratio * 100}% AP${factor})]`
        }

        const bear = `[primary.main:Bear] (front): Helyna becomes a guardian beast for [primary.main:${HELYNA_TRANSFORMATION_DURATION_MS / 1000}s], blooms [success.main:Regrowth] and [success.main:Rejuvenation] on herself, gains [success.main:${Math.round(
            sheet.abilityPower * HELYNA_BEAR_MAX_HEALTH_AP_RATIO
        )}] [info.main:(${HELYNA_BEAR_MAX_HEALTH_AP_RATIO * 100}% AP)] maximum health and ${formBonus(
            HELYNA_BEAR_ATTACK_DAMAGE_AP_RATIO
        )} attack. Bear form uses [error.main:Rage]; when wounded, she spends rage on [success.main:Regeneração Frenética] to restore [info.main:${Math.round(
            calculateHelynaFrenziedRegenerationHealing(sheet.abilityPower, sheet.maxHealth)
        )} (${HELYNA_FRENZIED_REGENERATION_AP_RATIO * 100}% AP] + [success.main:${HELYNA_FRENZIED_REGENERATION_MAX_HEALTH_RATIO * 100}% maximum health)] health over time. Her attacks become a physical cleave.`

        const cat = `[primary.main:Cat] (middle): Helyna pounces into melee and hunts for [primary.main:${HELYNA_TRANSFORMATION_DURATION_MS / 1000}s], gaining speed, attack speed and ${formBonus(
            HELYNA_CAT_ATTACK_DAMAGE_AP_RATIO
        )} attack. Cat form uses [warning.main:Energy] and spends it on [error.main:Rake], a savage bite that leaves the target bleeding for [error.main:${Math.round(
            calculateHelynaRakeTotalDamage(sheet.attackDamage)
        )} (${HELYNA_RAKE_ATTACK_DAMAGE_RATIO * 100}% AD)] physical damage over time.`

        const human = `[primary.main:Human] (back): Helyna remains a healer and casts twice, seeking the most wounded allies. Each bloom applies [success.main:Regrowth] for [info.main:${Math.round(
            calculateHelynaRegrowthHealing(sheet.abilityPower)
        )} (${HELYNA_HUMAN_REGROWTH_AP_RATIO * 100}% AP)] healing and [success.main:Rejuvenation] for [info.main:${Math.round(
            calculateHelynaRejuvenationHealing(sheet.abilityPower)
        )} (${HELYNA_HUMAN_REJUVENATION_AP_RATIO * 100}% AP)] healing over time.`

        return placement === "front"
            ? bear
            : placement === "middle"
            ? cat
            : placement === "back"
            ? human
            : `Helyna's role changes with her starting position.

${bear}

${cat}

${human}`
    }

    /** Her role (and description) follows the starting placement on the board. */
    override abilitySheet(): HelynaSheet {
        return { ...super.abilitySheet(), placement: this.safePlacement(), attackDamageMultiplier: this.attributes.damage.amplify(1) }
    }

    private safePlacement(): CharacterSheet["placement"] {
        try {
            return this.getPlacement()
        } catch {
            return null
        }
    }

    override landAttack() {
        if (this.druidForm === "bear") {
            this.landBearCleave()
            return
        }

        if (this.druidForm === "human") {
            this.fire()
            return
        }

        super.landAttack()
    }

    fire() {
        if (!this.target || !this?.active) return

        const arrow = new Arrow(this.scene, this.x, this.y, this)
        arrow.setTint(0x00ff00)
        arrow.fire(this.target)
    }

    override castAbility(multiplier = 1): boolean {
        if (this.casting) return false

        this.casting = true
        const placement = this.getPlacement()

        if (placement === "back") {
            this.castHumanAbility(multiplier)
        } else if (placement === "front") {
            this.shapeshift("bear", multiplier)
        } else {
            this.shapeshift("cat", multiplier)
        }

        this.casting = false
        return true
    }

    private changeForm(form: HelynaForm) {
        if (this.druidForm === form) return
        // Only the bear bonus belongs to the form. Keep armor earned during combat.
        if (this.druidForm === "bear") this.armor -= HELYNA_BEAR_ARMOR
        if (form === "bear") this.armor += HELYNA_BEAR_ARMOR
        this.druidForm = form
    }

    formState(){
        if(this.druidForm==='human')return
        return {form:this.druidForm,remaining:this.transformationTimer?.getRemaining()??0,pending:this.returnPending,rake:this.rakeCooldownMs,energy:this.energy,rage:this.rage}
    }
    restoreForm(state:NonNullable<ReturnType<Helyna['formState']>>){
        this.shapeshift(state.form,1,state.remaining)
        this.returnPending=state.pending
        this.rakeCooldownMs=state.rake
        this.energy=state.energy
        this.rage=state.rage
    }
    rebuildForm(){
        const state=this.formState()
        this.druidForm='human'
        this.captureHuman()
        if(state)this.restoreForm(state)
    }
    private shapeshift(form: HelynaForm, multiplier: number, remaining?:number) {
        if (form === "human") return

        this.clearTransformationTimer()
        this.changeForm(form)
        if(remaining===undefined){
            new DruidMistFx(this)
            this.scene.audioDirector?.emit(form==="bear"?"bearForm":"catForm",this,this)
        }

        if (form === "bear") {
            this.makeBear(multiplier,remaining!==undefined)
        } else {
            this.makeCat(remaining!==undefined)
        }

        this.manaLocked = true
        this.stopTransformationOnStateChange = () => this.returnToHuman()
        this.scene.events.once("gamestate", this.stopTransformationOnStateChange)
        this.transformationTimer = this.scene.time.delayedCall(remaining??HELYNA_TRANSFORMATION_DURATION_MS, () => this.returnToHuman())
    }

    private clearTransformationTimer() {
        this.returnPending = false
        this.transformationTimer?.remove(false)
        this.transformationTimer = undefined

        if (this.stopTransformationOnStateChange) {
            this.scene.events.off("gamestate", this.stopTransformationOnStateChange)
            this.stopTransformationOnStateChange = undefined
        }
    }

    private returnPending = false

    private returnToHuman() {
        if (this.frozen && this.scene.state === "fighting") {
            this.returnPending = true
            return
        }
        if (this.druidForm === "human") return

        const healthRate = this.maxHealth > 0 ? this.health / this.maxHealth : 1
        this.clearTransformationTimer()
        this.changeForm("human")
        if(this.active && this.health>0)this.scene.audioDirector?.emit("humanForm",this,this)
        this.setFormTexture(this.name)
        this.traitScale = 1
        this.setScale(this.baseFormScale)
        this.maxHealth = this.baseFormMaxHealth
        this.health = Math.min(this.maxHealth, this.maxHealth * healthRate)
        this.unamplifiedAttackDamage = this.baseFormAD
        this.attackSpeed = this.baseFormAttackSpeed
        this.speed = this.baseFormSpeed
        this.critChance = this.baseFormCriticalChance
        this.attackRange = this.baseFormAttackRange
        this.rage = 0
        this.energy = this.maxEnergy
        this.mana = 0
        this.manaLocked = false
        this.setResourceType("mana")
        this.updateHealthUi()
    }

    private castHumanAbility(multiplier = 1) {
        const targets = selectHelynaHealingTargets(this.team.getChildren(true, true).filter(a=>!this.control||(a.health<a.maxHealth&&(a===this||this.control.local?.(a)))), 2)
        const healed:Creature[]=[]
        for (const target of targets) this.castRegrowthAndRejuvenation(target, multiplier,healed)
        collective(this,"bloom",healed)
    }

    private castRegrowthAndRejuvenation(target: Creature, multiplier = 1, healed?:Creature[]) {
        new Heal(target)
        const regrowthValue = calculateHelynaRegrowthHealing(this.abilityPower, multiplier)
        const rejuvenationValue = calculateHelynaRejuvenationHealing(this.abilityPower, multiplier)
        const regrowth = this.calculateDamage(regrowthValue)
        target.heal(regrowth.value, healingPlot(this,humanRegrowthSource,u=>healed?.push(u)))
        new Hot({
            abilityName: humanRejuvenationSource,
            duration: 3000,
            target,
            tickRate: 500,
            user: this,
            value: rejuvenationValue,
            valueType: "total",
        }).start()
    }

    private castFrenziedRegeneration(multiplier = 1) {
        if (this.druidForm !== "bear") return
        if (this.health / this.maxHealth > HELYNA_FRENZIED_REGENERATION_HEALTH_THRESHOLD) return
        if (!this.spendResource(HELYNA_FRENZIED_REGENERATION_RAGE_COST)) return

        new Hot({
            abilityName: bearAbilitySource,
            duration: HELYNA_FRENZIED_REGENERATION_DURATION_MS,
            target: this,
            tickRate: HELYNA_FRENZIED_REGENERATION_TICK_RATE_MS,
            user: this,
            value: calculateHelynaFrenziedRegenerationHealing(this.abilityPower, this.maxHealth, multiplier),
            valueType: "total",
        }).start()
    }

    private castRake(multiplier = 1) {
        if (this.druidForm !== "cat") return
        if (!this.target?.active || !this.isInAttackRange()) return
        if (this.rakeCooldownMs > 0) return
        if (!this.spendResource(HELYNA_RAKE_ENERGY_COST)) return

        new RakeBiteFx(this.target)
        this.scene.audioDirector?.emit("rakeBite",this.target,this,false,this.target)
        this.rakeCooldownMs = HELYNA_RAKE_COOLDOWN_MS
        new Dot({
            damageType: "normal",
            duration: HELYNA_RAKE_DURATION_MS,
            target: this.target,
            tickDamage: calculateHelynaRakeTickDamage(this.attackDamage, multiplier),
            tickRate: HELYNA_RAKE_TICK_RATE_MS,
            user: this,
            abilityName: "Rake",
        }).start()
    }

    private makeBear(multiplier: number,resume=false) {
        this.setFormTexture("druid_bear")
        this.attackRange = 1
        const healthRate = this.maxHealth > 0 ? this.health / this.maxHealth : 1
        this.maxHealth = calculateHelynaBearMaxHealth(this.baseFormMaxHealth, this.abilityPower)
        this.health = this.maxHealth * healthRate
        // Bear replaces the human scale. A later Feral cleanup must not divide this form's scale.
        this.traitScale = 1
        this.setScale(this.baseFormScale * 1.5)
        this.unamplifiedAttackDamage = calculateHelynaBearAttackDamage(this.baseFormAD, this.abilityPower)
        this.maxRage = HELYNA_RAGE_MAX
        this.rage = 0
        this.setResourceType("rage")
        this.updateHealthUi()
        if(!resume)this.castRegrowthAndRejuvenation(this, multiplier)
    }

    private makeCat(resume=false) {
        this.setFormTexture("druid_cat")
        this.attackRange = 1
        this.unamplifiedAttackDamage = calculateHelynaCatAttackDamage(this.baseFormAD, this.abilityPower)
        this.attackSpeed = this.baseFormAttackSpeed * HELYNA_CAT_ATTACK_SPEED_MULTIPLIER
        this.speed = this.baseFormSpeed * HELYNA_CAT_SPEED_MULTIPLIER
        this.critChance = this.baseFormCriticalChance + this.abilityPower * HELYNA_CAT_CRIT_CHANCE_AP_RATIO
        this.maxEnergy = HELYNA_ENERGY_MAX
        this.energy = this.maxEnergy
        this.energyPerSecond = HELYNA_ENERGY_REGEN_PER_SECOND
        this.rakeCooldownMs = 0
        this.setResourceType("energy")
        if(resume)return

        const target = this.getValidTarget()
        if (target) {
            this.target = target
            if(this.control)this.control.approach?.(this,target)
            else {
                if(!this.frozen)this.scene.audioDirector?.emit("catLeap",this,this,false,target)
                this.pounceToTarget(target)
            }
        }
    }

    private getValidTarget(): Creature | undefined {
        if (this.target?.active && this.target.canBeTargeted) return this.target
        return this.control?undefined:this.getClosestEnemy()
    }

    private landBearCleave() {
        const target = this.getValidTarget()
        if (!target) return

        this.target = target
        this.updateFacingDirection()
        const bounds = bearBounds(this,target)
        if(!bounds)return
        if(this.control)return this.resumeCleave({bounds,facing:this.facing,remaining:FANDRAL_FLAME_SLASH_DURATION_MS,impacted:false},target)
        const hitBounds = expandFandralFlameSlashBoundsForVisualSweep(bounds, this.facing, this.scene.grid.cellW, this.scene.grid.cellH)
        this.drawBearCleave(bounds, this.facing, () => this.hitBearCleave(hitBounds, target))
    }

    private hitBearCleave(bounds: FandralFlameSlashBounds, primary = this.target) {
        const targets = this.getEnemyTeam()
            .getChildren(true, true)
            .filter((enemy) => enemy.active && enemy.canBeTargeted && this.control?.local?.(enemy)!==false && doFandralFlameSlashBoundsIntersect(bounds, getCreatureHitBounds(enemy)))

        // One contact for the entire sweep, even if a later onHit arms a new charge.
        const contact = primary && targets.includes(primary) && this.combat.canLandAttack(primary)
            ? primary : targets.find(target => this.combat.canLandAttack(target))
        if (contact) this.beginBasicHit(contact)
        const occurrence={}
        for (const target of targets) {
            if (!this.combat.canLandAttack(target)) continue
            const { value, crit } = this.calculateDamage(this.attackDamage)
            during(this,{victim:target,specific:"bearStrike",occurrence},()=>
                target.takeDamage(value, this, "normal", crit, true, "Bear Cleave", "basic-attack"))
            this.onHit(target)
        }
    }

    private readonly cleaves = new Map<BearSweep, Creature | undefined>()

    pendingCleaves(ids: Map<Creature, string>) {
        return Array.from(this.cleaves, ([state, target]) => ({ ...state, target: target && ids.get(target) }))
    }

    resumeCleave(state: BearSweep, target?: Creature) {
        const { bounds, facing } = state
        const hit = expandFandralFlameSlashBoundsForVisualSweep(bounds, facing, tile, tile)
        this.cleaves.set(state, target)
        this.drawBearCleave(bounds, facing, () => this.hitBearCleave(hit, target), state)
    }

    private drawBearCleave(bounds: FandralFlameSlashBounds, facing: Direction, onImpact: () => void, state?: BearSweep) {

        const fx = new BearCleaveFx(this.scene, bounds, facing, this.depth + 8)
        const graphic = fx.sprite

        let cleaned = false
        let impacted = state?.impacted ?? false
        const remaining = state?.remaining ?? FANDRAL_FLAME_SLASH_DURATION_MS
        const sample = (timeLeft: number) => Math.cos(Math.PI * timeLeft / (2 * FANDRAL_FLAME_SLASH_DURATION_MS)) ** 2
        if (state) fx.sample(sample(remaining))
        const impact = () => {
            if (impacted) return
            impacted = true
            if (state) state.impacted = true
            onImpact()
        }
        let tween: Phaser.Tweens.Tween | undefined

        const cleanup = (destroyGraphic = true) => {
            if (cleaned) return
            cleaned = true
            if (state) this.cleaves.delete(state)

            this.scene.events.off("gamestate", stopSlash)
            this.scene.events.off("shutdown", stopSlash)
            this.off("died", stopSlash)
            this.off("frozen", stopSlash)
            this.off("destroy", stopSlash)

            if (tween) {
                tween.stop()
                this.scene.tweens.remove(tween)
                tween = undefined
            }

            if (destroyGraphic && graphic.active) {
                graphic.destroy(true)
            }
        }

        const stopSlash = () => cleanup()
        graphic.once("destroy", () => cleanup(false))
        this.once("died", stopSlash)
        this.once("frozen", stopSlash)
        this.once("destroy", stopSlash)

        tween = this.scene.tweens.addCounter({
            from: 0,
            to: 1,
            duration: Math.max(1, remaining),
            ease: state ? "Linear" : "Sine.easeInOut",
            onUpdate: (activeTween: Phaser.Tweens.Tween) => {
                if (cleaned) return
                const fraction = activeTween.getValue() as number
                if (state) state.remaining = remaining * (1 - fraction)
                const progress = state ? sample(state.remaining) : fraction
                fx.sample(progress)

                if (progress >= FANDRAL_FLAME_SLASH_IMPACT_PROGRESS) impact()
            },
            onComplete: () => {
                if (cleaned) return
                impact()
                cleanup()
            },
            onStop: () => cleanup(),
        })

        this.scene.events.once("gamestate", stopSlash)
        this.scene.events.once("shutdown", stopSlash)
    }

    private setFormTexture(textureKey: string) {
        const visual = CreatureVisualRegistry.get(this.name)
        if (!(visual instanceof ShapeshiftCreatureVisualDefinition)) throw new Error("Missing Helyna forms")
        visual.setFormTexture(this, textureKey)
    }

    /** The form textures and their animations come from her registered visual. */
    override getAnimationTextureName(): string {
        return this.druidForm === "human" ? this.name : `druid_${this.druidForm}`
    }

    override applyCombatGrowth(bonuses: readonly { stat: AttributeStatus; extra: number }[], scaleMultiplier: number) {
        super.applyCombatGrowth(bonuses, scaleMultiplier)
        // The human snapshot predates shapeshifting. Only carry over the new deltas, not form bonuses.
        for (const { stat, extra } of bonuses) {
            if (stat === "maxHealth") this.baseFormMaxHealth += extra
            if (stat === "attackDamage") this.baseFormAD += extra
            if (stat === "attackSpeed") this.baseFormAttackSpeed += extra
            if (stat === "critChance") this.baseFormCriticalChance += extra
        }
        this.baseFormScale *= scaleMultiplier
    }

    override refreshStats(): void {
        this.clearTransformationTimer()
        super.refreshStats()
        this.setFormTexture(this.name)
        this.druidForm = "human"
        this.captureHuman()
        this.maxRage = HELYNA_RAGE_MAX
        this.rage = 0
        this.maxEnergy = HELYNA_ENERGY_MAX
        this.energy = this.maxEnergy
        this.energyPerSecond = HELYNA_ENERGY_REGEN_PER_SECOND
        this.rakeCooldownMs = 0
        this.setResourceType("mana")
        this.gainMana(this.maxMana * 0.35)
    }
    private captureHuman(){
        this.baseFormSpeed = this.speed
        this.baseFormMaxHealth = this.maxHealth
        this.baseFormAD = this.unamplifiedAttackDamage
        this.baseFormAttackSpeed = this.attackSpeed
        this.baseFormCriticalChance = this.critChance
        this.baseFormScale = this.scale / this.traitScale
        this.baseFormAttackRange = this.attackRange
    }

    override update(time: number, delta: number): void {
        if (this.returnPending && !this.frozen) this.returnToHuman()
        super.update(time, delta)

        if (this.frozen || this.scene.state === "idle" || !this.active) return

        if (this.rakeCooldownMs > 0) {
            this.rakeCooldownMs = Math.max(0, this.rakeCooldownMs - delta)
        }

        if (this.druidForm === "bear") {
            this.castFrenziedRegeneration()
        } else if (this.druidForm === "cat") {
            this.castRake()
        }
    }

}
import {tile} from '../../systems/Adventure/Dungeon/DungeonGenerator'

export function bearBounds(u:Creature,target:Creature){
        if(u.control){
            const horizontal=u.facing==='up'||u.facing==='down'
            const w=tile*(horizontal?3:1)/2,h=tile*(horizontal?1:3)/2
            const bounds=expandFandralFlameSlashBounds({minX:target.x-w,maxX:target.x+w,minY:target.y-h,maxY:target.y+h})
            return bounds
        }
        const targetCell = u.scene.grid.worldToCell(target.x, target.y)
        if (!targetCell) return

        const cells = getFandralFlameSlashCells(targetCell, u.facing, u.scene.grid.cols, u.scene.grid.rows)
        if (cells.length === 0) return

        return scaleCleaveBounds(getCleaveBounds(u,cells), HELYNA_BEAR_CLEAVE_SIZE_MULTIPLIER)
}
export function scaleCleaveBounds(bounds: FandralFlameSlashBounds, multiplier: number): FandralFlameSlashBounds {
        const centerX = (bounds.minX + bounds.maxX) / 2
        const centerY = (bounds.minY + bounds.maxY) / 2
        const halfWidth = ((bounds.maxX - bounds.minX) * multiplier) / 2
        const halfHeight = ((bounds.maxY - bounds.minY) * multiplier) / 2

        return {
            minX: centerX - halfWidth,
            maxX: centerX + halfWidth,
            minY: centerY - halfHeight,
            maxY: centerY + halfHeight,
        }
    }

export function getCreatureHitBounds(creature: Creature): FandralFlameSlashBounds {
        if (creature.body) {
            return {
                minX: creature.body.x,
                maxX: creature.body.x + creature.body.width,
                minY: creature.body.y,
                maxY: creature.body.y + creature.body.height,
            }
        }

        const bounds = creature.getBounds()
        return {
            minX: bounds.left,
            maxX: bounds.right,
            minY: bounds.top,
            maxY: bounds.bottom,
        }
    }

export function getCleaveBounds(u:Creature,cells: FandralGridCell[]): FandralFlameSlashBounds {
        const centers = cells.map((cell) => u.scene.grid.cellToCenter(cell.col, cell.row))

        return expandFandralFlameSlashBounds({
            minX: Math.min(...centers.map((center) => center.x)) - u.scene.grid.cellW / 2,
            maxX: Math.max(...centers.map((center) => center.x)) + u.scene.grid.cellW / 2,
            minY: Math.min(...centers.map((center) => center.y)) - u.scene.grid.cellH / 2,
            maxY: Math.max(...centers.map((center) => center.y)) + u.scene.grid.cellH / 2,
        })
    }
