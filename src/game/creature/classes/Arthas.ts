import { AlternatingAttackCharacter } from "../character/AlternatingAttackCharacter"
import { prepareStrike } from "../components/PreparedStrike"
import { sustain } from "../../systems/Audio/IceLightningAudio"
import { combatNow } from "../../systems/CombatClock"
import { FrostStrike } from "../../fx/FrostStrike"
import { FollowingLight } from "../../fx/FollowingLight"
import type { GraphicsProfile } from "../../systems/Graphics/GraphicsQuality"
import { IceSpike } from "../../fx/IceSpike"
import { Game } from "../../scenes/Game"
import { RNG } from "../../tools/RNG"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

export class Arthas extends AlternatingAttackCharacter {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 0.75,
        baseAttackDamage: 40,
        baseMaxMana: 80,
        baseMaxHealth: 475,
        baseLifesteal: 20,
        abilityName: "Frost Strike",
    }

    castsCount = 0
    followUp?:{until:number;damage:number}
    static prepareFollowUp(owner:Arthas,delay:number,damage:number){
        if(owner.control)owner.followUp={until:owner.scene.combatClock.nowMs+delay,damage}
        const start=combatNow(owner.scene,0)
        const stop=sustain(owner,"frostReady",owner,()=>Math.min(1,(combatNow(owner.scene,start)-start)/Math.max(1,delay)))
        prepareStrike(owner,delay,()=>{
            stop()
            owner.followUp=undefined
            if (owner.target && owner.control?.local?.(owner.target)!==false) new FrostStrike(owner,owner.target,damage,0.5,undefined,true)
        },()=>{stop();owner.followUp=undefined})
    }

    private readonly signatureLight: FollowingLight

    constructor(scene: Game, id: string) {
        super(scene, "arthas", id)

        this.signatureLight = new FollowingLight(this, {
            color: 0x66ddff,
            intensity: 1,
            radius: 64,
            duration: 300,
        })
    }

    override applyGraphicsProfile(profile: GraphicsProfile): void {
        super.applyGraphicsProfile(profile)
        this.signatureLight.refresh()
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Passive: Steals [primary.main:20%] of all damage dealt.

1st cast: Strikes the current target with a frost strike, dealing [error.main:${Math.round(
            sheet.attackDamage * 2 + sheet.abilityPower * 0.3
        )} (200% AD)] [info.main: (30% AP)] damage.
2nd cast: Strikes the area in front of you, dealing [error.main:${Math.round(
            sheet.attackDamage + sheet.abilityPower * 0.3
        )} (100% AD)] [info.main: (30% AP)] damage to hit enemies.
3rd cast: Summons pillars of ice under up to 3 enemies, dealing [error.main:${Math.round(
            sheet.attackDamage * 0.75 + sheet.abilityPower * 0.3
        )} (75% AD)] [info.main: (30% AP)] damage to each one.`
    }


    override castAbility(): void {
        if (!this.target) {
            return
        }

        this.casting = true
        this.castsCount += 1

        try {
            switch (this.castsCount) {
                case 1:
                    const damage = (this.attackDamage * 2 + this.abilityPower * 0.3) / 2
                    new FrostStrike(this, this.target, damage, 0.5)
                    Arthas.prepareFollowUp(this,500,damage)
                    break
                case 2:
                    new FrostStrike(this, this.target, this.attackDamage + this.abilityPower * 0.3, 1.4)
                    break
                case 3:
                    const targets = 3
                    const enemies = this.target.team.getChildren(true, true)
                    for (let i = 1; i <= targets; i++) {
                        const iceSpikesDamage = this.calculateDamage(this.attackDamage * 0.75 + this.abilityPower * 0.3)
                        const pool=this.control?.local?enemies.filter(t=>this.control?.local?.(t)):enemies
                        if(!pool.length)break
                        const target = RNG.pick(pool)
                        new IceSpike(this.scene || target.scene, target)
                        this.scene.audioDirector?.emit("icePillar",target,this,false,target,undefined,i-1)
                        target.takeDamage(iceSpikesDamage.value, this, "cold", iceSpikesDamage.crit, true, this.abilityName)
                    }

                    this.castsCount = 0
                    break
            }
        } catch (error) {}

        this.casting = false
    }

    override refreshStats(): void {
        super.refreshStats()
        this.castsCount = 0
    }

    override update(time: number, delta: number): void {
        super.update(time, delta)
    }
}
