import { Character } from "../character/Character"
import type { CharacterSheet } from "../character/CharacterSheet"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { Creature } from "../Creature"
import type { Game } from "../../scenes/Game"
import { CassioBolt } from "../../objects/Projectile/CassioBolt"
import { LastRitesFx } from "../../fx/LastRitesFx"
import { Lifetime } from "../../tools/Lifetime"
import { destination, strikeDestination, groupOf, markVictim, position, riteDamage, rites, vulnerable, type Point, type RitePhase } from "./LastRites"

export type RiteState = {
    origin: Point
    victim?: Creature
    group?: string
    phase: RitePhase
    impact?: Point
}
type Execution = RiteState & { life: Lifetime; timer?: Phaser.Time.TimerEvent; duration: number; effect?: LastRitesFx; reveal?: () => void }

export class Cassio extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth: 285, baseAttackDamage: 35, baseAttackSpeed: .85, baseCritChance: 20,
        baseAttackRange: 4, baseMaxMana: 100, abilityName: "Últimos Ritos",
    }
    private execution?: Execution
    private priorityGroup?: string
    private chosen?: Creature
    constructor(scene: Game, id: string) {
        super(scene, "cassio", id)
        this.mana = rites.initialMana
    }
    static override describeAbility(sheet: CharacterSheet) {
        return `Marks the foe with the lowest [success.main:health percentage], vanishes into shadow and strikes from behind for [primary.main:${Math.round(riteDamage(sheet))} Holy damage][error.main: (${rites.ad*100}% AD)][info.main: (${rites.ap*100}% AP)]. The dagger can critically strike. Returns to his starting position.`
    }
    override refreshStats() {
        const prior = this.mana
        super.refreshStats()
        this.mana = this.scene.state === "fighting" ? prior : rites.initialMana
        this.hud?.showResource(this.mana,this.maxMana)
    }
    override reset() {
        this.execution?.life.dispose()
        this.priorityTarget = undefined
        super.reset()
        this.mana = rites.initialMana
    }
    override landAttack() {
        if (!this.active || this.casting || !this.target || !vulnerable(this.target)) return
        new CassioBolt(this,this.target).fire(this.target)
    }
    override get isInvulnerable() { return this.execution?.phase === "hidden" || super.isInvulnerable }
    override takeDamage(...args: Parameters<Creature["takeDamage"]>) {
        return this.isInvulnerable ? 0 : super.takeDamage(...args)
    }
    override canStartAbility() {
        if (this.scene.isAdventureReplica || this.execution || this.casting || this.rooted || this.manaLocked || !this.canBeTargeted) return false
        this.chosen = markVictim(this)
        return !!this.chosen
    }
    override castAbility() {
        const victim = this.chosen
        this.chosen = undefined
        if (!victim) return false
        this.beginRite({origin:position(this), victim, group:groupOf(victim), phase:"hidden"}, rites.hidden)
        return true
    }
    get ritual() { return this.execution }
    get remainingRite() {
        const e = this.execution
        return e ? e.duration * (1-(e.timer?.getProgress() ?? 0)) : 0
    }
    beginRite(state: RiteState, duration: number) {
        this.execution?.life.dispose()
        const life = new Lifetime()
        const e: Execution = {...state, life, duration}
        this.execution = e
        const scene = this.scene
        const restore = () => {
            e.effect?.destroy()
            this.execution = undefined
            this.casting = false
            this.stopChanneling()
            this.target = undefined
            if (this.active && this.health > 0 && this.scene) {
                this.setPurchaseVisible(true)
                if (e.phase === "exposed" && (scene.state === "fighting" || (scene.usesBoard && scene.roundFlow.isEnding))) {
                    const home = destination(this,e.origin)
                    if (home && (home.x !== this.x || home.y !== this.y)) this.teleportTo(home.x,home.y,true)
                }
            }
        }
        life.add(restore).bindTo(this,["died","destroy","frozen","interrupt-channel"]).bindTo(scene.events,["shutdown","gamestate"])
        life.add(scene.onRoundDispose(()=>life.dispose()))
        this.priorityTarget = undefined
        this.control?.cancelPendingAttack?.()
        this.animator.stop()
        this.attacking = false
        this.stopMoving()
        this.startChanneling()
        this.casting = true
        this.target = e.victim
        if (state.phase === "hidden") {
            if (e.victim && vulnerable(e.victim)) e.effect = new LastRitesFx(e.victim,"mark")
            new LastRitesFx(this,"vanish")
            this.canBeTargeted = false
            this.setPurchaseVisible(false)
            const icons = [...this.items].filter(item => item.sprite?.visible)
            for (const item of icons) item.hideEquippedIcon()
            const reveal = () => {
                life.release(reveal)
                this.canBeTargeted = true
                for (const item of icons) if (this.items.has(item) && item.sprite?.active) item.sprite.setVisible(true)
                e.reveal = undefined
            }
            life.add(reveal)
            e.reveal = reveal
            this.removeFromEnemyTarget()
        } else this.showImpact(e)
        this.schedule(e,duration)
    }
    private schedule(e: Execution, duration: number) {
        e.duration = duration
        e.timer = this.scene.scheduleRoundCall(duration,()=>{
            if (this.execution !== e || e.life.disposed) return
            if (!this.active || this.frozen || this.health<=0 || this.scene.state!=="fighting") return e.life.dispose()
            if (e.phase === "hidden") this.strike(e)
            else this.finishRite(e)
        })
        e.life.addTimer(e.timer)
    }
    private showImpact(e: Execution) {
        e.reveal?.()
        this.setPurchaseVisible(true)
        const key = `${this.getAnimationTextureName()}-casting-${this.facing}`
        this.play({key,repeat:0,frameRate:7000/rites.exposed})
        e.effect = new LastRitesFx(this,"cross")
        if (e.impact) e.effect.setPosition(e.impact.x,e.impact.y-14)
    }
    private strike(e: Execution) {
        e.effect?.destroy()
        const strike = strikeDestination(this,e.victim,e.group)
        if (!strike) {
            e.life.dispose()
            new LastRitesFx(this,"emerge")
            return
        }
        const {victim, point:p} = strike
        e.victim = this.target = victim
        e.phase = "exposed"
        e.impact = position(victim)
        if (p) this.teleportTo(p.x,p.y)
        this.facing = Math.abs(this.x-victim.x)>Math.abs(this.y-victim.y) ? this.x>victim.x?"left":"right" : this.y>victim.y?"up":"down"
        new LastRitesFx(this,"emerge")
        this.showImpact(e)
        this.schedule(e,rites.exposed)
        const hit = this.calculateDamage(riteDamage(this))
        victim.takeDamage(hit.value,this,"holy",hit.crit,true,this.abilityName)
        // A final kill synchronously ends the round and returns us via restore().
        // Start the cosmetic burst after the idle event has swept the combat FX.
        if (this.scene?.usesBoard && this.scene.roundFlow.isEnding && !victim.active && e.life.disposed)
            this.shatter(e)
    }
    private shatter(e: Execution) {
        if (e.impact) new LastRitesFx(this,"shatter").setPosition(e.impact.x,e.impact.y-14)
    }
    private finishRite(e: Execution) {
        const t = e.victim
        this.shatter(e)
        new LastRitesFx(this,"vanish")
        e.life.dispose()
        new LastRitesFx(this,"emerge")
        this.target = this.priorityTarget = t && vulnerable(t) ? t : undefined
        this.priorityGroup = e.group
    }
    savedPriority(ids: Map<Creature,string>) {
        const t = this.priorityTarget
        const group = this.priorityGroup
        const victim = t && ids.get(t)
        if (t && victim && group && groupOf(t) === group && vulnerable(t))
            return {phase:"priority", victim, group} as const
    }
    restorePriority(t: Creature | undefined, group: string) {
        this.priorityTarget = t && vulnerable(t) && groupOf(t) === group &&
            this.getEnemyTeam().getChildren(true,true).includes(t) ? t : undefined
        this.priorityGroup = this.priorityTarget ? group : undefined
    }
    override selfUpdate(delta:number) {
        const t = this.priorityTarget
        if (t && (!vulnerable(t) || (this.control && groupOf(t) !== this.priorityGroup))) this.priorityTarget = undefined
        super.selfUpdate(delta)
    }
}
