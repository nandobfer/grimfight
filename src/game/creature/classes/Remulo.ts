import type {Game} from "../../scenes/Game"
import {Character} from "../character/Character"
import type {CharacterSheet} from "../character/CharacterSheet"
import type {Creature} from "../Creature"
import {GelatinOrb} from "../../objects/Projectile/GelatinOrb"
import {CombatThreatRegistry,vortexMs} from "../../systems/CombatThreats/CombatThreatRegistry"
import {GeneticMemory,hasActive,fraction,type Memory} from "./remulo/GeneticMemory"
import {Replay} from "./remulo/Replay"
import {remuloVisuals} from "../../fx/visual/EffectVisualRegistry"
import {RemuloAssimilationFx,validEssence,type Essence} from "../../fx/RemuloAssimilationFx"
import {combatDelta} from "../../systems/CombatClock"
import {CharacterRegistry} from "../CharacterRegistry"
import {DivineFervor} from "../../objects/StatusEffect/DivineFervor"
import {auroraDamage,auroraFrame,canStrikeAurora} from "./KiridoCombat"

export class Remulo extends Character {
    static override readonly profile={
        baseMaxHealth:400,baseAttackDamage:25,baseAbilityPower:50,baseArmor:10,
        baseAttackSpeed:.8,baseAttackRange:3,baseMaxMana:90,abilityName:"Belzebu e Memória Genética",
    }
    static override describeAbility(s:CharacterSheet){
        return `[primary.main:Grande Assimilador] — Na primeira morte de cada aliado, guarda a habilidade ativa e absorve parte da [success.main:vida máxima], do [error.main:AD] e do [info.main:AP] até o fim do combate. Melhor d20 de [primary.main:Destiny] (${s.destinyRolls} tentativas): 1–5: 10%, 6–10: 20%, 11–15: 30%, 16–19: 50%, 20: 100%.\n[primary.main:Belzebu] — Devora projéteis e magias inimigas por ${vortexMs/1000}s, protegendo toda a equipe.\n[primary.main:Memória Genética] — Assume a forma de cada aliado assimilado e usa suas ativas em ordem, com os próprios atributos.`
    }
    readonly memory=new GeneticMemory()
    private cleric={hp:0,ad:0,ap:0}
    private prepared=false
    private recordCleric=(hp:number,ad:number,ap:number)=>{
        this.cleric.hp+=hp
        this.cleric.ad+=ad
        this.cleric.ap+=ap
    }
    override getAbilityDescription(){
        const base=super.getAbilityDescription()
        if(!this.memory?.entries.length)return base
        let hp=0,ad=0,ap=0
        const {entries,limit,cursor,current,busy}=this.memory
        const names:string[]=[]
        const details=entries.map((m,i)=>{
            hp+=m.hp;ad+=m.ad;ap+=m.ap
            const name=CharacterRegistry.definition(m.name).displayName
            if(hasActive(m))names.push(m===current?`[primary.main:▶ ${name}]`:name)
            const note=!hasActive(m)?" · Somente atributos":busy&&i>=limit?" · Próxima conjuração":""
            return `${name} · d20: ${m.roll} (${Math.round(fraction(m.roll)*100)}%)${note}`
        })
        const phase=this.memory.phase(this.replaying)
        const progress=current?` · ${CharacterRegistry.definition(current.name).profile.abilityName} (${entries.slice(0,cursor).filter(hasActive).length}/${entries.slice(0,limit).filter(hasActive).length})`:""
        return `${base}\nAssimilação: [success.main:+${Math.round(hp)} vida] · [error.main:+${Math.round(ad)} AD] · [info.main:+${Math.round(ap)} AP]\n${details.join("\n")}\nMemória Genética: ${names.join(" → ")||"Sem ativas"}\nEstado: ${phase}${progress}`
    }
    private get replaying(){
        const current=this.memory.current
        if(!current)return false
        const effect=this.effects.get(current)
        return this.casting||!!this.control?.motion?.step||!!effect?.moving||!!effect?.channeling
    }
    private readonly effects=new Map<Memory,Replay>()
    override get isInvulnerable(){
        if(this.effects)for(const effect of this.effects.values())if(effect.hidden)return true
        return super.isInvulnerable
    }
    private vortex?:Phaser.GameObjects.Sprite
    private serial=0
    private essenceId=0
    private readonly essences=new Set<RemuloAssimilationFx>()
    assimilationState(){
        return Array.from(this.essences,e=>e.snapshot()).filter(validEssence)
    }
    private addEssence(row:Essence){
        this.essenceId=Math.max(this.essenceId,row.id)
        this.essences.add(new RemuloAssimilationFx(this,row))
        this.follow()
    }
    replicaAssimilation(rows:Essence[]){
        if(!this.scene.isAdventureReplica||!Array.isArray(rows))return
        for(const p of rows)if(validEssence(p)&&p.id>this.essenceId)this.addEssence(p)
    }
    private pulls=new Map<Phaser.GameObjects.Sprite,{id:number;x:number;y:number;start:number;duration:number}>()
    suctionState(){
        const now=this.scene.combatClock.nowMs
        return Array.from(this.pulls.values(),({id,x,y,start,duration})=>({id,x,y,elapsed:now-start,duration}))
            .filter(p=>p.elapsed<p.duration)
    }
    replicaSuction(rows:ReturnType<Remulo["suctionState"]>){
        if(!this.scene.isAdventureReplica||!Array.isArray(rows))return
        for(const p of rows){
            if(!p||!Number.isSafeInteger(p.id)||p.id<=this.serial||![p.x,p.y,p.duration,p.elapsed].every(Number.isFinite)||
                p.duration<200||p.duration>450||p.elapsed<0||p.elapsed>=p.duration)continue
            this.serial=p.id
            this.spawnPull(p.x,p.y,p.duration,p.elapsed)
        }
    }
    private get threats(){return CombatThreatRegistry.of(this.scene)}
    constructor(scene:Game,id:string){
        super(scene, "remulo", id)
        this.mana=20
        this.on("died",this.suspend)
        this.on("revived",this.resume)
        this.on("disengaged",this.clearMemory)
        this.on("suction",this.pull)
        this.on("cleric-grant",this.recordCleric)
        scene.events.on("gamestate",this.change)
        scene.events.once("shutdown",this.clearMemory)
        this.once("destroy",()=>{
            this.clearMemory()
            this.off("cleric-grant",this.recordCleric)
            scene.events.off("gamestate",this.change)
            scene.events.off("shutdown",this.clearMemory)
            this.off("suction",this.pull).off("died",this.suspend).off("revived",this.resume).off("disengaged",this.clearMemory)
        })
    }
    private change=(state:string)=>{if(state==="idle")this.clearMemory()}
    private suspended=false
    private suspend=()=>{
        this.interrupt()
        if(this.suspended)return
        this.suspended=true
        for(const m of this.memory.entries)this.applyMemory(m,-1)
        this.applyMemory(this.cleric,-1)
    }
    private resume=()=>{
        if(!this.suspended)return
        this.suspended=false
        this.rebuildPassive()
    }
    private interrupt=()=>{
        this.auroraTarget=undefined
        DivineFervor.current(this)?.expire()
        this.memory.stop()
        for(const m of this.memory.entries){
            m.armed=undefined
            m.dual=undefined
            m.form=undefined
        }
        this.threats.close(this)
        this.hideVortex()
        for(const r of this.effects.values())r.dispose()
        this.effects.clear()
        this.casting=false
    }
    private clearMemory=()=>{
        this.suspend()
        this.suspended=false
        this.cleric={hp:0,ad:0,ap:0}
        this.memory.entries=[]
        this.health=Math.min(this.health,this.maxHealth)
    }
    override reset(){
        super.reset()
        this.mana=Math.min(20,this.maxMana)
        this.rebuildPassive()
    }
    override refreshStats(){
        const mana=this.mana,health=this.health,live=this.prepared&&this.scene.state==="fighting"
        super.refreshStats()
        this.prepared=true
        this.mana=Math.min(this.maxMana,live?mana:this.mana+20)
        this.rebuildPassive()
        if(live&&this.memory.entries.length)this.health=Math.min(health,this.maxHealth)
        this.resetUi()
    }
    rebuildPassive(){
        if(this.suspended)return
        if(this.cleric)this.applyMemory(this.cleric,1)
        for(const m of this.memory?.entries??[]){
            this.applyMemory(m,1)
            if(m.form)this.replay(m).rebuildForm()
        }
    }
    private applyMemory(m:Pick<Memory,"hp"|"ad"|"ap">,sign:number){
        this.maxHealth+=sign*m.hp
        this.addStatValue("attackDamage",m.ad*sign)
        this.addStatValue("abilityPower",m.ap*sign)
    }
    override prepareAssimilation(ally:Creature){
        if(!(ally instanceof Character)||ally===this||ally.master||ally.isClone||ally.team!==this.team||
            this.scene.state!=="fighting"||!this.active||this.health<=0||this.scene.isAdventureReplica||
            (this.scene.usesBoard===false&&!this.threats.joinAllyFight(this,ally)))return
        const m:Memory={id:ally.adventureSeat??ally.id,name:ally.name,visual:ally.getAnimationTextureName(),placement:ally.stance??ally.getPlacement(),
            roll:0,hp:ally.maxHealth,ad:ally.attackDamage,ap:ally.abilityPower,casts:0}
        if("spores" in ally&&typeof ally.spores==="function")
            m.spores=ally.spores(new Map(this.getEnemyTeam().getChildren(true,true).map(t=>[t,t.id])))
        return ()=>{
            if(!this.active||this.health<=0||!this.memory.remember(this,m))return
            this.adventureCombat?.engage()
            this.applyMemory(m,1)
            this.health=Math.min(this.maxHealth,this.health+m.hp)
            this.updateHealthUi()
            let delay=0
            for(const fx of this.essences)delay=Math.max(delay,fx.nextDelay)
            this.addEssence({id:++this.essenceId,name:m.name,visual:m.visual,x:ally.x,y:ally.y,elapsed:0,delay})
        }
    }
    override startAttack(){
        if(this.memory.busy)return
        if(this.maxMana>0&&this.mana===this.maxMana&&this.canStartAbility()&&this.control?.canCast()!==false)return
        super.startAttack()
    }
    override canStartAbility(){
        return !this.attacking&&!this.manaLocked&&!this.control?.motion?.step&&
            !this.memory.busy&&!this.threats.remaining(this)&&!this.casting&&!this.frozen&&this.active&&this.health>0&&
            this.scene.state==="fighting"&&!this.scene.isAdventureReplica&&
            (this.scene.usesBoard!==false?this.scene.enemyTeam.getChildren(true,true).length>0:
                !!this.adventureCombat?.fighting&&(!this.control||!!this.threats.encounter(this)))
    }
    override castAbility(){
        if(!this.canStartAbility()||!this.memory.begin())return false
        this.adventureCombat?.engage()
        this.showVortex(vortexMs)
        return true
    }
    override onBasicAttackLanded(target:Creature){
        if(!this.active||this.health<=0||!target?.active||target.health<=0||this.scene.state!=="fighting")return
        const enemies=this.getEnemyTeam()
        if(target.scene!==this.scene||(target.team!==enemies&&target.team!==enemies.minions))return
        for(const m of this.memory.entries)if(m.name==="bolor"){
            const spores=m.spores??=[]
            const colony=spores.find(e=>e.target===target.id)
            if(colony)colony.count++
            else spores.push({target:target.id,count:1})
        }
    }
    auroraTarget?:Creature
    override getAttackingAnimation(){
        this.auroraTarget=undefined
        // Only the first slime clip reaches Aurora's seventh frame.
        return this.followUpFrame()?"attacking1":super.getAttackingAnimation()
    }
    override followUpFrame(){return this.memory.entries.some(m=>m.dual)?auroraFrame:undefined}
    override followUpHit(){
        const t=this.auroraTarget
        this.auroraTarget=undefined
        if(t)for(const m of this.memory.entries)if(m.dual&&canStrikeAurora(this,t))
            this.onAttackLand("normal",t,auroraDamage(this.attackDamage,this.abilityPower))
    }
    override landAttack(){
        if(!this.target?.active)return
        let replaced=false
        for(const r of this.effects.values())if(r.attack())replaced=true
        if(!replaced)new GelatinOrb(this,this.target).fire(this.target)
    }
    override consumePriorityShield(amount:number){
        let remaining=amount
        for(const [memory,replay] of this.effects){
            if(memory.name!=="edno")continue
            remaining-=replay.actor.consumePriorityShield(remaining)
            if(remaining<=0)break
        }
        return amount-remaining
    }
    private replay(m:Memory){
        let replay=this.effects.get(m)
        if(!replay)this.effects.set(m,replay=new Replay(this,m))
        return replay
    }
    bindReplayIds(ids:Map<Creature,string>,id:string){
        for(const replay of this.effects.values())replay.bindIds(ids,id)
    }
    *pendingReplays(){
        for(const [m,replay] of this.effects)yield {id:m.id,actor:replay.codecActor()}
    }
    *visibleReplays(){
        for(const [m,replay] of this.effects)if(m.name==="neryssa"||m.name==="silvia")
            yield {slot:this.memory.entries.indexOf(m),name:m.name,actor:replay.actor}
    }
    restoreReplay(id:string){
        const m=this.memory.entries.find(e=>e.id===id)
        return m&&this.replay(m).codecActor()
    }
    resumeClone(remaining:number,point:{x:number;y:number},id?:string){
        const m=this.memory.entries.find(e=>e.name==="chichi"&&(!id||e.id===id))
        if(m)return this.replay(m).resumeClone(remaining,point)
    }
    override selfUpdate(delta:number){
        const pending=this.memory.busy
        super.selfUpdate(delta)
        if(!this.active||this.scene.isAdventureReplica||this.scene.state!=="fighting")return
        const dt=combatDelta(this.scene,delta)
        for(const r of this.effects.values())r.tick(dt)
        const m=this.memory.advance(pending&&!this.frozen?dt:0,this.casting||this.frozen||this.attacking||!!this.control?.motion?.step||this.replaying)
        if(m)this.replay(m).cast()
        if(pending&&!this.memory.busy){
            if(String(this.frame?.name).startsWith("gel_"))this.idle()
            if(this.mana===this.maxMana&&this.canStartAbility())this.startCastingAbility()
        }
        if(this.following&&!this.memory.busy&&!this.vortex&&!this.pulls.size&&!this.essences.size)this.stopFollowing()
    }
    captureMemory(){
        const essences=this.assimilationState()
        return {...this.memory.snapshot(),cleric:{...this.cleric},vortex:this.threats.remaining(this),vortexGroup:this.threats.group(this),pulls:this.suctionState(),
            ...(essences.length?{essences}:{})}
    }
    restoreMemory(s:ReturnType<Remulo["captureMemory"]>){
        const health=this.health
        if(this.memory.entries.length||this.devouring||this.pulls.size||this.cleric.hp)this.clearMemory()
        const {vortex,vortexGroup,cleric,pulls,essences,...state}=s
        this.cleric={...cleric}
        Object.assign(this.memory,structuredClone(state))
        this.suspended=!this.active
        if(this.suspended)return
        for(const row of essences??[])if(validEssence(row))this.addEssence(row)
        this.applyMemory(this.cleric,1)
        for(const m of this.memory.entries){
            this.applyMemory(m,1)
            if(m.armed||m.dual)this.replay(m)
            if(m.form)this.replay(m).rebuildForm()
        }
        for(const p of pulls??[])if(p.elapsed<p.duration){
            this.serial=Math.max(this.serial+1,p.id)
            this.spawnPull(p.x,p.y,p.duration,p.elapsed)
        }
        if(vortex)this.showVortex(vortex,vortexGroup)
        else if(this.memory.busy)this.follow()
        this.health=Math.min(health,this.maxHealth)
    }
    private following=false
    private follow(){
        if(!this.following)this.scene.events.on("postupdate",this.paint)
        this.following=true
    }
    private stopFollowing(){
        this.scene.events.off("postupdate",this.paint)
        this.following=false
        if(String(this.frame?.name).startsWith("gel_"))this.idle()
    }
    get devouring(){return !!this.vortex}
    clearReplicaEffects(){
        if(this.scene.isAdventureReplica&&this.following)this.hideVortex()
    }
    replicaVortex(active:boolean){
        if(!this.scene.isAdventureReplica||this.devouring===active)return
        if(active)this.showVortex(0)
        else {
            this.vortex?.destroy()
            this.vortex=undefined
            if(!this.pulls.size&&!this.essences.size)this.stopFollowing()
        }
    }
    private showVortex(duration:number,group?:string|null){
        const v=remuloVisuals.vortex
        this.vortex??=this.scene.add.sprite(this.x,this.y,v.textureKey,v.firstFrame)
        this.vortex.play(v.createAnimation(this.vortex))
        this.follow()
        if(duration)this.threats.open(this,duration,group)
    }
    private hideVortex(){
        for(const fx of this.essences)fx.destroy()
        this.essences.clear()
        this.vortex?.destroy()
        this.vortex=undefined
        for(const s of this.pulls.keys())s.destroy()
        this.pulls.clear()
        this.stopFollowing()
    }
    private pull=(x:number,y:number)=>{
        this.serial++
        this.spawnPull(x,y,Math.min(450,200+Math.hypot(this.x-x,this.y-y)/2),0)
    }
    private spawnPull(x:number,y:number,duration:number,elapsed:number){
        const v=remuloVisuals.orb
        const sprite=this.scene.add.sprite(x,y,v.textureKey,v.firstFrame)
        sprite.play(v.createAnimation(sprite))
        this.pulls.set(sprite,{id:this.serial,x,y,start:this.scene.combatClock.nowMs-elapsed,duration})
        this.follow()
    }
    private paint=()=>{
        if(this.vortex&&!this.scene.isAdventureReplica&&!this.threats.remaining(this)){
            this.vortex.destroy()
            this.vortex=undefined
            this.threats.close(this)
        }
        this.vortex?.setPosition(this.x,this.y).setScale(this.scale).setDepth(this.depth+1)
        for(const [sprite,p] of this.pulls){
            const t=(this.scene.combatClock.nowMs-p.start)/p.duration
            if(t>=1){sprite.destroy();this.pulls.delete(sprite);continue}
            sprite.setPosition(p.x+(this.x-p.x)*t,p.y+(this.y-p.y)*t).setScale(this.scale*(1-t)).setDepth(this.depth+2)
        }
        for(const fx of this.essences)if(!fx.paint()){fx.destroy();this.essences.delete(fx)}
        const m=this.memory.current
        if(!this.memory.busy&&!this.vortex&&!this.pulls.size&&!this.essences.size)this.stopFollowing()
        if(m){
            const phase=Math.min(2,Math.floor((600-this.memory.wait)/200))
            const frame=`gel_${m.visual}_${this.facing}_${phase}`
            if(this.texture.has?.(frame))this.setFrame(frame,false,false)
        }
    }
}
