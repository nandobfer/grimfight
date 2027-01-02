import type {Creature} from "../../creature/Creature"
import {Dot} from "./Dot"
import {trackSilk,untrackSilk} from "./SilkEffects"
import {venom} from "../../creature/classes/filomena/FilomenaRules"
import {silkFx} from "../../fx/FilomenaFx"

export class FilomenaPoison extends Dot {
    constructor(user:Creature,target:Creature,tickDamage:number,duration:number){
        super({user,target,duration,tickDamage,tickRate:1000,abilityName:user.abilityName,damageType:"poison"})
        this.timeSinceLastTick=0
    }
    override onApply(){
        trackSilk(this)
        for(const effect of this.target.statusEffects)
            if(effect!==this&&effect instanceof FilomenaPoison&&effect.user===this.user)effect.expire()
    }
    override onExpire(){
        untrackSilk(this)
        super.onExpire()
    }
    // Unlike a normal DoT the last pulse belongs to the closing instant.
    protected override advance(delta:number){
        const end=this.totalTimePassed+delta
        let next=this.totalTimePassed+this.tickRate-this.timeSinceLastTick
        while(next<=end&&this.canPulse){
            this.totalTimePassed=next
            this.timeSinceLastTick=0
            this.tick()
            next+=this.tickRate
        }
        this.timeSinceLastTick=end-(next-this.tickRate)
    }
    static spit(user:Creature,target:Creature,power:number){
        const {initial,tick,duration}=venom(0,power)
        silkFx(target,"impact")
        target.takeDamage(initial,user,"poison",false,true,user.abilityName)
        if(target.active&&target.health>0)new FilomenaPoison(user,target,tick,duration).start()
    }
}
