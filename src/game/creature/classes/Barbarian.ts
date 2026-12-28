import { Game } from "../../scenes/Game"
import { Character } from "../character/Character"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

export class Barbarian extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth: 550,
        baseAttackDamage: 25,
        baseMaxMana: 0,
        baseAttackSpeed: 1.15,
        baseArmor: 10,
        abilityName: "Berserker",
    }

    manaLocked: boolean = true

    bonusAttackSpeed = 0
    bonusSpeed = 0
    missingHealthMultiplier = 1
    private raging?:boolean
    private endPulse?:()=>void

    constructor(scene: Game, id: string) {
        super(scene, "grok", id)
    }

    static override describeAbility(_sheet: CharacterSheet): string {
        return `Gains [warning.main:1%] attack speed for each percentage of health missing.`
    }

    scaleSpeedWithLife() {
        this.missingHealthMultiplier = this.multFromHealth()

        this.attackSpeed = this.bonusAttackSpeed * this.missingHealthMultiplier
        this.speed = this.bonusSpeed * this.missingHealthMultiplier
    }

    private multFromHealth(): number {
        const missingHealthPercent = this.getMissingHealthFraction()
        const multiplier = 2 - missingHealthPercent

        const rage=missingHealthPercent<=.4
        const audio=this.scene?.audioDirector
        if(audio && !this.scene.isAdventureReplica && this.scene.state==="fighting" && this.active && this.health>0){
            if(rage && !this.raging){
                if(this.raging===false)audio.emit("rageStart",this,this)
                this.endPulse=audio.physical?.follow("rageHeart",this,this)
            }
            if(!rage && this.raging){
                this.endPulse?.()
                this.endPulse=undefined
            }
            this.raging=rage
        }else if(this.raging && (!this.active || this.health<=0 || this.scene?.state!=="fighting")){
            this.endPulse?.()
            this.endPulse=undefined
            this.raging=undefined
        }
        if (rage) {
            this.setTint(0xff0000)
        } else {
            this.clearTint()
        }

        return Phaser.Math.Clamp(multiplier, 1, 2)
    }

    override refreshStats(): void {
        this.endPulse?.()
        this.endPulse=undefined
        this.raging=undefined
        super.refreshStats()
        this.bonusAttackSpeed = this.attackSpeed
        this.bonusSpeed = this.speed
        this.missingHealthMultiplier = 1
    }

    override update(time: number, delta: number): void {
        super.update(time, delta)

        if (this.active) {
            this.scaleSpeedWithLife()
        }
    }
}
