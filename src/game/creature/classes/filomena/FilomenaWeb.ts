import type {Creature} from "../../Creature"
import {DamageLinks} from "../../components/DamageLinks"
import {FilomenaWebFx} from "../../../fx/FilomenaWebFx"
import {silkFx} from "../../../fx/FilomenaFx"
import {combatNow} from "../../../systems/CombatClock"
import {share} from "./FilomenaRules"

export class FilomenaWeb {
    readonly members:Set<Creature>
    readonly fx:FilomenaWebFx
    private until:number
    private readonly removals=new Map<Creature,()=>void>()
    constructor(private owner:Creature,targets:Creature[],duration:number,readonly radial:boolean,
        readonly origin={x:owner.x,y:owner.y}){
        this.until=combatNow(owner.scene)+duration
        this.members=new Set(targets)
        this.fx=new FilomenaWebFx(owner,this.members,radial,this)
        if(owner.scene.isAdventureReplica)return
        for(const t of this.members){
            DamageLinks.bind(t,this)
            const remove=()=>this.remove(t)
            this.removals.set(t,remove)
            t.once("died",remove).once("destroy",remove)
        }
    }
    get remaining(){return Math.max(0,this.until-combatNow(this.owner.scene))}
    syncRemaining(ms:number){
        if(this.owner.scene.isAdventureReplica)this.until=combatNow(this.owner.scene)+ms
    }
    distribute(from:Creature,attacker:Creature,amount:number,visited:Set<Creature>){
        if(!this.remaining||!this.owner.active||this.owner.health<=0||(attacker.master??attacker).team!==this.owner.team)return
        for(const t of this.members){
            if(visited.has(t)||!t.active||t.health<=0||t.isInvulnerable)continue
            visited.add(t)
            this.fx.pulse(from,t)
            this.owner.scene.events.emit("silk-pulse",this.owner,from,t)
            t.takeDamage(amount*share,this.owner,"poison",false,true,this.owner.abilityName)
        }
    }
    private remove(t:Creature){
        const remove=this.removals.get(t)
        if(remove)t.off("died",remove).off("destroy",remove)
        this.removals.delete(t)
        this.members.delete(t)
        this.fx.remove(t)
        DamageLinks.unbind(t,this)
    }
    destroy(close=false){
        if(close&&this.radial)silkFx(this.owner,"close")
        for(const t of this.members)this.remove(t)
        this.fx.destroy()
    }
}
