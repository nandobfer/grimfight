import type {Creature} from "../../creature/Creature"
import {silkVisuals} from "../../fx/visual/EffectVisualRegistry"
import {configureSilk} from "../../fx/FilomenaCombatGeometry"
import {FilomenaPoison} from "../StatusEffect/FilomenaPoison"
import {Arrow} from "./Arrow"

export class FilomenaProjectile extends Arrow {
    constructor(user:Creature,readonly intendedTarget:Creature,readonly power?:number){
        super(user.scene,user.x,user.y,user,"basic",power===undefined?silkVisuals.dart:silkVisuals.spit)
        if(power!==undefined)this.damageType="poison"
        configureSilk(this,power!==undefined)
    }
    protected override canHit(t:Creature){
        return t===this.intendedTarget && t.canBeTargeted && !t.isInvulnerable && super.canHit(t)
    }
    override onHit(t:Creature){
        if(!this.active||!this.canHit(t))return
        if(this.power===undefined)return super.onHit(t)
        FilomenaPoison.spit(this.owner,t,this.power)
        this.destroy()
    }
}
