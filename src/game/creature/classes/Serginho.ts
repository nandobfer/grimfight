import type {Game} from '../../scenes/Game'
import type {CreatureProfileOverrides} from '../CreatureProfile'
import type {CharacterSheet} from '../character/CharacterSheet'
import {Character} from '../character/Character'
import {attackVariantAt} from '../AttackVariant'
import {ShadowArmy} from './serginho/ShadowArmy'
import {chances,contribution,duration} from './serginho/ShadowRules'
import {monarchCrown} from '../../fx/SerginhoFx'

export class Serginho extends Character {
    static override readonly profile:CreatureProfileOverrides={
        baseMaxHealth:350,baseAttackDamage:35,baseAbilityPower:50,baseAttackSpeed:1.1,
        baseMaxMana:100,baseAttackRange:1,abilityName:'Assimilação Sombria'
    }
    static override describeAbility(s:CharacterSheet){
        const p=chances(s.destinyRolls)
        const pct=(v:number)=>(100*v).toFixed(2).replace('.',',')+'%'
        return `[primary.main:Serginho, o Monarca das Sombras]
[primary.main:Extração de Sombras] — Cada abate seu ou de uma sombra tenta recrutar o monstro. Destiny: melhor de ${s.destinyRolls}d20. Sucesso: ${pct(p.success)}. Comum ${pct(p.Comum)}, Elite ${pct(p.Elite)}, Soberana ${pct(p.Soberana)}. Chefes exigem 20 natural (${pct(p.Soberana)}). As mais fortes permanecem na Guarda Real. Suas sombras caminham pelo menos tão rápido quanto Serginho.
[primary.main:Assimilação Sombria] — Mesmo sozinho, Serginho assimila a própria sombra. Também absorve todas as suas sombras vivas, incluindo a Guarda Real. Por ${duration/1000}s, cada sombra concede [error.main:${100*contribution.ad}% do seu AD], [info.main:${100*contribution.ap}% do seu AP], [success.main:${100*contribution.shield}% da sua vida máxima em escudo] e +${100*contribution.speed}% de velocidade de ataque.
Durante a transformação, Serginho não recebe mana. Ao término, cada sombra retorna à posição que ocupava, com a mesma vida que possuía antes de ser assimilada.`
    }
    override readonly army=new ShadowArmy(this)
    private swings=0
    constructor(scene:Game,id:string,_identity?:string,boardX?:number,boardY?:number){
        super(scene,'serginho',id,boardX,boardY)
        this.mana=20
        monarchCrown(this)
        const f=this.army.form
        this.on('animationstart',f.paint).on('animationupdate',f.paint)
        this.on('stats-rebuilt',f.rebuild)
        this.once('destroy',()=>{
            this.finishCast()
            this.off('animationstart',f.paint).off('animationupdate',f.paint).off('stats-rebuilt',f.rebuild)
            this.army.clear()
        })
    }
    override refreshStats(){
        const balance=this.army?.form.bonus?this.shield:undefined
        super.refreshStats()
        if(balance!==undefined&&this.army.form.bonus){
            this.shield=Math.min(balance,this.shieldLimit)
            this.army.form.bonus.shield=Math.min(this.army.form.bonus.shield,this.shield)
        }
        this.mana=this.army?.form.bonus?0:Math.min(this.maxMana,this.mana+20)
        this.hud?.showResource(this.mana,this.maxMana)
    }
    override gainMana(value:number){
        if(value>0&&this.army?.form.bonus)return
        super.gainMana(value)
    }
    override getAttackingAnimation(){return attackVariantAt(this.swings++)}
    override canStartAbility(){
        return this.active&&this.health>0&&this.scene.state==='fighting'&&!this.scene.isAdventureReplica&&!this.army.form.bonus&&
            (!this.control||this.army.fighting)&&
            !this.casting&&!this.attacking&&!this.frozen&&!this.manaLocked
    }
    override startAttack(){
        // An impact may have filled the bar. Retry before the next swing takes this frame.
        if(this.maxMana>0&&this.mana===this.maxMana&&this.canStartAbility())this.startCastingAbility()
        if(!this.casting)super.startAttack()
    }
    override withTargetUpdate(){
        if(!this.casting)super.withTargetUpdate()
    }
    override idle(){
        if(!this.casting)super.idle()
    }
    override get canPlayWalkAnimation(){return !this.casting}
    protected override onFrozen(){
        this.finishCast()
    }
    override castAbility(){
        if(!this.canStartAbility())return false
        if(!this.army.form.start(this.army.live))return false
        this.casting=true
        this.stopMoving()
        this.play({key:`serginho-casting-${this.facing}`,repeat:0})
        this.once('animationcomplete',this.finishCast)
        this.once('animationstop',this.finishCast)
        this.once('died',this.finishCast)
        return true
    }
    private readonly finishCast=()=>{
        this.off('animationcomplete',this.finishCast)
        this.off('animationstop',this.finishCast)
        this.off('died',this.finishCast)
        this.casting=false
    }
    override reset(){
        if(this.finishCast)this.finishCast()
        super.reset()
    }
    override consumePriorityShield(amount:number){return this.army.form.consume(amount)}
    override selfUpdate(delta:number){
        // Regen for this frame still belongs to the transformation that just elapsed.
        super.selfUpdate(delta)
        if(this.army.form.bonus&&!this.army.form.remaining)this.army.form.end()
    }
}
