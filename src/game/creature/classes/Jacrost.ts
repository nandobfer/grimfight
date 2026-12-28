import { MagicShieldFx } from "../../fx/MagicShieldFx"
import { ProtectiveFrostFx } from "../../fx/ProtectiveFrostFx"
import { Lifetime } from "../../tools/Lifetime"
import { sustain } from "../../systems/Audio/IceLightningAudio"
import { Snowball } from "../../objects/Projectile/Snowball"
import { Freeze } from "../../objects/StatusEffect/Freeze"
import { Game } from "../../scenes/Game"
import { attackVariantAt } from "../AttackVariant"
import { Character } from "../character/Character"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

const protectiveFrostDuration = 1800
const protectiveFrostImpactProgress = 0.5
const protectiveFrostShieldApRatio = 0.45
const protectiveFrostFreezeDuration = 2000

export class Jacrost extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 0.5,
        baseAttackRange: 3,
        baseManaPerSecond: 10,
        baseMaxMana: 140,
        baseMaxHealth: 220,
        abilityName: "Geada Protetora",
    }

    /** Strikes Jacrost played (`getAttackingAnimation`); visual only, never reset by stats. */
    private strikesPlayed = 0

    constructor(scene: Game, id: string) {
        super(scene, "jacrost", id)
    }

    override refreshStats(): void {
        super.refreshStats()
        this.gainMana(this.maxMana * 0.8)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Sends protective frost across the board. Midway through the storm, allies gain a shield for [success.main:${Math.round(
            sheet.abilityPower * protectiveFrostShieldApRatio
        )} (45% AP)] that can critically shield, and enemies are frozen for [info.main:2 seconds].`
    }

    /** Alternate per unit without advancing the gameplay RNG. */
    override getAttackingAnimation(): string {
        return attackVariantAt(this.strikesPlayed++)
    }

    override landAttack(): void {
        if (!this.target || !this.active) return

        new Snowball(this.scene, this.x, this.y, this).fire(this.target)
    }

    override castAbility(): void {
        this.scene.audioDirector?.emit("frostCall",this,this)
        this.resumeStorm({elapsed:0,impacted:false})
    }
    storm?:{elapsed:number;impacted:boolean}
    resumeStorm(state:NonNullable<Jacrost['storm']>){
        this.storm=state
        this.casting = true
        this.moveLocked = true

        this.drawProtectiveFrost(() => this.applyProtectiveFrost())
    }

    private applyProtectiveFrost(): void {
        if (!this.active) return

        for (const ally of this.team.getChildren(true, true)) {
            if (!ally.active || (ally!==this&&this.control?.local?.(ally)===false)) continue

            const { value } = this.calculateDamage(this.abilityPower * protectiveFrostShieldApRatio)
            const before=ally.shield
            ally.gainShield(value, { healer: this, source: this.abilityName })
            if(ally.shield>before) this.scene.audioDirector?.emit("frostShield",ally,this,false,ally)
            new MagicShieldFx(this.scene, ally.x, ally.y, 0.3)
        }

        for (const enemy of this.getEnemyTeam().getChildren(true, true)) {
            if (!enemy.active || this.control?.local?.(enemy)===false) continue
            new Freeze(enemy, this, protectiveFrostFreezeDuration).start()
        }
    }

    private drawProtectiveFrost(onImpact: () => void): void {
        const cast = new Lifetime()
        const finish = () => cast.dispose()
        const frost = new ProtectiveFrostFx(this.scene, this.depth + 8, finish,this.control?this:undefined)
        const state=this.storm!
        const start=state.elapsed
        cast.add(sustain(this,"frostVeil",this,()=>state.elapsed/protectiveFrostDuration))
        cast.add(() => {
            frost.destroy()
            this.storm=undefined
            this.moveLocked = false
            this.casting = false
        })
        cast.once(this.scene.events, "gamestate", finish)
        cast.once(this.scene.events, "shutdown", finish)
        cast.once(this, "died", finish)
        cast.once(this, "frozen", finish)
        cast.once(this, "destroy", finish)
        const tween = this.scene.tweens.addCounter({
            from: 0,
            to: 1,
            duration: Math.max(1,protectiveFrostDuration-start),
            ease:this.control?'Linear':'Sine.easeInOut',
            onUpdate: (activeTween: Phaser.Tweens.Tween) => {
                if (cast.disposed) return
                state.elapsed=start+(protectiveFrostDuration-start)*(activeTween.getValue() as number)
                const progress=this.control?Math.sin(Math.PI*state.elapsed/(2*protectiveFrostDuration))**2:activeTween.getValue() as number
                frost.update(progress, protectiveFrostImpactProgress)

                if (!state.impacted && progress+Number.EPSILON >= protectiveFrostImpactProgress) {
                    state.impacted = true
                    onImpact()
                }
            },
            onComplete: finish,
            onStop: finish,
        })
        cast.addTween(tween)
    }
}
