import type {Game} from '../../scenes/Game'
import type {CreatureProfileOverrides} from '../CreatureProfile'
import type {CharacterSheet} from '../character/CharacterSheet'
import {Character} from '../character/Character'
import {attackVariantAt} from '../AttackVariant'
import {ShadowArmy} from './serginho/ShadowArmy'
import {chances} from './serginho/ShadowRules'
import {monarchCrown} from '../../fx/SerginhoFx'

export class Serginho extends Character {
    static override readonly profile:CreatureProfileOverrides={
        baseMaxHealth:350,baseAttackDamage:35,baseAbilityPower:50,baseAttackSpeed:1.1,
        baseMaxMana:100,baseAttackRange:1,abilityName:'Assimilação Sombria'
    }
    static override describeAbility(s:CharacterSheet){
        const p=chances(s.destinyRolls)
        const pct=(v:number)=>(100*v).toFixed(2).replace('.',',')+'%'
        return `[primary.main:Serginho, o Monarca das Sombras]\n[primary.main:Extração de Sombras] — Cada abate seu ou de uma sombra tenta recrutar o monstro. Destiny: melhor de ${s.destinyRolls}d20. Sucesso: ${pct(p.success)}. Comum ${pct(p.Comum)}, Elite ${pct(p.Elite)}, Soberana ${pct(p.Soberana)}. Chefes exigem 20 natural (${pct(p.Soberana)}). As mais fortes permanecem na Guarda Real.\n[primary.main:Assimilação Sombria] — Por 5s, absorve as sombras vivas e ganha [error.main:20% do AD], [info.main:20% do AP], [success.main:15% da vida máxima em escudo] e +10% de velocidade de ataque por sombra.`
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
            this.off('animationstart',f.paint).off('animationupdate',f.paint).off('stats-rebuilt',f.rebuild)
            this.army.clear()
        })
    }
    override refreshStats(){
        super.refreshStats()
        this.mana=Math.min(this.maxMana,this.mana+20)
        this.hud?.showResource(this.mana,this.maxMana)
    }
    override getAttackingAnimation(){return attackVariantAt(this.swings++)}
    override canStartAbility(){
        return this.active&&this.health>0&&this.scene.state==='fighting'&&!this.scene.isAdventureReplica&&!this.army.form.bonus&&
            (!this.control||this.army.fighting)&&
            !this.casting&&!this.attacking&&this.army.live.length>0
    }
    override castAbility(){
        if(!this.canStartAbility())return false
        if(!this.army.form.start(this.army.live))return false
        this.casting=true
        this.stopMoving()
        this.once('animationcomplete',this.finishCast)
        this.once('died',this.finishCast)
        this.play({key:`serginho-casting-${this.facing}`,repeat:0})
        return true
    }
    private readonly finishCast=()=>{
        this.off('animationcomplete',this.finishCast)
        this.off('died',this.finishCast)
        this.casting=false
    }
    override reset(){
        if(this.finishCast)this.finishCast()
        super.reset()
    }
    override consumePriorityShield(amount:number){return this.army.form.consume(amount)}
    override selfUpdate(delta:number){
        if(this.army.form.bonus&&!this.army.form.remaining)this.army.form.end()
        super.selfUpdate(delta)
    }
}
