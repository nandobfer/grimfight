import type {Game} from "../../scenes/Game"
import {buildCharacterSheet} from "../character/CharacterSheet"
import {resolveCreatureProfile} from "../CreatureProfile"
import type {CreatureProfileOverrides} from "../CreatureProfile"
import type {CharacterSheet} from "../character/CharacterSheet"
import {Character} from "../character/Character"
import {FilomenaProjectile} from "../../objects/Projectile/FilomenaProjectile"
import {SilkRoot} from "../../objects/StatusEffect/SilkRoot"
import {expireSilk} from "../../objects/StatusEffect/SilkEffects"
import {FilomenaPoison} from "../../objects/StatusEffect/FilomenaPoison"
import {silkFx,finishCathedralOpening,finalCathedralOpening} from "../../fx/FilomenaFx"
import {FilomenaWebFx} from "../../fx/FilomenaWebFx"
import {eligibleVictim} from "./LastRites"
import {FilomenaWeb} from "./filomena/FilomenaWeb"
import {FilomenaEvolution} from "./filomena/FilomenaEvolution"
import {evolution,forms,share,venom,victims} from "./filomena/FilomenaRules"

export class Filomena extends Character {
    static override readonly profile:CreatureProfileOverrides={
        baseMaxHealth:275,baseAttackDamage:25,baseAbilityPower:50,baseArmor:5,
        baseAttackSpeed:1.2,baseAttackRange:3,baseMaxMana:70,abilityName:"Tear da Perdição",
    }
    readonly evolution=new FilomenaEvolution(this)
    web?:FilomenaWeb
    private indicator?:Phaser.GameObjects.Text
    replicaObserved=false
    replicaPulses?:FilomenaWebFx
    constructor(scene:Game,id:string){
        super(scene, "filomena", id)
        this.on("kill",this.killPoints)
        this.on("died",this.endWeb)
        this.on("disengaged",this.clearEvolution)
        this.on("stats-rebuilt",this.rebuildForm)
        this.on("animationstart",this.paint)
        this.on("animationupdate",this.paint)
        scene.events.on("gamestate",this.stateChanged)
        scene.events.on("postupdate",this.display)
        scene.events.once("shutdown",this.clearEvolution)
        this.once("destroy",()=>{
            scene.events.off("gamestate",this.stateChanged)
            scene.events.off("postupdate",this.display)
            scene.events.off("shutdown",this.clearEvolution)
            this.clearEvolution()
            this.indicator?.destroy()
        })
    }
    private readonly stateChanged=(state:string)=>{if(state==="idle")this.clearEvolution()}
    private readonly endWeb=()=>{this.web?.destroy();this.web=undefined}
    private readonly clearEvolution=()=>{
        this.endWeb()
        this.clearReplicaPulses()
        expireSilk(this)
        if(this.evolution.points&&this.scene&&!this.scene.isAdventureReplica)this.setPoints(0)
    }
    clearReplicaPulses(){
        this.replicaPulses?.destroy()
        this.replicaPulses=undefined
    }
    private readonly killPoints=()=>this.gain(10)
    private gain(points:number){
        if(this.scene?.state!=="fighting"||this.scene.isAdventureReplica)return
        this.setPoints(this.evolution.points+points,true)
    }
    setPoints(points:number,animate=false){
        const old=this.evolution.form.index
        this.evolution.set(points)
        this.showEvolution()
        if(animate&&old<this.evolution.form.index)silkFx(this,"molt")
    }
    showEvolution(){
        this.paint()
        this.indicator?.setText(this.evolution.form.label)
    }
    readonly rebuildForm=()=>this.evolution.apply()
    private readonly paint=()=>{
        const key=this.evolution.form.key
        if(this.frame?.name&&this.texture?.key!==key)this.setTexture(key,this.frame.name,false,false)
    }
    private readonly display=()=>{
        if(this.replicaPulses&&!this.replicaPulses.hasPendingPulses)this.clearReplicaPulses()
        if(this.web&&(!this.web.remaining||this.web.radial&&!this.scene.isAdventureReplica&&!this.web.members.size&&!this.web.fx.hasPendingPulses)){
            this.web.destroy(true)
            this.web=undefined
        }
        const presenting=this.scene.isAdventureReplica?this.replicaObserved:this.scene.state==="fighting"
        if(!this.active||!this.visible||!presenting||!this.scene.add?.text||!this.hud||this.hud.isDestroyed){
            this.indicator?.setVisible(false)
            return
        }
        this.indicator??=this.scene.add.text(0,0,this.evolution.form.label,{
            fontSize:"10px",color:"#ffe7ff",stroke:"#210f35",strokeThickness:3,
        }).setOrigin(.5,1)
        this.indicator.setPosition(this.x,this.hud.labelY).setDepth(this.depth+10003).setVisible(true)
    }
    override reset(){
        if(this.evolution&&!this.isRefreshing)this.clearEvolution()
        super.reset()
    }
    override refreshStats(){
        const health=this.health,mana=this.mana,live=this.evolution?.points&&this.scene.state==="fighting"
        super.refreshStats()
        if(live){
            this.health=Math.min(health,this.maxHealth)
            this.mana=Math.min(mana,this.maxMana)
            this.hud?.redrawHealth()
        }
    }
    override landAttack(){
        const t=this.target
        if(!this.active||this.health<=0||this.attackLocked||this.casting||this.frozen||!t||this.scene.isAdventureReplica||
            this.scene.state!=="fighting"||!eligibleVictim(this,t))return
        new FilomenaProjectile(this,t).fire(t)
        this.adventureCombat?.contact(t)
        this.gain(this.rollDestiny(6))
    }
    override canStartAbility():boolean{
        return !this.scene.isAdventureReplica&&this.scene.state==="fighting"&&this.active&&this.health>0&&
            !this.casting&&!this.manaLocked&&!this.frozen&&!!this.target&&this.isInAttackRange()&&
            this.getEnemyTeam().getChildren(true,true).includes(this.target)&&eligibleVictim(this,this.target)
    }
    override castAbility(multiplier=1):boolean{
        const target=this.target
        if(!target||!this.canStartAbility())return false
        this.adventureCombat?.contact(target)
        const {index,root,web}=this.evolution.form,power=this.abilityPower*multiplier
        if(!this.attacking)this.play({key:`${this.name}-casting-${this.facing}`,frameRate:14,repeat:0},true)
        this.endWeb()
        if(!index){
            new FilomenaProjectile(this,target,power).fire(target)
            return true
        }
        const targets=victims(this,target,index)
        const {initial,tick,duration}=venom(index,power)
        const finale=index===3&&this.scene.usesBoard&&this.visible?{scene:this.scene,x:this.x,y:this.y}:undefined
        const opening=index===3?silkFx(this,"cathedral"):undefined
        if(index!==3)silkFx(target,"spread")
        for(const t of targets)if(t.active&&t.health>0)t.takeDamage(initial,this,"poison",false,true,this.abilityName)
        if(this.scene.state!=="fighting"){
            if(finale&&this.scene.state==="idle"&&targets.every(t=>!t.active||t.health<=0))
                finalCathedralOpening(finale.scene,{x:finale.x,y:finale.y})
            return true
        }
        const alive=targets.filter(t=>t.active&&t.health>0)
        if(!alive.length&&opening&&this.active)finishCathedralOpening(this,opening)
        for(const t of alive){
            new SilkRoot(this,t,root).start()
            new FilomenaPoison(this,t,tick,duration).start()
        }
        if(web&&this.active&&alive.length>=(index===3?1:2))this.web=new FilomenaWeb(this,alive,web,index===3)
        return true
    }
    override abilitySheet(){return {...super.abilitySheet(),evolution:this.evolution?.points??0}}
    override getDto(){
        const dto=super.getDto()
        if(this.evolution.points)dto.abilityDescription=Filomena.describeAbility(
            buildCharacterSheet(this.name,resolveCreatureProfile(Filomena),this.level))
        return dto
    }
    static override describeAbility(s:CharacterSheet){
        const form=evolution(s.evolution??0),hit=venom(form.index,s.abilityPower)
        return `[primary.main:Filomena, a Tecelã do Destino] • [primary.main:Evolução Adaptativa]
Cada disparo soma o melhor resultado de 1d6 de Destiny (${s.destinyRolls} ${s.destinyRolls===1?"tentativa":"tentativas"}). Cada abate concede 10 pontos.
[primary.main:${form.name} • ${form.label}] — [error.main:+${form.bonus}% AD], [success.main:+${form.bonus}% vida máxima], [info.main:+${form.bonus+form.extra}% AP]. A cada 5 pontos além de 100, +1% de AP base.
[primary.main:${s.abilityName} • ${form.spell}] — [info.main:${Math.round(hit.initial)} de veneno (${form.index===3?250:150}% AP)] e [info.main:${Math.round(hit.tick)}/s (${form.index===3?75:50}% AP)] por ${hit.duration/1000}s.
${forms.map((f,i)=>`${f.threshold} • ${f.name} (+${f.bonus}%): ${f.spell} — ${["atinge a vítima","raio de 2 casas","até 4 vítimas próximas","todo o confronto, 250% AP e 75% AP/s por 5s"][i]}${f.root?`, enraíza por ${f.root/1000}s`:""}${f.web?`, conecta por ${f.web/1000}s`:""}.`).join("\n")}
Cada outro inimigo conectado recebe ${share*100}% do dano sofrido como veneno, sem nova transmissão.`
    }
}
