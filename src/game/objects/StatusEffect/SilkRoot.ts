import type {Creature} from "../../creature/Creature"
import {silkFx} from "../../fx/FilomenaFx"
import {Condition} from "./Condition"
import {trackSilk,untrackSilk} from "./SilkEffects"

export class SilkRoot extends Condition {
    constructor(user:Creature,target:Creature,duration:number){
        super({user,target,duration,attributes:["rooted"],values:[true]})
    }
    override onApply(){
        super.onApply()
        this.target.stopMoving()
        trackSilk(this)
        this.fxSprite=silkFx(this.target,"root")
    }
    override onExpire(){
        untrackSilk(this)
        super.onExpire()
    }
}
