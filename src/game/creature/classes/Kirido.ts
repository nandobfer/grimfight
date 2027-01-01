import type {Game} from '../../scenes/Game'
import type {Creature} from '../Creature'
import type {CreatureProfileOverrides} from '../CreatureProfile'
import type {CharacterSheet} from '../character/CharacterSheet'
import {Character} from '../character/Character'
import {attackVariantAt} from '../AttackVariant'
import {combatNow} from '../../systems/CombatClock'
import {isWithinRange} from '../TargetDistance'
import {auroraAD, auroraAP, auroraDamage, dualDuration, initialMana, instinct, reductionPerPoint} from './KiridoCombat'
import {kiridoCue} from '../../fx/KiridoFx'

export class Kirido extends Character {
    static override readonly profile:CreatureProfileOverrides={
        baseMaxHealth:340,baseAttackDamage:40,baseAbilityPower:50,baseAttackSpeed:1.15,
        baseArmor:5,baseMaxMana:100,baseAttackRange:1,abilityName:"Empunhadura Dupla",
    }
    static override describeAbility(s:CharacterSheet){
        return `[primary.main:Kirido, o Espadachim Negro] • [primary.main:Instinto de Combate] — Contra cada ataque básico individual, rola [primary.main:1d10]. Com 10, esquiva do golpe e de seus efeitos. Senão, apara com [primary.main:1d4] ou [primary.main:2d4 somados] com ambas as espadas, reduzindo o dano em [success.main:${reductionPerPoint}% por ponto]. [primary.main:Destiny] concede 2, 3 ou 4 tentativas por etapa conforme o patamar. Vale o melhor resultado ou a maior soma de um par.\n[primary.main:${s.abilityName}] — Por ${dualDuration/1000}s, sem gerar mana, intercala [primary.main:Eclipse] — [error.main:${Math.round(s.attackDamage)} de dano físico (100% AD)] — e [primary.main:Aurora] — [error.main:${Math.round(auroraDamage(s.attackDamage,s.abilityPower))} de dano físico] ([error.main:${auroraAD*100}% AD] + [info.main:${auroraAP*100}% AP]). Cada lâmina pode causar crítico e aplica efeitos de contato.`
    }
    override getAbilityDescription(){
        return `${super.getAbilityDescription()}\n[primary.main:Destiny] • Tentativas por etapa: ${this.destinyRolls}.`
    }
    private until=0
    private swings=0
    private prepared=false
    secondTarget?:Creature
    constructor(scene:Game,id:string){
        super(scene, "kirido", id)
        this.prepareMana()
        this.on('animationstart',this.paint)
        this.on('animationupdate',this.paint)
        this.on('disengaged',this.interrupt)
        this.on('died',this.interrupt)
        scene.events.on('gamestate',this.gameState)
        scene.events.once('shutdown',this.interrupt)
        this.once('destroy',()=>{
            this.until=0
            this.secondTarget=undefined
            scene.events.off('gamestate',this.gameState)
            scene.events.off('shutdown',this.interrupt)
            this.off('animationstart',this.paint)
            this.off('animationupdate',this.paint)
            this.off('disengaged',this.interrupt)
            this.off('died',this.interrupt)
        })
    }
    private prepareMana(){
        this.mana=Math.min(initialMana,this.maxMana)
        this.hud?.showResource(this.mana,this.maxMana)
    }
    override reset(){
        this.until=0
        this.secondTarget=undefined
        super.reset()
        this.prepareMana()
    }
    override refreshStats(){
        // A recruit can receive its first effective stats after combat has begun.
        const prior=this.mana,live=this.prepared && this.scene.state==='fighting'
        super.refreshStats()
        this.prepared=true
        this.mana=Math.min(this.maxMana,live?prior:this.mana+initialMana)
        this.hud?.showResource(this.mana,this.maxMana)
    }
    get remaining(){return Math.max(0,this.until-combatNow(this.scene))}
    private readonly paint=()=>{
        const key=this.remaining?'kirido_dual':'kirido'
        if(this.texture?.key!==key && this.frame?.name)this.setTexture(key,this.frame.name, false, false)
    }
    private readonly gameState=(state:string)=>{if(state==='idle')this.interrupt()}
    private readonly interrupt=()=>{
        this.secondTarget=undefined
        this.until=0
        if(this.attacking)this.animator.stop()
        this.paint()
    }
    override selfUpdate(delta:number){
        if(this.until && !this.remaining){
            this.until=0
            this.secondTarget=undefined
            this.paint()
            if(this.active&&this.health>0)kiridoCue(this,'sheathe')
        }
        super.selfUpdate(delta)
    }
    // Other resource locks remain owned by their sources.
    override gainMana(amount:number){if(!this.remaining)super.gainMana(amount)}
    override canStartAbility(){return !this.remaining && !this.attacking && !this.casting && !this.manaLocked && this.active && this.health>0 && this.scene.state==='fighting'}
    override startAttack(){
        if(this.mana===this.maxMana && this.canStartAbility())this.startCastingAbility()
        super.startAttack()
    }
    restoreDual(ms:number,target?:Creature){
        this.until=combatNow(this.scene)+ms
        this.secondTarget=target
        this.paint()
    }
    override castAbility(){
        if(!this.canStartAbility())return false
        this.restoreDual(dualDuration)
        kiridoCue(this,'awakening')
        return true
    }
    override defendBasicHit(attacker:Creature){
        if(!this.active || this.health<=0 || this.isInvulnerable || this.scene.state!=='fighting')return
        const dual=!!this.remaining
        const result=instinct(dual,(max,n)=>this.rollDestiny(max,n))
        if(result.kind==='dodge') kiridoCue(this,'dodge',attacker)
        else kiridoCue(this,dual?'dual-parry':'parry',attacker,result.percent)
        return result
    }
    override getAttackingAnimation(){
        this.secondTarget=this.remaining?this.target:undefined
        return attackVariantAt(this.swings++)
    }
    override followUpFrame(){return this.secondTarget?7:undefined}
    override landAttack(){
        const t=this.secondTarget??this.target
        if(!t || !this.combat.canLandAttack(t))return
        kiridoCue(this,'eclipse-slash',t)
        this.onAttackLand('normal',t)
    }
    override followUpHit(){
        const t=this.secondTarget
        this.secondTarget=undefined
        if(!t||!this.active||this.health<=0||!this.attacking||this.frozen||this.attackLocked||!this.remaining||!t.canBeTargeted||!this.combat.canLandAttack(t))return
        const team=this.getEnemyTeam()
        if(!team.contains(t)&&!team.minions?.contains(t))return
        if(this.control ? !this.control.validFollowUp?.(t) : !isWithinRange(this.x,this.y,t.x,t.y,this.calculateAttackRange()))return
        kiridoCue(this,'aurora-slash',t)
        this.onAttackLand('normal',t,auroraDamage(this.attackDamage,this.abilityPower))
    }
}
