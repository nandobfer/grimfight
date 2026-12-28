import { during } from "../../systems/Audio/CombatAudio"
import { Hot } from "../../objects/StatusEffect/Hot"
import { Game } from "../../scenes/Game"
import {resolveSpawn} from '../../systems/Movement/Spawn'
import { Character } from "../character/Character"
import { Creature } from "../Creature"
import { LeavesFx } from "../../fx/LeavesFx"
import { WindRazor } from "../../objects/Projectile/WindRazor"
import { WindBreeze } from "../../fx/WindBreezeFx"
import { RenewingMistChannel } from "../../fx/RenewingMistChannel"
import { Lifetime } from "../../tools/Lifetime"
import { EventBus } from "../../tools/EventBus"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

export class Chichi extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 1,
        baseAttackDamage: 30,
        baseMaxMana: 150,
        baseAttackRange: 1,
        baseMaxHealth: 500,
        abilityName: "Ki Clone",
    }

    clone: Chichi | undefined = undefined
    private invocation: Lifetime | undefined = undefined
    soothingMist: RenewingMistChannel | undefined = undefined
    renewingMist: Hot | undefined = undefined

    constructor(scene: Game, id: string) {
        super(scene, "chichi", id)
        // this.createAnimations()
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Summons a ki clone to fight by your side. The clone has 50% of your health, but cannot use abilities. Lasts for 5 seconds.

Front: The clone taunts your target and your attacks heals it for [success.main:${Math.round(sheet.abilityPower * 0.1)} (10% AP) (Enveloping Mist)].

Middle: The clone dashes towards the fartest enemy, targeting it. Your attacks makes it launch a Ki Orb at your target, dealing [error.main:${Math.round(
            sheet.abilityPower * 0.5 + sheet.attackDamage * 1
        )} (100% AD)] [info.main:(50% AP)] damage.

Back: The clone channels [success.main:Renewing Mist] at the ally with the lowest health, healing them for [success.main:${Math.round(
            sheet.abilityPower * 1.75
        )}] [info.main:(175% AP)] over 5 seconds. Your attacks triggers [success.main:Vivify] on that ally, instantly healing them for [success.main:${Math.round(
            sheet.abilityPower * 0.25
        )}] [info.main:(25% AP)].`
    }

    createHealingBeam(target: Creature,existing?:Hot) {
        this.destroyHealingBeam()
        const beam = new RenewingMistChannel(target, this)
        this.soothingMist = beam
        const finish=this.scene.audioDirector?.physical?.follow("kiMist",this,this,target)
        beam.once("destroy", () => {
            finish?.()
            if (this.soothingMist === beam) this.soothingMist = undefined
        })
        this.scene.perRoundFx.add(beam)

        const sceneRef = this.scene
        class RenewingMistBreezeFx extends WindBreeze {
            constructor(target: Creature) {
                super(sceneRef, target.x, target.y)
            }
        }

        if(existing){this.renewingMist=existing;existing.fx=RenewingMistBreezeFx;return}
        this.renewingMist = new Hot({
            abilityName: "Renewing Mist",
            duration: 5000,
            value: this.abilityPower * 1.75,
            tickRate: 200,
            target: target,
            user: this.master || this,
            valueType: "total",
            fx: RenewingMistBreezeFx,
        })
        this.renewingMist.start()
    }

    destroyHealingBeam() {
        if (this.soothingMist) {
            this.soothingMist.destroy()
            this.soothingMist = undefined
        }

        this.renewingMist?.expire()
        this.renewingMist = undefined
    }

    cloneUntil=0
    override castAbility(): void {this.invoke()}
    invoke(remaining?:number,position?:{x:number;y:number}) {
        this.casting = true

        this.clone = this.makeClone(position)
        if(!this.clone){this.casting=false;return}
        this.manaLocked = true

        const clone = this.clone
        const life = new Lifetime()
        this.invocation = life
        const discard = () => {
            if (this.clone === clone) this.destroyClone(false)
        }
        life.add(this.scene.onRoundDispose(discard))
        life.on(EventBus, "gamestate", (state: string) => { if (state === "idle") discard() })
        life.on(this.scene.events, "shutdown", discard)
        life.on(this.scene.events, "destroy", discard)
        life.once(clone, "destroy", () => {
            if (this.clone === clone) this.releaseClone(clone)
        })
        const duration=remaining??5000
        this.cloneUntil=(this.scene.combatClock?.nowMs??0)+duration
        life.addTimer(this.scene.scheduleRoundCall(duration, () => {
            if (this.clone === clone) this.destroyClone()
        }))

        const placement = this.getPlacement()
        const audio=remaining===undefined?this.scene.audioDirector:undefined

        switch (placement) {
            case "front":
                audio?.emit("kiGuard",clone,clone,false,this.target)
                if (this.target) {
                    this.clone.target = this.target
                    this.target.target = this.clone
                    this.target.control?.provoke?.(this.clone)
                }

                this.landAttack = this.tankAttack.bind(this)
                break
            case "middle":
                const target = this.control?this.getEnemyTeam().getChildren(true,true).filter(t=>this.control?.local?.(t)).sort((a,b)=>Math.hypot(b.x-this.x,b.y-this.y)-Math.hypot(a.x-this.x,a.y-this.y))[0]:this.getFartestEnemy()
                if(target&&this.control&&remaining===undefined)this.control.approach?.(this.clone,target)
                else if (target&&!this.control) {
                    const position = target.randomPointAround()
                    const stop=audio?.physical?.follow("kiDash",clone,clone,target)
                    if(stop){
                        life.add(stop)
                        life.once(clone,"frozen",stop)
                    }
                    this.clone.dashTo(position.x, position.y,stop)
                    this.clone.target = target
                }
                this.landAttack = this.dpsAttack.bind(this)
                break

            case "back":
                this.landAttack = this.healerAttack.bind(this)
                this.clone.newTarget = this.clone.newHealerTarget.bind(this.clone)
                this.clone.withTargetUpdate = this.clone.healerUpdate.bind(this.clone)

                this.clone.startChanneling()
                if(!this.control)this.clone.teleportTo(this.boardX, this.boardY)
                // this.clone.glowTemporarily(0x00ff88, 5, 4500)

                // Set initial target for healing
                this.clone.target = this.clone.newHealerTarget()

                break
        }
        if(remaining===undefined){
            audio?.emit("kiSpawn",clone,clone)
            new LeavesFx(this.scene, this.clone.x, this.clone.y, "arrival")
        }

        this.casting = false
        return clone
    }

    tankAttack() {
        super.landAttack()

        if (this.clone) {
            const { value } = this.calculateDamage(this.abilityPower * 0.1)
            this.clone.heal(value, { healer: this, source: "Enveloping Mist" })
        }
    }

    dpsAttack() {
        super.landAttack()

        this.prepareOrb()
    }
    private readonly orbs=new Map<WindRazor,()=>{x:number;y:number;remaining:number}>()
    orbState(){return Array.from(this.orbs.values(),get=>get())}
    prepareOrb(state?:{x:number;y:number;remaining:number}){
        if (this.clone && !this.clone.frozen) {
            const clone = this.clone
            const life = this.invocation
            const { x, y } = state??clone.randomPointAround(false, true)
            const razor = new WindRazor(this.scene, clone.x, clone.y, clone).setVisible(true)
            const finish=this.scene.audioDirector?.physical?.follow("kiGather",clone,clone)
            this.scene.perRoundFx.add(razor)
            const cancel = () => razor.destroy()
            life?.add(cancel)
            let cancelled = false
            const timer = this.scene.scheduleRoundCall(state?.remaining??Phaser.Math.FloatBetween(200, 800), () => {
                if (cancelled) return
                finish?.()
                this.orbs.delete(razor)
                razor.off("destroy", stopPreparation)
                clone.off("frozen", cancel)
                life?.release(cancel)
                // Death alone leaves the invocation and its prepared shot intact.
                if (this.clone !== clone || !clone.target) {
                    cancel()
                    return
                }

                this.armOrb(razor)
                razor.fire(clone.target, x, y)
            })
            if(this.control){
                this.orbs.set(razor,()=>({x,y,remaining:timer.getRemaining()}))
                razor.once('destroy',()=>this.orbs.delete(razor))
            }
            function stopPreparation() {
                finish?.()
                cancelled = true
                clone.off("frozen", cancel)
                timer.remove(false)
                life?.release(cancel)
            }
            razor.once("destroy", stopPreparation)
            clone.once("frozen", cancel)
        }
    }

    armOrb(razor:WindRazor){
        razor.onHit = (target) => {
            during(this,{victim:target,specific:"kiHit",motion:razor.flightSound},()=>{
                razor.destroy(true)
                const { value, crit } = this.calculateDamage(this.abilityPower * 0.5 + this.attackDamage)
                target.takeDamage(value, this, "normal", crit, true, "Ki Orb")
            })
        }
    }
    healerAttack() {
        super.landAttack()

        if (this.clone?.target) {
            const { value } = this.calculateDamage(this.abilityPower * 0.25)
            this.clone.target.heal(value, { healer: this, source: "Vivify" })
        }
    }

    newHealerTarget() {
        if(this.control)return this.master?.team.getChildren(true,true).filter(a=>a!==this&&a.health<a.maxHealth&&this.control?.local?.(a)).sort((a,b)=>a.health/a.maxHealth-b.health/b.maxHealth)[0]
        return this.master?.team.getLowestHealth() || undefined
    }

    healerUpdate() {
        if (this.target && this.target.active && this.target.health < this.target.maxHealth&&this.control?.local?.(this.target)!==false) {
            if (this.renewingMist?.target !== this.target) {
                this.createHealingBeam(this.target)
            }
        } else {
            this.destroyHealingBeam()
            this.target = this.newHealerTarget()
        }
    }

    makeClone(position?:{x:number;y:number}) {
        const clone = new Chichi(this.scene, this.id + "_clone")
        clone.master = this
        if(this.control){clone.level=this.level;clone.baseMaxHealth=this.baseMaxHealth}
        else clone.levelUpTo(this.level)
        const { x, y } = position??this.randomPointAround()
        clone.boardX = this.boardX
        clone.boardY = this.boardY
        this.team.minions.add(clone)
        clone.reset()
        const spawn=position??this.control?.destination??resolveSpawn(clone,{x,y})
        if(!spawn) return
        clone.teleportTo(spawn.x,spawn.y)
        // After `reset`, which restores full opacity: the ki clone stays translucent for its whole life.
        clone.setAlpha(0.4)

        clone.addStatPercent("maxHealth", -50)
        clone.addStatPercent("health", -50)

        // The clone inherits the final value, not the equipment that amplified it.
        clone.unamplifiedAttackDamage = this.attackDamage
        clone.attributes.power.reset(this.abilityPower)
        clone.armor = this.armor
        clone.attackSpeed = this.attackSpeed
        clone.speed = this.speed
        clone.attackRange = this.attackRange
        clone.critChance = this.critChance
        clone.critDamageMultiplier = this.critDamageMultiplier
        clone.manaLocked = true
        clone.maxMana = 0
        clone.mana = 0
        if(this.control)this.scene.events.emit('adventure-summon',clone)

        return clone
    }

    private releaseClone(clone: Chichi) {
        this.clone = undefined
        this.invocation?.dispose()
        this.invocation = undefined
        clone.destroyHealingBeam()
        this.manaLocked = false
        this.landAttack = super.landAttack.bind(this)
    }

    destroyClone(inCombat = true) {
        const clone = this.clone
        if (!clone) return
        this.releaseClone(clone)
        if (inCombat && this.scene?.state === "fighting") {
            if(clone.active)this.scene.audioDirector?.emit("kiLeaves",clone,clone)
            new LeavesFx(this.scene, clone.x, clone.y, "departure")
        }
        clone.destroy(true)
        if (inCombat) this.wipeCheck()
    }

    override refreshStats(): void {
        super.refreshStats()

        this.mana = this.maxMana * 0.45
    }
}
