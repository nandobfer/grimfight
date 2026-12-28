import { during, occurrenceId } from "../../systems/Audio/CombatAudio"
import { Game } from "../../scenes/Game"
import { combatDelta } from "../../systems/CombatClock"
import { SilviaChainsFx } from "../../fx/SilviaChainsFx"
import { Character } from "../character/Character"
import { Creature } from "../Creature"
import { attackVariantAt } from "../AttackVariant"
import {
    calculateSilviaChainDamage,
    calculateSilviaPassiveBonuses,
    getSilviaChainPoint,
    getSilviaPullDestination,
    SILVIA_CHAIN_HIT_DISTANCE,
    SILVIA_CHAIN_MAX_DURATION_MS,
    SILVIA_CASTING_FRAME_RATE,
    SILVIA_CHAIN_TRAVEL_MS,
    SILVIA_HAND_OFFSETS,
    SILVIA_PULL_DURATION_MS,
} from "./SilviaChains"
import type { SilviaPoint } from "./SilviaChains"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

type ZoneWithBody = Phaser.GameObjects.Zone & { body?: Phaser.Physics.Arcade.Body }
type RoundFxObject = Phaser.GameObjects.GameObject & { scene?: Phaser.Scene }

interface ChainState {
    hitbox: ZoneWithBody
    start: SilviaPoint
    progress: number
    lateralOffset: number
    overlap?: Phaser.Physics.Arcade.Collider
}

type SilviaSheet = CharacterSheet & { externalAbilityPower?: number; externalMaxHealth?: number }

const silviaChainHitboxSize = 18

