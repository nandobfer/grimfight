import { during, occurrenceId } from "../../systems/Audio/CombatAudio"
import { healingPlot } from "../../systems/Audio/HeroAbilityAudio"
import { Game } from "../../scenes/Game"
import { Character } from "../character/Character"
import { Creature } from "../Creature"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

export class Dracula extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 1,
        baseAttackDamage: 25,
        baseMaxMana: 80,
        baseMaxHealth: 385,
        baseLifesteal: 15,
        baseSpeed: 130,
        baseCritChance: 20,
        abilityName: "Caça Sangrenta",
    }

    targetObserver = new Map<Creature, Function>()

    constructor(scene: Game, id: string) {
        super(scene, "dracula", id)
        this.once("destroy", () => this.clearTargetsObservers())
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Passive: Steals [primary.main:15%] of all damage dealt.
Passive: Heals for [success.main:${Math.round(sheet.maxHealth * 0.2)} (20% HP)] and gains [error.main:${Math.round(
            sheet.attackDamage * 0.2
        )} (20% AD)] until the end of combat when its target dies.

Active: Targets the enemy with the lowest health percentage and dashes to them, dealing [info.main:${Math.round(
            sheet.abilityPower
        )} (100% AP)] extra damage on your next attack.`
    }

    override getAttackingAnimation(): string {
        return `attacking1`
    }

    empowered=false
    arrive(){this.empowered=true}
    override landAttack(){
        if(!this.empowered)return super.landAttack()
        this.empowered=false
        during(this,{victim:this.target,specific:"bloodClaw"},()=>super.onAttackLand('dark',this.target,this.attackDamage+this.abilityPower))
    }
    override castAbility(): void {
        if(this.control?.motion && this.control.destination && this.target){
            this.observeTarget(this.target)
            this.scene.audioDirector?.emit("bloodHunt",this,this,false,this.target)
            this.control.motion.start(this.target,this.control.destination)
            const step=this.control.motion.step
            if(step)this.scene.audioDirector?.emit("bloodDash",this,this,false,this.target,occurrenceId(step))
            return
        }
        this.casting = true

        this.target = this.scene.enemyTeam.getLowestHealth() || this.target
        if(this.target)this.scene.audioDirector?.emit("bloodHunt",this,this,false,this.target)
        const original = this.onAttackLand.bind(this)

        this.onAttackLand = () => {
            this.onAttackLand = original

            if (!this.target) return 0
            return during(this,{victim:this.target,specific:"bloodClaw"},()=>super.onAttackLand("dark", this.target, this.attackDamage + this.abilityPower))
        }

        this.casting = false
    }

    override refreshStats(): void {
        super.refreshStats()

        this.onAttackLand = super.onAttackLand.bind(this)
        this.clearTargetsObservers()
    }

    override update(time: number, delta: number): void {
        super.update(time, delta)
        if(this.scene.usesBoard===false && (!this.control||!this.active||this.scene.state!=='fighting'))return this.clearTargetsObservers()

        if (this.target) {
            if (!this.targetObserver.has(this.target)) {
                this.observeTarget(this.target)
            }
        } else {
            this.clearTargetsObservers()
        }
    }

    clearTargetsObservers() {
        for (const [oldTarget, listener] of this.targetObserver) {
            oldTarget.off("died", listener, this)
            this.targetObserver.delete(oldTarget)
        }
    }

    observeTarget(creature: Creature) {
        this.clearTargetsObservers()

        const onTargetDie = () => {
            if(this.control && (!this.active || this.target!==creature))return
            this.heal(this.maxHealth * 0.2, healingPlot(this,this.abilityName,()=>{}))
            this.scene.audioDirector?.emit("bloodPrize",this,this)
            if(this.adventureCombat){
                this.adventureCombat.contact(creature)
                this.adventureCombat.blood+=this.baseAttackDamage*0.2
            }
            // todo: vampire fx
            this.addStatValue("attackDamage", this.baseAttackDamage * 0.2)
            creature.off("died", onTargetDie, this)
            this.targetObserver.delete(creature)
        }

        creature.on("died", onTargetDie, this)

        this.targetObserver.set(creature, onTargetDie)
    }
}
