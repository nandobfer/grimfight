import {CharacterRegistry} from "../../CharacterRegistry"
import type {Remulo} from "../Remulo"
import type {Character} from "../../character/Character"
import type {Memory} from "./GeneticMemory"
import {FallenLegion} from "../../../systems/FallenLegion/FallenLegion"
import {AdventureDisplacement,landing} from "../../../systems/Adventure/Heroes/AdventureDisplacement"
import {dualDuration} from "../KiridoCombat"
import {absolution,absolutionRadius,sacrifice} from "../AbelFormulas"
import * as forms from "../HelynaForms"
import {LunaEclipseShield} from "../luna/LunaEclipseShield"
import type {Luna} from "../Luna"
import type {Chichi} from "../Chichi"
import type {Creature} from "../../Creature"
import {Dot} from "../../../objects/StatusEffect/Dot"
import {abilityCasters,replayActors,replayIds} from "../../components/AbilityCaster"

/** One execution context per fallen ally. Sprite, physics and base creature methods
 * remain bound to the caster. Only ability-local fields live on the context. */
export class Replay {
    private readonly state:Record<string,unknown>={}
    readonly actor:Character
    private readonly legion?:FallenLegion
    private readonly motion?:AdventureDisplacement
    private revert?:()=>void
    private disposed=false
    channeling=false
    get moving(){return !!this.motion?.step}
    get clone(){return this.state.clone as Chichi|undefined}
    get cloneUntil(){return Number(this.state.cloneUntil??0)}
    get hidden(){return this.memory.name==="cassio"&&(this.state.execution as {phase:string}|undefined)?.phase==="hidden"}
    resumeClone(remaining:number,point:{x:number;y:number}){
        return (this.actor as Chichi).invoke(remaining,point)
    }
    bindIds(ids:Map<Creature,string>,id:string){
        ids.set(this.actor,id)
    }
    constructor(private owner:Remulo,private memory:Memory){
        const def=CharacterRegistry.definition(memory.name)
        const prototype=def.ctor.prototype
        const state=this.state
        const placement=()=>memory.placement
        Object.assign(state,{abilityName:def.profile.abilityName,getPlacement:placement,getConfirmedPlacement:placement,
            aspect:memory.placement,castsCount:memory.casts,channels:0,serial:0,chainSerial:0,
            speedBoostBonus:0,aegisShield:0,catalyticPoisonSource:"Veneno Catalisador",manaLocked:false,
            getAnimationTextureName:()=>owner.name,canStartAbility:prototype.canStartAbility,
            castAbility:prototype.castAbility,gainMana:()=>{},startCastingAbility:()=>{}})
        const local=new Set(["landAttack","onAttackLand","clone","invocation","mana","manaLocked","empowered","attackRange"])
        this.actor=new Proxy<Character>(owner,{
            has:(u,k)=>k in state||k in prototype||k in u,
            get:(u,k,receiver)=>{
                if(k==="active"&&this.disposed)return false
                if(Object.prototype.hasOwnProperty.call(state,k))return Reflect.get(state,k)
                if(!(k in u))return Reflect.get(prototype,k,receiver)
                const value=Reflect.get(u,k,u)
                return typeof value==="function"&&k!=="constructor"?value.bind(u):value
            },
            set:(u,k,v)=>Object.prototype.hasOwnProperty.call(state,k)||local.has(String(k))||!(k in u)?
                Reflect.set(state,k,v):Reflect.set(u,k,v,u),
        })
        abilityCasters.set(this.actor,owner)
        const acquired=new Set<"attackLocked"|"manaLocked"|"moveLocked">()
        state.startChanneling=()=>{
            if(this.disposed||this.channeling)return
            this.channeling=true
            for(const lock of ["attackLocked","manaLocked","moveLocked"] as const){
                if(owner[lock])continue
                acquired.add(lock)
                owner[lock]=true
            }
        }
        state.stopChanneling=()=>{
            if(!this.channeling)return
            this.channeling=false
            for(const lock of acquired)owner[lock]=false
            acquired.clear()
        }
        replayIds.set(this.actor,memory.id)
        switch(memory.name){
            case "edno":state.consumePriorityShield=prototype.consumePriorityShield;break
            case "lalatina":state.aura=undefined;break
            case "luna":
                state.eclipseShield=new LunaEclipseShield(this.actor as Luna)
                state.loseShield=prototype.loseShield
                break
            case "bolor":Object.assign(state,{colonies:new Map(),clear:()=>this.call("releaseSpores")});break
            case "maximus":state.legion=this.legion=new FallenLegion(this.actor);break
            case "helyna":state.cleaves=new Map();break
            case "uriel":Object.assign(state,{cleaves:new Map(),effects:undefined,solar:{sequence:0,attacks:0,heat:0,seals:[]},occupants:0,
                interrupt:()=>this.call("interruptWrath")});break
            case "banguela":state.preparing=new Set();break
            case "neryssa":state.currents=new Set();break
            case "ymir":state.waves=new Set();break
            case "maricuri":Object.assign(state,{flasks:new Map(),clouds:new Map(),effectCleanups:new Set()});break
            case "nala":Object.assign(state,{flying:new Set(),serpentCleanups:new Set()});break
            case "silvia":Object.assign(state,{actions:new Set(),activeFxCleanups:new Set(),recentChainTargets:new Set()});break
            case "robilton":Object.assign(state,{clearOnRoundEnd:()=>this.call("clearGravityOrbs"),holes:new Set(),flying:new Map(),gravityOrbs:new Map(),activeFxCleanups:new Set(),detonations:new WeakMap()});break
            case "antonio":Object.assign(state,{eggs:new Map(),antlings:[],suspend:()=>this.call("clearAnts"),
                clearBrood:()=>this.call("releaseBrood"),resumeBrood:()=>this.call("restoreBrood")});break
            case "zairon":state.mapXtoY=this.call("createLinearMapping",50,.7,500,1.4);break
            case "chichi":state.orbs=new Map();state.stance=memory.placement;break
            case "saulo":Object.assign(state,{gasAudio:new WeakMap(),gasClouds:[],gasEmitElapsed:0,gasDamageElapsed:0});break
        }
        const control=owner.control
        if(control?.obstacles&&["mordred","rukia","dracula","fandral","chichi","zairon"].includes(memory.name)){
            const mirror=Object.create(control)
            state.control=mirror
            const mover=new Proxy(this.actor,{get:(u,k)=>k==="name"?memory.name:Reflect.get(u,k)})
            abilityCasters.set(mover,owner)
            mirror.motion=this.motion=new AdventureDisplacement(mover,control.obstacles,owner)
        }
    }
    /** The existing adventure codecs dispatch by class. Only the codec sees
     * that class; methods still execute in the original replay context. */
    codecActor(){
        const prototype=CharacterRegistry.definition(this.memory.name).ctor.prototype
        const codec=new Proxy(this.actor,{
            getPrototypeOf:()=>prototype,
            get:(actor,key)=>{
                if(key==="name")return this.memory.name
                const value=Reflect.get(actor,key,actor)
                return typeof value==="function"?value.bind(actor):value
            }
        })
        abilityCasters.set(codec,this.owner)
        replayActors.set(codec,this.actor)
        replayIds.set(codec,this.memory.id)
        return codec
    }
    private call(method:string,...args:unknown[]):unknown{
        const fn=Reflect.get(this.actor,method)
        if(typeof fn==="function")return Reflect.apply(fn,this.actor,args)
    }
    cast(){
        const u=this.owner,m=this.memory
        const valid=(t:Creature)=>t.active&&t.health>0&&t.canBeTargeted&&(!u.control||!!u.control.local?.(t))
        if(!u.target||!valid(u.target)){
            u.target=u.control?u.getEnemyTeam().getChildren(true,true).filter(valid)
                .sort((a,b)=>Math.hypot(a.x-u.x,a.y-u.y)-Math.hypot(b.x-u.x,b.y-u.y))[0]:u.getClosestEnemy()??undefined
        }
        if(m.name==="lizwan"){
            const poisoned=(t:Creature)=>valid(t)&&[...t.statusEffects].some(e=>e instanceof Dot&&e.damageType==="poison"&&e.getRemainingRawDamage()>0)
            const victim=u.target&&poisoned(u.target)?u.target:u.getEnemyTeam().getChildren(true,true).find(poisoned)
            if(!victim)return
            u.target=victim
        }
        if(m.name==="silvano"){
            const master=u.team.getChildren().find(t=>((t as Character).adventureSeat??t.id)===m.id) as Character|undefined
            if(!master?.bond?.beasts.some(t=>t.active&&t.health>0))return
            this.state.bond=master.bond
        }
        if(m.name==="bolor"){
            if(!m.spores?.length)return
            const enemies=new Map(u.getEnemyTeam().getChildren(true,true).map(t=>[t.id,t]))
            this.call("resumeSpores",m.spores,enemies)
            m.spores=[]
        }
        if(m.name==="chichi"&&this.state.clone)return
        // Remulo's gel frames replace Ymir's exclusive casting clip. The wave owns its lifespan.
        if(m.name==="ymir")return this.call("releaseNova")
        if(m.name==="kirido"){m.dual=dualDuration;return}
        if(m.name==="abel"){
            const cost=sacrifice(u.health,u.maxHealth)
            u.health-=cost
            this.call("updateHealthUi")
            u.gainShield(cost,{healer:u,source:this.actor.abilityName})
            m.armed=true
            return
        }
        if(m.name==="helyna")return this.druid()
        if(m.name==="godric")return CharacterRegistry.definition(m.name).ctor.prototype.castAbility.call(u)
        if(m.name==="mordred"||m.name==="dracula"){
            const targets=u.getEnemyTeam().getChildren(true,true).filter(t=>t.canBeTargeted&&(!u.control||u.control.local?.(t)))
            const score=(t:typeof targets[number])=>m.name==="mordred"?-Math.hypot(t.x-u.x,t.y-u.y):t.health/t.maxHealth
            u.target=targets.sort((a,b)=>score(a)-score(b))[0]
        }
        if(this.motion&&u.control?.obstacles){
            if(u.rooted||!u.target)return
            const end=landing(u,["chichi","zairon"].includes(m.name)?u:u.target,u.control.obstacles,m.name)
            if(!end)return
            this.actor.control!.destination=end
        }
        if(m.name==="dracula"){
            if(!u.target)return
            if(this.motion)this.motion.start(u.target,this.actor.control!.destination!)
            else m.armed=true
            return
        }
        if(m.name==="cassio"&&!this.actor.canStartAbility())return
        this.actor.castAbility()
        m.casts=Number(this.state.castsCount)
    }
    private druid(){
        const u=this.owner,m=this.memory
        if(m.visual==="druid_bear")return this.call("regenerateBear",1)
        if(m.visual==="druid_cat")return this.call("rakeTarget",1)
        if(m.placement==="back")return this.call("castHumanAbility",1)
        this.revert?.()
        const bear=m.placement==="front"
        const ad=(bear?forms.calculateHelynaBearAttackDamage:forms.calculateHelynaCatAttackDamage)(0,u.abilityPower)
        m.form={remaining:forms.HELYNA_TRANSFORMATION_DURATION_MS,ad,
            hp:bear?forms.calculateHelynaBearMaxHealth(0,u.abilityPower):0,
            crit:bear?0:u.abilityPower*forms.HELYNA_CAT_CRIT_CHANCE_AP_RATIO}
        this.rebuildForm()
        if(bear){
            u.health+=m.form.hp
            this.call("castRegrowthAndRejuvenation",u,1)
        }else if(u.target&&!u.rooted){
            if(u.control)u.control.approach?.(u,u.target)
            else u.pounceToTarget(u.target)
        }
    }
    rebuildForm(){
        const u=this.owner,form=this.memory.form
        if(!form)return
        const {ad,hp,crit}=form
        u.addStatValue("attackDamage",ad)
        if(this.memory.placement==="front"){
            u.maxHealth+=hp
            this.revert=()=>{u.maxHealth-=hp;u.health=Math.min(u.health,u.maxHealth);u.addStatValue("attackDamage",-ad)}
        }else{
            u.critChance+=crit;u.attackSpeed*=forms.HELYNA_CAT_ATTACK_SPEED_MULTIPLIER;u.speed*=forms.HELYNA_CAT_SPEED_MULTIPLIER
            this.revert=()=>{u.critChance-=crit;u.attackSpeed/=forms.HELYNA_CAT_ATTACK_SPEED_MULTIPLIER;u.speed/=forms.HELYNA_CAT_SPEED_MULTIPLIER;u.addStatValue("attackDamage",-ad)}
        }
    }
    attack(){
        const u=this.owner,m=this.memory,t=u.target
        if(!t)return false
        if(m.dual){
            if(!u.combat.canLandAttack(t))return true
            u.auroraTarget=t
            u.onAttackLand("normal",t)
            return true
        }
        if(m.armed||this.state.empowered){
            this.state.empowered=m.armed=false
            if(m.name==="dracula")u.onAttackLand("dark",t,u.attackDamage+u.abilityPower)
            else for(const victim of u.getEnemyTeam().getChildren(true,true)){
                if(!victim.canBeTargeted||Math.hypot(victim.x-t.x,victim.y-t.y)>absolutionRadius||u.control?.clearLine(t,victim)===false)continue
                const d=u.calculateDamage(absolution(u.attackDamage,u.abilityPower))
                victim.takeDamage(d.value,u,"holy",d.crit,false,this.actor.abilityName)
            }
            return true
        }
        if(this.state.clone&&typeof this.state.landAttack==="function"){this.actor.landAttack();return true}
        this.legion?.prepareStrike()?.()
        return false
    }
    tick(dt:number){
        if(this.motion?.step)this.motion.tick()
        this.legion?.tick(dt)
        if(this.memory.name==="antonio")this.call("updateAnts",dt)
        if(this.memory.dual)this.memory.dual=Math.max(0,this.memory.dual-dt)
        if(this.revert&&this.memory.form&&(this.memory.form.remaining-=dt)<=0){
            this.revert()
            this.revert=undefined
            this.memory.form=undefined
            this.call("updateHealthUi")
        }
    }
    dispose(){
        if(this.channeling)this.actor.stopChanneling()
        const execution=this.state.execution as {life:{dispose():void}}|undefined
        execution?.life.dispose()
        this.motion?.stop()
        this.legion?.clear()
        this.revert?.()
        for(const method of ["cleanupEffects","cleanupActiveFx","cleanupSerpents","cleanupSauloState","dropAegis","clearBrood","destroyClone","clearGravityOrbs"])
            if(method in this.state||method in CharacterRegistry.definition(this.memory.name).ctor.prototype)this.call(method)
        for(const life of [this.state.round,this.state.invocation])if(life&&typeof life==="object"&&"dispose" in life&&typeof life.dispose==="function")life.dispose()
        this.disposed=true
    }
}