export class Silvia extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 0.72,
        baseAttackDamage: 20,
        baseMaxMana: 90,
        baseMaxHealth: 425,
        baseArmor: 10,
        abilityName: "Correntes da Matriarca",
    }

    private readonly activeFxCleanups = new Set<() => void>()
    private readonly recentChainTargets = new Set<Creature>()
    private passiveMaxHealthBonus = 0
    private passiveAbilityPowerBonus = 0
    /** Attacks Silvia played (`getAttackingAnimation`); visual only, never reset by stats. */
    private attacksPlayed = 0

    constructor(scene: Game, id: string) {
        super(scene, "silvia", id)
    }

    static override describeAbility(sheet: SilviaSheet): string {
        // A fresh unit (store offer) has no passive bonus yet: all of its stats are external.
        const passive = calculateSilviaPassiveBonuses(sheet.externalAbilityPower ?? sheet.abilityPower, sheet.externalMaxHealth ?? sheet.maxHealth)
        const damage = calculateSilviaChainDamage(sheet.abilityPower)

        return `Passiva: Silvia ganha [success.main:${Math.round(
            passive.maxHealthBonus
        )} de vida máxima] [info.main:(130% AP)] e [info.main:${Math.round(
            passive.abilityPowerBonus
        )} de AP] [success.main:(5% vida máxima)].

Ao conjurar [primary.main:${sheet.abilityName}], Silvia protege o aliado mais ferido, lançando duas correntes arcanas contra o inimigo que o ameaça. As correntes causam [info.main:${Math.round(
            damage
        )} (135% AP)] de dano sombrio, puxam o alvo para frente de Silvia e o forçam a atacá-la. Se nenhum aliado estiver sob ameaça, Silvia prende o inimigo mais distante.`
    }

    override abilitySheet(): SilviaSheet {
        return {
            ...super.abilitySheet(),
            externalAbilityPower: this.getExternalAbilityPower(),
            externalMaxHealth: this.getExternalMaxHealth(),
        }
    }

    /**
     * Alternates the two strikes (`AttackVariant`) instead of drawing them, with the atlas and with
     * silvia.svg alike: the choice is visual, and the gameplay RNG (`Phaser.Math.RND`) also rolls the loot.
     */
    override getAttackingAnimation(): string {
        return attackVariantAt(this.attacksPlayed++)
    }

    override castAbility(multiplier = 1): boolean | void {
        const excludedTargets = multiplier !== 1 ? this.recentChainTargets : undefined
        if (multiplier === 1) this.recentChainTargets.clear()

        const target = this.getSilviaCastTarget(excludedTargets) ?? this.getSilviaCastTarget()
        if (!target) {
            this.target = undefined
            return false
        }

        this.recentChainTargets.add(target)
        this.casting = true
        this.target = target
        this.updateFacingDirection()
        this.startChanneling()
        this.playCastingAnimation()
        this.launchChains(target, multiplier)
    }

    override refreshStats(): void {
        super.refreshStats()
        this.cleanupActiveFx()
        this.recentChainTargets.clear()
        this.passiveMaxHealthBonus = 0
        this.passiveAbilityPowerBonus = 0
        this.syncPassiveBonuses()
        this.gainMana(this.maxMana * 0.3)
    }

    override update(time: number, delta: number): void {
        super.update(time, delta)
        if (this.active) this.syncPassiveBonuses()
    }

    override destroy(fromScene?: boolean): void {
        this.cleanupActiveFx()
        super.destroy(fromScene)
    }

    rebuildPassive(){
        this.passiveMaxHealthBonus=this.passiveAbilityPowerBonus=0
        this.syncPassiveBonuses()
    }
    private syncPassiveBonuses(): void {
        const bonuses = calculateSilviaPassiveBonuses(this.getExternalAbilityPower(), this.getExternalMaxHealth())
        const maxHealthDelta = bonuses.maxHealthBonus - this.passiveMaxHealthBonus
        const abilityPowerDelta = bonuses.abilityPowerBonus - this.passiveAbilityPowerBonus

        if (Math.abs(maxHealthDelta) < 0.001 && Math.abs(abilityPowerDelta) < 0.001) return

        this.maxHealth += maxHealthDelta
        this.health = Phaser.Math.Clamp(this.health + maxHealthDelta, 0, this.maxHealth)
        this.addStatValue("abilityPower", abilityPowerDelta)
        this.passiveMaxHealthBonus = bonuses.maxHealthBonus
        this.passiveAbilityPowerBonus = bonuses.abilityPowerBonus
        this.updateHealthUi()
    }

    private getExternalAbilityPower(): number {
        return this.attributes.power.excluding(this.passiveAbilityPowerBonus)
    }

    private getExternalMaxHealth(): number {
        return this.maxHealth - this.passiveMaxHealthBonus
    }

    private getSilviaCastTarget(excludedTargets?: Set<Creature>): Creature | undefined {
        const threatenedAlly = this.getLowestHealthThreatenedAlly(excludedTargets)
        const protectorTarget = threatenedAlly ? this.getClosestEnemyTargeting(threatenedAlly, excludedTargets) : undefined
        if (protectorTarget) return protectorTarget

        return this.getFarthestEnemy(excludedTargets)
    }

    private getLowestHealthThreatenedAlly(excludedTargets?: Set<Creature>): Creature | undefined {
        const allies = this.team
            .getChildren(true, true)
            .filter((ally) => ally !== this && ally.active && ally.health > 0 && this.control?.local?.(ally)!==false) as Creature[]

        let chosen: Creature | undefined
        let chosenHealthFraction = Number.POSITIVE_INFINITY

        for (const ally of allies) {
            if (!this.getClosestEnemyTargeting(ally, excludedTargets)) continue

            const healthFraction = ally.maxHealth > 0 ? ally.health / ally.maxHealth : 1
            if (!chosen || healthFraction < chosenHealthFraction) {
                chosen = ally
                chosenHealthFraction = healthFraction
            }
        }

        return chosen
    }

    private getClosestEnemyTargeting(ally: Creature, excludedTargets?: Set<Creature>): Creature | undefined {
        const enemies = this.getEnemyTeam()
            .getChildren(true, true)
            .filter((enemy) => !excludedTargets?.has(enemy) && enemy.active && enemy.canBeTargeted && enemy.target === ally&&this.control?.local?.(enemy)!==false) as Creature[]

        let chosen: Creature | undefined
        let chosenDistance = Number.POSITIVE_INFINITY

        for (const enemy of enemies) {
            const distance = Phaser.Math.Distance.Between(this.x, this.y, enemy.x, enemy.y)
            if (!chosen || distance < chosenDistance) {
                chosen = enemy
                chosenDistance = distance
            }
        }

        return chosen
    }

    private getFarthestEnemy(excludedTargets?: Set<Creature>): Creature | undefined {
        const enemies = this.getEnemyTeam()
            .getChildren(true, true)
            .filter((enemy) => !excludedTargets?.has(enemy) && enemy.active && enemy.canBeTargeted&&this.control?.offensive?.(enemy)!==false) as Creature[]

        let chosen: Creature | undefined
        let chosenDistance = Number.NEGATIVE_INFINITY

        for (const enemy of enemies) {
            const distance = Phaser.Math.Distance.Between(this.x, this.y, enemy.x, enemy.y)
            if (!chosen || distance > chosenDistance) {
                chosen = enemy
                chosenDistance = distance
            }
        }

        return chosen
    }

    private playCastingAnimation(): void {
        const key = `${this.getAnimationTextureName()}-casting-${this.facing}`
        this.play({ key, frameRate: SILVIA_CASTING_FRAME_RATE, repeat: -1 }, true)
    }

    private chainSerial=0
    private readonly actions=new Set<()=>{target:Creature;multiplier:number;remaining:number;progress:number;destination?:SilviaPoint}>()
    visualChains(){
        return Array.from(this.actions,get=>{
            const {target,progress,destination}=get(),end=this.getTargetAnchor(target)
            const strand=(side:-1|1)=>({start:this.getHandAnchor(side),progress,lateralOffset:side*Math.max(28,Math.min(68,Math.hypot(end.x-this.x,end.y-this.y)*0.34))})
            return {id:this.chainSerial,depth:this.depth+13,end,left:strand(-1),right:strand(1),pull:destination?progress:undefined}
        })
    }
    chains(ids:Map<Creature,string>){
        return Array.from(this.actions,read=>{const state=read();return {...state,target:ids.get(state.target)}}).filter(s=>s.target)
    }
    resumeChains(states:ReturnType<Silvia['chains']>,units:Map<string,Creature>){
        for(const state of states){
            const target=units.get(state.target!)
            if(!target?.active)continue
            if(!state.destination){this.casting=true;this.startChanneling();this.playCastingAnimation()}
            this.launchChains(target,state.multiplier,state)
        }
    }
    private launchChains(target: Creature, multiplier: number,state?:ReturnType<Silvia['chains']>[number]): void {
        this.chainSerial++
        const chains: ChainState[] = [
            this.createChainState(-1, target),
            this.createChainState(1, target),
        ]
        const fx = new SilviaChainsFx(this.scene, this.depth + 13, chains, this.getTargetAnchor(target))
        if(!state)this.scene.audioDirector?.emit("chainsOut",this,this,false,target,occurrenceId(chains))
        if(state?.destination){
            for(const c of chains)this.destroyRoundFx(c.hitbox)
            fx.pull(this.getHandAnchor(-1),this.getHandAnchor(1),this.getTargetAnchor(target),state.progress)
            return this.pullTargetToFront(target,fx,state)
        }
        if(state)for(const c of chains)c.progress=state.progress
        let transferred = false
        let resolved = false
        let cleaned = false
        let lifespanTimer: Phaser.Time.TimerEvent | undefined
        const read=()=>({target,multiplier,progress:chains[0].progress,remaining:lifespanTimer?.getRemaining()??0})
        this.actions.add(read)

        const hitTarget = () => {
            if (cleaned || resolved) return
            if (!target.active || !this.active || this.scene.state !== "fighting"||this.control?.clearLine(this,target)===false) {
                cleanup()
                return
            }

            resolved = true
            fx.pull(this.getHandAnchor(-1), this.getHandAnchor(1), this.getTargetAnchor(target), 0)
            const { value, crit } = this.calculateDamage(calculateSilviaChainDamage(this.abilityPower, multiplier))
            during(this,{victim:target,specific:"chainsLock"},()=>target.takeDamage(value, this, "dark", crit, true, this.abilityName))
            this.onHit(target)
            if (!target.frozen && target.active && this.active && this.scene.state === "fighting") {
                transferred = true
                this.pullTargetToFront(target, fx)
            }
            cleanup()
        }
        const updateChains = (_rawTime: number, rawDelta: number) => {
            const delta = combatDelta(this.scene, rawDelta)
            if (cleaned || !this.active || !target.active || this.scene.state !== "fighting") {
                cleanup()
                return
            }

            const targetAnchor = this.getTargetAnchor(target)
            for (const chain of chains) {
                chain.progress = Math.min(1, chain.progress + delta / SILVIA_CHAIN_TRAVEL_MS)
                const head = getSilviaChainPoint(chain.start, targetAnchor, chain.progress, chain.lateralOffset)
                chain.hitbox.setPosition(head.x, head.y)
                chain.hitbox.body?.reset(head.x, head.y)
                if (Phaser.Math.Distance.Between(head.x, head.y, targetAnchor.x, targetAnchor.y) <= SILVIA_CHAIN_HIT_DISTANCE) {
                    hitTarget()
                    return
                }
            }

            fx.flight(targetAnchor)
        }
        const cleanup = () => {
            if (cleaned) return
            cleaned = true
            if(!state)this.scene.audioDirector?.cancelCue?.(occurrenceId(chains))
            this.scene.events.off("update", updateChains)
            this.actions.delete(read)
            this.scene.events.off("gamestate", stopChains)
            target.off("destroy", stopChains)
            target.off("died", stopChains)
            lifespanTimer?.remove(false)
            lifespanTimer = undefined

            for (const chain of chains) {
                chain.overlap?.destroy()
                if (chain.hitbox.active) this.destroyRoundFx(chain.hitbox)
            }

            this.off("died", stopChains)
            unregister()
            if (!transferred) fx.endFlight()
            this.activeFxCleanups.delete(stopChains)
            this.stopChanneling()
            this.casting = false
        }
        const stopChains = () => cleanup()

        for (const chain of chains) {
            chain.overlap = this.scene.physics.add.overlap(chain.hitbox, target, hitTarget)
            chain.hitbox.once("destroy", () => cleanup())
        }
        const unregister = this.scene.onRoundDispose(stopChains)
        this.once("died", stopChains)
        this.scene.events.on("update", updateChains)
        this.scene.events.once("gamestate", stopChains)
        target.once("destroy", stopChains)
        target.once("died", stopChains)
        lifespanTimer = this.scene.time.delayedCall(state?.remaining??SILVIA_CHAIN_MAX_DURATION_MS, cleanup)
        this.activeFxCleanups.add(stopChains)
    }

    private createChainState(side: -1 | 1, target: Creature): ChainState {
        const start = this.getHandAnchor(side)
        const hitbox = this.scene.add.zone(start.x, start.y, silviaChainHitboxSize, silviaChainHitboxSize) as ZoneWithBody
        const targetAnchor = this.getTargetAnchor(target)
        const distance = Phaser.Math.Distance.Between(start.x, start.y, targetAnchor.x, targetAnchor.y)

        this.trackRoundFx(hitbox)
        this.scene.physics.add.existing(hitbox)
        hitbox.body?.setCircle(silviaChainHitboxSize / 2)
        if (hitbox.body) hitbox.body.allowGravity = false

        return {
            hitbox,
            start,
            progress: 0,
            lateralOffset: side * Math.max(28, Math.min(68, distance * 0.34)),
        }
    }

    private getHandAnchor(side: -1 | 1): SilviaPoint {
        const offset = SILVIA_HAND_OFFSETS[this.facing][side]

        return { x: this.x + offset.x, y: this.y + offset.y }
    }

    private getTargetAnchor(target: Creature): SilviaPoint {
        return { x: target.x, y: target.y - 18 }
    }

    private pullTargetToFront(target: Creature, fx: SilviaChainsFx,state?:ReturnType<Silvia['chains']>[number]): void {
        const destination = state?.destination??getSilviaPullDestination({ x: this.x, y: this.y }, { x: target.x, y: target.y }, this.facing)
        if(this.control?.canPull?.(target,destination)===false){fx.destroy();return}
        if(!state) this.scene.audioDirector?.emit("chainsIn",target,this,false,target,occurrenceId(fx))
        let cleaned = false
        let tween: Phaser.Tweens.Tween | undefined
        const previousMoveLocked = target.moveLocked
        const hideChains = () => fx.destroy()
        const duration=state?.remaining??SILVIA_PULL_DURATION_MS
        const read=()=>{const remaining=duration*(1-(tween?.progress??0));return {target,destination,remaining,progress:1-remaining/SILVIA_PULL_DURATION_MS,multiplier:1}}
        this.actions.add(read)

        target.stopMoving()
        target.moveLocked = true

        const cleanup = (complete = false) => {
            if (cleaned) return
            cleaned = true
            if(!state)this.scene.audioDirector?.cancelCue?.(occurrenceId(fx))
            this.scene.events.off("gamestate", stopPull)
            this.actions.delete(read)
            target.off("destroy", stopPull)
            target.off("died", stopPull)
            target.off("frozen", stopPull)
            this.activeFxCleanups.delete(stopPull)
            unregister()
            this.off("died", hideChains)
            hideChains()
            if (tween) {
                tween.stop()
                this.scene.tweens.remove(tween)
                tween = undefined
            }
            if (target.active) {
                target.moveLocked = previousMoveLocked
                target.body?.reset(target.x, target.y)
                if (!target.frozen) target.emit("move", target, target.x, target.y)
                if (complete) {
                    this.taunt(target)
                    if(this.active && this.canBeTargeted && target.active && target.target===this)
                        this.scene.audioDirector?.emit("chainsTaunt",target,this,false,target)
                }
            }
        }
        const stopPull = () => cleanup(false)
        const unregister = this.scene.onRoundDispose(stopPull)
        this.once("died", hideChains)

        this.scene.events.once("gamestate", stopPull)
        target.once("destroy", stopPull)
        target.once("died", stopPull)
        target.once("frozen", stopPull)
        this.activeFxCleanups.add(stopPull)

        tween = this.scene.tweens.add({
            targets: target,
            x: destination.x,
            y: destination.y,
            duration,
            ease: "Cubic.easeOut",
            onUpdate: (current: Phaser.Tweens.Tween) => {
                if (cleaned) return
                target.body?.reset(target.x, target.y)
                fx.pull(this.getHandAnchor(-1), this.getHandAnchor(1), this.getTargetAnchor(target), state?read().progress:current.progress)
            },
            onComplete: () => cleanup(true),
            onStop: () => cleanup(false),
        })
    }

    private trackRoundFx<T extends RoundFxObject>(object: T): T {
        this.scene.perRoundFx.add(object)
        return object
    }

    private destroyRoundFx(object?: RoundFxObject): void {
        if (!object) return

        this.scene.perRoundFx.remove(object, false, false)
        if (object.scene) object.destroy(true)
    }

    private cleanupActiveFx(): void {
        for (const cleanup of [...this.activeFxCleanups]) {
            cleanup()
        }
        this.activeFxCleanups.clear()
        this.casting = false
        if (this.attackLocked || this.moveLocked || this.manaLocked) {
            this.stopChanneling()
        }
    }
}
